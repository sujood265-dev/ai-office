// الموظفات الحيات: شخصيات ثلاثية الأبعاد بمكاتبهن + لوحة شغل لكل وحدة + توزيع مهام من ليلى + الإعدادات.
import { BRAND_KB, ROLES, TEAM_DIRECTORY } from './knowledge.js';
import { runAgent, explainError, getKey, setKey, testKey, getCost, resetCost, budget, setCredit, setMonthlyCap, remaining, confirmCost } from './ai.js';
import { loadPeople } from './people.js';
import { initInstagramUI } from './igpanel.js';
import { initTrainingUI, trainingSystemText, addExample, mergeTraining } from './training.js';
import { markChanged, pullAll, registerMergers, syncOn, syncRepo, syncStatus, testSync, clearSync, explainSync } from './sync.js';
import { igToken, igMedia, igComments, igMeta } from './instagram.js';

const LS_THREADS = 'resindle.threads';
const LS_NOTES = 'resindle.notes';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const $ = (sel, el = document) => el.querySelector(sel);

export function initAgents(O) {
  const { THREE, scene, camera, renderer, controls, seats, team, zones, flyTo } = O;
  const byId = Object.fromEntries(team.map((t) => [t.id, t]));
  const zoneOf = (a) => zones.find((z) => z.id === a.zone);

  // ================================================================ data
  let threads = {};
  try { threads = JSON.parse(localStorage.getItem(LS_THREADS) || '{}'); } catch { threads = {}; }
  for (const a of team) threads[a.id] ||= [];
  function save() {
    for (const id in threads) if (threads[id].length > 80) threads[id] = threads[id].slice(-80);
    try { localStorage.setItem(LS_THREADS, JSON.stringify(threads)); }
    catch { // المساحة امتلأت: احذف أقدم الأشياء المعتمدة
      for (const id in threads) threads[id] = threads[id].slice(-30);
      try { localStorage.setItem(LS_THREADS, JSON.stringify(threads)); } catch {}
    }
    markChanged('threads');
    refreshCounts();
  }
  const runtime = {}; // id → { status, abort, children }
  for (const a of team) runtime[a.id] = { status: 'idle', abort: null, children: [] };

  // ================================================================ 3D figures
  const SKIN = [0xf1c9a5, 0xe0ac86, 0xc98e66, 0xf5d5bb, 0xd9a07a, 0xb97a55];
  const HAIR = [0x2b1a12, 0x4a2c1d, 0x15100d, 0x6b4226, 0x8a5a3c, 0x1f1612];
  const HIJAB = new Set(['layla', 'hiba', 'hala', 'muna', 'noor', 'rasha']);
  const HIJAB_COL = [0xE3B8C1, 0xC58294, 0xF9E1E3, 0xd7c4b8, 0x8f6f7a, 0xefe6dc];
  const PANTS = [0x2d2a32, 0x3b3442, 0x4a4040, 0x1f2a3a];
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
  const figures = {};
  const pickables = [];

  function piece(geo, m, x, y, z, parent) {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh);
    return mesh;
  }

  function buildFigure(agent, i) {
    const g = new THREE.Group();
    const zc = new THREE.Color(zoneOf(agent)?.color || '#C58294');
    const top = std(zc.clone().lerp(new THREE.Color(0xffffff), 0.25));
    const skin = std(SKIN[i % SKIN.length], { roughness: 0.6 });
    const hairM = std(HAIR[(i * 7) % HAIR.length], { roughness: 0.9 });
    const pants = std(PANTS[i % PANTS.length]);
    const shoe = std(0x1a1414);
    // أرجل (قاعدة)
    for (const sx of [-0.09, 0.09]) {
      piece(new THREE.BoxGeometry(0.13, 0.13, 0.42), pants, sx, 0.6, 0.19, g);
      piece(new THREE.BoxGeometry(0.11, 0.46, 0.12), pants, sx, 0.34, 0.39, g);
      piece(new THREE.BoxGeometry(0.11, 0.07, 0.2), shoe, sx, 0.05, 0.44, g);
    }
    // جسم
    const body = new THREE.Group(); body.position.y = 0.62; g.add(body);
    const torso = piece(new THREE.CylinderGeometry(0.145, 0.175, 0.5, 14), top, 0, 0.26, 0, body);
    torso.rotation.x = 0.06;
    piece(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), skin, 0, 0.55, 0.01, body);
    const head = new THREE.Group(); head.position.set(0, 0.68, 0.02); body.add(head);
    piece(new THREE.SphereGeometry(0.125, 20, 16), skin, 0, 0, 0, head);
    const eye = std(0x1b1212, { roughness: 0.3 });
    for (const ex of [-0.042, 0.042]) piece(new THREE.SphereGeometry(0.014, 8, 6), eye, ex, 0.01, 0.115, head);
    const lip = std(0xc0606f);
    piece(new THREE.BoxGeometry(0.045, 0.012, 0.01), lip, 0, -0.05, 0.118, head);
    if (HIJAB.has(agent.id)) {
      const hm = std(HIJAB_COL[i % HIJAB_COL.length], { roughness: 0.85 });
      const cap = piece(new THREE.SphereGeometry(0.142, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hm, 0, 0.005, -0.018, head);
      cap.rotation.x = -0.5;
      const back = piece(new THREE.SphereGeometry(0.14, 16, 12), hm, 0, -0.01, -0.04, head);
      back.scale.set(1, 1, 0.85);
      piece(new THREE.CylinderGeometry(0.1, 0.2, 0.2, 16), hm, 0, -0.16, -0.01, head);
    } else {
      const cap = piece(new THREE.SphereGeometry(0.134, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM, 0, 0.012, -0.012, head);
      cap.rotation.x = -0.35;
      if (i % 3 === 0) piece(new THREE.SphereGeometry(0.065, 12, 10), hairM, 0, 0.1, -0.11, head); // كعكة
      else piece(new THREE.BoxGeometry(0.24, i % 3 === 1 ? 0.34 : 0.22, 0.07), hairM, 0, -0.1 - (i % 3 === 1 ? 0.06 : 0), -0.1, head); // شعر طويل
    }
    // إيدين: الكتف → الكوع → الساعد لقدام عاللابتوب
    const forearms = [];
    for (const sx of [-0.2, 0.2]) {
      const up = piece(new THREE.BoxGeometry(0.075, 0.28, 0.08), top, sx, 0.33, 0.06, body);
      up.rotation.x = -0.35;
      const elbow = new THREE.Group(); elbow.position.set(sx * 0.95, 0.2, 0.12); body.add(elbow);
      piece(new THREE.BoxGeometry(0.065, 0.065, 0.3), skin, 0, 0, 0.15, elbow);
      elbow.rotation.x = -0.12; elbow.rotation.y = -sx * 0.6;
      forearms.push(elbow);
    }
    g.traverse((m) => { if (m.isMesh) { m.userData.agentId = agent.id; pickables.push(m); } });
    return { g, body, head, forearms, phase: i * 1.7 };
  }

  function bubbleSprite() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    s.scale.set(1.5, 0.375, 1); s.renderOrder = 12; s.visible = false;
    s.userData.draw = (text, bg) => {
      const g = c.getContext('2d'); g.clearRect(0, 0, 512, 128);
      g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, 500, 96, 48); g.fill();
      g.beginPath(); g.moveTo(236, 100); g.lineTo(256, 124); g.lineTo(276, 100); g.fill();
      g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = 'bold 46px Tahoma, Arial';
      g.fillText(text, 256, 70); tex.needsUpdate = true;
    };
    return s;
  }

  team.forEach((agent, i) => {
    const seat = seats.find((s) => s.agent?.id === agent.id);
    if (!seat) return;
    const f = buildFigure(agent, i);
    f.g.position.copy(seat.position);
    f.g.rotation.y = seat.rotationY;
    scene.add(f.g);
    f.bubble = bubbleSprite(); f.bubble.position.set(0, 2.25, 0); f.g.add(f.bubble);
    f.seat = seat;
    if (seat.chair) seat.chair.rotation.y = Math.PI; // كرسي مستقيم تحت الموظفة
    seat.desk?.traverse((m) => { if (m.isMesh || m.isSprite) { m.userData.agentId = agent.id; pickables.push(m); } });
    figures[agent.id] = f;
  });

  function setStatus(id, status) {
    runtime[id].status = status;
    const f = figures[id]; if (!f) return;
    f.person?.setWorking(status === 'working');
    const pending = threads[id].filter((m) => m.role === 'assistant' && m.status === 'review').length;
    if (status === 'working') { f.bubble.userData.draw('⌨️ عم تشتغل…', 'rgba(197,130,148,0.95)'); f.bubble.visible = true; }
    else if (status === 'talking') { f.bubble.userData.draw('🗣️ عم تحكي…', 'rgba(99,102,241,0.92)'); f.bubble.visible = true; }
    else if (status === 'meeting') f.bubble.visible = false;
    else if (pending) { f.bubble.userData.draw(`📋 جاهز للمراجعة (${pending})`, 'rgba(16,150,110,0.92)'); f.bubble.visible = true; }
    else f.bubble.visible = false;
    renderTeamGrid();
  }

  // موظفات واقعيات: بنحمّلهن بالخلفية وبنبدّل الشخصيات البسيطة فيهن وحدة وحدة
  loadPeople(O, team.map((a) => a.id), (p) => {
    const f = figures[p.id]; if (!f) return;
    f.person = p;
    f.g.visible = false;
    f.bubble.position.set(0, 0, 0); p.anchor.add(f.bubble);
    pickables.push(p.hit);
    p.setWorking(runtime[p.id].status === 'working');
  }).catch((e) => console.warn('people load failed', e));

  // حركة: كتابة عالكيبورد وقت الشغل، تنفس خفيف وقت الراحة
  O.onFrame.push((dt, t) => {
    for (const id in figures) {
      const f = figures[id], working = runtime[id].status === 'working';
      if (working) {
        f.forearms[0].rotation.x = -0.12 + Math.sin(t * 16 + f.phase) * 0.09;
        f.forearms[1].rotation.x = -0.12 + Math.sin(t * 16 + f.phase + 2) * 0.09;
        f.head.rotation.x = 0.12 + Math.sin(t * 2 + f.phase) * 0.03;
        f.head.rotation.y = Math.sin(t * 0.9 + f.phase) * 0.08;
        f.bubble.position.y = 2.25 + Math.sin(t * 4) * 0.04;
      } else {
        f.forearms[0].rotation.x = f.forearms[1].rotation.x = -0.12;
        f.head.rotation.x = 0.05 + Math.sin(t * 0.7 + f.phase) * 0.04;
        f.head.rotation.y = Math.sin(t * 0.35 + f.phase) * 0.25;
        f.body.scale.y = 1 + Math.sin(t * 1.6 + f.phase) * 0.008;
      }
    }
  });

  // ضغطة على الموظفة/مكتبها → يفتح الشغل
  const ray = new THREE.Raycaster();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8 || performance.now() - down.t > 600) return;
    const r = renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible);
    if (hit) openDrawer(hit.object.userData.agentId, true);
  });

  function focusAgent(id) {
    const f = figures[id]; if (!f) return;
    const pos = f.seat.position, r = f.seat.rotationY;
    const fwd = new THREE.Vector3(Math.sin(r), 0, Math.cos(r)), side = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r));
    const target = pos.clone().add(new THREE.Vector3(0, 0.9, 0)).addScaledVector(fwd, 0.3).addScaledVector(side, -0.9);
    const cam = pos.clone().addScaledVector(fwd, 1.6).addScaledVector(side, 3.2).add(new THREE.Vector3(0, 2.5, 0));
    // إذا الدرج مفتوح عالشمال، زيح الكاميرا شوي
    flyTo(target, cam, 1.2);
  }

  // ================================================================ prompts
  const today = () => new Date().toLocaleDateString('en-CA');
  function systemFor(id) {
    const notes = (localStorage.getItem(LS_NOTES) || '').trim();
    return [
      { type: 'text', text: BRAND_KB },
      { type: 'text', text: '# تدريب الفريق\n' + trainingSystemText(), cache_control: { type: 'ephemeral' } },
      { type: 'text', text: `# دورك\n${ROLES[id].mission}\n\n${TEAM_DIRECTORY}` +
        (notes ? `\n\n# معلومات إضافية من إدارة الشركة\n${notes}` : '') + `\n\nتاريخ اليوم: ${today()}` },
    ];
  }
  function historyFor(id, limit = 10) {
    const items = threads[id].filter((m) => m.role === 'user' || m.role === 'assistant').slice(-limit);
    const out = [];
    for (const m of items) {
      const last = out[out.length - 1];
      if (last && last.role === m.role) last.content += '\n\n' + m.text;
      else out.push({ role: m.role, content: m.text });
    }
    while (out.length && out[0].role !== 'user') out.shift();
    return out;
  }

  // ================================================================ run one agent task
  async function runTask(id, text, { from = null, parentAbort = null } = {}) {
    const rt = runtime[id];
    if (rt.status === 'working') throw new Error('busy');
    const msgs = historyFor(id);
    if (msgs.length && msgs[msgs.length - 1].role === 'user') msgs[msgs.length - 1].content += '\n\n' + text;
    else msgs.push({ role: 'user', content: text });
    threads[id].push({ id: uid(), role: 'user', text, ts: Date.now(), from });
    save();
    const ac = new AbortController(); rt.abort = ac;
    parentAbort?.signal.addEventListener('abort', () => ac.abort());
    setStatus(id, 'working'); if (openId === id) renderThread();
    try {
      const res = await runAgent({ system: systemFor(id), messages: msgs, web: !!ROLES[id].web, signal: ac.signal,
        onText: (t) => { if (openId === id) updateStreaming(t); } });
      threads[id].push({ id: uid(), role: 'assistant', text: res.text, ts: Date.now(), status: 'review', from, sources: res.sources, usd: res.usd });
      return res.text;
    } catch (e) {
      threads[id].push({ id: uid(), role: 'error', text: explainError(e), ts: Date.now() });
      if (e?.name === 'NoKeyError') openSettings();
      return null;
    } finally {
      rt.abort = null; save(); setStatus(id, 'idle');
      if (openId === id) renderThread();
    }
  }

  // ================================================================ Leila: توزيع مهمة على الفريق
  const PLAN_SCHEMA = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      tasks: { type: 'array', items: { type: 'object', properties: {
        agent: { type: 'string', enum: team.filter((a) => a.id !== 'layla').map((a) => a.id) },
        task: { type: 'string' } }, required: ['agent', 'task'], additionalProperties: false } },
    },
    required: ['summary', 'tasks'], additionalProperties: false,
  };
  const ID_LIST = team.filter((a) => a.id !== 'layla').map((a) => `${a.id} = ${a.name} (${a.role})`).join('\n');

  async function orchestrate(request) {
    const id = 'layla', rt = runtime[id];
    const ac = new AbortController(); rt.abort = ac;
    threads[id].push({ id: uid(), role: 'user', text: request, ts: Date.now(), team: true });
    save(); setStatus(id, 'working'); if (openId === id) renderThread();
    try {
      const plan = await runAgent({
        system: systemFor(id), signal: ac.signal, schema: PLAN_SCHEMA, maxTokens: 6000, countTask: false,
        messages: [{ role: 'user', content: `طلب من إدارة الشركة:\n"""${request}"""\n\nوزّعي الطلب على الموظفات الأنسب (من 2 لـ 5). كل مهمة لازم تكون واضحة ومستقلة وفيها كل السياق اللازم عشان الموظفة تنفذها لحالها، ومكتوبة بالعربي. summary = جملة أو جملتين عن الخطة.\n\nالـ IDs:\n${ID_LIST}` }],
        onText: () => {},
      });
      let parsed;
      try { parsed = JSON.parse(plan.text); } catch { throw Object.assign(new Error('ما قدرت أفهم خطة التوزيع. جرب/ي كمان مرة.'), { userMsg: true }); }
      const tasks = (parsed.tasks || []).filter((t) => byId[t.agent]).slice(0, 5);
      const planItem = { id: uid(), role: 'plan', ts: Date.now(), text: parsed.summary || '', tasks: tasks.map((t) => ({ ...t, state: 'working' })) };
      threads[id].push(planItem); save(); if (openId === id) renderThread();

      // نفّذ المهام (3 مع بعض بالمرة)
      const results = [];
      let next = 0;
      async function worker() {
        while (next < tasks.length && !ac.signal.aborted) {
          const k = next++, t = tasks[k];
          let out = null;
          if (runtime[t.agent].status !== 'idle') out = null;
          else out = await runTask(t.agent, t.task, { from: 'layla', parentAbort: ac });
          planItem.tasks[k].state = out ? 'done' : 'failed';
          results[k] = out; save(); if (openId === id) renderThread();
        }
      }
      await Promise.all([worker(), worker(), worker()]);
      if (ac.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });

      const parts = tasks.map((t, k) => results[k] ? `## ${byId[t.agent].name} — ${byId[t.agent].role}\nالمهمة: ${t.task}\n\n${results[k]}` : null).filter(Boolean);
      if (!parts.length) throw Object.assign(new Error('ولا موظفة قدرت تخلص مهمتها.'), { userMsg: true });
      const report = await runAgent({
        system: systemFor(id), signal: ac.signal, countTask: true,
        messages: [{ role: 'user', content: `الطلب الأصلي من إدارة الشركة:\n"""${request}"""\n\nهاي نتائج الفريق:\n\n${parts.join('\n\n---\n\n')}\n\nاعمليلي تقرير واحد مرتب ومختصر: ملخص تنفيذي، أهم المخرجات من كل قسم (بدون تكرار كل التفاصيل — التفاصيل موجودة عند كل موظفة)، القرارات اللي بتحتاج موافقة، وخطة "الخطوات الجاية" مرتبة حسب الأولوية.` }],
        onText: (t) => { if (openId === id) updateStreaming(t); },
      });
      threads[id].push({ id: uid(), role: 'assistant', text: report.text, ts: Date.now(), status: 'review', report: true });
    } catch (e) {
      threads[id].push({ id: uid(), role: 'error', text: e?.userMsg ? e.message : explainError(e), ts: Date.now() });
      if (e?.name === 'NoKeyError') openSettings();
    } finally {
      rt.abort = null; save(); setStatus(id, 'idle');
      if (openId === id) renderThread();
    }
  }

  // ================================================================ markdown (آمن: كلشي escaped)
  function md(src) {
    const inline = (s) => esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])_([^_]+)_(?=$|[\s).,،])/g, '$1<i>$2</i>');
    const lines = String(src).split('\n');
    let html = '', list = null, table = null;
    const close = () => { if (list) { html += `</${list}>`; list = null; } if (table) { html += '</table></div>'; table = null; } };
    for (const raw of lines) {
      const l = raw.trimEnd();
      if (/^\s*\|.*\|\s*$/.test(l)) {
        if (list) { html += `</${list}>`; list = null; }
        const cells = l.trim().slice(1, -1).split('|').map((c) => c.trim());
        if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        if (!table) { html += '<div class="tbl"><table>'; table = true; html += '<tr>' + cells.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr>'; }
        else html += '<tr>' + cells.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>';
        continue;
      }
      if (table) { html += '</table></div>'; table = null; }
      let m;
      if ((m = l.match(/^(#{1,4})\s+(.*)/))) { close(); html += `<h${Math.min(m[1].length + 3, 6)}>${inline(m[2])}</h${Math.min(m[1].length + 3, 6)}>`; }
      else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if (/^\s*(---|\*\*\*)\s*$/.test(l)) { close(); html += '<hr>'; }
      else if (!l.trim()) { close(); }
      else { close(); html += `<p>${inline(l)}</p>`; }
    }
    close();
    return html;
  }

  // ================================================================ UI: الدرج (شغل الموظفة)
  const ui = document.createElement('div');
  ui.innerHTML = `
  <aside id="drawer" class="hidden" aria-live="polite">
    <header><div class="av"></div><div class="who"><b></b><small></small></div><button class="x" aria-label="إغلاق">✕</button></header>
    <div class="msgs"></div>
    <div class="quick"></div>
    <label class="teammode"><input type="checkbox" checked> 🧩 وزّعي المهمة على الفريق وجمّعيلي تقرير</label>
    <div class="composer">
      <textarea rows="2" placeholder="اكتب/ي المهمة هون…"></textarea>
      <button class="send">إرسال</button><button class="stop hidden">⏹ وقف</button>
    </div>
  </aside>
  <div id="modal" class="hidden"><div class="card"><button class="x" aria-label="إغلاق">✕</button><div class="body"></div></div></div>
  <div id="toast" class="hidden"></div>`;
  document.body.append(...ui.children);
  const drawer = $('#drawer'), msgsEl = $('.msgs', drawer), ta = $('textarea', drawer);
  let openId = null;

  function openDrawer(id, fly = false) {
    const a = byId[id]; if (!a) return;
    openId = id;
    const z = zoneOf(a);
    $('.av', drawer).textContent = a.name[0];
    $('.av', drawer).style.background = z?.color || '#C58294';
    $('.who b', drawer).textContent = a.name;
    $('.who small', drawer).textContent = `${a.role} · ${z?.name || ''}`;
    $('.teammode', drawer).classList.toggle('hidden', id !== 'layla');
    $('.quick', drawer).innerHTML = ROLES[id].quick.map((q) => `<button>${esc(q)}</button>`).join('');
    $('.quick', drawer).querySelectorAll('button').forEach((b, k) => (b.onclick = () => { ta.value = ROLES[id].quick[k]; ta.focus(); }));
    drawer.classList.remove('hidden');
    document.body.classList.add('drawer-open');
    if (innerWidth < 1400) $('#panel')?.classList.add('min');
    renderThread();
    if (fly) focusAgent(id);
    closeModal();
  }
  function closeDrawer() { drawer.classList.add('hidden'); document.body.classList.remove('drawer-open'); openId = null; }
  $('.x', drawer).onclick = closeDrawer;

  const fmtTime = (ts) => new Date(ts).toLocaleString('ar', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const STATUS = { review: ['بانتظار المراجعة', 'st-review'], approved: ['✅ معتمد', 'st-ok'], changes: ['✏️ طلبت تعديل', 'st-ch'] };

  function renderThread(scrollToId = null) {
    if (!openId) return;
    const id = openId, list = threads[id];
    const working = runtime[id].status === 'working';
    let h = '';
    if (!list.length) h += `<div class="empty">👋 أهلا! أنا ${esc(byId[id].name)}، ${esc(byId[id].role)}.<br>اكتب/ي مهمة أو اختار/ي اقتراح من تحت.</div>`;
    for (const m of list) {
      if (m.role === 'user') h += `<div class="m user" data-id="${m.id}">${m.from ? `<span class="tag">📌 من ${esc(byId[m.from]?.name || '')}</span>` : ''}${m.team ? '<span class="tag">🧩 مهمة للفريق</span>' : ''}${m.meeting ? '<span class="tag">🗣️ موضوع اجتماع</span>' : ''}${esc(m.text).replace(/\n/g, '<br>')}<time>${fmtTime(m.ts)}</time></div>`;
      else if (m.role === 'error') h += `<div class="m err">⚠️ ${esc(m.text)}</div>`;
      else if (m.role === 'plan') h += `<div class="m plan"><b>🧩 وزّعت المهمة:</b><p>${esc(m.text)}</p><ul>${m.tasks.map((t) => `<li class="${t.state}"><a data-open="${t.agent}">${esc(byId[t.agent]?.name || t.agent)}</a> ${t.state === 'done' ? '✅' : t.state === 'failed' ? '⚠️' : '⏳'} — ${esc(t.task)}</li>`).join('')}</ul></div>`;
      else if (m.role === 'meeting') h += `<div class="m plan"><b>🗣️ الاجتماع — ${m.people.length + 1} موظفات</b><ul>${m.people.map((p) => `<li class="${p.state}"><a data-open="${p.id}">${esc(byId[p.id]?.name || p.id)}</a> ${p.state === 'done' ? '✅' : p.state === 'failed' ? '⚠️' : p.state === 'talking' ? '🗣️' : '⏳'}${p.text ? `<details><summary>المداخلة</summary><div class="md">${md(p.text)}</div></details>` : ''}</li>`).join('')}</ul></div>`;
      else if (m.role === 'assistant') {
        const [label, cls] = STATUS[m.status] || STATUS.review;
        h += `<div class="m bot" data-id="${m.id}">${m.report ? '<span class="tag">📊 تقرير الفريق</span>' : ''}${m.meeting ? '<span class="tag">🗣️ محضر الاجتماع</span>' : ''}<div class="md">${md(m.text)}</div>` +
          (m.sources?.length ? `<details class="src"><summary>🔗 مصادر (${m.sources.length})</summary>${m.sources.slice(0, 12).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join('')}</details>` : '') +
          `<div class="acts"><span class="st ${cls}">${label}</span><button data-act="copy">📋 نسخ</button><button data-act="ok">✅ اعتماد</button><button data-act="edit">✏️ تعديل</button><button data-act="star" title="احفظي هاد النص كمثال على أسلوبك">⭐ هيك بحكي</button>${IG_STAFF.has(id) ? '<button data-act="ig">📸 للنشر</button>' : ''}</div><time>${fmtTime(m.ts)}</time></div>`;
      }
    }
    if (working) h += `<div class="m bot live"><div class="md"><p class="typing">⌨️ عم تشتغل…</p></div></div>`;
    msgsEl.innerHTML = h;
    msgsEl.querySelectorAll('[data-open]').forEach((a) => (a.onclick = () => openDrawer(a.dataset.open, true)));
    msgsEl.querySelectorAll('.m.bot[data-id] .acts button').forEach((b) => (b.onclick = () => act(id, b.closest('.m').dataset.id, b.dataset.act)));
    $('.send', drawer).classList.toggle('hidden', working);
    $('.stop', drawer).classList.toggle('hidden', !working);
    const target = scrollToId && msgsEl.querySelector(`[data-id="${scrollToId}"]`);
    if (target) target.scrollIntoView({ block: 'start' }); else msgsEl.scrollTop = msgsEl.scrollHeight;
  }
  function updateStreaming(text) {
    const live = $('.m.live .md', msgsEl); if (!live) return;
    const atBottom = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 80;
    live.innerHTML = md(text);
    if (atBottom) msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); }
    catch { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); document.execCommand('copy'); x.remove(); }
    toast('انسخ ✅');
  }
  function act(id, mid, what) {
    const m = threads[id].find((x) => x.id === mid); if (!m) return;
    if (what === 'copy') return copyText(m.text);
    if (what === 'star') { addExample(m.text, IG_STAFF.has(id) ? 'caption' : id === 'hiba' ? 'reply' : 'other', 'staff'); return toast('⭐ انحفظ كمثال على أسلوبك'); }
    if (what === 'ig') return ig.open('publish', { caption: m.text.replace(/\*\*/g, '').trim().slice(0, 2200) });
    if (what === 'ok') { m.status = 'approved'; toast('انعتمد ✅'); }
    if (what === 'edit') { m.status = 'changes'; ta.value = 'عدّلي: '; ta.focus(); }
    save(); setStatus(id, runtime[id].status); renderThread(mid);
  }

  async function send() {
    const id = openId, text = ta.value.trim();
    if (!id || !text) return;
    if (!getKey()) { openSettings(); toast('لازم تحط/ي مفتاح Claude API أول'); return; }
    if (runtime[id].status === 'working') return;
    if (runtime[id].status !== 'idle') { toast('هي بالاجتماع هلأ — بعد ما يخلص بتقدر/ي تبعث/ي'); return; }
    ta.value = '';
    if (id === 'layla' && $('.teammode input', drawer).checked) orchestrate(text);
    else runTask(id, text);
  }
  $('.send', drawer).onclick = send;
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); });
  $('.stop', drawer).onclick = () => { const rt = runtime[openId]; rt?.abort?.abort(); };

  // ================================================================ UI: نافذة (الفريق والمهام / الإعدادات)
  const modal = $('#modal'), mbody = $('.body', modal);
  function closeModal() { modal.classList.add('hidden'); modal.dataset.kind = ''; }
  $('.x', modal).onclick = closeModal;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  let boardTab = 'team';
  function openBoard(tab = boardTab) {
    boardTab = tab; modal.dataset.kind = 'board'; modal.classList.remove('hidden');
    renderBoard();
  }
  function allDeliverables() {
    const out = [];
    for (const a of team) for (const m of threads[a.id]) if (m.role === 'assistant') out.push({ a, m });
    return out.sort((x, y) => y.m.ts - x.m.ts);
  }
  function renderTeamGrid() { if (modal.dataset.kind === 'board' && boardTab === 'team') renderBoard(); }
  function renderBoard() {
    const all = allDeliverables();
    const pending = all.filter((d) => d.m.status === 'review' || d.m.status === 'changes');
    const done = all.filter((d) => d.m.status === 'approved');
    let h = `<h2>📋 الفريق والمهام</h2><div class="tabs">
      <button data-tab="team" class="${boardTab === 'team' ? 'on' : ''}">👥 الفريق</button>
      <button data-tab="pending" class="${boardTab === 'pending' ? 'on' : ''}">بانتظار المراجعة (${pending.length})</button>
      <button data-tab="done" class="${boardTab === 'done' ? 'on' : ''}">معتمد (${done.length})</button></div>`;
    if (boardTab === 'team') {
      h += '<div class="grid">' + team.map((a) => {
        const z = zoneOf(a), st = runtime[a.id].status;
        const p = threads[a.id].filter((m) => m.role === 'assistant' && m.status === 'review').length;
        return `<button class="person" data-open="${a.id}"><span class="av" style="background:${z?.color}">${esc(a.name[0])}</span><span><b>${esc(a.name)}</b><small>${esc(a.role)}</small></span>${st === 'working' ? '<em class="w">⌨️</em>' : p ? `<em>${p}</em>` : ''}</button>`;
      }).join('') + '</div>';
    } else {
      const items = boardTab === 'pending' ? pending : done;
      h += items.length ? '<div class="list">' + items.slice(0, 60).map(({ a, m }) => {
        const first = m.text.replace(/[#*_`>|]/g, '').split('\n').find((l) => l.trim()) || '';
        return `<button class="row-item" data-open="${a.id}" data-mid="${m.id}"><span class="dot" style="background:${zoneOf(a)?.color}"></span><span class="t"><b>${esc(a.name)}${m.report ? ' · 📊 تقرير' : ''}</b><small>${esc(first.slice(0, 110))}</small></span><time>${fmtTime(m.ts)}</time></button>`;
      }).join('') + '</div>' : `<div class="empty">${boardTab === 'pending' ? 'ما في إشي بانتظار المراجعة 👌' : 'لسا ما في إشي معتمد.'}</div>`;
    }
    mbody.innerHTML = h;
    mbody.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => openBoard(b.dataset.tab)));
    mbody.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { openDrawer(b.dataset.open, true); if (b.dataset.mid) renderThread(b.dataset.mid); }));
  }

  function openSettings() {
    modal.dataset.kind = 'settings'; modal.classList.remove('hidden');
    const has = !!getKey(), c = getCost();
    mbody.innerHTML = `<h2>⚙️ الإعدادات</h2>
      <h3>🔑 مفتاح Claude API</h3>
      <p class="note">المفتاح بينحفظ <b>بس على هاد الجهاز</b> (بالمتصفح)، وما بينبعت لأي مكان غير Claude نفسه. ما تبعث/ي المفتاح بالشات لحدا.</p>
      <input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has ? '•••••••• (محفوظ — اكتب/ي مفتاح جديد للتغيير)' : 'sk-ant-…'}">
      <div class="btns"><button id="k-save">حفظ</button><button id="k-test" class="alt">فحص المفتاح</button>${has ? '<button id="k-del" class="alt danger">حذف</button>' : ''}</div>
      <div id="k-msg" class="note">${has ? '✅ في مفتاح محفوظ.' : 'ما في مفتاح لسا. بتجيبه من platform.claude.com ← API Keys.'}</div>
      ${ig.settingsHtml()}
      <h3>☁️ الذاكرة الدائمة</h3>
      <p class="note">بدون هاد، كلشي (التدريب، الهايلايت، المحادثات) محفوظ <b>بس على هاد الجهاز</b> وممكن يضيع. مع الذاكرة الدائمة بينحفظ بريبو GitHub <b>خاص فيكِ</b>، وبيوصل لحاله للآيباد والآيفون.</p>
      <input id="gh-repo" dir="ltr" placeholder="sujood265-dev/resindle-office-data" value="${esc(syncRepo())}">
      <input id="gh-tok" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${syncOn() ? '•••••••• (محفوظ — الصقي توكن جديد للتغيير)' : 'GitHub token (github_pat_…)'}">
      <div class="btns"><button id="gh-save">حفظ وتشغيل</button>${syncOn() ? '<button id="gh-del" class="alt danger">إيقاف</button>' : ''}</div>
      <div id="gh-msg" class="note">${syncOn() ? '✅ شغالة · ' + esc(syncStatus()) : 'مش شغالة لسا.'}</div>
      <h3>📝 معلومات إضافية للفريق</h3>
      <p class="note">كلشي بتكتب/ي هون بيعرفوه كل الموظفات: مدة وتكلفة الشحن، سياسة الإرجاع، طرق الدفع، ساعات الرد، رقم التواصل، عروض حالية…</p>
      <textarea id="notes" rows="5" placeholder="مثال: الشحن 2–4 أيام عمل، 30₪، مجاني فوق 300₪…">${esc(localStorage.getItem(LS_NOTES) || '')}</textarea>
      <div class="btns"><button id="n-save">حفظ المعلومات</button></div>
      <h3>💰 الرصيد والمصروف</h3>
      ${budget().out ? '<p class="note warn">💳 الرصيد بحساب Claude خلص. اشحني من <b>platform.claude.com ← Billing ← Add credits</b>، وبعدين اكتبي هون قديش شحنتي.</p>' : ''}
      <div class="cost"><div><b>${remaining() == null ? '—' : '$' + remaining().toFixed(2)}</b><span>ضل معك (تقريبًا)</span></div><div><b>$${c.monthUsd.toFixed(2)}</b><span>هالشهر · ${c.tasks} مهمة</span></div><div><b>$${c.totalUsd.toFixed(2)}</b><span>المجموع</span></div></div>
      <label class="lbl">شحنتي رصيد؟ اكتبي قديش (بالدولار) — المكتب بيعدّ من هون:</label>
      <div class="btns"><input id="cr-amt" type="number" inputmode="decimal" min="0" step="1" placeholder="مثلًا 20" style="flex:1"><button id="cr-save">حفظ</button></div>
      <label class="lbl">حد شهري للمكتب (اختياري) — إذا وصلتيله، المكتب بيسألك قبل ما يكمل:</label>
      <div class="btns"><input id="cap-amt" type="number" inputmode="decimal" min="0" step="1" placeholder="مثلًا 30" value="${budget().cap || ''}" style="flex:1"><button id="cap-save" class="alt">حفظ</button></div>
      <p class="note">💡 تقريبًا: رد أو كابشن 1–2 سنت · مهمة عادية 5–10 سنت · صورة 1–2 سنت · فيديو هايلايت 20–30 سنت · اجتماع حوالي دولار. قبل الأشياء الغالية المكتب بيسألك.</p>
      <p class="note">الرقم تقديري حسب الاستعمال على هاد الجهاز — الفاتورة الرسمية بـ Claude Console. بننصح تحط/ي حد شهري للمصروف هناك (Limits).</p>
      <div class="btns"><button id="c-reset" class="alt">تصفير العداد</button><button id="h-clear" class="alt danger">مسح كل المحادثات</button></div>`;
    const msg = $('#k-msg', mbody), inp = $('#k', mbody);
    $('#k-save', mbody).onclick = () => {
      const v = inp.value.trim();
      if (!v) return (msg.textContent = 'اكتب/ي المفتاح أول.');
      if (!/^sk-ant-/.test(v)) return (msg.textContent = '⚠️ المفتاح لازم يبلّش بـ sk-ant-');
      setKey(v); inp.value = ''; msg.textContent = '✅ انحفظ. هلأ اضغط/ي "فحص المفتاح".';
    };
    $('#k-test', mbody).onclick = async () => {
      const v = inp.value.trim(); if (v && /^sk-ant-/.test(v)) { setKey(v); inp.value = ''; }
      msg.textContent = '⏳ عم بفحص…';
      try { await testKey(); msg.textContent = '✅ المفتاح شغال! الفريق جاهز للشغل.'; }
      catch (e) { msg.textContent = '⚠️ ' + explainError(e); }
    };
    $('#k-del', mbody)?.addEventListener('click', () => { setKey(''); openSettings(); toast('انحذف المفتاح'); });
    ig.bindSettings(mbody);
    $('#n-save', mbody).onclick = () => { localStorage.setItem(LS_NOTES, $('#notes', mbody).value); markChanged('notes'); toast('انحفظت المعلومات ✅'); };
    const sm = $('#gh-msg', mbody);
    $('#gh-save', mbody).onclick = async () => {
      sm.textContent = '⏳ عم بفحص…';
      try { const r = await testSync($('#gh-repo', mbody).value, $('#gh-tok', mbody).value); sm.textContent = '⏳ عم بزامن…'; await pullAll(); sm.innerHTML = `✅ الذاكرة الدائمة شغالة على <b>${esc(r)}</b>. كلشي بينحفظ هناك لحاله.`; $('#gh-tok', mbody).value = ''; }
      catch (e) { sm.textContent = '⚠️ ' + explainSync(e); }
    };
    $('#gh-del', mbody)?.addEventListener('click', () => { if (!confirm('توقفي المزامنة على هاد الجهاز؟ (المعلومات بتضل محفوظة بـ GitHub)')) return; clearSync(); openSettings(); });
    $('#c-reset', mbody).onclick = () => { resetCost(); openSettings(); };
    $('#cr-save', mbody).onclick = () => { const v = parseFloat($('#cr-amt', mbody).value); if (!(v > 0)) return toast('اكتبي المبلغ'); setCredit(v); toast('انحفظ ✅'); openSettings(); };
    $('#cap-save', mbody).onclick = () => { setMonthlyCap(parseFloat($('#cap-amt', mbody).value) || 0); toast('انحفظ ✅'); openSettings(); };
    $('#h-clear', mbody).onclick = () => {
      if (!confirm('أكيد بدك تمسح/ي كل المحادثات والمهام من هاد الجهاز؟')) return;
      for (const a of team) threads[a.id] = [];
      save(); team.forEach((a) => setStatus(a.id, 'idle')); if (openId) renderThread(); toast('انمسح كلشي');
    };
  }


  // ================================================================ اجتماع: الموظفات بيمشوا لغرفة الاجتماعات، كل وحدة بتحكي مداخلتها، وليلى بتكتب المحضر
  let meet = null;
  const MEET_SEATS = seats.filter((s) => s.zone === 'meeting');
  const meetHead = MEET_SEATS.reduce((a, b) => (b.position.x < a.position.x ? b : a), MEET_SEATS[0]);
  const meetOthers = MEET_SEATS.filter((s) => s !== meetHead).sort((a, b) => (a.position.z < 12) - (b.position.z < 12) || a.position.x - b.position.x).reverse();
  const MAX_MEET = MEET_SEATS.length - 1;
  const bar = document.createElement('div'); bar.id = 'meetbar'; bar.className = 'hidden'; document.body.appendChild(bar);
  function showBar(state, done = false) {
    if (!meet) { bar.classList.add('hidden'); return; }
    bar.innerHTML = `<span>🗣️ <b>اجتماع:</b> ${esc(meet.topic.slice(0, 40))}${meet.topic.length > 40 ? '…' : ''} · ${esc(state)}</span>` +
      `<button data-b="look">👀 شوف/ي</button>${done ? '<button data-b="min">📝 المحضر</button>' : ''}<button data-b="end" class="alt">إنهاء</button>`;
    bar.classList.remove('hidden');
    bar.querySelector('[data-b=look]').onclick = lookMeeting;
    bar.querySelector('[data-b=min]')?.addEventListener('click', () => openDrawer('layla', false));
    bar.querySelector('[data-b=end]').onclick = endMeeting;
  }
  function lookMeeting() { flyTo(new THREE.Vector3(-18.3, 0.5, 11.9), new THREE.Vector3(-14.2, 5.6, 17.7), 1.4); }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function startMeeting(topic, ids) {
    if (meet) return toast('في اجتماع شغال هلأ');
    if (!getKey()) { openSettings(); toast('لازم تحط/ي مفتاح Claude API أول'); return; }
    const all = ['layla', ...ids].filter((id) => runtime[id].status === 'idle');
    if (all[0] !== 'layla') return toast('ليلى مشغولة هلأ — جرب/ي بعد شوي');
    if (!confirmCost(`🗣️ اجتماع مع ${all.length} موظفات — كل وحدة بتكتب مداخلة وليلى بتلخّص.`, 0.06 * all.length + 0.15)) return;
    const ac = new AbortController();
    meet = { topic, ids: all.slice(1), ac, seats: {} };
    all.forEach((id, k) => { const st = k === 0 ? meetHead : meetOthers[k - 1]; meet.seats[id] = st; setStatus(id, 'meeting'); figures[id].person?.attend(st); });
    closeModal(); lookMeeting(); showBar('الفريق عم يتجمّع…');
    const lid = 'layla';
    threads[lid].push({ id: uid(), role: 'user', text: topic, ts: Date.now(), meeting: true });
    const item = { id: uid(), role: 'meeting', ts: Date.now(), topic, people: meet.ids.map((id) => ({ id, state: 'wait', text: '' })) };
    threads[lid].push(item); save(); if (openId === lid) renderThread();
    const me = meet;
    // استنّى لحتى يقعدوا (أو 50 ثانية)
    for (let t = 0; t < 100 && !ac.signal.aborted; t++) {
      if (all.every((id) => { const p = figures[id].person; return !p || (p.cur === me.seats[id] && p.state === 'sit'); })) break;
      await sleep(500);
    }
    if (ac.signal.aborted) return;
    const names = all.map((id) => `${byId[id].name} (${byId[id].role})`).join('، ');
    try {
      showBar('المداخلات…');
      let next = 0;
      const worker = async () => {
        while (next < me.ids.length && !ac.signal.aborted) {
          const k = next++, id = me.ids[k], p = figures[id].person;
          item.people[k].state = 'talking'; setStatus(id, 'talking'); p?.talk(true); if (openId === lid) renderThread();
          try {
            const r = await runAgent({ system: systemFor(id), signal: ac.signal, maxTokens: 3000, countTask: false, onText: () => {},
              messages: [{ role: 'user', content: `اجتماع لفريق Resindle بإدارة ليلى.\nالموضوع من إدارة الشركة:\n"""${topic}"""\n\nالحاضرات: ${names}.\n\nاحكي مداخلتك بالاجتماع من زاوية دورك أنتِ بالذات (${byId[id].role}): من 3 لـ 6 نقاط قصيرة وعملية — أفكار، معلومات بتعرفيها، مخاطر، وشو بتقدري تنفذي أنتِ هالأسبوع. بدون مقدمات وبدون كلام عام.` }] });
            item.people[k] = { id, state: 'done', text: r.text };
          } catch (e) {
            item.people[k] = { id, state: 'failed', text: '' };
            if (e?.name === 'AbortError' || ac.signal.aborted) return;
            if (e?.name === 'NoKeyError') throw e;
          } finally { p?.talk(false); if (meet === me) setStatus(id, 'meeting'); save(); if (openId === lid) renderThread(); }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (ac.signal.aborted) return;
      const parts = item.people.filter((p) => p.text).map((p) => `## ${byId[p.id].name} — ${byId[p.id].role}\n${p.text}`);
      if (!parts.length) throw Object.assign(new Error('ولا وحدة قدرت تحكي مداخلتها.'), { userMsg: true });
      showBar('ليلى عم تكتب المحضر…');
      setStatus(lid, 'talking'); figures[lid].person?.talk(true);
      const rep = await runAgent({ system: systemFor(lid), signal: ac.signal, countTask: true,
        onText: (t) => { if (openId === lid) updateStreaming(t); },
        messages: [{ role: 'user', content: `أدرتِ اجتماع للفريق.\nالموضوع من إدارة الشركة:\n"""${topic}"""\n\nمداخلات الحاضرات:\n\n${parts.join('\n\n---\n\n')}\n\nاكتبي محضر الاجتماع، مختصر ومرتب:\n1. الخلاصة بسطرين\n2. أقوى الأفكار\n3. قرارات مقترحة (بتحتاج موافقة إدارة الشركة)\n4. جدول مهام: مين، شو، لإمتى\n5. أسئلة مفتوحة لإدارة الشركة` }] });
      threads[lid].push({ id: uid(), role: 'assistant', text: rep.text, ts: Date.now(), status: 'review', meeting: true });
      toast('📝 محضر الاجتماع جاهز عند ليلى');
      showBar('خلص ✅', true);
      setTimeout(() => { if (meet === me) endMeeting(); }, 40000);
    } catch (e) {
      if (!ac.signal.aborted) {
        threads[lid].push({ id: uid(), role: 'error', text: e?.userMsg ? e.message : explainError(e), ts: Date.now() });
        if (e?.name === 'NoKeyError') openSettings();
        showBar('ما زبط ⚠️');
        setTimeout(() => { if (meet === me) endMeeting(); }, 8000);
      }
    } finally {
      figures[lid].person?.talk(false); if (meet === me) setStatus(lid, 'meeting');
      save(); if (openId === lid) renderThread();
    }
  }
  function endMeeting() {
    if (!meet) return;
    const me = meet; meet = null; me.ac.abort();
    for (const id of ['layla', ...me.ids]) { figures[id].person?.leave(); setStatus(id, 'idle'); }
    bar.classList.add('hidden');
  }

  function openMeeting() {
    if (meet) { lookMeeting(); return; }
    modal.dataset.kind = 'meeting'; modal.classList.remove('hidden');
    const picked = new Set();
    mbody.innerHTML = `<h2>🗣️ اجتماع</h2>
      <p class="note">ليلى بتدير الاجتماع. الموظفات اللي بتختار/ي بيقوموا من مكاتبهن ويقعدوا بغرفة الاجتماعات، كل وحدة بتحكي مداخلتها من زاوية قسمها، وبالآخر ليلى بتكتب محضر فيه قرارات ومهام. (كل مداخلة = مهمة قصيرة من رصيد Claude)</p>
      <h3>📌 موضوع الاجتماع</h3>
      <textarea id="mt" rows="3" placeholder="مثال: خطة إطلاق زبدة الفيرومون على الإنستغرام والموقع الأسبوع الجاي"></textarea>
      <h3>👥 مين تحضر؟ <small id="mc"></small></h3>
      <div class="btns"><button class="alt" id="m-all">الكل</button><button class="alt" id="m-none">ولا وحدة</button></div>
      <div class="grid" id="mg">${team.filter((a) => a.id !== 'layla').map((a) => { const busy = runtime[a.id].status !== 'idle'; return `<button class="person pick" data-id="${a.id}" ${busy ? 'disabled' : ''}><span class="av" style="background:${zoneOf(a)?.color}">${esc(a.name[0])}</span><span><b>${esc(a.name)}</b><small>${busy ? 'مشغولة هلأ' : esc(a.role)}</small></span></button>`; }).join('')}</div>
      <div class="btns"><button id="m-go">🗣️ ابدأ الاجتماع</button></div>`;
    const upd = () => { mbody.querySelectorAll('.pick').forEach((b) => b.classList.toggle('on', picked.has(b.dataset.id))); $('#mc', mbody).textContent = `(${picked.size} من ${MAX_MEET})`; };
    mbody.querySelectorAll('.pick').forEach((b) => (b.onclick = () => {
      const id = b.dataset.id;
      if (picked.has(id)) picked.delete(id); else if (picked.size < MAX_MEET) picked.add(id); else toast(`الغرفة بتساع ${MAX_MEET} + ليلى`);
      upd();
    }));
    $('#m-all', mbody).onclick = () => { for (const a of team) if (a.id !== 'layla' && runtime[a.id].status === 'idle' && picked.size < MAX_MEET) picked.add(a.id); upd(); };
    $('#m-none', mbody).onclick = () => { picked.clear(); upd(); };
    $('#m-go', mbody).onclick = () => {
      const topic = $('#mt', mbody).value.trim();
      if (!topic) return toast('اكتب/ي موضوع الاجتماع أول');
      if (!picked.size) return toast('اختار/ي مين تحضر');
      startMeeting(topic, [...picked]);
    };
    upd();
  }


  // ================================================================ إنستغرام
  const IG_STAFF = new Set(['maya', 'joud', 'leen', 'muna', 'salma']);
  // مسودة سريعة من موظفة (بدون ما تنضاف للمحادثة) — الموظفة بتبين إنها عم تشتغل بالمكتب
  async function draft(id, prompt) {
    if (!getKey()) { openSettings(); throw new Error('لازم مفتاح Claude API أول'); }
    const was = runtime[id].status; if (was === 'idle') setStatus(id, 'working');
    try {
      const r = await runAgent({ system: systemFor(id), messages: [{ role: 'user', content: prompt }], maxTokens: 2500, countTask: false });
      return r.text.trim().replace(/^["«“]|["»”]$/g, '');
    } catch (e) { throw new Error(explainError(e)); }
    finally { if (was === 'idle') setStatus(id, 'idle'); }
  }
  function sendToAgent(id, text) {
    if (!getKey()) { openSettings(); toast('لازم تحط/ي مفتاح Claude API أول'); return; }
    if (runtime[id].status !== 'idle') { toast(`${byId[id].name} مشغولة هلأ — جربي بعد شوي`); return; }
    closeModal(); openDrawer(id, true); runTask(id, text);
  }
  const ig = initInstagramUI({ modal, mbody, toast, draft, sendToAgent, openSettings: () => openSettings(), onSent: (kind, text) => addExample(text, kind, 'sent') });
  // طلب مباشر لموظفة بمحتوى (نص/صور) — للتدريب
  async function ask(id, content, { schema = null, maxTokens = 3000 } = {}) {
    if (!getKey()) { openSettings(); throw new Error('لازم مفتاح Claude API أول'); }
    const was = runtime[id].status; if (was === 'idle') setStatus(id, 'working');
    try { return (await runAgent({ system: systemFor(id), messages: [{ role: 'user', content }], schema, maxTokens, countTask: false })).text; }
    catch (e) { throw new Error(explainError(e)); }
    finally { if (was === 'idle') setStatus(id, 'idle'); }
  }
  // عيّنات من كتابتها الحقيقية على الإنستغرام
  async function igSamples() {
    const media = await igMedia(50);
    const captions = media.map((m) => (m.caption || '').trim()).filter((c) => c.length > 15).slice(0, 40).map((c) => c.slice(0, 1200));
    const me = igMeta().username, replies = [];
    for (const m of media.filter((x) => x.comments_count > 0).slice(0, 12)) {
      try { for (const c of await igComments(m.id)) for (const r of c.replies?.data || []) if (r.username === me && r.text) replies.push({ q: c.text, a: r.text }); } catch {}
      if (replies.length >= 40) break;
    }
    return { captions, replies: replies.slice(0, 40) };
  }
  const training = initTrainingUI({ modal, mbody, toast, ask, ig: { connected: () => !!igToken(), samples: igSamples } });

  let toastT;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2200); }

  // ================================================================ أزرار اللوحة الرئيسية
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<button id="btn-board">📋 الفريق والمهام <span id="badge" class="badge hidden">0</span></button><button id="btn-settings" class="alt">⚙️ الإعدادات <span id="bal" class="bal"></span></button><button id="btn-meet" class="meet">🗣️ اجتماع</button><button id="btn-ig" class="ig">📸 إنستغرام</button><button id="btn-train" class="train">📚 تدريب الفريق</button>`;
  $('#zones').before(row);
  $('#btn-board').onclick = () => openBoard();
  $('#btn-settings').onclick = openSettings;
  $('#btn-meet').onclick = openMeeting;
  $('#btn-ig').onclick = () => ig.open();
  const showBal = () => { const r = remaining(), el = $('#bal'); if (!el) return; el.textContent = r == null ? '' : r <= 0.05 ? '💳 الرصيد خلص' : `💰 $${r.toFixed(r < 10 ? 2 : 0)}`; el.classList.toggle('low', r != null && r < 2); };
  addEventListener('resindle-cost', showBal); showBal();
  $('#btn-train').onclick = () => training.open();
  const live = $('#stat-live'); if (live) live.textContent = Object.keys(figures).length;
  function refreshCounts() {
    const n = allDeliverables().filter((d) => d.m.status === 'review').length;
    const b = $('#badge'); b.textContent = n; b.classList.toggle('hidden', !n);
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!modal.classList.contains('hidden')) closeModal(); else closeDrawer(); } });

  team.forEach((a) => setStatus(a.id, 'idle'));
  refreshCounts();

  // ☁️ مزامنة الذاكرة الدائمة
  registerMergers({
    training: mergeTraining,
    threads: (a, b) => { const A = JSON.parse(a || '{}'), B = JSON.parse(b || '{}'), out = {};
      for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) out[id] = [...(A[id] || []), ...(B[id] || [])].filter((m, i, arr) => arr.findIndex((x) => x.id === m.id) === i).sort((x, y) => x.ts - y.ts).slice(-80);
      return JSON.stringify(out); },
    notes: (a, b) => (!b || a.includes(b) ? a : !a || b.includes(a) ? b : a + '\n' + b),
  });
  addEventListener('resindle-pulled', () => {
    try { const fresh = JSON.parse(localStorage.getItem(LS_THREADS) || '{}'); for (const a of team) threads[a.id] = fresh[a.id] || []; } catch {}
    team.forEach((a) => setStatus(a.id, runtime[a.id].status)); refreshCounts(); if (openId) renderThread();
  });
  const doPull = () => { if (syncOn() && !Object.values(runtime).some((r) => r.status === 'working')) pullAll().catch((e) => console.warn('sync', e)); };
  doPull();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') doPull(); });
  if (!getKey() && !localStorage.getItem('resindle.welcomed')) {
    localStorage.setItem('resindle.welcomed', '1');
    setTimeout(() => toast('👋 الفريق وصل! اضغط/ي على أي موظفة. أول إشي: ⚙️ حط/ي مفتاح Claude API'), 900);
  }

  O.agents = { openDrawer, openBoard, openSettings, openMeeting, startMeeting, endMeeting, runTask, ig, training, orchestrate, figures, threads };
}
