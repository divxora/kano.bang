import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import type { MediaVariantSet } from '../types.ts';

const execFileAsync = promisify(execFile);

export const MEDIA_ROOT = path.resolve(process.cwd(), 'public', 'media');
export const UPLOADS_ROOT = path.join(MEDIA_ROOT, 'uploads');

export interface ProcessedImageResult {
  originalUrl: string;
  thumbnailUrl: string;
  variants: MediaVariantSet;
  width: number;
  height: number;
  mimeType: string;
  fileSizeBytes: number;
}

export interface ProcessedVideoResult {
  originalUrl: string;
  hlsUrl: string;
  coverUrl: string;
  thumbnailUrl: string;
  variants: MediaVariantSet;
  width: number;
  height: number;
  durationSeconds: string;
  mimeType: string;
  fileSizeBytes: number;
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export function resolveSafeMediaPath(publicUrl: string): string | null {
  if (!publicUrl.startsWith('/media/uploads/')) {
    return null;
  }
  const relativePart = publicUrl.slice('/media/'.length);
  const resolved = path.resolve(MEDIA_ROOT, relativePart);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

export async function processUploadedImage(
  buffer: Buffer,
  originalMime: string,
): Promise<ProcessedImageResult> {
  const assetKey = `img-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const assetDir = path.join(UPLOADS_ROOT, assetKey);
  await ensureDir(assetDir);

  const image = sharp(buffer).rotate();
  const metadata = await image.metadata();
  const width = metadata.width ?? 1200;
  const height = metadata.height ?? 900;

  const thumbnailFile = 'thumb.webp';
  const mobileFile = 'mobile.webp';
  const tabletFile = 'tablet.webp';
  const desktopFile = 'desktop.webp';
  const desktopAvifFile = 'desktop.avif';

  await Promise.all([
    sharp(buffer)
      .rotate()
      .resize({ width: 420, height: 315, fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(assetDir, thumbnailFile)),
    sharp(buffer)
      .rotate()
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.join(assetDir, mobileFile)),
    sharp(buffer)
      .rotate()
      .resize({ width: 1024, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(path.join(assetDir, tabletFile)),
    sharp(buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 86 })
      .toFile(path.join(assetDir, desktopFile)),
    sharp(buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .avif({ quality: 65, effort: 2 })
      .toFile(path.join(assetDir, desktopAvifFile)),
  ]);

  const baseUrl = `/media/uploads/${assetKey}`;
  const variants: MediaVariantSet = {
    thumbnail: `${baseUrl}/${thumbnailFile}`,
    mobile: `${baseUrl}/${mobileFile}`,
    tablet: `${baseUrl}/${tabletFile}`,
    desktop: `${baseUrl}/${desktopFile}`,
    webp: `${baseUrl}/${desktopFile}`,
    avif: `${baseUrl}/${desktopAvifFile}`,
  };

  const stat = await fs.stat(path.join(assetDir, desktopFile));

  return {
    originalUrl: `${baseUrl}/${desktopFile}`,
    thumbnailUrl: `${baseUrl}/${thumbnailFile}`,
    variants,
    width,
    height,
    mimeType: originalMime.startsWith('image/') ? 'image/webp' : originalMime,
    fileSizeBytes: stat.size,
  };
}

export async function processUploadedVideo(
  tempFilePath: string,
  originalExt: string,
  fileSizeBytes: number,
): Promise<ProcessedVideoResult> {
  const safeExt = ['.mp4', '.mov', '.webm', '.m4v'].includes(originalExt.toLowerCase())
    ? originalExt.toLowerCase()
    : '.mp4';

  const assetKey = `vid-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const assetDir = path.join(UPLOADS_ROOT, assetKey);
  const hlsDir = path.join(assetDir, 'hls');
  await ensureDir(hlsDir);

  const originalFile = `source${safeExt}`;
  const savedSourcePath = path.join(assetDir, originalFile);
  await fs.copyFile(tempFilePath, savedSourcePath);

  let width = 1280;
  let height = 720;
  let durationSeconds = '0.00';

  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height:format=duration',
      '-of',
      'json',
      savedSourcePath,
    ]);
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ width?: number; height?: number }>;
      format?: { duration?: string };
    };
    const stream = parsed.streams?.[0];
    if (stream?.width) width = stream.width;
    if (stream?.height) height = stream.height;
    if (parsed.format?.duration) {
      const dur = Number(parsed.format.duration);
      if (Number.isFinite(dur) && dur >= 0) {
        durationSeconds = dur.toFixed(2);
      }
    }
  } catch (err) {
    console.warn('ffprobe metadata extraction skipped:', err);
  }

  const coverJpgPath = path.join(assetDir, 'cover.jpg');
  const coverWebpPath = path.join(assetDir, 'cover.webp');
  const thumbWebpPath = path.join(assetDir, 'thumb.webp');

  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      savedSourcePath,
      '-ss',
      '00:00:00.5',
      '-vframes',
      '1',
      '-q:v',
      '2',
      coverJpgPath,
    ]);
    await sharp(coverJpgPath)
      .resize({ width: 1280, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(coverWebpPath);
    await sharp(coverJpgPath)
      .resize({ width: 420, height: 315, fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(thumbWebpPath);
  } catch (err) {
    console.warn('Video cover frame extraction failed, generating placeholder cover:', err);
    await sharp({
      create: { width: 1280, height: 720, channels: 3, background: { r: 22, g: 24, b: 28 } },
    })
      .webp({ quality: 80 })
      .toFile(coverWebpPath);
    await sharp({
      create: { width: 420, height: 315, channels: 3, background: { r: 22, g: 24, b: 28 } },
    })
      .webp({ quality: 80 })
      .toFile(thumbWebpPath);
  }

  const masterPlaylistPath = path.join(hlsDir, 'master.m3u8');
  const streamPlaylistPath = path.join(hlsDir, 'stream.m3u8');
  const segmentPattern = path.join(hlsDir, 'seg_%03d.ts');

  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      savedSourcePath,
      '-profile:v',
      'main',
      '-level',
      '3.1',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-start_number',
      '0',
      '-hls_time',
      '4',
      '-hls_list_size',
      '0',
      '-hls_segment_filename',
      segmentPattern,
      '-f',
      'hls',
      streamPlaylistPath,
    ],
    { timeout: 120000 },
  );

  const masterContent = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    `#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=${width}x${height}`,
    'stream.m3u8',
    '',
  ].join('\n');
  await fs.writeFile(masterPlaylistPath, masterContent, 'utf8');

  const baseUrl = `/media/uploads/${assetKey}`;
  const variants: MediaVariantSet = {
    thumbnail: `${baseUrl}/thumb.webp`,
    desktop: `${baseUrl}/cover.webp`,
    webp: `${baseUrl}/cover.webp`,
    hlsMaster: `${baseUrl}/hls/master.m3u8`,
  };

  return {
    originalUrl: `${baseUrl}/${originalFile}`,
    hlsUrl: `${baseUrl}/hls/master.m3u8`,
    coverUrl: `${baseUrl}/cover.webp`,
    thumbnailUrl: `${baseUrl}/thumb.webp`,
    variants,
    width,
    height,
    durationSeconds,
    mimeType: 'application/vnd.apple.mpegurl',
    fileSizeBytes,
  };
}
