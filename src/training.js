// 📚 تدريب الفريق: شرح المنتجات (نص + صور)، أسلوب صاحبة الشركة، وأمثلة من كتابتها.
// كلشي بينحفظ على هاد الجهاز، وفي "نقل لجهاز تاني" (ملف) عشان الآيباد والآيفون.
import { CATALOG, catalogText } from './catalog.js';
import { markChanged, syncOn } from './sync.js';
import { confirmCost } from './ai.js';

const LS = 'resindle.training';
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const KINDS = { caption: '📝 كابشن', reply: '💬 رد تعليق', dm: '✉️ رسالة خاص', other: '✨ غير' };

export function loadTraining() {
  try { const t = JSON.parse(localStorage.getItem(LS) || '{}'); return { notes: {}, photos: {}, style: '', examples: [], highlights: [], ...t }; }
  catch { return { notes: {}, photos: {}, style: '', examples: [], highlights: [] }; }
}
function saveTraining(t) {
  t.updatedAt = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(t)); markChanged('training'); return true; }
  catch { return false; }
}
// دمج نسختين (جهازين أو ملف) بدون ما يضيع إشي
export function mergeTraining(aStr, bStr) {
  const P = (x) => { try { return typeof x === 'string' ? JSON.parse(x || '{}') : x || {}; } catch { return {}; } };
  const a = { notes: {}, photos: {}, examples: [], highlights: [], ...P(aStr) }, b = { notes: {}, photos: {}, examples: [], highlights: [], ...P(bStr) };
  const newer = (a.updatedAt || 0) >= (b.updatedAt || 0) ? a : b, older = newer === a ? b : a;
  const m = { ...older, ...newer, notes: { ...older.notes, ...newer.notes }, photos: {} };
  for (const k of new Set([...Object.keys(a.photos), ...Object.keys(b.photos)])) m.photos[k] = [...(a.photos[k] || []), ...(b.photos[k] || [])].filter((ph, i, arr) => arr.findIndex((x) => x.ts === ph.ts) === i);
  m.examples = [...newer.examples, ...older.examples].filter((e, i, arr) => arr.findIndex((x) => x.text === e.text) === i).slice(0, 80);
  m.highlights = [...newer.highlights, ...older.highlights].filter((h, i, arr) => arr.findIndex((x) => x.id === h.id) === i);
  m.updatedAt = Date.now();
  return JSON.stringify(m);
}
export function addExample(text, kind = 'other', src = 'manual') {
  text = String(text || '').trim(); if (!text) return false;
  const t = loadTraining();
  if (t.examples.some((e) => e.text === text)) return true;
  t.examples.unshift({ id: uid(), kind, text: text.slice(0, 1500), src, ts: Date.now() });
  t.examples = t.examples.slice(0, 80);
  return saveTraining(t);
}

// النص اللي بيوصل لكل الموظفات (بلوك ثابت بالـ system عشان الـ cache)
export function trainingSystemText() {
  const t = loadTraining();
  const notes = {};
  for (const p of CATALOG) {
    const extra = [t.notes[p.id], ...(t.photos[p.id] || []).map((ph) => ph.desc && `(من صورة${ph.caption ? ` — ${ph.caption}` : ''}: ${ph.desc})`)].filter(Boolean).join(' ');
    if (extra) notes[p.id] = extra;
  }
  let s = catalogText(notes);
  if (t.general?.trim()) s += `\n\n# شرح عام من صاحبة الشركة عن المتجر\n${t.general.trim()}`;
  if (t.highlights?.length) {
    let budget = 14000; const parts = [];
    for (const h of t.highlights) { const x = `## ${h.name}\n${h.text.trim()}`; if (budget - x.length < 0) break; budget -= x.length; parts.push(x); }
    s += `\n\n# من هايلايت الإنستغرام (شرح صاحبة الشركة بنفسها + فيدباكات الزبونات) — هاد المرجع الأساسي لكيف نحكي عن المنتجات\n${parts.join('\n\n')}`;
  }
  if (t.style?.trim()) s += `\n\n# أسلوب صاحبة الشركة بالكتابة (التزمي فيه بكل نص موجّه للزبونات)\n${t.style.trim()}`;
  if (t.examples.length) {
    let budget = 9000, ex = [];
    for (const e of t.examples) { const x = `[${KINDS[e.kind] || e.kind}]\n${e.text.slice(0, 700)}`; if (budget - x.length < 0) break; budget -= x.length; ex.push(x); }
    s += `\n\n# أمثلة حقيقية من كتابة صاحبة الشركة — قلّدي النبرة، الكلمات، الإيموجي وطول الجمل (بدون نسخ حرفي)\n<examples>\n${ex.join('\n---\n')}\n</examples>`;
  }
  return s;
}

