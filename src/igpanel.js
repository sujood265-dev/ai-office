// نافذة الإنستغرام بالمكتب: الأداء (مع تالا ولين) · التعليقات (ردود من هبة) · الرسائل (ردود من هبة) · النشر (كابشن من مايا).
// كل إشي بيطلع لبرّا (رد، رسالة، نشر) بدو كبسة موافقة + تأكيد.
import {
  igToken, igMeta, setIgToken, igMe, igMaybeRefresh, igDaysLeft, explainIg,
  igMedia, igMediaInsights, igAccountInsights, igComments, igReply, igHide,
  igPublish, igPublishLimit, igConversations, igMessages, igSendDM,
} from './instagram.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = (v) => (v == null || v === '' ? '—' : Number(v).toLocaleString('en-US'));
const ago = (t) => {
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  if (s < 3600) return `قبل ${Math.max(1, Math.round(s / 60))} د`;
  if (s < 86400) return `قبل ${Math.round(s / 3600)} س`;
  return new Date(t).toLocaleDateString('ar', { day: 'numeric', month: 'short' });
};
const TYPE = { REELS: '🎬 ريل', FEED: '🖼️ بوست', STORY: '⏳ ستوري', AD: 'إعلان' };
const typeOf = (m) => (m.media_type === 'CAROUSEL_ALBUM' ? '🗂️ كاروسيل' : TYPE[m.media_product_type] || '🖼️ بوست');

