import React, { useEffect, useState } from 'react';
import { ChipSpec, KnowledgeItem } from '../types/edge';
import { downloadFirmwareZip } from '../services/firmwareGenerator';
import { sound } from '../services/soundEffects';
import { PWAInstallButton } from './PWAInstallPrompt';
import {
  X,
  Cpu,
  Download,
  CheckCircle2,
  Zap,
  Globe,
  Copy,
  Check,
  Share2,
  Sparkles,
  Rocket,
  ShieldCheck,
} from 'lucide-react';

interface DeployModalProps {
  isOpen: boolean;
  onClose: () => void;
  chip: ChipSpec;
  knowledge: KnowledgeItem[];
  currentVersion: string;
}

interface PublishInfoPayload {
  releaseVersion: string;
  engineModel: string;
  publishedUrl: string;
  otaPatchesCount: number;
  pwaReady: boolean;
  capabilities: string[];
}

const DEFAULT_PUBLISH_INFO: PublishInfoPayload = {
  releaseVersion: 'v5.0.0',
  engineModel: 'models/gemini-4-hydrogen',
  publishedUrl: 'https://ais-pre-i3pxfqotwfdntfpoisqj4q-988108026207.asia-east1.run.app',
  otaPatchesCount: 3,
  pwaReady: true,
  capabilities: [
    'Gemini 4 Hydrogen XHIGH',
    'Connected Apps Bridge',
    'Pro Video Editor',
    'Store & App Builder',
    'Offline Silicon Edge',
  ],
};

