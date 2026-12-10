import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { Language } from '../../types';
import automationVideo from '../../ai.mp4';

export type AiAutomationVideoProps = {
  language: Language;
  source?: string;
  poster?: string;
  captions?: { src: string; language: string; label: string };
};

type PlaybackRequest = 'manual' | 'automatic';

const labels = {
  en: { brand: 'ZIYOTECH', title: 'AI & AUTOMATION', tagline: 'Intelligent Technology. Smarter Business.', description: 'Discover how ZiyoTech transforms customer communication, product sales and everyday business operations through intelligent automation.', play: 'Play AI and Automation video', playbackError: 'Video playback could not start. Activate play to try again.' },
  ru: { brand: 'ZIYOTECH', title: 'AI И АВТОМАТИЗАЦИЯ', tagline: 'Интеллектуальные технологии. Эффективный бизнес.', description: 'Узнайте, как ZiyoTech меняет общение с клиентами, продажи и повседневные бизнес-процессы с помощью интеллектуальной автоматизации.', play: 'Воспроизвести видео об AI и автоматизации', playbackError: 'Не удалось начать воспроизведение. Нажмите кнопку запуска и повторите попытку.' },
  uz: { brand: 'ZIYOTECH', title: 'AI VA AVTOMATLASHTIRISH', tagline: 'Aqlli texnologiya. Samaraliroq biznes.', description: 'ZiyoTech mijozlar bilan muloqot, mahsulot savdosi va kundalik biznes jarayonlarini aqlli avtomatlashtirish orqali qanday yaxshilashini ko‘ring.', play: 'AI va avtomatlashtirish videosini ijro etish', playbackError: 'Videoni ijro etib bo‘lmadi. Qayta urinish uchun ijro tugmasini bosing.' },
} as const;

