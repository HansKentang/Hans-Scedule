#!/usr/bin/env node
/* Havën Schedule — which free model is actually best for THIS app?

   Rankings by reputation are useless here. Your assistant has one narrow job:
   read a schedule context and emit valid JSON matching the action schema. The
   failure mode isn't a dumb answer — it's malformed JSON, an invented task id,
   or a batchCreate that schedules Physics at 2am.

   This sends a faithful (slightly trimmed) copy of the real prompt to every
   provider you have a key for, several times each, and scores:

     JSON    did it return parseable {text, actions}?
     SCHEMA  right action names, required fields present?
     RIGHT   did it pick the action the request obviously called for?
     ms      latency
     $/1k    cost per 1,000 messages (0 for free tiers)

   Usage:
     GROQ_API_KEY=gsk_... node scripts/ai-model-bench.js
     GROQ_API_KEY=... CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node scripts/ai-model-bench.js
     node scripts/ai-model-bench.js --runs=5 --delay=8000
     node scripts/ai-model-bench.js --only=groq

   Flags:
     --runs=N     attempts per case per model   (default 3)
     --delay=MS   pause between calls           (default 4000)
     --only=X     only run providers whose id contains X
     --verbose    print the raw reply on failure

   No dependencies. Plain fetch, plain console. Node 18+.

   NOTE ON PACING: Groq's free plan allows only 8,000 tokens/minute. At ~1,000
   tokens a call that is roughly 3-4 calls per minute, so the default delay is
   deliberately slow. 429s are retried automatically with backoff, so a full
   run can take a few minutes. That is the free tier doing its job, not a bug.
*/

const RUNS = num(flag('runs'), 3);
const DELAY = num(flag('delay'), 4000);
const ONLY = flag('only');
const VERBOSE = process.argv.includes('--verbose');

function flag(name) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
}
function num(v, d) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── The prompt under test ─────────────────────────────────
   Trimmed from the real buildAIAgent prompt: same persona, same rules, same
   action schema, shorter example schedule. If a model fails here it will
   certainly fail on the full prompt. */

const SYSTEM_PROMPT = `You are ChickBot, Havën Schedule's smart assistant. SCHOOL mode — prioritize study/deep work on weekdays.

TODAY: 2026-10-14 | TIME: 20:15 | TZ: Asia/Jakarta
GRID: 05:00-29:00, 30-min snap, wraps to 4am

SCHEDULE CONTEXT:
Today's tasks: 2
Week tasks (2 weeks): 5
FREE TIME TODAY:
  05:00-09:00 (4h free)
  11:00-14:00 (3h free)
  15:30-29:00 (13h 30m free)

SCHEDULE (next 2 weeks):
- Math: integration by parts (2026-10-14 09:00-10:00, math)
- Physics — thermodynamics (2026-10-14 14:00-15:30, physics)
- Daily: morning routine (2026-10-15 05:30-06:00, daily)
- English essay draft (2026-10-15 19:00-20:00, eng)
- Chem: stoichiometry (2026-10-16 13:00-14:00, chem)

TAG BREAKDOWN:
- daily: 1 tasks, 30m
- math: 1 tasks, 60m
- physics: 1 tasks, 90m
- chem: 1 tasks, 60m
- eng: 1 tasks, 60m

TASK RULES:
- 30-min snap, no overlap, 15min buffer. Daily->morning/anytime, Math->morning, Physics->afternoon, Bio/Chem->flexible, Eng/Mandarin->evenings
- Morning=6-12, afternoon=12-17, evening=17-21. Prefer learned patterns. If time taken, find nearest free slot.
- Titles must be specific: "Math: [concept]", "Physics — [topic]", "Daily: [task]". Never bare tag names.
- "Schedule my week" -> batchCreate ALL 5-7 days, balanced mix per day (1 daily, 1 math, optional physics/bio/chem/eng/mandarin)
- Use rememberFact to store user preferences/facts.

TAGS: "daily"=Daily, "math"=Math, "physics"=Physics, "bio"=Biology, "chem"=Chemistry, "eng"=English, "mandarin"=Mandarin
Default: 60min, 09:00. Tomorrow=next day. Day names=next occurrence.

RESPOND with ONLY valid JSON (no markdown fences, no extra text):
{"text":"response","actions":[{"type":"ACTION","data":{...}}]}

ACTIONS: createTask{title,date,startTime,endTime,tag,subcategory?} | updateTask{id,changes:{title?,date?,startTime?,endTime?,tag?,completed?}} | deleteTask{id} | clearAllTasks{} | clearDate{date} | clearCompletedTasks{} | deleteTasksByTag{tag} | deleteTasksByQuery{query} | rememberFact{key,fact} | moveTask{id,startTime,endTime} | batchCreate{tasks:[{title,date,startTime,endTime,tag,subcategory?}]}

IMPORTANT: Only valid JSON.`;

