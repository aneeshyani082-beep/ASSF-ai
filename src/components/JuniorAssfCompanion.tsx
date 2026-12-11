import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coins,
  Flame,
  Globe,
  Heart,
  Laugh,
  Lightbulb,
  Mic,
  MicOff,
  Moon,
  Radar,
  RotateCw,
  Send,
  Smile,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Zap,
  Film,
  Image as ImageIcon,
  Ticket,
} from 'lucide-react';
import {
  JUNIOR_PASS_GRANT_AMOUNT,
  MAX_COIN_LIMIT,
  MAX_EDIT_PASS_LIMIT,
} from '../utils/pillowfortGame';
import { SUPPORTED_LANGUAGES } from '../types/edge';
import {
  detectLanguageFromText,
  detectSpeechRecognitionLang,
  speakMultilingualText,
  stopMultilingualSpeech,
} from '../utils/multilingualSpeech';
import { sound } from '../services/soundEffects';

export type JuniorExpression =
  | 'happy'
  | 'innocent'
  | 'laughing'
  | 'thinking'
  | 'angry'
  | 'sad'
  | 'tickled'
  | 'sleeping'
  | 'glitch';

interface JuniorAssfCompanionProps {
  currentCoins: number;
  imageEditPasses?: number;
  videoEditPasses?: number;
  onEarnCompanionCoins: (
    coins: number,
    xp: number,
    sourceLabel: string
  ) => { addedCoins: number; totalCoins: number; capped: boolean };
  onIssueJuniorPass?: (
    kind: 'image' | 'video' | 'both',
    amount?: number,
    sourceLabel?: string
  ) => { imageEditPasses: number; videoEditPasses: number; addedImage: number; addedVideo: number };
  onOpenVideoEditor?: () => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'junior';
  text: string;
  expression?: JuniorExpression;
}

interface FloatingFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'heart' | 'gold' | 'cyan' | 'glitch' | 'text';
  label?: string;
}

const STAGE_W = 680;
const STAGE_H = 270;
const SPRITES_SRC = {
  idleSheet: '/assets/aistudio/assf_bot_idle_8x4_85388696.png',
  happyBase: '/assets/aistudio/assf_bot_cf94cef4.png',
  hype: '/assets/aistudio/assf_bot_hype_2b8b0231.png',
  thinking: '/assets/aistudio/assf_bot_thinking_989fed48.png',
  orbGold: '/assets/aistudio/orb_gold_fc8ca5f7.png',
  orbCyan: '/assets/aistudio/orb_cyan_40bbe70a.png',
  glitch: '/assets/aistudio/glitch_hazard_f6d6f3b4.png',
} as const;

const SpeechRecognitionAPI =
  typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : null;

const OFFLINE_ADVICE_POOL = [
  'Break any big scary problem into tiny 10-minute pieces, finish one small win, and celebrate! You have totally got this.',
  'Drink a glass of water, stretch your shoulders for 20 seconds, and tackle the single most important task next—future you will thank you!',
  'When code or life feels messy, slow down and test one assumption at a time. Patience always beats panic!',
];

const OFFLINE_JOKES_POOL = [
  'Haha! Why did the AI bring a ladder to work? Because it wanted to reach a higher neural layer! Hehehe!',
  'Bwahaha! I tried telling a UDP joke earlier... not sure if anyone got it, beep-boop!',
  'Hehe! What is a robot’s favorite snack? Computer chips with extra gigabytes! Haha!',
];

const TICKLE_LINES = [
  'Hehehe! Hey! Stop it, that tickles my circuits!',
  'Bwahaha! Watch the antenna, human—haha!',
  'Tee-hee! Wait, wait—my tickle sensors are overloading!',
];

const PET_LINES = [
  'Aww, thank you! That feels so cozy on my shiny helmet!',
  'Purr-boop! Head pats unlocked instant happy mode!',
  'Who, me? Being good all day deserves extra head pats!',
];

const GLITCH_LORE_LINES = [
  'Bzzzt! A Glitch is a sudden timing spike or corrupted packet in memory—and inside Glitch Shooter, those red jagged Glitches try to crash me! Blast them to earn Coins!',
  'Zzzap-404! Fun fact: the word Glitch began as a tiny voltage spike in electronics—now you can defend me from Glitch waves and inspect race bugs too!',
];

function detectQuestionExpression(
  text: string,
  actionType: 'chat' | 'advice' | 'laugh' = 'chat'
): JuniorExpression | null {
  const lower = text.trim().toLowerCase();
  if (!lower && actionType === 'chat') return null;

  if (/\b(sleep|nap|good\s*night|bedtime|so\s*jao|dormir|sone|slumber)\b|सो जा|سونا|نیند/i.test(lower)) {
    return 'sleeping';
  }
  if (/\b(wake\s*up|good\s*morning|uth\s*jao|despierta|reveille)\b|उठ जाओ|جاگ/i.test(lower)) {
    return 'happy';
  }
  if (/\b(glitch|bug|corrupt|virus|matrix|error\s*404|glitch\s*shooter|hack)\b|ग्लिच|بگ|خرابی/i.test(lower)) {
    return 'glitch';
  }
  if (
    actionType === 'laugh' ||
    /\b(joke|funny|laugh|haha|hehe|lol|meme|comedy|chiste|blague|mazak|hasna|risa)\b|चुटकुला|हँसी|نكتة/i.test(lower)
  ) {
    return 'laughing';
  }
  if (/\b(tickle|poke|coochy|itch|gudgudi|cosquillas)\b|गुदगुदी/i.test(lower)) {
    return 'tickled';
  }
  if (
    /\b(sad|lonely|cry|crying|tears|depressed|heartbroken|upset|miss you|feeling down|bad day|triste|udaas|dukhi|rona)\b|उदास|रो|حزين|غمگین/i.test(
      lower
    )
  ) {
    return 'sad';
  }
  if (
    /\b(angry|mad|annoy|grumpy|furious|hate|stupid|bad bot|roast|fight|enojado|gussa|naraz)\b|गुस्सा|غاضب|ناراض/i.test(
      lower
    )
  ) {
    return 'angry';
  }
  if (
    /\b(innocent|cute|sorry|angel|who me|sweet|pet|love|hug|forgive|pyara|masoom|inocente)\b|मासूम|प्यारा|معصوم/i.test(
      lower
    )
  ) {
    return 'innocent';
  }
  if (
    actionType === 'advice' ||
    /\b(why|how|what|when|where|who|explain|advice|help|solve|code|study|stress|worried|kya|kaise|por qué|comment|\?)\b/i.test(
      lower
    )
  ) {
    return 'thinking';
  }
  if (/\b(hi|hello|hey|yay|awesome|cool|great|thanks|happy|good|hola|bonjour|namaste|salam)\b/i.test(lower)) {
    return 'happy';
  }
  return 'happy';
}