/** Hover playback mirrors the services showcase: pause on pointer leave, resume on re-entry, and preserve manual pause. */
export const AiAutomationVideo: React.FC<AiAutomationVideoProps> = ({ language, source = automationVideo, poster, captions }) => {
  const t = labels[language] || labels.uz;
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const startedRef = useRef(false);
  const hoverCapableRef = useRef(false);
  const pointerInsideRef = useRef(false);
  const manualPausedRef = useRef(false);
  const automaticPauseRef = useRef(false);
  const playPendingRef = useRef(false);
  const requestIdRef = useRef(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [coverVisible, setCoverVisible] = useState(true);
  const [playbackError, setPlaybackError] = useState(false);

  const isImmersivePlayback = useCallback(() => {
    const video = videoRef.current;
    const container = containerRef.current;
    const mode = (video as (HTMLVideoElement & { webkitPresentationMode?: string }) | null)?.webkitPresentationMode;
    return Boolean(video && (
      document.fullscreenElement === video ||
      (document.fullscreenElement && container?.contains(document.fullscreenElement)) ||
      document.pictureInPictureElement === video ||
      mode === 'picture-in-picture'
    ));
  }, []);

  const requestPlayback = useCallback(async (request: PlaybackRequest) => {
    const video = videoRef.current;
    if (!video) return;
    if (request === 'automatic' && (!hoverCapableRef.current || manualPausedRef.current)) return;
    if (request === 'manual') {
      if (!startedRef.current || video.ended) video.currentTime = 0;
      startedRef.current = true;
      setHasStarted(true);
      manualPausedRef.current = false;
      setPlaybackError(false);
    }
    if (playPendingRef.current) return;

    const requestId = ++requestIdRef.current;
    playPendingRef.current = true;
    video.muted = false;
    try {
      await video.play();
      if (requestId !== requestIdRef.current) return;
      playPendingRef.current = false;
      startedRef.current = true;
      manualPausedRef.current = false;
      setHasStarted(true);
      setPlaybackError(false);
      setCoverVisible(false);
    } catch {
      if (requestId !== requestIdRef.current) return;
      playPendingRef.current = false;
      manualPausedRef.current = request === 'automatic';
      setPlaybackError(true);
      setCoverVisible(true);
    }
  }, []);

  const pauseForPointerLeave = useCallback(() => {
    const video = videoRef.current;
    if (!video || manualPausedRef.current || isImmersivePlayback()) return;
    if (playPendingRef.current) {
      requestIdRef.current += 1;
      playPendingRef.current = false;
      if (!video.paused) {
        automaticPauseRef.current = true;
        video.pause();
      }
      return;
    }
    if (!startedRef.current) return;
    if (video.paused && !playPendingRef.current) return;
    requestIdRef.current += 1;
    playPendingRef.current = false;
    automaticPauseRef.current = true;
    video.pause();
  }, [isImmersivePlayback]);

  const handlePointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!hoverCapableRef.current || event.pointerType === 'touch') return;
    pointerInsideRef.current = true;
    if (!manualPausedRef.current) void requestPlayback('automatic');
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!hoverCapableRef.current || event.pointerType === 'touch') return;
    pointerInsideRef.current = false;
    pauseForPointerLeave();
  };

  const handleVideoPlay = () => {
    if (automaticPauseRef.current) {
      videoRef.current?.pause();
      return;
    }
    if (hoverCapableRef.current && !pointerInsideRef.current && !manualPausedRef.current) {
      automaticPauseRef.current = true;
      videoRef.current?.pause();
      return;
    }
    startedRef.current = true;
    manualPausedRef.current = false;
    setHasStarted(true);
    setPlaybackError(false);
    setCoverVisible(false);
  };

  const handleVideoPause = () => {
    if (automaticPauseRef.current) {
      automaticPauseRef.current = false;
      setCoverVisible(true);
      return;
    }
    if (videoRef.current && !videoRef.current.ended) manualPausedRef.current = true;
  };

  const handleVideoEnded = () => {
    const video = videoRef.current;
    if (video) video.currentTime = 0;
    requestIdRef.current += 1;
    playPendingRef.current = false;
    startedRef.current = false;
    manualPausedRef.current = false;
    automaticPauseRef.current = false;
    setHasStarted(false);
    setPlaybackError(false);
    setCoverVisible(true);
  };

  const handleVideoError = () => {
    requestIdRef.current += 1;
    playPendingRef.current = false;
    manualPausedRef.current = true;
    setPlaybackError(true);
    setCoverVisible(true);
    videoRef.current?.pause();
  };

  useEffect(() => {
    const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const updateHoverCapability = () => {
      hoverCapableRef.current = hoverQuery.matches;
      if (!hoverQuery.matches) pointerInsideRef.current = false;
    };
    const video = videoRef.current;
    const handleImmersiveExit = () => {
      if (!isImmersivePlayback() && !pointerInsideRef.current) pauseForPointerLeave();
    };
    updateHoverCapability();
    hoverQuery.addEventListener('change', updateHoverCapability);
    document.addEventListener('fullscreenchange', handleImmersiveExit);
    video?.addEventListener('leavepictureinpicture', handleImmersiveExit);
    return () => {
      hoverQuery.removeEventListener('change', updateHoverCapability);
      document.removeEventListener('fullscreenchange', handleImmersiveExit);
      video?.removeEventListener('leavepictureinpicture', handleImmersiveExit);
      requestIdRef.current += 1;
      video?.pause();
    };
  }, [isImmersivePlayback, pauseForPointerLeave]);

  return <div
    ref={containerRef}
    onPointerEnter={handlePointerEnter}
    onPointerLeave={handlePointerLeave}
    className="relative mx-auto aspect-video w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-700 bg-[#050912] shadow-2xl shadow-black/30"
  >
    <video
      ref={videoRef}
      className="absolute inset-0 h-full w-full bg-black object-contain"
      src={source}
      poster={poster}
      controls={hasStarted && !coverVisible}
      playsInline
      preload="metadata"
      onPlay={handleVideoPlay}
      onPause={handleVideoPause}
      onEnded={handleVideoEnded}
      onError={handleVideoError}
      aria-label={t.title}
    >
      {captions && <track kind="captions" src={captions.src} srcLang={captions.language} label={captions.label} default />}
    </video>

    <div className={`absolute inset-0 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-950 via-[#0b1223] to-[#050912] px-5 py-6 text-center transition-opacity duration-300 motion-reduce:transition-none ${coverVisible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      <div className="pointer-events-none absolute inset-0 opacity-20" aria-hidden="true"><div className="absolute left-[15%] top-1/2 h-px w-[70%] bg-gradient-to-r from-transparent via-cyan-300 to-transparent" /><div className="absolute left-1/2 top-[15%] h-[70%] w-px bg-gradient-to-b from-transparent via-indigo-300 to-transparent" /></div>
      <div className="relative flex flex-col items-center">
        <img src="/assets/ziyotech_logo.jpg" alt="ZiyoTech" className="mb-3 h-12 w-12 rounded-xl border border-white/10 object-cover shadow-lg shadow-cyan-950/40 sm:h-14 sm:w-14" />
        <p className="text-[9px] font-bold tracking-[.3em] text-cyan-100">{t.brand}</p>
        <h4 className="mt-1 text-lg font-black tracking-[.16em] text-white sm:text-2xl">{t.title}</h4>
        <p className="mt-1 text-[10px] font-medium text-cyan-200 sm:text-xs">{t.tagline}</p>
        <p className="mt-2 max-w-2xl text-[10px] leading-relaxed text-slate-300 sm:text-xs">{t.description}</p>
        {playbackError && <p role="status" className="mt-2 text-[9px] text-amber-200">{t.playbackError}</p>}
        <button type="button" aria-label={t.play} onClick={() => void requestPlayback('manual')} className="mt-3 grid h-10 w-10 place-items-center rounded-full border border-cyan-200/50 bg-cyan-700/80 text-white shadow-lg shadow-cyan-950/40 transition-colors hover:bg-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 motion-reduce:transition-none sm:h-12 sm:w-12">
          <Play aria-hidden="true" className="ml-0.5 h-4 w-4 fill-current sm:h-5 sm:w-5" />
        </button>
      </div>
    </div>
  </div>;
};
