// الاتصال بـ Claude API مباشرة من المتصفح. المفتاح محفوظ بس على هاد الجهاز (localStorage).
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = 'claude-opus-5-5';
// أسعار بالدولار لكل مليون توكن (Claude Opus 5.5)
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5, search: 0.01 };

const LS = {
  key: 'resindle.apiKey',
  cost: 'resindle.cost',
};

export const getKey = () => localStorage.getItem(LS.key) || '';
export const setKey = (k) => (k ? localStorage.setItem(LS.key, k.trim()) : localStorage.removeItem(LS.key));

function client() {
  const apiKey = getKey();
  if (!apiKey) throw new NoKeyError();
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

export class NoKeyError extends Error { constructor() { super('no key'); this.name = 'NoKeyError'; } }

// ------------------------------------------------------------------ cost tracking
export function getCost() {
  const month = new Date().toISOString().slice(0, 7);
  const c = JSON.parse(localStorage.getItem(LS.cost) || '{}');
  if (c.month !== month) return { month, monthUsd: 0, totalUsd: c.totalUsd || 0, tasks: 0 };
  return { month, monthUsd: c.monthUsd || 0, totalUsd: c.totalUsd || 0, tasks: c.tasks || 0 };
}
function addCost(usd, task) {
  const c = getCost();
  c.monthUsd += usd; c.totalUsd += usd; if (task) c.tasks += 1;
  localStorage.setItem(LS.cost, JSON.stringify(c));
  if (usd) { const b = budget(); if (b.credit != null) { b.spent = (b.spent || 0) + usd; setBudget(b); } }
  dispatchEvent(new CustomEvent('resindle-cost', { detail: c }));
}
// ------------------------------------------------------------------ الرصيد والحد الشهري (بالمكتب)
const LS_BUDGET = 'resindle.budget';
export function budget() { try { return JSON.parse(localStorage.getItem(LS_BUDGET) || '{}'); } catch { return {}; } }
function setBudget(b) { localStorage.setItem(LS_BUDGET, JSON.stringify(b)); }
// شحنت رصيد جديد: بنبلّش العد من الصفر
export function setCredit(amount) { const b = budget(); setBudget(amount > 0 ? { ...b, credit: amount, spent: 0, out: false } : { cap: b.cap }); dispatchEvent(new CustomEvent('resindle-cost')); }
export function setMonthlyCap(v) { setBudget({ ...budget(), cap: v > 0 ? v : undefined }); dispatchEvent(new CustomEvent('resindle-cost')); }
export function remaining() { const b = budget(); return b.out ? 0 : b.credit != null ? Math.max(0, b.credit - (b.spent || 0)) : null; }
const usd$ = (x) => '$' + x.toFixed(x < 10 ? 2 : 0);
// قبل الشغل الغالي: السعر التقريبي + سؤال
export function confirmCost(what, est) {
  const rem = remaining(), b = budget(), c = getCost();
  let m = `${what}\n\n💰 التكلفة التقريبية: حوالي ${usd$(est)}`;
  if (rem != null) m += `\nضل معك تقريبًا: ${usd$(rem)}`;
  if (rem != null && rem < est) m += `\n\n⚠️ الرصيد ممكن ما يكفي — الأحسن تشحني أول (platform.claude.com ← Billing).`;
  if (b.cap && c.monthUsd + est > b.cap) m += `\n\n⚠️ هيك بتتجاوزي الحد الشهري اللي حطيتيه (${usd$(b.cap)}). صرفتي هالشهر ${usd$(c.monthUsd)}.`;
  return confirm(m + '\n\nنكمل؟');
}
// قبل أي شغل: إذا الحد الشهري خلص أو الرصيد خلص، بنسأل (مرة كل 15 دقيقة)
let okUntil = 0;
function guard() {
  if (Date.now() < okUntil) return;
  const b = budget(), c = getCost(), rem = remaining();
  let why = '';
  if (b.cap && c.monthUsd >= b.cap) why = `وصلتي للحد الشهري اللي حطيتيه (${usd$(b.cap)}). صرفتي هالشهر ${usd$(c.monthUsd)}.`;
  else if (rem != null && rem <= 0.05) why = 'حسب حساب المكتب، الرصيد بحساب Claude خلص أو قرّب يخلص.';
  if (!why) return;
  if (!confirm(why + '\n\nبدك الموظفات يكملوا شغل؟')) { const e = new Error('انوقف — الحد/الرصيد'); e.name = 'BudgetStop'; throw e; }
  okUntil = Date.now() + 15 * 60e3;
}

export function resetCost() { localStorage.removeItem(LS.cost); addCost(0); }
function usageUsd(u) {
  if (!u) return 0;
  return ((u.input_tokens || 0) * PRICE.input + (u.output_tokens || 0) * PRICE.output +
    (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / 1e6 +
    (u.server_tool_use?.web_search_requests || 0) * PRICE.search;
}

// ------------------------------------------------------------------ errors → رسالة مفهومة
export function explainError(e) {
  if (e instanceof NoKeyError) return 'لازم تحط/ي مفتاح Claude API بالإعدادات ⚙️ أول.';
  if (e?.name === 'BudgetStop') return 'انوقف الشغل عشان الرصيد/الحد الشهري. بتقدري تغيّريهن من ⚙️ ← 💰.';
  if (e?.name === 'AbortError' || e instanceof Anthropic.APIUserAbortError) return 'انوقف الشغل.';
  if (e instanceof Anthropic.AuthenticationError) return 'المفتاح مش صحيح أو انلغى. افحص/ي المفتاح بالإعدادات ⚙️.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'المفتاح ما إله صلاحية لهاد الموديل. افحص/ي الحساب بـ Claude Console.';
  if (e instanceof Anthropic.RateLimitError) return 'ضغط كبير على الحساب (Rate limit). استنى/ي دقيقة وجرب/ي كمان مرة.';
  if (e instanceof Anthropic.BadRequestError) {
    const m = String(e.message || '');
    if (/credit|balance|billing/i.test(m)) { setBudget({ ...budget(), out: true }); dispatchEvent(new CustomEvent('resindle-cost')); return '💳 الرصيد بحساب Claude خلص. اشحني من platform.claude.com ← Billing ← Add credits، وبعدين بالمكتب ⚙️ ← 💰 اكتبي قديش شحنتي. كلشي محفوظ وما ضاع إشي.'; }
    return 'في مشكلة بالطلب: ' + m.slice(0, 200);
  }
  if (e instanceof Anthropic.APIConnectionError) return 'ما في اتصال بالإنترنت أو الخدمة مش متاحة هلأ. جرب/ي كمان شوي.';
  if (e instanceof Anthropic.InternalServerError || e?.status === 529) return 'الخدمة مضغوطة هلأ. جرب/ي كمان شوي.';
  return 'صار خطأ: ' + String(e?.message || e).slice(0, 200);
}

// ------------------------------------------------------------------ test key (مجاني — ما بيصرف توكنز)
export async function testKey() {
  const m = await client().models.retrieve(MODEL);
  return m?.display_name || MODEL;
}

// ------------------------------------------------------------------ run one agent turn
// system: Array<{type:'text', text, cache_control?}>, messages: [{role, content}]
export async function runAgent({ system, messages, web = false, onText, signal, schema = null, maxTokens = 12000, countTask = true }) {
  const c = client();
  guard();
  let msgs = messages.slice();
  let text = '';
  let usd = 0;
  const sources = [];
  for (let round = 0; round < 5; round++) {
    const params = {
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: msgs,
      output_config: schema ? { effort: 'medium', format: { type: 'json_schema', schema } } : { effort: 'medium' },
      cache_control: { type: 'ephemeral' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    };
    if (web) params.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }];
    const stream = c.beta.messages.stream(params, { signal });
    stream.on('text', (t) => { text += t; onText?.(text); });
    const msg = await stream.finalMessage();
    usd += usageUsd(msg.usage);
    for (const b of msg.content) {
      if (b.type === 'text' && b.citations) for (const ci of b.citations) if (ci.url && !sources.some(s => s.url === ci.url)) sources.push({ url: ci.url, title: ci.title || ci.url });
    }
    if (msg.stop_reason === 'pause_turn') { msgs = [...msgs, { role: 'assistant', content: msg.content }]; continue; }
    addCost(usd, countTask);
    if (msg.stop_reason === 'refusal') {
      return { text: text || 'اعتذر، ما بقدر أساعد بهاد الطلب بالشكل هاد. جرب/ي تصيغيه بطريقة ثانية.', stop: 'refusal', usd, sources };
    }
    if (msg.stop_reason === 'max_tokens') text += '\n\n_(الجواب طويل وانقطع — اطلب/ي "كمّلي")_';
    return { text, stop: msg.stop_reason, usd, sources };
  }
  addCost(usd, countTask);
  return { text, stop: 'pause_turn', usd, sources };
}