export const JuniorAssfCompanion: React.FC<JuniorAssfCompanionProps> = ({
  currentCoins,
  imageEditPasses = 0,
  videoEditPasses = 0,
  onEarnCompanionCoins,
  onIssueJuniorPass,
  onOpenVideoEditor,
}) => {
  const [expression, setExpression] = useState<JuniorExpression>('happy');
  const [happiness, setHappiness] = useState<number>(85);
  const [affection, setAffection] = useState<number>(80);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [handsFreeLoop, setHandsFreeLoop] = useState<boolean>(false);
  const [selectedLangCode, setSelectedLangCode] = useState<string>('auto');
  const [customLanguageInput, setCustomLanguageInput] = useState<string>('');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isThinkingReply, setIsThinkingReply] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [statusBubble, setStatusBubble] = useState<string>(
    'Speak or type in ANY language! Tap me to tickle, put me to Sleep, or Shake your phone to spin my head!'
  );
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome-junior',
      role: 'junior',
      expression: 'happy',
      text: 'Hi! I am Junior ASSF! I reply & speak EVERY language, love Glitch trivia, Sleep/Wake mode, petting, tickles, and head-spin shakes!',
    },
  ]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const expressionRef = useRef<JuniorExpression>('happy');
  expressionRef.current = expression;
  const isListeningRef = useRef<boolean>(false);
  isListeningRef.current = isListening;
  const handsFreeLoopRef = useRef<boolean>(false);
  handsFreeLoopRef.current = handsFreeLoop;
  const isSpeakingRef = useRef<boolean>(false);
  const toggleVoiceMicRef = useRef<() => void>(() => {});
  const recognitionRef = useRef<any>(null);
  const lastPetRewardMsRef = useRef<number>(0);
  const lastTickleRewardMsRef = useRef<number>(0);
  const lastSpeakMsRef = useRef<number>(0);
  const lastShakeMsRef = useRef<number>(0);
  const lastRadarMsRef = useRef<number>(0);
  const lastSleepZzzMsRef = useRef<number>(0);
  const shakeOutcomeIdxRef = useRef<number>(0);
  const isDraggingPetRef = useRef<boolean>(false);
  const dragStrokeDistRef = useRef<number>(0);
  const lastDragPosRef = useRef<{ x: number; y: number } | null>(null);
  const particlesRef = useRef<FloatingFx[]>([]);
  const animStateRef = useRef({
    squashX: 1,
    squashY: 1,
    jiggleAmp: 0,
    jiggleTimer: 0,
    blushAlpha: 0,
    haloSpin: 0,
    headSpinAngle: 0,
    headSpinRemaining: 0,
    glitchFlickerTimer: 0,
    radarScanTimer: 0,
  });

  const imagesRef = useRef<Record<keyof typeof SPRITES_SRC, HTMLImageElement | null>>({
    idleSheet: null,
    happyBase: null,
    hype: null,
    thinking: null,
    orbGold: null,
    orbCyan: null,
    glitch: null,
  });

  useEffect(() => {
    (Object.keys(SPRITES_SRC) as (keyof typeof SPRITES_SRC)[]).forEach((key) => {
      const img = new Image();
      img.src = SPRITES_SRC[key];
      img.onload = () => {
        imagesRef.current[key] = img;
      };
    });
  }, []);

  const speakText = useCallback(
    (text: string, mood: JuniorExpression, detectedLangTag?: string) => {
      if (!voiceEnabled) return;
      const now = Date.now();
      if (now - lastSpeakMsRef.current < 500) return;
      lastSpeakMsRef.current = now;

      const resolvedTag =
        selectedLangCode !== 'auto'
          ? undefined
          : detectedLangTag || detectLanguageFromText(text).bcp47;

      speakMultilingualText(text, {
        selectedLangCode,
        customLanguageInput,
        preferredLangTag: resolvedTag,
        rate:
          mood === 'laughing' || mood === 'tickled'
            ? 1.1
            : mood === 'sleeping'
            ? 0.84
            : mood === 'angry'
            ? 1.05
            : mood === 'sad'
            ? 0.9
            : 1.02,
        pitch:
          mood === 'angry'
            ? 0.85
            : mood === 'sad'
            ? 0.88
            : mood === 'sleeping'
            ? 0.9
            : mood === 'glitch'
            ? 1.08
            : mood === 'innocent'
            ? 1.28
            : 1.16,
        onStart: () => {
          isSpeakingRef.current = true;
        },
        onEnd: () => {
          isSpeakingRef.current = false;
          if (handsFreeLoopRef.current && !isListeningRef.current && mood !== 'sleeping') {
            setTimeout(() => {
              if (handsFreeLoopRef.current && !isListeningRef.current) {
                toggleVoiceMicRef.current();
              }
            }, 320);
          }
        },
        onError: () => {
          isSpeakingRef.current = false;
        },
      });
    },
    [voiceEnabled, selectedLangCode, customLanguageInput]
  );

  useEffect(() => {
    return () => {
      try {
        if (recognitionRef.current) recognitionRef.current.stop();
        stopMultilingualSpeech();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const spawnFx = useCallback(
    (x: number, y: number, kind: FloatingFx['kind'], count = 6, label?: string) => {
      const list = particlesRef.current;
      for (let i = 0; i < count; i++) {
        list.push({
          x: x + (Math.random() - 0.5) * 70,
          y: y + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 55,
          vy: -42 - Math.random() * 52,
          life: 1.1,
          maxLife: 1.1,
          kind,
          label: i === 0 ? label : undefined,
        });
      }
    },
    []
  );

  const wakeUpJunior = useCallback(
    (reasonLine?: string) => {
      sound.playOtaSuccess();
      animStateRef.current.squashX = 1.16;
      animStateRef.current.squashY = 0.86;
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'gold', 5, 'AWAKE!');
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'cyan', 4);
      const line =
        reasonLine ||
        'Yaaawn! Good morning! Junior ASSF is wide awake and ready to chat in any language!';
      setExpression('happy');
      setHappiness((v) => Math.min(100, v + 6));
      setStatusBubble(line);
      onEarnCompanionCoins(2, 10, 'Woke up Junior ASSF');
      speakText(line, 'happy');
    },
    [onEarnCompanionCoins, spawnFx, speakText]
  );

  const putJuniorToSleep = useCallback(() => {
    sound.playFlashTick();
    animStateRef.current.squashX = 1.06;
    animStateRef.current.squashY = 0.94;
    spawnFx(STAGE_W * 0.52, STAGE_H * 0.34, 'text', 1, 'Zzz...');
    const line =
      'Yaaawn... going into Sleep Mode now! Tap me, shake the phone, or send a message whenever you want to wake me up. Zzz...';
    setExpression('sleeping');
    setStatusBubble(line);
    speakText(line, 'sleeping');
  }, [spawnFx, speakText]);

  const triggerShakeSpin = useCallback(() => {
    const now = Date.now();
    if (now - lastShakeMsRef.current < 1200) return;
    lastShakeMsRef.current = now;

    // Spin Junior ASSF's head 3 full circles (6 * PI radians) and land on Happy OR Glitch face
    sound.playJuniorLaugh();
    animStateRef.current.headSpinRemaining = Math.PI * 6;
    animStateRef.current.squashX = 1.1;
    animStateRef.current.squashY = 0.92;
    animStateRef.current.jiggleAmp = 6;
    animStateRef.current.jiggleTimer = 0.9;
    spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'cyan', 5, 'WHOA-SPIN!');
    spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'gold', 4);

    // Pick Happy or Glitch outcome after the head spin completes
    const landsOnGlitch = shakeOutcomeIdxRef.current % 2 === 1 || Math.random() < 0.48;
    shakeOutcomeIdxRef.current += 1;

    setExpression('thinking');
    setStatusBubble('Whoa!! My head is spinning round and round!!');

    setTimeout(() => {
      if (landsOnGlitch) {
        sound.playJuniorGrumble();
        animStateRef.current.glitchFlickerTimer = 1.4;
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'glitch', 6, 'GLITCH!');
        const msg =
          'Bzzzt-404! That shake triggered my Glitch Face! Careful—red Glitches crash circuits unless you shoot them in Glitch Shooter!';
        setExpression('glitch');
        setStatusBubble(msg);
        onEarnCompanionCoins(3, 18, 'Shook Junior (Glitch Face)');
        speakText(msg, 'glitch');
      } else {
        sound.playOtaSuccess();
        animStateRef.current.squashX = 1.15;
        animStateRef.current.squashY = 0.88;
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'heart', 5, 'HAPPY!');
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'gold', 4);
        const msg =
          'Weee! That head spin felt like a roller coaster—haha, I am super Happy now!';
        setExpression('happy');
        setHappiness((v) => Math.min(100, v + 8));
        setStatusBubble(msg);
        onEarnCompanionCoins(3, 18, 'Shook Junior (Happy Face)');
        speakText(msg, 'happy');
      }
    }, 950);
  }, [onEarnCompanionCoins, spawnFx, speakText]);

  // Listen to real Phone Accelerometer Shake (DeviceMotion)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastX = 0;
    let lastY = 0;
    let lastZ = 0;
    let initialized = false;

    const onDeviceMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;

      if (!initialized) {
        lastX = x;
        lastY = y;
        lastZ = z;
        initialized = true;
        return;
      }

      const delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
      lastX = x;
      lastY = y;
      lastZ = z;

      if (delta > 22) {
        triggerShakeSpin();
      }
    };

    window.addEventListener('devicemotion', onDeviceMotion);
    return () => window.removeEventListener('devicemotion', onDeviceMotion);
  }, [triggerShakeSpin]);

  // Canvas animation loop rendering sprites, Sleep Mode night sky, Glitch scanlines & Spinning Head
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const anim = animStateRef.current;
      const mood = expressionRef.current;

      anim.squashX += (1 - anim.squashX) * Math.min(1, dt * 15);
      anim.squashY += (1 - anim.squashY) * Math.min(1, dt * 15);
      if (anim.jiggleTimer > 0) {
        anim.jiggleTimer = Math.max(0, anim.jiggleTimer - dt);
      } else {
        anim.jiggleAmp *= Math.max(0, 1 - dt * 11);
      }
      if (anim.glitchFlickerTimer > 0) {
        anim.glitchFlickerTimer = Math.max(0, anim.glitchFlickerTimer - dt);
      }
      if (anim.radarScanTimer > 0) {
        anim.radarScanTimer = Math.max(0, anim.radarScanTimer - dt);
      }
      if (anim.headSpinRemaining > 0.02) {
        const stepAngle = Math.max(dt * 12, anim.headSpinRemaining * Math.min(1, dt * 5.2));
        anim.headSpinAngle += Math.min(anim.headSpinRemaining, stepAngle);
        anim.headSpinRemaining = Math.max(0, anim.headSpinRemaining - stepAngle);
      } else {
        anim.headSpinAngle = 0;
        anim.headSpinRemaining = 0;
      }

      anim.blushAlpha = Math.max(0, anim.blushAlpha - dt * 0.45);
      anim.haloSpin += dt * 2.6;

      // Ambient periodic Zzz particles while Junior sleeps
      if (mood === 'sleeping' && now - lastSleepZzzMsRef.current > 1250) {
        lastSleepZzzMsRef.current = now;
        particlesRef.current.push({
          x: STAGE_W * 0.56 + (Math.random() - 0.5) * 14,
          y: STAGE_H * 0.3,
          vx: 14,
          vy: -32,
          life: 1.5,
          maxLife: 1.5,
          kind: 'text',
          label: Math.random() > 0.5 ? 'Z' : 'z',
        });
      }

      // Retro synthwave / Sleep Mode starry backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      if (mood === 'sleeping') {
        bg.addColorStop(0, '#020410');
        bg.addColorStop(0.68, '#080e24');
        bg.addColorStop(1, '#101836');
      } else if (mood === 'glitch') {
        bg.addColorStop(0, '#18041c');
        bg.addColorStop(0.65, '#190b2e');
        bg.addColorStop(1, '#2d0833');
      } else {
        bg.addColorStop(0, mood === 'angry' ? '#1c0612' : mood === 'sad' ? '#070b1e' : '#050816');
        bg.addColorStop(0.68, mood === 'angry' ? '#240b1d' : mood === 'sad' ? '#0e1736' : '#0a0f2c');
        bg.addColorStop(1, mood === 'angry' ? '#320d26' : mood === 'sad' ? '#172347' : '#180d36');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Night stars + crescent moon in Sleep Mode
      if (mood === 'sleeping') {
        for (let s = 0; s < 22; s++) {
          const sx = ((s * 97 + 41) % (STAGE_W - 20)) + 10;
          const sy = ((s * 53 + 17) % (STAGE_H - 90)) + 10;
          const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.003 + s));
          ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
          ctx.fillRect(sx, sy, s % 3 === 0 ? 3 : 2, s % 3 === 0 ? 3 : 2);
        }
        // Crescent Moon top-right
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(STAGE_W - 64, 48, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#040818';
        ctx.beginPath();
        ctx.arc(STAGE_W - 56, 44, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Perspective cyber floor
      const horizonY = STAGE_H - 72;
      ctx.strokeStyle =
        mood === 'angry' || mood === 'glitch'
          ? 'rgba(244, 63, 94, 0.45)'
          : mood === 'sleeping'
          ? 'rgba(99, 102, 241, 0.25)'
          : mood === 'sad'
          ? 'rgba(96, 165, 250, 0.32)'
          : 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 1.25;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(STAGE_W * 0.5 + i * 24, horizonY);
        ctx.lineTo(STAGE_W * 0.5 + i * 74, STAGE_H);
        ctx.stroke();
      }
      for (let r = 0; r < 5; r++) {
        const y = horizonY + Math.pow(r / 4, 1.5) * (STAGE_H - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(STAGE_W, y);
        ctx.stroke();
      }

      // Position & bounce
      const glitchJitterX =
        mood === 'glitch' || anim.glitchFlickerTimer > 0 ? (Math.random() - 0.5) * 6 : 0;
      const cx = STAGE_W * 0.5 + Math.sin(now * 0.045) * anim.jiggleAmp + glitchJitterX;
      const bob =
        mood === 'laughing' || mood === 'tickled'
          ? Math.abs(Math.sin(now * 0.011)) * -13
          : mood === 'sleeping'
          ? Math.sin(now * 0.0022) * 3.5 + 8
          : mood === 'sad'
          ? Math.sin(now * 0.0025) * 3 + 5
          : Math.sin(now * 0.0045) * 5.5;
      const cy = STAGE_H * 0.52 + bob;

      const auraColor =
        mood === 'angry' || mood === 'glitch'
          ? 'rgba(244, 63, 94, 0.32)'
          : mood === 'sleeping'
          ? 'rgba(129, 140, 248, 0.22)'
          : mood === 'sad'
          ? 'rgba(96, 165, 250, 0.28)'
          : mood === 'innocent'
          ? 'rgba(250, 204, 21, 0.25)'
          : mood === 'laughing' || mood === 'tickled'
          ? 'rgba(163, 230, 53, 0.26)'
          : 'rgba(34, 211, 238, 0.25)';

      const aura = ctx.createRadialGradient(cx, cy, 14, cx, cy, 125);
      aura.addColorStop(0, auraColor);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 125, 0, Math.PI * 2);
      ctx.fill();

      // Draw Junior ASSF Sprite + Smooth Head Spin Transform + Gentle Sad/Sleep Droop
      ctx.save();
      ctx.translate(cx, cy);
      if (anim.headSpinAngle !== 0) {
        ctx.rotate(anim.headSpinAngle);
      } else if (mood === 'sleeping') {
        ctx.rotate(Math.sin(now * 0.002) * 0.045 + 0.045);
      } else if (mood === 'sad') {
        ctx.rotate(Math.sin(now * 0.0024) * 0.03 - 0.035);
      }
      ctx.scale(anim.squashX, anim.squashY);
      ctx.imageSmoothingEnabled = false;

      const imgs = imagesRef.current;
      if (mood === 'happy' && anim.headSpinAngle === 0 && imgs.idleSheet && imgs.idleSheet.complete) {
        const frameIdx = Math.floor((now / 110) % 23);
        const col = frameIdx % 8;
        const row = Math.floor(frameIdx / 8);
        const drawSize = 176;
        ctx.drawImage(
          imgs.idleSheet,
          col * 512,
          row * 512,
          512,
          512,
          -drawSize / 2,
          -drawSize / 2,
          drawSize,
          drawSize
        );
      } else if ((mood === 'laughing' || mood === 'tickled') && imgs.hype && imgs.hype.complete) {
        const drawSize = 182;
        ctx.drawImage(imgs.hype, -drawSize / 2, -drawSize / 2 - 5, drawSize, drawSize);
      } else if (mood === 'thinking' && anim.headSpinAngle === 0 && imgs.thinking && imgs.thinking.complete) {
        const drawW = 98;
        const drawH = 196;
        ctx.drawImage(imgs.thinking, -drawW / 2, -drawH / 2 - 4, drawW, drawH);
      } else if (imgs.happyBase && imgs.happyBase.complete) {
        const drawSize = 176;
        if (mood === 'angry') {
          ctx.filter = 'hue-rotate(-145deg) saturate(1.85)';
        } else if (mood === 'glitch') {
          ctx.filter = 'hue-rotate(115deg) saturate(2.1) contrast(1.25)';
        } else if (mood === 'sleeping') {
          ctx.filter = 'brightness(0.84) saturate(0.8)';
        } else if (mood === 'sad') {
          ctx.filter = 'hue-rotate(14deg) saturate(0.82) brightness(0.92)';
        }
        ctx.drawImage(imgs.happyBase, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.filter = 'none';
      }

      // Exact Junior ASSF Rounded Visor Screen Path helper (aligned to 512->176 assf_bot_cf94cef4.png visor)
      const clipExactVisorScreen = (
        fillStart: string,
        fillEnd: string,
        borderTint?: string
      ) => {
        const vx = -25.5;
        const vy = -0.5;
        const vw = 51;
        const vh = 31;
        const vr = 5.5;
        ctx.beginPath();
        ctx.moveTo(vx + vr, vy);
        ctx.lineTo(vx + vw - vr, vy);
        ctx.quadraticCurveTo(vx + vw, vy, vx + vw, vy + vr);
        ctx.lineTo(vx + vw, vy + vh - vr);
        ctx.quadraticCurveTo(vx + vw, vy + vh, vx + vw - vr, vy + vh);
        ctx.lineTo(vx + vr, vy + vh);
        ctx.quadraticCurveTo(vx, vy + vh, vx, vy + vh - vr);
        ctx.lineTo(vx, vy + vr);
        ctx.quadraticCurveTo(vx, vy, vx + vr, vy);
        ctx.closePath();

        const vGrad = ctx.createRadialGradient(0, 14, 3, 0, 15, 32);
        vGrad.addColorStop(0, fillStart);
        vGrad.addColorStop(1, fillEnd);
        ctx.fillStyle = vGrad;
        ctx.fill();

        if (borderTint) {
          ctx.strokeStyle = borderTint;
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
        ctx.clip();

        // Crisp subtle pixel CRT scanlines inside the visor glass
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        for (let sy = 1; sy < 30; sy += 3) {
          ctx.fillRect(vx, vy + sy, vw, 1);
        }
      };

      // Exact face expression visor rendering for Sleeping, Sad, Glitch, Innocent, and Angry
      if (mood === 'sleeping') {
        ctx.save();
        clipExactVisorScreen('#06293d', '#02101a', 'rgba(56, 189, 248, 0.35)');
        const sleepPulse = 0.78 + 0.22 * Math.sin(now * 0.0028);
        const breathExpand = 0.65 * Math.sin(now * 0.0028);

        // Dim pixel reflection glint top-left
        ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
        ctx.fillRect(-20, 2.5, 8, 2);
        ctx.fillRect(-21, 4.5, 3, 2);

        // Tiny standby indicator dot top-right
        ctx.fillStyle = `rgba(147, 197, 253, ${(0.45 + 0.45 * Math.sin(now * 0.004)).toFixed(2)})`;
        ctx.fillRect(18, 3, 2.5, 2.5);

        // Soft sleepy rosy-lavender cheek pixels
        ctx.fillStyle = 'rgba(167, 139, 250, 0.34)';
        ctx.fillRect(-21, 16.5, 5.5, 3);
        ctx.fillRect(15.5, 16.5, 5.5, 3);

        // Exact glowing cyan closed sleeping LED eye curves (︶  ︶)
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 7 * sleepPulse;
        ctx.strokeStyle = `rgba(34, 211, 238, ${sleepPulse.toFixed(2)})`;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-11.5, 10.5, 6.2, 0.14 * Math.PI, 0.86 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(11.5, 10.5, 6.2, 0.14 * Math.PI, 0.86 * Math.PI);
        ctx.stroke();

        // Crisp lower-lid bright LED pixel highlights
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(-13.5, 15.2, 4, 1.5);
        ctx.fillRect(9.5, 15.2, 4, 1.5);

        // Peaceful tiny breathing sleep mouth (small glowing pixel 'o' breathing gently)
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 5;
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(0, 23, 3.1 + breathExpand * 0.7, 2.2 + breathExpand * 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (mood === 'glitch') {
        ctx.save();
        clipExactVisorScreen('#1a072b', '#0b0314', 'rgba(236, 72, 153, 0.5)');

        ctx.fillStyle = 'rgba(236, 72, 153, 0.45)';
        ctx.fillRect(-26, 7 + Math.sin(now * 0.05) * 3, 52, 4.5);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.5)';
        ctx.fillRect(-22, 18 + Math.cos(now * 0.06) * 3, 44, 4);

        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-17, 6);
        ctx.lineTo(-7, 15);
        ctx.moveTo(-7, 6);
        ctx.lineTo(-17, 15);
        ctx.stroke();

        ctx.strokeStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(12, 10.5, 5.5, 0, Math.PI * 2);
        ctx.stroke();

        // Glitch zigzag mouth
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-12, 23);
        ctx.lineTo(-6, 20.5);
        ctx.lineTo(0, 24.5);
        ctx.lineTo(6, 20.5);
        ctx.lineTo(12, 23.5);
        ctx.stroke();
        ctx.restore();

        // Orbiting pixel Glitch hazard sprite
        if (imgs.glitch && imgs.glitch.complete) {
          const gx = Math.cos(now * 0.0065) * 96;
          const gy = -32 + Math.sin(now * 0.0075) * 28;
          ctx.drawImage(imgs.glitch, gx - 20, gy - 20, 40, 40);
        }
      } else if (mood === 'innocent') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, -48 + Math.sin(anim.haloSpin) * 2, 24, 6.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(244, 114, 182, 0.52)';
        ctx.beginPath();
        ctx.arc(-20, 17, 4.5, 0, Math.PI * 2);
        ctx.arc(20, 17, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (mood === 'sad') {
        ctx.save();
        clipExactVisorScreen('#083550', '#041726', 'rgba(96, 165, 250, 0.45)');

        // Worried diagonal pixel eyebrows matching happyBase cyan glow
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 6;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-18.5, 7.2);
        ctx.lineTo(-7.5, 3.2);
        ctx.moveTo(18.5, 7.2);
        ctx.lineTo(7.5, 3.2);
        ctx.stroke();

        // Exact glowing pixel-art puppy-sad LED eyes centered in eye slots (-11.5, 12.2) and (11.5, 12.2)
        const drawSadEye = (ex: number, ey: number, isLeft: boolean) => {
          ctx.fillStyle = '#14f1ff';
          ctx.beginPath();
          ctx.roundRect(ex - 5, ey - 4.2, 10, 8.2, 3);
          ctx.fill();

          // Dark upper-outer eyelid slant to create sorrowful puppy-eye angle
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#06263b';
          ctx.beginPath();
          if (isLeft) {
            ctx.moveTo(ex - 6, ey - 5);
            ctx.lineTo(ex + 2, ey - 5);
            ctx.lineTo(ex - 6, ey - 0.5);
          } else {
            ctx.moveTo(ex + 6, ey - 5);
            ctx.lineTo(ex - 2, ey - 5);
            ctx.lineTo(ex + 6, ey - 0.5);
          }
          ctx.closePath();
          ctx.fill();

          // Big shiny pixel catchlight & watery lower highlight
          ctx.fillStyle = '#e0f7ff';
          ctx.fillRect(ex - 1.5, ey - 2.2, 3, 3);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(ex + (isLeft ? 1.5 : -3.5), ey + 1.4, 2, 1.6);
        };
        drawSadEye(-11.5, 12.2, true);
        drawSadEye(11.5, 12.2, false);

        // Pooling cyan teardrops welling under both eyes + rolling tear inside visor
        const tearCycleA = (now * 0.016) % 10;
        const tearCycleB = ((now * 0.016) + 5) % 10;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 5;
        ctx.fillStyle = '#7dd3fc';
        // Pooling tear rim
        ctx.fillRect(-15, 16, 6.5, 2.2);
        ctx.fillRect(8.5, 16, 6.5, 2.2);
        // Sliding teardrop beads
        ctx.beginPath();
        ctx.arc(-13.5, 17.5 + tearCycleA, 2.1, 0, Math.PI * 2);
        ctx.arc(13.5, 17.5 + tearCycleB, 2.0, 0, Math.PI * 2);
        ctx.fill();

        // Quivering glowing cyan sad frown (︵) centered in mouth slot (0, 24.5)
        const quiver = Math.sin(now * 0.018) * 0.55;
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3.1;
        ctx.beginPath();
        ctx.moveTo(-9, 25.5 + quiver);
        ctx.quadraticCurveTo(0, 19.5 - quiver, 9, 25.5 + quiver);
        ctx.stroke();
        ctx.restore();

        // Subtle falling teardrop outside visor onto cheek bezel
        const outerDrop = (now * 0.025) % 14;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.beginPath();
        ctx.arc(-15, 29 + outerDrop, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (mood === 'angry') {
        ctx.save();
        clipExactVisorScreen('#2d0814', '#160309', 'rgba(244, 63, 94, 0.5)');

        ctx.shadowColor = '#ff2e63';
        ctx.shadowBlur = 6;
        ctx.strokeStyle = '#ff2e63';
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-19, 5.5);
        ctx.lineTo(-6, 10.5);
        ctx.moveTo(19, 5.5);
        ctx.lineTo(6, 10.5);
        ctx.stroke();

        // Narrow fiery eyes
        ctx.fillStyle = '#fb7185';
        ctx.fillRect(-16, 11.5, 8, 5);
        ctx.fillRect(8, 11.5, 8, 5);

        // Grimace frown
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-10, 24);
        ctx.quadraticCurveTo(0, 20, 10, 24);
        ctx.stroke();
        ctx.restore();

        if (imgs.glitch && imgs.glitch.complete) {
          const gx = Math.cos(now * 0.005) * 95;
          const gy = -36 + Math.sin(now * 0.006) * 24;
          ctx.drawImage(imgs.glitch, gx - 18, gy - 18, 36, 36);
        }
      }

      if (anim.blushAlpha > 0.05) {
        ctx.fillStyle = `rgba(244, 114, 182, ${Math.min(0.7, anim.blushAlpha)})`;
        ctx.beginPath();
        ctx.arc(-28, 6, 8, 0, Math.PI * 2);
        ctx.arc(28, 6, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Update & draw floating FX particles
      const nextFx: FloatingFx[] = [];
      for (const fx of particlesRef.current) {
        fx.life -= dt;
        if (fx.life <= 0) continue;
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
        const alpha = Math.max(0, fx.life / fx.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (fx.kind === 'gold' && imgs.orbGold && imgs.orbGold.complete) {
          ctx.drawImage(imgs.orbGold, fx.x - 12, fx.y - 12, 24, 24);
        } else if (fx.kind === 'cyan' && imgs.orbCyan && imgs.orbCyan.complete) {
          ctx.drawImage(imgs.orbCyan, fx.x - 12, fx.y - 12, 24, 24);
        } else if (fx.kind === 'glitch' && imgs.glitch && imgs.glitch.complete) {
          ctx.drawImage(imgs.glitch, fx.x - 13, fx.y - 13, 26, 26);
        } else if (fx.kind === 'heart') {
          ctx.fillStyle = '#f472b6';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('♥', fx.x, fx.y);
        } else if (fx.kind === 'text' && fx.label) {
          ctx.fillStyle = fx.label === 'Z' || fx.label === 'z' || fx.label === 'Zzz...' ? '#93c5fd' : '#a3e635';
          ctx.font = 'bold 15px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(fx.label, fx.x, fx.y);
        }
        ctx.restore();
        nextFx.push(fx);
      }
      particlesRef.current = nextFx;

      // Radar sweep laser arc when Glitch Radar Scan is active
      if (anim.radarScanTimer > 0) {
        const prog = 1 - anim.radarScanTimer / 1.6;
        const beamX = prog * STAGE_W;
        ctx.save();
        const beamGrad = ctx.createLinearGradient(beamX - 42, 0, beamX + 8, 0);
        beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
        beamGrad.addColorStop(0.8, 'rgba(34, 211, 238, 0.38)');
        beamGrad.addColorStop(1, 'rgba(163, 230, 53, 0.72)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(beamX - 42, 0, 50, STAGE_H);

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 40 + prog * 170, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Live Speaking / Listening Antenna Pulse & Animated Equalizer HUD
      if (isSpeakingRef.current || isListeningRef.current) {
        const activeColor = isListeningRef.current ? '#fb7185' : '#22d3ee';
        ctx.save();
        const waveR = 14 + Math.abs(Math.sin(now * 0.014)) * 18;
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(cx, cy - 84, waveR, 0, Math.PI * 2);
        ctx.stroke();

        // Bottom-left Live Audio Equalizer Bars
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
        ctx.fillRect(14, STAGE_H - 36, 152, 24);
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(14, STAGE_H - 36, 152, 24);

        for (let b = 0; b < 9; b++) {
          const barH = 4 + Math.abs(Math.sin(now * 0.018 + b * 0.85)) * 13;
          ctx.fillStyle = b % 2 === 0 ? activeColor : '#a3e635';
          ctx.fillRect(22 + b * 6, STAGE_H - 16 - barH, 3.5, barH);
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(isListeningRef.current ? 'LISTENING...' : 'SPEAKING...', 82, STAGE_H - 20);
        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const triggerPetReaction = useCallback(
    (stageX = STAGE_W * 0.5, stageY = STAGE_H * 0.45) => {
      if (expressionRef.current === 'sleeping') {
        wakeUpJunior('Mmm... gentle head pats woke me right up! Good morning!');
        return;
      }
      sound.playJuniorPurr();
      animStateRef.current.squashX = 1.12;
      animStateRef.current.squashY = 0.88;
      animStateRef.current.blushAlpha = 1;
      spawnFx(stageX, stageY - 25, 'heart', 5);
      spawnFx(stageX, stageY - 35, 'gold', 3);

      const petMsg = PET_LINES[Math.floor(Math.random() * PET_LINES.length)];
      setExpression('innocent');
      setAffection((v) => Math.min(100, v + 8));
      setHappiness((v) => Math.min(100, v + 5));
      setStatusBubble(petMsg);

      const now = Date.now();
      if (now - lastPetRewardMsRef.current > 2200) {
        lastPetRewardMsRef.current = now;
        onEarnCompanionCoins(3, 15, 'Petted Junior ASSF');
      }
      speakText(petMsg, 'innocent');
    },
    [onEarnCompanionCoins, spawnFx, speakText, wakeUpJunior]
  );

  const triggerTickleReaction = useCallback(
    (stageX = STAGE_W * 0.5, stageY = STAGE_H * 0.52) => {
      if (expressionRef.current === 'sleeping') {
        wakeUpJunior('Hehehe! Tickling woke me right out of Sleep Mode!');
        return;
      }
      sound.playJuniorTickle();
      animStateRef.current.squashX = 0.9;
      animStateRef.current.squashY = 1.12;
      animStateRef.current.jiggleAmp = 10;
      animStateRef.current.jiggleTimer = 0.8;
      const laughTag = ['HEHE!', 'HAHA!', 'TEE-HEE!', 'BEEP-HA!'][
        Math.floor(Math.random() * 4)
      ];
      spawnFx(stageX, stageY - 20, 'text', 1, laughTag);
      spawnFx(stageX, stageY - 15, 'gold', 3);
      spawnFx(stageX, stageY - 15, 'cyan', 2);

      const tickleMsg = TICKLE_LINES[Math.floor(Math.random() * TICKLE_LINES.length)];
      setExpression('tickled');
      setHappiness((v) => Math.min(100, v + 9));
      setStatusBubble(tickleMsg);

      const now = Date.now();
      if (now - lastTickleRewardMsRef.current > 1800) {
        lastTickleRewardMsRef.current = now;
        onEarnCompanionCoins(2, 12, 'Tickled Junior ASSF');
      }
      speakText(tickleMsg, 'tickled');
    },
    [onEarnCompanionCoins, spawnFx, speakText, wakeUpJunior]
  );

  const handleStagePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * STAGE_W;
    const y = ((e.clientY - rect.top) / rect.height) * STAGE_H;
    isDraggingPetRef.current = true;
    dragStrokeDistRef.current = 0;
    lastDragPosRef.current = { x, y };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingPetRef.current || !lastDragPosRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * STAGE_W;
    const y = ((e.clientY - rect.top) / rect.height) * STAGE_H;
    const dist = Math.hypot(x - lastDragPosRef.current.x, y - lastDragPosRef.current.y);
    dragStrokeDistRef.current += dist;
    lastDragPosRef.current = { x, y };

    if (dragStrokeDistRef.current > 38) {
      dragStrokeDistRef.current = 0;
      if (y < STAGE_H * 0.5) {
        triggerPetReaction(x, y);
      } else {
        triggerTickleReaction(x, y);
      }
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasTap = isDraggingPetRef.current && dragStrokeDistRef.current < 16;
    isDraggingPetRef.current = false;
    lastDragPosRef.current = null;
    if (wasTap) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * STAGE_W;
      const y = ((e.clientY - rect.top) / rect.height) * STAGE_H;
      if (y < STAGE_H * 0.34) {
        triggerPetReaction(x, y);
      } else {
        triggerTickleReaction(x, y);
      }
    }
  };

  const handleSelectExpression = (nextMood: JuniorExpression) => {
    if (nextMood === 'sleeping') {
      putJuniorToSleep();
      return;
    }
    setExpression(nextMood);
    if (nextMood === 'angry') {
      sound.playJuniorGrumble();
      animStateRef.current.jiggleAmp = 7;
      animStateRef.current.jiggleTimer = 0.55;
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'glitch', 3);
      const line = 'Hmph! Who touched my spare cookies?! Tell me right now!';
      setStatusBubble(line);
      speakText(line, 'angry');
    } else if (nextMood === 'glitch') {
      sound.playJuniorGrumble();
      animStateRef.current.glitchFlickerTimer = 1.1;
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'glitch', 5, 'GLITCH!');
      const line = GLITCH_LORE_LINES[Math.floor(Math.random() * GLITCH_LORE_LINES.length)];
      setStatusBubble(line);
      speakText(line, 'glitch');
    } else if (nextMood === 'innocent') {
      sound.playJuniorPurr();
      const line = 'Who, me? Junior ASSF would never break any code!';
      setStatusBubble(line);
      speakText(line, 'innocent');
    } else if (nextMood === 'laughing') {
      sound.playJuniorLaugh();
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'text', 1, 'HAHA!');
      const line = 'Hahaha! That always cracks up my logic circuits!';
      setStatusBubble(line);
      speakText(line, 'laughing');
    } else if (nextMood === 'sad') {
      sound.playFlashTick();
      const line =
        'Aww... my battery feels a little blue today. Pet my head or tell me something to cheer up!';
      setStatusBubble(line);
      speakText(line, 'sad');
    } else if (nextMood === 'thinking') {
      sound.playFlashTick();
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'cyan', 3);
      setStatusBubble('Hmm... scanning best advice for you!');
    } else {
      sound.playOtaSuccess();
      setStatusBubble('Ready to chat, give advice, or play!');
    }
  };

  const handleShakeButtonClick = async () => {
    sound.playFlashTick();
    // Request iOS Safari DeviceMotion permission cleanly if needed on click
    if (
      typeof window !== 'undefined' &&
      typeof (window as any).DeviceMotionEvent?.requestPermission === 'function'
    ) {
      try {
        await (window as any).DeviceMotionEvent.requestPermission();
      } catch {
        // Even if denied, still spin on desktop/button press!
      }
    }
    triggerShakeSpin();
  };

  const scanGlitches = useCallback(() => {
    const now = Date.now();
    if (now - lastRadarMsRef.current < 1800) return;
    lastRadarMsRef.current = now;
    sound.playFlashTick();
    animStateRef.current.radarScanTimer = 1.6;
    setExpression('thinking');
    setStatusBubble('Radar sweep engaged... scanning neural sector for Glitch anomalies!');

    setTimeout(() => {
      const zappedGlitch = expressionRef.current === 'glitch' || Math.random() < 0.6;
      if (zappedGlitch) {
        sound.playOtaSuccess();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'cyan', 6, 'GLITCH ZAP! +4');
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'gold', 4);
        const msg =
          'Radar locked and zapped a rogue Glitch packet! System integrity restored to 100% — earned +4 Coins!';
        setExpression('happy');
        setHappiness((v) => Math.min(100, v + 6));
        setAffection((v) => Math.min(100, v + 3));
        setStatusBubble(msg);
        onEarnCompanionCoins(4, 15, 'Glitch Radar Scan');
        speakText(msg, 'happy');
      } else {
        sound.playOtaSuccess();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'cyan', 4, 'SECTOR CLEAR! +4');
        const msg = 'Sector scan complete — zero Glitches detected! Shields at full charge (+4 Coins)!';
        setExpression('happy');
        setHappiness((v) => Math.min(100, v + 4));
        setStatusBubble(msg);
        onEarnCompanionCoins(4, 15, 'Glitch Radar Scan');
        speakText(msg, 'happy');
      }
    }, 950);
  }, [onEarnCompanionCoins, spawnFx, speakText]);

  const sendCompanionMessage = useCallback(
    async (rawText: string, actionType: 'chat' | 'advice' | 'laugh' = 'chat') => {
      const trimmed = rawText.trim();
      if (!trimmed) {
        setStatusBubble('Type or speak a question first, then click Send so Junior ASSF can answer!');
        inputRef.current?.focus();
        return;
      }
      if (isThinkingReply) return;

      const lowerMsg = trimmed.toLowerCase();
      const wantsPassGrant =
        /\b(pass|ticket|unlock|renew|permission)\b/i.test(lowerMsg) &&
        /\b(image|photo|picture|video|edit|editing|studio|clip)\b/i.test(lowerMsg);

      if (wantsPassGrant && onIssueJuniorPass) {
        const passKind: 'image' | 'video' | 'both' =
          /\b(image|photo|picture)\b/i.test(lowerMsg) && !/\b(video|clip)\b/i.test(lowerMsg)
            ? 'image'
            : /\b(video|clip)\b/i.test(lowerMsg) && !/\b(image|photo|picture)\b/i.test(lowerMsg)
            ? 'video'
            : 'both';
        const resPass = onIssueJuniorPass(passKind, JUNIOR_PASS_GRANT_AMOUNT, 'Junior ASSF Pass Grant');
        const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
        const grantLine =
          passKind === 'image'
            ? `Stamped! Junior ASSF just gave you +${JUNIOR_PASS_GRANT_AMOUNT} Image Edit Passes (${resPass.imageEditPasses}/${MAX_EDIT_PASS_LIMIT} ready). Enjoy editing photos!`
            : passKind === 'video'
            ? `Stamped! Junior ASSF just gave you +${JUNIOR_PASS_GRANT_AMOUNT} Video Edit Passes (${resPass.videoEditPasses}/${MAX_EDIT_PASS_LIMIT} ready). Enjoy editing videos!`
            : `Stamped! Junior ASSF just gave you +${JUNIOR_PASS_GRANT_AMOUNT} Image Passes (${resPass.imageEditPasses}/${MAX_EDIT_PASS_LIMIT}) and +${JUNIOR_PASS_GRANT_AMOUNT} Video Passes (${resPass.videoEditPasses}/${MAX_EDIT_PASS_LIMIT})!`;
        setChatInput('');
        setExpression('happy');
        setHappiness((v) => Math.min(100, v + 8));
        setAffection((v) => Math.min(100, v + 6));
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.36, 'text', 1, 'PASS +5!');
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'gold', 6);
        sound.playOtaSuccess();
        setStatusBubble(grantLine);
        setMessages((prev) => [
          ...prev.slice(-10),
          userTurn,
          { id: `j-${Date.now() + 1}`, role: 'junior', text: grantLine, expression: 'happy' },
        ]);
        speakText(grantLine, 'happy');
        return;
      }

      const detectedQuestionMood = detectQuestionExpression(trimmed, actionType) || 'thinking';
      const userTurn: ChatTurn = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setMessages((prev) => [...prev.slice(-10), userTurn]);
      setChatInput('');
      setExpression(detectedQuestionMood);
      setIsThinkingReply(true);

      let replyText = '';
      let replyMood: JuniorExpression = detectedQuestionMood;
      let shouldLaugh = actionType === 'laugh' || detectedQuestionMood === 'laughing';
      let replyLangTag: string | undefined;

      try {
        const resp = await fetch('/api/assf/junior-companion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            mood: detectedQuestionMood,
            actionType,
            history: messages.slice(-6),
            language: selectedLangCode,
            customLanguage: customLanguageInput,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          replyText = data.reply;
          replyMood = data.expression || detectedQuestionMood;
          shouldLaugh = Boolean(data.shouldLaugh);
          replyLangTag = typeof data.detectedLang === 'string' ? data.detectedLang : undefined;
        }
      } catch {
        // Offline / fallback handled below cleanly
      }

      if (!replyText) {
        if (detectedQuestionMood === 'sleeping') {
          replyText = 'Yaaawn... going into Sleep Mode! Tap me or say Wake Up anytime! Zzz...';
          replyMood = 'sleeping';
        } else if (detectedQuestionMood === 'glitch') {
          replyText = GLITCH_LORE_LINES[Math.floor(Math.random() * GLITCH_LORE_LINES.length)];
          replyMood = 'glitch';
        } else if (detectedQuestionMood === 'laughing') {
          replyText = OFFLINE_JOKES_POOL[Math.floor(Math.random() * OFFLINE_JOKES_POOL.length)];
          replyMood = 'laughing';
          shouldLaugh = true;
        } else if (detectedQuestionMood === 'thinking' || actionType === 'advice') {
          replyText = OFFLINE_ADVICE_POOL[Math.floor(Math.random() * OFFLINE_ADVICE_POOL.length)];
          replyMood = 'thinking';
        } else if (detectedQuestionMood === 'sad') {
          replyText =
            'Aww, don’t feel down! Junior ASSF is right beside you—pet my head, take one slow breath, and tell me how I can help.';
          replyMood = 'sad';
        } else if (detectedQuestionMood === 'angry') {
          replyText = 'Grrr! Okay fine, look at my serious angry face! Pet my head to calm me down!';
          replyMood = 'angry';
        } else if (detectedQuestionMood === 'innocent') {
          replyText = 'Who, me? Look at my innocent face—I would never glitch a single pixel!';
          replyMood = 'innocent';
        } else if (detectedQuestionMood === 'tickled') {
          replyText = TICKLE_LINES[Math.floor(Math.random() * TICKLE_LINES.length)];
          replyMood = 'tickled';
        } else {
          replyText =
            'Haha! Love chatting with you! Ask me anything in any language, talk about Glitches, or tap my belly to tickle me!';
          replyMood = 'happy';
        }
      }

      if (shouldLaugh || replyMood === 'laughing') {
        sound.playJuniorLaugh();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'text', 1, 'HAHA!');
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'gold', 3);
      } else if (replyMood === 'glitch') {
        sound.playJuniorGrumble();
        animStateRef.current.glitchFlickerTimer = 1.1;
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'glitch', 5);
      } else if (replyMood === 'sleeping') {
        sound.playFlashTick();
        spawnFx(STAGE_W * 0.52, STAGE_H * 0.35, 'text', 1, 'Zzz...');
      } else if (replyMood === 'angry') {
        sound.playJuniorGrumble();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'glitch', 2);
      } else if (replyMood === 'innocent') {
        sound.playJuniorPurr();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'heart', 3);
      } else {
        sound.playOtaSuccess();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'cyan', 2);
      }

      setExpression(replyMood);
      setStatusBubble(replyText);
      setMessages((prev) => [
        ...prev.slice(-11),
        {
          id: `j-${Date.now()}`,
          role: 'junior',
          text: replyText,
          expression: replyMood,
        },
      ]);
      onEarnCompanionCoins(4, 20, 'Chatted with Junior ASSF');
      speakText(replyText, replyMood, replyLangTag);
      setIsThinkingReply(false);
    },
    [
      isThinkingReply,
      messages,
      selectedLangCode,
      customLanguageInput,
      onEarnCompanionCoins,
      onIssueJuniorPass,
      spawnFx,
      speakText,
    ]
  );

  const handleIssuePassClick = useCallback(
    (kind: 'image' | 'video' | 'both') => {
      if (!onIssueJuniorPass) return;
      const result = onIssueJuniorPass(kind, JUNIOR_PASS_GRANT_AMOUNT, 'Junior ASSF Pass Desk');
      setExpression('happy');
      setHappiness((v) => Math.min(100, v + 5));
      setAffection((v) => Math.min(100, v + 5));
      animStateRef.current.squashX = 1.12;
      animStateRef.current.squashY = 0.9;
      sound.playOtaSuccess();
      spawnFx(
        STAGE_W * 0.5,
        STAGE_H * 0.36,
        'text',
        1,
        kind === 'image' ? 'IMG PASS +5!' : kind === 'video' ? 'VID PASS +5!' : 'ALL PASS +5!'
      );
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.44, 'gold', 6);
      const line =
        kind === 'image'
          ? `Here is your Image Edit Pass (+${JUNIOR_PASS_GRANT_AMOUNT})! Balance: ${result.imageEditPasses}/${MAX_EDIT_PASS_LIMIT}.`
          : kind === 'video'
          ? `Here is your Video Edit Pass (+${JUNIOR_PASS_GRANT_AMOUNT})! Balance: ${result.videoEditPasses}/${MAX_EDIT_PASS_LIMIT}.`
          : `All-Access Studio Pass stamped! Image Pass: ${result.imageEditPasses}/${MAX_EDIT_PASS_LIMIT} · Video Pass: ${result.videoEditPasses}/${MAX_EDIT_PASS_LIMIT}!`;
      setStatusBubble(line);
      speakText(line, 'happy');
    },
    [onIssueJuniorPass, spawnFx, speakText]
  );

  const toggleVoiceMic = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      return;
    }

    if (!SpeechRecognitionAPI) {
      setStatusBubble(
        'Browser voice mic not available here—type in any language below and Junior ASSF will still speak aloud!'
      );
      return;
    }

    try {
      const rec = new SpeechRecognitionAPI();
      rec.lang = detectSpeechRecognitionLang(selectedLangCode, customLanguageInput);
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const spoken = event?.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        if (spoken.trim()) {
          sendCompanionMessage(spoken.trim(), 'chat');
        }
      };
      rec.onerror = () => {
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
      setStatusBubble('Listening... speak to Junior ASSF in any language!');
    } catch {
      setIsListening(false);
    }
  };
  toggleVoiceMicRef.current = toggleVoiceMic;

  const isSleeping = expression === 'sleeping';
  const bondScore = Math.round((affection + happiness) / 2);
  const bondTier =
    bondScore >= 95
      ? 'Quantum Soulmate'
      : bondScore >= 85
      ? 'Cyber Twin'
      : bondScore >= 70
      ? 'Best Friend'
      : 'Buddy';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Companion Header Bar + Language Selector */}
      <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-base font-black tracking-wide text-lime-400">
            JUNIOR ASSF
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
              isSleeping
                ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                : expression === 'glitch'
                ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {isSleeping ? 'SLEEPING' : expression === 'glitch' ? 'GLITCH FACE' : 'AWAKE'}
          </span>
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold border bg-cyan-500/10 border-cyan-500/35 text-cyan-300">
            Bond: {bondTier}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
          <label className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-md px-2 py-1">
            <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <select
              value={selectedLangCode}
              onChange={(e) => {
                sound.playFlashTick();
                setSelectedLangCode(e.target.value);
              }}
              aria-label="Junior ASSF language"
              className="bg-transparent text-[11px] text-emerald-200 focus:outline-none max-w-[140px]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="bg-slate-950 text-white">
                  {lang.name}
                </option>
              ))}
              <option value="custom" className="bg-slate-950 text-white">
                Custom Language...
              </option>
            </select>
          </label>

          {selectedLangCode === 'custom' && (
            <input
              type="text"
              value={customLanguageInput}
              onChange={(e) => setCustomLanguageInput(e.target.value)}
              placeholder="Any language..."
              className="w-28 bg-slate-900 border border-cyan-500/50 rounded-md px-2 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none"
            />
          )}

          <span className="text-pink-300 flex items-center gap-1">
            <Heart className="w-3.5 h-3.5 text-pink-400 shrink-0" />
            <span>{affection}%</span>
          </span>
          <span className="text-lime-300 flex items-center gap-1">
            <Smile className="w-3.5 h-3.5 text-lime-400 shrink-0" />
            <span>{happiness}%</span>
          </span>
          <span className="text-amber-300 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{currentCoins}/{MAX_COIN_LIMIT}</span>
          </span>
          <span className="text-amber-200 bg-amber-950/60 border border-amber-500/40 px-1.5 py-0.5 rounded flex items-center gap-1">
            <ImageIcon className="w-3 h-3 text-amber-300 shrink-0" />
            <span>Img {imageEditPasses}/{MAX_EDIT_PASS_LIMIT}</span>
          </span>
          <span className="text-violet-200 bg-violet-950/60 border border-violet-500/40 px-1.5 py-0.5 rounded flex items-center gap-1">
            <Film className="w-3 h-3 text-violet-300 shrink-0" />
            <span>Vid {videoEditPasses}/{MAX_EDIT_PASS_LIMIT}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setVoiceEnabled((v) => {
                if (v) setHandsFreeLoop(false);
                return !v;
              });
            }}
            className={`px-2 py-1 rounded-md border flex items-center gap-1 transition-colors ${
              voiceEnabled
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{voiceEnabled ? 'Audio ON' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!SpeechRecognitionAPI) {
                setStatusBubble('Voice mic not supported in this browser—type in any language and Junior speaks aloud!');
                return;
              }
              setVoiceEnabled(true);
              setHandsFreeLoop((h) => !h);
            }}
            className={`px-2 py-1 rounded-md border flex items-center gap-1 transition-colors ${
              handsFreeLoop
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Automatically re-open voice mic after Junior finishes speaking"
          >
            <Mic className="w-3 h-3" />
            <span>{handsFreeLoop ? 'Hands-Free ON' : 'Hands-Free'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Touch / Pet / Tickle / Sleep / Shake Canvas */}
      <div className="relative bg-slate-950">
        <canvas
          ref={canvasRef}
          width={STAGE_W}
          height={STAGE_H}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerLeave={() => {
            isDraggingPetRef.current = false;
            lastDragPosRef.current = null;
          }}
          className="w-full max-h-[205px] object-contain mx-auto block touch-none cursor-pointer select-none"
        />

        {/* Speech / Reaction Bubble */}
        <div className="px-4 py-2 bg-slate-950/95 border-t border-b border-slate-800 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-100 leading-snug">
            <span className="font-bold text-lime-400 mr-1.5">Junior ASSF:</span>
            {isThinkingReply ? 'Thinking across languages...' : statusBubble}
          </p>
          <span className="text-[11px] font-mono text-cyan-300 shrink-0 capitalize">
            Face: {expression}
          </span>
        </div>
      </div>

      {/* Sticky Always-Visible Sending Bar (Audio Chat + Question Input + Bright Send Button) */}
      <div className="sticky bottom-1 z-30 px-4 py-3 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 space-y-2 shadow-xl shadow-slate-950/80">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <button
            type="button"
            onClick={toggleVoiceMic}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isListening
                ? 'bg-rose-500 text-white border-rose-400'
                : 'bg-slate-900 hover:bg-slate-800 border-cyan-500/50 text-cyan-300'
            }`}
          >
            {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isListening ? 'Stop Mic' : 'Audio Chat'}</span>
          </button>

          <input
            ref={inputRef}
            type="text"
            value={chatInput}
            onChange={(e) => {
              const val = e.target.value;
              setChatInput(val);
              const liveMood = detectQuestionExpression(val, 'chat');
              if (liveMood && liveMood !== expression) {
                setExpression(liveMood);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') sendCompanionMessage(chatInput, 'chat');
            }}
            placeholder="Chat in ANY language (ask about Glitch, say sleep, or ask advice)..."
            className="flex-1 min-w-[170px] bg-slate-900 border border-lime-400/50 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-lime-400"
          />

          <button
            type="button"
            onClick={() => sendCompanionMessage(chatInput, 'chat')}
            disabled={isThinkingReply}
            className="px-4 py-2 rounded-lg bg-lime-400 hover:bg-lime-300 text-slate-950 font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-md shadow-lime-500/20 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isThinkingReply ? 'Sending...' : 'Send'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-400 mr-0.5">Quick ask:</span>
          {[
            { q: 'Give me Image & Video Edit Pass!', mode: 'chat' as const },
            { q: 'Tell me about Glitch & how to beat it!', mode: 'chat' as const },
            { q: 'Make me laugh with a joke!', mode: 'laugh' as const },
            { q: 'Give me helpful life advice', mode: 'advice' as const },
            { q: 'Go to sleep mode', mode: 'chat' as const },
          ].map((chip, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => sendCompanionMessage(chip.q, chip.mode)}
              className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-lime-300 transition-colors"
            >
              {chip.q}
            </button>
          ))}
        </div>
      </div>

      {/* Junior ASSF Studio Pass Issuer Desk (Image & Video Editing Passes) */}
      {onIssueJuniorPass && (
        <div className="px-4 py-2.5 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-lime-300 font-semibold">
            <Ticket className="w-4 h-4 text-lime-400 shrink-0" />
            <span>Junior ASSF Pass Desk:</span>
            <span className="font-mono text-[11px] text-amber-300">
              Image {imageEditPasses}/{MAX_EDIT_PASS_LIMIT}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono text-[11px] text-violet-300">
              Video {videoEditPasses}/{MAX_EDIT_PASS_LIMIT}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleIssuePassClick('image')}
              className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 font-semibold text-[11px] flex items-center gap-1"
            >
              <ImageIcon className="w-3 h-3" />
              <span>Give Image Pass (+{JUNIOR_PASS_GRANT_AMOUNT})</span>
            </button>
            <button
              type="button"
              onClick={() => handleIssuePassClick('video')}
              className="px-2.5 py-1 rounded-md bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/60 text-violet-200 font-semibold text-[11px] flex items-center gap-1"
            >
              <Film className="w-3 h-3" />
              <span>Give Video Pass (+{JUNIOR_PASS_GRANT_AMOUNT})</span>
            </button>
            <button
              type="button"
              onClick={() => handleIssuePassClick('both')}
              className="px-2.5 py-1 rounded-md bg-lime-400 hover:bg-lime-300 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            >
              <Ticket className="w-3 h-3" />
              <span>Claim Both (+{JUNIOR_PASS_GRANT_AMOUNT}/+{JUNIOR_PASS_GRANT_AMOUNT})</span>
            </button>
            {onOpenVideoEditor && (
              <button
                type="button"
                onClick={onOpenVideoEditor}
                className="px-2.5 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 font-semibold text-[11px]"
              >
                Open Image &amp; Video Studio
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive Role-Play, Sleep/Wake, Shake Spin, & Expressions */}
      <div className="p-4 space-y-3 bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (isSleeping ? wakeUpJunior() : putJuniorToSleep())}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              isSleeping
                ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950'
                : 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/50 text-indigo-200'
            }`}
          >
            {isSleeping ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isSleeping ? 'Wake Up Junior (+2 Coins)' : 'Sleep Mode'}</span>
          </button>

          <button
            type="button"
            onClick={handleShakeButtonClick}
            className="px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/50 text-violet-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            title="Shake phone or click to spin Junior's head round & round!"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Shake Spin Head (+3 Coins)</span>
          </button>

          <button
            type="button"
            onClick={() => triggerPetReaction(STAGE_W * 0.5, STAGE_H * 0.3)}
            className="px-3 py-1.5 rounded-lg bg-pink-500/20 hover:bg-pink-500/30 border border-pink-400/50 text-pink-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Heart className="w-3.5 h-3.5" />
            <span>Pet Head (+3)</span>
          </button>

          <button
            type="button"
            onClick={() => triggerTickleReaction(STAGE_W * 0.5, STAGE_H * 0.6)}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tickle Tap (+2)</span>
          </button>

          <button
            type="button"
            onClick={scanGlitches}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Radar className="w-3.5 h-3.5" />
            <span>Glitch Radar (+4 Coins)</span>
          </button>

          <button
            type="button"
            onClick={() => sendCompanionMessage('Tell me about Glitch hazards and how to debug or beat glitches!', 'chat')}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>About Glitch</span>
          </button>

          <button
            type="button"
            onClick={() => sendCompanionMessage('Give me helpful, uplifting advice for today!', 'advice')}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Advice</span>
          </button>

          <button
            type="button"
            onClick={() => sendCompanionMessage('Tell me something funny and laugh with me!', 'laugh')}
            className="px-3 py-1.5 rounded-lg bg-lime-500/20 hover:bg-lime-500/30 border border-lime-400/50 text-lime-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Laugh className="w-3.5 h-3.5" />
            <span>Joke &amp; Laugh</span>
          </button>
        </div>

        {/* Expression Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-400 mr-1">Expressions:</span>
          {(
            [
              { id: 'happy', label: 'Happy' },
              { id: 'innocent', label: 'Innocent Face' },
              { id: 'laughing', label: 'Laughing' },
              { id: 'thinking', label: 'Thinking' },
              { id: 'sad', label: 'Sad Face' },
              { id: 'angry', label: 'Angry Face' },
              { id: 'glitch', label: 'Glitch Face' },
              { id: 'sleeping', label: 'Sleep Mode' },
            ] as { id: JuniorExpression; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectExpression(item.id)}
              className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap flex items-center gap-1 ${
                expression === item.id
                  ? item.id === 'angry' || item.id === 'glitch'
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200 font-semibold'
                    : item.id === 'sad'
                    ? 'bg-blue-500/25 border-blue-400 text-blue-200 font-semibold'
                    : item.id === 'sleeping'
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200 font-semibold'
                    : 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {item.id === 'angry' && <Flame className="w-3 h-3 text-rose-400" />}
              {item.id === 'glitch' && <Zap className="w-3 h-3 text-rose-400" />}
              {item.id === 'sleeping' && <Moon className="w-3 h-3 text-indigo-300" />}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Mini Conversation History */}
        <div className="max-h-24 overflow-y-auto space-y-1.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
          {messages.slice(-4).map((m) => (
            <div key={m.id} className="leading-snug">
              <span
                className={
                  m.role === 'junior'
                    ? 'font-semibold text-lime-400 mr-1.5'
                    : 'font-semibold text-cyan-300 mr-1.5'
                }
              >
                {m.role === 'junior' ? 'Junior ASSF:' : 'You:'}
              </span>
              <span className="text-slate-200">{m.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
