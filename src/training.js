// 📚 تدريب الفريق: شرح المنتجات (نص + صور)، أسلوب صاحبة الشركة، وأمثلة من كتابتها.
// كلشي بينحفظ على هاد الجهاز، وفي "نقل لجهاز تاني" (ملف) عشان الآيباد والآيفون.
import { CATALOG, catalogText } from './catalog.js';

const LS = 'resindle.training';
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const KINDS = { caption: '📝 كابشن', reply: '💬 رد تعليق', dm: '✉️ رسالة خاص', other: '✨ غير' };

export function loadTraining() {
  try { const t = JSON.parse(localStorage.getItem(LS) || '{}'); return { notes: {}, photos: {}, style: '', examples: [], ...t }; }
  catch { return { notes: {}, photos: {}, style: '', examples: [] }; }
}
function saveTraining(t) {
  t.updatedAt = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(t)); return true; }
  catch { return false; }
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
  if (t.style?.trim()) s += `\n\n# أسلوب صاحبة الشركة بالكتابة (التزمي فيه بكل نص موجّه للزبونات)\n${t.style.trim()}`;
  if (t.examples.length) {
    let budget = 9000, ex = [];
    for (const e of t.examples) { const x = `[${KINDS[e.kind] || e.kind}]\n${e.text.slice(0, 700)}`; if (budget - x.length < 0) break; budget -= x.length; ex.push(x); }
    s += `\n\n# أمثلة حقيقية من كتابة صاحبة الشركة — قلّدي النبرة، الكلمات، الإيموجي وطول الجمل (بدون نسخ حرفي)\n<examples>\n${ex.join('\n---\n')}\n</examples>`;
  }
  return s;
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
      <div class="tabs">${[['style', `🗣️ أسلوبي (${t.examples.length})`], ['products', '🛍️ المنتجات'], ['store', '🏠 عن المتجر'], ['move', '📤 نقل لجهاز تاني']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="tr-body">${inner}</div>`;
    mbody.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { openP = null; open(b.dataset.tab); }));
  }
  function render() { ({ products: openP ? renderProduct : renderProducts, store: renderStore, style: renderStyle, move: renderMove })[tab](); }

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
    shell(`<p class="note">التدريب محفوظ على هاد الجهاز. عشان يكون نفسه على الآيفون/الآيباد التاني:</p>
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
        const t = loadTraining();
        const m = { ...t, notes: { ...t.notes, ...inc.notes }, general: inc.general || t.general, style: inc.style || t.style, photos: { ...t.photos } };
        for (const [k, v] of Object.entries(inc.photos || {})) m.photos[k] = [...(t.photos[k] || []), ...v.filter((ph) => !(t.photos[k] || []).some((x) => x.ts === ph.ts))];
        m.examples = [...(inc.examples || []), ...t.examples].filter((e, i, a) => a.findIndex((x) => x.text === e.text) === i).slice(0, 80);
        toast(saveTraining(m) ? 'انستورد ✅' : '⚠️ ما في مساحة'); renderMove();
      } catch (e) { toast('⚠️ ' + (e.message || e)); }
    };
  }

  return { open };
}
