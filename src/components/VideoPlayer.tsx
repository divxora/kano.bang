import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Hls from 'hls.js';
import { Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface VideoPlayerProps {
  hlsUrl?: string | null;
  fallbackUrl?: string | null;
  posterUrl?: string | null;
  title: string;
  autoPlayMuted?: boolean;
  loop?: boolean;
  minimal?: boolean;
  className?: string;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function VideoPlayer({
  hlsUrl,
  fallbackUrl,
  posterUrl,
  title,
  autoPlayMuted = false,
  loop = false,
  minimal = false,
  className = '',
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(autoPlayMuted);
  const [volume, setVolume] = useState(autoPlayMuted ? 0 : 0.85);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [controlsVisible, setControlsVisible] = useState(!autoPlayMuted);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setStreamError(null);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const activeSource = hlsUrl || fallbackUrl;
    if (!activeSource) return;

    const isHlsSource = activeSource.endsWith('.m3u8');

    if (isHlsSource && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        capLevelToPlayerSize: true,
        startLevel: -1,
      });
      hlsRef.current = hls;
      hls.loadSource(activeSource);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (autoPlayMuted) {
          video.muted = true;
          video.play().catch(() => {});
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && fallbackUrl) {
            hls.destroy();
            hlsRef.current = null;
            video.src = fallbackUrl;
            video.load();
          } else {
            setStreamError('Unable to load video stream.');
          }
        }
      });
    } else if (isHlsSource && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = activeSource;
      if (autoPlayMuted) {
        video.muted = true;
        video.play().catch(() => {});
      }
    } else if (fallbackUrl) {
      video.src = fallbackUrl;
      if (autoPlayMuted) {
        video.muted = true;
        video.play().catch(() => {});
      }
    } else {
      video.src = activeSource;
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [hlsUrl, fallbackUrl, autoPlayMuted]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      video.play().catch(() => setStreamError('Playback blocked by browser. Click play again.'));
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      setVolume(0.75);
      video.volume = 0.75;
    }
  };

  const handleVolumeChange = (nextVal: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = nextVal;
    video.muted = nextVal === 0;
    setVolume(nextVal);
    setIsMuted(nextVal === 0);
  };

  const handleSeek = (nextTime: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(duration)) return;
    const clamped = Math.max(0, Math.min(duration, nextTime));
    video.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (minimal) return;
    switch (e.key.toLowerCase()) {
      case ' ':
      case 'k':
        e.preventDefault();
        togglePlay();
        break;
      case 'm':
        e.preventDefault();
        toggleMute();
        break;
      case 'f':
        e.preventDefault();
        toggleFullscreen();
        break;
      case 'arrowleft':
        e.preventDefault();
        handleSeek(currentTime - 2);
        break;
      case 'arrowright':
        e.preventDefault();
        handleSeek(currentTime + 2);
        break;
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={minimal ? -1 : 0}
      role="region"
      aria-label={`Video player: ${title}`}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setControlsVisible(true)}
      onMouseLeave={() => !isPlaying && !minimal ? setControlsVisible(true) : setControlsVisible(autoPlayMuted ? false : true)}
      className={`group relative overflow-hidden bg-[#111214] select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] ${className}`}
    >
      <video
        ref={videoRef}
        poster={posterUrl ?? undefined}
        playsInline
        loop={loop}
        muted={isMuted}
        preload="metadata"
        aria-label={title}
        onClick={minimal ? undefined : togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => setIsBuffering(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        className={`h-full w-full object-cover ${minimal ? 'pointer-events-none' : 'cursor-pointer'}`}
      />

      {streamError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-4 text-center text-white">
          <p className="text-sm font-medium">{streamError}</p>
          <button
            type="button"
            onClick={() => {
              setStreamError(null);
              videoRef.current?.load();
              videoRef.current?.play().catch(() => {});
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-neutral-900 hover:bg-neutral-200 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry playback
          </button>
        </div>
      )}

      {!minimal && !isPlaying && !streamError && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={`Play ${title}`}
          className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-[#141517] shadow-xl transition-transform duration-200 group-hover:scale-105">
            <Play className="ml-1 h-6 w-6 fill-current" />
          </span>
        </button>
      )}

      {!minimal && isBuffering && isPlaying && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="h-9 w-9 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        </div>
      )}

      {!minimal && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3 pt-10 transition-opacity duration-200 ${
            controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {/* Progress Bar */}
          <div className="relative mb-3 flex h-4 items-center">
            <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25">
              <div
                className="absolute inset-y-0 left-0 bg-white/40 transition-all"
                style={{ width: `${bufferedPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-white"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.05}
              value={currentTime}
              aria-label="Seek video position"
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <div className="flex items-center justify-between gap-4 text-white">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                  className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  aria-label="Volume level"
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  className="hidden h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/30 accent-white sm:block"
                />
              </div>

              <span className="font-mono text-xs tabular-nums text-white/90">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {hlsUrl && (
                <span className="font-mono text-[11px] tracking-wide text-white/75">HLS</span>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
