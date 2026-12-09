import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  BuiltPhotoProject,
  BuiltVideoProject,
  PhotoAspect,
  PhotoLighting,
  PhotoStyleGrade,
} from '../types/edge';
import {
  buildRealisticSceneSvg,
  getLightingPalette,
  renderRealisticPhotoToCanvas,
} from '../services/photoStudioEngine';
import { buildPhotoToVideoProject } from '../services/videoStudioEngine';
import {
  canvasToBlob,
  saveMediaToGalleryOrFile,
  triggerBlobDownload,
} from '../services/mediaDownload';
import { sound } from '../services/soundEffects';
import {
  Camera,
  Download,
  Image as ImageIcon,
  Sun,
  Smartphone,
  Check,
  Sparkles,
  RefreshCw,
  Maximize2,
  Minimize2,
  Film,
  X,
} from 'lucide-react';

interface InlinePhotoCardProps {
  photo: BuiltPhotoProject;
  onAnimateToVideo?: (video: BuiltVideoProject) => void;
}

const LIGHTING_OPTIONS: Array<{ value: PhotoLighting; label: string }> = [
  { value: 'golden-hour', label: 'Golden Hour' },
  { value: 'studio-rim', label: 'Studio Rim' },
  { value: 'neon-night', label: 'Neon Night' },
  { value: 'cosmic-glow', label: 'Cosmic Glow' },
  { value: 'overcast-soft', label: 'Natural Soft' },
];

const GRADE_OPTIONS: Array<{ value: PhotoStyleGrade; label: string }> = [
  { value: 'cinema-35mm', label: 'Cinema 35mm' },
  { value: 'vivid-hdr', label: 'Vivid HDR' },
  { value: 'warm-analog', label: 'Warm Analog' },
  { value: 'cyber-neon', label: 'Cyber Neon' },
  { value: 'noir-bw', label: 'Noir B&W' },
];

const ASPECT_OPTIONS: PhotoAspect[] = ['16:9', '4:3', '1:1', '9:16'];