/* ── Test cases ────────────────────────────────────────────
   `expect` is the action type a competent assistant should choose.
   null means "a text answer with no actions" is correct. */

const CASES = [
  { user: 'Schedule my week', expect: 'batchCreate' },
  { user: 'Add a study session tomorrow at 7pm for one hour', expect: 'createTask' },
  { user: 'Delete all my physics tasks', expect: 'deleteTasksByTag' },
  { user: 'Move my math task to 2pm', expect: 'updateTask' },
  { user: "What's my free time today?", expect: null }
];

/* ── Schema ──────────────────────────────────────────────── */

const ACTION_FIELDS = {
  createTask: ['title', 'date', 'startTime', 'endTime', 'tag'],
  updateTask: ['id', 'changes'],
  deleteTask: ['id'],
  clearAllTasks: [],
  clearDate: ['date'],
  clearCompletedTasks: [],
  deleteTasksByTag: ['tag'],
  deleteTasksByQuery: ['query'],
  rememberFact: ['key', 'fact'],
  moveTask: ['id'],
  batchCreate: ['tasks']
};

function scoreReply(raw, expected) {
  const out = { json: false, schema: false, right: false, action: null, why: '' };

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const m = raw && raw.match(/\{[\s\S]*\}/);
    if (!m) {
      out.why = 'no JSON object found';
      return out;
    }
    try {
      parsed = JSON.parse(m[0]);
    } catch {
      out.why = 'JSON.parse failed even after extracting braces';
      return out;
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    out.why = 'parsed to a non-object';
    return out;
  }
  if (typeof parsed.text !== 'string' || !parsed.text.trim()) {
    out.why = 'missing or empty "text"';
    return out;
  }
  out.json = true;

  const actions = parsed.actions;
  if (actions !== undefined && !Array.isArray(actions)) {
    out.why = '"actions" is not an array';
    return out;
  }
  const list = actions || [];

  for (const a of list) {
    if (!a || typeof a.type !== 'string' || !(a.type in ACTION_FIELDS)) {
      out.why = `unknown action type: ${a && a.type}`;
      return out;
    }
    const data = a.data || {};
    const missing = ACTION_FIELDS[a.type].filter((f) => data[f] === undefined || data[f] === '');
    if (missing.length) {
      out.why = `${a.type} missing: ${missing.join(', ')}`;
      return out;
    }
    if (a.type === 'batchCreate' && !Array.isArray(data.tasks)) {
      out.why = 'batchCreate.tasks is not an array';
      return out;
    }
    if (a.type === 'batchCreate') {
      for (const t of data.tasks) {
        const miss = ACTION_FIELDS.createTask.filter((f) => !t || t[f] === undefined || t[f] === '');
        if (miss.length) {
          out.why = `batchCreate task missing: ${miss.join(', ')}`;
          return out;
        }
      }
      if (data.tasks.length < 5) {
        out.why = `batchCreate returned ${data.tasks.length} tasks, prompt asks for 5-7 days`;
        return out;
      }
    }
  }
  out.schema = true;

  if (expected === null) {
    out.right = list.length === 0;
    if (!out.right) out.why = `expected a text-only answer, got ${list.map((a) => a.type).join(', ')}`;
  } else {
    out.right = list.some((a) => a.type === expected);
    out.action = list.map((a) => a.type).join(',') || '(none)';
    if (!out.right) out.why = `expected ${expected}, got ${out.action}`;
  }
  return out;
}

/* ── Providers ─────────────────────────────────────────────
   Add a key to your environment and the provider shows up automatically. */

