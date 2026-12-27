import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CheckCircle2, Film, ImagePlus, Loader2, Upload, XCircle } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import type { MediaAsset } from '../types.ts';

interface MediaUploaderProps {
  productId: number;
  onAssetUploaded: (asset: MediaAsset) => void;
}

interface UploadTask {
  id: string;
  fileName: string;
  fileType: 'image' | 'video';
  progress: number;
  phase: 'uploading' | 'processing' | 'done' | 'error';
  error?: string;
}

const ACCEPTED_TYPES =
  'image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm';

export function MediaUploader({ productId, onAssetUploaded }: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [tasks, setTasks] = useState<UploadTask[]>([]);

  const updateTask = (id: string, patch: Partial<UploadTask>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const uploadSingleFile = async (file: File) => {
    const taskId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const isVideo = file.type.startsWith('video/');

    setTasks((prev) => [
      {
        id: taskId,
        fileName: file.name,
        fileType: isVideo ? 'video' : 'image',
        progress: 0,
        phase: 'uploading',
      },
      ...prev,
    ]);

    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Sign in with Google to upload media.');
      }
      const token = await user.getIdToken();

      const formData = new FormData();
      formData.append('productId', String(productId));
      formData.append('altText', file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '));
      formData.append('file', file);

      const uploadedAsset = await new Promise<MediaAsset>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/media/upload');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.round((event.loaded / event.total) * 100);
            updateTask(taskId, {
              progress: pct,
              phase: pct >= 99 ? 'processing' : 'uploading',
            });
          }
        };

        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300 && parsed.asset) {
              resolve(parsed.asset as MediaAsset);
            } else {
              reject(new Error(parsed.error || 'Upload failed.'));
            }
          } catch {
            reject(new Error('Unexpected server response during upload.'));
          }
        };

        xhr.onerror = () => reject(new Error('Network error while uploading media.'));
        xhr.send(formData);
      });

      updateTask(taskId, { progress: 100, phase: 'done' });
      onAssetUploaded(uploadedAsset);
    } catch (err) {
      updateTask(taskId, {
        phase: 'error',
        error: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    Array.from(fileList).forEach((file) => {
      void uploadSingleFile(file);
    });
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        aria-label="Drop images or videos to upload"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
          isDragging
            ? 'border-[#1d4ed8] bg-[#1d4ed8]/5'
            : 'border-[#CFCFCC] bg-[#FAF9F8] hover:border-[#141517] dark:border-[#32363D] dark:bg-[#191B1F] dark:hover:border-white'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          onChange={onFileChange}
          className="hidden"
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#ECECEB] text-[#141517] dark:bg-[#24282E] dark:text-white">
          <Upload className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-[#141517] dark:text-white">
          Drop images or videos here, or click to browse
        </p>
        <p className="mt-1.5 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
          JPG, PNG, WebP auto-generate responsive AVIF &amp; WebP sizes · MP4, MOV transcode to adaptive HLS (.m3u8)
        </p>
      </div>

      {tasks.length > 0 && (
        <ul className="divide-y divide-[#E2E2E0] border-t border-b border-[#E2E2E0] dark:divide-[#26292E] dark:border-[#26292E]">
          {tasks.slice(0, 6).map((task) => (
            <li key={task.id} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {task.fileType === 'video' ? (
                    <Film className="h-4 w-4 shrink-0 text-[#5C5F66] dark:text-[#9BA0A8]" />
                  ) : (
                    <ImagePlus className="h-4 w-4 shrink-0 text-[#5C5F66] dark:text-[#9BA0A8]" />
                  )}
                  <span className="truncate text-sm font-medium text-[#141517] dark:text-white">
                    {task.fileName}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs">
                  {task.phase === 'uploading' && (
                    <span className="font-mono tabular-nums text-[#5C5F66] dark:text-[#9BA0A8]">
                      {task.progress}%
                    </span>
                  )}
                  {task.phase === 'processing' && (
                    <span className="inline-flex items-center gap-1.5 text-[#1d4ed8] dark:text-blue-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {task.fileType === 'video' ? 'Transcoding HLS' : 'Optimizing WebP/AVIF'}
                    </span>
                  )}
                  {task.phase === 'done' && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </span>
                  )}
                  {task.phase === 'error' && (
                    <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                      <XCircle className="h-3.5 w-3.5" />
                      Failed
                    </span>
                  )}
                </div>
              </div>
              {(task.phase === 'uploading' || task.phase === 'processing') && (
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#ECECEB] dark:bg-[#24282E]">
                  <div
                    className="h-full bg-[#1d4ed8] transition-all duration-150"
                    style={{ width: `${task.phase === 'processing' ? 100 : task.progress}%` }}
                  />
                </div>
              )}
              {task.error && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{task.error}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