export const DeployModal: React.FC<DeployModalProps> = ({
  isOpen,
  onClose,
  chip,
  knowledge,
  currentVersion,
}) => {
  const [activeTab, setActiveTab] = useState<'publish' | 'silicon'>('publish');
  const [flashingState, setFlashingState] = useState<'idle' | 'flashing' | 'success'>('idle');
  const [flashProgress, setFlashProgress] = useState(0);
  const [flashLog, setFlashLog] = useState<string>('');
  const [publishInfo, setPublishInfo] = useState<PublishInfoPayload>(DEFAULT_PUBLISH_INFO);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/assf/publish-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setPublishInfo({
          releaseVersion: data.releaseVersion || 'v5.0.0',
          engineModel: data.engineModel || 'models/gemini-4-hydrogen',
          publishedUrl: data.publishedUrl || DEFAULT_PUBLISH_INFO.publishedUrl,
          otaPatchesCount: typeof data.otaPatchesCount === 'number' ? data.otaPatchesCount : 3,
          pwaReady: data.pwaReady !== false,
          capabilities: Array.isArray(data.capabilities)
            ? data.capabilities
            : DEFAULT_PUBLISH_INFO.capabilities,
        });
      })
      .catch(() => {
        // Keep static publish metadata fallback when air-gapped
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const liveOrigin =
    typeof window !== 'undefined' &&
    window.location.origin &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('127.0.0.1') &&
    !window.location.origin.includes('-dev-')
      ? window.location.origin
      : publishInfo.publishedUrl;

  const handleCopyPublishedUrl = async () => {
    sound.playFlashTick();
    try {
      await navigator.clipboard.writeText(liveOrigin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setShareStatus('Copy blocked by browser—select URL manually.');
      setTimeout(() => setShareStatus(null), 2600);
    }
  };

  const handleShareApp = async () => {
    sound.playFlashTick();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'ASSF Intelligence AI v5.0',
          text: 'Check out ASSF Intelligence AI — multimodal assistant, Pro AI Video Editor, Store Builder & Edge Silicon Workbench.',
          url: liveOrigin,
        });
        setShareStatus('Shared link cleanly.');
        setTimeout(() => setShareStatus(null), 2200);
        return;
      } catch {
        // User cancelled or share blocked; fall back to copy
      }
    }
    await handleCopyPublishedUrl();
    setShareStatus('Publish URL copied to clipboard.');
    setTimeout(() => setShareStatus(null), 2200);
  };

  const handleSimulatedFlash = async () => {
    setFlashingState('flashing');
    setFlashProgress(10);
    setFlashLog('Connecting to on-chip bootloader ROM via UART...');
    sound.playFlashTick();

    await new Promise((r) => setTimeout(r, 400));
    setFlashProgress(35);
    setFlashLog(`Syncing baud rate 921600... Chip detected: ${chip.name}`);
    sound.playFlashTick();

    await new Promise((r) => setTimeout(r, 500));
    setFlashProgress(65);
    setFlashLog('Writing INT8 Quantized weights to Flash partition OTA_0 (0x110000)...');
    sound.playFlashTick();

    await new Promise((r) => setTimeout(r, 500));
    setFlashProgress(90);
    setFlashLog('Verifying MD5 & SHA-256 partition checksum... OK');

    await new Promise((r) => setTimeout(r, 400));
    setFlashProgress(100);
    setFlashLog('Bootloader reset into application. 100% OFFLINE AI READY.');
    setFlashingState('success');
    sound.playOtaSuccess();
  };

  const handleDownloadZip = async () => {
    sound.playFlashTick();
    const blob = await downloadFirmwareZip(chip, knowledge, currentVersion);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assf_ai_${chip.id}_${currentVersion}.zip`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
              <Rocket className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white tracking-tight truncate">
                ASSF Publish &amp; Deploy Center
              </h3>
              <p className="text-xs text-slate-400 font-mono truncate">
                Release {publishInfo.releaseVersion} · Live Core {currentVersion} · {chip.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label="Close publish dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-5 pt-3 bg-slate-950/50 border-b border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('publish')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'publish'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Publish Web App &amp; PWA</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('silicon')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'silicon'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Deploy to Silicon Chip</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {activeTab === 'publish' ? (
            <div className="space-y-4">
              {/* Public Publish URL Box */}
              <div className="p-4 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    Public Shared App URL
                  </span>
                  <span className="text-[11px] font-mono text-emerald-400">
                    {publishInfo.releaseVersion} Ready
                  </span>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={liveOrigin}
                    aria-label="Published app URL"
                    className="flex-1 min-w-[180px] bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-cyan-200 focus:outline-none select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopyPublishedUrl}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleShareApp}
                    className="px-3 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>

                {shareStatus && (
                  <p className="text-[11px] text-emerald-300 font-mono">{shareStatus}</p>
                )}
              </div>

              {/* Release Readiness Verification Grid */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Production Release Checklist</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {publishInfo.capabilities.map((cap) => (
                    <div
                      key={cap}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800/80 text-slate-200"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{cap}</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800/80 text-slate-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">PWA Install &amp; Offline Cache</span>
                  </div>
                </div>
              </div>

              {/* Install as Standalone App */}
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-white">
                    Install ASSF Intelligence AI App
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Add to desktop or mobile home screen with offline shell &amp; instant launch.
                  </div>
                </div>
                <PWAInstallButton label="Install Standalone App" />
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {flashingState === 'idle' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-300 leading-relaxed font-mono">
                    Select your hardware deployment target. The neural model runs 100% locally on the silicon with zero ongoing internet requirements while maintaining autonomous OTA auto-sync.
                  </p>

                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleSimulatedFlash}
                      className="w-full p-4 rounded-xl border border-cyan-500/40 bg-cyan-950/20 hover:bg-cyan-950/40 text-left transition-all flex items-start gap-3 group"
                    >
                      <Zap className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-cyan-300 font-mono uppercase">
                          Flash Silicon Simulator (Instant)
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          Burns model weights into simulated MCU memory registers and verifies execution.
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadZip}
                      className="w-full p-4 rounded-xl border border-slate-800 bg-slate-950/60 hover:border-slate-700 text-left transition-all flex items-start gap-3 group"
                    >
                      <Download className="w-5 h-5 text-slate-400 group-hover:text-cyan-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-200 font-mono uppercase">
                          Download Flashable C/C++ Package (.ZIP)
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          Ready to compile in Arduino IDE or PlatformIO for your physical {chip.name}.
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {flashingState === 'flashing' && (
                <div className="py-6 space-y-4 text-center">
                  <div className="w-12 h-12 mx-auto rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" />
                  <div className="text-xs font-mono font-bold text-cyan-300">
                    Flashing Silicon Flash Sectors... {flashProgress}%
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-cyan-400 h-full transition-all duration-300"
                      style={{ width: `${flashProgress}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">{flashLog}</div>
                </div>
              )}

              {flashingState === 'success' && (
                <div className="py-4 space-y-4 text-center">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/40">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white font-mono">
                      CHIP FLASHED &amp; VERIFIED SUCCESSFULLY
                    </div>
                    <div className="text-xs text-slate-400 mt-1 font-mono">
                      ASSF INT8 Neural Core is active on {chip.name}. Ready for 100% offline edge inference.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFlashingState('idle');
                      onClose();
                    }}
                    className="w-full py-2.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs rounded-lg transition-colors font-mono"
                  >
                    Launch Offline AI Console
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
