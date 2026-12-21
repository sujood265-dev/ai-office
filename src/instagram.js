// ربط الإنستغرام — مباشرة من المتصفح. بندعم طريقتين:
//  • Unified login (التطبيقات الجديدة): graph.facebook.com + Business Integration System User token + /{ig-id}
//  • Instagram login (تطبيقات قديمة): graph.instagram.com + Instagram User token (60 يوم) + /me
// التوكن بينحفظ بس على هاد الجهاز (localStorage). ولا إشي بينشر أو بينبعت بدون موافقة صريحة.
// ملاحظة تقنية: بنستعمل بس طلبات "بسيطة" (GET + POST form) لأنه graph.instagram.com ما بيدعم preflight بشكل ثابت.

const HOSTS = { fb: 'https://graph.facebook.com', ig: 'https://graph.instagram.com' };
const V = 'v27.0';
const LS_TOKEN = 'resindle.igToken';
const LS_META = 'resindle.igMeta';

export const igToken = () => localStorage.getItem(LS_TOKEN) || '';
export const igMeta = () => { try { return JSON.parse(localStorage.getItem(LS_META) || '{}'); } catch { return {}; } };
const setMeta = (m) => localStorage.setItem(LS_META, JSON.stringify({ ...igMeta(), ...m }));
export function setIgToken(t) {
  if (!t) { localStorage.removeItem(LS_TOKEN); localStorage.removeItem(LS_META); return; }
  localStorage.setItem(LS_TOKEN, t.trim());
  localStorage.setItem(LS_META, JSON.stringify({ savedAt: Date.now() }));
}

export class IgError extends Error {
  constructor(e, status) { super(e?.message || 'Instagram error'); this.name = 'IgError'; this.code = e?.code; this.sub = e?.error_subcode; this.status = status; }
}

async function call(path, { method = 'GET', params = {}, signal, token = igToken(), version = true, mode = igMeta().mode || 'ig' } = {}) {
  if (!token) throw new IgError({ message: 'no token', code: 'NO_TOKEN' });
  const url = new URL(`${HOSTS[mode]}${version ? '/' + V : ''}/${path.replace(/^\//, '')}`);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v == null) continue;
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    (method === 'GET' ? url.searchParams : body).set(k, s);
  }
  (method === 'GET' ? url.searchParams : body).set('access_token', token);
  let r;
  try { r = await fetch(url, method === 'GET' ? { signal } : { method, body, signal }); }
  catch (e) { if (e?.name === 'AbortError') throw e; throw new IgError({ message: 'network', code: 'NET' }); }
  let j = null; try { j = await r.json(); } catch {}
  if (!r.ok || j?.error) throw new IgError(j?.error || { message: 'HTTP ' + r.status }, r.status);
  return j;
}

export function explainIg(e) {
  if (e?.name === 'AbortError') return 'انوقف.';
  if (e?.code === 'NO_TOKEN') return 'لازم تربط/ي الإنستغرام من الإعدادات ⚙️ أول.';
  if (e?.code === 'NO_ACCOUNT') return e.message;
  if (e?.code === 'NET') return 'ما في اتصال بالإنترنت أو إنستغرام مش متاح هلأ.';
  if (e?.code === 190) return 'التوكن انتهى أو مش صحيح. اعملي توكن جديد من Meta وحطيه بالإعدادات ⚙️.';
  if (e?.code === 10 || e?.code === 200 || e?.code === 3) return 'ما في صلاحية لهاد الإشي. تأكدي إنك فعّلتي كل الصلاحيات لما عملتي التوكن. (' + e.message + ')';
  if (e?.code === 4 || e?.code === 17 || e?.code === 32 || e?.code === 613) return 'طلبات كتير بوقت قصير — استني شوي وجربي كمان مرة.';
  if (e?.code === 9007 || e?.sub === 2207027) return 'الميديا لسا مش جاهزة للنشر — استني دقيقة.';
  if (e?.sub === 2534022) return 'ما بنقدر نرد على هاي الرسالة: مرّ أكتر من 24 ساعة على آخر رسالة من الزبونة.';
  return 'إنستغرام رجّع خطأ: ' + String(e?.message || e).slice(0, 220);
}

