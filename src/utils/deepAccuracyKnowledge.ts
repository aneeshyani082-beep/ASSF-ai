// High-Precision Knowledge Atlas, Semantic Retrieval & Deterministic Math Verification Engine
// Shared cleanly by Server-Side Gemini Context Pre-Verification, Knowledge Vault UI, and Offline Edge Engine

export interface VerifiedMathFact {
  expression: string;
  result: string;
}

export interface KnowledgeQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DeepKnowledgeTopic {
  id: string;
  title: string;
  category: string;
  keywords: string[];
  minScore: number;
  summary: string;
  answer: string;
  formulas?: string[];
  codeExample?: string;
  relatedIds: string[];
  quiz?: KnowledgeQuizItem;
}

function safeEvalArithmetic(rawExpr: string): number | null {
  try {
    const cleaned = rawExpr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/\^/g, '**')
      .replace(/\bpi\b/gi, 'Math.PI')
      .replace(/\be\b/gi, 'Math.E')
      .replace(
        /\b(sqrt|abs|round|floor|ceil|sin|cos|tan|log10|log|exp|pow|min|max)\b/gi,
        (m) => `Math.${m.toLowerCase()}`
      )
      .trim();

    if (!cleaned || cleaned.length > 180) return null;
    const stripped = cleaned.replace(/Math\.[a-z0-9]+/gi, '');
    if (!/^[0-9+\-*/().%,\s*]+$/.test(stripped)) return null;
    if (!/[0-9]/.test(stripped)) return null;

    const val = Function(`"use strict"; return (${cleaned});`)();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

function formatNumberPrecision(val: number): string {
  if (Number.isInteger(val)) return String(val);
  return Number(val.toFixed(6)).toString();
}

export function extractAndVerifyInlineMath(prompt: string): VerifiedMathFact[] {
  const results: VerifiedMathFact[] = [];
  const seen = new Set<string>();

  const pctRegex = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(-?\d+(?:\.\d+)?)/gi;
  let pctMatch: RegExpExecArray | null;
  while ((pctMatch = pctRegex.exec(prompt)) !== null && results.length < 5) {
    const pct = parseFloat(pctMatch[1]);
    const base = parseFloat(pctMatch[2]);
    if (Number.isFinite(pct) && Number.isFinite(base)) {
      const val = (pct / 100) * base;
      const expr = `${pct}% of ${base}`;
      if (!seen.has(expr)) {
        seen.add(expr);
        results.push({ expression: expr, result: formatNumberPrecision(val) });
      }
    }
  }

  const exprRegex =
    /(?:sqrt|sin|cos|tan|log10|log|abs|exp|pow)?\s*\(?\s*-?\d+(?:\.\d+)?(?:\s*(?:[+\-*/^×÷−]|\*\*)\s*\(?\s*(?:sqrt|sin|cos|tan|log10|log|abs|exp|pow)?\s*-?\d+(?:\.\d+)?\s*\)?)+\s*\)?/gi;
  let exprMatch: RegExpExecArray | null;
  while ((exprMatch = exprRegex.exec(prompt)) !== null && results.length < 5) {
    const candidate = exprMatch[0].trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(candidate)) continue;
    if (/^\d+-\d+$/.test(candidate) && candidate.length <= 6) continue;
    if (!/[+\-*/^×÷−]/.test(candidate)) continue;

    const val = safeEvalArithmetic(candidate);
    if (val !== null && !seen.has(candidate)) {
      seen.add(candidate);
      results.push({ expression: candidate, result: formatNumberPrecision(val) });
    }
  }

  return results;
}

