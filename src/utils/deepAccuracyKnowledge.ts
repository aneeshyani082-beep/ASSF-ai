// High-Precision Knowledge & Deterministic Math Verification Engine
// Shared cleanly by Server-Side Gemini Context Pre-Verification and Offline Edge Fallback

export interface VerifiedMathFact {
  expression: string;
  result: string;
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

  // 1. Explicit percentage expressions: e.g., "18% of 4500" or "12.5 percent of 800"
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

  // 2. Arithmetic / scientific expressions embedded inside prompts
  const exprRegex =
    /(?:sqrt|sin|cos|tan|log10|log|abs|exp|pow)?\s*\(?\s*-?\d+(?:\.\d+)?(?:\s*(?:[+\-*/^×÷−]|\*\*)\s*\(?\s*(?:sqrt|sin|cos|tan|log10|log|abs|exp|pow)?\s*-?\d+(?:\.\d+)?\s*\)?)+\s*\)?/gi;
  let exprMatch: RegExpExecArray | null;
  while ((exprMatch = exprRegex.exec(prompt)) !== null && results.length < 5) {
    const candidate = exprMatch[0].trim();
    // Skip ISO dates like 2026-12-09 or version hyphen patterns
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

interface DeepKnowledgeTopic {
  id: string;
  category: string;
  keywords: string[];
  minScore: number;
  answer: string;
  codeExample?: string;
}

const DEEP_ACCURACY_TOPICS: DeepKnowledgeTopic[] = [
  {
    id: 'algo-binary-search',
    category: 'Algorithms',
    keywords: ['binary search', 'loop invariant', 'lower bound', 'upper bound', 'bisect', 'bsearch'],
    minScore: 1,
    answer: `Binary Search — Core Invariant, Edge Cases & Complexity:
• Loop Invariant: At the start of every iteration over inclusive bounds \`[low, high]\`, if \`target\` exists in sorted array \`arr\`, it is guaranteed to lie inside \`arr[low..high]\`. Termination occurs cleanly when \`low > high\` (empty search space) or \`arr[mid] === target\`.
• Critical Edge Cases:
  1. Integer Overflow: Compute \`mid = low + Math.floor((high - low) / 2)\` (or \`low + ((high - low) >> 1)\`) rather than \`(low + high) / 2\`.
  2. Empty / 1-Element Array: Loop condition \`while (low <= high)\` handles both \`n = 0\` (\`high = -1\`) and \`n = 1\` without special branches.
  3. Duplicates (Lower / Upper Bound): To find the *first* occurrence, do not return early on match — record \`ans = mid\` and narrow \`high = mid - 1\`; for the *last* occurrence, narrow \`low = mid + 1\`.
  4. Termination Proof: On each iteration without returning, \`mid\` is strictly inside \`[low, high]\`, so setting \`low = mid + 1\` or \`high = mid - 1\` shrinks \`high - low\` by at least 1, guaranteeing termination.
• Complexity: Time \`O(log n)\` worst/average, \`O(1)\` best · Auxiliary Space \`O(1)\` iterative (\`O(log n)\` recursive).`,
    codeExample: `\`\`\`ts
export function binarySearchFirst(arr: number[], target: number): number {
  let low = 0;
  let high = arr.length - 1;
  let firstIdx = -1;

  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    if (arr[mid] === target) {
      firstIdx = mid;
      high = mid - 1; // Keep shrinking left to locate earliest match
    } else if (arr[mid] < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return firstIdx;
}
\`\`\``,
  },
  {
    id: 'algo-dp-graphs',
    category: 'Algorithms',
    keywords: ['dynamic programming', 'memoization', 'tabulation', 'knapsack', 'dijkstra', 'shortest path', 'bfs', 'dfs', 'topological'],
    minScore: 1,
    answer: `Algorithmic Graph & Dynamic Programming Guide:
• Dynamic Programming (DP): Requires (1) Optimal Substructure and (2) Overlapping Subproblems.
  - Top-Down (Memoization): Easy state transition definition, recurses only into reachable states; watch stack depth.
  - Bottom-Up (Tabulation): Iterative table fill, zero recursion overhead, and frequently allows Rolling Array space compression (\`O(n)\` -> \`O(1)\`).
• Shortest Paths Selection:
  - Unweighted graphs -> BFS in \`O(V + E)\`.
  - Non-negative weighted graphs -> Dijkstra with Min-Heap in \`O((V + E) log V)\` (fails with negative edges!).
  - Negative edges / negative cycle detection -> Bellman-Ford in \`O(V · E)\`.
  - DAG dependencies -> Topological Sort (Kahn's BFS) + single-pass relaxation in \`O(V + E)\`.`,
  },
  {
    id: 'sys-design-scale',
    category: 'System Design',
    keywords: ['system design', 'rate limit', 'token bucket', 'cap theorem', 'load balancer', 'cache', 'sharding', 'circuit breaker', 'consistent hashing'],
    minScore: 1,
    answer: `Production Distributed System Design Reference:
• CAP & PACELC: Under a network partition (P), choose strict consistency (CP — Raft/Paxos/Spanner) or high availability (AP — Dynamo/Cassandra eventual convergence). Even without partitions, systems trade Latency vs Consistency (PACELC).
• Caching Patterns: Cache-Aside (app manages miss -> DB -> cache populate + TTL jitter to stop stampedes) vs Write-Through / Write-Behind. Always pair TTL jitter + singleflight coalescing on hot keys.
• Rate Limiting: Token Bucket (allows controlled bursts up to bucket capacity at steady refill rate \`r\`) or Sliding Window Log/Counter via atomic Redis Lua / INCR+EXPIRE.
• Resilience: Exponential backoff + full jitter + Circuit Breaker (Closed -> Open -> Half-Open) prevents cascading retries from flattening recovering upstreams.`,
  },
  {
    id: 'ai-transformers-llm',
    category: 'AI Architecture',
    keywords: ['transformer', 'self-attention', 'attention mechanism', 'kv cache', 'rag', 'quantization', 'int8', 'int4', 'lora', 'mcp', 'model context protocol'],
    minScore: 1,
    answer: `Modern Frontier AI & Transformer Mechanics:
• Scaled Dot-Product Self-Attention: \`Attention(Q, K, V) = softmax((Q · K^T) / √d_k) · V\`. Dividing by \`√d_k\` prevents dot-product variance explosion that saturates softmax gradients.
• KV Cache & Grouped-Query Attention (GQA): Caching past Key/Value tensors reduces autoregressive decode from \`O(N²)\` per step to \`O(N)\` memory read; GQA shares K/V heads across multiple Q heads to shrink memory bandwidth.
• Quantization (INT8 / INT4): Converts FP16/BF16 weights into scaled integers (\`w ≈ s · (q - z)\`), cutting memory footprint 2×–4× for edge NPUs and high-throughput serving.
• MCP & Tool Grounding: Separating model reasoning from typed external tools (Search, Math ALU, DB queries, URL Fetch) eliminates parametric hallucination.`,
  },
  {
    id: 'db-acid-index',
    category: 'Databases',
    keywords: ['acid', 'b-tree', 'b+tree', 'database index', 'sql optimization', 'n+1', 'mvcc', 'isolation level', 'transaction'],
    minScore: 1,
    answer: `Database Internals & Query Performance:
• ACID: Atomicity (WAL/undo logs), Consistency (schema/FK/check invariants), Isolation (MVCC snapshots prevent dirty/non-repeatable/phantom reads), Durability (fsynced Write-Ahead Log).
• B+Tree Indexes: Internal nodes store routing keys only (high fan-out = shallow 3–4 level tree for billions of rows); leaf nodes hold sorted values/pointers linked doubly for fast \`BETWEEN\` range scans.
• Composite Index Leftmost Prefix Rule: Index \`(a, b, c)\` accelerates queries filtering on \`(a)\`, \`(a, b)\`, or \`(a, b, c)\`, NOT \`(b, c)\` alone unless skip-scan applies.
• Avoid N+1 Queries: Replace per-row loop queries with \`JOIN\`, batched \`IN (...)\`, or \`DataLoader\` coalescing.`,
  },
  {
    id: 'sec-crypto-auth',
    category: 'Security',
    keywords: ['oauth', 'pkce', 'jwt', 'csrf', 'xss', 'sql injection', 'tls 1.3', 'ml-kem', 'post-quantum', 'hashing', 'bcrypt', 'argon2'],
    minScore: 1,
    answer: `Security Engineering & Cryptography Essentials:
• Passwords vs Signatures: Always hash passwords with memory-hard KDFs (\`Argon2id\` or \`bcrypt\`) + per-user CSPRNG salt — never raw SHA-256.
• OAuth 2.0 + PKCE: Use Authorization Code Flow with \`S256\` \`code_challenge\` + CSRF \`state\` token + \`HttpOnly; Secure; SameSite\` cookies; never expose client secrets in browser bundles.
• Injection Defense: Parameterized prepared statements stop SQLi structurally; context-aware output escaping + strict CSP block XSS.
• Post-Quantum Cryptography: NIST FIPS 203 (\`ML-KEM\`) for key encapsulation and FIPS 204 (\`ML-DSA\`) for lattice-based digital signatures defend against harvest-now-decrypt-later attacks.`,
  },
  {
    id: 'phy-gravity-relativity',
    category: 'Physics',
    keywords: ['gravity', 'gravitational', 'newton', 'general relativity', 'spacetime', 'orbit', 'escape velocity'],
    minScore: 1,
    answer: `Gravity — Classical & General Relativity Explained:
• Newtonian Gravitation: Every mass attracts every other mass with force \`F = G · (m₁ · m₂) / r²\`, where \`G ≈ 6.674 × 10⁻¹¹ N·m²/kg²\`. Near Earth's surface, gravitational acceleration is \`g ≈ 9.81 m/s²\`.
• Einstein's General Relativity: Mass and energy curve the 4D fabric of spacetime, and objects in free fall follow geodesics (straightest possible paths) through that curved geometry.
• Escape Velocity: To break free from a planet's gravity well, an object needs \`v_e = √(2GM / r)\` (~11.19 km/s on Earth).`,
  },
  {
    id: 'cs-python-software',
    category: 'Python',
    keywords: ['python script', 'python app', 'build with python', 'fastapi', 'flask', 'python software'],
    minScore: 1,
    answer: `Modern Python Software Engineering Architecture:
• Clean Project Setup: Use Python 3.12+ with \`uv\` or \`venv\`, type hints (\`typing\` / \`pydantic\`), and modular separation (\`routes/\`, \`services/\`, \`models/\`).
• FastAPI Microservice: Async handlers, automatic OpenAPI docs at \`/docs\`, and Pydantic validation make building APIs and AI tools fast and type-safe.
• CLI & Automation: Combine \`typer\` or \`argparse\` with \`pathlib\` and \`asyncio\` for clean cross-platform utilities.`,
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
  },
];

export function findDeepKnowledgeFallback(
  query: string,
  asksForCode = false
): { text: string; category: string; toolsUsed: string[] } | null {
  const lower = query.toLowerCase();
  let best: DeepKnowledgeTopic | null = null;
  let bestScore = 0;

  for (const topic of DEEP_ACCURACY_TOPICS) {
    let score = 0;
    for (const kw of topic.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (score >= topic.minScore && score > bestScore) {
      bestScore = score;
      best = topic;
    }
  }

  if (!best) return null;

  const text =
    asksForCode && best.codeExample
      ? `${best.answer}\n\n${best.codeExample}`
      : best.answer;

  return {
    text,
    category: best.category,
    toolsUsed: ['ASSF Deep Knowledge Core'],
  };
}