// ---------------------------------------------------------------- الحساب والتوكن
const ME_FIELDS = 'username,name,profile_picture_url,followers_count,follows_count,media_count';
// بنعرف نوع التوكن لحاله: أول Unified (فيسبوك)، وإذا ما زبط Instagram login
async function detect(token) {
  let firstErr;
  try {
    const a = await call('me/assigned_instagram_accounts', { token, mode: 'fb' });
    const id = a.data?.[0]?.id;
    if (!id) throw new IgError({ message: 'ما في حساب إنستغرام مربوط بهاد التوكن — لما تعملي Generate token اختاري حساب resindle_.', code: 'NO_ACCOUNT' });
    return { mode: 'fb', userId: String(id) };
  } catch (e) { if (e?.code === 'NO_ACCOUNT' || e?.code === 'NET') throw e; firstErr = e; }
  try {
    const me = await call('me', { token, mode: 'ig', params: { fields: 'user_id' } });
    return { mode: 'ig', userId: String(me.user_id) };
  } catch (e) { throw firstErr?.code === 190 && e?.code === 190 ? e : firstErr || e; }
}
const acct = () => (igMeta().mode === 'fb' ? igMeta().userId : 'me');
export async function igMe(token) {
  let m = igMeta();
  if (token || !m.mode || !m.userId) { const d = await detect(token || igToken()); m = { ...m, ...d }; }
  const me = await call(m.mode === 'fb' ? m.userId : 'me', { token, mode: m.mode, params: { fields: ME_FIELDS + (m.mode === 'ig' ? ',account_type' : '') } });
  me.user_id = m.userId; me.account_type ||= 'BUSINESS';
  if (!token || token === igToken()) setMeta({ mode: m.mode, username: me.username, userId: m.userId, accountType: me.account_type });
  return { ...me, mode: m.mode };
}
async function ready() { if (!igMeta().mode || !igMeta().userId) await igMe(); return acct(); }
// التوكن الطويل بيعيش 60 يوم — بنجدده لحاله إذا صار عمره أكتر من 3 أيام (لازم يكون عمره 24 ساعة على الأقل).
export async function igMaybeRefresh() {
  const t = igToken(); if (!t || igMeta().mode !== 'ig') return false;
  const m = igMeta(), last = m.refreshedAt || m.savedAt || 0;
  if (Date.now() - last < 3 * 864e5) return false;
  try {
    const j = await call('refresh_access_token', { token: t, version: false, mode: 'ig', params: { grant_type: 'ig_refresh_token' } });
    if (j?.access_token) { localStorage.setItem(LS_TOKEN, j.access_token); setMeta({ refreshedAt: Date.now(), expiresAt: Date.now() + (j.expires_in || 5184000) * 1000 }); return true; }
  } catch (e) { setMeta({ refreshError: explainIg(e), refreshTriedAt: Date.now() }); }
  return false;
}
export function igDaysLeft() {
  const m = igMeta(); if (m.mode === 'fb') return null; const base = m.expiresAt || ((m.refreshedAt || m.savedAt || 0) + 60 * 864e5);
  return Math.max(0, Math.round((base - Date.now()) / 864e5));
}

// ---------------------------------------------------------------- القراءة والتحليل
const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count';
export async function igMedia(limit = 12, signal) {
  const j = await call(`${await ready()}/media`, { signal, params: { fields: MEDIA_FIELDS, limit } });
  return j.data || [];
}
export async function igMediaInsights(m, signal) {
  const sets = m.media_product_type === 'REELS'
    ? ['views,reach,saved,shares,total_interactions,ig_reels_avg_watch_time', 'views,reach,saved,shares', 'reach']
    : m.media_product_type === 'STORY' ? ['views,reach,replies,navigation', 'reach']
      : ['views,reach,saved,shares,total_interactions,profile_visits,follows', 'views,reach,saved,shares', 'reach'];
  for (const metric of sets) {
    try {
      const j = await call(`${m.id}/insights`, { signal, params: { metric } });
      const out = {}; for (const d of j.data || []) out[d.name] = d.values?.[0]?.value ?? d.total_value?.value;
      return out;
    } catch (e) { if (e?.name === 'AbortError') throw e; }
  }
  return {};
}
// أرقام الحساب لآخر 28 يوم — كل رقم لحاله عشان إذا واحد مش متاح ما يخرب الباقي
const ACCOUNT_METRICS = ['reach', 'views', 'accounts_engaged', 'total_interactions', 'profile_views', 'likes', 'comments', 'shares', 'saves', 'follows_and_unfollows'];
export async function igAccountInsights(days = 28, signal) {
  const until = Math.floor(Date.now() / 1000), since = until - days * 86400;
  const out = {}, a = await ready();
  await Promise.all(ACCOUNT_METRICS.map(async (metric) => {
    try {
      const j = await call(`${a}/insights`, { signal, params: { metric, period: 'day', metric_type: 'total_value', since, until } });
      const d = j.data?.[0]; if (d) out[metric] = d.total_value?.value ?? null;
    } catch (e) { if (e?.name === 'AbortError') throw e; }
  }));
  return out;
}