export const InlinePhotoCard: React.FC<InlinePhotoCardProps> = ({ photo, onAnimateToVideo }) => {
  const [aspect, setAspect] = useState<PhotoAspect>(photo.aspectRatio || '16:9');
  const [lighting, setLighting] = useState<PhotoLighting>(photo.lighting || 'golden-hour');
  const [styleGrade, setStyleGrade] = useState<PhotoStyleGrade>(photo.styleGrade || 'cinema-35mm');
  const [seed, setSeed] = useState<number>(photo.seed || 1);
  const [resolution, setResolution] = useState<'hd' | '4k'>('hd');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fullscreenCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setAspect(photo.aspectRatio || '16:9');
    setLighting(photo.lighting || 'golden-hour');
    setStyleGrade(photo.styleGrade || 'cinema-35mm');
    setSeed(photo.seed || 1);
  }, [photo]);

  const effectivePhoto: BuiltPhotoProject = useMemo(() => {
    const palette =
      lighting === photo.lighting && photo.paletteColors
        ? photo.paletteColors
        : getLightingPalette(lighting, photo.theme);

    const recomposedSvg =
      !photo.sourceImage && seed !== (photo.seed || 1)
        ? buildRealisticSceneSvg(photo.title, photo.theme, lighting, palette, seed)
        : photo.sceneArtworkSvg;

    return {
      ...photo,
      aspectRatio: aspect,
      lighting,
      styleGrade,
      seed,
      paletteColors: palette,
      ...(recomposedSvg ? { sceneArtworkSvg: recomposedSvg } : {}),
    };
  }, [photo, aspect, lighting, styleGrade, seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderRealisticPhotoToCanvas(canvas, effectivePhoto, resolution);
  }, [effectivePhoto, resolution]);

  useEffect(() => {
    if (!isFullscreen) return;
    const fsCanvas = fullscreenCanvasRef.current;
    if (!fsCanvas) return;
    renderRealisticPhotoToCanvas(fsCanvas, effectivePhoto, resolution);
  }, [isFullscreen, effectivePhoto, resolution]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  const slugName =
    effectivePhoto.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'assf-photo';

  const handleSave = async (target: 'gallery' | 'png' | 'jpg') => {
    const canvas = canvasRef.current;
    if (!canvas || isSaving) return;
    setIsSaving(true);
    sound.playFlashTick();
    try {
      await renderRealisticPhotoToCanvas(canvas, effectivePhoto, resolution);
      const mime = target === 'jpg' ? 'image/jpeg' : 'image/png';
      const ext = target === 'jpg' ? 'jpg' : 'png';
      const blob = await canvasToBlob(canvas, mime, 0.95);
      const filename = `${slugName}-${resolution}.${ext}`;

      if (target === 'gallery') {
        const mode = await saveMediaToGalleryOrFile(blob, filename, effectivePhoto.title, true);
        setSavedNotice(mode === 'shared-gallery' ? 'Sent to Gallery / Photos' : `Saved ${filename}`);
      } else {
        triggerBlobDownload(blob, filename);
        setSavedNotice(`Saved ${filename}`);
      }
      sound.playOtaSuccess();
      setTimeout(() => setSavedNotice(null), 2600);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAnimate = () => {
    if (!onAnimateToVideo) return;
    sound.playOtaSuccess();
    const videoProject = buildPhotoToVideoProject(effectivePhoto);
    onAnimateToVideo(videoProject);
  };

  return (
    <div className="mt-3 rounded-xl border border-cyan-500/40 bg-slate-900/90 overflow-hidden shadow-lg">
      <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{effectivePhoto.title}</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-mono text-slate-300">
              {effectivePhoto.cameraLens}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">
            {aspect} · {resolution.toUpperCase()} · {GRADE_OPTIONS.find((g) => g.value === styleGrade)?.label} · Var #{seed}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-300">
            <Sun className="w-3 h-3 text-amber-400" />
            <select
              value={lighting}
              onChange={(e) => setLighting(e.target.value as PhotoLighting)}
              aria-label="Photo lighting"
              className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
            >
              {LIGHTING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-slate-950 text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-slate-300">
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <select
              value={styleGrade}
              onChange={(e) => setStyleGrade(e.target.value as PhotoStyleGrade)}
              aria-label="Optical film grade"
              className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
            >
              {GRADE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-slate-950 text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {!photo.sourceImage && (
            <button
              type="button"
              onClick={() => {
                sound.playFlashTick();
                setSeed((s) => (s % 4) + 1);
              }}
              className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] flex items-center gap-1"
              title="Re-compose lighting & variation"
            >
              <RefreshCw className="w-3 h-3 text-emerald-400" />
              <span>Var #{seed}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const idx = ASPECT_OPTIONS.indexOf(aspect);
              setAspect(ASPECT_OPTIONS[(idx + 1) % ASPECT_OPTIONS.length]);
            }}
            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[11px]"
            title="Cycle Aspect Ratio"
          >
            {aspect}
          </button>

          <button
            type="button"
            onClick={() => setResolution((r) => (r === 'hd' ? '4k' : 'hd'))}
            className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[11px] uppercase"
            title="Toggle HD / 4K Output"
          >
            {resolution}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="p-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
            title="Fullscreen Preview"
            aria-label="Fullscreen Preview"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {onAnimateToVideo && (
            <button
              type="button"
              onClick={handleAnimate}
              className="px-2.5 py-1 rounded bg-violet-500 hover:bg-violet-400 text-white font-bold text-[11px] flex items-center gap-1"
              title="Convert this photo into an animated multi-scene video"
            >
              <Film className="w-3 h-3" />
              <span>Animate → Video</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSave('gallery')}
            disabled={isSaving}
            className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            title="Save to device Gallery / Photos or Files"
          >
            <Smartphone className="w-3 h-3" />
            <span>{savedNotice ? 'Saved!' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave('png')}
            disabled={isSaving}
            className="px-2 py-1 rounded bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            title="Download lossless PNG file"
          >
            <Download className="w-3 h-3" />
            <span>.PNG</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave('jpg')}
            disabled={isSaving}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-semibold text-[11px] border border-slate-700 flex items-center gap-1"
            title="Download JPEG photo file"
          >
            <ImageIcon className="w-3 h-3" />
            <span>.JPG</span>
          </button>
        </div>
      </div>

      <div className="p-3 bg-slate-950 flex flex-col items-center gap-2 relative">
        <canvas
          ref={canvasRef}
          onClick={() => setIsFullscreen(true)}
          title="Click for Fullscreen Lightbox"
          className="max-h-[380px] w-auto max-w-full rounded-lg border border-slate-800 shadow-2xl cursor-zoom-in"
        />
        {savedNotice && (
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-1 rounded-md">
            <Check className="w-3 h-3" />
            <span>{savedNotice}</span>
          </div>
        )}
      </div>

      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col p-4 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Fullscreen photo preview: ${effectivePhoto.title}`}
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">{effectivePhoto.title}</h3>
              <p className="text-xs text-slate-400 truncate">{effectivePhoto.caption}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onAnimateToVideo && (
                <button
                  type="button"
                  onClick={() => {
                    setIsFullscreen(false);
                    handleAnimate();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Animate → Video</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSave('png')}
                disabled={isSaving}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {resolution.toUpperCase()} .PNG</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                title="Close Fullscreen"
                aria-label="Close Fullscreen"
              >
                <Minimize2 className="w-4 h-4 hidden sm:inline" />
                <X className="w-4 h-4 sm:hidden" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-hidden py-4">
            <canvas
              ref={fullscreenCanvasRef}
              className="max-h-full max-w-full w-auto h-auto rounded-xl border border-slate-800 shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
