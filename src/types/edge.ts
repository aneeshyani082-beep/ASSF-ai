export interface ChipSpec {
  id: string;
  name: string;
  family: string;
  clockMhz: number;
  sramKb: number;
  flashMb: number;
  npuArchitecture: string;
  voltage: number;
  idlePowerMw: number;
  activePowerMw: number;
  pinCount: number;
  wirelessCapabilities: string[];
}

export const CHIP_PRESETS: Record<string, ChipSpec> = {
  'esp32-s3': {
    id: 'esp32-s3',
    name: 'Espressif ESP32-S3 AI SoC',
    family: 'Xtensa Dual-Core LX7 + PIE Vector Instructions',
    clockMhz: 240,
    sramKb: 512,
    flashMb: 8,
    npuArchitecture: 'Vector Neural Extension (240 MFLOPS INT8)',
    voltage: 3.3,
    idlePowerMw: 18,
    activePowerMw: 68,
    pinCount: 45,
    wirelessCapabilities: ['Wi-Fi 4 (802.11b/g/n)', 'Bluetooth 5.0 LE', 'OTA A/B Partitioning'],
  },
  'rp2350': {
    id: 'rp2350',
    name: 'Raspberry Pi RP2350 (Pico 2)',
    family: 'Dual Arm Cortex-M33 + Dual Hazard3 RISC-V',
    clockMhz: 150,
    sramKb: 520,
    flashMb: 4,
    npuArchitecture: 'Arm Helium Vector / DSP Extensions',
    voltage: 3.3,
    idlePowerMw: 12,
    activePowerMw: 45,
    pinCount: 30,
    wirelessCapabilities: ['External BLE / Wi-Fi Co-Processor', 'Differential Flash OTA'],
  },
  'stm32h7': {
    id: 'stm32h7',
    name: 'STMicroelectronics STM32H7A3',
    family: 'Arm Cortex-M7 with Double-Precision FPU',
    clockMhz: 480,
    sramKb: 1024,
    flashMb: 2,
    npuArchitecture: 'ST X-CUBE-AI Hardware Accelerator',
    voltage: 3.3,
    idlePowerMw: 32,
    activePowerMw: 110,
    pinCount: 100,
    wirelessCapabilities: ['Ethernet MAC', 'Secure Dual-Bank Flash Swap'],
  },
  'nrf5340': {
    id: 'nrf5340',
    name: 'Nordic Semi nRF5340 Dual-Core',
    family: 'Dual Arm Cortex-M33 (App 128MHz + Net 64MHz)',
    clockMhz: 128,
    sramKb: 512,
    flashMb: 1,
    npuArchitecture: 'Edge Impulse TinyML Optimized Kernel',
    voltage: 3.0,
    idlePowerMw: 8,
    activePowerMw: 34,
    pinCount: 48,
    wirelessCapabilities: ['Bluetooth 5.3 Low Energy', 'Thread / Zigbee', 'BLE Mesh OTA'],
  },
  'k210': {
    id: 'k210',
    name: 'Kendryte K210 Dual RISC-V',
    family: '64-bit Dual RISC-V RV64GC Core',
    clockMhz: 400,
    sramKb: 8192,
    flashMb: 16,
    npuArchitecture: 'Hardware KPU Neural Accelerator (0.8 TOPS)',
    voltage: 3.3,
    idlePowerMw: 45,
    activePowerMw: 290,
    pinCount: 48,
    wirelessCapabilities: ['UART Co-processor Gateway', 'Fast Flash A/B'],
  },
  'esp32-p4': {
    id: 'esp32-p4',
    name: 'Espressif ESP32-P4 Dual RISC-V AI SoC',
    family: 'Dual 400MHz RISC-V HP + LP Core + AI PIE Extensions',
    clockMhz: 400,
    sramKb: 768,
    flashMb: 16,
    npuArchitecture: 'RISC-V AI Vector PIE + H.264/MIPI Vision ISP',
    voltage: 3.3,
    idlePowerMw: 16,
    activePowerMw: 84,
    pinCount: 55,
    wirelessCapabilities: ['Wi-Fi 7 / Matter Companion (ESP32-C6)', 'Post-Quantum OTA A/B', 'USB 2.0 HS OTG'],
  },
  'stm32n6': {
    id: 'stm32n6',
    name: 'STMicroelectronics STM32N6 Neural-ART',
    family: 'Arm Cortex-M55 (800MHz) + Helium MVE',
    clockMhz: 800,
    sramKb: 4200,
    flashMb: 16,
    npuArchitecture: 'ST Neural-ART NPU (600 GOPS INT4/INT8)',
    voltage: 1.8,
    idlePowerMw: 22,
    activePowerMw: 145,
    pinCount: 144,
    wirelessCapabilities: ['TSN Gigabit Ethernet', 'Matter over Thread Bridge', 'TrustZone ML-KEM OTA'],
  },
};

