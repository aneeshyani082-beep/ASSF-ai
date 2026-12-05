import React from 'react';
import {
  BuiltPosterData,
  BuiltReportData,
  BuiltVisualSvgData,
  PosterThemeKey,
} from '../types/edge';
import { downloadReportPdf, printReportHtml } from '../services/pdfExport';
import {
  rasterizeSvgStringToBlob,
  saveMediaToGalleryOrFile,
  triggerBlobDownload,
} from '../services/mediaDownload';
import { sound } from '../services/soundEffects';
import {
  FileText,
  FileDown,
  Printer,
  Image as ImageIcon,
  Download,
  ExternalLink,
  Network,
  Smartphone,
} from 'lucide-react';

const INLINE_POSTER_THEMES: Record<
  PosterThemeKey,
  { bg: string; border: string; accent: string; badgeBg: string; badgeText: string; text: string; muted: string }
> = {
  cyan: {
    bg: 'bg-gradient-to-br from-slate-950 via-cyan-950 to-slate-900',
    border: 'border-cyan-500/40',
    accent: 'text-cyan-300',
    badgeBg: 'bg-cyan-400',
    badgeText: 'text-slate-950',
    text: 'text-white',
    muted: 'text-slate-300',
  },
  indigo: {
    bg: 'bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900',
    border: 'border-indigo-500/40',
    accent: 'text-indigo-300',
    badgeBg: 'bg-indigo-400',
    badgeText: 'text-slate-950',
    text: 'text-white',
    muted: 'text-slate-300',
  },
  emerald: {
    bg: 'bg-gradient-to-br from-emerald-950 via-slate-950 to-teal-950',
    border: 'border-emerald-500/40',
    accent: 'text-emerald-300',
    badgeBg: 'bg-emerald-400',
    badgeText: 'text-slate-950',
    text: 'text-emerald-50',
    muted: 'text-emerald-200/80',
  },
  sunset: {
    bg: 'bg-gradient-to-br from-zinc-950 via-amber-950 to-stone-950',
    border: 'border-amber-500/40',
    accent: 'text-amber-300',
    badgeBg: 'bg-amber-400',
    badgeText: 'text-zinc-950',
    text: 'text-amber-50',
    muted: 'text-amber-200/80',
  },
  ivory: {
    bg: 'bg-gradient-to-br from-stone-100 to-stone-200',
    border: 'border-stone-400',
    accent: 'text-slate-800',
    badgeBg: 'bg-slate-900',
    badgeText: 'text-white',
    text: 'text-slate-950',
    muted: 'text-slate-600',
  },
};

