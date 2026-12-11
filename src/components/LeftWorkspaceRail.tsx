import React, { useState } from 'react';
import { MainTab, type AuthUserSummary } from './Header';
import { PWAInstallButton } from './PWAInstallPrompt';
import {
  Terminal,
  Film,
  Sparkles,
  Users,
  Cpu,
  Code2,
  HardDrive,
  SquarePen,
  FolderPlus,
  PanelLeftOpen,
  PanelLeftClose,
  X,
  MessageSquare,
  Clapperboard,
  Mail,
  LogOut,
  Plus,
  Gamepad2,
  Brain,
} from 'lucide-react';

export interface WorkspaceTabItem {
  id: string;
  title: string;
  kind: 'chat' | 'video';
  createdAt: string;
}

interface LeftWorkspaceRailProps {
  isExpanded: boolean;
  onToggleExpand: () => void;
  activeTab: MainTab;
  onSelectMainTab: (tab: MainTab) => void;
  workspaceTabs: WorkspaceTabItem[];
  activeWorkspaceTabId: string;
  onSelectWorkspaceTab: (tab: WorkspaceTabItem) => void;
  onCreateNewProject: () => void;
  onOpenNewTabCreator: () => void;
  onCloseWorkspaceTab: (id: string) => void;
  authUser?: AuthUserSummary | null;
  isAuthSigningIn?: boolean;
  onSignInGmail: () => void;
  onSignOut: () => void;
}

const RAIL_SECTIONS: {
  id: MainTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}[] = [
  { id: 'console', label: 'AI Chat Console', shortLabel: 'Chat', icon: Terminal, accent: 'text-cyan-400' },
  { id: 'game', label: 'AI Game & Coins', shortLabel: 'Game', icon: Gamepad2, accent: 'text-amber-400' },
  { id: 'knowledge', label: 'Knowledge Vault', shortLabel: 'Knowledge', icon: Brain, accent: 'text-emerald-400' },
  { id: 'video', label: 'AI Video Editor', shortLabel: 'Video', icon: Clapperboard, accent: 'text-violet-400' },
  { id: 'studio', label: 'Creator & Biz', shortLabel: 'Studio', icon: Sparkles, accent: 'text-emerald-400' },
  { id: 'family', label: 'Family & Sub-AI', shortLabel: 'Family', icon: Users, accent: 'text-sky-400' },
  { id: 'gadgets', label: 'AI Gadgets', shortLabel: 'Gadgets', icon: Cpu, accent: 'text-amber-400' },
  { id: 'python', label: 'Python Tools', shortLabel: 'Python', icon: Code2, accent: 'text-yellow-400' },
  { id: 'hardware', label: 'Silicon & OTA', shortLabel: 'Silicon', icon: HardDrive, accent: 'text-indigo-400' },
];