export type PartitionSlot = 'OTA_0' | 'OTA_1' | 'FACTORY';

export type OtaState =
  | 'IDLE'
  | 'CHECKING_CLOUD'
  | 'PATCH_FOUND'
  | 'DOWNLOADING_CHUNKS'
  | 'VERIFYING_SIGNATURE'
  | 'WRITING_SECTORS'
  | 'SWAPPING_BOOT_PARTITION'
  | 'REBOOTING'
  | 'HOT_RELOAD_SUCCESS'
  | 'ROLLBACK_TRIGGERED';

export interface KnowledgeItem {
  id: string;
  triggerPattern: string;
  intent: string;
  responseTemplate: string;
  actionCode?: string;
  category: 'Industrial' | 'Medical' | 'Agri' | 'Robotics' | 'General' | 'Custom' | 'Python' | 'Java' | 'C++' | 'Coding' | 'World' | 'Science' | 'B.Tech' | 'Engineering';
  addedInVersion: string;
}

export interface InferenceTelemetry {
  latencyMs: number;
  tokensPerSec: number;
  sramUsedKb: number;
  flashFootprintKb: number;
  confidenceScore: number;
  cpuCyclesEst: number;
  powerConsumptionMw: number;
  triggeredAction?: string;
  executionMode: '100% OFFLINE ON-CHIP' | 'CACHED INT8 KERNEL';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface BuiltAppPreview {
  appTitle: string;
  summary: string;
  htmlCode: string;
}

export type VideoVisualStyle =
  | 'orbits'
  | 'wave'
  | 'bars'
  | 'grid'
  | 'particles'
  | 'rocket'
  | 'aurora'
  | 'cosmos'
  | 'cityscape'
  | 'neural';
export type VideoPalette = 'cyan' | 'emerald' | 'amber' | 'violet' | 'rose' | 'gold';
export type VideoCameraMotion = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'ken-burns';
export type VideoMood = 'cinematic' | 'upbeat' | 'ambient' | 'cyber' | 'inspiring';
export type VideoColorGrade =
  | 'natural'
  | 'kodak-film'
  | 'teal-orange'
  | 'noir-contrast'
  | 'warm-sunset'
  | 'cyber-neon';
export type VideoHudMode = 'cinema' | 'editorial' | 'clean';
export type VideoAspectRatio = '16:9' | '9:16' | '1:1';
export type VideoTransition = 'dissolve' | 'cut' | 'fade-black' | 'slide-left' | 'zoom-blur';
export type VideoActorType =
  | 'auto'
  | 'car'
  | 'rocket'
  | 'astronaut'
  | 'plane'
  | 'drone'
  | 'whale'
  | 'runner'
  | 'birds'
  | 'robot'
  | 'earth-orbit'
  | 'product-hero'
  | 'neural-core'
  | 'waterfall'
  | 'train'
  | 'lion-cat'
  | 'dragon'
  | 'fireworks'
  | 'volcano'
  | 'dancer'
  | 'custom-svg'
  | 'none';
export type VideoWeatherType =
  | 'none'
  | 'rain'
  | 'snow'
  | 'embers'
  | 'stars'
  | 'pollen'
  | 'speedlines';
export type VideoTimeOfDay = 'auto' | 'sunrise' | 'day' | 'golden-hour' | 'sunset' | 'night';
export type VideoFxType =
  | 'none'
  | 'glitch-rgb'
  | 'vhs-retro'
  | 'flash-beat'
  | 'light-leak'
  | 'shake-impact'
  | 'blur-glow'
  | 'film-burn'
  | 'kaleidoscope'
  | 'halftone-pop'
  | 'letterbox-pulse';
export type VideoTextAnimation = 'fade-up' | 'typewriter' | 'pop-bounce' | 'glitch-flicker' | 'karaoke';
export type VideoCaptionPosition = 'bottom' | 'center' | 'top-banner' | 'neon-box';
export type VideoStickerBadge = 'none' | 'LIVE' | 'SUBSCRIBE' | '2026' | 'NEW' | 'PRO' | 'VIRAL';
export type VideoSceneSfx =
  | 'none'
  | 'whoosh'
  | 'impact-boom'
  | 'glitch-zap'
  | 'cyber-riser'
  | 'cinema-hit'
  | 'sparkle-chime';
export type VideoFontStyle = 'modern-sans' | 'editorial-serif' | 'cyber-mono' | 'impact-bold';
export type OpenArtStylePack =
  | 'photoreal-cinema'
  | 'cartoon-2d'
  | 'anime-ghibli'
  | 'cyberpunk-3d'
  | 'pixar-3d'
  | 'watercolor-ink'
  | 'pixel-synth'
  | 'noir-graphic'
  | 'oil-impasto'
  | 'hologram-hud';

export type VideoGenerationType =
  | 'cinematic-live'
  | 'cartoon-2d'
  | 'anime-studio'
  | 'pixar-3d'
  | 'cyberpunk-3d'
  | 'viral-reel'
  | 'product-showcase'
  | 'watercolor-story';

export interface VideoColorSettings {
  brightness: number; // 70 - 130 (default 100)
  contrast: number;   // 75 - 140 (default 100)
  saturation: number; // 0 - 160 (default 105)
  warmth: number;     // -30 - 30 (default 0)
  grain: number;      // 0 - 100 (default 38)
  vignette: number;   // 0 - 100 (default 48)
  atmosphere: number; // 0 - 150 (default 100)
}

export interface VideoScene {
  title: string;
  headline: string;
  caption: string;
  metricBadge: string;
  voiceover: string;
  subtitle?: string;
  durationSec: number;
  palette: VideoPalette;
  visualStyle?: VideoVisualStyle;
  cameraMotion?: VideoCameraMotion;
  motionIntensity?: number; // 0.3 - 2.0 (default 1.0)
  parallaxDepth?: number; // 0.4 - 2.0 (default 1.1)
  clipScale?: number; // 0.8 - 1.6 (default 1.0)
  panX?: number; // -40 - 40 percent (default 0)
  panY?: number; // -40 - 40 percent (default 0)
  flipHorizontal?: boolean;
  sceneSfx?: VideoSceneSfx;
  fontStyle?: VideoFontStyle;
  headlineColor?: string;
  animatedSubject?: VideoActorType;
  actorSvg?: string; // Custom transparent SVG foreground subject animated smoothly on 60fps canvas
  weatherFx?: VideoWeatherType;
  timeOfDay?: VideoTimeOfDay;
  transition?: VideoTransition;
  transitionSec?: number; // 0.2 - 1.2 (default 0.55)
  videoFx?: VideoFxType;
  textAnimation?: VideoTextAnimation;
  captionPosition?: VideoCaptionPosition;
  stickerBadge?: VideoStickerBadge;
  clipSpeed?: number; // 0.5 - 2.0 (default 1.0)
  fadeInOutSec?: number; // 0 - 1.2 (default 0)
  artStyle?: OpenArtStylePack;
  visualSeed?: number;
  sceneArtworkSvg?: string;
  mediaImage?: string; // Per-scene uploaded photo or AI frame
  recordedAudioUrl?: string; // Per-scene recorded microphone audio clip
  environmentHint?: string;
}

export type VideoRealismLens = 'imax-65mm' | 'drone-4k' | 'macro-product' | 'wildlife-tele' | 'scifi-unreal';

export interface VisionSearchShotCard {
  id: string;
  title: string;
  lensLabel: string;
  tags: string[];
  scene: VideoScene;
}

export interface BuiltVideoProject {
  title: string;
  aspectRatio?: VideoAspectRatio;
  mood?: VideoMood;
  colorGrade?: VideoColorGrade;
  hudMode?: VideoHudMode;
  artStyle?: OpenArtStylePack;
  generationType?: VideoGenerationType;
  realismBoost?: boolean;
  realismLens?: VideoRealismLens;
  styleLock?: boolean;
  autoBeatSync?: boolean;
  showAudioBars?: boolean;
  colorSettings?: VideoColorSettings;
  musicVolume?: number; // 0 - 1 (default 0.7)
  customMusicUrl?: string;
  customMusicName?: string;
  fps?: 30 | 60;
  directorNotes?: string;
  sourceImage?: string;
  scenes: VideoScene[];
}

export type PosterThemeKey = 'cyan' | 'indigo' | 'emerald' | 'sunset' | 'ivory';

export interface BuiltPosterData {
  brand: string;
  headline: string;
  subheadline: string;
  badge: string;
  cta: string;
  footerNote: string;
  theme: PosterThemeKey;
}

export interface BuiltReportData {
  title: string;
  subtitle: string;
  executiveSummary: string;
  keyMetrics: Array<{ label: string; value: string; trend: string }>;
  sections: Array<{ heading: string; analysis: string; points: string[] }>;
  recommendations: string[];
}

export interface BuiltVisualSvgData {
  title: string;
  summary: string;
  svgCode: string;
}

export type PhotoAspect = '16:9' | '4:3' | '1:1' | '9:16';
export type PhotoLighting = 'golden-hour' | 'studio-rim' | 'neon-night' | 'overcast-soft' | 'cosmic-glow';
export type PhotoStyleGrade = 'cinema-35mm' | 'vivid-hdr' | 'noir-bw' | 'warm-analog' | 'cyber-neon';
export type PhotoTheme =
  | 'nature'
  | 'space'
  | 'city'
  | 'product'
  | 'ocean'
  | 'portrait'
  | 'architecture'
  | 'sunset'
  | 'cyber'
  | 'custom';

export interface BuiltPhotoProject {
  title: string;
  caption: string;
  aspectRatio: PhotoAspect;
  lighting: PhotoLighting;
  theme: PhotoTheme;
  cameraLens: string;
  paletteColors: [string, string, string, string];
  styleGrade?: PhotoStyleGrade;
  seed?: number;
  sceneArtworkSvg?: string;
  sourceImage?: string;
}

export interface AttachedDocumentPayload {
  name: string;
  mimeType: string;
  sizeBytes: number;
  textContent?: string;
  base64Data?: string;
}

export interface LivePulseItem {
  id: string;
  category: 'AI & Tech' | 'Silicon & Hardware' | 'Science & Space' | 'World & Economy';
  title: string;
  summary: string;
  triggerKeywords: string;
  importance: 'breaking' | 'high' | 'normal';
  timestamp: string;
}

export type { AssfCheatCodeMode } from '../utils/cheatCodes';
import type { AssfCheatCodeMode } from '../utils/cheatCodes';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'chip';
  text: string;
  timestamp: string;
  cheatCodeMode?: AssfCheatCodeMode;
  image?: string;
  attachedFileName?: string;
  hasAudio?: boolean;
  isStreaming?: boolean;
  toolsUsed?: string[];
  telemetry?: InferenceTelemetry;
  groundingSources?: GroundingSource[];
  builtApp?: BuiltAppPreview;
  builtVideo?: BuiltVideoProject;
  builtPhoto?: BuiltPhotoProject;
  builtReport?: BuiltReportData;
  builtPoster?: BuiltPosterData;
  builtVisualSvg?: BuiltVisualSvgData;
  suggestedFollowUps?: string[];
}

