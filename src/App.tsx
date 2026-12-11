import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  CHIP_PRESETS,
  ChipSpec,
  PartitionSlot,
  OtaState,
  KnowledgeItem,
  FamilyMemberProfile,
  FamilyActivityEvent,
  AiGadget,
  GadgetCommand,
  BuiltAppPreview,
  BuiltVideoProject,
  LivePulseItem,
  GroundingSource,
} from './types/edge';
import { EdgeInferenceEngine } from './services/edgeInferenceEngine';
import {
  INITIAL_FAMILY_NAME,
  DEFAULT_FAMILY_MEMBERS,
  DEFAULT_AI_GADGETS,
  parseOfflineGadgetCommands,
} from './services/familyAndGadgetDefaults';
import { sound } from './services/soundEffects';
import { Header, MainTab, type AuthUserSummary } from './components/Header';
import { TelemetryRibbon } from './components/TelemetryRibbon';
import { OfflineAiConsole } from './components/OfflineAiConsole';
import { DeployModal } from './components/DeployModal';
import { ActiveTaskType } from './components/CpuPowerWidget';
import { EnteringSplash } from './components/EnteringSplash';
import { GuiderVideoStudio } from './components/GuiderVideoStudio';
import { SectionGuideBanner } from './components/SectionGuideBanner';
import { LiveWorldTechBar } from './components/LiveWorldTechBar';
import { LeftWorkspaceRail, type WorkspaceTabItem } from './components/LeftWorkspaceRail';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import { VideoEditorPro } from './components/VideoEditorPro';
import { CreatorBusinessStudio, type StudioTab } from './components/CreatorBusinessStudio';
import { FamilySubAiManager } from './components/FamilySubAiManager';
import { AiGadgetsHub } from './components/AiGadgetsHub';
import { PythonEngineerTools } from './components/PythonEngineerTools';
import { ChipPinoutSimulator } from './components/ChipPinoutSimulator';
import { AutoOtaPipeline } from './components/AutoOtaPipeline';
import { FirmwareExporter } from './components/FirmwareExporter';
import { PillowfortGameArena } from './components/PillowfortGameArena';
import { KnowledgeVaultStudio } from './components/KnowledgeVaultStudio';
import {
  subscribeAuthState,
  signInWithGmail,
  signOutAccount,
  loadCloudUserMemory,
  saveCloudUserMemory,
} from './firebase';
import {
  loadLocalUserMemory,
  saveLocalUserMemory,
  type UserProfileMemory,
} from './utils/userMemory';
import {
  MAX_COIN_LIMIT,
  GAME_ENTRY_COIN_BONUS,
  ONLINE_CHAT_COIN_COST,
  CHEAT_CODE_COIN_COST,
  MAX_ONLINE_CHATS_LIMIT,
  MAX_EDIT_PASS_LIMIT,
  JUNIOR_PASS_GRANT_AMOUNT,
  COIN_PASS_RENEW_COST,
  clampCoins,
  clampOnlineChatCount,
  clampEditPasses,
  GAME_BOOSTERS,
  loadPillowfortGameState,
  savePillowfortGameState,
  type AiDevQuest,
  type BoosterId,
  type PillowfortGameState,
} from './utils/pillowfortGame';
import type { AssfCheatCodeMode } from './utils/cheatCodes';
import {
  WifiOff,
  Cpu,
  RefreshCw,
  Download,
  Compass,
  Film,
  Plus,
  X,
  MessageSquare,
  Clapperboard,
  SquarePen,
} from 'lucide-react';

const STORAGE_KEYS = {
  familyName: 'assf_family_name_v1',
  members: 'assf_family_members_v1',
  activeMemberId: 'assf_active_member_v1',
  gadgets: 'assf_ai_gadgets_v1',
  evolvedRules: 'assf_evolved_rules_v1',
  firmwareVersion: 'assf_firmware_version_v1',
  workspaceTabs: 'assf_workspace_tabs_v1',
};

const DEFAULT_WORKSPACE_TABS: WorkspaceTabItem[] = [
  {
    id: 'default',
    title: 'Main AI Chat',
    kind: 'chat',
    createdAt: 'Default',
  },
];