export const LeftWorkspaceRail: React.FC<LeftWorkspaceRailProps> = ({
  isExpanded,
  onToggleExpand,
  activeTab,
  onSelectMainTab,
  workspaceTabs,
  activeWorkspaceTabId,
  onSelectWorkspaceTab,
  onCreateNewProject,
  onOpenNewTabCreator,
  onCloseWorkspaceTab,
  authUser,
  isAuthSigningIn,
  onSignInGmail,
  onSignOut,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <aside
      className={`shrink-0 border-r border-slate-800/80 bg-slate-950/95 flex flex-col justify-between transition-all duration-200 select-none ${
        isExpanded ? 'w-60' : 'w-14 sm:w-16'
      }`}
      aria-label="Left AI Workspace Sidebar"
    >
      {/* Top Action Icons: Expand, + New Project, + New Tab */}
      <div className="p-2 space-y-2 border-b border-slate-800/70">
        <div className={`flex items-center ${isExpanded ? 'justify-between px-1' : 'justify-center'}`}>
          {isExpanded && (
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
              AI Workspace
            </span>
          )}
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-900 transition-colors"
            title={isExpanded ? 'Collapse left sidebar' : 'Expand left sidebar'}
            aria-label="Toggle sidebar width"
          >
            {isExpanded ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        </div>

        {/* + New Project (Chat) */}
        <button
          type="button"
          onClick={onCreateNewProject}
          title="New AI Project (Fresh Chat)"
          className={`w-full rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center transition-colors shadow-sm ${
            isExpanded ? 'px-3 py-2 justify-start gap-2.5' : 'p-2.5 justify-center'
          }`}
        >
          <SquarePen className="w-4 h-4 shrink-0" />
          {isExpanded && <span className="truncate">New Project</span>}
        </button>

        {/* + New Tab (Custom AI Chat or Video Editor Tab) */}
        <button
          type="button"
          onClick={onOpenNewTabCreator}
          title="Add New Tab (AI Chat or AI Video Editor)"
          className={`w-full rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-500/60 text-slate-200 font-medium text-xs flex items-center transition-colors ${
            isExpanded ? 'px-3 py-2 justify-start gap-2.5' : 'p-2.5 justify-center'
          }`}
        >
          <FolderPlus className="w-4 h-4 text-cyan-400 shrink-0" />
          {isExpanded && <span className="truncate">+ New Tab</span>}
        </button>
      </div>

      {/* Middle Navigation Icons + Open Project Tabs */}
      <div className="flex-1 overflow-y-auto py-2 px-1.5 space-y-4">
        {/* Main Mode Left Icons */}
        <div className="space-y-1">
          {isExpanded && (
            <div className="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Tools
            </div>
          )}
          {RAIL_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSelectMainTab(sec.id)}
                title={sec.label}
                className={`w-full rounded-lg flex items-center transition-colors ${
                  isExpanded ? 'px-2.5 py-2 gap-2.5 justify-start text-xs' : 'p-2.5 justify-center'
                } ${
                  isActive
                    ? 'bg-cyan-950/70 border border-cyan-500/50 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-300' : sec.accent}`} />
                {isExpanded && <span className="truncate">{sec.label}</span>}
              </button>
            );
          })}
        </div>

        {/* User Tabs & Projects List */}
        <div className="space-y-1 pt-2 border-t border-slate-800/70">
          <div
            className={`flex items-center ${
              isExpanded ? 'justify-between px-2 pb-1' : 'justify-center pb-1'
            }`}
          >
            {isExpanded ? (
              <>
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  Tabs ({workspaceTabs.length})
                </span>
                <button
                  type="button"
                  onClick={onOpenNewTabCreator}
                  className="text-slate-400 hover:text-cyan-300 p-0.5 rounded"
                  title="Add New Tab"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <span className="text-[9px] font-mono uppercase text-slate-600">TABS</span>
            )}
          </div>

          {workspaceTabs.map((t) => {
            const isCurrent =
              t.id === activeWorkspaceTabId &&
              ((t.kind === 'chat' && activeTab === 'console') ||
                (t.kind === 'video' && activeTab === 'video'));
            return (
              <div
                key={t.id}
                onMouseEnter={() => setHoveredId(t.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`group flex items-center rounded-lg border transition-colors ${
                  isCurrent
                    ? 'bg-slate-900 border-cyan-500/50 text-cyan-200'
                    : 'bg-transparent border-transparent hover:bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectWorkspaceTab(t)}
                  title={`${t.title} (${t.kind === 'video' ? 'AI Video Editor' : 'AI Chat Project'})`}
                  className={`flex-1 min-w-0 flex items-center text-left ${
                    isExpanded ? 'px-2.5 py-1.5 gap-2 text-xs' : 'p-2 justify-center'
                  }`}
                >
                  {t.kind === 'video' ? (
                    <Film className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                  ) : (
                    <MessageSquare className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                  {isExpanded && <span className="truncate font-medium">{t.title}</span>}
                </button>
                {isExpanded && workspaceTabs.length > 1 && hoveredId === t.id && (
                  <button
                    type="button"
                    onClick={() => onCloseWorkspaceTab(t.id)}
                    className="p-1 mr-1 text-slate-500 hover:text-rose-400 rounded shrink-0"
                    title="Close Tab"
                    aria-label={`Close ${t.title}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Left: PWA Install + Gmail Account Icon */}
      <div className="p-2 border-t border-slate-800/70 space-y-2">
        <PWAInstallButton compact={!isExpanded} label="Install App" />
        {authUser ? (
          <div className={`flex items-center ${isExpanded ? 'justify-between gap-2 px-1' : 'flex-col gap-1.5'}`}>
            <div className="flex items-center gap-2 min-w-0" title={authUser.email || 'Signed in'}>
              {authUser.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'Gmail'}
                  className="w-7 h-7 rounded-full border border-emerald-500/50 object-cover shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">
                  {(authUser.email || authUser.displayName || 'G')[0].toUpperCase()}
                </div>
              )}
              {isExpanded && (
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white truncate">
                    {authUser.displayName || 'Gmail User'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{authUser.email}</div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-900 transition-colors shrink-0"
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignInGmail}
            disabled={isAuthSigningIn}
            title="Sign in with Gmail ID"
            className={`w-full rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-cyan-500/50 text-slate-200 text-xs font-medium flex items-center transition-colors ${
              isExpanded ? 'px-2.5 py-2 gap-2 justify-start' : 'p-2.5 justify-center'
            }`}
          >
            <Mail className="w-4 h-4 text-rose-400 shrink-0" />
            {isExpanded && (
              <span className="truncate">{isAuthSigningIn ? 'Signing in...' : 'Sign in Gmail'}</span>
            )}
          </button>
        )}
      </div>
    </aside>
  );
};