export interface GpioPin {
  pinNumber: number;
  name: string;
  function: 'ADC' | 'GPIO' | 'PWM' | 'UART' | 'I2C' | 'POWER' | 'RELAY';
  state: 'HIGH' | 'LOW' | 'ANALOG' | 'FLOATING';
  analogValue?: number;
  isTriggered?: boolean;
}

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'auto', name: 'Auto-Detect (Any Language)', nativeName: 'Universal Auto' },
  { code: 'en-US', name: 'English', nativeName: 'English' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'ur-PK', name: 'Urdu', nativeName: 'اردو' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'mr-IN', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'or-IN', name: 'Odia', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'ne-NP', name: 'Nepali', nativeName: 'नेपाली' },
  { code: 'si-LK', name: 'Sinhala', nativeName: 'සිංහල' },
  { code: 'ps-AF', name: 'Pashto', nativeName: 'پښتو' },
  { code: 'sd-PK', name: 'Sindhi', nativeName: 'سنڌي' },
  { code: 'fa-IR', name: 'Persian (Farsi)', nativeName: 'فارسی' },
  { code: 'ar-SA', name: 'Arabic', nativeName: 'العربية' },
  { code: 'es-ES', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr-FR', name: 'French', nativeName: 'Français' },
  { code: 'de-DE', name: 'German', nativeName: 'Deutsch' },
  { code: 'ja-JP', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko-KR', name: 'Korean', nativeName: '한국어' },
  { code: 'zh-CN', name: 'Chinese (Mandarin)', nativeName: '中文' },
  { code: 'pt-BR', name: 'Portuguese', nativeName: 'Português' },
  { code: 'ru-RU', name: 'Russian', nativeName: 'Русский' },
  { code: 'uk-UA', name: 'Ukrainian', nativeName: 'Українська' },
  { code: 'it-IT', name: 'Italian', nativeName: 'Italiano' },
  { code: 'nl-NL', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'pl-PL', name: 'Polish', nativeName: 'Polski' },
  { code: 'tr-TR', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'th-TH', name: 'Thai', nativeName: 'ไทย' },
  { code: 'vi-VN', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'id-ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'ms-MY', name: 'Malay', nativeName: 'Bahasa Melayu' },
  { code: 'fil-PH', name: 'Filipino', nativeName: 'Tagalog' },
  { code: 'sw-KE', name: 'Swahili', nativeName: 'Kiswahili' },
  { code: 'el-GR', name: 'Greek', nativeName: 'Ελληνικά' },
  { code: 'he-IL', name: 'Hebrew', nativeName: 'עברית' },
];

export interface FamilyMemberProfile {
  id: string;
  name: string;
  role: string;
  subAiName: string;
  languageCode: string;
  customLanguage?: string;
  specialty: string;
  voicePitch: number;
  voiceRate: number;
  gadgetScope: 'all' | 'household' | 'industrial';
  createdAt: string;
}

export interface FamilyActivityEvent {
  id: string;
  timestamp: string;
  memberName: string;
  subAiName: string;
  summary: string;
  category: 'chat' | 'gadget' | 'family' | 'engineering';
}

export type GadgetDomain = 'household' | 'industrial';

export interface AiGadget {
  id: string;
  name: string;
  domain: GadgetDomain;
  zone: string;
  protocol: string;
  isOn: boolean;
  statusText: string;
  metricLabel: string;
  metricValue: number;
  unit: string;
  minVal: number;
  maxVal: number;
  stepVal: number;
  powerWatts: number;
}

export interface GadgetCommand {
  gadgetId: string;
  isOn?: boolean;
  metricValue?: number;
  statusText?: string;
}

