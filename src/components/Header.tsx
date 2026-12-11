import React from 'react';
import {
  Cpu,
  Wifi,
  WifiOff,
  Volume2,
  VolumeX,
  ShieldCheck,
  PanelLeft,
  LogOut,
  RotateCcw,
} from 'lucide-react';

export type MainTab =
  | 'console'
  | 'game'
  | 'knowledge'
  | 'video'
  | 'studio'
  | 'family'
  | 'gadgets'
  | 'python'
  | 'hardware';

export interface AuthUserSummary {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

interface HeaderProps {
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  isAirGapped: boolean;
  setIsAirGapped: (airgapped: boolean) => void;
  isMuted: boolean;
  setIsMuted: (muted: boolean) => void;
  onDeployClick: () => void;
  onBrandClick?: () => void;
  onToggleLeftSidebar?: () => void;
  authUser?: AuthUserSummary | null;
  isAuthSigningIn?: boolean;
  onSignInGmail?: () => void;
  onSignOut?: () => void;
  onReloadAllSections?: () => void;
  chipName: string;
  firmwareVersion: string;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  isAirGapped,
  setIsAirGapped,
  isMuted,
  setIsMuted,
  onDeployClick,
  onBrandClick,
  onToggleLeftSidebar,
  authUser,
  isAuthSigningIn,
  onSignInGmail,
  onSignOut,
  onReloadAllSections,
}) => {
  const navItems: { id: MainTab; label: string }[] = [
    { id: 'console', label: 'AI Console' },
    { id: 'game', label: 'AI Game' },
    { id: 'knowledge', label: 'Knowledge' },
    { id: 'video', label: 'Video Editor' },
    { id: 'studio', label: 'Creator & Biz' },
    { id: 'family', label: 'Family' },
    { id: 'gadgets', label: 'AI Gadgets' },
    { id: 'python', label: 'Python' },
    { id: 'hardware', label: 'Silicon' },
  ];

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Left Rail Toggle + Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          {onToggleLeftSidebar && (
            <button
              type="button"
              onClick={onToggleLeftSidebar}
              className="p-2 text-slate-400 hover:text-cyan-300 hover:bg-slate-900 rounded-lg border border-slate-800 transition-colors"
              title="Toggle Left Workspace Rail (New Project, New Tab, AI Video Editor)"
              aria-label="Toggle left workspace sidebar"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onBrandClick}
            className="flex items-center gap-2.5 shrink-0 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded-lg"
            title="ASSF · Click to view welcome screen"
          >
            <div className="w-9 h-9 rounded-lg bg-cyan-950 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
              ASSF
            </span>
          </button>
        </div>

        {/* Zone 2: Single-line Nav Links */}
        <nav className="hidden xl:flex items-center gap-3.5 2xl:gap-5 text-sm font-medium text-slate-400">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeTab === item.id
                  ? 'text-cyan-400 border-cyan-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200 border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Gmail Sign-In + Utility Controls + Deploy */}
        <div className="flex items-center gap-2.5 shrink-0">
          {onSignInGmail &&
            (authUser ? (
              <div className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-lg bg-slate-900 border border-emerald-500/40 text-xs">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || 'Gmail User'}
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center text-[10px]">
                    {(authUser.email || authUser.displayName || 'G')[0].toUpperCase()}
                  </span>
                )}
                <span className="hidden md:inline max-w-[140px] truncate text-slate-200 font-medium">
                  {authUser.email || authUser.displayName}
                </span>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    title="Sign out of Gmail account"
                    className="p-1 text-slate-400 hover:text-rose-300 rounded transition-colors"
                    aria-label="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignInGmail}
                disabled={isAuthSigningIn}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 text-xs font-semibold flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0 transition-colors"
                title="Sign in with your Gmail ID to save your personal ASSF memory across devices"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.19 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.67 2.84C5.83 6.86 8.66 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.73 2.9c2.18-2.01 3.69-4.97 3.69-8.72z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M4.96 14.55A6.99 6.99 0 0 1 4.6 12c0-.89.15-1.75.36-2.55L1.29 6.61A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.67-2.84z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.73-2.9c-1.07.72-2.44 1.16-4.2 1.16-3.34 0-6.17-1.86-7.04-4.8L1.29 17.39C3.26 21.31 7.31 24 12 24z"
                  />
                </svg>
                <span className="hidden sm:inline">
                  {isAuthSigningIn ? 'Signing in...' : 'Sign in with Gmail'}
                </span>
                <span className="sm:hidden">Gmail</span>
              </button>
            ))}

          {onReloadAllSections && (
            <button
              type="button"
              onClick={onReloadAllSections}
              title="Reload all workspace sections"
              className="p-2 text-slate-400 hover:text-cyan-300 hover:bg-slate-900 rounded-lg transition-colors border border-slate-800"
              aria-label="Reload all sections"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            title={isMuted ? 'Unmute Telemetry Buzzer' : 'Mute Telemetry Buzzer'}
            className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-900 rounded-lg transition-colors border border-slate-800"
            aria-label="Toggle telemetry sound"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsAirGapped(!isAirGapped)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors whitespace-nowrap ${
              isAirGapped
                ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-600'
            }`}
            title="Toggle between Air-Gapped Offline Mode and Connected Gateway Mode"
          >
            {isAirGapped ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden md:inline">AIR-GAPPED</span>
                <span className="md:hidden">OFFLINE</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden md:inline">CONNECTED</span>
                <span className="md:hidden">ONLINE</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onDeployClick}
            className="px-3.5 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors shadow-sm shadow-cyan-950 whitespace-nowrap flex items-center gap-1.5 shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span className="hidden sm:inline">Publish / Deploy</span>
            <span className="sm:hidden">Publish</span>
          </button>
        </div>
      </div>
    </header>
  );
};