// فيديو → شاشات مختلفة عن بعض (كل ~1.5 ثانية، بنشيل المتشابهة)
function videoFrames(file, onProgress) {
  return new Promise((res, rej) => {
    const v = document.createElement('video'); const url = URL.createObjectURL(file);
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const out = [], c = document.createElement('canvas'), s = document.createElement('canvas'); s.width = s.height = 16;
    let prev = null;
    v.onerror = () => { URL.revokeObjectURL(url); rej(new Error('الفيديو ما انفتح')); };
    v.onloadedmetadata = async () => {
      try {
        const dur = v.duration || 0, step = Math.max(1.5, dur / 90);
        const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        try { await v.play(); v.pause(); } catch {}
        for (let t = 0.2; t < dur && out.length < 60; t += step) {
          await new Promise((r) => { v.onseeked = r; v.currentTime = t; });
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          const g = s.getContext('2d'); g.drawImage(c, 0, 0, 16, 16); const px = g.getImageData(0, 0, 16, 16).data;
          let diff = prev ? 0 : 1e9; if (prev) for (let i = 0; i < px.length; i += 4) diff += Math.abs(px[i] - prev[i]) + Math.abs(px[i + 1] - prev[i + 1]) + Math.abs(px[i + 2] - prev[i + 2]);
          if (diff > 16 * 16 * 3 * 12) { out.push(c.toDataURL('image/jpeg', 0.8)); prev = px; onProgress?.(out.length); }
        }
        URL.revokeObjectURL(url); res(out);
      } catch (e) { URL.revokeObjectURL(url); rej(e); }
    };
  });
}
function shrinkData(dataUrl, max) {
  return new Promise((res) => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.7)); }; img.onerror = () => res(''); img.src = dataUrl; });
}
// تصغير صورة → { b64 للإرسال, thumb للعرض }
function shrink(file, max) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('الصورة ما انفتحت')); };
    img.src = url;
  });
}

const STYLE_SCHEMA = {
  type: 'object',
  properties: {
    style: { type: 'string' },
    examples: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string', enum: ['caption', 'reply', 'dm', 'other'] }, text: { type: 'string' } }, required: ['kind', 'text'], additionalProperties: false } },
  },
  required: ['style', 'examples'], additionalProperties: false,
};