export const DEEP_ACCURACY_TOPICS: DeepKnowledgeTopic[] = [
  {
    id: 'algo-binary-search',
    title: 'Binary Search & Monotonic Bounds',
    category: 'Algorithms',
    keywords: ['binary search', 'loop invariant', 'lower bound', 'upper bound', 'bisect', 'bsearch', 'sorted array'],
    minScore: 1,
    summary: 'Logarithmic divide-and-conquer search over sorted domains or monotonic predicate spaces.',
    formulas: [
      'mid = low + floor((high - low) / 2)',
      'Time: O(log₂ n) worst · O(1) best · Space: O(1)',
    ],
    answer: `Binary Search — Core Invariant, Edge Cases & Complexity:
• Loop Invariant: Over inclusive bounds \`[low, high]\`, if \`target\` exists in sorted \`arr\`, it lies inside \`arr[low..high]\`. Termination occurs cleanly when \`low > high\` or \`arr[mid] === target\`.
• Critical Edge Cases:
  1. Overflow Safe Midpoint: Compute \`mid = low + Math.floor((high - low) / 2)\` instead of \`(low + high) / 2\`.
  2. Lower / Upper Bounds: For *first* occurrence, record \`ans = mid\` and set \`high = mid - 1\`; for *last*, set \`low = mid + 1\`.
  3. Binary Search on Answer: Works on any monotonic predicate \`P(x)\` (e.g., minimum capacity to ship packages).`,
    codeExample: `\`\`\`ts
export function binarySearchFirst(arr: number[], target: number): number {
  let low = 0, high = arr.length - 1, firstIdx = -1;
  while (low <= high) {
    const mid = low + ((high - low) >> 1);
    if (arr[mid] === target) { firstIdx = mid; high = mid - 1; }
    else if (arr[mid] < target) low = mid + 1;
    else high = mid - 1;
  }
  return firstIdx;
}
\`\`\``,
    relatedIds: ['algo-dp-graphs', 'algo-sorting-heaps', 'algo-trees-tries'],
    quiz: {
      question: 'Why compute mid as low + Math.floor((high - low) / 2) in fixed-width languages?',
      options: [
        'It makes the loop O(1) instead of O(log n)',
        'It prevents signed 32-bit integer overflow when low + high exceeds INT_MAX',
        'It works on unsorted arrays automatically',
        'It eliminates the need for a high pointer',
      ],
      correctIndex: 1,
      explanation: 'Adding low + high directly can overflow 32-bit integers (~2.14B), producing a negative index.',
    },
  },
  {
    id: 'algo-dp-graphs',
    title: 'Graphs, Shortest Paths & Dynamic Programming',
    category: 'Algorithms',
    keywords: ['dynamic programming', 'memoization', 'tabulation', 'knapsack', 'dijkstra', 'shortest path', 'bfs', 'dfs', 'topological', 'bellman ford'],
    minScore: 1,
    summary: 'Optimal substructure DP formulations alongside BFS, Dijkstra, Bellman-Ford, and DAG traversals.',
    formulas: [
      'Dijkstra (Binary Heap): O((V + E) log V)',
      'Bellman-Ford: O(V · E) · BFS/DFS/Topo: O(V + E)',
    ],
    answer: `Algorithmic Graph & Dynamic Programming Guide:
• Dynamic Programming (DP): Requires (1) Optimal Substructure and (2) Overlapping Subproblems.
  - Top-Down (Memoization) recurses only into reachable states; Bottom-Up (Tabulation) iterates cleanly and enables \`O(n)\` -> \`O(1)\` space rolling arrays.
• Shortest Paths Selection:
  - Unweighted graphs -> BFS in \`O(V + E)\`.
  - Non-negative weighted graphs -> Dijkstra with Min-Heap in \`O((V + E) log V)\`.
  - Negative weights / negative cycle detection -> Bellman-Ford in \`O(V · E)\`.
  - DAG dependencies -> Kahn's BFS Topological Sort + edge relaxation.`,
    codeExample: `\`\`\`python
import heapq

def dijkstra(adj: dict[int, list[tuple[int, int]]], start: int) -> dict[int, int]:
    dist = {start: 0}
    pq = [(0, start)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, float('inf')):
            continue
        for v, w in adj.get(u, []):
            if d + w < dist.get(v, float('inf')):
                dist[v] = d + w
                heapq.heappush(pq, (d + w, v))
    return dist
\`\`\``,
    relatedIds: ['algo-binary-search', 'algo-trees-tries', 'rob-pid-kalman-slam'],
    quiz: {
      question: 'Which shortest-path algorithm safely handles negative edge weights and detects negative cycles?',
      options: ['Breadth-First Search', 'Dijkstra with Min-Heap', 'Bellman-Ford', 'Greedy Best-First'],
      correctIndex: 2,
      explanation: 'Bellman-Ford relaxes all E edges V-1 times and checks one extra pass for negative cycles.',
    },
  },
  {
    id: 'algo-sorting-heaps',
    title: 'Sorting, Priority Queues & Timsort Internals',
    category: 'Algorithms',
    keywords: ['quicksort', 'mergesort', 'heapsort', 'timsort', 'priority queue', 'min heap', 'sorting complexity'],
    minScore: 1,
    summary: 'Comparison sorting lower bounds, heap maintenance, and hybrid Timsort engineering.',
    formulas: [
      'Comparison Lower Bound: Ω(n log n)',
      'Heap Push/Pop: O(log n) · Heapify: O(n)',
    ],
    answer: `Sorting & Priority Queues Mastery:
• Mergesort: Guaranteed \`O(n log n)\` worst-case and stable, \`O(n)\` auxiliary space (used for linked lists & external disk sort).
• Quicksort: Average \`O(n log n)\`, cache-friendly in-place partitioning; randomized/median-of-3 pivot + Introsort fallback avoids \`O(n²)\`.
• Timsort (Python / Java): Hybrid Mergesort + Insertion Sort that exploits already-sorted natural runs in real-world data (\`O(n)\` best case, \`O(n log n)\` worst, stable).
• Binary Heap: Array-backed complete tree (\`left = 2i+1, right = 2i+2\`) with \`O(n)\` bottom-up build and \`O(log n)\` push/pop.`,
    relatedIds: ['algo-binary-search', 'algo-dp-graphs', 'cs-python-software'],
  },
  {
    id: 'algo-trees-tries',
    title: 'Segment Trees, Tries & Union-Find (DSU)',
    category: 'Algorithms',
    keywords: ['segment tree', 'fenwick tree', 'trie', 'prefix tree', 'union find', 'disjoint set', 'lca'],
    minScore: 1,
    summary: 'High-throughput range query trees, autocomplete prefix tries, and near-O(1) connectivity sets.',
    formulas: [
      'Segment Tree Query/Update: O(log n)',
      'DSU with Path Compression + Rank: O(α(n)) ≈ O(1)',
    ],
    answer: `Advanced Tree & Connectivity Structures:
• Segment Tree / Fenwick (BIT): Supports associative range aggregates (sum, min, max, GCD) and point/range updates (with Lazy Propagation) in \`O(log n)\`.
• Trie (Prefix Tree): Lookup/prefix matching of string length \`L\` takes \`O(L)\` independent of dictionary size — backbone of autocomplete, IP routing (Longest Prefix Match), and spellcheckers.
• Disjoint Set Union (DSU): Combines Path Compression + Union by Rank/Size for amortized \`O(α(n))\` (\`< 5\` ops even for billions of nodes), powering Kruskal's MST and dynamic connectivity.`,
    relatedIds: ['algo-dp-graphs', 'db-acid-index'],
  },
  {
    id: 'sys-design-scale',
    title: 'Distributed Systems, CAP Theorem & Rate Limiting',
    category: 'System Design',
    keywords: ['system design', 'rate limit', 'token bucket', 'cap theorem', 'load balancer', 'cache', 'sharding', 'circuit breaker', 'consistent hashing', 'pacelc'],
    minScore: 1,
    summary: 'Resilient large-scale architecture patterns: partitioning, caching, throttling, and consensus.',
    formulas: [
      'CAP: Under Partition (P), choose Consistency (CP) or Availability (AP)',
      'Consistent Hashing Virtual Nodes: ≈ O(log N) key lookup',
    ],
    answer: `Production Distributed System Design Reference:
• CAP & PACELC: Under network partition (P), choose strict consistency (CP — Raft/Paxos/Spanner) or high availability (AP — Dynamo/Cassandra). Without partitions, systems trade Latency vs Consistency (PACELC).
• Caching Patterns: Cache-Aside + TTL jitter + Singleflight request coalescing prevents thundering-herd DB collapses.
• Rate Limiting: Token Bucket (burst-friendly at steady refill \`r\`) or Sliding Window Counter via atomic Redis Lua.
• Resilience: Exponential backoff + full jitter + Circuit Breaker (Closed -> Open -> Half-Open) stops cascading failures.`,
    relatedIds: ['sys-event-streaming', 'db-acid-index', 'sec-zero-trust-tls'],
    quiz: {
      question: 'Which technique prevents thousands of expired cache requests from hammering the database at once?',
      options: ['FIFO Eviction', 'Singleflight Coalescing + TTL Jitter', 'Sticky Sessions', 'Round-Robin DNS'],
      correctIndex: 1,
      explanation: 'TTL jitter staggers expirations while Singleflight deduplicates concurrent misses into a single upstream DB call.',
    },
  },
  {
    id: 'sys-event-streaming',
    title: 'Event-Driven Architecture, Kafka & Real-Time Streaming',
    category: 'System Design',
    keywords: ['kafka', 'event driven', 'message queue', 'websocket', 'sse', 'server sent events', 'backpressure', 'idempotency'],
    minScore: 1,
    summary: 'Partitioned commit logs, WebSocket/SSE push transport, idempotent consumers, and backpressure control.',
    formulas: [
      'Throughput ≈ Partitions × Consumer Throughput',
      'At-Least-Once + Idempotent Consumer Key ≈ Effectively-Once',
    ],
    answer: `Event Streaming & Real-Time Transport Architecture:
• Partitioned Log (Kafka / Pulsar): Events append sequentially (` + '`O(1)`' + ` disk I/O); partition key guarantees per-entity ordering (e.g., \`order_id\`).
• Delivery Semantics: Network retries make "exactly-once" across external side effects impossible without Idempotency Keys (dedupe table) + Outbox Pattern (atomic DB write + event).
• Live Push Protocols:
  - SSE (Server-Sent Events): Lightweight HTTP unidirectional streaming (ideal for LLM token streaming).
  - WebSockets: Full-duplex persistent frames for collaborative canvases & multiplayer state.`,
    relatedIds: ['sys-design-scale', 'db-acid-index'],
  },
  {
    id: 'db-acid-index',
    title: 'Database Internals, ACID, MVCC & B+Tree Indexes',
    category: 'Databases',
    keywords: ['acid', 'b-tree', 'b+tree', 'database index', 'sql optimization', 'n+1', 'mvcc', 'isolation level', 'transaction', 'postgres'],
    minScore: 1,
    summary: 'How relational storage engines guarantee durability, snapshot isolation, and sub-millisecond B+Tree lookups.',
    formulas: [
      'B+Tree Lookup Depth: O(log_B N) (~3–4 levels for 1B rows)',
      'Leftmost Prefix: Index (a, b, c) serves (a), (a,b), (a,b,c)',
    ],
    answer: `Database Internals & Query Performance:
• ACID: Atomicity (WAL/undo logs), Consistency (schema/FK/check invariants), Isolation (MVCC snapshots prevent dirty/non-repeatable/phantom reads), Durability (fsynced Write-Ahead Log).
• B+Tree Indexes: Internal nodes store routing keys only (high fan-out = shallow 3–4 level tree for billions of rows); doubly linked leaves make \`BETWEEN\` range scans fast.
• Composite Index Leftmost Prefix Rule: Index \`(a, b, c)\` accelerates \`(a)\`, \`(a, b)\`, or \`(a, b, c)\` filters — NOT \`(b, c)\` alone.
• Avoid N+1 Queries: Replace per-row loop queries with \`JOIN\`, batched \`IN (...)\`, or \`DataLoader\`.`,
    relatedIds: ['db-nosql-vector', 'sys-design-scale'],
  },
  {
    id: 'db-nosql-vector',
    title: 'LSM-Trees, Vector Databases & HNSW Semantic Search',
    category: 'Databases',
    keywords: ['vector database', 'hnsw', 'embedding search', 'cosine similarity', 'lsm tree', 'nosql', 'rag database', 'pgvector'],
    minScore: 1,
    summary: 'High-write LSM compaction engines and Hierarchical Navigable Small World (HNSW) vector retrieval.',
    formulas: [
      'Cosine Similarity: cos(θ) = (A · B) / (‖A‖ ‖B‖)',
      'HNSW Search Complexity: ~O(log N) approximate nearest neighbor',
    ],
    answer: `Vector Indexes & High-Throughput Storage:
• LSM-Tree (RocksDB / Cassandra): Buffers writes sequentially in an in-memory MemTable + WAL, flushing immutable SSTables sorted on disk for ultra-high write speed, with Bloom Filters to skip missing keys on reads.
• Vector Similarity & HNSW: Stores dense neural embeddings (\`768–3072 dims\`) in multi-layer proximity graphs; upper sparse layers jump across clusters while lower dense layers refine exact nearest neighbors in milliseconds.
• Hybrid Search: Combining dense vector cosine similarity + BM25 lexical keywords via Reciprocal Rank Fusion (RRF) beats pure semantic search on exact names/codes.`,
    relatedIds: ['ai-transformers-llm', 'db-acid-index'],
  },
  {
    id: 'ai-transformers-llm',
    title: 'Transformers, Self-Attention, KV Cache & Quantization',
    category: 'AI & Robotics',
    keywords: ['transformer', 'self-attention', 'attention mechanism', 'kv cache', 'rag', 'quantization', 'int8', 'int4', 'lora', 'mcp', 'llm'],
    minScore: 1,
    summary: 'Mathematical core of modern LLMs: scaled dot-product attention, GQA, INT8/INT4 edge quantization, and RAG.',
    formulas: [
      'Attention(Q,K,V) = softmax((Q · Kᵀ) / √d_k) · V',
      'Affine Quantization: w ≈ s · (q - z)',
    ],
    answer: `Modern Frontier AI & Transformer Mechanics:
• Scaled Dot-Product Self-Attention: \`Attention(Q, K, V) = softmax((Q · K^T) / √d_k) · V\`. Dividing by \`√d_k\` prevents dot-product variance explosion from saturating softmax gradients.
• KV Cache & Grouped-Query Attention (GQA): Caching past Key/Value tensors reduces autoregressive decode work per token from \`O(N²)\` to \`O(N)\`; GQA shares K/V heads across Query heads to save VRAM bandwidth.
• Quantization (INT8 / INT4): Compresses FP16/BF16 weights to scaled integers, shrinking footprint 2×–4× for embedded NPUs.
• MCP & Tool Grounding: Routing math, search, and state queries to deterministic tools eliminates hallucination.`,
    relatedIds: ['ai-diffusion-vision', 'db-nosql-vector', 'rob-pid-kalman-slam'],
    quiz: {
      question: 'Why does Scaled Dot-Product Attention divide Q·Kᵀ by √d_k before softmax?',
      options: [
        'To double training batch size',
        'To keep dot-product variance near 1 so softmax does not saturate into tiny gradients',
        'To convert floating point weights to INT4',
        'To remove positional encodings',
      ],
      correctIndex: 1,
      explanation: 'Without √d_k scaling, large dimensions push dot products into extreme regions where softmax gradients vanish.',
    },
  },
  {
    id: 'ai-diffusion-vision',
    title: 'Diffusion Models, Flow Matching & Computer Vision',
    category: 'AI & Robotics',
    keywords: ['diffusion', 'stable diffusion', 'latent diffusion', 'flow matching', 'unet', 'cnn', 'vision transformer', 'vit', 'image generation'],
    minScore: 1,
    summary: 'How modern generative image/video models denoise latents with Classifier-Free Guidance and DiT.',
    formulas: [
      'Forward Noise: x_t = √(ᾱ_t) x₀ + √(1 - ᾱ_t) ε',
      'CFG Guided Noise: ε̂ = ε_uncond + w · (ε_cond - ε_uncond)',
    ],
    answer: `Diffusion, Flow Matching & Multimodal Vision:
• Latent Diffusion & DiT (Diffusion Transformers): Compresses pixels 8× via a VAE into compact latent space, then denoises iteratively with cross-attention to text prompts.
• Flow Matching: Learns direct straight-line velocity fields from Gaussian noise to data, cutting sampling from 50 steps down to 4–12 crisp steps.
• Classifier-Free Guidance (CFG): Blends conditional and unconditional predictions (\`w ≈ 4–7.5\`) to lock onto prompt adherence and art style fidelity.`,
    relatedIds: ['ai-transformers-llm', 'math-linear-algebra-svd'],
  },
  {
    id: 'rob-pid-kalman-slam',
    title: 'Robotics: PID Control, Kalman Filters & SLAM',
    category: 'AI & Robotics',
    keywords: ['pid controller', 'kalman filter', 'slam', 'robotics', 'inverse kinematics', 'imu', 'sensor fusion', 'control theory'],
    minScore: 1,
    summary: 'Closed-loop feedback control, noisy sensor fusion, and simultaneous localization and mapping.',
    formulas: [
      'PID: u(t) = K_p e(t) + K_i ∫e(τ)dτ + K_d (de/dt)',
      'Kalman Gain: K = P Hᵀ (H P Hᵀ + R)⁻¹',
    ],
    answer: `Autonomous Robotics & Embedded Control:
• PID Closed-Loop Control:
  - \`P\` (Proportional) reduces present error; excessive \`K_p\` causes oscillation.
  - \`I\` (Integral) eliminates steady-state offset (pair with anti-windup clamping).
  - \`D\` (Derivative) damps overshoot by reacting to rate of change (filter sensor noise first).
• Kalman Filter (Sensor Fusion): Optimally fuses fast/drifting IMU predictions with noisy absolute GPS/LiDAR measurements weighted by covariance matrices \`Q\` and \`R\`.
• SLAM: Estimates robot pose while building a consistent 2D/3D map via loop closure optimization.`,
    relatedIds: ['ee-embedded-buses', 'ai-diffusion-vision'],
  },
  {
    id: 'sec-crypto-auth',
    title: 'Cryptography, OAuth 2.0 PKCE & Post-Quantum ML-KEM',
    category: 'Security',
    keywords: ['oauth', 'pkce', 'jwt', 'csrf', 'xss', 'sql injection', 'hashing', 'bcrypt', 'argon2', 'ml-kem', 'post-quantum'],
    minScore: 1,
    summary: 'Password KDFs, browser-safe OAuth flows, injection prevention, and NIST post-quantum lattice standards.',
    formulas: [
      'PKCE S256: code_challenge = BASE64URL(SHA256(code_verifier))',
      'FIPS 203 (ML-KEM) · FIPS 204 (ML-DSA)',
    ],
    answer: `Security Engineering & Cryptography Essentials:
• Passwords vs Fast Hashes: Always derive password hashes with memory-hard KDFs (\`Argon2id\` or \`bcrypt\`) + per-user CSPRNG salt — never raw SHA-256.
• OAuth 2.0 + PKCE: Use Authorization Code Flow with \`S256\` \`code_challenge\` + CSRF \`state\` + \`HttpOnly; Secure; SameSite\` cookies.
• Injection Defense: Parameterized queries eliminate SQLi structurally; strict CSP + framework escaping neutralize XSS.
• Post-Quantum Cryptography: NIST FIPS 203 (\`ML-KEM\`) and FIPS 204 (\`ML-DSA\`) defend against harvest-now-decrypt-later quantum threats.`,
    relatedIds: ['sec-zero-trust-tls', 'sys-design-scale'],
  },
  {
    id: 'sec-zero-trust-tls',
    title: 'TLS 1.3 Handshake, mTLS & Zero-Trust Architecture',
    category: 'Security',
    keywords: ['tls 1.3', 'mtls', 'zero trust', 'https', 'x25519', 'aes-gcm', 'certificate', 'encryption'],
    minScore: 1,
    summary: '1-RTT ephemeral forward-secret TLS 1.3 handshakes and service-to-service mutual authentication.',
    formulas: [
      '1-RTT Ephemeral Key Exchange: ECDHE (X25519) + HKDF',
      'AEAD Cipher: AES-256-GCM / ChaCha20-Poly1305',
    ],
    answer: `TLS 1.3 & Zero-Trust Network Security:
• Why TLS 1.3 is Faster & Safer: Removes static RSA key transport and legacy CBC/RC4 ciphers; achieves Perfect Forward Secrecy (PFS) via ephemeral X25519 in 1 round trip (or 0-RTT resumption).
• AEAD Encryption: AES-GCM and ChaCha20-Poly1305 provide both confidentiality and tamper-proof authentication tags in one pass.
• Zero Trust Principles: Never trust perimeter IPs implicitly — verify short-lived identity tokens, mTLS workload certificates, and least-privilege scopes per request.`,
    relatedIds: ['sec-crypto-auth', 'sys-design-scale'],
  },
  {
    id: 'phy-gravity-relativity',
    title: 'Gravity, Spacetime Curvature & General Relativity',
    category: 'Physics',
    keywords: ['gravity', 'gravitational', 'newton', 'general relativity', 'special relativity', 'spacetime', 'orbit', 'escape velocity', 'time dilation'],
    minScore: 1,
    summary: 'From Newtonian inverse-square attraction to Einstein curved 4D spacetime geodesics and time dilation.',
    formulas: [
      'Newton: F = G · (m₁ m₂) / r²  (g ≈ 9.80665 m/s²)',
      'Einstein Field Eq: G_μν + Λg_μν = (8πG / c⁴) T_μν',
      'Escape Velocity: v_e = √(2GM / r) ≈ 11.19 km/s (Earth)',
    ],
    answer: `Gravity — Classical & General Relativity Explained:
• Newtonian Gravitation: Every mass attracts every other mass with force \`F = G · (m₁ · m₂) / r²\`, where \`G ≈ 6.674 × 10⁻¹¹ N·m²/kg²\`.
• Einstein's General Relativity: Mass-energy curves 4D spacetime; free-falling objects move along straightest possible geodesics through curved geometry.
• Relativistic Time Dilation: Clocks deeper in a gravity well run slower (\`GPS satellites gain +38.6 µs/day net vs ground clocks and must apply relativistic corrections continuously\`).`,
    relatedIds: ['phy-quantum-mechanics', 'astro-blackholes-exoplanets', 'phy-maxwell-em'],
    quiz: {
      question: 'Why do GPS satellites require relativistic clock corrections?',
      options: [
        'Solar wind slows down radio frequencies',
        'Weaker gravity at orbit speeds up satellite clocks while orbital velocity slows them (+38.6 µs/day net)',
        'Earth atmosphere refracts atomic vibrations',
        'Satellites travel faster than light',
      ],
      correctIndex: 1,
      explanation: 'Without compensating for both Special Relativity (-7.2 µs/day) and General Relativity (+45.8 µs/day), GPS positions drift by ~11 km every day.',
    },
  },
  {
    id: 'phy-quantum-mechanics',
    title: 'Quantum Mechanics, Wavefunctions & Tunneling',
    category: 'Physics',
    keywords: ['quantum', 'schrodinger', 'heisenberg', 'uncertainty principle', 'entanglement', 'superposition', 'quantum tunneling', 'qubit'],
    minScore: 1,
    summary: 'Wave-particle duality, Born probability amplitudes, uncertainty limits, and semiconductor tunneling.',
    formulas: [
      'de Broglie: λ = h / p · Uncertainty: Δx · Δp ≥ ℏ / 2',
      'Schrödinger: iℏ ∂|Ψ⟩/∂t = Ĥ|Ψ⟩ · Probability: P(x) = |Ψ|²',
    ],
    answer: `Quantum Mechanics Core Principles:
• Wave-Particle Duality & Born Rule: Matter carries wavelength \`λ = h / p\`; measurement outcomes follow probability density \`|Ψ(x,t)|²\`.
• Heisenberg Uncertainty: Position and momentum are Fourier conjugate observables — narrowing \`Δx\` widens \`Δp\` (\`Δx · Δp ≥ ℏ/2\`).
• Quantum Tunneling & Silicon: Particles penetrate thin potential barriers exponentially; modern 2nm/3nm GAA nanosheet transistors engineer high-k dielectrics specifically to curb gate-oxide tunneling leakage.`,
    relatedIds: ['phy-gravity-relativity', 'energy-fusion-batteries', 'ee-embedded-buses'],
  },
  {
    id: 'phy-maxwell-em',
    title: 'Electromagnetism & Maxwell’s Four Equations',
    category: 'Physics',
    keywords: ['maxwell', 'electromagnetism', 'faraday law', 'gauss law', 'ampere', 'electromagnetic wave', 'speed of light'],
    minScore: 1,
    summary: 'Unified field equations linking electric charges, magnetic flux, induction, and light propagation.',
    formulas: [
      '∇·E = ρ/ε₀  |  ∇·B = 0',
      '∇×E = -∂B/∂t  |  ∇×B = μ₀(J + ε₀ ∂E/∂t)',
      'Wave Speed: c = 1 / √(μ₀ ε₀) = 299,792,458 m/s',
    ],
    answer: `Maxwell's Equations & Electromagnetic Waves:
1. Gauss's Law (\`∇·E = ρ/ε₀\`): Electric charges act as sources/sinks of electric field.
2. Gauss's Magnetism (\`∇·B = 0\`): Magnetic field lines always form closed loops (no magnetic monopoles).
3. Faraday's Induction (\`∇×E = -∂B/∂t\`): Changing magnetic flux induces an electromotive force (electric motors, transformers, wireless charging).
4. Ampère-Maxwell (\`∇×B = μ₀J + μ₀ε₀ ∂E/∂t\`): Moving charges and changing electric fields create circulating magnetic fields — proving light is a self-propagating EM wave traveling at \`c = 1/√(μ₀ε₀)\`.`,
    relatedIds: ['ee-embedded-buses', 'phy-gravity-relativity'],
  },
  {
    id: 'astro-blackholes-exoplanets',
    title: 'Astrophysics: Black Holes, Neutrons & Exoplanets',
    category: 'Physics',
    keywords: ['black hole', 'event horizon', 'schwarzschild', 'hawking radiation', 'neutron star', 'exoplanet', 'jwst', 'supernova', 'big bang'],
    minScore: 1,
    summary: 'Stellar collapse limits, Schwarzschild horizons, gravitational waves, and exoplanet transit spectroscopy.',
    formulas: [
      'Schwarzschild Radius: r_s = 2GM / c²',
      'Chandrasekhar Limit: 1.44 M_☉ (White Dwarf max mass)',
    ],
    answer: `Astrophysics & Deep Space Exploration:
• Event Horizon & Black Holes: When mass compresses inside radius \`r_s = 2GM/c²\`, escape velocity exceeds \`c\`. Rotating Kerr black holes drag spacetime itself (frame-dragging).
• Stellar Collapse Thresholds: Cores below \`1.44 M_☉\` stabilize as White Dwarfs; \`1.44–2.16 M_☉\` form hyper-dense Neutron Stars (pulsars); heavier cores collapse past the TOV limit into black holes, emitting LIGO gravitational ripples during mergers.
• JWST Spectroscopy: Measures starlight filtering through exoplanet atmospheres during transits to identify H₂O, CO₂, CH₄, and potential biosignatures.`,
    relatedIds: ['phy-gravity-relativity', 'energy-fusion-batteries'],
  },
  {
    id: 'math-linear-algebra-svd',
    title: 'Linear Algebra, Eigenvalues & SVD Decomposition',
    category: 'Math',
    keywords: ['linear algebra', 'eigenvalue', 'eigenvector', 'svd', 'singular value', 'matrix multiplication', 'pca', 'determinant'],
    minScore: 1,
    summary: 'Spectral theory, Singular Value Decomposition, PCA dimensionality reduction, and LoRA low-rank geometry.',
    formulas: [
      'Eigen Eq: A v = λ v  (det(A - λI) = 0)',
      'SVD: A = U Σ Vᵀ',
    ],
    answer: `Linear Algebra for AI, Graphics & Engineering:
• Eigenvalues & Eigenvectors (\`Av = λv\`): Reveal invariant axes scaled purely by factor \`λ\` — essential for vibration modes, Markov steady states, and Principal Component Analysis (PCA).
• Singular Value Decomposition (\`A = UΣVᵀ\`): Factorizes *any* real/complex \`m×n\` matrix into rotation (\`Vᵀ\`), anisotropic scaling (\`Σ\`), and rotation (\`U\`). Truncating small singular values powers image compression, recommender systems, and LoRA weight adapters in LLMs.
• Positive Definite Matrices: Symmetric matrices with all \`λ_i > 0\` guarantee strictly convex optimization bowls with unique global minima.`,
    relatedIds: ['math-calculus-diff', 'ai-transformers-llm'],
  },
  {
    id: 'math-calculus-diff',
    title: 'Multivariable Calculus, Gradients & Chain Rule',
    category: 'Math',
    keywords: ['calculus', 'derivative', 'integral', 'gradient descent', 'jacobian', 'hessian', 'chain rule', 'partial derivative'],
    minScore: 1,
    summary: 'Directional gradients, Jacobian matrices, Taylor expansions, and backpropagation optimization.',
    formulas: [
      'Chain Rule: ∂L/∂w = (∂L/∂y) · (∂y/∂w)',
      'Gradient Step: θ_{t+1} = θ_t - η ∇L(θ_t)',
    ],
    answer: `Multivariable Calculus & Optimization Core:
• Gradient (\`∇f\`): Points directly along steepest ascent; moving opposite (\`-η∇f\`) minimizes loss functions via SGD / AdamW.
• Vector Chain Rule & Backprop: Decomposes deep composite functions layer-by-layer in reverse-mode automatic differentiation (\`O(1)\` backward pass per forward pass).
• Hessian & Saddle Points: Second-derivative matrix \`H_{ij} = ∂²f / ∂x_i ∂x_j\` classifies minima (all eigenvalues \`> 0\`), maxima (\`< 0\`), and saddle points (mixed signs).`,
    relatedIds: ['math-linear-algebra-svd', 'ai-transformers-llm'],
  },
  {
    id: 'chem-gibbs-equilibria',
    title: 'Thermodynamics, Gibbs Free Energy & Kinetics',
    category: 'Chemistry',
    keywords: ['gibbs free energy', 'enthalpy', 'entropy', 'thermodynamics', 'carnot', 'equilibrium', 'le chatelier', 'chemistry', 'reaction rate'],
    minScore: 1,
    summary: 'Spontaneity criteria, chemical equilibrium constants, and Carnot thermal efficiency limits.',
    formulas: [
      'Gibbs Spontaneity: ΔG = ΔH - T·ΔS = -R·T·ln(K_eq)',
      'Carnot Max Efficiency: η_max = 1 - (T_cold / T_hot)',
    ],
    answer: `Thermodynamics & Chemical Equilibrium:
• Gibbs Free Energy (\`ΔG = ΔH - TΔS\`):
  - \`ΔG < 0\`: Spontaneous exergonic process (thermodynamically favored).
  - \`ΔG = 0\`: Dynamic equilibrium (\`forward rate = reverse rate\`).
  - \`ΔG > 0\`: Non-spontaneous endergonic reaction requiring external work/voltage/ATP.
• Kinetics vs Thermodynamics: \`ΔG\` determines *if* a reaction wants to occur; Activation Energy (\`E_a\`, lowered by catalysts/enzymes) determines *how fast* it proceeds.
• Carnot Limit: Any real heat engine operating between Kelvin temperatures \`T_hot\` and \`T_cold\` cannot exceed \`1 - T_cold / T_hot\`.`,
    relatedIds: ['energy-fusion-batteries', 'bio-genetics-crispr'],
  },
  {
    id: 'bio-genetics-crispr',
    title: 'Molecular Biology, CRISPR-Cas9 & mRNA Synthesis',
    category: 'Biology & Medicine',
    keywords: ['dna', 'rna', 'crispr', 'cas9', 'mrna', 'protein folding', 'genetics', 'ribosome', 'atp', 'mitochondria'],
    minScore: 1,
    summary: 'Central dogma information flow, programmable CRISPR gene editing, and cellular ATP bioenergetics.',
    formulas: [
      'Central Dogma: DNA —(RNAP)→ mRNA —(Ribosome)→ Protein',
      'Aerobic Respiration: C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ~30–32 ATP',
    ],
    answer: `Molecular Biology & Bioengineering Essentials:
• Central Dogma: DNA transcribes into mRNA via RNA Polymerase; ribosomes decode 3-nucleotide codons into folded polypeptides (20 amino acids + 3 stop codons).
• CRISPR-Cas9 & Prime Editing: Uses a programmable 20-nt guide RNA (gRNA) next to a PAM sequence (\`NGG\`) to direct Cas9 cleavage, enabling precise DNA knockout or homology-directed base replacement.
• Cellular Bioenergetics: Glycolysis -> Krebs Cycle -> Oxidative Phosphorylation across inner mitochondrial cristae powers ATP Synthase via proton gradients.`,
    relatedIds: ['med-cardiology-ecg', 'neuro-synapse-plasticity', 'chem-gibbs-equilibria'],
  },
  {
    id: 'med-cardiology-ecg',
    title: 'Cardiology Telemetry, ECG Waveforms & Arrhythmias',
    category: 'Biology & Medicine',
    keywords: ['ecg', 'ekg', 'heart rate', 'arrhythmia', 'bpm', 'qrs complex', 'tachycardia', 'bradycardia', 'medical sensor'],
    minScore: 1,
    summary: 'Interpreting P-QRS-T cardiac electrophysiology, HRV metrics, and edge Pan-Tompkins detection.',
    formulas: [
      'Normal Resting HR: 60–100 BPM · QTc (Bazett): QT / √(RR)',
      'PR Interval: 120–200 ms · QRS Width: < 120 ms',
    ],
    answer: `Cardiac Electrophysiology & Wearable ECG Analysis:
• Waveform Components:
  - **P Wave**: Atrial depolarization initiated by the SA node.
  - **QRS Complex** (\`< 120 ms\`): Rapid ventricular depolarization driving systemic contraction.
  - **T Wave**: Ventricular repolarization (ST-segment shifts indicate ischemia/injury).
• Algorithmic R-Peak Detection (Pan-Tompkins): Bandpass filter (` + '`5–15 Hz`' + `) -> derivative -> squaring -> moving-window integration detects QRS peaks cleanly at sub-milliwatt edge power for arrhythmia screening.`,
    relatedIds: ['bio-genetics-crispr', 'neuro-synapse-plasticity', 'ee-embedded-buses'],
  },
  {
    id: 'neuro-synapse-plasticity',
    title: 'Neuroscience, Action Potentials & Synaptic Plasticity',
    category: 'Biology & Medicine',
    keywords: ['neuroscience', 'neuron', 'synapse', 'action potential', 'dopamine', 'ltp', 'neuroplasticity', 'brain'],
    minScore: 1,
    summary: 'Hodgkin-Huxley ion channels, Hebbian learning ("fire together, wire together"), and memory consolidation.',
    formulas: [
      'Resting Membrane Potential: ≈ -70 mV (Na⁺/K⁺ ATPase)',
      'Nernst Equilibrium: E_ion = (RT / zF) ln([Out] / [In])',
    ],
    answer: `Computational & Cellular Neuroscience:
• Action Potential Spike: When excitatory inputs depolarize a neuron past threshold (\`-55 mV\`), voltage-gated \`Na⁺\` channels open explosively (\`+30 mV\`), followed by \`K⁺\` efflux repolarization and refractory reset.
• Synaptic Plasticity (LTP / LTD): Coincident pre- and post-synaptic firing strengthens AMPA receptor density via NMDA \`Ca²⁺\` signaling — biological inspiration behind Hebbian learning and neuromorphic Spiking Neural Networks (SNNs).`,
    relatedIds: ['bio-genetics-crispr', 'ai-transformers-llm'],
  },
  {
    id: 'energy-fusion-batteries',
    title: 'Clean Energy: Nuclear Fusion, Solid-State Batteries & Solar',
    category: 'Physics',
    keywords: ['fusion', 'tokamak', 'solid state battery', 'lithium', 'solar cell', 'perovskite', 'renewable energy', 'clean energy'],
    minScore: 1,
    summary: 'Lawson D-T fusion ignition, dendrite-free solid electrolytes, and tandem perovskite photovoltaics.',
    formulas: [
      'D + T → ⁴He (3.5 MeV) + n (14.1 MeV)',
      'Shockley-Queisser Single-Junction Solar Limit: ≈ 33.7%',
    ],
    answer: `Frontier Clean Energy Physics & Storage:
• Nuclear Fusion (D-T): Combines Deuterium + Tritium inside superconducting magnetic tokamaks or inertial lasers once temperature (\`> 150M °C\`), density, and confinement time clear the Lawson triple product, releasing \`17.6 MeV\` per reaction with zero CO₂ or long-lived meltdowns.
• Solid-State Batteries: Replace flammable liquid carbonate electrolytes with ceramic/sulfide ion conductors enabling pure lithium-metal anodes (\`> 450–500 Wh/kg\` density, rapid charging, thermal safety).`,
    relatedIds: ['chem-gibbs-equilibria', 'phy-quantum-mechanics'],
  },
  {
    id: 'ee-embedded-buses',
    title: 'Embedded Silicon: I2C, SPI, UART, DMA & Real-Time Interrupts',
    category: 'Hardware & Silicon',
    keywords: ['i2c', 'spi', 'uart', 'pwm', 'adc', 'dma', 'isr', 'microcontroller', 'esp32', 'stm32', 'gpio', 'pull-up resistor'],
    minScore: 1,
    summary: 'Hardware bus timing, zero-CPU DMA transfers, pull-up sizing, and deterministic ISR ring buffers.',
    formulas: [
      'SPI Clock: Full-Duplex Push-Pull (10–80 MHz) · I2C: Open-Drain (100k–1MHz)',
      'RC Cutoff: f_c = 1 / (2π R C)',
    ],
    answer: `Embedded Silicon Bus & Hardware Design Reference:
• Bus Selection:
  - **UART**: Asynchronous TX/RX point-to-point debug & GPS/modem telemetry.
  - **I2C**: 2-wire open-drain shared bus (SDA/SCL) requiring \`2.2kΩ–4.7kΩ\` pull-ups; great for multi-sensor boards.
  - **SPI**: 4-wire full-duplex push-pull (\`MOSI/MISO/SCLK/CS\`) for high-FPS displays, SD cards, and fast IMUs.
• Interrupt & DMA Discipline: Keep ISRs tiny (write timestamped bytes to an atomic ring buffer or trigger DMA), deferring heavy floating-point parsing or INT8 inference to main tasks.`,
    relatedIds: ['rob-pid-kalman-slam', 'cs-python-software'],
  },
  {
    id: 'cs-python-software',
    title: 'Modern Python Architecture, Asyncio & FastAPI Services',
    category: 'Python & Code',
    keywords: ['python script', 'python app', 'build with python', 'fastapi', 'flask', 'python software', 'asyncio', 'pydantic'],
    minScore: 1,
    summary: 'Typed Python 3.12+ services, non-blocking asyncio pipelines, and production Pydantic API modeling.',
    formulas: [
      'I/O Concurrency: asyncio.gather(*tasks) on single event loop',
      'CPU Parallelism: multiprocessing.shared_memory / C-extensions',
    ],
    answer: `Modern Python Software Engineering Architecture:
• Clean Project Setup: Use Python 3.12+ with \`uv\` or \`venv\`, full type hints (\`typing\` / \`pydantic\`), and modular \`routes/\`, \`services/\`, and \`models/\` layers.
• FastAPI Microservice: Native async handlers, automatic OpenAPI docs at \`/docs\`, and runtime schema validation deliver high-velocity backends and AI tooling.
• CLI & Data Automation: Pair \`typer\` or \`pathlib\` with \`polars\` / \`numpy\` for blazing vectorized processing.`,
    codeExample: `\`\`\`python
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="ASSF Python Tool")

class TaskRequest(BaseModel):
    topic: str
    steps: int = 3

@app.post("/plan")
def create_plan(req: TaskRequest):
    return {
        "topic": req.topic,
        "roadmap": [f"Step {i + 1}: Execute {req.topic}" for i in range(req.steps)],
    }
\`\`\``,
    relatedIds: ['algo-sorting-heaps', 'ai-transformers-llm', 'ee-embedded-buses'],
  },
];

