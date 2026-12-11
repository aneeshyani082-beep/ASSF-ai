import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Search,
  Sparkles,
  BookOpen,
  Code2,
  Sigma,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Plus,
  Trash2,
  MessageSquare,
  Clapperboard,
  Network,
  RefreshCw,
} from 'lucide-react';
import { KnowledgeItem } from '../types/edge';
import {
  DEEP_ACCURACY_TOPICS,
  searchKnowledgeAtlas,
  type DeepKnowledgeTopic,
} from '../utils/deepAccuracyKnowledge';
import { sound } from '../services/soundEffects';

interface KnowledgeVaultStudioProps {
  knowledge: KnowledgeItem[];
  isAirGapped: boolean;
  currentVersion: string;
  onAddKnowledge: (item: KnowledgeItem) => void;
  onRemoveKnowledge: (id: string) => void;
  onAskInConsole: (promptText: string) => void;
  onCreateExplainerVideo: (promptText: string) => void;
}

const DOMAIN_CATEGORIES = [
  'All',
  'Algorithms',
  'System Design',
  'Databases',
  'AI & Robotics',
  'Security',
  'Physics',
  'Math',
  'Chemistry',
  'Biology & Medicine',
  'Hardware & Silicon',
  'Python & Code',
  'On-Chip Rules',
] as const;

const CATEGORY_COLORS: Record<string, string> = {
  Algorithms: '#22d3ee',
  'System Design': '#38bdf8',
  Databases: '#34d399',
  'AI & Robotics': '#a78bfa',
  Security: '#fb7185',
  Physics: '#fbbf24',
  Math: '#facc15',
  Chemistry: '#2dd4bf',
  'Biology & Medicine': '#4ade80',
  'Hardware & Silicon': '#818cf8',
  'Python & Code': '#60a5fa',
  'On-Chip Rules': '#f472b6',
};

