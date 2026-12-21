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
  dispatchEvent(new CustomEvent('resindle-cost', { detail: c }));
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
  if (e?.name === 'AbortError' || e instanceof Anthropic.APIUserAbortError) return 'انوقف الشغل.';
  if (e instanceof Anthropic.AuthenticationError) return 'المفتاح مش صحيح أو انلغى. افحص/ي المفتاح بالإعدادات ⚙️.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'المفتاح ما إله صلاحية لهاد الموديل. افحص/ي الحساب بـ Claude Console.';
  if (e instanceof Anthropic.RateLimitError) return 'ضغط كبير على الحساب (Rate limit). استنى/ي دقيقة وجرب/ي كمان مرة.';
  if (e instanceof Anthropic.BadRequestError) {
    const m = String(e.message || '');
    if (/credit|balance|billing/i.test(m)) return 'الرصيد خلص بالحساب. اشحن/ي رصيد من Claude Console → Billing.';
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