const SEMANTIC_SYNONYMS: Record<string, string[]> = {
  gravity: ['gravitational', 'spacetime', 'relativity', 'orbit', 'newton'],
  ai: ['llm', 'transformer', 'attention', 'diffusion', 'neural', 'machine learning'],
  database: ['sql', 'acid', 'b+tree', 'mvcc', 'vector', 'hnsw', 'postgres', 'nosql'],
  security: ['oauth', 'pkce', 'tls', 'encryption', 'zero trust', 'argon2', 'ml-kem'],
  robot: ['robotics', 'pid', 'kalman', 'slam', 'sensor fusion', 'control'],
  heart: ['ecg', 'ekg', 'cardiology', 'bpm', 'arrhythmia', 'qrs'],
  brain: ['neuroscience', 'neuron', 'synapse', 'plasticity', 'action potential'],
  energy: ['fusion', 'battery', 'solar', 'thermodynamics', 'gibbs'],
  video: ['diffusion', 'flow matching', 'vision'],
  python: ['fastapi', 'asyncio', 'pydantic', 'script', 'software'],
  hardware: ['i2c', 'spi', 'uart', 'dma', 'microcontroller', 'esp32', 'gpio'],
  algo: ['binary search', 'dijkstra', 'dynamic programming', 'quicksort', 'segment tree', 'trie'],
};