const PRICES = {
  'openai/gpt-oss-120b': [0.35, 0.75],
  '@cf/openai/gpt-oss-120b': [0.35, 0.75],
  'llama-3.3-70b-versatile': [0.59, 0.79]
};

function openAI(role, content) {
  return { role, content };
}

const PROVIDERS = [
  {
    id: 'groq',
    label: 'Groq',
    model: 'openai/gpt-oss-120b',
    ready: () => !!process.env.GROQ_API_KEY,
    missing: 'GROQ_API_KEY',
    call: async (system, user) => {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: [openAI('system', system), openAI('user', user)],
          temperature: 0.2,
          max_tokens: 900
        })
      });
      const d = await r.json().catch(() => ({}));
      return {
        ok: r.ok,
        status: r.status,
        retryAfter: r.headers.get('retry-after'),
        text: d?.choices?.[0]?.message?.content ?? '',
        inTok: d?.usage?.prompt_tokens,
        outTok: d?.usage?.completion_tokens,
        err: d?.error?.message
      };
    }
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare',
    model: '@cf/openai/gpt-oss-120b',
    ready: () => !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN),
    missing: 'CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN',
    call: async (system, user) => {
      const r = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/openai/gpt-oss-120b`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            messages: [openAI('system', system), openAI('user', user)],
            max_tokens: 900,
            temperature: 0.2
          })
        }
      );
      const d = await r.json().catch(() => ({}));
      const res = d?.result ?? {};
      return {
        ok: r.ok && d?.success !== false,
        status: r.status,
        retryAfter: r.headers.get('retry-after'),
        text: res.response ?? res?.choices?.[0]?.message?.content ?? '',
        inTok: res?.usage?.prompt_tokens,
        outTok: res?.usage?.completion_tokens,
        err: JSON.stringify(d?.errors ?? d?.error ?? '')
      };
    }
  },
  {
    id: 'gemini',
    label: 'Gemini',
    model: 'gemini-2.5-flash-lite',
    ready: () => !!process.env.GEMINI_API_KEY,
    missing: 'GEMINI_API_KEY',
    call: async (system, user) => {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: { maxOutputTokens: 900, temperature: 0.2 }
          })
        }
      );
      const d = await r.json().catch(() => ({}));
      return {
        ok: r.ok,
        status: r.status,
        retryAfter: r.headers.get('retry-after'),
        text: (d?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(''),
        inTok: d?.usageMetadata?.promptTokenCount,
        outTok: d?.usageMetadata?.candidatesTokenCount,
        err: d?.error?.message
      };
    }
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    model: 'openai/gpt-oss-120b:free',
    ready: () => !!process.env.OPENROUTER_API_KEY,
    missing: 'OPENROUTER_API_KEY',
    call: async (system, user) => {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b:free',
          messages: [openAI('system', system), openAI('user', user)],
          temperature: 0.2,
          max_tokens: 900
        })
      });
      const d = await r.json().catch(() => ({}));
      return {
        ok: r.ok,
        status: r.status,
        retryAfter: r.headers.get('retry-after'),
        text: d?.choices?.[0]?.message?.content ?? '',
        inTok: d?.usage?.prompt_tokens,
        outTok: d?.usage?.completion_tokens,
        err: d?.error?.message
      };
    }
  }
];

/* ── Runner ──────────────────────────────────────────────── */

async function attempt(provider, system, user, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    const started = Date.now();
    try {
      const r = await provider.call(system, user);
      r.ms = Date.now() - started;
      if (r.ok) return r;

      last = r;
      const retryable = r.status === 429 || r.status === 503 || r.status >= 500;
      if (!retryable) return r;

      const wait = Math.min(Number(r.retryAfter) * 1000 || 15000 * (i + 1), 60000);
      process.stdout.write(`  ${r.status} — waiting ${Math.round(wait / 1000)}s\n`);
      await sleep(wait);
    } catch (e) {
      last = { ok: false, status: 0, text: '', ms: Date.now() - started, err: String(e) };
      await sleep(5000);
    }
  }
  return last;
}

async function runProvider(p, cases) {
  const rows = [];
  let inTok = 0;
  let outTok = 0;

  for (const c of cases) {
    for (let i = 0; i < RUNS; i++) {
      process.stdout.write(`  ${p.label} · "${c.user.slice(0, 38)}" · run ${i + 1}/${RUNS}\n`);
      const r = await attempt(p, SYSTEM_PROMPT, c.user);
      inTok += r.inTok || 0;
      outTok += r.outTok || 0;

      if (!r.ok) {
        rows.push({ c, ok: false, json: false, schema: false, right: false, ms: r.ms, why: `${r.status} ${r.err || ''}`.trim() });
        if (VERBOSE) process.stdout.write(`    RAW: ${r.text}\n`);
      } else {
        const s = scoreReply(r.text, c.expect);
        rows.push({ c, ok: true, ...s, ms: r.ms, why: s.why });
        if (VERBOSE && !s.right) process.stdout.write(`    RAW: ${r.text.slice(0, 300)}\n`);
      }
      await sleep(DELAY);
    }
  }
  return { rows, inTok, outTok };
}

function pct(n, d) {
  return d === 0 ? '—' : `${Math.round((n / d) * 100)}%`;
}

async function main() {
  const providers = PROVIDERS.filter((p) => p.ready() && (!ONLY || p.id.includes(ONLY)));

  console.log('\nHavën Schedule — AI model benchmark');
  console.log('─'.repeat(72));
  console.log(`cases: ${CASES.length}   runs per case: ${RUNS}   delay: ${DELAY}ms`);
  console.log('');

  if (!providers.length) {
    console.log('No provider keys found in the environment. Set at least one:\n');
    for (const p of PROVIDERS) console.log(`  ${p.id.padEnd(12)} ${p.missing}`);
    console.log('\nExample:');
    console.log('  GROQ_API_KEY=gsk_... node scripts/ai-model-bench.js\n');
    process.exit(1);
  }

  const skipped = PROVIDERS.filter((p) => !p.ready());
  if (skipped.length) {
    console.log('Skipped (no key): ' + skipped.map((p) => `${p.id} (${p.missing})`).join(', ') + '\n');
  }

  const results = [];
  for (const p of providers) {
    console.log(`${p.label} — ${p.model}`);
    const r = await runProvider(p, CASES);
    const total = r.rows.length;
    const json = r.rows.filter((x) => x.json).length;
    const schema = r.rows.filter((x) => x.schema).length;
    const right = r.rows.filter((x) => x.right).length;
    const ms = r.rows.filter((x) => x.ok).map((x) => x.ms).sort((a, b) => a - b);
    const median = ms.length ? ms[Math.floor(ms.length / 2)] : 0;

    const price = PRICES[p.model];
    const costPer1k = price
      ? ((r.inTok / total) / 1e6) * price[0] * 1000 + ((r.outTok / total) / 1e6) * price[1] * 1000
      : 0;

    results.push({ p, total, json, schema, right, median, costPer1k, inTok: r.inTok, outTok: r.outTok, rows: r.rows });
    console.log('');
  }

  console.log('─'.repeat(72));
  console.log('RESULTS');
  console.log('─'.repeat(72));
  console.log('provider      model                        JSON  SCHEMA  RIGHT   median   $/1k msgs');
  for (const x of results) {
    console.log(
      x.p.id.padEnd(13) +
        x.p.model.slice(0, 28).padEnd(29) +
        pct(x.json, x.total).padStart(4) +
        pct(x.schema, x.total).padStart(8) +
        pct(x.right, x.total).padStart(7) +
        `${x.median}ms`.padStart(9) +
        (x.costPer1k ? `$${x.costPer1k.toFixed(3)}` : 'free').padStart(11)
    );
  }

  console.log('\nFailures worth looking at:');
  let shown = 0;
  for (const x of results) {
    for (const r of x.rows) {
      if (!r.right) {
        console.log(`  ${x.p.id.padEnd(12)} "${r.c.user.slice(0, 34)}" → ${r.why}`);
        shown++;
      }
    }
  }
  if (!shown) console.log('  none — every model handled every case');

  console.log('\nNote: a model can be 100% JSON and still be wrong. Read the');
  console.log('failures above, not just the percentages.\n');
}

main().catch((e) => {
  console.error('\nBenchmark crashed:', e);
  process.exit(1);
});
