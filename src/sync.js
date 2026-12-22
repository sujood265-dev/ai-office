// ☁️ ذاكرة دائمة: نسخة من التدريب والمحادثات والمعلومات بريبو GitHub خاص (private) لصاحبة الشركة.
// هيك ما بيضيع إشي إذا Safari مسح البيانات، ونفس الذاكرة على الآيباد والآيفون.
// التوكن (fine-grained، بس لهاد الريبو، Contents: read & write) بينحفظ بس على الجهاز.

const LS_CFG = 'resindle.gh';
const LS_META = 'resindle.syncMeta';
export const DOCS = {
  training: { path: 'training.json', key: 'resindle.training' },
  threads: { path: 'threads.json', key: 'resindle.threads' },
  notes: { path: 'notes.json', key: 'resindle.notes' },
};
const API = 'https://api.github.com';

const cfg = () => { try { return JSON.parse(localStorage.getItem(LS_CFG) || '{}'); } catch { return {}; } };
const meta = () => { try { return JSON.parse(localStorage.getItem(LS_META) || '{}'); } catch { return {}; } };
const setMeta = (m) => localStorage.setItem(LS_META, JSON.stringify(m));
export const syncOn = () => !!(cfg().repo && cfg().token);
export const syncStatus = () => meta()._status || '';

function b64(str) { const by = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < by.length; i += 0x8000) s += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(b) { const s = atob(b.replace(/\n/g, '')); const by = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) by[i] = s.charCodeAt(i); return new TextDecoder().decode(by); }

export class SyncError extends Error { constructor(m, status) { super(m); this.status = status; } }
async function gh(path, { method = 'GET', body, raw = false, c = cfg() } = {}) {
  let r;
  try {
    r = await fetch(`${API}${path}`, { method, cache: 'no-store', headers: { Authorization: `Bearer ${c.token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new SyncError('ما في اتصال بالإنترنت', 0); }
  if (r.status === 404 && method === 'GET') return null;
  if (!r.ok) {
    let m = ''; try { m = (await r.json()).message || ''; } catch {}
    if (r.status === 401) throw new SyncError('التوكن مش صحيح أو انتهى', 401);
    if (r.status === 403 || r.status === 404) throw new SyncError('التوكن ما إله صلاحية على الريبو (لازم Contents: Read and write) ' + m, r.status);
    throw new SyncError(`GitHub: ${r.status} ${m}`, r.status);
  }
  return raw ? r.text() : r.json();
}

export function explainSync(e) { return e?.message || String(e); }

// فحص الإعداد: الريبو لازم يكون خاص وفي صلاحية كتابة
export async function testSync(repo, token) {
  const c = { repo: repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''), token: token.trim() };
  if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo)) throw new SyncError('اسم الريبو لازم يكون بالشكل: اسم-الحساب/اسم-الريبو');
  const r = await gh(`/repos/${c.repo}`, { c });
  if (!r) throw new SyncError('ما لقيت الريبو — تأكدي من الاسم وإنه التوكن إله صلاحية عليه');
  if (!r.private) throw new SyncError('⚠️ الريبو عام (public)! لازم يكون خاص (private) عشان معلوماتك تضل إلك.');
  if (r.permissions && !r.permissions.push) throw new SyncError('التوكن بيقدر يقرا بس — لازم Contents: Read and write');
  localStorage.setItem(LS_CFG, JSON.stringify(c));
  return c.repo;
}
export function clearSync() { localStorage.removeItem(LS_CFG); localStorage.removeItem(LS_META); }

// ---------------------------------------------------------------- push / pull
const timers = {};
let mergers = {};
export function registerMergers(m) { mergers = { ...mergers, ...m }; }

export function markChanged(name) {
  const m = meta(); (m[name] ||= {}).localAt = Date.now(); setMeta(m);
  if (!syncOn()) return;
  clearTimeout(timers[name]); timers[name] = setTimeout(() => push(name).catch((e) => status('⚠️ ' + explainSync(e))), 2500);
}
function status(s) { const m = meta(); m._status = s; m._at = Date.now(); setMeta(m); dispatchEvent(new CustomEvent('resindle-sync', { detail: s })); }

async function remote(name) {
  const c = cfg(), d = DOCS[name];
  const j = await gh(`/repos/${c.repo}/contents/${d.path}`);
  if (!j) return null;
  const txt = j.encoding === 'base64' && j.content ? unb64(j.content) : await gh(`/repos/${c.repo}/contents/${d.path}`, { raw: true });
  let doc = null; try { doc = JSON.parse(txt); } catch {}
  return { sha: j.sha, doc };
}
export async function push(name, retry = true) {
  const c = cfg(), d = DOCS[name]; if (!syncOn()) return;
  const m = meta(), localAt = m[name]?.localAt || Date.now();
  const body = { message: `office: ${name} ${new Date(localAt).toISOString()}`, content: b64(JSON.stringify({ updatedAt: localAt, data: localStorage.getItem(d.key) ?? '' })) };
  if (m[name]?.sha) body.sha = m[name].sha;
  try {
    const r = await gh(`/repos/${c.repo}/contents/${d.path}`, { method: 'PUT', body });
    const m2 = meta(); m2[name] = { ...m2[name], sha: r.content.sha, syncedAt: Date.now() }; setMeta(m2);
    status('✅ محفوظ بالذاكرة الدائمة ' + new Date().toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    if (retry && (e.status === 409 || e.status === 422)) { const rm = await remote(name); const m2 = meta(); m2[name] = { ...m2[name], sha: rm?.sha }; setMeta(m2); return push(name, false); }
    throw e;
  }
}
// بالفتح: بنجيب من GitHub. أول مرة بندمج، بعدها الأحدث بيربح.
export async function pullAll() {
  if (!syncOn()) return false;
  let changed = false;
  for (const name of Object.keys(DOCS)) {
    const d = DOCS[name], m = meta(), mine = m[name] || {};
    const r = await remote(name);
    if (!r?.doc) { if (localStorage.getItem(d.key)) { mine.localAt ||= Date.now(); setMeta({ ...m, [name]: mine }); await push(name); } continue; }
    const m2 = meta(); m2[name] = { ...mine, sha: r.sha }; setMeta(m2);
    const localData = localStorage.getItem(d.key);
    if (!mine.syncedAt && localData && mergers[name]) {        // أول مزامنة على هاد الجهاز: دمج
      localStorage.setItem(d.key, mergers[name](localData, r.doc.data)); changed = true;
      m2[name].localAt = Date.now(); setMeta(m2); await push(name);
    } else if ((r.doc.updatedAt || 0) > (mine.localAt || 0)) {  // GitHub أحدث
      localStorage.setItem(d.key, r.doc.data); changed = true;
      m2[name].localAt = r.doc.updatedAt; m2[name].syncedAt = Date.now(); setMeta(m2);
    } else if ((mine.localAt || 0) > (r.doc.updatedAt || 0)) {  // الجهاز أحدث
      await push(name);
    } else { m2[name].syncedAt = Date.now(); setMeta(m2); }
  }
  status('✅ الذاكرة متزامنة ' + new Date().toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' }));
  if (changed) dispatchEvent(new CustomEvent('resindle-pulled'));
  return changed;
}
export const syncRepo = () => cfg().repo || '';