interface PersistedEvolvedRule {
  trigger: string;
  response: string;
  category: string;
}

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; resetKey?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected workspace error' };
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-xl bg-slate-900 border border-rose-500/40 text-xs font-mono text-slate-200 space-y-3">
          <div className="text-rose-300 font-bold">Recovered Workspace View</div>
          <p className="text-slate-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-semibold"
          >
            Reload Section
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<MainTab>('console');
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [guideInitialChapter, setGuideInitialChapter] = useState<string>('console');
  const [isBannerCollapsed, setIsBannerCollapsed] = useState<boolean>(true);
  const [hardwareSubTab, setHardwareSubTab] = useState<'silicon' | 'ota' | 'firmware'>('silicon');
  const [selectedChipId, setSelectedChipId] = useState<string>('esp32-s3');
  const selectedChip: ChipSpec = CHIP_PRESETS[selectedChipId] || CHIP_PRESETS['esp32-s3'];

  const engine = useMemo(() => new EdgeInferenceEngine(selectedChip), []);

  useEffect(() => {
    engine.setTargetChip(selectedChip);
  }, [engine, selectedChip]);

  const [activePartition, setActivePartition] = useState<PartitionSlot>('OTA_0');
  const [currentVersion, setCurrentVersion] = useState<string>(engine.getCurrentVersion());
  const [otaState, setOtaState] = useState<OtaState>('IDLE');
  const [isAirGapped, setIsAirGapped] = useState<boolean>(false); // Connected by default so any-language & universal accurate AI works immediately; toggleable anytime
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(true);
  const [sramUsedKb, setSramUsedKb] = useState<number>(24.8);
  const [lastLatencyMs, setLastLatencyMs] = useState<number>(11.2);
  const [lastPowerMw, setLastPowerMw] = useState<number>(selectedChip.idlePowerMw);
  const [isInferencing, setIsInferencing] = useState<boolean>(false);
  const [activeTaskType, setActiveTaskType] = useState<ActiveTaskType>('idle');
  const [inferenceBurstId, setInferenceBurstId] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isDeployModalOpen, setIsDeployModalOpen] = useState<boolean>(false);
  const [queuedConsolePrompt, setQueuedConsolePrompt] = useState<string | null>(null);
  const [incomingBuilderApp, setIncomingBuilderApp] = useState<BuiltAppPreview | null>(null);
  const [incomingVideoProject, setIncomingVideoProject] = useState<BuiltVideoProject | null>(null);
  const [incomingVideoPrompt, setIncomingVideoPrompt] = useState<string | null>(null);
  const [incomingStudioTask, setIncomingStudioTask] = useState<{ tab: StudioTab; prompt: string } | null>(null);

  // Left Workspace Icon Rail + Multi-Tab / New Project State
  const [isLeftRailExpanded, setIsLeftRailExpanded] = useState<boolean>(false);
  const [workspaceTabs, setWorkspaceTabs] = useState<WorkspaceTabItem[]>(() => {
    const loaded = loadStoredJson<WorkspaceTabItem[]>(STORAGE_KEYS.workspaceTabs, DEFAULT_WORKSPACE_TABS);
    return Array.isArray(loaded) && loaded.length > 0 ? loaded : DEFAULT_WORKSPACE_TABS;
  });
  const [activeWorkspaceTabId, setActiveWorkspaceTabId] = useState<string>(() => workspaceTabs[0]?.id || 'default');
  const [isNewTabModalOpen, setIsNewTabModalOpen] = useState<boolean>(false);
  const [newTabTitleInput, setNewTabTitleInput] = useState<string>('');
  const [newTabKindInput, setNewTabKindInput] = useState<'chat' | 'video'>('chat');
  const [sectionReloadVersion, setSectionReloadVersion] = useState<number>(1);

  // Firebase Gmail Auth + Personal Memory State
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [isAuthSigningIn, setIsAuthSigningIn] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [userMemory, setUserMemory] = useState<UserProfileMemory>({});
  const [gameState, setGameState] = useState<PillowfortGameState>(() => loadPillowfortGameState());
  const gameStateRef = useRef<PillowfortGameState>(gameState);
  const [gameEntryNotice, setGameEntryNotice] = useState<string | null>(null);
  const prevActiveTabRef = useRef<MainTab>(activeTab);

  useEffect(() => {
    gameStateRef.current = gameState;
    savePillowfortGameState(gameState);
  }, [gameState]);

  const handleEnterGame = useCallback((sourceLabel = 'Entered AI Game'): { added: number; total: number; capped: boolean } => {
    const current = gameStateRef.current;
    const roomLeft = Math.max(0, MAX_COIN_LIMIT - current.coins);
    const added = Math.min(GAME_ENTRY_COIN_BONUS, roomLeft);
    const nextCoins = clampCoins(current.coins + added);
    const nextState: PillowfortGameState = {
      ...current,
      coins: nextCoins,
      history: [
        {
          id: `enter-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          label: added > 0 ? sourceLabel : `${sourceLabel} (150 Max Cap)`,
          delta: added,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...current.history.slice(0, 19),
      ],
    };
    gameStateRef.current = nextState;
    setGameState(nextState);
    if (added > 0) {
      setGameEntryNotice(`+${added} Coins added on game entry (${nextCoins}/${MAX_COIN_LIMIT} Coins)`);
    } else {
      setGameEntryNotice(`Coin collection limit reached (${MAX_COIN_LIMIT}/${MAX_COIN_LIMIT} Max)`);
    }
    return { added, total: nextCoins, capped: added === 0 };
  }, []);

  useEffect(() => {
    if (prevActiveTabRef.current !== 'game' && activeTab === 'game') {
      handleEnterGame('Entered AI Game Arena');
    }
    prevActiveTabRef.current = activeTab;
  }, [activeTab, handleEnterGame]);

  const handleBuyBooster = useCallback((boosterId: BoosterId): boolean => {
    const spec = GAME_BOOSTERS.find((b) => b.id === boosterId);
    if (!spec) return false;
    const current = gameStateRef.current;
    if (current.coins < spec.costCoins) return false;
    const nextState: PillowfortGameState = {
      ...current,
      coins: clampCoins(current.coins - spec.costCoins),
      boostersArmed: true,
      boosterCharges: {
        ...current.boosterCharges,
        [boosterId]: (current.boosterCharges[boosterId] || 0) + spec.chargesGranted,
      },
      history: [
        {
          id: `buy-${Date.now()}`,
          label: `Used Coins: ${spec.name}`,
          delta: -spec.costCoins,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...current.history.slice(0, 19),
      ],
    };
    gameStateRef.current = nextState;
    setGameState(nextState);
    return true;
  }, []);

  const handleCompleteQuest = useCallback((quest: AiDevQuest, isCorrect: boolean) => {
    setGameState((prev) => {
      const rawEarned = isCorrect ? quest.rewardCoins : 10;
      const actualAdded = Math.min(rawEarned, Math.max(0, MAX_COIN_LIMIT - prev.coins));
      const nextCoins = clampCoins(prev.coins + actualAdded);
      const earnedXp = isCorrect ? quest.rewardXp : 30;
      const nextXp = prev.xp + earnedXp;
      const nextLevel = Math.max(1, Math.floor(nextXp / 250) + 1);
      const nextCompleted =
        isCorrect && !prev.questsCompletedIds.includes(quest.id)
          ? [...prev.questsCompletedIds, quest.id]
          : prev.questsCompletedIds;
      const nextState: PillowfortGameState = {
        ...prev,
        coins: nextCoins,
        onlineChatCount: 0,
        xp: nextXp,
        level: nextLevel,
        streak: isCorrect ? prev.streak + 1 : 0,
        questsCompletedIds: nextCompleted,
        history: [
          {
            id: `quest-${Date.now()}`,
            label:
              actualAdded > 0
                ? isCorrect
                  ? `Mastered: ${quest.title} (15 Chats Renewed)`
                  : `Practiced: ${quest.title} (15 Chats Renewed)`
                : `${quest.title} (150 Cap · 15 Chats Renewed)`,
            delta: actualAdded,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...prev.history.slice(0, 19),
        ],
      };
      gameStateRef.current = nextState;
      return nextState;
    });
    setGameEntryNotice(`Challenge complete! 15/15 Online AI Chats renewed.`);
  }, []);

  const handleGrantEditPass = useCallback(
    (
      kind: 'image' | 'video' | 'both',
      amount = JUNIOR_PASS_GRANT_AMOUNT,
      sourceLabel = 'Junior ASSF Pass'
    ): { imageEditPasses: number; videoEditPasses: number; addedImage: number; addedVideo: number } => {
      const current = gameStateRef.current;
      const addedImage =
        kind === 'image' || kind === 'both'
          ? Math.min(Math.max(1, Math.round(amount)), Math.max(0, MAX_EDIT_PASS_LIMIT - current.imageEditPasses))
          : 0;
      const addedVideo =
        kind === 'video' || kind === 'both'
          ? Math.min(Math.max(1, Math.round(amount)), Math.max(0, MAX_EDIT_PASS_LIMIT - current.videoEditPasses))
          : 0;
      const nextImg = clampEditPasses(current.imageEditPasses + addedImage);
      const nextVid = clampEditPasses(current.videoEditPasses + addedVideo);
      const nextState: PillowfortGameState = {
        ...current,
        imageEditPasses: nextImg,
        videoEditPasses: nextVid,
        history: [
          {
            id: `pass-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            label: `${sourceLabel} (+${addedImage} Img / +${addedVideo} Vid Pass)`,
            delta: 0,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...current.history.slice(0, 19),
        ],
      };
      gameStateRef.current = nextState;
      setGameState(nextState);
      setGameEntryNotice(
        `${sourceLabel}: Image Pass ${nextImg}/${MAX_EDIT_PASS_LIMIT} · Video Pass ${nextVid}/${MAX_EDIT_PASS_LIMIT}`
      );
      return {
        imageEditPasses: nextImg,
        videoEditPasses: nextVid,
        addedImage,
        addedVideo,
      };
    },
    []
  );

  const handleConsumeEditPass = useCallback(
    (kind: 'image' | 'video', actionLabel = 'Studio Edit'): boolean => {
      const current = gameStateRef.current;
      const available = kind === 'image' ? current.imageEditPasses : current.videoEditPasses;
      if (available <= 0) return false;
      const nextImg = kind === 'image' ? clampEditPasses(current.imageEditPasses - 1) : current.imageEditPasses;
      const nextVid = kind === 'video' ? clampEditPasses(current.videoEditPasses - 1) : current.videoEditPasses;
      const nextState: PillowfortGameState = {
        ...current,
        imageEditPasses: nextImg,
        videoEditPasses: nextVid,
        history: [
          {
            id: `usepass-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            label: `${kind === 'image' ? 'Image' : 'Video'} Pass used: ${actionLabel}`,
            delta: 0,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...current.history.slice(0, 19),
        ],
      };
      gameStateRef.current = nextState;
      setGameState(nextState);
      return true;
    },
    []
  );

  const handleRenewPassWithCoins = useCallback(
    (kind: 'image' | 'video' | 'both'): boolean => {
      const current = gameStateRef.current;
      if (current.coins < COIN_PASS_RENEW_COST) return false;
      const nextImg =
        kind === 'image' || kind === 'both'
          ? clampEditPasses(current.imageEditPasses + JUNIOR_PASS_GRANT_AMOUNT)
          : current.imageEditPasses;
      const nextVid =
        kind === 'video' || kind === 'both'
          ? clampEditPasses(current.videoEditPasses + JUNIOR_PASS_GRANT_AMOUNT)
          : current.videoEditPasses;
      const nextState: PillowfortGameState = {
        ...current,
        coins: clampCoins(current.coins - COIN_PASS_RENEW_COST),
        imageEditPasses: nextImg,
        videoEditPasses: nextVid,
        history: [
          {
            id: `buypass-${Date.now()}`,
            label: `Renewed ${kind === 'both' ? 'Image + Video' : kind === 'image' ? 'Image' : 'Video'} Edit Pass (+${JUNIOR_PASS_GRANT_AMOUNT})`,
            delta: -COIN_PASS_RENEW_COST,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...current.history.slice(0, 19),
        ],
      };
      gameStateRef.current = nextState;
      setGameState(nextState);
      return true;
    },
    []
  );

  const handleEarnArcadeCoins = useCallback(
    (
      earnedCoins: number,
      earnedXp: number,
      sourceLabel = 'AI Game Reward'
    ): { addedCoins: number; totalCoins: number; capped: boolean } => {
      const current = gameStateRef.current;
      const roomLeft = Math.max(0, MAX_COIN_LIMIT - current.coins);
      const addedCoins = Math.min(Math.max(0, Math.round(earnedCoins)), roomLeft);
      const nextCoins = clampCoins(current.coins + addedCoins);
      const nextImgPasses = clampEditPasses(current.imageEditPasses + 1);
      const nextVidPasses = clampEditPasses(current.videoEditPasses + 1);
      const nextXp = current.xp + Math.max(0, Math.round(earnedXp));
      const nextLevel = Math.max(1, Math.floor(nextXp / 250) + 1);
      const nextState: PillowfortGameState = {
        ...current,
        coins: nextCoins,
        onlineChatCount: 0,
        imageEditPasses: nextImgPasses,
        videoEditPasses: nextVidPasses,
        xp: nextXp,
        level: nextLevel,
        streak: addedCoins > 0 ? current.streak + 1 : current.streak,
        history: [
          {
            id: `arcade-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            label:
              addedCoins > 0
                ? `${sourceLabel} · +1 Img/Vid Pass & 15 Chats`
                : `${sourceLabel} (150 Cap · +1 Img/Vid Pass)`,
            delta: addedCoins,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...current.history.slice(0, 19),
        ],
      };
      gameStateRef.current = nextState;
      setGameState(nextState);
      if (addedCoins > 0) {
        setGameEntryNotice(
          `+${addedCoins} Coins (${nextCoins}/${MAX_COIN_LIMIT}) · +1 Image & Video Pass (${nextImgPasses}/${nextVidPasses}) · 15 Chats renewed!`
        );
      } else {
        setGameEntryNotice(
          `Coin cap full (${MAX_COIN_LIMIT}) · +1 Image & Video Pass (${nextImgPasses}/${nextVidPasses}) · 15 Chats renewed!`
        );
      }
      return { addedCoins, totalCoins: nextCoins, capped: roomLeft === 0 };
    },
    []
  );

  const handleAwardSolveCoins = useCallback(
    (
      cheatMode: AssfCheatCodeMode,
      usedConnectedContext: boolean,
      isSlashCommand = false
    ): { delta: number; totalCoins: number } => {
      const current = gameStateRef.current;
      const usesSlashCheat = isSlashCommand || cheatMode !== 'default';
      const plannedSpend = usesSlashCheat ? CHEAT_CODE_COIN_COST : ONLINE_CHAT_COIN_COST;
      const actualDeducted = Math.min(current.coins, plannedSpend);
      const nextCoins = clampCoins(current.coins - actualDeducted);
      const nextOnlineCount = clampOnlineChatCount((current.onlineChatCount || 0) + 1);

      const nextCharges = { ...current.boosterCharges };
      if (current.boostersArmed) {
        if (usesSlashCheat && nextCharges['cheat-efficiency'] > 0) {
          nextCharges['cheat-efficiency'] -= 1;
        }
        if (usedConnectedContext && nextCharges['pillowfort-combo'] > 0) {
          nextCharges['pillowfort-combo'] -= 1;
        }
        if (usesSlashCheat && nextCharges['ultra-overclock'] > 0) {
          nextCharges['ultra-overclock'] -= 1;
        }
      }

      const nextXp = current.xp + 35;
      const nextState: PillowfortGameState = {
        ...current,
        coins: nextCoins,
        onlineChatCount: nextOnlineCount,
        xp: nextXp,
        level: Math.max(1, Math.floor(nextXp / 250) + 1),
        totalSolvedWithAi: current.totalSolvedWithAi + 1,
        boosterCharges: nextCharges,
        history: [
          {
            id: `use-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            label: usesSlashCheat
              ? `Cheat Chat (${cheatMode !== 'default' ? `/${cheatMode}` : '/command'} · Chat ${nextOnlineCount}/${MAX_ONLINE_CHATS_LIMIT})`
              : `Online AI Chat (${nextOnlineCount}/${MAX_ONLINE_CHATS_LIMIT})`,
            delta: -actualDeducted,
            timestamp: new Date().toLocaleTimeString(),
          },
          ...current.history.slice(0, 19),
        ],
      };
      gameStateRef.current = nextState;
      setGameState(nextState);
      return { delta: -actualDeducted, totalCoins: nextCoins };
    },
    []
  );

  // Persistent Continuous Advanced AI Self-Evolution & Live 60s World/Tech State
  const [evolvedRules, setEvolvedRules] = useState<PersistedEvolvedRule[]>(() =>
    loadStoredJson<PersistedEvolvedRule[]>(STORAGE_KEYS.evolvedRules, [])
  );
  const [livePulseItems, setLivePulseItems] = useState<LivePulseItem[]>([]);
  const [livePulseSources, setLivePulseSources] = useState<GroundingSource[]>([]);
  const [pulseVersionTag, setPulseVersionTag] = useState<string>(() =>
    loadStoredJson<string>(STORAGE_KEYS.firmwareVersion, 'v5.0.0-pulse')
  );
  const [lastPulseSyncAt, setLastPulseSyncAt] = useState<string | null>(null);
  const [isPulseSyncing, setIsPulseSyncing] = useState<boolean>(false);
  const [nextPulseSec, setNextPulseSec] = useState<number>(60);
  const [autoSecondUpdateEnabled, setAutoSecondUpdateEnabled] = useState<boolean>(true);
  const seenPulseTitlesRef = useRef<Set<string>>(new Set());

  // Hydrate EdgeInferenceEngine on startup with all previously evolved Advanced AI rules
  useEffect(() => {
    const savedVer = loadStoredJson<string>(STORAGE_KEYS.firmwareVersion, '');
    if (savedVer) setCurrentVersion(savedVer);
    evolvedRules.forEach((r) => {
      seenPulseTitlesRef.current.add(r.trigger.trim().toLowerCase());
      engine.addDistilledKnowledge({
        trigger: r.trigger,
        intent: 'ADVANCED_AI_EVOLVED',
        response: r.response,
        category: r.category || 'Science',
      });
    });
    if (evolvedRules.length > 0) {
      setKnowledgeVersion((v) => v + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live Family AI & Personal Sub-AI State
  const [familyName, setFamilyName] = useState<string>(() =>
    loadStoredJson<string>(STORAGE_KEYS.familyName, INITIAL_FAMILY_NAME)
  );
  const [members, setMembers] = useState<FamilyMemberProfile[]>(() => {
    const loaded = loadStoredJson<FamilyMemberProfile[]>(STORAGE_KEYS.members, DEFAULT_FAMILY_MEMBERS);
    return Array.isArray(loaded) && loaded.length > 0 ? loaded : DEFAULT_FAMILY_MEMBERS;
  });
  const [activeMemberId, setActiveMemberId] = useState<string>(() =>
    loadStoredJson<string>(STORAGE_KEYS.activeMemberId, DEFAULT_FAMILY_MEMBERS[0].id)
  );
  const activeMember = useMemo(
    () => members.find((m) => m.id === activeMemberId) || members[0],
    [members, activeMemberId]
  );

  // Live Family Activity Stream
  const [activityFeed, setActivityFeed] = useState<FamilyActivityEvent[]>([
    {
      id: 'init-ev-1',
      timestamp: new Date().toLocaleTimeString(),
      memberName: DEFAULT_FAMILY_MEMBERS[0].name,
      subAiName: DEFAULT_FAMILY_MEMBERS[0].subAiName,
      summary: `Live Family AI Network "${INITIAL_FAMILY_NAME}" online across home & industrial nodes.`,
      category: 'family',
    },
  ]);

  // Household & Industrial AI Gadgets State
  const [gadgets, setGadgets] = useState<AiGadget[]>(() => {
    const loaded = loadStoredJson<AiGadget[]>(STORAGE_KEYS.gadgets, DEFAULT_AI_GADGETS);
    return Array.isArray(loaded) && loaded.length > 0 ? loaded : DEFAULT_AI_GADGETS;
  });

  // Persist Family, Gadget & Workspace Tab states
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.familyName, JSON.stringify(familyName));
      localStorage.setItem(STORAGE_KEYS.members, JSON.stringify(members));
      localStorage.setItem(STORAGE_KEYS.activeMemberId, JSON.stringify(activeMemberId));
      localStorage.setItem(STORAGE_KEYS.gadgets, JSON.stringify(gadgets));
      localStorage.setItem(STORAGE_KEYS.workspaceTabs, JSON.stringify(workspaceTabs));
    } catch {
      // Ignore storage quota errors
    }
  }, [familyName, members, activeMemberId, gadgets, workspaceTabs]);

  // Load local member profile memory whenever activeMemberId changes
  useEffect(() => {
    const localMem = loadLocalUserMemory(activeMemberId);
    setUserMemory((prev) => ({
      ...localMem,
      ...(authUser?.email ? { email: authUser.email } : {}),
      ...(authUser?.displayName && !localMem.displayName ? { displayName: authUser.displayName } : {}),
      ...(prev.nickname && !localMem.nickname ? { nickname: prev.nickname } : {}),
    }));
  }, [activeMemberId, authUser?.email, authUser?.displayName]);

  // Subscribe to Firebase Gmail Auth & hydrate personal Firestore memory on login
  useEffect(() => {
    const unsub = subscribeAuthState(async (user) => {
      if (!user) {
        setAuthUser(null);
        return;
      }
      const summary: AuthUserSummary = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
      };
      setAuthUser(summary);

      const localBase = loadLocalUserMemory(activeMemberId);
      try {
        const cloud = await loadCloudUserMemory(user.uid);
        const merged: UserProfileMemory = {
          ...localBase,
          ...(cloud || {}),
          email: user.email || cloud?.email || localBase.email,
          displayName: user.displayName || cloud?.displayName || localBase.displayName,
        };
        setUserMemory(merged);
        saveLocalUserMemory(activeMemberId, merged);
        if (!cloud) {
          saveCloudUserMemory(user.uid, {
            ...merged,
            email: user.email || undefined,
            displayName: user.displayName || undefined,
          }).catch(() => {});
        }
      } catch {
        const mergedLocal: UserProfileMemory = {
          ...localBase,
          email: user.email || localBase.email,
          displayName: user.displayName || localBase.displayName,
        };
        setUserMemory(mergedLocal);
      }
    });
    return () => unsub();
  }, [activeMemberId]);

  const handleSignInGmail = useCallback(async () => {
    if (isAuthSigningIn) return;
    setIsAuthSigningIn(true);
    setAuthNotice(null);
    try {
      const user = await signInWithGmail();
      sound.playOtaSuccess();
      setAuthNotice(`Signed in with Gmail: ${user.email || user.displayName || 'Account connected'}`);
      setTimeout(() => setAuthNotice(null), 3500);
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
        setAuthNotice('Gmail sign-in cancelled. You can continue using ASSF anytime.');
      } else {
        setAuthNotice('Could not open Gmail sign-in popup—check browser popup permissions and retry.');
      }
      setTimeout(() => setAuthNotice(null), 4000);
    } finally {
      setIsAuthSigningIn(false);
    }
  }, [isAuthSigningIn]);

  const handleSignOutGmail = useCallback(async () => {
    try {
      await signOutAccount();
      setAuthUser(null);
      setAuthNotice('Signed out of Gmail account.');
      setTimeout(() => setAuthNotice(null), 2600);
    } catch {
      // Ignore sign-out errors
    }
  }, []);

  const handleUpdateUserMemory = useCallback(
    (next: UserProfileMemory) => {
      const enriched: UserProfileMemory = {
        ...next,
        ...(authUser?.email ? { email: authUser.email } : {}),
        ...(authUser?.displayName && !next.displayName ? { displayName: authUser.displayName } : {}),
      };
      setUserMemory(enriched);
      saveLocalUserMemory(activeMemberId, enriched);
      if (authUser?.uid) {
        saveCloudUserMemory(authUser.uid, {
          email: enriched.email,
          displayName: enriched.displayName,
          nickname: enriched.nickname,
          roleOrWork: enriched.roleOrWork,
          mainGoal: enriched.mainGoal,
          interests: enriched.interests,
          recentMood: enriched.recentMood || 'neutral',
          notes: enriched.notes,
        }).catch(() => {});
      }
    },
    [activeMemberId, authUser?.uid, authUser?.email, authUser?.displayName]
  );

  const handleCreateNewProject = useCallback(() => {
    const nextNum = workspaceTabs.filter((t) => t.kind === 'chat').length + 1;
    const newTab: WorkspaceTabItem = {
      id: `proj-${Date.now()}`,
      title: `Project ${nextNum}`,
      kind: 'chat',
      createdAt: new Date().toLocaleTimeString(),
    };
    setWorkspaceTabs((prev) => [...prev, newTab]);
    setActiveWorkspaceTabId(newTab.id);
    setActiveTab('console');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    sound.playFlashTick();
  }, [workspaceTabs]);

  const handleCreateCustomTab = useCallback(
    (title: string, kind: 'chat' | 'video') => {
      const count = workspaceTabs.filter((t) => t.kind === kind).length + 1;
      const cleanTitle =
        title.trim() || (kind === 'video' ? `Video Edit ${count}` : `Chat Tab ${count}`);
      const newTab: WorkspaceTabItem = {
        id: `tab-${Date.now()}`,
        title: cleanTitle,
        kind,
        createdAt: new Date().toLocaleTimeString(),
      };
      setWorkspaceTabs((prev) => [...prev, newTab]);
      setActiveWorkspaceTabId(newTab.id);
      setActiveTab(kind === 'video' ? 'video' : 'console');
      setIsNewTabModalOpen(false);
      setNewTabTitleInput('');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      sound.playOtaSuccess();
    },
    [workspaceTabs]
  );

  const handleSelectWorkspaceTab = useCallback((tab: WorkspaceTabItem) => {
    setActiveWorkspaceTabId(tab.id);
    setActiveTab(tab.kind === 'video' ? 'video' : 'console');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    sound.playFlashTick();
  }, []);

  const handleCloseWorkspaceTab = useCallback(
    (id: string) => {
      if (workspaceTabs.length <= 1) return;
      const next = workspaceTabs.filter((t) => t.id !== id);
      setWorkspaceTabs(next);
      if (activeWorkspaceTabId === id && next.length > 0) {
        setActiveWorkspaceTabId(next[0].id);
        setActiveTab(next[0].kind === 'video' ? 'video' : 'console');
      }
    },
    [workspaceTabs, activeWorkspaceTabId]
  );

  const activeWorkspaceTab = useMemo(
    () => workspaceTabs.find((t) => t.id === activeWorkspaceTabId) || workspaceTabs[0],
    [workspaceTabs, activeWorkspaceTabId]
  );

  useEffect(() => {
    if (!isInferencing) {
      setLastPowerMw(selectedChip.idlePowerMw);
    }
  }, [selectedChip.id, selectedChip.idlePowerMw, isInferencing]);

  useEffect(() => {
    sound.setMuted(isMuted);
  }, [isMuted]);

  const handleInferenceStart = (mode: 'offline' | 'vision' | 'frontier') => {
    setIsInferencing(true);
    setActiveTaskType(mode);
    setInferenceBurstId((id) => id + 1);
  };

  const handleInferenceExecuted = (latencyMs: number, sramKb: number, powerMw?: number) => {
    setLastLatencyMs(latencyMs);
    setSramUsedKb(sramKb);
    if (typeof powerMw === 'number') {
      setLastPowerMw(powerMw);
    }
    setIsInferencing(false);
    setInferenceBurstId((id) => id + 1);
  };

  const [knowledgeVersion, setKnowledgeVersion] = useState<number>(0);
  const knowledge = useMemo(() => engine.getKnowledgeBank(), [engine, knowledgeVersion]);

  const handleAddKnowledge = (item: KnowledgeItem) => {
    engine.addKnowledgeItem(item);
    setKnowledgeVersion((v) => v + 1);
  };

  const persistEvolvedRules = useCallback(
    (incoming: PersistedEvolvedRule[], nextVersion?: string) => {
      if (incoming.length === 0 && !nextVersion) return;
      if (incoming.length > 0) {
        setEvolvedRules((prev) => {
          const merged = [...incoming, ...prev].slice(0, 60);
          try {
            localStorage.setItem(STORAGE_KEYS.evolvedRules, JSON.stringify(merged));
          } catch {
            // Ignore storage quota errors
          }
          return merged;
        });
      }
      if (nextVersion) {
        setCurrentVersion(nextVersion);
        setPulseVersionTag(nextVersion);
        try {
          localStorage.setItem(STORAGE_KEYS.firmwareVersion, JSON.stringify(nextVersion));
        } catch {
          // Ignore storage quota errors
        }
      }
      setOtaState('HOT_RELOAD_SUCCESS');
      setTimeout(() => setOtaState('IDLE'), 2200);
    },
    []
  );

  const syncLiveWorldTechPulse = useCallback(
    async (force = false) => {
      if (isAirGapped) return;
      setIsPulseSyncing(true);
      try {
        const res = await fetch(`/api/assf/live-pulse${force ? '?force=true' : ''}`);
        if (!res.ok) return;
        const data = await res.json();
        const items: LivePulseItem[] = Array.isArray(data.items) ? data.items : [];
        if (items.length > 0) {
          setLivePulseItems(items);
          setLivePulseSources(Array.isArray(data.sources) ? data.sources : []);
          const nextVer = data.versionTag ? String(data.versionTag) : undefined;
          setLastPulseSyncAt(new Date().toLocaleTimeString());
          setNextPulseSec(60);

          const newlyEvolved: PersistedEvolvedRule[] = [];
          items.forEach((it) => {
            const key = it.title.trim().toLowerCase();
            if (!seenPulseTitlesRef.current.has(key)) {
              seenPulseTitlesRef.current.add(key);
              const cat = it.category === 'World & Economy' ? 'World' : 'Science';
              const resp = `[${it.category} · ${it.timestamp}] ${it.title}: ${it.summary}`;
              const trig = it.triggerKeywords || key;
              engine.addDistilledKnowledge({
                trigger: trig,
                intent: 'LIVE_WORLD_TECH_PULSE',
                response: resp,
                category: cat,
              });
              newlyEvolved.push({ trigger: trig, response: resp, category: cat });
            }
          });

          if (newlyEvolved.length > 0) {
            setKnowledgeVersion((v) => v + 1);
            persistEvolvedRules(newlyEvolved, nextVer);
          } else if (nextVer) {
            setPulseVersionTag(nextVer);
          }
        }
      } catch {
        // Silent background resilience on transient network issue
      } finally {
        setIsPulseSyncing(false);
      }
    },
    [engine, isAirGapped, persistEvolvedRules]
  );

  // Run initial live world & tech sync (uses server cache) + lightweight 10-minute background refresh
  useEffect(() => {
    if (isAirGapped) return;
    syncLiveWorldTechPulse(false);
    const syncTimer = setInterval(() => {
      syncLiveWorldTechPulse(false);
    }, 600_000);
    const countdownTimer = setInterval(() => {
      setNextPulseSec((s) => (s <= 1 ? 60 : s - 1));
    }, 1000);
    return () => {
      clearInterval(syncTimer);
      clearInterval(countdownTimer);
    };
  }, [isAirGapped, syncLiveWorldTechPulse]);

  // Lightweight Every-15-Second Firmware Micro-Evolution Loop (avoids 1Hz root re-render & network overhead)
  useEffect(() => {
    if (isAirGapped || !autoSecondUpdateEnabled) return;
    let active = true;

    const runEvolutionTick = async () => {
      let nextVer = `v5.0.${Math.floor(Date.now() / 1000) % 100000}`;
      try {
        const res = await fetch('/api/assf/version-tick');
        if (res.ok) {
          const data = await res.json();
          if (typeof data.version === 'string' && data.version) {
            nextVer = data.version;
          }
          if (data.microDelta?.trigger && data.microDelta?.response) {
            const trigKey = String(data.microDelta.trigger).toLowerCase();
            if (!seenPulseTitlesRef.current.has(trigKey)) {
              seenPulseTitlesRef.current.add(trigKey);
              engine.addDistilledKnowledge({
                trigger: trigKey,
                intent: 'SECOND_LIVE_EVOLUTION',
                response: String(data.microDelta.response),
                category: String(data.microDelta.category || 'Engineering'),
              });
              if (active) setKnowledgeVersion((v) => v + 1);
            }
          }
        }
      } catch {
        // Fallback deterministically on transient network pause
      }
      if (!active) return;
      engine.bumpLiveVersion(nextVer);
      setCurrentVersion(nextVer);
      try {
        localStorage.setItem(STORAGE_KEYS.firmwareVersion, JSON.stringify(nextVer));
      } catch {
        // Ignore quota errors
      }
    };

    const tickTimer = setInterval(runEvolutionTick, 15_000);
    return () => {
      active = false;
      clearInterval(tickTimer);
    };
  }, [isAirGapped, autoSecondUpdateEnabled, engine]);

  const logFamilyActivity = useCallback(
    (summary: string, category: 'chat' | 'gadget' | 'family' | 'engineering', overrideMember?: FamilyMemberProfile) => {
      const m = overrideMember || activeMember;
      setActivityFeed((prev) => [
        {
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toLocaleTimeString(),
          memberName: m.name,
          subAiName: m.subAiName,
          summary,
          category,
        },
        ...prev.slice(0, 29),
      ]);
    },
    [activeMember]
  );

  // Family Member CRUD Handlers
  const handleAddMember = (newMember: FamilyMemberProfile) => {
    setMembers((prev) => [...prev, newMember]);
    setActiveMemberId(newMember.id);
    logFamilyActivity(
      `Added family member "${newMember.name}" with personal Sub-AI "${newMember.subAiName}" (${newMember.role})`,
      'family',
      newMember
    );
  };

  const handleRemoveMember = (memberId: string) => {
    setMembers((prev) => {
      const filtered = prev.filter((m) => m.id !== memberId);
      if (activeMemberId === memberId && filtered.length > 0) {
        setActiveMemberId(filtered[0].id);
      }
      return filtered.length > 0 ? filtered : prev;
    });
  };

  const handleSelectMember = (memberId: string, openConsole?: boolean) => {
    setActiveMemberId(memberId);
    if (openConsole) {
      setActiveTab('console');
    }
  };

  // AI Gadget Control Handlers
  const handleApplyGadgetCommands = useCallback(
    (commands: GadgetCommand[], actorLabel: string): string[] => {
      const appliedMessages: string[] = [];
      setGadgets((prev) =>
        prev.map((g) => {
          const cmd = commands.find((c) => c.gadgetId === g.id);
          if (!cmd) return g;

          if (activeMember.gadgetScope !== 'all' && g.domain !== activeMember.gadgetScope) {
            appliedMessages.push(`Blocked (${activeMember.gadgetScope} scope): ${g.name}`);
            return g;
          }

          const nextIsOn = cmd.isOn !== undefined ? cmd.isOn : g.isOn;
          const nextMetric =
            cmd.metricValue !== undefined
              ? Math.max(g.minVal, Math.min(g.maxVal, cmd.metricValue))
              : g.metricValue;
          const nextStatus =
            cmd.statusText ||
            (nextIsOn ? `Active · ${nextMetric} ${g.unit}` : 'Standby · Off');

          appliedMessages.push(
            `${g.name} [${g.zone}] → ${nextIsOn ? 'ON' : 'OFF'} (${g.metricLabel}: ${nextMetric} ${g.unit})`
          );

          return {
            ...g,
            isOn: nextIsOn,
            metricValue: nextMetric,
            statusText: nextStatus,
          };
        })
      );

      if (appliedMessages.length > 0) {
        logFamilyActivity(`${actorLabel} executed: ${appliedMessages.join('; ')}`, 'gadget');
      }
      return appliedMessages;
    },
    [activeMember.gadgetScope, logFamilyActivity]
  );

  const handleToggleGadget = (gadgetId: string) => {
    const target = gadgets.find((g) => g.id === gadgetId);
    if (!target) return;
    handleApplyGadgetCommands(
      [
        {
          gadgetId,
          isOn: !target.isOn,
          statusText: !target.isOn ? `Active · ${target.metricValue} ${target.unit}` : 'Standby · Off',
        },
      ],
      `${activeMember.subAiName}`
    );
  };

  const handleUpdateGadgetMetric = (gadgetId: string, value: number) => {
    const target = gadgets.find((g) => g.id === gadgetId);
    if (!target) return;
    setGadgets((prev) =>
      prev.map((g) =>
        g.id === gadgetId
          ? {
              ...g,
              metricValue: value,
              isOn: value > 0 ? true : g.isOn,
              statusText: `Set to ${value} ${g.unit}`,
            }
          : g
      )
    );
  };

  const handleRunAiGadgetCommand = async (commandText: string): Promise<string> => {
    if (!isAirGapped) {
      try {
        const res = await fetch('/api/assf/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: commandText,
            chipName: selectedChip.name,
            currentVersion,
            language: 'auto',
            familyName,
            activeMember,
            gadgets,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const cmds = Array.isArray(data.distilledDiff?.gadgetCommands)
            ? (data.distilledDiff.gadgetCommands as GadgetCommand[])
            : [];
          if (cmds.length > 0) {
            const summary = handleApplyGadgetCommands(cmds, `${activeMember.subAiName}`);
            return `${data.solution}\n\nExecuted:\n• ${summary.join('\n• ')}`;
          }
          return data.solution;
        }
      } catch {
        // Fall through to offline parser
      }
    }

    const parsed = parseOfflineGadgetCommands(commandText, gadgets, activeMember.gadgetScope);
    if (parsed.commands.length > 0) {
      const applied = handleApplyGadgetCommands(parsed.commands, `${activeMember.subAiName}`);
      return `Executed offline via ${activeMember.subAiName}:\n• ${applied.join('\n• ')}`;
    }
    if (parsed.blockedNotices.length > 0) {
      return parsed.blockedNotices.join('\n');
    }
    return `No matching gadget detected in command "${commandText}". Try specifying a device name (e.g., vacuum, AC, induction, CNC spindle, boiler, conveyor).`;
  };

  const openPromptInConsole = (promptText: string) => {
    setQueuedConsolePrompt(promptText);
    setActiveTab('console');
  };

  const mobileTabs: { id: MainTab; label: string }[] = [
    { id: 'console', label: 'AI Console' },
    { id: 'game', label: 'AI Game' },
    { id: 'knowledge', label: 'Knowledge' },
    { id: 'video', label: 'Video Editor' },
    { id: 'studio', label: 'Creator & Biz' },
    { id: 'family', label: 'Family' },
    { id: 'gadgets', label: 'Gadgets' },
    { id: 'python', label: 'Python' },
    { id: 'hardware', label: 'Silicon' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      <OfflineIndicator />
      <EnteringSplash isVisible={showSplash} onComplete={() => setShowSplash(false)} />

      {/* 3-zone Header Contract */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isAirGapped={isAirGapped}
        setIsAirGapped={setIsAirGapped}
        isMuted={isMuted}
        setIsMuted={setIsMuted}
        onDeployClick={() => setIsDeployModalOpen(true)}
        onBrandClick={() => setShowSplash(true)}
        onToggleLeftSidebar={() => setIsLeftRailExpanded((v) => !v)}
        authUser={authUser}
        isAuthSigningIn={isAuthSigningIn}
        onSignInGmail={handleSignInGmail}
        onSignOut={handleSignOutGmail}
        onReloadAllSections={() => {
          sound.playFlashTick();
          setSectionReloadVersion((v) => v + 1);
        }}
        chipName={selectedChip.name}
        firmwareVersion={currentVersion}
      />

      {/* Mobile Navigation Bar + Quick New Project / Video / Tab Buttons */}
      <div className="xl:hidden border-b border-slate-800 bg-slate-950 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={handleCreateNewProject}
          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-cyan-400 text-slate-950 flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <SquarePen className="w-3.5 h-3.5" />
          <span>New Project</span>
        </button>
        <button
          type="button"
          onClick={() => setIsNewTabModalOpen(true)}
          className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-900 border border-slate-700 text-cyan-300 flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Tab</span>
        </button>
        {mobileTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === t.id
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'bg-slate-900 text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Top Precision Telemetry Ribbon with Real-Time CPU & Power Graph */}
      <TelemetryRibbon
        chip={selectedChip}
        activePartition={activePartition}
        currentVersion={currentVersion}
        isAirGapped={isAirGapped}
        sramUsedKb={sramUsedKb}
        lastLatencyMs={lastLatencyMs}
        otaState={otaState}
        autoSyncEnabled={autoSyncEnabled}
        isInferencing={isInferencing}
        activeTaskType={activeTaskType}
        lastPowerMw={lastPowerMw}
        inferenceBurstId={inferenceBurstId}
      />

      {/* Open Workspace Tabs Strip (Browser & Normal-AI Project Switcher) */}
      <div className="border-b border-slate-800/80 bg-slate-950/80 px-3 sm:px-5 py-1.5 flex items-center gap-1.5 overflow-x-auto text-xs">
        {workspaceTabs.map((tab) => {
          const isCurrent =
            tab.id === activeWorkspaceTabId &&
            ((tab.kind === 'chat' && activeTab === 'console') ||
              (tab.kind === 'video' && activeTab === 'video'));
          return (
            <div
              key={tab.id}
              className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-md border transition-colors shrink-0 ${
                isCurrent
                  ? 'bg-slate-900 border-cyan-500/60 text-white font-semibold'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectWorkspaceTab(tab)}
                className="flex items-center gap-1.5 text-xs whitespace-nowrap"
              >
                {tab.kind === 'video' ? (
                  <Clapperboard className="w-3.5 h-3.5 text-violet-400" />
                ) : (
                  <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                )}
                <span>{tab.title}</span>
              </button>
              {workspaceTabs.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleCloseWorkspaceTab(tab.id)}
                  className="p-0.5 text-slate-500 hover:text-rose-400 rounded"
                  aria-label={`Close ${tab.title}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => setIsNewTabModalOpen(true)}
          className="px-2.5 py-1 rounded-md border border-dashed border-slate-700 hover:border-cyan-400 text-slate-400 hover:text-cyan-300 flex items-center gap-1 text-xs whitespace-nowrap shrink-0 transition-colors"
          title="Add a new AI Chat or Video Editor tab"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Tab</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setGuideInitialChapter(activeTab);
            setIsGuideOpen(true);
          }}
          className="ml-auto px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          title="Open ASSF Guider Assistant & Video Demonstrations"
        >
          <Film className="w-3.5 h-3.5 text-cyan-400" />
          <span>Video Guide &amp; Helper</span>
        </button>
      </div>

      {/* Left Sidebar Icon Rail + Main Content Frame */}
      <div className="flex-1 flex min-h-0">
        <LeftWorkspaceRail
          isExpanded={isLeftRailExpanded}
          onToggleExpand={() => setIsLeftRailExpanded((v) => !v)}
          activeTab={activeTab}
          onSelectMainTab={(tab) => setActiveTab(tab)}
          workspaceTabs={workspaceTabs}
          activeWorkspaceTabId={activeWorkspaceTabId}
          onSelectWorkspaceTab={handleSelectWorkspaceTab}
          onCreateNewProject={handleCreateNewProject}
          onOpenNewTabCreator={() => setIsNewTabModalOpen(true)}
          onCloseWorkspaceTab={handleCloseWorkspaceTab}
          authUser={authUser}
          isAuthSigningIn={isAuthSigningIn}
          onSignInGmail={handleSignInGmail}
          onSignOut={handleSignOutGmail}
        />

        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
          {authNotice && (
            <div className="bg-cyan-950/40 border border-cyan-500/40 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-cyan-200">
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <SectionGuideBanner
            activeTab={activeTab}
            isCollapsed={isBannerCollapsed}
            onToggleCollapse={() => setIsBannerCollapsed((v) => !v)}
            onWatchVideo={(chapterId) => {
              setGuideInitialChapter(chapterId);
              setIsGuideOpen(true);
            }}
            onOpenGuider={() => {
              setGuideInitialChapter(activeTab);
              setIsGuideOpen(true);
            }}
          />

          {isAirGapped && (
            <div className="bg-amber-950/20 border border-amber-800/60 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-amber-300">
              <div className="flex items-center gap-2.5">
                <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Air-Gapped Silicon Mode:</strong> Running 100% offline on {selectedChip.name} with local math, gadget bus, and flash rules.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAirGapped(false)}
                className="text-amber-400 hover:text-amber-200 underline whitespace-nowrap text-[11px]"
              >
                Connect Gateway (Enable Multilingual Universal Solver + Auto-OTA)
              </button>
            </div>
          )}

          <LiveWorldTechBar
            items={livePulseItems}
            sources={livePulseSources}
            lastSyncAt={lastPulseSyncAt}
            versionTag={pulseVersionTag}
            liveVersion={currentVersion}
            autoSecondUpdate={autoSecondUpdateEnabled}
            onToggleSecondUpdate={() => setAutoSecondUpdateEnabled((v) => !v)}
            nextSyncSec={nextPulseSec}
            evolvedCount={evolvedRules.length}
            isSyncing={isPulseSyncing}
            isAirGapped={isAirGapped}
            onSyncNow={() => syncLiveWorldTechPulse(true)}
            onAskPrompt={openPromptInConsole}
            onMakeVideo={openPromptInConsole}
            onBuildReport={(topic) => {
              setIncomingStudioTask({ tab: 'report', prompt: topic });
              setActiveTab('studio');
            }}
          />

          <WorkspaceErrorBoundary
            key={`sections-v${sectionReloadVersion}`}
            resetKey={`${activeTab}-${activeWorkspaceTabId}-${hardwareSubTab}-${sectionReloadVersion}`}
          >
            <div>
              {activeTab === 'console' && (
                <OfflineAiConsole
                  engine={engine}
                  chip={selectedChip}
                  isAirGapped={isAirGapped}
                  currentVersion={currentVersion}
                  familyName={familyName}
                  members={members}
                  activeMember={activeMember}
                  onSelectMember={(id) => handleSelectMember(id, false)}
                  gadgets={gadgets}
                  onApplyGadgetCommands={handleApplyGadgetCommands}
                  onLogFamilyActivity={(summary, cat) => logFamilyActivity(summary, cat)}
                  queuedPrompt={queuedConsolePrompt}
                  onClearQueuedPrompt={() => setQueuedConsolePrompt(null)}
                  onInferenceStart={handleInferenceStart}
                  onInferenceExecuted={handleInferenceExecuted}
                  onOpenInBuilder={(app) => {
                    setIncomingBuilderApp(app);
                    setActiveTab('studio');
                  }}
                  onOpenInVideoStudio={(video) => {
                    setIncomingVideoProject(video);
                    setActiveTab('video');
                  }}
                  onOpenInStudioTask={(tab, prompt) => {
                    setIncomingStudioTask({ tab, prompt });
                    setActiveTab('studio');
                  }}
                  onAiEvolved={(trigger, response, category, nextPatchVersion) => {
                    setKnowledgeVersion((v) => v + 1);
                    persistEvolvedRules(
                      [{ trigger, response, category: category || 'General' }],
                      nextPatchVersion
                    );
                  }}
                  activeProjectId={
                    activeWorkspaceTab?.kind === 'chat' ? activeWorkspaceTab.id : 'default'
                  }
                  activeProjectTitle={
                    activeWorkspaceTab?.kind === 'chat' ? activeWorkspaceTab.title : 'Main AI Chat'
                  }
                  onRequestNewProject={handleCreateNewProject}
                  onRequestNewTab={() => setIsNewTabModalOpen(true)}
                  userMemory={userMemory}
                  onUpdateUserMemory={handleUpdateUserMemory}
                  authUser={authUser}
                  onSignInGmail={handleSignInGmail}
                  isAuthSigningIn={isAuthSigningIn}
                  gameState={gameState}
                  onAwardSolveCoins={handleAwardSolveCoins}
                  onQuickBuyBooster={handleBuyBooster}
                  onConsumeEditPass={handleConsumeEditPass}
                  onRenewPassWithCoins={handleRenewPassWithCoins}
                  onOpenGameTab={() => setActiveTab('game')}
                  onConnectOnline={() => setIsAirGapped(false)}
                />
              )}

              {activeTab === 'game' && (
                <PillowfortGameArena
                  gameState={gameState}
                  entryNotice={gameEntryNotice}
                  onClearEntryNotice={() => setGameEntryNotice(null)}
                  onEarnArcadeCoins={handleEarnArcadeCoins}
                  onIssueEditPass={handleGrantEditPass}
                  onRenewPassWithCoins={handleRenewPassWithCoins}
                  onBuyBooster={handleBuyBooster}
                  onCompleteQuest={handleCompleteQuest}
                  onToggleBoostersArmed={(armed) =>
                    setGameState((prev) => ({ ...prev, boostersArmed: armed }))
                  }
                  onLaunchLinkedPrompt={(promptText) => {
                    openPromptInConsole(promptText);
                  }}
                  onOpenAiConsole={() => setActiveTab('console')}
                  onOpenVideoEditor={() => setActiveTab('video')}
                />
              )}

              {activeTab === 'knowledge' && (
                <KnowledgeVaultStudio
                  knowledge={knowledge}
                  isAirGapped={isAirGapped}
                  currentVersion={currentVersion}
                  onAddKnowledge={handleAddKnowledge}
                  onRemoveKnowledge={(id) => {
                    engine.removeKnowledgeItem(id);
                    setKnowledgeVersion((v) => v + 1);
                  }}
                  onAskInConsole={openPromptInConsole}
                  onCreateExplainerVideo={(promptText) => {
                    setIncomingVideoPrompt(promptText);
                    setActiveTab('video');
                  }}
                />
              )}

              {activeTab === 'video' && (
                <VideoEditorPro
                  key={activeWorkspaceTab?.kind === 'video' ? activeWorkspaceTab.id : 'video-main'}
                  isAirGapped={isAirGapped}
                  incomingVideo={incomingVideoProject}
                  onClearIncomingVideo={() => setIncomingVideoProject(null)}
                  initialPrompt={incomingVideoPrompt}
                  onClearInitialPrompt={() => setIncomingVideoPrompt(null)}
                  onLogActivity={(summary, cat) => logFamilyActivity(summary, cat)}
                  imageEditPasses={gameState.imageEditPasses}
                  videoEditPasses={gameState.videoEditPasses}
                  userCoins={gameState.coins}
                  onConsumeEditPass={handleConsumeEditPass}
                  onRenewPassWithCoins={handleRenewPassWithCoins}
                  onOpenJuniorForPass={() => setActiveTab('game')}
                />
              )}

              {activeTab === 'studio' && (
                <CreatorBusinessStudio
                  isAirGapped={isAirGapped}
                  onLogActivity={(summary, cat) => logFamilyActivity(summary, cat)}
                  incomingApp={incomingBuilderApp}
                  onClearIncomingApp={() => setIncomingBuilderApp(null)}
                  incomingStudioTask={incomingStudioTask}
                  onClearIncomingTask={() => setIncomingStudioTask(null)}
                />
              )}

              {activeTab === 'family' && (
                <FamilySubAiManager
                  familyName={familyName}
                  onUpdateFamilyName={(name) => {
                    setFamilyName(name);
                    logFamilyActivity(`Renamed Live Family AI Network to "${name}"`, 'family');
                  }}
                  members={members}
                  activeMemberId={activeMember.id}
                  onSelectMember={handleSelectMember}
                  onAddMember={handleAddMember}
                  onRemoveMember={handleRemoveMember}
                  activityFeed={activityFeed}
                  onPostFamilyNotice={(notice) => logFamilyActivity(notice, 'family')}
                />
              )}

              {activeTab === 'gadgets' && (
                <AiGadgetsHub
                  gadgets={gadgets}
                  activeMember={activeMember}
                  onToggleGadget={handleToggleGadget}
                  onUpdateGadgetMetric={handleUpdateGadgetMetric}
                  onRunAiGadgetCommand={handleRunAiGadgetCommand}
                  onAskConsoleDiagnostics={(g) =>
                    openPromptInConsole(
                      `Inspect ${g.name} in ${g.zone} (currently ${g.isOn ? 'ON' : 'OFF'}, ${g.metricLabel}: ${g.metricValue} ${g.unit}, ${g.powerWatts}W). Check safety, efficiency, and optimal settings.`
                    )
                  }
                />
              )}

              {activeTab === 'python' && (
                <PythonEngineerTools onAskAssfPython={openPromptInConsole} />
              )}

              {activeTab === 'hardware' && (
                <div className="space-y-6">
                  {/* Hardware Sub-Navigation */}
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setHardwareSubTab('silicon')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        hardwareSubTab === 'silicon'
                          ? 'bg-cyan-400 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Silicon & Pinout</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHardwareSubTab('ota')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        hardwareSubTab === 'ota'
                          ? 'bg-cyan-400 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Auto-OTA Pipeline</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHardwareSubTab('firmware')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        hardwareSubTab === 'firmware'
                          ? 'bg-cyan-400 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>C++ Firmware & Knowledge Export</span>
                    </button>
                  </div>

                  {hardwareSubTab === 'silicon' && (
                    <ChipPinoutSimulator
                      selectedChip={selectedChip}
                      onSelectChip={(c) => setSelectedChipId(c.id)}
                      activePartition={activePartition}
                      currentVersion={currentVersion}
                      sramUsedKb={sramUsedKb}
                      lastLatencyMs={lastLatencyMs}
                    />
                  )}

                  {hardwareSubTab === 'ota' && (
                    <AutoOtaPipeline
                      engine={engine}
                      chip={selectedChip}
                      activePartition={activePartition}
                      setActivePartition={setActivePartition}
                      currentVersion={currentVersion}
                      setCurrentVersion={setCurrentVersion}
                      otaState={otaState}
                      setOtaState={setOtaState}
                      autoSyncEnabled={autoSyncEnabled}
                      setAutoSyncEnabled={setAutoSyncEnabled}
                      userMemory={userMemory}
                    />
                  )}

                  {hardwareSubTab === 'firmware' && (
                    <FirmwareExporter
                      chip={selectedChip}
                      knowledge={knowledge}
                      currentVersion={currentVersion}
                      onAddKnowledge={handleAddKnowledge}
                    />
                  )}
                </div>
              )}
            </div>
          </WorkspaceErrorBoundary>
        </main>
      </div>

      {/* Add New Tab Modal */}
      {isNewTabModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl text-xs">
            <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-white text-sm">Add New Workspace Tab</span>
              <button
                type="button"
                onClick={() => setIsNewTabModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1.5">Tab Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewTabKindInput('chat')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      newTabKindInput === 'chat'
                        ? 'bg-cyan-950/60 border-cyan-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4 text-cyan-400 mb-1.5" />
                    <div className="font-semibold">AI Chat Project</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Fresh conversation &amp; AI tools</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTabKindInput('video')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      newTabKindInput === 'video'
                        ? 'bg-violet-950/60 border-violet-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Clapperboard className="w-4 h-4 text-violet-400 mb-1.5" />
                    <div className="font-semibold">AI Video Editor</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Upload &amp; edit video with ASSF AI</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Tab Name (optional)</label>
                <input
                  value={newTabTitleInput}
                  onChange={(e) => setNewTabTitleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateCustomTab(newTabTitleInput, newTabKindInput);
                  }}
                  placeholder={
                    newTabKindInput === 'video'
                      ? 'e.g., Travel Reel Edit'
                      : 'e.g., Study Helper, Startup Ideas'
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewTabModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateCustomTab(newTabTitleInput, newTabKindInput)}
                  className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold"
                >
                  Create Tab
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean Editorial Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 px-6 py-4 text-xs font-mono text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <span>ASSF Intelligence · {familyName}</span>
            <span aria-hidden="true">·</span>
            <span>Created by ASSF Technology and Enterprise</span>
          </div>
          <div className="flex items-center gap-2 text-slate-300 font-medium">
            <span>Created by Fahad sha</span>
          </div>
        </div>
      </footer>

      <DeployModal
        isOpen={isDeployModalOpen}
        onClose={() => setIsDeployModalOpen(false)}
        chip={selectedChip}
        knowledge={knowledge}
        currentVersion={currentVersion}
      />

      {/* Interactive Video Demonstration & Guider Assistant Studio */}
      <GuiderVideoStudio
        isOpen={isGuideOpen}
        initialChapterId={guideInitialChapter}
        onClose={() => setIsGuideOpen(false)}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />
    </div>
  );
}