export function initTrainingUI({ modal, mbody, toast, ask, ig }) {
  let tab = 'style', openP = null;

  function open(t = tab) { tab = t; modal.dataset.kind = 'training'; modal.classList.remove('hidden'); render(); }
  function shell(inner) {
    const t = loadTraining();
    mbody.innerHTML = `<h2>📚 تدريب الفريق</h2>
      <p class="note">اللي بتكتبيه هون بيعرفوه <b>كل الموظفات</b> بكل مهمة. كل ما تزيدي شرح وأمثلة، بيصيروا يحكوا أكتر متلك.</p>
      <div class="tabs">${[['style', `🗣️ أسلوبي (${t.examples.length})`], ['hl', `🎞️ الهايلايت (${t.highlights.length})`], ['products', '🛍️ المنتجات'], ['store', '🏠 عن المتجر'], ['move', '📤 نقل لجهاز تاني']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="tr-body">${inner}</div>`;
    mbody.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { openP = null; open(b.dataset.tab); }));
  }
  function render() { ({ products: openP ? renderProduct : renderProducts, store: renderStore, style: renderStyle, move: renderMove, hl: renderHighlights })[tab](); }

  // ---------------------------------------------------------------- 🎞️ الهايلايت
  function renderHighlights() {
    const t = loadTraining();
    shell(`<p class="note">إنستغرام <b>ما بيسمح</b> لأي برنامج يقرا الهايلايت لحاله، فبنعملها هيك: صوّري شاشة (Screen Recording) وإنتِ بتتفرجي على الهايلايت، أو خدي سكرين شوتس، وارفعيهن هون. الموظفات بيشوفوا كل الشاشات وبيكتبوا الشرح والفيدباكات، وبينحفظ للأبد.</p>
      <p class="note">⚠️ الموظفات <b>بيشوفوا الشاشة بس وما بيسمعوا الصوت</b>. إذا بتحكي بالستوري، الكلام اللي مكتوب عالشاشة (أو الترجمة التلقائية) هو اللي بيوصل.</p>
      <label class="lbl">اسم الهايلايت</label><input id="hl-name" placeholder="مثلًا: Snow White، فيدباك، الشعر…">
      <div class="btns"><label class="filebtn">🎬 ارفعي فيديو أو صور<input id="hl-file" type="file" accept="video/*,image/*" multiple hidden></label></div>
      <div id="hl-msg" class="note"></div>
      <div class="list">${t.highlights.map((h) => `<details class="tr-hl"><summary>${h.thumb ? `<img src="${h.thumb}" alt="">` : ''}<b>${esc(h.name)}</b><small>${h.frames} شاشة · ${new Date(h.ts).toLocaleDateString('ar')}</small></summary>
        <textarea rows="12" data-hl="${h.id}">${esc(h.text)}</textarea><div class="btns"><button data-hs="${h.id}">💾 حفظ التعديل</button><button data-hd="${h.id}" class="alt danger">🗑️ حذف</button></div></details>`).join('') || '<div class="empty">لسا ما في هايلايت.</div>'}</div>`);
    mbody.querySelectorAll('[data-hs]').forEach((b) => (b.onclick = () => { const t2 = loadTraining(); const h = t2.highlights.find((x) => x.id === b.dataset.hs); h.text = mbody.querySelector(`[data-hl="${h.id}"]`).value; saveTraining(t2); toast('انحفظ ✅'); }));
    mbody.querySelectorAll('[data-hd]').forEach((b) => (b.onclick = () => { if (!confirm('تحذفي هاد الهايلايت من ذاكرة الفريق؟')) return; const t2 = loadTraining(); t2.highlights = t2.highlights.filter((x) => x.id !== b.dataset.hd); saveTraining(t2); renderHighlights(); }));
    $('#hl-file', mbody).onchange = async (ev) => {
      const files = [...(ev.target.files || [])]; if (!files.length) return;
      const name = $('#hl-name', mbody).value.trim() || files[0].name.replace(/\.[^.]+$/, '');
      const msg = $('#hl-msg', mbody);
      try {
        msg.textContent = '⏳ عم بقطّع الفيديو لشاشات…';
        let frames = [];
        for (const f of files) frames.push(...(f.type.startsWith('video') ? await videoFrames(f, (k) => (msg.textContent = `⏳ عم بقطّع الفيديو… ${k} شاشة`)) : [await shrink(f, 900)]));
        frames = frames.slice(0, 60);
        if (!frames.length) throw new Error('ما قدرت أطلع شاشات من الملف');
        if (!confirmCost(`🎞️ سارة رح تتفرج على ${frames.length} شاشة من "${name}".`, frames.length * 0.007 + Math.ceil(frames.length / 12) * 0.07 + 0.1)) { msg.textContent = 'انلغى.'; return; }
        const notes = [];
        for (let i = 0; i < frames.length; i += 12) {
          msg.textContent = `⏳ سارة عم تتفرج… (${Math.min(i + 12, frames.length)} من ${frames.length} شاشة)`;
          const batch = frames.slice(i, i + 12);
          notes.push(await ask('sara', [
            ...batch.map((d) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d.split(',')[1] } })),
            { type: 'text', text: `هدول شاشات (بالترتيب) من هايلايت "${name}" على إنستغرام صاحبة الشركة (جزء ${i / 12 + 1}). اكتبي كل اللي بيبين: كل نص مكتوب عالشاشة حرفيًا قدر الإمكان (بلهجتها زي ما هو)، شرح المنتجات وطريقة الاستعمال، النتائج اللي بتبين، وأي فيدباك/رسالة من زبونة (اكتبي مضمونها بدون أسماء أو يوزرنيمز). ما تخترعي إشي مش ظاهر.` },
          ], { maxTokens: 4000 }));
        }
        msg.textContent = '⏳ سارة عم ترتّب كلشي…';
        const text = await ask('sara', [{ type: 'text', text: `هاي ملاحظات من هايلايت "${name}":\n\n${notes.join('\n\n---\n\n')}\n\nرتبيها كمرجع للفريق، بالعناوين هاي (اللي إله محتوى بس):\n### شرح المنتجات (زي ما هي بتحكي)\n### طريقة الاستعمال\n### شو لازم ينحكى دايمًا (النقاط اللي بتركز عليها)\n### أسئلة متكررة وأجوبتها\n### فيدباكات الزبونات (مضمون، بدون أسماء)\n### تعابير وكلمات من أسلوبها\nخليكي دقيقة وما تزيدي إشي مش بالملاحظات.` }], { maxTokens: 5000 });
        const thumb = await shrinkData(frames[0], 160);
        const t2 = loadTraining(); t2.highlights.unshift({ id: uid(), name, text: text.trim(), frames: frames.length, thumb, ts: Date.now() });
        if (!saveTraining(t2)) throw new Error('ما في مساحة كافية على الجهاز');
        toast('انحفظ الهايلايت بذاكرة الفريق ✅'); renderHighlights();
      } catch (e) { msg.textContent = '⚠️ ' + (e.message || e); }
    };
  }

  // ---------------------------------------------------------------- 🛍️ المنتجات
  function renderProducts() {
    const t = loadTraining();
    const card = (p) => { const n = (t.notes[p.id] || '').trim(), ph = (t.photos[p.id] || []).length, missing = /بحاجة شرح/.test(p.desc) && !n;
      return `<button class="tr-card" data-p="${p.id}"><img src="${esc(p.img)}" alt="" loading="lazy"><span><b>${esc(p.name)}</b><small>${p.price}₪${p.was ? ` <s>${p.was}₪</s>` : ''}</small>
      <em class="${missing ? 'need' : n || ph ? 'ok' : ''}">${missing ? '⚠️ بدها شرح منك' : n || ph ? `✅ في شرح${ph ? ` · ${ph} صور` : ''}` : '➕ زيدي شرح'}</em></span></button>`; };
    shell(`<h3>💇‍♀️ الشعر</h3><div class="tr-grid">${CATALOG.filter((p) => p.cat === 'hair').map(card).join('')}</div>
      <h3>🧴 الجسم</h3><div class="tr-grid">${CATALOG.filter((p) => p.cat === 'body').map(card).join('')}</div>
      <p class="note">الأسماء والأسعار والوصف الأساسي إجو من موقعك على Wix. إذا غيرتي سعر أو زدتي منتج بالموقع، احكيلي بالشات وبحدّثهن.</p>`);
    mbody.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { openP = b.dataset.p; renderProduct(); }));
  }
  function renderProduct() {
    const p = CATALOG.find((x) => x.id === openP), t = loadTraining(), photos = t.photos[p.id] || [];
    shell(`<div class="btns"><button id="tp-back" class="alt">→ كل المنتجات</button></div>
      <div class="tr-head"><img src="${esc(p.img)}" alt=""><div><b>${esc(p.name)}</b><small>${p.price}₪ · <a href="${esc(p.url)}" target="_blank" rel="noopener">بالموقع</a></small></div></div>
      <label class="lbl">الوصف من الموقع</label><p class="note">${esc(p.desc)}</p>
      <label class="lbl">شرحك إنتِ (كل إشي بتعرفيه وما بينكتب بالموقع)</label>
      <textarea id="tp-note" rows="9" placeholder="مثلًا:
• المكونات الأساسية وشو بتعمل
• طريقة الاستعمال: قديش، كم مرة، ومتى
• لمين مناسب ولمين لا
• متى بتبين النتيجة
• أسئلة بتسألها الزبونات كتير وجوابك عليها
• شو بيميّزه عن غيره">${esc(t.notes[p.id] || '')}</textarea>
      <div class="btns"><button id="tp-save">💾 حفظ الشرح</button></div>
      <h3>📷 صور</h3>
      <p class="note">زيدي صور (قبل وبعد، القوام، التغليف، طريقة الاستعمال). سارة بتشوف الصورة وبتكتب وصف، والوصف بيوصل لكل الفريق.</p>
      <input id="tp-cap" placeholder="شو بالصورة؟ (اختياري) — مثلًا: قبل وبعد أسبوعين">
      <div class="btns"><label class="filebtn">📷 اختاري صورة<input id="tp-file" type="file" accept="image/*" hidden></label></div>
      <div id="tp-msg" class="note"></div>
      <div class="tr-photos">${photos.map((ph, k) => `<div class="tr-ph"><img src="${ph.thumb}" alt=""><div><small>${esc(ph.caption || '')}</small><p>${esc(ph.desc || '')}</p><button data-del="${k}" class="alt">🗑️</button></div></div>`).join('')}</div>`);
    $('#tp-back', mbody).onclick = () => { openP = null; renderProducts(); };
    $('#tp-save', mbody).onclick = () => { const t2 = loadTraining(); t2.notes[p.id] = $('#tp-note', mbody).value; toast(saveTraining(t2) ? 'انحفظ ✅ — الفريق صار يعرف' : '⚠️ ما في مساحة'); };
    mbody.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { if (!confirm('تحذفي الصورة ووصفها؟')) return; const t2 = loadTraining(); t2.photos[p.id].splice(+b.dataset.del, 1); saveTraining(t2); renderProduct(); }));
    $('#tp-file', mbody).onchange = async (ev) => {
      const f = ev.target.files?.[0]; if (!f) return;
      const msg = $('#tp-msg', mbody), caption = $('#tp-cap', mbody).value.trim();
      msg.textContent = '⏳ سارة عم تشوف الصورة…';
      try {
        const big = await shrink(f, 1024), thumb = await shrink(f, 220);
        const desc = await ask('sara', [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: big.split(',')[1] } },
          { type: 'text', text: `هاي صورة لمنتج "${p.name}" من صاحبة الشركة${caption ? ` (هي كتبت: ${caption})` : ''}. اكتبي وصف قصير (2–4 جمل) بالحقائق اللي بتبين بالصورة: القوام، اللون، التغليف والحجم، أو الفرق قبل/بعد إذا موجود. هاد الوصف رح يصير معلومة لكل الفريق. بدون مقدمات وبدون مبالغة أو ادعاءات طبية.` },
        ]);
        const t2 = loadTraining(); (t2.photos[p.id] ||= []).push({ thumb, caption, desc: desc.trim(), ts: Date.now() });
        if (!saveTraining(t2)) throw new Error('ما في مساحة كافية على الجهاز');
        renderProduct(); toast('انضافت الصورة ✅');
      } catch (e) { msg.textContent = '⚠️ ' + (e.message || e); }
    };
  }

  // ---------------------------------------------------------------- 🏠 عن المتجر
  function renderStore() {
    const t = loadTraining();
    shell(`<label class="lbl">احكي عن المتجر بكلامك — قصتك، شو بيميزك، طريقة الشغل</label>
      <textarea id="ts-gen" rows="12" placeholder="مثلًا:
• كيف بلّشت ريزندل وليش
• كيف بتصنعي المنتجات (يدوي، مكونات طبيعية…)
• الشحن: قديش، كم يوم، لوين، مجاني فوق كم
• الدفع والإرجاع
• عروض ثابتة أو مواسم
• أشياء ما بدك الفريق يحكيها أبدًا">${esc(t.general || '')}</textarea>
      <div class="btns"><button id="ts-save">💾 حفظ</button></div>
      <p class="note">💡 بتقدري تكتبي بالصوت: اضغطي على 🎤 بالكيبورد واحكي.</p>`);
    $('#ts-save', mbody).onclick = () => { const t2 = loadTraining(); t2.general = $('#ts-gen', mbody).value; toast(saveTraining(t2) ? 'انحفظ ✅' : '⚠️ ما في مساحة'); };
  }

  // ---------------------------------------------------------------- 🗣️ أسلوبي
  function renderStyle() {
    const t = loadTraining();
    shell(`<h3>1️⃣ تعلّموا لحالكن من الإنستغرام</h3>
      <p class="note">مايا بتقرا آخر الكابشنات وردودك على التعليقات، وبتكتب "دليل أسلوب" وبتختار أحلى الأمثلة. إنتِ بتراجعي قبل ما ينحفظ.</p>
      <div class="btns"><button id="st-learn">🪄 تعلّموا أسلوبي من الإنستغرام</button></div><div id="st-msg" class="note"></div>
      <h3>2️⃣ دليل الأسلوب</h3>
      <textarea id="st-style" rows="9" placeholder="اكتبي كيف بتحكي، مثلًا:
• بحكي مع الزبونة: حبيبتي، يا عمري، تكرمي…
• إيموجي بحبهن: 🤍✨🌸 — ما بحب: 😂🔥
• جمل قصيرة، دافية، مش رسمية
• ما بقول أبدًا: …
• كيف بختم الرسالة…">${esc(t.style || '')}</textarea>
      <div class="btns"><button id="st-save">💾 حفظ الدليل</button></div>
      <h3>3️⃣ أمثلة من كتابتك (${t.examples.length})</h3>
      <p class="note">كل ما تكتبي أو تعدّلي رد وتبعتيه من قسم 📸 إنستغرام، بينحفظ هون لحاله. وتحت كل شغل للموظفات في كبسة <b>⭐ هيك بحكي</b>.</p>
      <select id="st-kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <textarea id="st-new" rows="3" placeholder="الصقي مثال كتبتيه إنتِ (كابشن، رد على زبونة، رسالة…)"></textarea>
      <div class="btns"><button id="st-add" class="alt">➕ زيدي المثال</button></div>
      <div class="list">${t.examples.map((e) => `<div class="tr-ex"><small>${KINDS[e.kind] || ''}${e.src === 'instagram' ? ' · من الإنستغرام' : e.src === 'sent' ? ' · انبعت من المكتب' : e.src === 'staff' ? ' · ⭐ من شغل الفريق' : ''}</small><p>${esc(e.text)}</p><button data-x="${e.id}" class="alt">🗑️</button></div>`).join('') || '<div class="empty">لسا ما في أمثلة.</div>'}</div>`);
    $('#st-save', mbody).onclick = () => { const t2 = loadTraining(); t2.style = $('#st-style', mbody).value; toast(saveTraining(t2) ? 'انحفظ ✅' : '⚠️ ما في مساحة'); };
    $('#st-add', mbody).onclick = () => { const v = $('#st-new', mbody).value; if (!v.trim()) return toast('الصقي المثال أول'); addExample(v, $('#st-kind', mbody).value); renderStyle(); toast('انضاف ✅'); };
    mbody.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => { const t2 = loadTraining(); t2.examples = t2.examples.filter((e) => e.id !== b.dataset.x); saveTraining(t2); renderStyle(); }));
    $('#st-learn', mbody).onclick = learn;
  }
  async function learn(ev) {
    const b = ev.currentTarget, msg = $('#st-msg', mbody);
    if (!ig.connected()) { msg.textContent = '⚠️ لازم يكون الإنستغرام مربوط (⚙️ الإعدادات).'; return; }
    if (!confirmCost('🪄 مايا رح تقرا كابشناتك وردودك وتكتب دليل أسلوب.', 0.25)) return;
    b.disabled = true;
    try {
      msg.textContent = '⏳ عم بجيب الكابشنات والردود من الإنستغرام…';
      const { captions, replies } = await ig.samples();
      if (!captions.length && !replies.length) throw new Error('ما لقيت كابشنات أو ردود.');
      msg.textContent = `⏳ مايا عم تقرا ${captions.length} كابشن و${replies.length} رد…`;
      const out = await ask('maya', [{ type: 'text', text: `هدول نصوص حقيقية كتبتها صاحبة الشركة على الإنستغرام.\n\n## كابشنات\n${captions.map((c, i) => `(${i + 1}) ${c}`).join('\n\n')}\n\n## ردودها على تعليقات الزبونات\n${replies.map((r, i) => `(${i + 1}) زبونة: ${r.q}\nردها: ${r.a}`).join('\n\n')}\n\nالمطلوب:\n1. style: دليل أسلوب عملي بالعربي (نقاط قصيرة): النبرة، كلمات وتعابير بتتكرر عندها، كيف بتخاطب الزبونة، الإيموجي اللي بتستعملها وقديش، طول الجمل، كيف بتبلّش وكيف بتختم، شو ما بتعمله. اعتمدي بس على النصوص، بدون تخمين.\n2. examples: اختاري لحد 12 مثال من النصوص زي ما هي حرفيًا (أحلى وأوضح الأمثلة على أسلوبها) — kind: caption أو reply.` }],
        { schema: STYLE_SCHEMA, maxTokens: 6000 });
      const r = JSON.parse(out);
      msg.innerHTML = '';
      const box = document.createElement('div'); box.className = 'tr-review';
      box.innerHTML = `<b>✨ هاد اللي تعلّمته مايا — راجعيه:</b><textarea rows="10">${esc(r.style)}</textarea><small>${r.examples.length} مثال رح ينحفظوا.</small><div class="btns"><button data-ok>✅ احفظي</button><button data-no class="alt">إلغاء</button></div>`;
      msg.appendChild(box);
      $('[data-ok]', box).onclick = () => {
        const t2 = loadTraining();
        t2.style = (t2.style?.trim() ? t2.style.trim() + '\n\n' : '') + $('textarea', box).value.trim();
        saveTraining(t2);
        for (const e of r.examples.reverse()) addExample(e.text, e.kind, 'instagram');
        toast('انحفظ ✅ — الفريق صار يعرف أسلوبك'); renderStyle();
      };
      $('[data-no]', box).onclick = () => (msg.innerHTML = '');
    } catch (e) { msg.textContent = '⚠️ ' + (e.message || e); }
    b.disabled = false;
  }

  // ---------------------------------------------------------------- 📤 نقل
  function renderMove() {
    const t = loadTraining();
    shell(`<p class="note">${syncOn() ? '☁️ <b>الذاكرة الدائمة شغالة</b> — كلشي بينحفظ لحاله على GitHub الخاص فيكِ وبيوصل للجهاز التاني. ما في داعي للنقل اليدوي.' : '💡 الأحسن تشغّلي <b>☁️ الذاكرة الدائمة</b> من ⚙️ الإعدادات — هيك كلشي بينحفظ للأبد وبيتزامن بين الآيباد والآيفون لحاله.'}</p>
      <p class="note">أو نقل يدوي بملف:</p>
      <ol class="note"><li>اضغطي <b>📤 تصدير</b> هون، واحفظي الملف أو ابعتيه لحالك بـ AirDrop.</li><li>على الجهاز التاني: افتحي المكتب ← 📚 تدريب الفريق ← 📤 نقل ← <b>📥 استيراد</b> واختاري الملف.</li></ol>
      <div class="btns"><button id="mv-exp">📤 تصدير</button><label class="filebtn alt">📥 استيراد<input id="mv-imp" type="file" accept=".json,application/json" hidden></label></div>
      <p class="note">${t.updatedAt ? 'آخر تعديل: ' + new Date(t.updatedAt).toLocaleString('ar') : ''}</p>`);
    $('#mv-exp', mbody).onclick = async () => {
      const blob = new Blob([JSON.stringify(loadTraining())], { type: 'application/json' });
      const file = new File([blob], `resindle-training-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
      try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'تدريب فريق Resindle' }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    $('#mv-imp', mbody).onchange = async (ev) => {
      const f = ev.target.files?.[0]; if (!f) return;
      try {
        const inc = JSON.parse(await f.text());
        if (!inc || typeof inc !== 'object' || !('examples' in inc)) throw new Error('هاد مش ملف تدريب');
        if (!confirm('الاستيراد رح يدمج التدريب من الملف مع الموجود هون. نكمل؟')) return;
        const m = JSON.parse(mergeTraining(loadTraining(), inc));
        toast(saveTraining(m) ? 'انستورد ✅' : '⚠️ ما في مساحة'); renderMove();
      } catch (e) { toast('⚠️ ' + (e.message || e)); }
    };
  }

  return { open };
}