// ---------------------------------------------------------------- التعليقات
export async function igComments(mediaId, signal) {
  const j = await call(`${mediaId}/comments`, { signal, params: { fields: 'id,text,username,timestamp,like_count,hidden,replies{id,text,username,timestamp}', limit: 50 } });
  return j.data || [];
}
export const igReply = (commentId, message) => call(`${commentId}/replies`, { method: 'POST', params: { message } });
export const igHide = (commentId, hide = true) => call(commentId, { method: 'POST', params: { hide } });

// ---------------------------------------------------------------- النشر
export async function igPublish({ kind, url, caption, onState, signal }) {
  await ready(); const me = igMeta().userId;
  const p = { caption: caption || undefined };
  if (kind === 'image') p.image_url = url;
  else if (kind === 'reel') { p.media_type = 'REELS'; p.video_url = url; p.share_to_feed = true; }
  else if (kind === 'story-image') { p.media_type = 'STORIES'; p.image_url = url; delete p.caption; }
  else if (kind === 'story-video') { p.media_type = 'STORIES'; p.video_url = url; delete p.caption; }
  onState?.('بجهّز الميديا عند إنستغرام…');
  const c = await call(`${me}/media`, { method: 'POST', params: p, signal });
  // الفيديو بياخد وقت للمعالجة — بنستنى لحد ما يصير FINISHED (لحد 5 دقايق)
  for (let i = 0; i < 60; i++) {
    const s = await call(c.id, { signal, params: { fields: 'status_code,status' } });
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new IgError({ message: 'المعالجة فشلت: ' + (s.status || s.status_code) + ' — تأكدي إنه الرابط عام والملف JPEG/MP4.' });
    onState?.(`إنستغرام عم يعالج الميديا… (${(i + 1) * 5} ثانية)`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  onState?.('بنشر…');
  const done = await call(`${me}/media_publish`, { method: 'POST', params: { creation_id: c.id }, signal });
  let permalink = null;
  try { permalink = (await call(done.id, { params: { fields: 'permalink' } })).permalink; } catch {}
  return { id: done.id, permalink };
}
export async function igPublishLimit() {
  await ready(); const me = igMeta().userId;
  const j = await call(`${me}/content_publishing_limit`, { params: { fields: 'config,quota_usage' } });
  const d = j.data?.[0] || {}; return { used: d.quota_usage ?? 0, total: d.config?.quota_total ?? 100 };
}

// ---------------------------------------------------------------- الرسائل (DM)
export async function igConversations(signal) {
  const j = await call(`${await ready()}/conversations`, { signal, params: { platform: 'instagram', fields: 'id,updated_time,participants,messages.limit(1){message,from,created_time}', limit: 25 } });
  return j.data || [];
}
export async function igMessages(convId, signal) {
  const j = await call(convId, { signal, params: { fields: 'participants,messages.limit(25){id,message,from,to,created_time,attachments,story,shares}' } });
  return { participants: j.participants?.data || [], messages: (j.messages?.data || []).slice().sort((x, y) => new Date(x.created_time) - new Date(y.created_time)) };
}
export const igSendDM = async (igsid, text) => call(`${await ready()}/messages`, { method: 'POST', params: { recipient: { id: igsid }, message: { text } } });
