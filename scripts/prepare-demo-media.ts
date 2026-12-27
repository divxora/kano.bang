import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const execFileAsync = promisify(execFile);

const SOURCES = [
  {
    key: 'hero',
    file: 'hero_studio_monitor_1798375695508.jpg',
    makeVideo: true,
    durationSec: 6,
  },
  {
    key: 'headphones',
    file: 'product_planar_headphones_1798375695431.jpg',
    makeVideo: true,
    durationSec: 6,
  },
  {
    key: 'speaker',
    file: 'product_reference_speaker_1798375695213.jpg',
    makeVideo: true,
    durationSec: 6,
  },
  {
    key: 'lamp',
    file: 'product_cantilever_lamp_1798375696918.jpg',
    makeVideo: true,
    durationSec: 6,
  },
  {
    key: 'keyboard',
    file: 'product_mechanical_keyboard_1798375695750.jpg',
    makeVideo: true,
    durationSec: 6,
  },
  {
    key: 'kettle',
    file: 'product_pour_over_kettle_1798375697798.jpg',
    makeVideo: true,
    durationSec: 6,
  },
];

async function run() {
  const srcDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
  const outRoot = path.resolve(process.cwd(), 'public', 'media', 'studio');

  for (const item of SOURCES) {
    const inputPath = path.join(srcDir, item.file);
    const itemDir = path.join(outRoot, item.key);
    const hlsDir = path.join(itemDir, 'hls');
    await fs.mkdir(hlsDir, { recursive: true });

    console.log(`Processing image variants for ${item.key}...`);
    await Promise.all([
      sharp(inputPath)
        .resize({ width: 420, height: 315, fit: 'cover' })
        .webp({ quality: 82 })
        .toFile(path.join(itemDir, 'thumb.webp')),
      sharp(inputPath)
        .resize({ width: 640 })
        .webp({ quality: 84 })
        .toFile(path.join(itemDir, 'mobile.webp')),
      sharp(inputPath)
        .resize({ width: 1024 })
        .webp({ quality: 85 })
        .toFile(path.join(itemDir, 'tablet.webp')),
      sharp(inputPath)
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 86 })
        .toFile(path.join(itemDir, 'desktop.webp')),
      sharp(inputPath)
        .resize({ width: 1280, withoutEnlargement: true })
        .avif({ quality: 65, effort: 2 })
        .toFile(path.join(itemDir, 'desktop.avif')),
    ]);

    if (item.makeVideo) {
      const mp4Path = path.join(itemDir, 'showcase.mp4');
      const streamM3u8 = path.join(hlsDir, 'stream.m3u8');
      const masterM3u8 = path.join(hlsDir, 'master.m3u8');
      const segPattern = path.join(hlsDir, 'seg_%03d.ts');

      console.log(`Generating cinematic HLS stream for ${item.key}...`);
      const zoomFilter =
        item.key === 'hero'
          ? `scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,zoompan=z='min(zoom+0.0008,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=180:s=1280x720:fps=30,format=yuv420p`
          : `scale=1600:1200:force_original_aspect_ratio=increase,crop=1600:1200,zoompan=z='min(zoom+0.0011,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=180:s=960x720:fps=30,format=yuv420p`;

      await execFileAsync('ffmpeg', [
        '-y',
        '-loop',
        '1',
        '-i',
        inputPath,
        '-vf',
        zoomFilter,
        '-t',
        String(item.durationSec),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '24',
        '-movflags',
        '+faststart',
        mp4Path,
      ]);

      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        mp4Path,
        '-c:v',
        'copy',
        '-hls_time',
        '2',
        '-hls_list_size',
        '0',
        '-hls_segment_filename',
        segPattern,
        '-f',
        'hls',
        streamM3u8,
      ]);

      const resolution = item.key === 'hero' ? '1280x720' : '960x720';
      await fs.writeFile(
        masterM3u8,
        `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=1800000,RESOLUTION=${resolution}\nstream.m3u8\n`,
        'utf8',
      );
    }
  }

  console.log('Studio media assets and HLS streams generated.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
