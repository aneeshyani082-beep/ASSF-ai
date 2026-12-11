import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { EdgeInferenceEngine } from '../services/edgeInferenceEngine';
import { parseOfflineGadgetCommands } from '../services/familyAndGadgetDefaults';
import { buildOfflineAdaptiveApp, isBuildRequestPrompt } from '../services/appBuilderFallback';
import {
  buildImageToVideoProject,
  buildOfflineVideoProject,
  detectCartoonicIntent,
  isVideoRequestPrompt,
} from '../services/videoStudioEngine';
import { buildOfflinePhotoProject, isPhotoRequestPrompt } from '../services/photoStudioEngine';
import {
  buildOfflinePosterProject,
  buildOfflineReportProject,
  buildOfflineVisualSvg,
  isDiagramRequestPrompt,
  isPosterRequestPrompt,
  isReportRequestPrompt,
  tryInstantLocalFastPath,
} from '../services/studioFallback';
import { InlineVideoPlayerCard } from './InlineVideoPlayerCard';
import { InlinePhotoCard } from './InlinePhotoCard';
import {
  InlinePosterCard,
  InlineReportCard,
  InlineSvgVisualCard,
} from './InlineAdvancedArtifacts';
import {
  AiGadget,
  AttachedDocumentPayload,
  BuiltAppPreview,
  BuiltPhotoProject,
  BuiltVideoProject,
  ChatMessage,
  ChipSpec,
  FamilyMemberProfile,
  GadgetCommand,
  OpenArtStylePack,
  SUPPORTED_LANGUAGES,
  VideoGenerationType,
} from '../types/edge';
import {
  AssfCheatCodeMode,
  CHEAT_CODE_PROFILES,
  parseCheatCodeInput,
} from '../utils/cheatCodes';
import {
  detectSpeechRecognitionLang,
  looksNonEnglishInput,
  speakMultilingualText,
  stopMultilingualSpeech,
} from '../utils/multilingualSpeech';
import {
  buildUserProfileKnowledgeDelta,
  extractUserMemoryUpdates,
  type UserMood,
  type UserProfileMemory,
} from '../utils/userMemory';
import {
  MAX_COIN_LIMIT,
  ONLINE_CHAT_COIN_COST,
  CHEAT_CODE_COIN_COST,
  MAX_ONLINE_CHATS_LIMIT,
  buildEfficiencyPayloadFromGame,
  type BoosterId,
  type PillowfortGameState,
} from '../utils/pillowfortGame';
import {
  buildConnectedAppFallbackResponse,
  getActiveConnectedApps,
  hasFullPowerConnectedApps,
  isLockedPillowfortApp,
  loadConnectedApps,
  saveConnectedApps,
  type ConnectedAppBridge,
} from '../utils/connectedApps';
import { sound } from '../services/soundEffects';
import { downloadAnswerPdf, printAnswerHtml } from '../services/pdfExport';
import {
  Send,
  Terminal,
  Sparkles,
  Trash2,
  Zap,
  Code2,
  Globe,
  Layers,
  GraduationCap,
  Camera,
  Image as ImageIcon,
  Paperclip,
  Mic,
  Volume2,
  VolumeX,
  X,
  RefreshCw,
  Eye,
  Radio,
  Users,
  ExternalLink,
  Search,
  BrainCircuit,
  Printer,
  FileDown,
  Monitor,
  Smartphone,
  Download,
  Hammer,
  Film,
  FileText,
  UserCircle2,
  SquarePen,
  FolderPlus,
  Link2,
  Flame,
  CheckCircle2,
  AlertCircle,
  Plus,
  Wand2,
  Lock,
  Play,
  Square,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface OfflineAiConsoleProps {
  engine: EdgeInferenceEngine;
  chip: ChipSpec;
  isAirGapped: boolean;
  currentVersion: string;
  familyName: string;
  members: FamilyMemberProfile[];
  activeMember: FamilyMemberProfile;
  onSelectMember: (memberId: string) => void;
  gadgets: AiGadget[];
  onApplyGadgetCommands: (commands: GadgetCommand[], actorLabel: string) => string[];
  onLogFamilyActivity: (summary: string, category: 'chat' | 'gadget' | 'family' | 'engineering') => void;
  queuedPrompt?: string | null;
  onClearQueuedPrompt?: () => void;
  onInferenceStart?: (mode: 'offline' | 'vision' | 'frontier') => void;
  onInferenceExecuted: (latencyMs: number, sramKb: number, powerMw?: number) => void;
  onOpenInBuilder?: (app: BuiltAppPreview) => void;
  onOpenInVideoStudio?: (video: BuiltVideoProject) => void;
  onOpenInStudioTask?: (tab: 'report' | 'poster', prompt: string) => void;
  onAiEvolved?: (trigger: string, response: string, category?: string, nextPatchVersion?: string) => void;
  activeProjectId?: string;
  activeProjectTitle?: string;
  onRequestNewProject?: () => void;
  onRequestNewTab?: () => void;
  userMemory?: UserProfileMemory;
  onUpdateUserMemory?: (next: UserProfileMemory, learnedFields?: string[]) => void;
  authUser?: { uid: string; email?: string | null; displayName?: string | null; photoURL?: string | null } | null;
  onSignInGmail?: () => void;
  isAuthSigningIn?: boolean;
  gameState?: PillowfortGameState;
  onAwardSolveCoins?: (
    cheatMode: AssfCheatCodeMode,
    usedPillowfort: boolean,
    isSlashCommand?: boolean
  ) => { delta: number; totalCoins: number };
  onQuickBuyBooster?: (boosterId: BoosterId) => boolean;
  onConsumeEditPass?: (kind: 'image' | 'video', actionLabel?: string) => boolean;
  onRenewPassWithCoins?: (kind: 'image' | 'video' | 'both') => boolean;
  onOpenGameTab?: () => void;
  onConnectOnline?: () => void;
}

type PromptCategory = 'all' | 'video' | 'lifestyle' | 'build' | 'tech' | 'btech' | 'vision' | 'python' | 'java' | 'cpp' | 'world' | 'silicon';

interface PromptOption {
  label: string;
  prompt: string;
  category: PromptCategory;
  badge: string;
}

// Check speech recognition support
const SpeechRecognitionAPI =
  typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : null;

function createMemberWelcome(
  member: FamilyMemberProfile,
  familyName: string,
  chip: ChipSpec,
  currentVersion: string
): ChatMessage {
  const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === member.languageCode);
  const langLabel = member.customLanguage || langObj?.name || 'Any Language';
  return {
    id: `welcome-${member.id}`,
    sender: 'chip',
    text: `[${member.subAiName} · ${familyName} · Firmware ${currentVersion}]
Personal Sub-AI ready for ${member.name} (${member.role}) on ${chip.name}.

• Spoken & Written Language: ${langLabel} (speak or type in any language)
• Specialty Focus: ${member.specialty}
• AI Gadgets Scope: ${member.gadgetScope.toUpperCase()} household & industrial devices
• Capabilities: Photo/Camera inspection, B.Tech & world knowledge, Python engineering scripts, and live gadget control.`,
    timestamp: new Date().toLocaleTimeString(),
  };
}

