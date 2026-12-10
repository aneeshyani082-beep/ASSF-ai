import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coins,
  Flame,
  Heart,
  Laugh,
  Lightbulb,
  Mic,
  MicOff,
  Send,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MAX_COIN_LIMIT } from '../utils/pillowfortGame';
import { sound } from '../services/soundEffects';

export type JuniorExpression =
  | 'happy'
  | 'innocent'
  | 'laughing'
  | 'thinking'
  | 'angry'
  | 'tickled';

interface JuniorAssfCompanionProps {
  currentCoins: number;
  onEarnCompanionCoins: (
    coins: number,
    xp: number,
    sourceLabel: string
  ) => { addedCoins: number; totalCoins: number; capped: boolean };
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
const STAGE_H = 340;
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

export const JuniorAssfCompanion: React.FC<JuniorAssfCompanionProps> = ({
  currentCoins,
  onEarnCompanionCoins,
}) => {
  const [expression, setExpression] = useState<JuniorExpression>('happy');
  const [happiness, setHappiness] = useState<number>(85);
  const [affection, setAffection] = useState<number>(80);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isThinkingReply, setIsThinkingReply] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>('');
  const [statusBubble, setStatusBubble] = useState<string>(
    'Tap me to tickle, rub my head to pet, or press Mic to chat!'
  );
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome-junior',
      role: 'junior',
      expression: 'happy',
      text: 'Hi! I am Junior ASSF! Talk to me with voice or text for advice and laughs, pet my head, or tap the screen to tickle me!',
    },
  ]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const expressionRef = useRef<JuniorExpression>('happy');
  expressionRef.current = expression;
  const recognitionRef = useRef<any>(null);
  const lastPetRewardMsRef = useRef<number>(0);
  const lastTickleRewardMsRef = useRef<number>(0);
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

  // Load all user-provided pixel sprites once cleanly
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
    (text: string, mood: JuniorExpression) => {
      if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = mood === 'laughing' || mood === 'tickled' ? 1.12 : mood === 'angry' ? 1.06 : 1.02;
        utter.pitch = mood === 'angry' ? 0.85 : mood === 'innocent' ? 1.32 : 1.2;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS blocks
      }
    },
    [voiceEnabled]
  );

  useEffect(() => {
    return () => {
      try {
        if (recognitionRef.current) recognitionRef.current.stop();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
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
          vy: -45 - Math.random() * 55,
          life: 1.05,
          maxLife: 1.05,
          kind,
          label: i === 0 ? label : undefined,
        });
      }
    },
    []
  );

  // Canvas animation loop rendering Junior ASSF sprites + expressions + floating particles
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

      anim.squashX += (1 - anim.squashX) * Math.min(1, dt * 10);
      anim.squashY += (1 - anim.squashY) * Math.min(1, dt * 10);
      if (anim.jiggleTimer > 0) {
        anim.jiggleTimer = Math.max(0, anim.jiggleTimer - dt);
      } else {
        anim.jiggleAmp *= Math.max(0, 1 - dt * 8);
      }
      anim.blushAlpha = Math.max(0, anim.blushAlpha - dt * 0.35);
      anim.haloSpin += dt * 2.2;

      // Retro synthwave backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      bg.addColorStop(0, mood === 'angry' ? '#1c0612' : '#050816');
      bg.addColorStop(0.68, mood === 'angry' ? '#240b1d' : '#0a0f2c');
      bg.addColorStop(1, mood === 'angry' ? '#320d26' : '#180d36');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);

      // Perspective cyber floor
      const horizonY = STAGE_H - 76;
      ctx.strokeStyle =
        mood === 'angry' ? 'rgba(244, 63, 94, 0.45)' : 'rgba(34, 211, 238, 0.35)';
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

      // Soft aura behind Junior ASSF
      const cx = STAGE_W * 0.5 + Math.sin(now * 0.045) * anim.jiggleAmp;
      const bob =
        mood === 'laughing' || mood === 'tickled'
          ? Math.abs(Math.sin(now * 0.011)) * -14
          : Math.sin(now * 0.0045) * 6;
      const cy = STAGE_H * 0.52 + bob;

      const auraColor =
        mood === 'angry'
          ? 'rgba(244, 63, 94, 0.32)'
          : mood === 'innocent'
          ? 'rgba(250, 204, 21, 0.25)'
          : mood === 'laughing' || mood === 'tickled'
          ? 'rgba(163, 230, 53, 0.26)'
          : 'rgba(34, 211, 238, 0.25)';

      const aura = ctx.createRadialGradient(cx, cy, 14, cx, cy, 130);
      aura.addColorStop(0, auraColor);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, 130, 0, Math.PI * 2);
      ctx.fill();

      // Draw Junior ASSF Sprite cleanly at true pixel aspect ratio
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(anim.squashX, anim.squashY);
      ctx.imageSmoothingEnabled = false;

      const imgs = imagesRef.current;
      if (mood === 'happy' && imgs.idleSheet && imgs.idleSheet.complete) {
        // 8 columns x 4 rows, first 23 populated frames (512x512 each)
        const frameIdx = Math.floor((now / 110) % 23);
        const col = frameIdx % 8;
        const row = Math.floor(frameIdx / 8);
        const drawSize = 186;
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
        const drawSize = 192;
        ctx.drawImage(imgs.hype, -drawSize / 2, -drawSize / 2 - 6, drawSize, drawSize);
      } else if (mood === 'thinking' && imgs.thinking && imgs.thinking.complete) {
        // 256x512 aspect ratio (1:2)
        const drawW = 104;
        const drawH = 208;
        ctx.drawImage(imgs.thinking, -drawW / 2, -drawH / 2 - 4, drawW, drawH);
      } else if (imgs.happyBase && imgs.happyBase.complete) {
        const drawSize = 186;
        if (mood === 'angry') {
          ctx.filter = 'hue-rotate(-145deg) saturate(1.85)';
        }
        ctx.drawImage(imgs.happyBase, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.filter = 'none';
      }

      // Expression overlays so Innocent and Angry read unmistakably!
      if (mood === 'innocent') {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, -68 + Math.sin(anim.haloSpin) * 2, 26, 7, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
        ctx.beginPath();
        ctx.arc(-28, 4, 7, 0, Math.PI * 2);
        ctx.arc(28, 4, 7, 0, Math.PI * 2);
        ctx.fill();
      } else if (mood === 'angry') {
        // Sharp furrowed angry brows over robot visor
        ctx.strokeStyle = '#ff2e63';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-26, -15);
        ctx.lineTo(-7, -6);
        ctx.moveTo(26, -15);
        ctx.lineTo(7, -6);
        ctx.stroke();

        // Orbiting glitch hazards when grumpy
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

      // Update & draw floating FX particles (hearts, coins, gems, laugh text)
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
          ctx.fillStyle = '#a3e635';
          ctx.font = 'bold 14px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(fx.label, fx.x, fx.y);
        }
        ctx.restore();
        nextFx.push(fx);
      }
      particlesRef.current = nextFx;

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const triggerPetReaction = useCallback(
    (stageX = STAGE_W * 0.5, stageY = STAGE_H * 0.45) => {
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
    [onEarnCompanionCoins, spawnFx, speakText]
  );

  const triggerTickleReaction = useCallback(
    (stageX = STAGE_W * 0.5, stageY = STAGE_H * 0.52) => {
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
    [onEarnCompanionCoins, spawnFx, speakText]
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

    // Gentle stroke over Junior ASSF pets him
    if (dragStrokeDistRef.current > 46) {
      dragStrokeDistRef.current = 0;
      triggerPetReaction(x, y);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasTap = isDraggingPetRef.current && dragStrokeDistRef.current < 18;
    isDraggingPetRef.current = false;
    lastDragPosRef.current = null;
    if (wasTap) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * STAGE_W;
      const y = ((e.clientY - rect.top) / rect.height) * STAGE_H;
      triggerTickleReaction(x, y);
    }
  };

  const handleSelectExpression = (nextMood: JuniorExpression) => {
    setExpression(nextMood);
    if (nextMood === 'angry') {
      sound.playJuniorGrumble();
      animStateRef.current.jiggleAmp = 7;
      animStateRef.current.jiggleTimer = 0.55;
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'glitch', 3);
      const line = 'Hmph! Who touched my spare cookies?! Tell me right now!';
      setStatusBubble(line);
      speakText(line, 'angry');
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
    } else if (nextMood === 'thinking') {
      sound.playFlashTick();
      spawnFx(STAGE_W * 0.5, STAGE_H * 0.42, 'cyan', 3);
      setStatusBubble('Hmm... scanning best advice for you!');
    } else {
      sound.playOtaSuccess();
      setStatusBubble('Ready to chat, give advice, or play!');
    }
  };

  const sendCompanionMessage = useCallback(
    async (rawText: string, actionType: 'chat' | 'advice' | 'laugh' = 'chat') => {
      const trimmed = rawText.trim();
      if (!trimmed || isThinkingReply) return;

      const userTurn: ChatTurn = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setMessages((prev) => [...prev.slice(-10), userTurn]);
      setChatInput('');
      setExpression('thinking');
      setIsThinkingReply(true);

      let replyText = '';
      let replyMood: JuniorExpression = actionType === 'laugh' ? 'laughing' : 'happy';
      let shouldLaugh = actionType === 'laugh';

      try {
        const resp = await fetch('/api/assf/junior-companion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            mood: expressionRef.current,
            actionType,
            history: messages.slice(-6),
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          replyText = data.reply;
          replyMood = data.expression || replyMood;
          shouldLaugh = Boolean(data.shouldLaugh);
        }
      } catch {
        // Offline / fallback handled below cleanly
      }

      if (!replyText) {
        if (actionType === 'laugh' || /\b(joke|laugh|funny|haha)\b/i.test(trimmed)) {
          replyText = OFFLINE_JOKES_POOL[Math.floor(Math.random() * OFFLINE_JOKES_POOL.length)];
          replyMood = 'laughing';
          shouldLaugh = true;
        } else if (actionType === 'advice' || /\b(advice|help|tip|sad|stress|tired)\b/i.test(trimmed)) {
          replyText = OFFLINE_ADVICE_POOL[Math.floor(Math.random() * OFFLINE_ADVICE_POOL.length)];
          replyMood = 'thinking';
        } else if (/\b(angry|mad|annoy)\b/i.test(trimmed)) {
          replyText = 'Grrr! Okay fine, I am doing my serious angry face! Pet me to calm down!';
          replyMood = 'angry';
        } else {
          replyText =
            'Haha! Love chatting with you! Ask me for life advice, tell a joke, or tap my screen to tickle me!';
          replyMood = 'happy';
        }
      }

      if (shouldLaugh || replyMood === 'laughing') {
        sound.playJuniorLaugh();
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'text', 1, 'HAHA!');
        spawnFx(STAGE_W * 0.5, STAGE_H * 0.4, 'gold', 3);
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
      speakText(replyText, replyMood);
      setIsThinkingReply(false);
    },
    [isThinkingReply, messages, onEarnCompanionCoins, spawnFx, speakText]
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
      setStatusBubble('Browser voice mic not available here—type below and Junior ASSF will still speak aloud!');
      return;
    }

    try {
      const rec = new SpeechRecognitionAPI();
      rec.lang = 'en-US';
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
      setStatusBubble('Listening... speak to Junior ASSF!');
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Companion Header Bar */}
      <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-base font-black tracking-wide text-lime-400">
            JUNIOR ASSF
          </span>
          <span className="text-xs text-slate-400">
            Interactive AI Companion · Tap to tickle · Drag to pet · Audio chat
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
          <span className="text-pink-300 flex items-center gap-1">
            <Heart className="w-3.5 h-3.5 text-pink-400 shrink-0" />
            <span>Affection {affection}%</span>
          </span>
          <span className="text-lime-300 flex items-center gap-1">
            <Smile className="w-3.5 h-3.5 text-lime-400 shrink-0" />
            <span>Happy {happiness}%</span>
          </span>
          <span className="text-amber-300 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{currentCoins}/{MAX_COIN_LIMIT}</span>
          </span>
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className={`px-2.5 py-1 rounded-md border flex items-center gap-1 transition-colors ${
              voiceEnabled
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{voiceEnabled ? 'Audio ON' : 'Muted'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Touch / Pet / Tickle Canvas */}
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
          className="w-full h-auto block touch-none cursor-pointer select-none"
        />

        {/* Speech / Reaction Bubble Overlay */}
        <div className="px-4 py-2.5 bg-slate-950/90 border-t border-b border-slate-800 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-100 leading-snug">
            <span className="font-bold text-lime-400 mr-1.5">Junior ASSF:</span>
            {isThinkingReply ? 'Thinking up a clever reply...' : statusBubble}
          </p>
          <span className="text-[11px] font-mono text-cyan-300 shrink-0 capitalize">
            Face: {expression}
          </span>
        </div>
      </div>

      {/* Expressions + Interactive Role-Play Controls */}
      <div className="p-4 space-y-3 bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => triggerPetReaction(STAGE_W * 0.5, STAGE_H * 0.45)}
            className="px-3 py-1.5 rounded-lg bg-pink-500/20 hover:bg-pink-500/30 border border-pink-400/50 text-pink-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Heart className="w-3.5 h-3.5" />
            <span>Pet Him (+3 Coins)</span>
          </button>

          <button
            type="button"
            onClick={() => triggerTickleReaction(STAGE_W * 0.5, STAGE_H * 0.5)}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tickle Tap (+2 Coins)</span>
          </button>

          <button
            type="button"
            onClick={() => sendCompanionMessage('Give me helpful, uplifting advice for today!', 'advice')}
            className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Give Advice</span>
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
              { id: 'angry', label: 'Angry Face' },
            ] as { id: JuniorExpression; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectExpression(item.id)}
              className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap flex items-center gap-1 ${
                expression === item.id
                  ? item.id === 'angry'
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200 font-semibold'
                    : 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {item.id === 'angry' && <Flame className="w-3 h-3 text-rose-400" />}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Mini Conversation History */}
        <div className="max-h-28 overflow-y-auto space-y-1.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
          {messages.slice(-4).map((m) => (
            <div key={m.id} className="leading-snug">
              <span
                className={
                  m.role === 'junior' ? 'font-semibold text-lime-400 mr-1.5' : 'font-semibold text-cyan-300 mr-1.5'
                }
              >
                {m.role === 'junior' ? 'Junior ASSF:' : 'You:'}
              </span>
              <span className="text-slate-200">{m.text}</span>
            </div>
          ))}
        </div>

        {/* Audio Voice Mic + Text Chat Input */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleVoiceMic}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isListening
                ? 'bg-rose-500 text-white border-rose-400'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-cyan-300'
            }`}
          >
            {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isListening ? 'Stop Mic' : 'Audio Chat'}</span>
          </button>

          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') sendCompanionMessage(chatInput, 'chat');
            }}
            placeholder="Talk to Junior ASSF for advice, jokes, or role-play..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />

          <button
            type="button"
            disabled={!chatInput.trim() || isThinkingReply}
            onClick={() => sendCompanionMessage(chatInput, 'chat')}
            className="px-3.5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </div>
      </div>
    </div>
  );
};