interface SynthesizedNodePreview {
  title: string;
  category: string;
  triggerPattern: string;
  intent: string;
  summary: string;
  responseTemplate: string;
  formulas: string[];
  codeExample?: string;
  quiz?: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

function buildOfflineSynthesizedNode(topicOrNotes: string, preferredCategory?: string): SynthesizedNodePreview {
  const clean = topicOrNotes.trim();
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const firstLine = (lines[0] || clean).slice(0, 64);
  const words = clean
    .toLowerCase()
    .replace(/[^a-z0-9+\s_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const uniqueTokens = Array.from(new Set(words)).slice(0, 5);
  const triggerPattern = uniqueTokens.length > 0 ? uniqueTokens.join('|') : firstLine.toLowerCase();

  let detectedCategory = preferredCategory && preferredCategory !== 'All' ? preferredCategory : 'Engineering';
  if (!preferredCategory || preferredCategory === 'All') {
    if (/\b(python|code|function|class|async|algorithm|binary|sort|graph|tree|dp)\b/i.test(clean)) {
      detectedCategory = 'Python & Code';
    } else if (/\b(matrix|calculus|integral|derivative|theorem|probability|bayes)\b/i.test(clean)) {
      detectedCategory = 'Math';
    } else if (/\b(physics|quantum|relativity|energy|force|thermo|entropy|ohm|voltage)\b/i.test(clean)) {
      detectedCategory = 'Physics';
    } else if (/\b(neural|transformer|attention|lora|diffusion|robot|pid|slam)\b/i.test(clean)) {
      detectedCategory = 'AI & Robotics';
    } else if (/\b(sql|database|index|acid|btree|redis|cache|sharding|consensus|raft)\b/i.test(clean)) {
      detectedCategory = 'Databases';
    } else if (/\b(dna|rna|crispr|cell|atp|neuron|protein|enzyme)\b/i.test(clean)) {
      detectedCategory = 'Biology & Medicine';
    } else if (/\b(esp32|stm32|uart|spi|i2c|pwm|mosfet|fpga|cpu|gpu)\b/i.test(clean)) {
      detectedCategory = 'Hardware & Silicon';
    }
  }

  const summary =
    lines.length > 1
      ? `${firstLine} — ${lines.slice(1).join(' ').slice(0, 140)}`
      : `Synthesized on-chip knowledge rule covering ${firstLine}.`;

  return {
    title: firstLine,
    category: detectedCategory,
    triggerPattern,
    intent: 'USER_SYNTHESIZED_KNOWLEDGE',
    summary,
    responseTemplate: `${firstLine}\n\nKey Takeaways:\n• Core Principle: ${clean.slice(0, 320)}\n• Trigger Tokens: ${triggerPattern.replace(/\|/g, ', ')}\n• Stored cleanly inside your local ASSF chip knowledge bank.`,
    formulas: uniqueTokens.length >= 2 ? [`Key Concepts: ${uniqueTokens.slice(0, 4).join(' · ')}`] : [],
    quiz: {
      question: `Which concept set directly triggers "${firstLine.slice(0, 40)}" in your Knowledge Vault?`,
      options: [
        uniqueTokens.slice(0, 3).join(', ') || firstLine.slice(0, 32),
        'Unrelated legacy DMA register',
        'Static screen buffer padding',
        'Random idle polling loop',
      ],
      correctIndex: 0,
      explanation: `ASSF indexes "${triggerPattern}" so queries mentioning these concepts retrieve your rule in sub-millisecond latency.`,
    },
  };
}

function mapCategoryToKnowledgeBank(cat: string): KnowledgeItem['category'] {
  if (cat === 'Python & Code') return 'Python';
  if (cat === 'AI & Robotics') return 'Robotics';
  if (cat === 'Hardware & Silicon') return 'Engineering';
  if (cat === 'Physics' || cat === 'Chemistry' || cat === 'Math') return 'Science';
  if (cat === 'Biology & Medicine') return 'Medical';
  if (cat === 'Industrial' || cat === 'Agri' || cat === 'Java' || cat === 'C++' || cat === 'Coding' || cat === 'World' || cat === 'Engineering' || cat === 'Science' || cat === 'B.Tech' || cat === 'General') {
    return cat as KnowledgeItem['category'];
  }
  return 'Custom';
}

export const KnowledgeVaultStudio: React.FC<KnowledgeVaultStudioProps> = ({
  knowledge,
  isAirGapped,
  currentVersion,
  onAddKnowledge,
  onRemoveKnowledge,
  onAskInConsole,
  onCreateExplainerVideo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(DEEP_ACCURACY_TOPICS[0]?.id || '');
  const [selectedCustomRuleId, setSelectedCustomRuleId] = useState<string | null>(null);

  // Interactive Quiz State
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);
  const [masteredQuizIds, setMasteredQuizIds] = useState<string[]>([]);

  // Copy feedback
  const [copiedBlock, setCopiedBlock] = useState<'formula' | 'code' | null>(null);

  // AI Knowledge Synthesizer State
  const [synthInput, setSynthInput] = useState('');
  const [synthCategoryHint, setSynthCategoryHint] = useState('All');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthesizedPreview, setSynthesizedPreview] = useState<SynthesizedNodePreview | null>(null);
  const [synthNotice, setSynthNotice] = useState<string | null>(null);

  // Interactive Neural Knowledge Graph Canvas
  const graphCanvasRef = useRef<HTMLCanvasElement>(null);
  const graphNodesPosRef = useRef<Array<{ id: string; label: string; x: number; y: number; r: number }>>([]);

  // Filtered Atlas Topics using semantic search
  const filteredAtlasTopics = useMemo(() => {
    if (activeCategory === 'On-Chip Rules') return [];
    const trimmed = searchQuery.trim();
    const baseList: DeepKnowledgeTopic[] = trimmed
      ? searchKnowledgeAtlas(trimmed, 26).map((hit) => hit.topic)
      : DEEP_ACCURACY_TOPICS;

    if (activeCategory === 'All') return baseList;
    return baseList.filter((t) => t.category === activeCategory);
  }, [searchQuery, activeCategory]);

  // Filtered On-Chip Knowledge Rules
  const filteredOnChipRules = useMemo(() => {
    if (activeCategory !== 'All' && activeCategory !== 'On-Chip Rules') return [];
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...knowledge].reverse(); // newest/custom first
    if (!q) return sorted.slice(0, 40);
    return sorted
      .filter(
        (item) =>
          item.triggerPattern.toLowerCase().includes(q) ||
          item.intent.toLowerCase().includes(q) ||
          item.responseTemplate.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [knowledge, searchQuery, activeCategory]);

  const selectedTopic = useMemo(
    () =>
      DEEP_ACCURACY_TOPICS.find((t) => t.id === selectedTopicId) ||
      filteredAtlasTopics[0] ||
      DEEP_ACCURACY_TOPICS[0],
    [selectedTopicId, filteredAtlasTopics]
  );

  const selectedCustomRule = useMemo(
    () => (selectedCustomRuleId ? knowledge.find((k) => k.id === selectedCustomRuleId) || null : null),
    [selectedCustomRuleId, knowledge]
  );

  const relatedTopics = useMemo(() => {
    if (!selectedTopic) return [];
    return selectedTopic.relatedIds
      .map((id) => DEEP_ACCURACY_TOPICS.find((t) => t.id === id))
      .filter((t): t is DeepKnowledgeTopic => Boolean(t));
  }, [selectedTopic]);

  const handleSelectTopic = (id: string) => {
    sound.playFlashTick();
    setSelectedCustomRuleId(null);
    setSelectedTopicId(id);
    setQuizChoice(null);
    setQuizSubmitted(false);
  };

  const handleSelectCustomRule = (id: string) => {
    sound.playFlashTick();
    setSelectedCustomRuleId(id);
    setQuizChoice(null);
    setQuizSubmitted(false);
  };

  // Draw Neural Knowledge Graph on Canvas whenever active node changes
  useEffect(() => {
    const canvas = graphCanvasRef.current;
    if (!canvas || !selectedTopic) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle blueprint grid background
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const cx = w / 2;
    const cy = h / 2;
    const accent = CATEGORY_COLORS[selectedTopic.category] || '#22d3ee';

    // Gather up to 6 neighbor nodes (relatedIds + same-category fallback)
    const neighborsMap = new Map<string, DeepKnowledgeTopic>();
    selectedTopic.relatedIds.forEach((rid) => {
      const found = DEEP_ACCURACY_TOPICS.find((t) => t.id === rid);
      if (found && found.id !== selectedTopic.id) neighborsMap.set(found.id, found);
    });
    if (neighborsMap.size < 4) {
      for (const candidate of DEEP_ACCURACY_TOPICS) {
        if (candidate.id !== selectedTopic.id && !neighborsMap.has(candidate.id)) {
          if (candidate.category === selectedTopic.category || neighborsMap.size < 5) {
            neighborsMap.set(candidate.id, candidate);
          }
        }
        if (neighborsMap.size >= 5) break;
      }
    }
    const neighbors = Array.from(neighborsMap.values());

    const positioned: Array<{
      id: string;
      label: string;
      category: string;
      x: number;
      y: number;
      r: number;
      isCenter: boolean;
    }> = [
      {
        id: selectedTopic.id,
        label: selectedTopic.title,
        category: selectedTopic.category,
        x: cx,
        y: cy,
        r: 22,
        isCenter: true,
      },
    ];

    const orbitRx = w * 0.34;
    const orbitRy = h * 0.33;
    neighbors.forEach((n, idx) => {
      const ang = (idx / Math.max(1, neighbors.length)) * Math.PI * 2 - Math.PI / 2;
      positioned.push({
        id: n.id,
        label: n.title,
        category: n.category,
        x: cx + Math.cos(ang) * orbitRx,
        y: cy + Math.sin(ang) * orbitRy,
        r: 14,
        isCenter: false,
      });
    });

    graphNodesPosRef.current = positioned.map((p) => ({
      id: p.id,
      label: p.label,
      x: p.x,
      y: p.y,
      r: p.r,
    }));

    // Draw edges from center to neighbors + cross-links if any neighbor links to another
    for (let i = 1; i < positioned.length; i++) {
      const node = positioned[i];
      const nColor = CATEGORY_COLORS[node.category] || '#38bdf8';
      const grad = ctx.createLinearGradient(cx, cy, node.x, node.y);
      grad.addColorStop(0, accent);
      grad.addColorStop(1, nColor);
      ctx.strokeStyle = grad;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(node.x, node.y);
      ctx.stroke();

      // Draw domain pulse midpoint dot
      const mx = (cx + node.x) / 2;
      const my = (cy + node.y) / 2;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = nColor;
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Draw nodes & crisp labels
    positioned.forEach((node) => {
      const nodeColor = CATEGORY_COLORS[node.category] || '#22d3ee';
      if (node.isCenter) {
        const glow = ctx.createRadialGradient(node.x, node.y, 4, node.x, node.y, 42);
        glow.addColorStop(0, `${nodeColor}55`);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = node.isCenter ? '#0f172a' : '#0b1220';
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = nodeColor;
      ctx.lineWidth = node.isCenter ? 2.5 : 1.5;
      ctx.stroke();

      ctx.fillStyle = nodeColor;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.isCenter ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Label below or above node
      const shortTitle = node.label.length > 24 ? `${node.label.slice(0, 22)}…` : node.label;
      ctx.font = node.isCenter ? '600 11px ui-monospace, SFMono-Regular, monospace' : '500 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      const labelY = node.isCenter ? node.y + node.r + 15 : node.y + node.r + 13;

      const textW = ctx.measureText(shortTitle).width;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(node.x - textW / 2 - 4, labelY - 10, textW + 8, 13);

      ctx.fillStyle = node.isCenter ? '#f8fafc' : '#cbd5e1';
      ctx.fillText(shortTitle, node.x, labelY);
    });
  }, [selectedTopic]);

  const handleGraphClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = graphCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;

    for (const node of graphNodesPosRef.current) {
      const dist = Math.hypot(clickX - node.x, clickY - node.y);
      if (dist <= node.r + 14) {
        if (node.id !== selectedTopicId) {
          handleSelectTopic(node.id);
        }
        break;
      }
    }
  };

  const handleCopyText = async (text: string, which: 'formula' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBlock(which);
      sound.playFlashTick();
      setTimeout(() => setCopiedBlock(null), 1800);
    } catch {
      // Ignore clipboard permission denials
    }
  };

  const handleSynthesizeKnowledge = async () => {
    const raw = synthInput.trim();
    if (!raw || isSynthesizing) return;
    setIsSynthesizing(true);
    setSynthNotice(null);
    sound.playFlashTick();

    try {
      if (!isAirGapped) {
        const res = await fetch('/api/assf/knowledge/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topicOrNotes: raw,
            category: synthCategoryHint === 'All' ? undefined : synthCategoryHint,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.node?.title && data?.node?.responseTemplate) {
            setSynthesizedPreview(data.node);
            sound.playOtaSuccess();
            return;
          }
        }
      }

      const offlineNode = buildOfflineSynthesizedNode(raw, synthCategoryHint);
      setSynthesizedPreview(offlineNode);
      sound.playOtaSuccess();
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleSaveSynthesizedToChip = () => {
    if (!synthesizedPreview) return;
    const newId = `vault-${Date.now()}`;
    const fullTemplate = [
      synthesizedPreview.responseTemplate,
      synthesizedPreview.formulas?.length
        ? `\nKey Formulas:\n• ${synthesizedPreview.formulas.join('\n• ')}`
        : '',
      synthesizedPreview.codeExample ? `\n\`\`\`\n${synthesizedPreview.codeExample}\n\`\`\`` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const item: KnowledgeItem = {
      id: newId,
      triggerPattern: synthesizedPreview.triggerPattern,
      intent: synthesizedPreview.intent || 'USER_SYNTHESIZED_KNOWLEDGE',
      responseTemplate: fullTemplate,
      category: mapCategoryToKnowledgeBank(synthesizedPreview.category),
      addedInVersion: currentVersion,
    };

    onAddKnowledge(item);
    sound.playOtaSuccess();
    setSynthNotice(`Saved "${synthesizedPreview.title}" directly to ASSF on-chip Knowledge Bank.`);
    setSelectedCustomRuleId(newId);
    setSynthesizedPreview(null);
    setSynthInput('');
    setTimeout(() => setSynthNotice(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Header & Semantic Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <Brain className="w-5 h-5 text-cyan-400 shrink-0" />
              <h1 className="text-lg font-bold text-white tracking-tight">
                ASSF Semantic Knowledge Vault
              </h1>
            </div>
            <p className="text-xs text-slate-400">
              {DEEP_ACCURACY_TOPICS.length} deep multi-domain reference nodes +{' '}
              <span className="font-mono tabular-nums text-cyan-300">{knowledge.length}</span> on-chip inference rules with interactive graph &amp; active-recall quizzes.
            </p>
          </div>

          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Semantic search (e.g., Dijkstra, RAFT, MOSFET, PCR, Bayes)..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Clean Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {DOMAIN_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  sound.playFlashTick();
                  setActiveCategory(cat);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  active
                    ? 'bg-cyan-400 text-slate-950 border-cyan-300 font-semibold'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace: Left Explorer & Neural Graph + Right Deep Inspector & AI Synthesizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Cols: Neural Graph + Topic & Rule Index */}
        <div className="lg:col-span-5 space-y-5">
          {/* Interactive Neural Knowledge Graph Canvas */}
          {!selectedCustomRule && selectedTopic && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Network className="w-4 h-4 text-cyan-400" />
                  <span>Neural Concept Map</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  Tap any connected node to jump
                </span>
              </div>
              <div className="p-2 bg-slate-950">
                <canvas
                  ref={graphCanvasRef}
                  width={480}
                  height={250}
                  onClick={handleGraphClick}
                  className="w-full h-auto rounded-lg border border-slate-800 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Deep Knowledge Topic List */}
          {activeCategory !== 'On-Chip Rules' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Verified Concept Atlas</span>
                </span>
                <span className="font-mono tabular-nums text-slate-400">
                  {filteredAtlasTopics.length} topics
                </span>
              </div>
              <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-800/70">
                {filteredAtlasTopics.length === 0 ? (
                  <div className="p-4 text-xs text-slate-400">
                    No atlas concepts match "{searchQuery}". Try generating a new node with the AI Synthesizer below!
                  </div>
                ) : (
                  filteredAtlasTopics.map((topic) => {
                    const isSelected = !selectedCustomRule && selectedTopic?.id === topic.id;
                    const mastered = masteredQuizIds.includes(topic.id);
                    const dotColor = CATEGORY_COLORS[topic.category] || '#22d3ee';
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => handleSelectTopic(topic.id)}
                        className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-3 ${
                          isSelected
                            ? 'bg-cyan-950/40 border-l-2 border-cyan-400'
                            : 'hover:bg-slate-950/60'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span>{topic.category}</span>
                            {mastered && (
                              <span className="text-emerald-400 font-semibold">· Quiz Mastered</span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-white truncate">
                            {topic.title}
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-1">{topic.summary}</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-1" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* On-Chip Knowledge Rules List */}
          {(activeCategory === 'All' || activeCategory === 'On-Chip Rules') && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">On-Chip Fast Rules</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {filteredOnChipRules.length} shown
                </span>
              </div>
              <div className="max-h-[240px] overflow-y-auto divide-y divide-slate-800/70">
                {filteredOnChipRules.map((rule) => {
                  const isSel = selectedCustomRule?.id === rule.id;
                  const canDelete = rule.id.startsWith('vault-') || rule.category === 'Custom';
                  return (
                    <div
                      key={rule.id}
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                        isSel ? 'bg-cyan-950/40' : 'hover:bg-slate-950/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectCustomRule(rule.id)}
                        className="flex-1 min-w-0 text-left space-y-0.5"
                      >
                        <div className="text-[11px] font-mono text-cyan-300 truncate">
                          {rule.triggerPattern.replace(/\|/g, ' · ')}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {rule.category} · {rule.addedInVersion}
                        </div>
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedCustomRuleId === rule.id) setSelectedCustomRuleId(null);
                            onRemoveKnowledge(rule.id);
                            sound.playFlashTick();
                          }}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-950 shrink-0"
                          title="Delete custom knowledge rule"
                          aria-label="Delete knowledge rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right 7 Cols: Deep Concept Inspector + AI Synthesizer */}
        <div className="lg:col-span-7 space-y-5">
          {/* Active Concept or Custom Rule Reader */}
          {selectedCustomRule ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-cyan-300">
                    On-Chip Rule · {selectedCustomRule.category} · {selectedCustomRule.addedInVersion}
                  </div>
                  <h2 className="text-base font-bold text-white break-words">
                    {selectedCustomRule.triggerPattern.replace(/\|/g, ' · ')}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onAskInConsole(`Explain in deep detail with examples: ${selectedCustomRule.triggerPattern.split('|')[0]}`)
                    }
                    className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Ask ASSF AI Deeper</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateExplainerVideo(
                        `Create an educational explainer film about ${selectedCustomRule.triggerPattern.split('|')[0]}`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-violet-400 text-violet-200 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Clapperboard className="w-3.5 h-3.5 text-violet-400" />
                    <span>Explainer Video</span>
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
                {selectedCustomRule.responseTemplate}
              </div>
            </div>
          ) : selectedTopic ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
              {/* Inspector Header + Cross-App Bridges */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                    <span
                      className="font-semibold"
                      style={{ color: CATEGORY_COLORS[selectedTopic.category] || '#22d3ee' }}
                    >
                      {selectedTopic.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Verified Reference Node</span>
                  </div>
                  <h2 className="text-lg font-bold text-white">{selectedTopic.title}</h2>
                  <p className="text-xs text-slate-300">{selectedTopic.summary}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onAskInConsole(
                        `Go deeper on "${selectedTopic.title}": explain advanced nuances, trade-offs, and a real-world engineering scenario.`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Ask ASSF AI</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateExplainerVideo(
                        `Visual educational documentary explaining ${selectedTopic.title}: ${selectedTopic.summary}`
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-violet-400 text-violet-200 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Clapperboard className="w-3.5 h-3.5 text-violet-400" />
                    <span>Make Video</span>
                  </button>
                </div>
              </div>

              {/* Formulas Strip */}
              {selectedTopic.formulas && selectedTopic.formulas.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                      <Sigma className="w-3.5 h-3.5" />
                      <span>Key Equations &amp; Invariants</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(selectedTopic.formulas!.join('\n'), 'formula')}
                      className="text-[11px] text-slate-400 hover:text-cyan-300 flex items-center gap-1"
                    >
                      {copiedBlock === 'formula' ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedBlock === 'formula' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="space-y-1 font-mono text-xs text-slate-200">
                    {selectedTopic.formulas.map((f, idx) => (
                      <div key={idx} className="px-2.5 py-1.5 rounded bg-slate-900 border border-slate-800/80">
                        {f}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Deep Technical Breakdown */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
                {selectedTopic.answer}
              </div>

              {/* Executable / Reference Code Example */}
              {selectedTopic.codeExample && (
                <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5" />
                      <span>Reference Implementation</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(selectedTopic.codeExample!, 'code')}
                      className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
                    >
                      {copiedBlock === 'code' ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedBlock === 'code' ? 'Copied Code' : 'Copy Code'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 text-[11px] font-mono text-emerald-200 overflow-x-auto leading-relaxed">
                    {selectedTopic.codeExample}
                  </pre>
                </div>
              )}

              {/* Related Concept Links */}
              {relatedTopics.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-mono text-slate-400">Connected Topics:</span>
                  {relatedTopics.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => handleSelectTopic(rel.id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-cyan-400 text-xs text-cyan-300 transition-colors"
                    >
                      {rel.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Interactive Active-Recall Knowledge Quiz */}
              {selectedTopic.quiz && (
                <div className="p-4 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Active Recall Check
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      Test your understanding
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 font-medium">{selectedTopic.quiz.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedTopic.quiz.options.map((opt, idx) => {
                      const chosen = quizChoice === idx;
                      const isCorrect = idx === selectedTopic.quiz!.correctIndex;
                      let btnClass = 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700';
                      if (quizSubmitted) {
                        if (isCorrect) {
                          btnClass = 'bg-emerald-950/60 border-emerald-400 text-emerald-200 font-semibold';
                        } else if (chosen) {
                          btnClass = 'bg-rose-950/60 border-rose-400 text-rose-200';
                        }
                      } else if (chosen) {
                        btnClass = 'bg-cyan-950/60 border-cyan-400 text-white font-semibold';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() => {
                            sound.playFlashTick();
                            setQuizChoice(idx);
                          }}
                          className={`px-3 py-2 rounded-lg border text-left text-xs transition-colors ${btnClass}`}
                        >
                          <span className="font-mono text-slate-400 mr-1.5">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  {!quizSubmitted ? (
                    <button
                      type="button"
                      disabled={quizChoice === null}
                      onClick={() => {
                        setQuizSubmitted(true);
                        if (quizChoice === selectedTopic.quiz!.correctIndex) {
                          sound.playOtaSuccess();
                          setMasteredQuizIds((prev) =>
                            prev.includes(selectedTopic.id) ? prev : [...prev, selectedTopic.id]
                          );
                        } else {
                          sound.playAlarmTone();
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold text-xs"
                    >
                      Verify Answer
                    </button>
                  ) : (
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 text-xs flex items-start gap-2">
                      {quizChoice === selectedTopic.quiz.correctIndex ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1">
                        <div className="font-semibold text-white">
                          {quizChoice === selectedTopic.quiz.correctIndex
                            ? 'Verified Correct'
                            : 'Review Concept'}
                        </div>
                        <p className="text-slate-300 leading-relaxed">{selectedTopic.quiz.explanation}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}

          {/* AI Knowledge Synthesizer & On-Chip Rule Creator */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>AI Knowledge Synthesizer &amp; Note Distiller</span>
                </div>
                <p className="text-xs text-slate-400">
                  Enter any topic or paste raw notes — ASSF compiles structured equations, code &amp; quiz cards and stores them inside your local chip knowledge bank.
                </p>
              </div>
              <select
                value={synthCategoryHint}
                onChange={(e) => setSynthCategoryHint(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
                aria-label="Target knowledge domain"
              >
                {DOMAIN_CATEGORIES.filter((c) => c !== 'On-Chip Rules').map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'Auto-Detect Domain' : c}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={3}
              value={synthInput}
              onChange={(e) => setSynthInput(e.target.value)}
              placeholder='e.g., "Kalman Filter state prediction & covariance update" or paste study notes...'
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  'Kalman Filter sensor fusion',
                  'WebRTC ICE & STUN/TURN handshake',
                  'Gradient Descent with Adam optimizer',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setSynthInput(sample)}
                    className="px-2.5 py-1 rounded bg-slate-950 border border-slate-800 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-300"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isSynthesizing || !synthInput.trim()}
                onClick={handleSynthesizeKnowledge}
                className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {isSynthesizing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isSynthesizing ? 'Synthesizing...' : 'Synthesize Knowledge Node'}</span>
              </button>
            </div>

            {synthNotice && (
              <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200">
                {synthNotice}
              </div>
            )}

            {synthesizedPreview && (
              <div className="p-4 rounded-xl bg-slate-950 border border-cyan-500/50 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] text-cyan-300">
                      Preview · {synthesizedPreview.category} · Triggers: {synthesizedPreview.triggerPattern}
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5">{synthesizedPreview.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveSynthesizedToChip}
                    className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save to Chip Vault</span>
                  </button>
                </div>

                <div className="text-slate-200 whitespace-pre-wrap font-mono leading-relaxed">
                  {synthesizedPreview.responseTemplate}
                </div>

                {synthesizedPreview.formulas && synthesizedPreview.formulas.length > 0 && (
                  <div className="text-amber-300 font-mono text-[11px]">
                    Formulas: {synthesizedPreview.formulas.join(' · ')}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
