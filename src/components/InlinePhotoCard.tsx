import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  BuiltPhotoProject,
  PhotoAspect,
  PhotoLighting,
} from '../types/edge';
import {
  getLightingPalette,
  renderRealisticPhotoToCanvas,
} from '../services/photoStudioEngine';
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
} from 'lucide-react';

interface InlinePhotoCardProps {
  photo: BuiltPhotoProject;
}

const LIGHTING_OPTIONS: Array<{ value: PhotoLighting; label: string }> = [
  { value: 'golden-hour', label: 'Golden Hour' },
  { value: 'studio-rim', label: 'Studio Rim' },
  { value: 'neon-night', label: 'Neon Night' },
  { value: 'cosmic-glow', label: 'Cosmic Glow' },
  { value: 'overcast-soft', label: 'Natural Soft' },
];

const ASPECT_OPTIONS: PhotoAspect[] = ['16:9', '4:3', '1:1', '9:16'];

export const InlinePhotoCard: React.FC<InlinePhotoCardProps> = ({ photo }) => {
  const [aspect, setAspect] = useState<PhotoAspect>(photo.aspectRatio || '16:9');
  const [lighting, setLighting] = useState<PhotoLighting>(photo.lighting || 'golden-hour');
  const [resolution, setResolution] = useState<'hd' | '4k'>('hd');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setAspect(photo.aspectRatio || '16:9');
    setLighting(photo.lighting || 'golden-hour');
  }, [photo]);

  const effectivePhoto: BuiltPhotoProject = useMemo(
    () => ({
      ...photo,
      aspectRatio: aspect,
      lighting,
      paletteColors:
        lighting === photo.lighting && photo.paletteColors
          ? photo.paletteColors
          : getLightingPalette(lighting, photo.theme),
    }),
    [photo, aspect, lighting]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderRealisticPhotoToCanvas(canvas, effectivePhoto, resolution);
  }, [effectivePhoto, resolution]);

  const slugName =
    effectivePhoto.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'assf-photo';

  const handleSave = async (target: 'gallery' | 'png' | 'jpg') => {
    const canvas = canvasRef.current;
    if (!canvas || isSaving) return;
    setIsSaving(true);
    sound.playFlashTick();
    try {
      // Ensure latest 4K/HD resolution buffer is rendered cleanly before export
      await renderRealisticPhotoToCanvas(canvas, effectivePhoto, resolution);
      const mime = target === 'jpg' ? 'image/jpeg' : 'image/png';
      const ext = target === 'jpg' ? 'jpg' : 'png';
      const blob = await canvasToBlob(canvas, mime, 0.95);
      const filename = `${slugName}.${ext}`;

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
            Realistic AI Photo · {aspect} · {resolution.toUpperCase()}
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
            onClick={() => handleSave('gallery')}
            disabled={isSaving}
            className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            title="Save to device Gallery / Photos or Files"
          >
            <Smartphone className="w-3 h-3" />
            <span>{savedNotice ? 'Saved!' : 'Save to Gallery'}</span>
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
          className="max-h-[380px] w-auto max-w-full rounded-lg border border-slate-800 shadow-2xl"
        />
        {savedNotice && (
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-1 rounded-md">
            <Check className="w-3 h-3" />
            <span>{savedNotice}</span>
          </div>
        )}
      </div>
    </div>
  );
};