function expandSemanticTokens(rawQuery: string): string[] {
  const baseTokens = rawQuery
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(baseTokens);
  for (const tok of baseTokens) {
    const syns = SEMANTIC_SYNONYMS[tok];
    if (syns) syns.forEach((s) => expanded.add(s));
  }
  return Array.from(expanded);
}

export function getAllDeepKnowledgeTopics(): DeepKnowledgeTopic[] {
  return [...DEEP_ACCURACY_TOPICS];
}

export function searchKnowledgeAtlas(
  query: string,
  limit = 6
): Array<{ topic: DeepKnowledgeTopic; score: number }> {
  const clean = query.trim().toLowerCase();
  if (!clean) {
    return DEEP_ACCURACY_TOPICS.slice(0, limit).map((topic) => ({ topic, score: 1 }));
  }

  const semanticTerms = expandSemanticTokens(clean);
  const scored: Array<{ topic: DeepKnowledgeTopic; score: number }> = [];

  for (const topic of DEEP_ACCURACY_TOPICS) {
    let score = 0;
    const titleLower = topic.title.toLowerCase();
    const summaryLower = topic.summary.toLowerCase();
    const categoryLower = topic.category.toLowerCase();

    if (titleLower.includes(clean)) score += 12;
    for (const kw of topic.keywords) {
      if (clean.includes(kw)) {
        score += kw.includes(' ') ? 8 : 5;
      } else {
        for (const term of semanticTerms) {
          if (kw.includes(term) || term.includes(kw)) {
            score += 2.2;
          }
        }
      }
    }
    for (const term of semanticTerms) {
      if (titleLower.includes(term)) score += 3;
      if (summaryLower.includes(term)) score += 1.5;
      if (categoryLower.includes(term)) score += 1.5;
    }

    if (score > 0) {
      scored.push({ topic, score: Number(score.toFixed(2)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function findDeepKnowledgeFallback(
  query: string,
  asksForCode = false
): {
  text: string;
  category: string;
  toolsUsed: string[];
  topicId?: string;
  relatedTitles?: string[];
  formulas?: string[];
} | null {
  const hits = searchKnowledgeAtlas(query, 3);
  if (hits.length === 0 || hits[0].score < 3.5) return null;

  const best = hits[0].topic;
  const formulaBlock =
    best.formulas && best.formulas.length > 0
      ? `\n\nKey Equations & Metrics:\n• ${best.formulas.join('\n• ')}`
      : '';
  const relatedTopics = best.relatedIds
    .map((id) => DEEP_ACCURACY_TOPICS.find((t) => t.id === id))
    .filter((t): t is DeepKnowledgeTopic => Boolean(t));
  const relatedBlock =
    relatedTopics.length > 0
      ? `\n\nRelated Knowledge Nodes: ${relatedTopics.map((r) => r.title).join(' · ')}`
      : '';

  const baseBody = `${best.answer}${formulaBlock}`;
  const text =
    asksForCode && best.codeExample
      ? `${baseBody}\n\n${best.codeExample}${relatedBlock}`
      : `${baseBody}${relatedBlock}`;

  return {
    text,
    category: best.category,
    toolsUsed: ['ASSF Deep Knowledge Atlas', 'Semantic Graph Retrieval'],
    topicId: best.id,
    relatedTitles: relatedTopics.map((r) => r.title),
    formulas: best.formulas,
  };
}