export function initInstagramUI(ctx) {
  const { modal, mbody, toast, draft, sendToAgent, openSettings, onSent = () => {} } = ctx;
  let tab = 'stats';
  const cache = { me: null, media: null, ins: {}, acct: null, comments: null, convs: null };
  let pub = { kind: 'image', url: '', caption: '' };
  let openConv = null;

  // ---------------------------------------------------------------- settings section
  function settingsHtml() {
    const has = !!igToken(), m = igMeta();
    return `<h3>📸 ربط الإنستغرام</h3>
      <p class="note">التوكن بينحفظ <b>بس على هاد الجهاز</b>، وما بينبعت لأي مكان غير إنستغرام نفسه. ما تبعثيه بالشات لحدا. بتعمليه من developers.facebook.com ← تطبيقك ← Use cases ← Instagram ← API setup with Unified login ← Generate access tokens.</p>
      <input id="ig-k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has ? '•••••••• (محفوظ — الصقي توكن جديد للتغيير)' : 'الصقي الـ Access token هون'}">
      <div class="btns"><button id="ig-save">حفظ وفحص</button>${has ? '<button id="ig-test" class="alt">فحص</button><button id="ig-del" class="alt danger">فصل</button>' : ''}</div>
      <div id="ig-msg" class="note">${has ? `✅ مربوط${m.username ? ` بـ <b>@${esc(m.username)}</b>` : ''} ${igDaysLeft() == null ? '' : ` · التوكن بيتجدد لحاله (باقي تقريبًا ${igDaysLeft()} يوم)`}` : 'مش مربوط لسا.'}</div>`;
  }
  function bindSettings(root) {
    const msg = $('#ig-msg', root), inp = $('#ig-k', root);
    const test = async (tok) => {
      msg.textContent = '⏳ عم بفحص…';
      try {
        const me = await igMe(tok);
        if (tok) setIgToken(tok), await igMe();
        inp.value = ''; cache.me = null;
        msg.innerHTML = `✅ مربوط بـ <b>@${esc(me.username)}</b>  · ${n(me.followers_count)} متابعة. افتحي "📸 إنستغرام" من اللوحة.`;
      } catch (e) { msg.textContent = '⚠️ ' + explainIg(e); }
    };
    $('#ig-save', root).onclick = () => { const v = inp.value.trim(); if (!v) return (msg.textContent = 'الصقي التوكن أول.'); if (/\s/.test(v) || v.length < 40) return (msg.textContent = '⚠️ هاد مش شكل توكن — انسخيه كامل بدون مسافات.'); test(v); };
    $('#ig-test', root)?.addEventListener('click', () => test());
    $('#ig-del', root)?.addEventListener('click', () => { if (!confirm('أكيد بدك تفصلي الإنستغرام عن المكتب على هاد الجهاز؟')) return; setIgToken(''); Object.keys(cache).forEach((k) => (cache[k] = k === 'ins' ? {} : null)); openSettings(); toast('انفصل الإنستغرام'); });
  }

  // ---------------------------------------------------------------- panel
  function open(t = tab, prefill = null) {
    tab = t; if (prefill) pub = { ...pub, ...prefill };
    modal.dataset.kind = 'instagram'; modal.classList.remove('hidden');
    render();
  }
  const isOpen = () => modal.dataset.kind === 'instagram' && !modal.classList.contains('hidden');
  function shell(inner) {
    const m = igMeta();
    mbody.innerHTML = `<h2>📸 إنستغرام ${m.username ? `<small class="ig-user">@${esc(m.username)}</small>` : ''}</h2>
      <div class="tabs">${[['stats', '📊 الأداء'], ['comments', '💬 التعليقات'], ['dms', '✉️ الرسائل'], ['publish', '🚀 نشر']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="ig-body">${inner}</div>`;
    mbody.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { openConv = null; open(b.dataset.tab); }));
  }
  const loading = (t = 'عم بجيب من إنستغرام…') => `<div class="empty">⏳ ${t}</div>`;
  const errBox = (e) => `<div class="m err">⚠️ ${esc(explainIg(e))}</div><div class="btns"><button data-retry class="alt">جرّبي كمان مرة</button></div>`;
  function bindRetry() { mbody.querySelector('[data-retry]')?.addEventListener('click', () => { Object.keys(cache).forEach((k) => (cache[k] = k === 'ins' ? {} : null)); render(); }); }

  function render() {
    if (!igToken()) {
      shell(`<div class="empty">الإنستغرام مش مربوط لسا.<br>افتحي ⚙️ الإعدادات ← "📸 ربط الإنستغرام" والصقي التوكن هناك.</div><div class="btns"><button id="ig-go">⚙️ افتحي الإعدادات</button></div>`);
      $('#ig-go', mbody).onclick = openSettings; return;
    }
    igMaybeRefresh();
    ({ stats: renderStats, comments: renderComments, dms: renderDMs, publish: renderPublish })[tab]();
  }

  // ---------------------------------------------------------------- 📊 الأداء
  async function loadStats() {
    if (!cache.me) cache.me = await igMe();
    if (!cache.media) cache.media = await igMedia(12);
    if (!cache.acct) cache.acct = await igAccountInsights(28);
    await Promise.all(cache.media.map(async (m) => { if (!cache.ins[m.id]) cache.ins[m.id] = await igMediaInsights(m); }));
  }
  async function renderStats() {
    if (!cache.me || !cache.media || !cache.acct) {
      shell(loading());
      try { await loadStats(); } catch (e) { if (isOpen() && tab === 'stats') { shell(errBox(e)); bindRetry(); } return; }
      if (!isOpen() || tab !== 'stats') return;
    }
    const me = cache.me, a = cache.acct;
    const tiles = [['reach', 'وصول'], ['views', 'مشاهدات'], ['accounts_engaged', 'حسابات تفاعلت'], ['total_interactions', 'تفاعلات'], ['profile_views', 'زيارات البروفايل'], ['saves', 'حفظ'], ['shares', 'مشاركة']]
      .filter(([k]) => a[k] != null);
    shell(`<div class="ig-head">${me.profile_picture_url ? `<img src="${esc(me.profile_picture_url)}" alt="">` : ''}<div><b>@${esc(me.username)}</b><small>${n(me.followers_count)} متابعة · ${n(me.media_count)} منشور</small></div></div>
      ${tiles.length ? `<h3>آخر 28 يوم</h3><div class="cost ig-tiles">${tiles.map(([k, l]) => `<div><b>${n(a[k])}</b><span>${l}</span></div>`).join('')}</div>` : '<p class="note">أرقام الحساب مش متاحة (بدها 100 متابعة على الأقل أو صلاحية insights).</p>'}
      <div class="btns"><button id="ig-tala">📊 تالا تحلّل الأداء</button><button id="ig-leen" class="alt">🧠 لين تبني خطة محتوى من الأرقام</button><button id="ig-reload" class="alt">🔄 تحديث</button></div>
      <h3>آخر المنشورات</h3>
      <div class="list">${cache.media.map((m) => { const i = cache.ins[m.id] || {}; return `<a class="row-item ig-post" href="${esc(m.permalink)}" target="_blank" rel="noopener">
        <img src="${esc(m.thumbnail_url || m.media_url || '')}" alt="" loading="lazy">
        <span class="t"><b>${typeOf(m)} · ${ago(m.timestamp)}</b><small>${esc((m.caption || '').slice(0, 90))}</small>
        <small class="nums">❤️ ${n(m.like_count)} · 💬 ${n(m.comments_count)}${i.views != null ? ` · 👁️ ${n(i.views)}` : ''}${i.reach != null ? ` · 📡 ${n(i.reach)}` : ''}${i.saved != null ? ` · 🔖 ${n(i.saved)}` : ''}${i.shares != null ? ` · ↗️ ${n(i.shares)}` : ''}</small></span></a>`; }).join('')}</div>`);
    $('#ig-reload', mbody).onclick = () => { cache.me = cache.media = cache.acct = null; cache.ins = {}; render(); };
    $('#ig-tala', mbody).onclick = () => sendToAgent('tala', `هاي أرقام حساب الإنستغرام الحقيقية (من Instagram API، ${new Date().toLocaleDateString('en-CA')}). حلّلي الأداء: شو اللي شغّال وليش، شو الضعيف، أفضل نوع محتوى وتوقيت، و5 توصيات عملية للأسبوعين الجايين بالأرقام.\n\n${statsText()}`);
    $('#ig-leen', mbody).onclick = () => sendToAgent('leen', `بناءً على أرقام الإنستغرام الحقيقية هاي، ابني خطة محتوى لأسبوعين (جدول: يوم، نوع، فكرة، هدف) بتركز على اللي أثبت إنه بيشتغل عندنا.\n\n${statsText()}`);
  }
  function statsText() {
    const me = cache.me, a = cache.acct || {};
    const L = [`الحساب: @${me.username} · المتابعات: ${me.followers_count} · المنشورات: ${me.media_count}`, '', '## آخر 28 يوم (الحساب)'];
    for (const [k, v] of Object.entries(a)) if (v != null && typeof v !== 'object') L.push(`- ${k}: ${v}`);
    L.push('', '## آخر المنشورات (من الأحدث)', '| التاريخ | النوع | لايكات | تعليقات | مشاهدات | وصول | حفظ | مشاركة | بداية الكابشن |', '|---|---|---|---|---|---|---|---|---|');
    for (const m of cache.media) {
      const i = cache.ins[m.id] || {};
      L.push(`| ${m.timestamp.slice(0, 10)} | ${m.media_product_type || m.media_type} | ${m.like_count ?? ''} | ${m.comments_count ?? ''} | ${i.views ?? ''} | ${i.reach ?? ''} | ${i.saved ?? ''} | ${i.shares ?? ''} | ${(m.caption || '').replace(/[\n|]+/g, ' ').slice(0, 70)} |`);
    }
    return L.join('\n');
  }

  // ---------------------------------------------------------------- 💬 التعليقات
  async function loadComments() {
    if (!cache.media) cache.media = await igMedia(12);
    const me = igMeta().username;
    const withC = cache.media.filter((m) => m.comments_count > 0).slice(0, 8);
    const all = [];
    await Promise.all(withC.map(async (m) => {
      for (const c of await igComments(m.id)) {
        if (c.username === me) continue;
        const replied = (c.replies?.data || []).some((r) => r.username === me);
        all.push({ ...c, media: m, replied });
      }
    }));
    cache.comments = all.sort((x, y) => (x.replied - y.replied) || (new Date(y.timestamp) - new Date(x.timestamp)));
  }
  async function renderComments() {
    if (!cache.comments) {
      shell(loading('عم بجيب التعليقات…'));
      try { await loadComments(); } catch (e) { if (isOpen() && tab === 'comments') { shell(errBox(e)); bindRetry(); } return; }
      if (!isOpen() || tab !== 'comments') return;
    }
    const list = cache.comments;
    const pending = list.filter((c) => !c.replied).length;
    shell(`<p class="note">${pending ? `💬 في <b>${pending}</b> تعليق بدون رد.` : 'كل التعليقات عليها رد 👌'} هبة بتكتب مسودة — إنتِ بتعدّلي وبتبعتي.</p>
      <div class="btns"><button id="c-reload" class="alt">🔄 تحديث</button></div>
      <div class="list">${list.slice(0, 60).map((c, k) => `<div class="ig-c ${c.replied ? 'done' : ''}" data-k="${k}">
        <div class="ig-c-top"><img src="${esc(c.media.thumbnail_url || c.media.media_url || '')}" alt=""><span><b>@${esc(c.username || '')}</b> <time>${ago(c.timestamp)}</time>${c.replied ? ' <span class="st st-ok">✅ في رد</span>' : ''}${c.hidden ? ' <span class="st">مخفي</span>' : ''}<br>${esc(c.text)}</span></div>
        ${(c.replies?.data || []).map((r) => `<div class="ig-r"><b>@${esc(r.username)}</b> ${esc(r.text)}</div>`).join('')}
        <textarea rows="2" placeholder="اكتبي رد، أو خلّي هبة تكتبه…"></textarea>
        <div class="btns"><button data-a="draft" class="alt">✍️ هبة تكتب رد</button><button data-a="send">📤 إرسال الرد</button><button data-a="hide" class="alt">${c.hidden ? '👁️ إظهار' : '🙈 إخفاء'}</button><a class="alt-link" href="${esc(c.media.permalink)}" target="_blank" rel="noopener">فتح البوست</a></div>
      </div>`).join('') || '<div class="empty">ما في تعليقات على آخر المنشورات.</div>'}</div>`);
    $('#c-reload', mbody).onclick = () => { cache.comments = null; cache.media = null; render(); };
    mbody.querySelectorAll('.ig-c').forEach((el) => {
      const c = list[+el.dataset.k], ta = $('textarea', el);
      el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
        if (b.dataset.a === 'draft') {
          b.disabled = true; b.textContent = '⏳ هبة عم تكتب…';
          try {
            ta.value = await draft('hiba', `اكتبي رد واحد قصير (جملة أو جملتين، بدون مقدمات ولا خيارات ولا علامات تنصيص) على هاد التعليق على الإنستغرام. الرد بينكتب علني تحت البوست. إذا بتسأل عن السعر أو الطلب، جاوبي بلطف وادعيها للخاص أو للموقع.\n\nالبوست: ${(c.media.caption || '').slice(0, 300)}\nالتعليق من @${c.username}: ${c.text}`);
          } catch (e) { toast('⚠️ ' + (e.message || e)); }
          b.disabled = false; b.textContent = '✍️ هبة تكتب رد';
        } else if (b.dataset.a === 'send') {
          const t = ta.value.trim(); if (!t) return toast('اكتبي الرد أول');
          if (!confirm(`رح ينكتب هاد الرد علني تحت تعليق @${c.username}:\n\n"${t}"\n\nأبعث؟`)) return;
          b.disabled = true;
          try { await igReply(c.id, t); onSent('reply', t); c.replied = true; (c.replies ||= { data: [] }).data.push({ username: igMeta().username, text: t }); toast('انبعت الرد ✅'); renderComments(); }
          catch (e) { b.disabled = false; toast('⚠️ ' + explainIg(e)); }
        } else if (b.dataset.a === 'hide') {
          try { await igHide(c.id, !c.hidden); c.hidden = !c.hidden; toast(c.hidden ? 'انخفى التعليق' : 'رجع التعليق ظاهر'); renderComments(); }
          catch (e) { toast('⚠️ ' + explainIg(e)); }
        }
      }));
    });
  }

  // ---------------------------------------------------------------- ✉️ الرسائل
  const meId = () => String(igMeta().userId || '');
  const other = (parts) => parts.find((p) => String(p.id) !== meId() && p.username !== igMeta().username) || parts[0] || {};
  async function renderDMs() {
    if (openConv) return renderConv();
    if (!cache.convs) {
      shell(loading('عم بجيب الرسائل…'));
      try { if (!igMeta().userId) await igMe(); cache.convs = await igConversations(); }
      catch (e) { if (isOpen() && tab === 'dms') { shell(errBox(e)); bindRetry(); } return; }
      if (!isOpen() || tab !== 'dms') return;
    }
    shell(`<p class="note">إنستغرام بيسمح نرد بس خلال <b>24 ساعة</b> من آخر رسالة من الزبونة.</p>
      <div class="btns"><button id="d-reload" class="alt">🔄 تحديث</button></div>
      <div class="list">${cache.convs.map((c, k) => { const o = other(c.participants?.data || []), last = c.messages?.data?.[0]; const fromThem = last && String(last.from?.id) !== meId() && last.from?.username !== igMeta().username;
        return `<button class="row-item" data-k="${k}"><span class="av ig-av">${esc((o.username || '?')[0].toUpperCase())}</span><span class="t"><b>@${esc(o.username || 'زبونة')}${fromThem ? ' · <em class="ig-new">بدها رد</em>' : ''}</b><small>${esc(last?.message || '(صورة/ستوري)')}</small></span><time>${ago(c.updated_time)}</time></button>`; }).join('') || '<div class="empty">ما في محادثات.</div>'}</div>`);
    $('#d-reload', mbody).onclick = () => { cache.convs = null; render(); };
    mbody.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { openConv = { conv: cache.convs[+b.dataset.k], data: null }; renderConv(); }));
  }
  async function renderConv() {
    const oc = openConv;
    if (!oc.data) {
      shell(loading('عم بجيب المحادثة…'));
      try { oc.data = await igMessages(oc.conv.id); } catch (e) { if (isOpen() && openConv === oc) { shell(errBox(e)); bindRetry(); } return; }
      if (!isOpen() || openConv !== oc) return;
    }
    const o = other(oc.data.participants.length ? oc.data.participants : oc.conv.participants?.data || []);
    const mine = (m) => String(m.from?.id) === meId() || m.from?.username === igMeta().username;
    const lastThem = [...oc.data.messages].reverse().find((m) => !mine(m));
    const open24 = lastThem && Date.now() - new Date(lastThem.created_time).getTime() < 864e5;
    shell(`<div class="btns"><button id="d-back" class="alt">→ كل الرسائل</button></div>
      <h3>@${esc(o.username || 'زبونة')}</h3>
      <div class="ig-chat">${oc.data.messages.map((m) => `<div class="ig-msg ${mine(m) ? 'me' : ''}">${esc(m.message || (m.attachments || m.story || m.shares ? '📎 (مرفق/ستوري)' : ''))}<time>${ago(m.created_time)}</time></div>`).join('')}</div>
      <p class="note">${open24 ? '✅ بنقدر نرد هلأ (ضمن الـ24 ساعة).' : '⏳ مرّ أكتر من 24 ساعة على آخر رسالة منها — إنستغرام ما بيسمح بالرد من هون. ردي من التطبيق.'}</p>
      <textarea id="d-text" rows="3" placeholder="اكتبي رد، أو خلّي هبة تكتبه…"></textarea>
      <div class="btns"><button id="d-draft" class="alt">✍️ هبة تكتب رد</button><button id="d-send" ${open24 ? '' : 'disabled'}>📤 إرسال</button></div>`);
    $('#d-back', mbody).onclick = () => { openConv = null; renderDMs(); };
    const ta = $('#d-text', mbody);
    $('#d-draft', mbody).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = '⏳ هبة عم تكتب…';
      const convo = oc.data.messages.slice(-12).map((m) => `${mine(m) ? 'إحنا' : 'الزبونة'}: ${m.message || '(مرفق)'}`).join('\n');
      try { ta.value = await draft('hiba', `اكتبي الرد الجاي بس (بدون مقدمات ولا خيارات ولا علامات تنصيص) على هاي المحادثة بالخاص على الإنستغرام. قصير ودافي، وإذا في سؤال جاوبي عليه من معلومات الشركة؛ إذا مش متأكدة من معلومة، قولي إنك رح تتأكدي وترجعي.\n\n${convo}`); }
      catch (e) { toast('⚠️ ' + (e.message || e)); }
      b.disabled = false; b.textContent = '✍️ هبة تكتب رد';
    };
    $('#d-send', mbody).onclick = async (ev) => {
      const t = ta.value.trim(); if (!t) return toast('اكتبي الرسالة أول');
      if (new TextEncoder().encode(t).length > 1000) return toast('الرسالة طويلة — إنستغرام بيسمح لحد 1000 بايت (~500 حرف عربي)');
      if (!confirm(`رح تنبعت هاي الرسالة لـ @${o.username || 'الزبونة'}:\n\n"${t}"\n\nأبعث؟`)) return;
      ev.currentTarget.disabled = true;
      try { await igSendDM(o.id, t); onSent('dm', t); toast('انبعتت ✅'); oc.data = null; cache.convs = null; renderConv(); }
      catch (e) { ev.currentTarget.disabled = false; toast('⚠️ ' + explainIg(e)); }
    };
  }

  // ---------------------------------------------------------------- 🚀 النشر
  function renderPublish() {
    const isVid = pub.kind === 'reel' || pub.kind === 'story-video';
    shell(`<p class="note">إنستغرام بياخد الصورة/الفيديو من <b>رابط عام</b>. أسهل طريقة: ارفعي الملف على Wix (Media Manager) وانسخي رابطه. الصور لازم <b>JPEG</b>، والفيديو <b>MP4</b> (ريل: عمودي 9:16، لحد 15 دقيقة).</p>
      <label class="lbl">شو بدك تنشري؟</label>
      <div class="tabs">${[['image', '🖼️ بوست صورة'], ['reel', '🎬 ريل'], ['story-image', '⏳ ستوري صورة'], ['story-video', '⏳ ستوري فيديو']].map(([k, l]) => `<button data-kind="${k}" class="${pub.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label class="lbl">رابط ${isVid ? 'الفيديو' : 'الصورة'}</label>
      <input id="p-url" dir="ltr" type="url" placeholder="https://static.wixstatic.com/…" value="${esc(pub.url)}">
      <div id="p-prev" class="ig-prev"></div>
      ${pub.kind.startsWith('story') ? '<p class="note">الستوري ما إلها كابشن.</p>' : `<label class="lbl">الكابشن</label>
      <textarea id="p-cap" rows="6" placeholder="اكتبي الكابشن أو خلّي مايا تكتبه…">${esc(pub.caption)}</textarea>
      <input id="p-idea" placeholder="عن شو البوست؟ (لمايا) — مثلا: ماسك ترميم الشعر، قبل وبعد">
      <div class="btns"><button id="p-maya" class="alt">✍️ مايا تكتب كابشن</button></div>`}
      <div class="btns"><button id="p-go">🚀 نشر على إنستغرام</button></div>
      <div id="p-msg" class="note"></div>`);
    mbody.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { keep(); pub.kind = b.dataset.kind; renderPublish(); }));
    const url = $('#p-url', mbody), cap = $('#p-cap', mbody), msg = $('#p-msg', mbody);
    function keep() { pub.url = url.value.trim(); if (cap) pub.caption = cap.value; }
    const prev = () => {
      const u = url.value.trim(); const box = $('#p-prev', mbody);
      box.innerHTML = /^https:\/\//.test(u) ? (isVid ? `<video src="${esc(u)}" muted playsinline controls preload="metadata"></video>` : `<img src="${esc(u)}" alt="">`) : '';
    };
    url.oninput = () => { keep(); prev(); }; cap && (cap.oninput = keep); prev();
    igPublishLimit().then((l) => { if (isOpen() && tab === 'publish' && !msg.textContent) msg.textContent = `نشرتي ${l.used} من ${l.total} المسموح بآخر 24 ساعة.`; }).catch(() => {});
    $('#p-maya', mbody)?.addEventListener('click', async (ev) => {
      const b = ev.currentTarget, idea = $('#p-idea', mbody).value.trim();
      b.disabled = true; b.textContent = '⏳ مايا عم تكتب…';
      try {
        cap.value = await draft('maya', `اكتبي كابشن واحد جاهز للنشر على الإنستغرام (${pub.kind === 'reel' ? 'ريل' : 'بوست صورة'}) — النص النهائي بس، بدون مقدمات ولا خيارات ولا شرح. فيه hook بأول سطر، جسم قصير، دعوة لفعل، و5–10 هاشتاغات بالآخر.\n\n${idea ? 'عن: ' + idea : 'عن منتج من منتجاتنا تختاريه إنتِ'}${pub.caption ? '\n\nمسودة موجودة (حسّنيها): ' + pub.caption.slice(0, 1500) : ''}`);
        keep();
      } catch (e) { toast('⚠️ ' + (e.message || e)); }
      b.disabled = false; b.textContent = '✍️ مايا تكتب كابشن';
    });
    $('#p-go', mbody).onclick = async (ev) => {
      keep();
      if (!/^https:\/\/\S+$/.test(pub.url)) return (msg.textContent = '⚠️ حطي رابط عام بيبلّش بـ https://');
      if (pub.caption && pub.caption.length > 2200) return (msg.textContent = '⚠️ الكابشن أطول من 2200 حرف.');
      const what = { image: 'بوست صورة', reel: 'ريل', 'story-image': 'ستوري صورة', 'story-video': 'ستوري فيديو' }[pub.kind];
      if (!confirm(`رح ينشر ${what} على @${igMeta().username || 'الحساب'} هلأ — بيطلع لكل المتابعات.\n\n${pub.kind.startsWith('story') ? '' : 'الكابشن:\n' + (pub.caption || '(بدون)').slice(0, 400) + '\n\n'}أنشر؟`)) return;
      const b = ev.currentTarget; b.disabled = true;
      try {
        const r = await igPublish({ kind: pub.kind, url: pub.url, caption: pub.caption, onState: (s) => (msg.textContent = '⏳ ' + s) });
        if (pub.caption) onSent('caption', pub.caption);
        msg.innerHTML = `✅ انتشر! ${r.permalink ? `<a href="${esc(r.permalink)}" target="_blank" rel="noopener">افتحيه على إنستغرام</a>` : ''}`;
        pub = { kind: pub.kind, url: '', caption: '' }; cache.media = null; cache.comments = null;
        toast('انتشر على إنستغرام ✅');
      } catch (e) { msg.textContent = '⚠️ ' + explainIg(e); }
      b.disabled = false;
    };
  }

  return { open, settingsHtml, bindSettings };
}