export const OfflineAiConsole: React.FC<OfflineAiConsoleProps> = ({
  engine,
  chip,
  isAirGapped,
  currentVersion,
  familyName,
  members,
  activeMember,
  onSelectMember,
  gadgets,
  onApplyGadgetCommands,
  onLogFamilyActivity,
  queuedPrompt,
  onClearQueuedPrompt,
  onInferenceStart,
  onInferenceExecuted,
  onOpenInBuilder,
  onOpenInVideoStudio,
  onOpenInStudioTask,
  onAiEvolved,
  activeProjectId = 'default',
  activeProjectTitle,
  onRequestNewProject,
  onRequestNewTab,
  userMemory,
  onUpdateUserMemory,
  authUser,
  onSignInGmail,
  isAuthSigningIn,
  gameState,
  onAwardSolveCoins,
  onQuickBuyBooster,
  onConsumeEditPass,
  onRenewPassWithCoins,
  onOpenGameTab,
  onConnectOnline,
}) => {
  const currentVersionRef = useRef(currentVersion);
  useEffect(() => {
    currentVersionRef.current = currentVersion;
  }, [currentVersion]);

  const sessionCacheRef = useRef<Map<string, { cachedAtMs: number; ttlMs: number; message: ChatMessage }>>(new Map());
  const threadKey = `${activeProjectId}_${activeMember.id}`;

  const [appPreviewViewport, setAppPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [isChatExpanded, setIsChatExpanded] = useState<boolean>(false);
  const chatPointerDownRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isChatExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsChatExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isChatExpanded]);

  const handleChatSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    chatPointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleChatSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const start = chatPointerDownRef.current;
    chatPointerDownRef.current = null;
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
    if (window.getSelection()?.toString().trim()) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, a, input, textarea, select, option, label, canvas, pre, code, img, video, audio, iframe, [role="button"], [data-no-expand-toggle]'
      )
    ) {
      return;
    }
    setIsChatExpanded((v) => !v);
  };
  const [threadsByMember, setThreadsByMember] = useState<Record<string, ChatMessage[]>>(() => {
    try {
      const raw = localStorage.getItem('assf_console_threads_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // Ignore storage read error
    }
    return {
      [threadKey]: [createMemberWelcome(activeMember, familyName, chip, currentVersion)],
    };
  });

  const initialThreadMessages = useMemo((): ChatMessage[] => {
    const welcome = createMemberWelcome(activeMember, familyName, chip, currentVersionRef.current);
    if (activeProjectTitle && activeProjectId !== 'default') {
      return [
        {
          ...welcome,
          text: `[${activeProjectTitle} · ${activeMember.subAiName} · ${currentVersionRef.current}]\nFresh AI project workspace ready${userMemory?.nickname || userMemory?.displayName ? ` for ${userMemory.nickname || userMemory.displayName}` : ''}. Ask anything, generate photos/videos, or build interactive apps.`,
        },
      ];
    }
    return [welcome];
  }, [activeMember, familyName, chip, activeProjectId, activeProjectTitle, userMemory?.nickname, userMemory?.displayName]);

  const messages = threadsByMember[threadKey] || initialThreadMessages;

  // Persist compact text chat history per project & sub-AI across tabs/reloads
  useEffect(() => {
    try {
      const trimmed: Record<string, ChatMessage[]> = {};
      const entries = Object.entries(threadsByMember).slice(-16);
      for (const [k, list] of entries) {
        trimmed[k] = list.slice(-24).map((m) => ({
          ...m,
          image: undefined,
          builtApp: undefined,
          builtVideo: undefined,
          builtPhoto: undefined,
        }));
      }
      localStorage.setItem('assf_console_threads_v1', JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors
    }
  }, [threadsByMember]);

  const setMessagesForActiveMember = useCallback(
    (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
      setThreadsByMember((prev) => {
        const current = prev[threadKey] || initialThreadMessages;
        const next = typeof updater === 'function' ? updater(current) : updater;
        return { ...prev, [threadKey]: next };
      });
    },
    [threadKey, initialThreadMessages]
  );

  const [selectedLangCode, setSelectedLangCode] = useState<string>(activeMember.languageCode || 'auto');
  const [customLanguageInput, setCustomLanguageInput] = useState<string>(activeMember.customLanguage || '');
  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState<boolean>(false);
  const [memoryDraft, setMemoryDraft] = useState<UserProfileMemory>(userMemory || {});
  const [isPushingProfileUpdate, setIsPushingProfileUpdate] = useState<boolean>(false);

  useEffect(() => {
    setMemoryDraft(userMemory || {});
  }, [userMemory]);

  useEffect(() => {
    setSelectedLangCode(activeMember.languageCode || 'auto');
    setCustomLanguageInput(activeMember.customLanguage || '');
  }, [activeMember.id, activeMember.languageCode, activeMember.customLanguage]);

  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEnhancingPrompt, setIsEnhancingPrompt] = useState(false);
  const [useFrontierSolver, setUseFrontierSolver] = useState(true);
  const [useLiveSearch, setUseLiveSearch] = useState(true);
  const [reasoningDepth, setReasoningDepth] = useState<'fast' | 'balanced' | 'deep' | 'ultra'>('fast');
  const [activeCheatCode, setActiveCheatCode] = useState<AssfCheatCodeMode>('default');
  const [flashSyncToast, setFlashSyncToast] = useState<string | null>(null);
  const [chatGateAlert, setChatGateAlert] = useState<{
    kind: 'offline' | 'limit' | 'coins';
    message: string;
  } | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<PromptCategory>('all');

  // Connected External Apps & Full-Power Bridge State
  const [connectedApps, setConnectedApps] = useState<ConnectedAppBridge[]>(() => loadConnectedApps());
  const [fullPowerMode, setFullPowerMode] = useState<boolean>(() =>
    hasFullPowerConnectedApps(loadConnectedApps())
  );
  const [isAppsModalOpen, setIsAppsModalOpen] = useState<boolean>(false);
  const [newAppUrlInput, setNewAppUrlInput] = useState<string>('');
  const [newAppNameInput, setNewAppNameInput] = useState<string>('');
  const [syncingAppId, setSyncingAppId] = useState<string | null>(null);
  const [appSyncNotice, setAppSyncNotice] = useState<string | null>(null);
  const appNotesFileInputRef = useRef<{ appId: string } | null>(null);
  const appFileUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveConnectedApps(connectedApps);
  }, [connectedApps]);

  const handleSyncConnectedAppUrl = useCallback(
    async (appId: string, url: string, name?: string) => {
      if (!url.trim() || syncingAppId) return;
      setSyncingAppId(appId);
      setAppSyncNotice(null);
      try {
        const res = await fetch('/api/assf/connect-app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: url.trim(), name }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAppSyncNotice(data.error || 'Could not sync URL.');
          return;
        }
        setConnectedApps((prev) =>
          prev.map((a) =>
            a.id === appId
              ? {
                  ...a,
                  name: data.name || a.name,
                  platform: data.platform || a.platform,
                  accessStatus: data.status || 'synced',
                  fetchedSummary: data.summary || a.fetchedSummary,
                  lastSyncedAt: new Date().toISOString(),
                }
              : a
          )
        );
        sound.playOtaSuccess();
        setAppSyncNotice(
          data.status === 'auth_required'
            ? 'App URL linked (requires Google Sign-In in browser—add any private notes below for full-power answers).'
            : 'Synced live app content into ASSF Full-Power Context!'
        );
      } catch {
        setAppSyncNotice('Network offline—saved app locally with custom notes context.');
      } finally {
        setSyncingAppId(null);
      }
    },
    [syncingAppId]
  );

  const handleAddAndConnectApp = useCallback(async () => {
    const cleanUrl = newAppUrlInput.trim();
    if (!cleanUrl) return;
    let normalized = cleanUrl;
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;

    const newId = `app-${Date.now()}`;
    let hostLabel = 'Connected App';
    try {
      hostLabel = new URL(normalized).hostname.replace(/^www\./, '');
    } catch {
      setAppSyncNotice('Please enter a valid http:// or https:// URL.');
      return;
    }

    const newEntry: ConnectedAppBridge = {
      id: newId,
      name: newAppNameInput.trim() || hostLabel,
      url: normalized,
      platform: normalized.includes('labs.google.com/pillowfort') ? 'Google Labs Pillowfort' : 'Web App / API',
      enabled: true,
      fullPowerMode: true,
      accessStatus: 'context_only',
      fetchedSummary: 'Syncing endpoint metadata...',
      userNotesOrContext: '',
      lastSyncedAt: new Date().toISOString(),
    };
    setConnectedApps((prev) => [newEntry, ...prev]);
    setFullPowerMode(true);
    setNewAppUrlInput('');
    setNewAppNameInput('');
    await handleSyncConnectedAppUrl(newId, normalized, newEntry.name);
  }, [newAppUrlInput, newAppNameInput, handleSyncConnectedAppUrl]);

  // Photo, Document & Camera State
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedFile, setAttachedFile] = useState<AttachedDocumentPayload | null>(null);
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);

  // Audio & Voice State
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState(false);
  const [handsFreeVoiceLoop, setHandsFreeVoiceLoop] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const [uartLog, setUartLog] = useState<string[]>([
    `[UART:115200] BOOT_OK: ASSF Advanced Agent Core active on ${chip.name}`,
    `[UART:115200] STREAM_ENGINE: Real-Time SSE Token Stream + Multi-Tool Dispatch Ready`,
    `[UART:115200] MULTIMODAL: Vision DVP, PDF/Doc/Code Reader, WebAudio I2S, INT8 ALU`,
  ]);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevThreadKeyRef = useRef<string>(threadKey);
  const prevMessageCountRef = useRef<number>(messages.length);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<any>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const handsFreeRef = useRef<boolean>(false);
  handsFreeRef.current = handsFreeVoiceLoop;
  const startListeningRef = useRef<() => void>(() => {});

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    if (prevThreadKeyRef.current !== threadKey) {
      prevThreadKeyRef.current = threadKey;
      prevMessageCountRef.current = messages.length;
      container.scrollTop = container.scrollHeight;
      return;
    }

    if (messages.length > prevMessageCountRef.current || isProcessing) {
      prevMessageCountRef.current = messages.length;
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [threadKey, messages.length, isProcessing]);

  // Clean up media streams and speech on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore TTS cancel cleanup errors
      }
      try {
        if (recognitionRef.current) {
          recognitionRef.current.stop();
        }
      } catch {
        // Ignore speech recognition stop errors
      }
    };
  }, []);

  // Text-To-Speech (Speech Synthesis) for Multilingual Audio Conversation in Every Language
  const speakText = useCallback(
    (text: string, msgId?: string) => {
      speakMultilingualText(text, {
        selectedLangCode,
        customLanguageInput,
        pitch: activeMember.voicePitch || 1.0,
        rate: activeMember.voiceRate || 1.04,
        onStart: () => {
          setIsSpeaking(true);
          if (msgId) setSpeakingMessageId(msgId);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
          if (handsFreeRef.current) {
            setTimeout(() => {
              startListeningRef.current();
            }, 350);
          }
        },
        onError: () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
        },
      });
    },
    [selectedLangCode, customLanguageInput, activeMember.voicePitch, activeMember.voiceRate]
  );

  const stopSpeaking = () => {
    stopMultilingualSpeech();
    setIsSpeaking(false);
    setSpeakingMessageId(null);
  };

  // Web Speech API Multilingual Voice Recognition (Microphone Input)
  const toggleSpeechRecognition = useCallback(
    (autoSendOnFinal = handsFreeRef.current) => {
      sound.playFlashTick();

      if (!SpeechRecognitionAPI) {
        setFlashSyncToast(
          'Voice microphone is not supported in this browser. Type in any language and ASSF will still speak aloud!'
        );
        setTimeout(() => setFlashSyncToast(null), 4000);
        return;
      }

      if (isListening) {
        try {
          if (recognitionRef.current) {
            recognitionRef.current.stop();
          }
        } catch {
          // Ignore stop errors
        }
        setIsListening(false);
        return;
      }

      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = detectSpeechRecognitionLang(selectedLangCode, customLanguageInput);
        let latestFinal = '';

        recognition.onstart = () => {
          setIsListening(true);
          sound.playChipBuzzer(1200);
        };

        recognition.onresult = (event: any) => {
          let transcript = '';
          let hasFinal = false;
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const chunk = event.results[i][0].transcript;
            transcript += chunk;
            if (event.results[i].isFinal) {
              hasFinal = true;
              latestFinal = transcript.trim();
            }
          }
          setInput(transcript);
          if (hasFinal && autoSendOnFinal && latestFinal) {
            try {
              recognition.stop();
            } catch {
              // Ignore stop error
            }
            setIsListening(false);
            handleSendRef.current(latestFinal);
          }
        };

        recognition.onerror = (event: any) => {
          setIsListening(false);
          if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
            setFlashSyncToast('Microphone permission denied — allow mic access in browser settings or type below.');
            setTimeout(() => setFlashSyncToast(null), 3800);
          } else if (event?.error === 'no-speech') {
            setFlashSyncToast('No voice detected — tap Voice Speak and speak closer to the mic.');
            setTimeout(() => setFlashSyncToast(null), 2600);
          }
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setIsListening(false);
        setFlashSyncToast('Unable to start microphone right now — type below to chat.');
        setTimeout(() => setFlashSyncToast(null), 3000);
      }
    },
    [isListening, selectedLangCode, customLanguageInput]
  );

  startListeningRef.current = () => {
    if (!isListening && SpeechRecognitionAPI) {
      toggleSpeechRecognition(true);
    }
  };

  // Camera Access & Viewfinder Controls
  const openCamera = async () => {
    sound.playFlashTick();
    setCameraError(null);
    setIsCameraModalOpen(true);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: cameraFacingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraError(
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow camera access in browser permissions.'
          : 'Unable to access camera hardware. Verify no other app is using your webcam.'
      );
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraModalOpen(false);
  };

  const flipCamera = async () => {
    const newMode = cameraFacingMode === 'environment' ? 'user' : 'environment';
    setCameraFacingMode(newMode);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: newMode },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      console.error(err);
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;

    sound.playFlashTick();
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setAttachedImage(dataUrl);
      closeCamera();
      sound.playOtaSuccess();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    sound.playFlashTick();
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setAttachedImage(result);
      sound.playOtaSuccess();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    sound.playFlashTick();
    const isBinaryDoc = file.type === 'application/pdf' || file.type.startsWith('image/') || file.type.startsWith('audio/');
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (isBinaryDoc) {
        setAttachedFile({
          name: file.name,
          mimeType: file.type || 'application/pdf',
          sizeBytes: file.size,
          base64Data: result,
        });
      } else {
        setAttachedFile({
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          textContent: result,
        });
      }
      sound.playOtaSuccess();
    };
    if (isBinaryDoc) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  // Handle queued prompt passed from Gadgets Hub or Python Workbench
  useEffect(() => {
    if (queuedPrompt && queuedPrompt.trim()) {
      setInput(queuedPrompt);
      onClearQueuedPrompt?.();
    }
  }, [queuedPrompt, onClearQueuedPrompt]);

  const activeLanguageLabel =
    selectedLangCode === 'custom' && customLanguageInput.trim()
      ? customLanguageInput.trim()
      : SUPPORTED_LANGUAGES.find((l) => l.code === selectedLangCode)?.name || 'Auto-Detect (Any Language)';

  const handleSendRef = useRef<(textToSend?: string) => Promise<void>>(async () => {});

  const stopGenerating = () => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    setIsProcessing(false);
    setMessagesForActiveMember((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false, text: m.text || 'Stopped by user.' } : m))
    );
    sound.playFlashTick();
  };

  const handleSend = async (textToSend?: string) => {
    const query = textToSend !== undefined ? textToSend : input;
    const imageToSend = attachedImage;
    const docToSend = attachedFile;

    if (!query.trim() && !imageToSend && !docToSend) {
      setFlashSyncToast('Type a question, pick a prompt, or attach a file/photo, then press Send.');
      setTimeout(() => setFlashSyncToast(null), 2600);
      return;
    }
    if (isProcessing) return;

    const reqStartMs = performance.now();
    sound.playFlashTick();

    const parsedCheat = parseCheatCodeInput(query.trim(), activeCheatCode);
    const resolvedCheatMode: AssfCheatCodeMode = parsedCheat.mode;
    const cleanPromptForQuery = parsedCheat.cleanPrompt;
    const isSlashCheat = parsedCheat.startsWithSlashCheat || resolvedCheatMode !== 'default';
    const requiredCoins = isSlashCheat ? CHEAT_CODE_COIN_COST : ONLINE_CHAT_COIN_COST;

    // Handle standalone cheat-code switches (/act, /tech1.0, /hnpf, /reset) locally without deducting a chat turn
    if (parsedCheat.isSwitchOnly && !imageToSend && !docToSend) {
      setChatGateAlert(null);
      setActiveCheatCode(resolvedCheatMode);
      const profile = CHEAT_CODE_PROFILES[resolvedCheatMode];
      const switchNotice =
        resolvedCheatMode === 'default'
          ? 'Cheat code cleared — Balanced ASSF mode active for subsequent messages.'
          : `Cheat code ${profile.command} locked (${profile.shortBadge}).\n${profile.description}\nNext / cheat prompt will auto-deduct ${CHEAT_CODE_COIN_COST} Coins. Send /reset to return to standard -${ONLINE_CHAT_COIN_COST} Coins mode.`;
      const userSwitchMsg: ChatMessage = {
        id: `usr-${Date.now()}`,
        sender: 'user',
        text: query,
        cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
        timestamp: new Date().toLocaleTimeString(),
      };
      const switchMsg: ChatMessage = {
        id: `chip-mode-${Date.now()}`,
        sender: 'chip',
        text: switchNotice,
        cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
        toolsUsed: [profile.shortBadge],
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessagesForActiveMember((prev) => [...prev, userSwitchMsg, switchMsg]);
      setInput('');
      sound.playOtaSuccess();
      setUartLog((prev) => [
        ...prev.slice(-15),
        `[UART:115200] CHEAT_MODE_LOCKED: ${profile.shortBadge}`,
      ]);
      return;
    }

    // Online-only + 15-chat limit + 10/50 Coin economy gate (preserves draft text if blocked)
    if (isAirGapped) {
      sound.playAlarmTone();
      setChatGateAlert({
        kind: 'offline',
        message: `AI Chat requires Online mode (-${ONLINE_CHAT_COIN_COST} Coins per chat, ${MAX_ONLINE_CHATS_LIMIT} chats max; / cheat codes -${CHEAT_CODE_COIN_COST} Coins). Switch to Online mode to chat.`,
      });
      return;
    }

    const usedOnlineChats = gameState?.onlineChatCount ?? 0;
    if (usedOnlineChats >= MAX_ONLINE_CHATS_LIMIT) {
      sound.playAlarmTone();
      setChatGateAlert({
        kind: 'limit',
        message: `Online chat limit (${MAX_ONLINE_CHATS_LIMIT}/${MAX_ONLINE_CHATS_LIMIT}) reached! Play Glitch Shooter or Junior ASSF Game to earn Coins and renew 15 chats.`,
      });
      return;
    }

    const currentCoins = gameState?.coins ?? 0;
    if (gameState && currentCoins < requiredCoins) {
      sound.playAlarmTone();
      setChatGateAlert({
        kind: 'coins',
        message: isSlashCheat
          ? `Cheat codes starting with / require ${CHEAT_CODE_COIN_COST} Coins (you have ${currentCoins}). Play the game to earn more Coins!`
          : `Online chat requires ${ONLINE_CHAT_COIN_COST} Coins (you have ${currentCoins}). Play the game to earn Coins & renew chats!`,
      });
      return;
    }

    setChatGateAlert(null);

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text:
        query ||
        (imageToSend
          ? 'Analyze this attached photo / camera snapshot'
          : `Analyze attached file "${docToSend?.name}"`),
      cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
      image: imageToSend || undefined,
      attachedFileName: docToSend?.name,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessagesForActiveMember((prev) => [...prev, userMsg]);
    setInput('');
    setAttachedImage(null);
    setAttachedFile(null);

    const activeCleanText = cleanPromptForQuery || query.trim();

    // Extract & persist any personal facts / mood shared by the user immediately
    const extracted = activeCleanText
      ? extractUserMemoryUpdates(activeCleanText, userMemory || {})
      : { next: userMemory || {}, learnedFields: [] };
    const memoryForTurn = extracted.next;
    if (
      extracted.learnedFields.length > 0 ||
      (extracted.next.recentMood && extracted.next.recentMood !== userMemory?.recentMood)
    ) {
      onUpdateUserMemory?.(extracted.next, extracted.learnedFields);
      if (extracted.learnedFields.length > 0) {
        const profDelta = buildUserProfileKnowledgeDelta(
          extracted.next,
          currentVersionRef.current,
          chip.name
        );
        engine.applyOtaPatch(profDelta.version, profDelta.deltaItems);
        onAiEvolved?.(profDelta.trigger, profDelta.response, profDelta.category, profDelta.version);
        setFlashSyncToast(`Updated ASSF (${profDelta.version}) with your info: ${extracted.learnedFields.join(' · ')}`);
        setTimeout(() => setFlashSyncToast(null), 3600);
      }
    }

    // Ultra-fast client instant path (<2ms) only when English is active so other languages translate cleanly
    const isNonEnglishActive = looksNonEnglishInput(activeCleanText, selectedLangCode);
    if (!imageToSend && !docToSend && activeCleanText && !isNonEnglishActive) {
      const instantLocal = tryInstantLocalFastPath(activeCleanText, memoryForTurn, resolvedCheatMode);
      if (instantLocal) {
        const latencyMs = Number(Math.max(0.8, performance.now() - reqStartMs).toFixed(1));
        const modeBadge =
          resolvedCheatMode !== 'default' ? [CHEAT_CODE_PROFILES[resolvedCheatMode].shortBadge] : [];
        const chipMsg: ChatMessage = {
          id: `chip-${Date.now()}`,
          sender: 'chip',
          text: instantLocal.text,
          cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
          toolsUsed: Array.from(new Set([...modeBadge, ...instantLocal.toolsUsed])),
          timestamp: new Date().toLocaleTimeString(),
          telemetry: {
            latencyMs,
            tokensPerSec: 1200,
            sramUsedKb: 18.4,
            flashFootprintKb: 1240,
            confidenceScore: 100,
            cpuCyclesEst: Math.round(latencyMs * chip.clockMhz * 1000),
            powerConsumptionMw: chip.idlePowerMw,
            triggeredAction: 'INSTANT_FAST_PATH',
            executionMode: 'CACHED INT8 KERNEL',
          },
        };
        setMessagesForActiveMember((prev) => [...prev, chipMsg]);
        sound.playChipBuzzer(1820);
        onInferenceExecuted(latencyMs, 18.4, chip.idlePowerMw);
        if (onAwardSolveCoins) {
          const usage = onAwardSolveCoins(
            resolvedCheatMode,
            Boolean(gameState?.pillowfortLinked),
            parsedCheat.startsWithSlashCheat
          );
          const chatsLeft = Math.max(0, MAX_ONLINE_CHATS_LIMIT - (usedOnlineChats + 1));
          setFlashSyncToast(
            `${usage.delta} Coins (${usage.totalCoins}/${MAX_COIN_LIMIT} left · ${chatsLeft}/${MAX_ONLINE_CHATS_LIMIT} online chats left)`
          );
          setTimeout(() => setFlashSyncToast(null), 2800);
        }
        if (autoSpeakEnabled) speakText(instantLocal.text, chipMsg.id);
        return;
      }
    }

    setIsProcessing(true);
    onInferenceStart?.(
      imageToSend || docToSend ? 'vision' : !isAirGapped && useFrontierSolver ? 'frontier' : 'offline'
    );

    setUartLog((prev) => [
      ...prev.slice(-15),
      `[UART:115200] SUB_AI[${activeMember.subAiName}] RX: "${(activeCleanText || docToSend?.name || 'Photo').slice(0, 32)}..." (${reasoningDepth.toUpperCase()}${resolvedCheatMode !== 'default' ? ` | ${resolvedCheatMode}` : ''})`,
    ]);

    // Carry topic context cleanly on short visual refinement follow-ups ("make it more realistic the video")
    const rawTrimmed = activeCleanText;
    const isVisualRefinement =
      rawTrimmed.length > 0 &&
      rawTrimmed.length < 72 &&
      /\b(more realistic|realistic|better|upgrade|re-?render|remake|regenerate|enhance)\b/i.test(rawTrimmed) &&
      /\b(video|photo|image|it|that|this|scene|clip)\b/i.test(rawTrimmed);

    let effectiveQuery = rawTrimmed;
    if (isVisualRefinement) {
      const lastMediaMsg = [...messages].reverse().find((m) => m.builtVideo || m.builtPhoto);
      if (lastMediaMsg?.builtVideo) {
        effectiveQuery = `Create a photorealistic cinema video of ${lastMediaMsg.builtVideo.title}: ${rawTrimmed}`;
      } else if (lastMediaMsg?.builtPhoto && !/\bvideo\b/i.test(rawTrimmed)) {
        effectiveQuery = `Create a realistic 4k photo of ${lastMediaMsg.builtPhoto.title}: ${rawTrimmed}`;
      }
    }

    // Connected Streaming Frontier Reasoning & Autonomous Multi-Tool Execution
    const activeApps = getActiveConnectedApps(connectedApps);
    const effectiveDepthForTurn: 'fast' | 'balanced' | 'deep' | 'ultra' =
      fullPowerMode && (reasoningDepth === 'fast' || reasoningDepth === 'balanced') ? 'ultra' : reasoningDepth;
    const appsSig = activeApps
      .map((a) => `${a.id}:${a.fullPowerMode ? 1 : 0}:${(a.userNotesOrContext || '').length}`)
      .join(',');

    if (!isAirGapped && (useFrontierSolver || imageToSend || docToSend)) {
      const normalizedOnlineKey = `${effectiveQuery.toLowerCase().trim().replace(/\s+/g, ' ')}|${selectedLangCode}|${effectiveDepthForTurn}|${useLiveSearch ? 1 : 0}|${resolvedCheatMode}|${fullPowerMode ? 1 : 0}|${appsSig}`;
      const canUseClientCache = !isVisualRefinement && !imageToSend && !docToSend && effectiveQuery.length > 0 && messages.length <= 4;
      const clientHit = canUseClientCache ? sessionCacheRef.current.get(normalizedOnlineKey) : undefined;
      if (clientHit && Date.now() - clientHit.cachedAtMs < clientHit.ttlMs) {
        const latencyMs = Number(Math.max(0.6, performance.now() - reqStartMs).toFixed(1));
        const instantCachedMsg: ChatMessage = {
          ...clientHit.message,
          id: `chip-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
          toolsUsed: Array.from(new Set(['Session Cache (<1ms)', ...(clientHit.message.toolsUsed || [])])),
          telemetry: clientHit.message.telemetry
            ? { ...clientHit.message.telemetry, latencyMs }
            : undefined,
        };
        setMessagesForActiveMember((prev) => [...prev, instantCachedMsg]);
        setIsProcessing(false);
        sound.playChipBuzzer(1820);
        onInferenceExecuted(latencyMs, 22.0, chip.idlePowerMw);
        if (onAwardSolveCoins) {
          const usage = onAwardSolveCoins(
            resolvedCheatMode,
            Boolean(gameState?.pillowfortLinked || activeApps.length > 0),
            parsedCheat.startsWithSlashCheat
          );
          const chatsLeft = Math.max(0, MAX_ONLINE_CHATS_LIMIT - (usedOnlineChats + 1));
          setFlashSyncToast(
            `${usage.delta} Coins (${usage.totalCoins}/${MAX_COIN_LIMIT} left · ${chatsLeft}/${MAX_ONLINE_CHATS_LIMIT} chats left)`
          );
          setTimeout(() => setFlashSyncToast(null), 2800);
        }
        if (autoSpeakEnabled) speakText(instantCachedMsg.text, instantCachedMsg.id);
        return;
      }

      const streamMsgId = `chip-${Date.now()}`;
      setMessagesForActiveMember((prev) => [
        ...prev,
        {
          id: streamMsgId,
          sender: 'chip',
          text: '',
          cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
          isStreaming: true,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);

      const abortController = new AbortController();
      activeAbortRef.current = abortController;
      const abortTimeoutMs =
        effectiveDepthForTurn === 'fast'
          ? 12000
          : effectiveDepthForTurn === 'balanced'
          ? 20000
          : effectiveDepthForTurn === 'deep'
          ? 32000
          : 45000;
      const abortTimer = setTimeout(() => abortController.abort(), abortTimeoutMs);

      try {
        const langForApi =
          selectedLangCode === 'custom'
            ? customLanguageInput.trim() || 'auto'
            : selectedLangCode === 'auto'
            ? 'auto'
            : `${activeLanguageLabel} (${selectedLangCode})`;

        const res = await fetch('/api/assf/solve-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            prompt: effectiveQuery,
            image: imageToSend || undefined,
            attachment: docToSend || undefined,
            chipName: chip.name,
            currentVersion: currentVersionRef.current,
            language: langForApi,
            familyName,
            activeMember,
            gadgets,
            conversationHistory: messages.slice(-12),
            useLiveSearch: Boolean(useLiveSearch || fullPowerMode),
            reasoningDepth: effectiveDepthForTurn,
            cheatCodeMode: resolvedCheatMode,
            userMemory: memoryForTurn,
            connectedApps: activeApps,
            fullPowerMode,
            cheatCodeEfficiency: gameState
              ? buildEfficiencyPayloadFromGame(gameState, resolvedCheatMode)
              : undefined,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Stream gateway HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let finalPayload: any = null;
        let streamTools: string[] = [];

        const processEventBlock = (block: string) => {
          const lines = block.split(/\r?\n/);
          let evtName = 'message';
          let dataRaw = '';
          for (const line of lines) {
            if (line.startsWith('event:')) evtName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) return;
          try {
            const parsed = JSON.parse(dataRaw);
            if (evtName === 'status' && Array.isArray(parsed.tools)) {
              streamTools = parsed.tools;
              setMessagesForActiveMember((prev) =>
                prev.map((m) => (m.id === streamMsgId ? { ...m, toolsUsed: streamTools } : m))
              );
            } else if (evtName === 'delta' && typeof parsed.text === 'string') {
              streamedText += parsed.text;
              setMessagesForActiveMember((prev) =>
                prev.map((m) =>
                  m.id === streamMsgId
                    ? { ...m, text: streamedText, toolsUsed: streamTools.length ? streamTools : m.toolsUsed }
                    : m
                )
              );
            } else if (evtName === 'done') {
              finalPayload = parsed;
            } else if (evtName === 'error') {
              throw new Error(parsed.details || parsed.error || 'Stream failure');
            }
          } catch (e) {
            if (evtName === 'error') {
              throw e instanceof Error ? e : new Error(dataRaw || 'Stream failure');
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() || '';
          for (const p of parts) {
            processEventBlock(p);
          }
        }
        if (buffer.trim()) processEventBlock(buffer);
        clearTimeout(abortTimer);

        if (!finalPayload) {
          if (streamedText.trim().length > 20) {
            finalPayload = {
              solution: streamedText,
              toolsUsed: streamTools.length > 0 ? streamTools : ['Gemini 4 Streaming'],
            };
          } else {
            throw new Error('Incomplete response from stream');
          }
        }

        let solutionText = finalPayload.solution || streamedText || 'Completed.';

        const gadgetCmds = Array.isArray(finalPayload.distilledDiff?.gadgetCommands)
          ? (finalPayload.distilledDiff.gadgetCommands as GadgetCommand[])
          : [];
        if (gadgetCmds.length > 0) {
          const applied = onApplyGadgetCommands(gadgetCmds, `${activeMember.subAiName} (${activeMember.name})`);
          if (applied.length > 0) {
            solutionText += `\n\n[AI Gadget Bus Executed]\n• ${applied.join('\n• ')}`;
          }
        }

        if (finalPayload.distilledDiff) {
          const trigger = finalPayload.distilledDiff.trigger || (query ? query.slice(0, 30) : 'visual inspection');
          const cat = finalPayload.distilledDiff.category || (imageToSend ? 'Science' : 'General');
          const nextVer = finalPayload.autoPatch?.version;
          queueMicrotask(() => {
            engine.addDistilledKnowledge({
              trigger,
              intent: finalPayload.distilledDiff.intent || 'FRONTIER_SOLVE_DISTILL',
              response: solutionText,
              category: cat,
            });
            if (!isVisualRefinement && effectiveQuery.trim() && !imageToSend && !docToSend && resolvedCheatMode === 'default') {
              engine.cacheOnlineSolution(effectiveQuery, solutionText, cat);
            }
            onAiEvolved?.(trigger, solutionText, cat, nextVer);
          });
          setFlashSyncToast(`Advanced AI self-updated ${chip.name} flash memory!`);
          setTimeout(() => setFlashSyncToast(null), 3200);
        }

        const detectedStylePack: OpenArtStylePack | undefined = detectCartoonicIntent(effectiveQuery)
          ? 'cartoon-2d'
          : undefined;
        const resolvedBuiltVideo: BuiltVideoProject | undefined =
          finalPayload.builtVideo?.scenes?.length
            ? ({
                ...(finalPayload.builtVideo as BuiltVideoProject),
                ...(imageToSend && !finalPayload.builtVideo.sourceImage ? { sourceImage: imageToSend } : {}),
                ...(detectedStylePack ? { artStyle: detectedStylePack } : {}),
                scenes: (finalPayload.builtVideo as BuiltVideoProject).scenes.map((sc) => ({
                  ...sc,
                  ...(imageToSend && !sc.mediaImage ? { mediaImage: imageToSend } : {}),
                  ...(detectedStylePack ? { artStyle: detectedStylePack } : {}),
                })),
              } as BuiltVideoProject)
            : isVideoRequestPrompt(effectiveQuery)
            ? detectedStylePack === 'cartoon-2d' && imageToSend
              ? buildImageToVideoProject(imageToSend, 'cartoon-2d', effectiveQuery)
              : buildOfflineVideoProject(effectiveQuery, imageToSend || undefined)
            : undefined;

        const resolvedBuiltApp: BuiltAppPreview | undefined = resolvedBuiltVideo
          ? undefined
          : finalPayload.builtApp?.htmlCode
          ? (finalPayload.builtApp as BuiltAppPreview)
          : !imageToSend && isBuildRequestPrompt(effectiveQuery)
          ? buildOfflineAdaptiveApp(effectiveQuery)
          : undefined;

        const resolvedBuiltPhoto: BuiltPhotoProject | undefined =
          !resolvedBuiltVideo && !resolvedBuiltApp
            ? finalPayload.builtPhoto?.title
              ? (finalPayload.builtPhoto as BuiltPhotoProject)
              : isPhotoRequestPrompt(effectiveQuery)
              ? buildOfflinePhotoProject(effectiveQuery, imageToSend || undefined)
              : undefined
            : undefined;

        const resolvedBuiltReport =
          !resolvedBuiltVideo && !resolvedBuiltApp && !resolvedBuiltPhoto
            ? finalPayload.builtReport || (!imageToSend && isReportRequestPrompt(effectiveQuery) ? buildOfflineReportProject(effectiveQuery) : undefined)
            : undefined;

        const resolvedBuiltPoster =
          !resolvedBuiltVideo && !resolvedBuiltApp && !resolvedBuiltPhoto && !resolvedBuiltReport
            ? finalPayload.builtPoster || (!imageToSend && isPosterRequestPrompt(effectiveQuery) ? buildOfflinePosterProject(effectiveQuery) : undefined)
            : undefined;

        const resolvedVisualSvg =
          !resolvedBuiltVideo && !resolvedBuiltApp && !resolvedBuiltPhoto && !resolvedBuiltReport && !resolvedBuiltPoster
            ? finalPayload.builtVisualSvg || (!imageToSend && isDiagramRequestPrompt(effectiveQuery) ? buildOfflineVisualSvg(effectiveQuery) : undefined)
            : undefined;

        const totalLatency = Number(Math.max(1.2, performance.now() - reqStartMs).toFixed(1));
        const finalTools: string[] = Array.isArray(finalPayload.toolsUsed) ? finalPayload.toolsUsed : streamTools;

        const completedOnlineMsg: ChatMessage = {
          id: streamMsgId,
          sender: 'chip',
          text: solutionText,
          cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
          isStreaming: false,
          timestamp: new Date().toLocaleTimeString(),
          toolsUsed: finalTools,
          groundingSources: Array.isArray(finalPayload.sources) ? finalPayload.sources : undefined,
          suggestedFollowUps: Array.isArray(finalPayload.suggestedFollowUps)
            ? finalPayload.suggestedFollowUps
            : undefined,
          builtApp: resolvedBuiltApp,
          builtVideo: resolvedBuiltVideo,
          builtPhoto: resolvedBuiltPhoto,
          builtReport: resolvedBuiltReport,
          builtPoster: resolvedBuiltPoster,
          builtVisualSvg: resolvedVisualSvg,
          telemetry: {
            latencyMs: totalLatency,
            tokensPerSec: 460,
            sramUsedKb: 34.2,
            flashFootprintKb: 1480,
            confidenceScore: 99.9,
            cpuCyclesEst: Math.round(totalLatency * chip.clockMhz * 1000),
            powerConsumptionMw: chip.activePowerMw,
            triggeredAction: resolvedBuiltVideo
              ? 'PROMPT_VIDEO_CREATED'
              : resolvedBuiltApp
              ? 'UNIVERSAL_APP_BUILT'
              : resolvedBuiltPhoto
              ? 'REALISTIC_PHOTO_CREATED'
              : resolvedBuiltReport
              ? 'EXECUTIVE_REPORT_CREATED'
              : resolvedBuiltPoster
              ? 'COMMERCIAL_POSTER_CREATED'
              : resolvedVisualSvg
              ? 'VECTOR_SVG_DRAWN'
              : gadgetCmds.length > 0
              ? 'AI_GADGET_DISPATCH'
              : imageToSend || docToSend
              ? 'MULTIMODAL_ANALYSIS'
              : 'AGENTIC_STREAM_SOLVE',
            executionMode: '100% OFFLINE ON-CHIP',
          },
        };

        if (canUseClientCache && solutionText.trim()) {
          if (sessionCacheRef.current.size >= 120) {
            const first = sessionCacheRef.current.keys().next().value;
            if (first !== undefined) sessionCacheRef.current.delete(first);
          }
          sessionCacheRef.current.set(normalizedOnlineKey, {
            cachedAtMs: Date.now(),
            ttlMs: finalPayload.liveGrounded ? 90_000 : 600_000,
            message: completedOnlineMsg,
          });
        }

        setMessagesForActiveMember((prev) =>
          prev.map((m) => (m.id === streamMsgId ? completedOnlineMsg : m))
        );

        activeAbortRef.current = null;
        setIsProcessing(false);
        sound.playChipBuzzer(1760);
        onInferenceExecuted(totalLatency, 34.2, chip.activePowerMw);
        if (onAwardSolveCoins) {
          const usage = onAwardSolveCoins(
            resolvedCheatMode,
            Boolean(gameState?.pillowfortLinked || activeApps.length > 0),
            parsedCheat.startsWithSlashCheat
          );
          const chatsLeft = Math.max(0, MAX_ONLINE_CHATS_LIMIT - (usedOnlineChats + 1));
          setFlashSyncToast(
            `${usage.delta} Coins (${usage.totalCoins}/${MAX_COIN_LIMIT} left · ${chatsLeft}/${MAX_ONLINE_CHATS_LIMIT} chats left)`
          );
          setTimeout(() => setFlashSyncToast(null), 2800);
        }
        onLogFamilyActivity(
          resolvedBuiltVideo
            ? `Created Video "${resolvedBuiltVideo.title}"`
            : resolvedBuiltApp
            ? `Built "${resolvedBuiltApp.appTitle}"`
            : resolvedBuiltReport
            ? `Generated Report "${resolvedBuiltReport.title}"`
            : `Solved: "${(query || docToSend?.name || 'Photo').slice(0, 56)}"`,
          resolvedBuiltVideo || resolvedBuiltApp || resolvedBuiltReport ? 'engineering' : 'chat'
        );

        if (autoSpeakEnabled || handsFreeRef.current) speakText(solutionText, streamMsgId);
        return;
      } catch (err: any) {
        clearTimeout(abortTimer);
        activeAbortRef.current = null;
        if (err?.name === 'AbortError') {
          setIsProcessing(false);
          setMessagesForActiveMember((prev) =>
            prev.map((m) =>
              m.id === streamMsgId ? { ...m, isStreaming: false, text: m.text || 'Generation stopped.' } : m
            )
          );
          return;
        }
        console.warn('Streaming solver fallback triggered:', err);
        setMessagesForActiveMember((prev) => prev.filter((m) => m.id !== streamMsgId));
      }
    }

    // 100% OFFLINE Synchronous On-Chip Execution (<1.5ms, zero artificial delay)
    const gadgetParse = parseOfflineGadgetCommands(query, gadgets, activeMember.gadgetScope);
    let appliedSummary: string[] = [];
    if (gadgetParse.commands.length > 0) {
      appliedSummary = onApplyGadgetCommands(
        gadgetParse.commands,
        `${activeMember.subAiName} (${activeMember.name})`
      );
    }

    const offlineStylePack: OpenArtStylePack | undefined = detectCartoonicIntent(effectiveQuery)
      ? 'cartoon-2d'
      : undefined;
    const offlineBuiltVideo = isVideoRequestPrompt(effectiveQuery)
      ? offlineStylePack === 'cartoon-2d' && imageToSend
        ? buildImageToVideoProject(imageToSend, 'cartoon-2d', effectiveQuery)
        : buildOfflineVideoProject(effectiveQuery, imageToSend || undefined)
      : undefined;
    const offlineBuiltApp = !imageToSend && !offlineBuiltVideo && isBuildRequestPrompt(effectiveQuery) ? buildOfflineAdaptiveApp(effectiveQuery) : undefined;
    const offlineBuiltPhoto =
      !offlineBuiltVideo && !offlineBuiltApp && isPhotoRequestPrompt(effectiveQuery)
        ? buildOfflinePhotoProject(effectiveQuery, imageToSend || undefined)
        : undefined;
    const offlineBuiltReport =
      !imageToSend && !offlineBuiltVideo && !offlineBuiltApp && !offlineBuiltPhoto && isReportRequestPrompt(effectiveQuery)
        ? buildOfflineReportProject(effectiveQuery)
        : undefined;
    const offlineBuiltPoster =
      !imageToSend && !offlineBuiltVideo && !offlineBuiltApp && !offlineBuiltPhoto && !offlineBuiltReport && isPosterRequestPrompt(effectiveQuery)
        ? buildOfflinePosterProject(effectiveQuery)
        : undefined;
    const offlineBuiltSvg =
      !imageToSend && !offlineBuiltVideo && !offlineBuiltApp && !offlineBuiltPhoto && !offlineBuiltReport && !offlineBuiltPoster && isDiagramRequestPrompt(effectiveQuery)
        ? buildOfflineVisualSvg(effectiveQuery)
        : undefined;

    const effectiveOfflineQuery = docToSend?.textContent
      ? `${effectiveQuery}\n\nFile "${docToSend.name}" preview:\n${docToSend.textContent.slice(0, 1000)}`
      : effectiveQuery;

    const { responseText, telemetry } = engine.runOfflineInference(effectiveOfflineQuery, imageToSend || undefined, {
      subAiName: activeMember.subAiName,
      memberName: activeMember.name,
      languageLabel: activeLanguageLabel,
      cheatCodeMode: resolvedCheatMode,
      userMemory: memoryForTurn,
    });

    const appOfflineFallback = !imageToSend && !offlineBuiltVideo && !offlineBuiltApp && !offlineBuiltPhoto
      ? buildConnectedAppFallbackResponse(effectiveOfflineQuery, activeApps)
      : null;

    let finalResponse = offlineBuiltVideo
      ? `Created realistic motion video "${offlineBuiltVideo.title}" (${offlineBuiltVideo.scenes.length} scenes). Play below or save .WebM to Gallery / File.`
      : offlineBuiltApp
      ? `Built "${offlineBuiltApp.appTitle}" directly in ASSF. Use the interactive preview below or download HTML.`
      : offlineBuiltPhoto
      ? `Rendered realistic photo "${offlineBuiltPhoto.title}" (${offlineBuiltPhoto.cameraLens}). Save to Gallery or download .PNG / .JPG below.`
      : offlineBuiltReport
      ? `Prepared report "${offlineBuiltReport.title}". Review metrics below or export PDF.`
      : offlineBuiltPoster
      ? `Designed commercial poster "${offlineBuiltPoster.headline}". Save .PNG to Gallery or edit in Studio.`
      : offlineBuiltSvg
      ? `Generated vector diagram "${offlineBuiltSvg.title}". Save .PNG to Gallery or download .SVG below.`
      : appOfflineFallback
      ? appOfflineFallback.text
      : docToSend?.textContent
      ? `Analyzed "${docToSend.name}" (${Math.round(docToSend.sizeBytes / 1024) || 1} KB, ${docToSend.textContent.split('\n').length} lines).\n\n${responseText}`
      : responseText;

    if (appliedSummary.length > 0) {
      finalResponse = `[OFFLINE AI GADGET BUS]\n• ${appliedSummary.join('\n• ')}\n\n` + finalResponse;
      telemetry.triggeredAction = 'OFFLINE_GADGET_CONTROL';
    } else if (offlineBuiltVideo) {
      telemetry.triggeredAction = 'OFFLINE_VIDEO_CREATED';
    } else if (offlineBuiltApp) {
      telemetry.triggeredAction = 'OFFLINE_APP_BUILT';
    } else if (offlineBuiltPhoto) {
      telemetry.triggeredAction = 'OFFLINE_PHOTO_CREATED';
    } else if (offlineBuiltReport) {
      telemetry.triggeredAction = 'OFFLINE_REPORT_CREATED';
    } else if (offlineBuiltPoster) {
      telemetry.triggeredAction = 'OFFLINE_POSTER_CREATED';
    } else if (offlineBuiltSvg) {
      telemetry.triggeredAction = 'OFFLINE_SVG_CREATED';
    } else if (gadgetParse.blockedNotices.length > 0) {
      finalResponse = gadgetParse.blockedNotices.join('\n') + '\n\n' + finalResponse;
    }

    const offlineModeTools =
      resolvedCheatMode !== 'default'
        ? [CHEAT_CODE_PROFILES[resolvedCheatMode].shortBadge, 'On-Chip Offline Synthesis (<2ms)']
        : ['On-Chip Offline Synthesis (<2ms)'];

    const chipMsg: ChatMessage = {
      id: `chip-${Date.now()}`,
      sender: 'chip',
      text: finalResponse,
      cheatCodeMode: resolvedCheatMode !== 'default' ? resolvedCheatMode : undefined,
      timestamp: new Date().toLocaleTimeString(),
      builtApp: offlineBuiltApp,
      builtVideo: offlineBuiltVideo,
      builtPhoto: offlineBuiltPhoto,
      builtReport: offlineBuiltReport,
      builtPoster: offlineBuiltPoster,
      builtVisualSvg: offlineBuiltSvg,
      toolsUsed: offlineModeTools,
      telemetry,
    };

    setMessagesForActiveMember((prev) => [...prev, chipMsg]);
    setIsProcessing(false);
    sound.playChipBuzzer(1600);
    if (autoSpeakEnabled) speakText(finalResponse, chipMsg.id);
    onInferenceExecuted(telemetry.latencyMs, telemetry.sramUsedKb, telemetry.powerConsumptionMw);
    if (onAwardSolveCoins) {
      const usage = onAwardSolveCoins(
        resolvedCheatMode,
        Boolean(gameState?.pillowfortLinked || activeApps.length > 0),
        parsedCheat.startsWithSlashCheat
      );
      const chatsLeft = Math.max(0, MAX_ONLINE_CHATS_LIMIT - (usedOnlineChats + 1));
      setFlashSyncToast(
        `${usage.delta} Coins (${usage.totalCoins}/${MAX_COIN_LIMIT} left · ${chatsLeft}/${MAX_ONLINE_CHATS_LIMIT} chats left)`
      );
      setTimeout(() => setFlashSyncToast(null), 2800);
    }
    onLogFamilyActivity(
      appliedSummary.length > 0
        ? `Offline Gadget Control: ${appliedSummary[0]}`
        : `Offline Query: "${(query || docToSend?.name || 'Photo').slice(0, 60)}"`,
      appliedSummary.length > 0 ? 'gadget' : 'chat'
    );

    setUartLog((prev) => [
      ...prev.slice(-15),
      `[UART:115200] INTENT_RESOLVED: ${telemetry.triggeredAction || 'IDLE'} (Latency: ${telemetry.latencyMs}ms)`,
      `[UART:115200] TX_COMPLETE: ${telemetry.tokensPerSec} tokens/sec on ${chip.name}`,
    ]);
  };
  handleSendRef.current = handleSend;

  const promptCatalog: PromptOption[] = [
    // Prompt-to-Video & Original AI Video Creation
    {
      label: 'Original AI Film: Mars Dawn',
      prompt: 'Create an original cinematic AI video of astronauts landing on Mars at sunrise with custom scenes',
      category: 'video',
      badge: 'AI Video',
    },
    {
      label: 'Make Smart Earbuds Video',
      prompt: 'Make a 20-second product promo video for ultra-fast charging AI wireless earbuds',
      category: 'video',
      badge: 'Make Video',
    },
    {
      label: 'Create 9:16 AI Future Reel',
      prompt: 'Create a vertical 9:16 short video about Autonomous Robots and 2026 Clean Energy',
      category: 'video',
      badge: '9:16 Reel',
    },
    {
      label: 'Make Space & Mars Explainer Video',
      prompt: 'Make an exciting explainer video about reusable rockets and the 2026 Mars mission',
      category: 'video',
      badge: 'Make Video',
    },
    {
      label: 'Realistic Golden Sunset Photo',
      prompt: 'Create a realistic 4k photo of golden hour mountain peaks reflecting over a calm ocean',
      category: 'video',
      badge: 'AI Photo',
    },
    {
      label: 'Realistic Mars Astronaut Photo',
      prompt: 'Generate a realistic image of an astronaut standing on Mars under glowing nebula sky',
      category: 'video',
      badge: 'AI Photo',
    },
    // Lifestyle, Companion, Emotions & Knowing the User
    {
      label: 'Help To Know Me',
      prompt: 'Help me get to know each other better and remember what matters most to me',
      category: 'lifestyle',
      badge: 'Know You',
    },
    {
      label: 'Who Is Your Creator?',
      prompt: 'Tell me about the creater of ASSF and what Fahadsha does',
      category: 'lifestyle',
      badge: 'Creator',
    },
    {
      label: 'Motivate Me Today',
      prompt: 'I need genuine motivation and a small practical push to keep going today',
      category: 'lifestyle',
      badge: 'Motivate',
    },
    {
      label: 'I Feel Happy Today!',
      prompt: 'I am feeling really happy and excited today!',
      category: 'lifestyle',
      badge: 'Happy',
    },
    {
      label: 'Sad & Stressed Support',
      prompt: 'I feel sad and overwhelmed right now—talk with me calmly and help me reset',
      category: 'lifestyle',
      badge: 'Care',
    },
    {
      label: 'Daily Routine & Energy Coach',
      prompt: 'Design a practical, realistic daily routine for high energy, better sleep, and calm focus alongside my work',
      category: 'lifestyle',
      badge: 'Lifestyle',
    },
    // Build Anything (Stores, Websites, Apps, Reports, Posters, Diagrams)
    {
      label: 'Build Product Storefront',
      prompt: 'Build an online electronics & smart gadget selling website with category filters, search, and working shopping cart checkout',
      category: 'build',
      badge: 'Build App',
    },
    {
      label: 'Create PDF Executive Report',
      prompt: 'Create an executive business & technology market report on 2026 Edge AI Robotics and Clean Energy ROI',
      category: 'build',
      badge: 'PDF Report',
    },
    {
      label: 'Design Commercial Poster',
      prompt: 'Design a commercial product launch poster for ASSF Quantum Edge Hub with 30% launch discount',
      category: 'build',
      badge: 'Poster',
    },
    {
      label: 'Draw Architecture Diagram',
      prompt: 'Draw a system architecture SVG diagram showing Sensor Input -> ASSF Streaming AI -> Cloud & Edge OTA Sync',
      category: 'build',
      badge: 'SVG Chart',
    },
    {
      label: 'Build B.Tech CGPA & Attendance App',
      prompt: 'Build an interactive B.Tech CGPA, SGPA, and 75% attendance calculator web app with subject tracker',
      category: 'build',
      badge: 'Build App',
    },
    // 2026+ Advanced Technology
    {
      label: 'Agentic AI & MCP',
      prompt: 'How do Model Context Protocol (MCP) and agentic AI tool loops work in modern AI systems?',
      category: 'tech',
      badge: '2026 Tech',
    },
    {
      label: 'Post-Quantum ML-KEM',
      prompt: 'Explain NIST Post-Quantum ML-KEM (FIPS 203) and ML-DSA (FIPS 204) for securing firmware updates',
      category: 'tech',
      badge: 'Security',
    },
    {
      label: 'Wi-Fi 7 & Matter 1.4',
      prompt: 'What advantages do Wi-Fi 7 Multi-Link Operation (MLO) and Matter 1.4 bring to smart homes and factories?',
      category: 'tech',
      badge: 'IoT 2026',
    },
    {
      label: 'Edge NPU & INT4 TinyML',
      prompt: 'How do modern edge NPUs like STM32N6 Neural-ART and INT4 quantization run fast AI on microcontrollers?',
      category: 'tech',
      badge: 'Edge AI',
    },
    {
      label: 'SiC/GaN & Solid-State BMS',
      prompt: 'Compare GaN vs SiC power electronics and solid-state EV battery management systems (V2G)',
      category: 'tech',
      badge: 'Energy',
    },
    // Visual & Photo Analysis
    {
      label: '📸 PCB Circuit Inspection',
      prompt: 'Inspect this circuit photo: check resistor color codes, solder joints, and detect shorts on the microcontroller GPIO lines',
      category: 'vision',
      badge: 'Visual',
    },
    {
      label: '📸 Handwritten B.Tech Math',
      prompt: 'Read the handwritten differential equations and matrix calculations in this photo and solve step-by-step',
      category: 'vision',
      badge: 'Visual',
    },
    {
      label: '📸 Oscilloscope Waveform',
      prompt: 'Analyze this oscilloscope waveform image: calculate frequency, peak-to-peak voltage, and phase margin',
      category: 'vision',
      badge: 'Visual',
    },

    // B.Tech Core Engineering
    {
      label: "Banker's Algorithm",
      prompt: "Explain Banker's Algorithm, Coffman deadlock conditions, and safe sequence determination",
      category: 'btech',
      badge: 'B.Tech OS',
    },
    {
      label: 'CPU Scheduling & TLB EAT',
      prompt: 'Calculate Effective Memory Access Time (EAT) with TLB hit ratio 95%, TLB 10ns, Memory 100ns',
      category: 'btech',
      badge: 'B.Tech OS',
    },
    {
      label: 'TCP 3-Way Handshake',
      prompt: 'Illustrate TCP 3-way connection handshake and compare Go-Back-N vs Selective Repeat efficiency',
      category: 'btech',
      badge: 'B.Tech Networks',
    },
    {
      label: 'CIDR Subnetting /26',
      prompt: 'Calculate Subnet Mask, Network ID, Broadcast ID, and usable host range for 192.168.10.0/26',
      category: 'btech',
      badge: 'B.Tech Networks',
    },
    {
      label: 'Normalization (1NF-BCNF)',
      prompt: 'Explain database normalization from 1NF to BCNF with functional dependencies and lossless join',
      category: 'btech',
      badge: 'B.Tech DBMS',
    },
    {
      label: 'Pumping Lemma Proof',
      prompt: 'Use Pumping Lemma to formally prove that L = {a^n b^n | n >= 0} is not a regular language',
      category: 'btech',
      badge: 'B.Tech TOC',
    },
    {
      label: 'K-Map 4-Variable SOP',
      prompt: 'How to minimize a 4-variable boolean function using Karnaugh Map (K-Map) Gray code grouping',
      category: 'btech',
      badge: 'B.Tech DLD',
    },
    {
      label: 'Routh-Hurwitz & Bode',
      prompt: 'State Routh-Hurwitz stability criterion and define Gain Margin (GM) and Phase Margin (PM)',
      category: 'btech',
      badge: 'B.Tech Control',
    },
    {
      label: 'Master Theorem Recurrence',
      prompt: 'Solve recurrence T(n) = 8T(n/2) + 1000n^2 using Master Theorem and state all 3 cases',
      category: 'btech',
      badge: 'B.Tech Math',
    },

    // Python
    {
      label: 'Python Asyncio',
      prompt: 'Show Python asyncio event loop pattern with gather for non-blocking telemetry',
      category: 'python',
      badge: 'Python',
    },
    {
      label: 'Python Decorators',
      prompt: 'Write a parameterized Python decorator preserving metadata with @functools.wraps',
      category: 'python',
      badge: 'Python',
    },

    // Java
    {
      label: 'Java Streams API',
      prompt: 'Write Java 17 Streams pipeline to filter, group by zone, and compute averages',
      category: 'java',
      badge: 'Java',
    },
    {
      label: 'Java ReentrantLock',
      prompt: 'Implement lock-free bounded queue in Java with ReentrantLock and Condition variables',
      category: 'java',
      badge: 'Java',
    },

    // C++
    {
      label: 'C++ Smart Pointers',
      prompt: 'Compare std::unique_ptr, std::shared_ptr, and std::weak_ptr in modern C++',
      category: 'cpp',
      badge: 'C++',
    },
    {
      label: 'C++ Move Semantics',
      prompt: 'Implement Move Constructor and Assignment (Rule of Five) in C++ to prevent deep copies',
      category: 'cpp',
      badge: 'C++',
    },

    // World Science & STEM
    {
      label: 'General Relativity',
      prompt: 'Explain Einstein’s General Relativity, time dilation, and Schwarzschild radius formula',
      category: 'world',
      badge: 'Physics',
    },
    {
      label: 'Quantum Mechanics',
      prompt: 'Explain Heisenberg uncertainty principle, Schrödinger equation, and quantum tunneling in silicon',
      category: 'world',
      badge: 'Physics',
    },
  ];

  const filteredPrompts =
    selectedCategory === 'all'
      ? promptCatalog
      : promptCatalog.filter((p) => p.category === selectedCategory);

  const handleEnhancePrompt = useCallback(async () => {
    const raw = input.trim();
    if (!raw || isEnhancingPrompt || isProcessing) return;
    setIsEnhancingPrompt(true);
    sound.playFlashTick();
    try {
      const activeApps = getActiveConnectedApps(connectedApps);
      if (isAirGapped) {
        const appNote =
          activeApps.length > 0
            ? ` Include full-power context from connected apps (${activeApps.map((a) => a.name).join(', ')}).`
            : '';
        setInput(
          `${raw} — Provide accurate step-by-step analysis, formulas or code if helpful, and clear actionable next steps.${appNote}`
        );
        return;
      }
      const res = await fetch('/api/assf/enhance-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: raw,
          connectedApps: activeApps,
          userMemory,
          language: selectedLangCode === 'custom' ? customLanguageInput : selectedLangCode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.enhancedPrompt === 'string' && data.enhancedPrompt.trim()) {
          setInput(data.enhancedPrompt.trim());
          sound.playOtaSuccess();
        }
      }
    } catch {
      setInput(`${raw} — Provide accurate, thorough, structured details and actionable examples.`);
    } finally {
      setIsEnhancingPrompt(false);
    }
  }, [
    input,
    isEnhancingPrompt,
    isProcessing,
    isAirGapped,
    connectedApps,
    userMemory,
    selectedLangCode,
    customLanguageInput,
  ]);

  return (
    <div className="space-y-4">
      {/* Hidden File Inputs for Image & Document Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/*"
        className="hidden"
      />
      <input
        type="file"
        ref={docInputRef}
        onChange={handleDocumentUpload}
        accept=".pdf,.txt,.md,.csv,.json,.py,.ts,.tsx,.js,.jsx,.c,.cpp,.h,.html,.xml,.yaml,.yml"
        className="hidden"
      />

      {/* Active Family Sub-AI & Universal Language Bar */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-cyan-300 font-semibold">
            <Users className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{familyName}</span>
          </div>

          <span className="text-slate-700" aria-hidden="true">|</span>

          <label className="flex items-center gap-2">
            <span className="text-slate-400">Active Sub-AI:</span>
            <select
              value={activeMember.id}
              onChange={(e) => {
                sound.playFlashTick();
                onSelectMember(e.target.value);
              }}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.subAiName} ({m.name} · {m.role})
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-400">Language:</span>
            <select
              value={selectedLangCode}
              onChange={(e) => {
                sound.playFlashTick();
                setSelectedLangCode(e.target.value);
              }}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-emerald-200 focus:outline-none focus:border-cyan-500"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
              <option value="custom">Other / Custom Language...</option>
            </select>
          </label>

          {selectedLangCode === 'custom' && (
            <input
              type="text"
              value={customLanguageInput}
              onChange={(e) => setCustomLanguageInput(e.target.value)}
              placeholder="Type any language (e.g., Odia, Swahili, Nepali)"
              className="bg-slate-950 border border-cyan-500/50 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none w-56"
            />
          )}
        </div>

        {/* Solver Speed/Depth Mode, About Me Memory, New Project, Voice & Clear Controls */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onRequestNewProject && (
            <button
              type="button"
              onClick={() => {
                sound.playFlashTick();
                onRequestNewProject();
              }}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition-colors"
              title="Start a brand-new AI chat project"
            >
              <SquarePen className="w-3.5 h-3.5" />
              <span>New Project</span>
            </button>
          )}

          {onRequestNewTab && (
            <button
              type="button"
              onClick={() => {
                sound.playFlashTick();
                onRequestNewTab();
              }}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 bg-slate-950 border border-slate-700 hover:border-cyan-400 text-slate-200 transition-colors"
              title="Add a new Chat or Video Editor tab"
            >
              <FolderPlus className="w-3.5 h-3.5 text-cyan-400" />
              <span>New Tab</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              setIsAppsModalOpen(true);
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
              getActiveConnectedApps(connectedApps).length > 0
                ? 'bg-cyan-950/60 border-cyan-500/60 hover:border-cyan-400 text-cyan-200'
                : 'bg-slate-950 border-slate-700 hover:border-cyan-400 text-slate-300'
            }`}
            title="Connect external apps (e.g. Google Labs Pillowfort) & manage Full-Power context"
          >
            <Link2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              Apps ({getActiveConnectedApps(connectedApps).length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              const nextVal = !fullPowerMode;
              setFullPowerMode(nextVal);
              if (nextVal) {
                setUseFrontierSolver(true);
                setUseLiveSearch(true);
                if (reasoningDepth === 'fast' || reasoningDepth === 'balanced') {
                  setReasoningDepth('ultra');
                }
              }
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
              fullPowerMode
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Use Full-Power Context + Deep Multi-Tool Reasoning & Connected App Intelligence on every chat & prompt"
          >
            <Flame className={`w-3.5 h-3.5 ${fullPowerMode ? 'text-amber-400' : 'text-slate-500'}`} />
            <span>{fullPowerMode ? 'Full Power: ON' : 'Full Power'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              setIsMemoryModalOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border bg-slate-950 border-violet-500/50 hover:border-violet-400 text-violet-200 transition-colors"
            title="View & edit what ASSF knows about you (Gmail-synced when signed in)"
          >
            <UserCircle2 className="w-3.5 h-3.5 text-violet-400" />
            <span>{userMemory?.nickname || userMemory?.displayName || 'About Me'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              if (isSpeaking) stopSpeaking();
              setAutoSpeakEnabled(!autoSpeakEnabled);
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
              autoSpeakEnabled
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Toggle automated text-to-speech audio conversation reply"
          >
            {autoSpeakEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{autoSpeakEnabled ? 'Voice: ON' : 'Voice: OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playFlashTick();
              const next = !handsFreeVoiceLoop;
              setHandsFreeVoiceLoop(next);
              if (next) {
                setAutoSpeakEnabled(true);
                setFlashSyncToast('Hands-Free Voice Loop ON — Speak, listen, and reply continuously!');
                setTimeout(() => setFlashSyncToast(null), 2800);
              }
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
              handsFreeVoiceLoop
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Auto-listen after every spoken AI reply"
          >
            <Mic className="w-3.5 h-3.5 text-amber-400" />
            <span>{handsFreeVoiceLoop ? 'Hands-Free: ON' : 'Hands-Free'}</span>
          </button>

          {!isAirGapped && (
            <>
              <button
                type="button"
                onClick={() => setUseLiveSearch(!useLiveSearch)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
                  useLiveSearch
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
                title="Ground timely 2026 facts and URLs with Google Search"
              >
                <Search className="w-3.5 h-3.5 text-emerald-400" />
                <span>{useLiveSearch ? 'Web: ON' : 'Web: OFF'}</span>
              </button>

              <label className="flex items-center gap-1.5 bg-slate-950 border border-violet-500/40 rounded-lg px-2 py-1 text-[11px]">
                <BrainCircuit className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <select
                  value={reasoningDepth}
                  onChange={(e) => setReasoningDepth(e.target.value as any)}
                  className="bg-transparent text-violet-200 font-semibold focus:outline-none cursor-pointer"
                  title="Choose response speed vs multi-tool agent reasoning depth"
                >
                  <option value="fast" className="bg-slate-950 text-white">⚡ Ultra-Fast Stream</option>
                  <option value="balanced" className="bg-slate-950 text-white">⚖️ Balanced Pro</option>
                  <option value="deep" className="bg-slate-950 text-white">🧠 Deep Verify (HIGH)</option>
                  <option value="ultra" className="bg-slate-950 text-white">🚀 Frontier Max (XHIGH + Critic)</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => setUseFrontierSolver(!useFrontierSolver)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
                  useFrontierSolver
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
                title="Toggle Universal Advanced AI vs Instant On-Chip Offline ALU"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>{useFrontierSolver ? 'Universal: ON' : 'Chip Only'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setMessagesForActiveMember([
                {
                  id: `reset-${Date.now()}`,
                  sender: 'chip',
                  text: `[${activeMember.subAiName} CLEARED] Ready for ${activeMember.name} on ${chip.name} (${activeLanguageLabel}).`,
                  timestamp: new Date().toLocaleTimeString(),
                },
              ]);
            }}
            className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-950 rounded-lg border border-slate-800 transition-colors"
            title="Clear Active Conversation"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Connected External Apps & Full-Power Knowledge Bridge Modal */}
      {isAppsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl max-w-2xl w-full max-h-[88vh] overflow-hidden shadow-2xl flex flex-col text-xs">
            <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-cyan-400" />
                <div>
                  <div className="font-bold text-white text-sm">Connected Apps &amp; Full-Power AI Bridge</div>
                  <div className="text-[11px] text-slate-400">
                    Connect external apps so ASSF uses all points, mechanics &amp; info when answering chats and prompts.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAppsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={appFileUploadRef}
              type="file"
              accept=".txt,.md,.json,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const targetId = appNotesFileInputRef.current?.appId;
                if (!file || !targetId) return;
                const targetApp = connectedApps.find((a) => a.id === targetId);
                if (isLockedPillowfortApp(targetApp)) {
                  e.target.value = '';
                  return;
                }
                const reader = new FileReader();
                reader.onload = (ev) => {
                  const content = String(ev.target?.result || '').slice(0, 4000);
                  setConnectedApps((prev) =>
                    prev.map((a) =>
                      a.id === targetId && !isLockedPillowfortApp(a)
                        ? {
                            ...a,
                            userNotesOrContext: [a.userNotesOrContext, content].filter(Boolean).join('\n\n').slice(0, 4000),
                            accessStatus: 'synced',
                          }
                        : a
                    )
                  );
                  sound.playOtaSuccess();
                  setAppSyncNotice(`Imported "${file.name}" into connected app context.`);
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {appSyncNotice && (
                <div className="p-2.5 rounded-lg bg-cyan-950/50 border border-cyan-500/40 text-cyan-200 flex items-center justify-between gap-2">
                  <span>{appSyncNotice}</span>
                  <button
                    type="button"
                    onClick={() => setAppSyncNotice(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Connect New App URL Form */}
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Connect Another App Link</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    value={newAppNameInput}
                    onChange={(e) => setNewAppNameInput(e.target.value)}
                    placeholder="App name (optional)"
                    className="sm:col-span-4 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                  <input
                    value={newAppUrlInput}
                    onChange={(e) => setNewAppUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddAndConnectApp();
                    }}
                    placeholder="https://your-app-or-api.example.com"
                    className="sm:col-span-6 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddAndConnectApp}
                    disabled={!newAppUrlInput.trim() || !!syncingAppId}
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold"
                  >
                    Connect
                  </button>
                </div>
              </div>

              {/* Connected Apps List */}
              <div className="space-y-3">
                {connectedApps.map((app) => {
                  const isLockedPillowfort = isLockedPillowfortApp(app);
                  return (
                    <div
                      key={app.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 ${
                        app.enabled
                          ? 'bg-slate-950/90 border-cyan-500/40'
                          : 'bg-slate-950/40 border-slate-800 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-white text-sm">{app.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-cyan-300">
                              {app.platform}
                            </span>
                            {isLockedPillowfort ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                                <Lock className="w-3 h-3" /> Play-Only · Protocol Locked
                              </span>
                            ) : app.accessStatus === 'synced' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" /> Synced
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                                <AlertCircle className="w-3 h-3" /> Sign-in Protected Link
                              </span>
                            )}
                          </div>
                          {!isLockedPillowfort && (
                            <a
                              href={app.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 underline break-all"
                            >
                              <span>{app.url}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isLockedPillowfort ? (
                            <button
                              type="button"
                              onClick={() => {
                                setIsAppsModalOpen(false);
                                onOpenGameTab?.();
                              }}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-cyan-400 hover:bg-cyan-300 text-slate-950 flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Play className="w-3 h-3 fill-current shrink-0" />
                              <span>Open Game Arena</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSyncConnectedAppUrl(app.id, app.url, app.name)}
                                disabled={syncingAppId === app.id}
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1 text-[11px]"
                              >
                                <RefreshCw className={`w-3 h-3 ${syncingAppId === app.id ? 'animate-spin text-cyan-400' : ''}`} />
                                <span>Sync URL</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConnectedApps((prev) =>
                                    prev.map((a) => (a.id === app.id ? { ...a, enabled: !a.enabled } : a))
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                                  app.enabled
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                    : 'bg-slate-900 border-slate-700 text-slate-400'
                                }`}
                              >
                                {app.enabled ? 'Connected ON' : 'Paused'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-relaxed bg-slate-900/70 p-2.5 rounded-lg border border-slate-800">
                        {app.fetchedSummary}
                      </p>

                      {isLockedPillowfort ? (
                        <div className="p-2.5 rounded-lg bg-slate-900/60 border border-emerald-500/30 text-[11px] text-emerald-200/90 flex items-center gap-2 select-none">
                          <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>
                            Arena game protocol is locked read-only during play.
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="text-[11px] font-semibold text-amber-200">
                              Full-Power App Points, Prompts &amp; Private Context (auto-used in all answers)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                appNotesFileInputRef.current = { appId: app.id };
                                appFileUploadRef.current?.click();
                              }}
                              className="text-[11px] text-cyan-300 hover:text-cyan-200 underline"
                            >
                              Import .txt/.json/.md
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            value={app.userNotesOrContext}
                            onChange={(e) => {
                              const val = e.target.value;
                              setConnectedApps((prev) =>
                                prev.map((a) => (a.id === app.id ? { ...a, userNotesOrContext: val } : a))
                              );
                            }}
                            placeholder="Paste any key points, rules, characters, prompts, API details, or specs from this app so ASSF AI answers with 100% of your project data..."
                            className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setFullPowerMode(true);
                  setUseFrontierSolver(true);
                  setUseLiveSearch(true);
                  if (reasoningDepth === 'fast' || reasoningDepth === 'balanced') {
                    setReasoningDepth('ultra');
                  }
                  setIsAppsModalOpen(false);
                  handleSend(
                    'Use full power information from my connected apps and tell me how we can chat, prompt, and build right now.'
                  );
                }}
                className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center gap-1.5"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Chat with Connected App (Full Power)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playOtaSuccess();
                  setIsAppsModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* About Me / Personal Memory Drawer Modal */}
      {isMemoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-violet-500/40 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl text-xs">
            <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCircle2 className="w-4 h-4 text-violet-400" />
                <span className="font-bold text-white text-sm">ASSF Personal Profile &amp; Memory</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMemoryModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white">
                    {authUser ? 'Synced to Gmail Account' : 'Guest Local Memory'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {authUser
                      ? `${authUser.email || authUser.displayName} (Saved automatically across devices)`
                      : 'Sign in with Gmail to save your profile across browsers'}
                  </div>
                </div>
                {!authUser && onSignInGmail && (
                  <button
                    type="button"
                    onClick={onSignInGmail}
                    disabled={isAuthSigningIn}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 font-semibold text-[11px] shrink-0"
                  >
                    {isAuthSigningIn ? 'Signing in...' : 'Sign in Gmail'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Your Name / Nickname</label>
                  <input
                    value={memoryDraft.nickname || ''}
                    onChange={(e) => setMemoryDraft((d) => ({ ...d, nickname: e.target.value }))}
                    placeholder="What should ASSF call you?"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Current Mood</label>
                  <select
                    value={memoryDraft.recentMood || 'neutral'}
                    onChange={(e) => setMemoryDraft((d) => ({ ...d, recentMood: e.target.value as UserMood }))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="neutral">Balanced / Calm</option>
                    <option value="happy">Happy / Excited</option>
                    <option value="motivated">Focused / Motivated</option>
                    <option value="sad">Sad / Low</option>
                    <option value="stressed">Stressed / Overwhelmed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Role / Study / Work</label>
                <input
                  value={memoryDraft.roleOrWork || ''}
                  onChange={(e) => setMemoryDraft((d) => ({ ...d, roleOrWork: e.target.value }))}
                  placeholder="e.g., B.Tech student, Software Engineer, Founder"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Main Goal Right Now</label>
                <input
                  value={memoryDraft.mainGoal || ''}
                  onChange={(e) => setMemoryDraft((d) => ({ ...d, mainGoal: e.target.value }))}
                  placeholder="e.g., Launch my startup, pass exams, build fitness habit"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Interests &amp; Hobbies</label>
                <input
                  value={memoryDraft.interests || ''}
                  onChange={(e) => setMemoryDraft((d) => ({ ...d, interests: e.target.value }))}
                  placeholder="e.g., Robotics, AI filmmaking, cricket, lo-fi music"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Personal Notes / Skills / AI Context</label>
                <textarea
                  rows={2}
                  value={memoryDraft.notes || ''}
                  onChange={(e) => setMemoryDraft((d) => ({ ...d, notes: e.target.value }))}
                  placeholder="Any custom facts, skills, coding stack, location, or instructions ASSF should always apply..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-cyan-400 resize-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsMemoryModalOpen(false);
                    handleSend('What do you know about me? Help get to know me.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-cyan-400 text-cyan-300 font-medium"
                >
                  Ask ASSF &quot;Know Me&quot;
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsMemoryModalOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isPushingProfileUpdate}
                    onClick={async () => {
                      const nextMem: UserProfileMemory = {
                        ...memoryDraft,
                        ...(authUser?.email ? { email: authUser.email } : {}),
                        ...(authUser?.displayName && !memoryDraft.displayName
                          ? { displayName: authUser.displayName }
                          : {}),
                        updatedAt: new Date().toISOString(),
                      };
                      onUpdateUserMemory?.(nextMem, ['Profile Updated']);
                      setIsPushingProfileUpdate(true);

                      const localDelta = buildUserProfileKnowledgeDelta(
                        nextMem,
                        currentVersionRef.current,
                        chip.name
                      );
                      let appliedVersion = localDelta.version;
                      let appliedResponse = localDelta.response;
                      let appliedTrigger = localDelta.trigger;
                      let appliedItems = localDelta.deltaItems;

                      if (!isAirGapped) {
                        try {
                          const res = await fetch('/api/edge/compile-update', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              domain: 'personalized-user',
                              currentVersion: currentVersionRef.current,
                              targetChip: chip.name,
                              userMemory: nextMem,
                            }),
                          });
                          if (res.ok) {
                            const data = await res.json();
                            if (data?.patch?.version && Array.isArray(data?.patch?.knowledgeDelta)) {
                              appliedVersion = String(data.patch.version);
                              appliedItems = data.patch.knowledgeDelta;
                              appliedResponse =
                                data.patch.knowledgeDelta[0]?.responseTemplate || localDelta.response;
                              appliedTrigger =
                                data.patch.knowledgeDelta[0]?.triggerPattern || localDelta.trigger;
                            }
                          }
                        } catch {
                          // Cleanly keep local deterministic profile delta
                        }
                      }

                      engine.applyOtaPatch(appliedVersion, appliedItems);
                      onAiEvolved?.(appliedTrigger, appliedResponse, 'General', appliedVersion);
                      onLogFamilyActivity(
                        `Updated ASSF (${appliedVersion}) with personal info for ${nextMem.nickname || nextMem.displayName || activeMember.name}`,
                        'engineering'
                      );

                      setIsPushingProfileUpdate(false);
                      setIsMemoryModalOpen(false);
                      sound.playOtaSuccess();
                      setFlashSyncToast(`Updated ASSF (${appliedVersion}) with your personal info`);
                      setTimeout(() => setFlashSyncToast(null), 3200);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-slate-950 font-semibold flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isPushingProfileUpdate ? 'Updating AI...' : 'Save & Push AI Update'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Auto-Bake Notification Toast */}
      {flashSyncToast && (
        <div className="bg-emerald-950/80 border border-emerald-500/60 text-emerald-300 text-xs font-mono px-3.5 py-2 rounded-lg flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-400" />
            <span>{flashSyncToast}</span>
          </div>
          <span className="text-[10px] text-emerald-400 uppercase font-bold">Memory Synced</span>
        </div>
      )}

      {/* Live Camera Viewfinder Modal */}
      {isCameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col font-mono text-xs">
            {/* Camera Header */}
            <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between text-slate-300">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-white">ASSF Optical Camera Viewfinder</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                  {cameraFacingMode === 'environment' ? 'Rear (Macro)' : 'Front'}
                </span>
              </div>
              <button
                onClick={closeCamera}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Video Viewport with Reticle */}
            <div className="relative bg-black aspect-video flex items-center justify-center overflow-hidden">
              {cameraError ? (
                <div className="p-6 text-center text-rose-300 space-y-2">
                  <p className="font-bold">Camera Initialization Error</p>
                  <p className="text-[11px] text-slate-400">{cameraError}</p>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />

                  {/* Optical Reticle Overlay */}
                  <div className="absolute inset-0 pointer-events-none border border-cyan-500/20 m-6 flex flex-col justify-between p-3">
                    <div className="flex justify-between text-[10px] text-cyan-400 font-mono">
                      <span>[+] OPTICAL RETICLE</span>
                      <span>DVP 1080P</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>ALIGN CIRCUIT / MATH / PCB</span>
                      <span>AUTO-FOCUS</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Camera Controls Bar */}
            <div className="bg-slate-950 p-4 border-t border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={flipCamera}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg flex items-center gap-1.5 text-xs transition-colors"
                title="Switch Camera (Front / Back)"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Switch Camera</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeCamera}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={capturePhoto}
                  disabled={!!cameraError}
                  className="px-4 py-2 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-bold rounded-lg flex items-center gap-1.5 text-xs transition-colors shadow-sm"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Snapshot</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Expanded Image Lightbox Modal */}
      {expandedImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setExpandedImage(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh] bg-slate-900 border border-slate-700 rounded-xl overflow-hidden p-2 shadow-2xl">
            <button
              onClick={() => setExpandedImage(null)}
              className="absolute top-4 right-4 bg-slate-950/80 text-white p-2 rounded-full border border-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={expandedImage}
              alt="Expanded Preview"
              className="max-h-[80vh] w-auto object-contain rounded-lg"
            />
          </div>
        </div>
      )}

      {/* Main Console Box — Touch empty screen space to toggle bigger space <-> original compact shape */}
      <div
        onPointerDown={handleChatSurfacePointerDown}
        onClick={handleChatSurfaceClick}
        className={`flex flex-col transition-all duration-200 ${
          isChatExpanded
            ? 'fixed inset-1 sm:inset-3 z-50 bg-slate-950 border border-cyan-500/60 rounded-xl shadow-2xl'
            : 'bg-slate-900/60 border border-slate-800 rounded-xl min-h-[360px]'
        }`}
      >
        {/* Terminal Header */}
        <div className="bg-slate-950 px-4 py-2.5 border-b border-slate-800 rounded-t-xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-slate-200 font-semibold">{activeMember.subAiName} · {chip.name}</span>
            <span className="text-slate-600">·</span>
            <span className="text-cyan-400">{activeLanguageLabel}</span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {isSpeaking && (
              <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] animate-pulse">
                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                <span>{activeMember.subAiName} Speaking...</span>
                <button
                  onClick={stopSpeaking}
                  className="ml-1 text-[10px] text-slate-400 hover:text-rose-400 underline"
                >
                  Stop
                </button>
              </div>
            )}
            <span className="hidden sm:inline text-slate-500 text-[11px]">Core: {chip.clockMhz} MHz</span>
            <span className="text-emerald-400 font-medium">ASSF v5.0 ONLINE</span>
            <button
              type="button"
              onClick={() => setIsChatExpanded((v) => !v)}
              className={`px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                isChatExpanded
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-slate-900 text-cyan-300 border-slate-700 hover:border-cyan-400'
              }`}
              title={
                isChatExpanded
                  ? 'Tap screen or button to return to original chat size'
                  : 'Tap chat screen or button for bigger workspace'
              }
            >
              {isChatExpanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Original Shape</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Bigger Space</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Messages Stream */}
        <div
          ref={messagesContainerRef}
          className={`flex-1 min-h-[190px] overflow-y-auto p-4 space-y-4 font-mono text-xs ${
            isChatExpanded ? 'min-h-0' : 'max-h-[36vh]'
          }`}
        >
          {messages.map((msg, msgIdx) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.sender === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div className="text-[10px] text-slate-500 mb-1 flex items-center gap-1.5 flex-wrap">
                <span>
                  {msg.sender === 'user'
                    ? activeMember.name.toUpperCase()
                    : `${activeMember.subAiName} (${chip.id.toUpperCase()})`}
                </span>
                <span>·</span>
                <span>{msg.timestamp}</span>
                {msg.cheatCodeMode && msg.cheatCodeMode !== 'default' && (
                  <span
                    className={`px-1.5 py-0.5 rounded font-semibold tracking-tight ${
                      msg.cheatCodeMode === 'act'
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                        : msg.cheatCodeMode === 'tech1.0'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {CHEAT_CODE_PROFILES[msg.cheatCodeMode].shortBadge}
                  </span>
                )}
              </div>

              <div
                className={`max-w-3xl rounded-lg p-3 leading-relaxed whitespace-pre-wrap ${
                  msg.sender === 'user'
                    ? 'bg-cyan-950/60 border border-cyan-500/30 text-cyan-100'
                    : 'bg-slate-950 border border-slate-800 text-slate-200 shadow-sm'
                }`}
              >
                {/* Attached Photo Preview inside message */}
                {msg.image && (
                  <div className="mb-2.5">
                    <div
                      onClick={() => setExpandedImage(msg.image || null)}
                      className="relative inline-block cursor-pointer group rounded-lg overflow-hidden border border-slate-700 bg-slate-900"
                    >
                      <img
                        src={msg.image}
                        alt="User Attached Snapshot"
                        className="max-h-48 max-w-xs object-cover rounded-lg group-hover:opacity-90 transition-opacity"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] text-white font-mono gap-1 transition-opacity">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Click to expand</span>
                      </div>
                    </div>
                  </div>
                )}

                {msg.attachedFileName && (
                  <div className="mb-2 text-[11px] text-cyan-300 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>Attached File: {msg.attachedFileName}</span>
                  </div>
                )}

                {msg.text || (msg.isStreaming ? 'Streaming live response...' : '')}
                {msg.isStreaming && (
                  <span className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-cyan-400 animate-pulse" />
                )}

                {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                  <div className="mt-2 text-[10px] text-slate-400">
                    <span className="text-cyan-400 font-semibold">Tools:</span>{' '}
                    <span>{msg.toolsUsed.join(' · ')}</span>
                  </div>
                )}

                {msg.builtApp && (
                  <div className="mt-3 rounded-xl border border-cyan-500/40 bg-slate-900/90 overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                          <Hammer className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{msg.builtApp.appTitle}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{msg.builtApp.summary}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setAppPreviewViewport('desktop')}
                          className={`p-1.5 rounded border ${
                            appPreviewViewport === 'desktop'
                              ? 'border-cyan-400 text-cyan-300 bg-cyan-950/40'
                              : 'border-slate-700 text-slate-400'
                          }`}
                          title="Desktop Width"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setAppPreviewViewport('mobile')}
                          className={`p-1.5 rounded border ${
                            appPreviewViewport === 'mobile'
                              ? 'border-cyan-400 text-cyan-300 bg-cyan-950/40'
                              : 'border-slate-700 text-slate-400'
                          }`}
                          title="Mobile Width"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!msg.builtApp) return;
                            const blob = new Blob([msg.builtApp.htmlCode], { type: 'text/html' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${
                              msg.builtApp.appTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'assf-app'
                            }.html`;
                            a.click();
                            URL.revokeObjectURL(url);
                            sound.playOtaSuccess();
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>.HTML</span>
                        </button>
                        {onOpenInBuilder && (
                          <button
                            type="button"
                            onClick={() => onOpenInBuilder(msg.builtApp!)}
                            className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-[11px]"
                          >
                            Edit in Studio
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 bg-slate-900 flex justify-center">
                      <iframe
                        title={msg.builtApp.appTitle}
                        srcDoc={msg.builtApp.htmlCode}
                        sandbox="allow-scripts allow-forms"
                        className={`bg-white rounded-lg border border-slate-700 transition-all ${
                          appPreviewViewport === 'mobile' ? 'w-[360px] h-[440px]' : 'w-full min-w-[320px] h-[440px]'
                        }`}
                      />
                    </div>
                  </div>
                )}

                {msg.builtVideo && (
                  <InlineVideoPlayerCard
                    project={msg.builtVideo}
                    onOpenInVideoStudio={onOpenInVideoStudio}
                    videoEditPasses={gameState?.videoEditPasses}
                    userCoins={gameState?.coins}
                    onConsumeEditPass={onConsumeEditPass}
                    onRenewPassWithCoins={onRenewPassWithCoins}
                    onOpenJuniorForPass={onOpenGameTab}
                  />
                )}

                {msg.builtPhoto && (
                  <InlinePhotoCard
                    photo={msg.builtPhoto}
                    onAnimateToVideo={onOpenInVideoStudio}
                    imageEditPasses={gameState?.imageEditPasses}
                    videoEditPasses={gameState?.videoEditPasses}
                    userCoins={gameState?.coins}
                    onConsumeEditPass={onConsumeEditPass}
                    onRenewPassWithCoins={onRenewPassWithCoins}
                    onOpenJuniorForPass={onOpenGameTab}
                  />
                )}

                {msg.builtReport && (
                  <InlineReportCard
                    report={msg.builtReport}
                    onOpenInStudio={onOpenInStudioTask ? (t) => onOpenInStudioTask('report', t) : undefined}
                  />
                )}

                {msg.builtPoster && (
                  <InlinePosterCard
                    poster={msg.builtPoster}
                    onOpenInStudio={onOpenInStudioTask ? (t) => onOpenInStudioTask('poster', t) : undefined}
                  />
                )}

                {msg.builtVisualSvg && <InlineSvgVisualCard visual={msg.builtVisualSvg} />}

                {msg.groundingSources && msg.groundingSources.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-800/60 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
                    <span className="text-emerald-400 font-semibold">Verified Web Sources:</span>
                    {msg.groundingSources.map((src, i) => (
                      <a
                        key={i}
                        href={src.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 underline"
                      >
                        <span>{src.title}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ))}
                  </div>
                )}

                {/* Attached Edge Telemetry Badge & Audio Button for Chip Responses */}
                {msg.sender === 'chip' && (
                  <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-x-3 gap-y-1 flex-wrap">
                      {msg.telemetry && (
                        <>
                          <span className="text-cyan-400 font-bold">⚡ {msg.telemetry.latencyMs} ms</span>
                          <span className="text-slate-600">·</span>
                          <span>{msg.telemetry.sramUsedKb} KB SRAM</span>
                          <span className="text-slate-600">·</span>
                          <span>{msg.telemetry.confidenceScore}% conf</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-emerald-400 font-semibold">{msg.telemetry.triggeredAction}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Download Answer PDF */}
                      <button
                        type="button"
                        onClick={() => {
                          sound.playFlashTick();
                          const prevUserMsg =
                            msgIdx > 0 && messages[msgIdx - 1]?.sender === 'user'
                              ? messages[msgIdx - 1].text
                              : undefined;
                          downloadAnswerPdf({
                            question: prevUserMsg,
                            answer: msg.text,
                            subAiName: activeMember.subAiName,
                            chipName: chip.name,
                            sources: msg.groundingSources,
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-700 flex items-center gap-1 transition-colors text-[10px]"
                        title="Save this answer as a formatted PDF file"
                      >
                        <FileDown className="w-3 h-3 text-cyan-400" />
                        <span>PDF</span>
                      </button>

                      {/* Print Answer */}
                      <button
                        type="button"
                        onClick={() => {
                          sound.playFlashTick();
                          const prevUserMsg =
                            msgIdx > 0 && messages[msgIdx - 1]?.sender === 'user'
                              ? messages[msgIdx - 1].text
                              : undefined;
                          printAnswerHtml({
                            question: prevUserMsg,
                            answer: msg.text,
                            subAiName: activeMember.subAiName,
                            chipName: chip.name,
                            sources: msg.groundingSources,
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-300 border border-slate-700 flex items-center gap-1 transition-colors text-[10px]"
                        title="Print answer or Save as PDF via Print Dialog"
                      >
                        <Printer className="w-3 h-3 text-amber-400" />
                        <span>Print</span>
                      </button>

                      {/* Individual Audio Voice Speaker Button */}
                      <button
                        type="button"
                        onClick={() => {
                          sound.playFlashTick();
                          if (speakingMessageId === msg.id) {
                            stopSpeaking();
                          } else {
                            speakText(msg.text, msg.id);
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-300 border border-slate-700 flex items-center gap-1 transition-colors text-[10px]"
                        title="Listen to this explanation via SpeechSynthesis voice"
                      >
                        {speakingMessageId === msg.id ? (
                          <>
                            <VolumeX className="w-3 h-3 text-rose-400" />
                            <span>Stop Voice</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3 text-cyan-400" />
                            <span>Speak Voice</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {msg.sender === 'chip' && !msg.isStreaming && msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-800/50 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-slate-400 mr-0.5">Next:</span>
                    {msg.suggestedFollowUps.map((sug, sIdx) => (
                      <button
                        key={sIdx}
                        type="button"
                        onClick={() => handleSend(sug)}
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-cyan-950/60 border border-slate-700 hover:border-cyan-500/50 text-[10px] text-cyan-200 transition-colors text-left"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {isProcessing && (
            <div className="flex items-center gap-2 text-cyan-400 font-mono text-xs">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>
                {useFrontierSolver && !isAirGapped
                  ? 'ASSF Frontier Reasoning Core analyzing input & photos...'
                  : `Running INT8 vector dot-product on ${chip.name} ALU...`}
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Attached Photo or File Preview Ribbon */}
        {(attachedImage || attachedFile) && (
          <div className="px-3 py-2 bg-slate-900/90 border-t border-slate-800 space-y-2 text-xs font-mono">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {attachedImage ? (
                  <>
                    <img
                      src={attachedImage}
                      alt="Thumbnail"
                      className="w-8 h-8 object-cover rounded border border-purple-500/50 shadow-sm shrink-0"
                    />
                    <span className="text-purple-300 font-semibold flex items-center gap-1 truncate">
                      <Camera className="w-3.5 h-3.5 shrink-0" />
                      Photo Attached — Choose Image → Video Type or ask AI
                    </span>
                  </>
                ) : attachedFile ? (
                  <span className="text-cyan-300 font-semibold flex items-center gap-1.5 truncate">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      File: {attachedFile.name} ({Math.max(1, Math.round(attachedFile.sizeBytes / 1024))} KB)
                    </span>
                  </span>
                ) : null}
              </div>
              <button
                onClick={() => {
                  setAttachedImage(null);
                  setAttachedFile(null);
                }}
                className="p-1 text-slate-400 hover:text-rose-400 rounded transition-colors shrink-0"
                title="Remove Attachment"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {attachedImage && (
              <div className="flex flex-wrap items-center gap-1.5 font-sans">
                <span className="text-[10px] font-mono uppercase text-amber-300 mr-1">
                  Image → Video:
                </span>
                {(
                  [
                    {
                      genType: 'cartoon-2d' as VideoGenerationType,
                      label: 'Cartoonic 2D Video',
                      prompt: 'Turn this inserted image into a vibrant Cartoonic 2D Toon animated video with cel outlines and bouncy motion',
                      highlight: true,
                    },
                    {
                      genType: 'anime-studio' as VideoGenerationType,
                      label: 'Anime Video',
                      prompt: 'Turn this inserted image into an Anime Studio animated video with warm painted sky glow',
                      highlight: false,
                    },
                    {
                      genType: 'pixar-3d' as VideoGenerationType,
                      label: '3D Cartoon Video',
                      prompt: 'Turn this inserted image into a stylized 3D Cartoon animated video at 60fps',
                      highlight: false,
                    },
                    {
                      genType: 'cinematic-live' as VideoGenerationType,
                      label: 'Live Cinema Video',
                      prompt: 'Turn this inserted image into a realistic live-action cinematic video',
                      highlight: false,
                    },
                    {
                      genType: 'viral-reel' as VideoGenerationType,
                      label: '9:16 Viral Reel',
                      prompt: 'Turn this inserted image into a fast 9:16 viral hook reel video with beat sync',
                      highlight: false,
                    },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.genType}
                    type="button"
                    onClick={() => {
                      if (isAirGapped) {
                        const img = attachedImage;
                        const instantProj = buildImageToVideoProject(img, opt.genType, opt.label);
                        setAttachedImage(null);
                        setMessagesForActiveMember((prev) => [
                          ...prev,
                          {
                            id: `u-img-${Date.now()}`,
                            sender: 'user',
                            text: opt.prompt,
                            attachedImage: img,
                            timestamp: new Date().toLocaleTimeString(),
                          },
                          {
                            id: `ai-img-${Date.now() + 1}`,
                            sender: 'chip',
                            text: `Generated ${opt.label} from your inserted image on local silicon.`,
                            builtVideo: instantProj,
                            timestamp: new Date().toLocaleTimeString(),
                          },
                        ]);
                        sound.playOtaSuccess();
                        return;
                      }
                      void handleSend(opt.prompt);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                      opt.highlight
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300'
                        : 'bg-slate-950 hover:border-cyan-400 text-slate-200 border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Inline Online / Limit / Coin Renewal Alert */}
        {chatGateAlert && (
          <div className="mx-3 mt-2.5 p-2.5 rounded-lg bg-amber-950/60 border border-amber-400/60 text-xs flex flex-wrap items-center justify-between gap-2 font-mono">
            <div className="flex items-center gap-2 text-amber-200 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{chatGateAlert.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {chatGateAlert.kind === 'offline' && onConnectOnline && (
                <button
                  type="button"
                  onClick={() => {
                    onConnectOnline();
                    setChatGateAlert(null);
                  }}
                  className="px-3 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px]"
                >
                  Turn Online Mode ON
                </button>
              )}
              {(chatGateAlert.kind === 'limit' || chatGateAlert.kind === 'coins') && onOpenGameTab && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenGameTab();
                    setChatGateAlert(null);
                  }}
                  className="px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px]"
                >
                  Play Game to Earn Coins &amp; Renew 15 Chats
                </button>
              )}
              <button
                type="button"
                onClick={() => setChatGateAlert(null)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Dismiss chat notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Sticky Always-Visible Sending Composer Immediately Under Messages */}
        <div className="sticky bottom-1 z-30 p-3 bg-slate-950/95 backdrop-blur-md border-t border-cyan-500/40 space-y-2.5 shrink-0 shadow-2xl shadow-slate-950/90">
          {/* Primary Prompt Input + Enhance & Send Actions */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSend();
              }}
              placeholder={
                isListening
                  ? 'Listening to your voice... Speak in any language...'
                  : attachedImage
                  ? 'Ask anything about this photo...'
                  : attachedFile
                  ? `Ask anything about "${attachedFile.name}"...`
                  : activeCheatCode === 'act'
                  ? '[/act] Accurate mode — enter any query for zero-emotion verified facts...'
                  : activeCheatCode === 'tech1.0'
                  ? '[/tech1.0] Coding mode — ask for production code, debugging, or architecture...'
                  : activeCheatCode === 'hnpf'
                  ? '[/hnpf] Honest Pro mode — ask for candid truth & professional advice...'
                  : 'Ask anything in ANY language (or type /act, /tech1.0, /hnpf)...'
              }
              className={`flex-1 min-w-[180px] bg-slate-900 border rounded-lg px-3 py-2.5 text-xs font-mono text-white placeholder-slate-400 focus:outline-none transition-colors ${
                isListening
                  ? 'border-rose-500/60 ring-1 ring-rose-500/30'
                  : attachedImage || attachedFile
                  ? 'border-purple-500/60 ring-1 ring-purple-500/30'
                  : 'border-cyan-500/60 focus:border-cyan-400'
              }`}
            />

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              {/* 1-Click AI Prompt Enhancer */}
              <button
                type="button"
                onClick={handleEnhancePrompt}
                disabled={!input.trim() || isEnhancingPrompt || isProcessing}
                className="px-3 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-violet-300 hover:text-violet-200 border border-violet-500/40 font-medium text-xs rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
                title="Upgrade your prompt with ASSF v5.0 clarity before sending"
              >
                <Wand2 className={`w-3.5 h-3.5 shrink-0 ${isEnhancingPrompt ? 'animate-spin' : ''}`} />
                <span>{isEnhancingPrompt ? 'Enhancing...' : 'Enhance'}</span>
              </button>

              {/* Stop Generating OR Prominent Always-Visible Send Button */}
              {isProcessing ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  className="px-4 py-2.5 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-md shadow-rose-500/20 cursor-pointer"
                  title="Stop current generation"
                >
                  <Square className="w-3 h-3 fill-current shrink-0" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSend()}
                  className="px-5 py-2.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-extrabold text-xs rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-md shadow-cyan-500/20 cursor-pointer"
                  title="Send prompt to ASSF AI"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>

          {/* Multimodal Sending Tools & Full Context Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={openCamera}
                className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-purple-300 hover:text-purple-200 border border-purple-500/40 rounded-lg transition-colors flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap"
                title="Open Camera Viewfinder to snap a photo"
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>Camera Snap</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-cyan-300 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap"
                title="Upload a photo or screenshot for AI analysis"
              >
                <ImageIcon className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                <span>Upload Photo</span>
              </button>

              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-emerald-300 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap"
                title="Attach PDF, CSV, Code (.py/.ts/.cpp), or Text document"
              >
                <Paperclip className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span>Attach File / PDF</span>
              </button>

              <button
                type="button"
                onClick={() => toggleSpeechRecognition()}
                className={`px-2.5 py-1.5 rounded-lg transition-colors border flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${
                  isListening
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500 animate-pulse'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-emerald-300 border-slate-700'
                }`}
                title={isListening ? 'Listening to voice... Click to stop' : 'Speak your question in any language'}
              >
                <Mic className={`w-3.5 h-3.5 shrink-0 ${isListening ? 'text-rose-400 animate-bounce' : 'text-amber-400'}`} />
                <span>{isListening ? 'Listening...' : 'Voice Speak'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                Mode: {activeCheatCode === 'default' ? 'Universal' : activeCheatCode} · {reasoningDepth.toUpperCase()}
              </span>
              {useLiveSearch && !isAirGapped && (
                <span className="px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/30 text-emerald-300">
                  Web Search Ready
                </span>
              )}
              {getActiveConnectedApps(connectedApps).length > 0 && (
                <span className="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-500/30 text-amber-200">
                  {getActiveConnectedApps(connectedApps).length} Connected App{getActiveConnectedApps(connectedApps).length > 1 ? 's' : ''} Active
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Cheat Code Mode Bar (/act, /tech1.0, /hnpf) */}
        <div className="px-3 py-1.5 bg-slate-900/75 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-400 font-semibold flex items-center gap-1 mr-1">
              <Terminal className="w-3 h-3 text-cyan-400" />
              <span>Cheat Codes:</span>
            </span>
            {(['default', 'act', 'tech1.0', 'hnpf'] as AssfCheatCodeMode[]).map((modeKey) => {
              const prof = CHEAT_CODE_PROFILES[modeKey];
              const isSelected = activeCheatCode === modeKey;
              const activeColors =
                modeKey === 'act'
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                  : modeKey === 'tech1.0'
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60'
                  : modeKey === 'hnpf'
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                  : 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50';
              return (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => {
                    sound.playFlashTick();
                    setActiveCheatCode(modeKey);
                  }}
                  title={prof.description}
                  className={`px-2 py-0.5 rounded border transition-colors whitespace-nowrap font-medium ${
                    isSelected
                      ? activeColors
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {prof.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {gameState && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    sound.playFlashTick();
                    onOpenGameTab?.();
                  }}
                  className="px-2 py-0.5 rounded border border-amber-500/40 bg-slate-950 text-amber-300 hover:border-amber-400 font-semibold tabular-nums flex items-center gap-1 whitespace-nowrap"
                  title="Open Glitch Shooter & Junior ASSF Coin Arena"
                >
                  <span>{gameState.coins} / {MAX_COIN_LIMIT} Coins</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-cyan-300">
                    {Math.max(0, MAX_ONLINE_CHATS_LIMIT - (gameState.onlineChatCount || 0))}/{MAX_ONLINE_CHATS_LIMIT} Chats
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-300">Img {gameState.imageEditPasses ?? 0}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-violet-300">Vid {gameState.videoEditPasses ?? 0}</span>
                </button>
                {onQuickBuyBooster && (
                  <button
                    type="button"
                    onClick={() => {
                      if ((gameState.boosterCharges['cheat-efficiency'] || 0) > 0) {
                        onOpenGameTab?.();
                        return;
                      }
                      const ok = onQuickBuyBooster('cheat-efficiency');
                      if (ok) {
                        sound.playOtaSuccess();
                        setFlashSyncToast('Cheat Code Efficiency Matrix armed (+5 boosted turns)');
                        setTimeout(() => setFlashSyncToast(null), 2800);
                      } else {
                        onOpenGameTab?.();
                      }
                    }}
                    className={`px-2 py-0.5 rounded border transition-colors whitespace-nowrap font-semibold ${
                      gameState.boostersArmed && (gameState.boosterCharges['cheat-efficiency'] || 0) > 0
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-400 hover:text-amber-300'
                    }`}
                    title="Use ASSF Coins to boost Cheat Code efficiency"
                  >
                    {gameState.boostersArmed && (gameState.boosterCharges['cheat-efficiency'] || 0) > 0
                      ? `Boost x${gameState.boosterCharges['cheat-efficiency']}`
                      : 'Boost (25 Coins)'}
                  </button>
                )}
              </>
            )}
            <span className="text-[10px] text-slate-400 hidden md:inline">
              Online: <span className="text-amber-300">-{ONLINE_CHAT_COIN_COST}</span> Coins ({MAX_ONLINE_CHATS_LIMIT} Limit) ·{' '}
              <span className="text-cyan-300">/cheat</span>: <span className="text-amber-300">-{CHEAT_CODE_COIN_COST}</span> Coins
            </span>
          </div>
        </div>

        {/* Category Tabs & Quick Sample Prompts Strip */}
        <div className="bg-slate-950/95 border-t border-slate-800/80 rounded-b-xl text-xs font-mono">
          {/* Domain Filter Pills */}
          <div className="px-3 py-1.5 border-b border-slate-800/60 flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <span className="text-slate-500 shrink-0 font-semibold text-[10px] uppercase tracking-wider mr-1">
              Filter:
            </span>
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 ${
                selectedCategory === 'all'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>All ({promptCatalog.length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('video')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 font-semibold ${
                selectedCategory === 'video'
                  ? 'bg-violet-500/25 text-violet-200 border border-violet-400/50 shadow-sm'
                  : 'bg-slate-900 text-violet-300 hover:text-violet-200'
              }`}
            >
              <Film className="w-3 h-3 text-violet-400" />
              <span>Video &amp; Photo ({promptCatalog.filter((p) => p.category === 'video').length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('lifestyle')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 font-semibold ${
                selectedCategory === 'lifestyle'
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50 shadow-sm'
                  : 'bg-slate-900 text-rose-300 hover:text-rose-200'
              }`}
            >
              <Users className="w-3 h-3 text-rose-400" />
              <span>Lifestyle ({promptCatalog.filter((p) => p.category === 'lifestyle').length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('build')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 font-semibold ${
                selectedCategory === 'build'
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 shadow-sm'
                  : 'bg-slate-900 text-emerald-300 hover:text-emerald-200'
              }`}
            >
              <Hammer className="w-3 h-3 text-emerald-400" />
              <span>Build Anything ({promptCatalog.filter((p) => p.category === 'build').length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('tech')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 font-semibold ${
                selectedCategory === 'tech'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-cyan-200'
              }`}
            >
              <Zap className="w-3 h-3 text-cyan-400" />
              <span>2026 Tech ({promptCatalog.filter((p) => p.category === 'tech').length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('vision')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 font-semibold ${
                selectedCategory === 'vision'
                  ? 'bg-purple-500/25 text-purple-300 border border-purple-500/50 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-purple-200'
              }`}
            >
              <Camera className="w-3 h-3 text-purple-400" />
              <span>📸 Photo &amp; Vision ({promptCatalog.filter((p) => p.category === 'vision').length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('btech')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 font-semibold ${
                selectedCategory === 'btech'
                  ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-500/50 shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-indigo-200'
              }`}
            >
              <GraduationCap className="w-3 h-3 text-indigo-400" />
              <span>🎓 B.Tech Engineering ({promptCatalog.filter((p) => p.category === 'btech').length})</span>
            </button>
            <button
              onClick={() => setSelectedCategory('python')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 ${
                selectedCategory === 'python'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3 h-3 text-amber-400" />
              <span>Python</span>
            </button>
            <button
              onClick={() => setSelectedCategory('java')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 ${
                selectedCategory === 'java'
                  ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3 h-3 text-orange-400" />
              <span>Java</span>
            </button>
            <button
              onClick={() => setSelectedCategory('cpp')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 ${
                selectedCategory === 'cpp'
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code2 className="w-3 h-3 text-blue-400" />
              <span>C++</span>
            </button>
            <button
              onClick={() => setSelectedCategory('world')}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap flex items-center gap-1 ${
                selectedCategory === 'world'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3 h-3 text-emerald-400" />
              <span>World STEM</span>
            </button>
          </div>

          {/* Sample Prompts List */}
          <div className="px-3 py-2 flex items-center gap-2 overflow-x-auto">
            {filteredPrompts.map((s, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(s.prompt)}
                className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0 text-[11px] flex items-center gap-1.5"
              >
                <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 uppercase font-semibold">
                  {s.badge}
                </span>
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live UART Serial Output Monitor Drawer */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-[11px] space-y-2">
        <div className="flex items-center justify-between text-slate-400 pb-2 border-b border-slate-800/80">
          <span className="text-slate-300 font-bold uppercase tracking-wider flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
            UART Serial Bus Telemetry (115200 8N1) · Vision DVP & Audio I2S
          </span>
          <span className="text-slate-500">Live Hardware Trace</span>
        </div>
        <div className="space-y-0.5 text-slate-400 max-h-24 overflow-y-auto">
          {uartLog.map((log, i) => (
            <div key={i} className="leading-snug truncate">
              {log}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