export const InlineReportCard: React.FC<{
  report: BuiltReportData;
  onOpenInStudio?: (topic: string) => void;
}> = ({ report, onOpenInStudio }) => {
  return (
    <div className="mt-3 rounded-xl border border-indigo-500/40 bg-slate-900/90 overflow-hidden">
      <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{report.title}</span>
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{report.subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              downloadReportPdf(report);
            }}
            className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
          >
            <FileDown className="w-3 h-3" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              printReportHtml(report);
            }}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] flex items-center gap-1 border border-slate-700"
          >
            <Printer className="w-3 h-3" />
            <span>Print</span>
          </button>
          {onOpenInStudio && (
            <button
              type="button"
              onClick={() => onOpenInStudio(report.title)}
              className="px-2.5 py-1 rounded bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-[11px] flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Studio</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        <p className="text-slate-300 leading-relaxed font-sans">{report.executiveSummary}</p>

        {report.keyMetrics?.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {report.keyMetrics.slice(0, 4).map((m, i) => (
              <div key={i} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                <div className="text-[10px] text-slate-400 truncate">{m.label}</div>
                <div className="text-sm font-bold text-white mt-0.5">{m.value}</div>
                <div className="text-[10px] text-emerald-400 mt-0.5 truncate">{m.trend}</div>
              </div>
            ))}
          </div>
        )}

        {report.recommendations?.length > 0 && (
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
              Key Recommendations
            </div>
            {report.recommendations.slice(0, 3).map((rec, i) => (
              <div key={i} className="text-[11px] text-slate-300 font-sans">
                • {rec}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const InlinePosterCard: React.FC<{
  poster: BuiltPosterData;
  onOpenInStudio?: (topic: string) => void;
}> = ({ poster, onOpenInStudio }) => {
  const t = INLINE_POSTER_THEMES[poster.theme] || INLINE_POSTER_THEMES.cyan;

  const buildPosterSvgMarkup = () => {
    const esc = (s: string) => s.replace(/[<>&"]/g, '');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
      <defs>
        <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#020617"/><stop offset="55%" stop-color="#083344"/><stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <radialGradient id="pglow" cx="80%" cy="25%" r="55%">
          <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.35"/><stop offset="100%" stop-color="#020617" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="675" rx="24" fill="url(#pbg)"/>
      <rect width="1200" height="675" rx="24" fill="url(#pglow)"/>
      <rect x="56" y="56" width="210" height="38" rx="8" fill="#22d3ee"/>
      <text x="161" y="81" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="#020617">${esc(poster.badge)}</text>
      <text x="56" y="156" font-family="monospace" font-size="20" font-weight="bold" fill="#22d3ee">${esc(poster.brand)}</text>
      <text x="56" y="255" font-family="sans-serif" font-size="56" font-weight="bold" fill="#ffffff">${esc(poster.headline)}</text>
      <text x="56" y="325" font-family="sans-serif" font-size="24" fill="#cbd5e1">${esc(poster.subheadline.slice(0, 72))}</text>
      <rect x="56" y="420" width="260" height="62" rx="12" fill="#22d3ee"/>
      <text x="186" y="458" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#020617">${esc(poster.cta)}</text>
      <text x="56" y="616" font-family="monospace" font-size="16" fill="#94a3b8">${esc(poster.footerNote)}</text>
    </svg>`;
  };

  const slug = poster.headline.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'assf-poster';

  const handleDownloadPosterSvg = () => {
    sound.playFlashTick();
    triggerBlobDownload(new Blob([buildPosterSvgMarkup()], { type: 'image/svg+xml' }), `${slug}.svg`);
    sound.playOtaSuccess();
  };

  const handleSavePosterPng = async (toGallery: boolean) => {
    sound.playFlashTick();
    const blob = await rasterizeSvgStringToBlob(buildPosterSvgMarkup(), 1200, 675, 'image/png');
    if (toGallery) {
      await saveMediaToGalleryOrFile(blob, `${slug}.png`, poster.headline, true);
    } else {
      triggerBlobDownload(blob, `${slug}.png`);
    }
    sound.playOtaSuccess();
  };

  return (
    <div className={`mt-3 rounded-xl border ${t.border} ${t.bg} overflow-hidden shadow-lg`}>
      <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Commercial Poster · {poster.brand}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSavePosterPng(true)}
            className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
          >
            <Smartphone className="w-3 h-3" />
            <span>Gallery</span>
          </button>
          <button
            type="button"
            onClick={() => handleSavePosterPng(false)}
            className="px-2 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            <span>.PNG</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPosterSvg}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] border border-slate-700"
          >
            .SVG
          </button>
          {onOpenInStudio && (
            <button
              type="button"
              onClick={() => onOpenInStudio(`${poster.headline} - ${poster.subheadline}`)}
              className="px-2.5 py-1 rounded bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-[11px]"
            >
              Studio
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-4 font-sans">
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-mono font-bold tracking-widest uppercase ${t.accent}`}>
            {poster.brand}
          </span>
          <span className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${t.badgeBg} ${t.badgeText}`}>
            {poster.badge}
          </span>
        </div>

        <h3 className={`text-2xl font-extrabold tracking-tight leading-tight ${t.text}`}>
          {poster.headline}
        </h3>
        <p className={`text-sm leading-relaxed max-w-xl ${t.muted}`}>{poster.subheadline}</p>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <span className={`inline-block px-4 py-2 rounded-lg text-xs font-bold ${t.badgeBg} ${t.badgeText}`}>
            {poster.cta}
          </span>
          <span className={`text-[11px] font-mono ${t.muted}`}>{poster.footerNote}</span>
        </div>
      </div>
    </div>
  );
};

export const InlineSvgVisualCard: React.FC<{ visual: BuiltVisualSvgData }> = ({ visual }) => {
  const slug = visual.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'assf-diagram';

  const handleDownloadSvg = () => {
    sound.playFlashTick();
    triggerBlobDownload(new Blob([visual.svgCode], { type: 'image/svg+xml' }), `${slug}.svg`);
    sound.playOtaSuccess();
  };

  const handleSavePng = async (toGallery: boolean) => {
    sound.playFlashTick();
    const blob = await rasterizeSvgStringToBlob(visual.svgCode, 1280, 560, 'image/png');
    if (toGallery) {
      await saveMediaToGalleryOrFile(blob, `${slug}.png`, visual.title, true);
    } else {
      triggerBlobDownload(blob, `${slug}.png`);
    }
    sound.playOtaSuccess();
  };

  return (
    <div className="mt-3 rounded-xl border border-emerald-500/40 bg-slate-900/90 overflow-hidden">
      <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <Network className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{visual.title}</span>
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{visual.summary}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSavePng(true)}
            className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
          >
            <Smartphone className="w-3 h-3" />
            <span>Gallery</span>
          </button>
          <button
            type="button"
            onClick={() => handleSavePng(false)}
            className="px-2 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            <span>.PNG</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-[11px] border border-slate-700"
          >
            .SVG
          </button>
        </div>
      </div>
      <div
        className="p-3 bg-slate-950 overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: visual.svgCode }}
      />
    </div>
  );
};
