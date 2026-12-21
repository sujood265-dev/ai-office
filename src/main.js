import { initAgents } from './agents.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { woodFloor, carpet, concrete, fabric, woodPanel, plaster, grass } from './materials.js';
import MARK from '../assets/mark.png';
import WORDMARK from '../assets/wordmark.png';

// =====================================================================
//  Resindle — AI Office (3D)
//  الخطوة 1: المكتب فقط. كل مكتب عمل (seat) محفوظ في OFFICE.seats
//  حتى نضيف موظفي الذكاء الاصطناعي في الخطوة الجاية.
// =====================================================================

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// إضاءة محيطة وانعكاسات واقعية (غرفة افتراضية) — بتخلي الخشب والمعدن والزجاج يلمعوا طبيعي
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(8, 42, 46);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 4;
controls.maxDistance = 90;
controls.target.set(8, 0, 1);

// ---------------------------------------------------------------- helpers
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...opts }));
  return matCache.get(key);
}
function box(w, h, d, material, x = 0, y = 0, z = 0, parent = scene, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, material, x = 0, y = 0, z = 0, parent = scene, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function group(x = 0, z = 0, rotY = 0, parent = scene) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
  return g;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeLabel(text, sub, color) {
  const tex = canvasTexture(1024, 256, (g, w, h) => {
    g.fillStyle = 'rgba(15,20,30,0.82)';
    roundRect(g, 8, 8, w - 16, h - 16, 60); g.fill();
    g.fillStyle = color; roundRect(g, 8, 8, 30, h - 16, 15); g.fill();
    g.direction = 'rtl';
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = 'bold 92px Tahoma, Arial, sans-serif';
    g.fillText(text, w / 2, sub ? 128 : 160);
    if (sub) { g.font = '52px Tahoma, Arial, sans-serif'; g.fillStyle = '#c9d3e3'; g.fillText(sub, w / 2, 205); }
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(5, 1.25, 1);
  s.renderOrder = 10;
  return s;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---------------------------------------------------------------- dimensions
const W = 52, D = 36, H = 3.4;           // أبعاد المبنى
const X0 = -W / 2, X1 = W / 2, Z0 = -D / 2, Z1 = D / 2;

// ---------------------------------------------------------------- sky & ground
const skyTex = { day: null, night: null };
skyTex.day = canvasTexture(16, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#5f9fe0'); gr.addColorStop(0.55, '#a9d2f3'); gr.addColorStop(1, '#eaf4fb');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
skyTex.night = canvasTexture(16, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#04060f'); gr.addColorStop(0.6, '#0d1631'); gr.addColorStop(1, '#1d2a4d');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
scene.background = skyTex.day;
scene.fog = new THREE.Fog(0xcfe3f3, 70, 190);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: grass().map, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true;
scene.add(ground);
// رصيف حول المبنى
box(W + 6, 0.1, D + 6, mat(0xb9b4aa, { roughness: 0.95 }), 0, -0.065, 0, scene, { cast: false });

// ---------------------------------------------------------------- floor (wood planks)
const wf = woodFloor();
wf.map.repeat.set(W / 7, D / 7); wf.bump.repeat.set(W / 7, D / 7);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: wf.map, bumpMap: wf.bump, bumpScale: 1.2, roughness: 0.42, metalness: 0 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.position.y = 0.001;
scene.add(floor);

// ---------------------------------------------------------------- الفريق والأقسام
// TEAM: موظفات Resindle (الـ AI Agents). كل وحدة إلها قسم ومكتب. منستعملها بالخطوة الجاية.
const TEAM = [
  { id: 'layla', name: 'ليلى', role: 'مديرة العمليات', zone: 'management' },
  { id: 'reem', name: 'ريم', role: 'مديرة المتجر', zone: 'website' },
  { id: 'salma', name: 'سلمى', role: 'العروض والكوبونات', zone: 'website' },
  { id: 'leen', name: 'لين', role: 'استراتيجية المحتوى', zone: 'instagram' },
  { id: 'joud', name: 'جود', role: 'سيناريو الريلز', zone: 'instagram' },
  { id: 'maya', name: 'مايا', role: 'الكابشن والستوريز', zone: 'instagram' },
  { id: 'tala', name: 'تالا', role: 'تحليل الأداء', zone: 'instagram' },
  { id: 'noor', name: 'نور', role: 'رصد السوق', zone: 'research' },
  { id: 'hala', name: 'هالة', role: 'تطوير المنتجات', zone: 'research' },
  { id: 'sama', name: 'سما', role: 'التغليف والملصقات', zone: 'research' },
  { id: 'dima', name: 'ديما', role: 'صانعة الأفكار', zone: 'creative' },
  { id: 'rasha', name: 'رشا', role: 'المديرة الفنية', zone: 'creative' },
  { id: 'yasmin', name: 'ياسمين', role: 'مونتاج وإنتاج الفيديو', zone: 'creative', video: true },
  { id: 'hiba', name: 'هبة', role: 'الردود على الزبائن', zone: 'support' },
  { id: 'sara', name: 'سارة', role: 'مستشارة العناية', zone: 'support' },
  { id: 'muna', name: 'منى', role: 'تسويق الدورات', zone: 'academy' },
];

const ZONES = [
  { id: 'website', name: 'الموقع والمتجر', en: 'Website & Store', color: '#3b82f6', x0: -25.4, x1: -13.2, z0: -17.4, z1: -7.6 },
  { id: 'instagram', name: 'الإنستغرام', en: 'Instagram', color: '#e1306c', x0: -12.6, x1: -0.3, z0: -17.4, z1: -7.6 },
  { id: 'research', name: 'البحث والتطوير', en: 'Research & Development', color: '#10b981', x0: 0.3, x1: 12.6, z0: -17.4, z1: -7.6 },
  { id: 'creative', name: 'الإبداع والإنتاج', en: 'Creative & Video', color: '#f59e0b', x0: 13.2, x1: 25.4, z0: -17.4, z1: -7.6 },
  { id: 'support', name: 'خدمة الزبائن', en: 'Customer Care', color: '#14b8a6', x0: -25.4, x1: -13.2, z0: -4.4, z1: 4.4 },
  { id: 'academy', name: 'الأكاديمية', en: 'Courses', color: '#8b5cf6', x0: -12.6, x1: -2.4, z0: -4.4, z1: 4.4 },
  { id: 'management', name: 'الإدارة', en: 'Management', color: '#C58294', x0: 13.4, x1: 25.4, z0: -4.4, z1: 4.4 },
  { id: 'meeting', name: 'غرفة الاجتماعات', en: 'Meeting Room', color: '#6366f1', x0: -25.4, x1: -10.4, z0: 7.8, z1: 17.4 },
  { id: 'cafe', name: 'الكافيتيريا', en: 'Cafeteria', color: '#f97316', x0: -8.6, x1: 8.6, z0: 7.8, z1: 17.4 },
  { id: 'games', name: 'الألعاب والعصف الذهني', en: 'Games & Brainstorm', color: '#ec4899', x0: 10.4, x1: 25.4, z0: 7.8, z1: 17.4 },
];
const seats = []; // { zone, agent, position: Vector3, rotationY, desk }

for (const z of ZONES) {
  const w = z.x1 - z.x0, d = z.z1 - z.z0;
  const cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
  z.center = new THREE.Vector3(cx, 0, cz);
  z.team = TEAM.filter(t => t.zone === z.id);
  // سجادة بخامة موكيت، بلون ريزندل الفاتح مع لمسة خفيفة من لون القسم
  const rugCol = new THREE.Color('#F9E1E3').lerp(new THREE.Color(z.color), 0.12).lerp(new THREE.Color('#E3B8C1'), 0.18);
  const ct = carpet('#' + rugCol.getHexString(), { seed: z.x0 * 7 + z.z0 });
  ct.map.repeat.set((w - 0.6) / 2, (d - 0.6) / 2); ct.bump.repeat.copy(ct.map.repeat);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, d - 0.6),
    new THREE.MeshStandardMaterial({ map: ct.map, bumpMap: ct.bump, bumpScale: 2, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(cx, 0.012, cz); rug.receiveShadow = true;
  scene.add(rug);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w - 0.6, d - 0.6)),
    new THREE.LineBasicMaterial({ color: z.color }));
  edge.rotation.x = -Math.PI / 2; edge.position.set(cx, 0.02, cz);
  scene.add(edge);
  const label = makeLabel(z.name, z.en, z.color);
  label.position.set(cx, H + 0.9, cz);
  scene.add(label);
  z.label = label;
}
const nameTags = [];

// ممرات
for (const cz of [-6, 6.1]) {
  const cc = concrete(); cc.map.repeat.set((W - 2) / 5, 2.6 / 5);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, 2.6), new THREE.MeshStandardMaterial({ map: cc.map, roughness: 0.35 }));
  c.rotation.x = -Math.PI / 2; c.position.set(0, 0.008, cz); c.receiveShadow = true; scene.add(c);
}

// ---------------------------------------------------------------- walls & windows
const wallMat = new THREE.MeshStandardMaterial({ map: plaster().map, roughness: 0.92 });
const frameMat = mat(0x2d3340, { roughness: 0.4, metalness: 0.6 });
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xcfe6f2, transparent: true, opacity: 0.42, roughness: 0.05, metalness: 0, transmission: 0, depthWrite: false, side: THREE.DoubleSide,
});
const sill = 0.9, top = 2.75, T = 0.25;

// جدار بشبابيك على طول محور: horizontal=true يعني الجدار موازي لمحور X
function windowWall(len, cx, cz, horizontal, nWin) {
  const g = group(cx, cz, horizontal ? 0 : Math.PI / 2);
  box(len, sill, T, wallMat, 0, sill / 2, 0, g);
  box(len, H - top, T, wallMat, 0, top + (H - top) / 2, 0, g);
  const seg = len / nWin, winW = seg * 0.72;
  for (let i = 0; i <= nWin; i++) {
    const px = -len / 2 + i * seg;
    const pw = i === 0 || i === nWin ? (seg - winW) / 2 : seg - winW;
    const off = i === 0 ? pw / 2 : i === nWin ? -pw / 2 : 0;
    box(pw, top - sill, T, wallMat, px + off, (sill + top) / 2, 0, g);
  }
  for (let i = 0; i < nWin; i++) {
    const wx = -len / 2 + seg * (i + 0.5);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, top - sill), glassMat);
    glass.position.set(wx, (sill + top) / 2, 0);
    g.add(glass);
    box(winW, 0.06, T + 0.06, frameMat, wx, sill, 0, g, { cast: false });
    box(winW, 0.06, T + 0.06, frameMat, wx, top, 0, g, { cast: false });
    box(0.05, top - sill, T + 0.04, frameMat, wx, (sill + top) / 2, 0, g, { cast: false });
    box(winW, 0.04, T + 0.04, frameMat, wx, (sill + top) / 2 + 0.3, 0, g, { cast: false });
  }
  return g;
}
windowWall(W, 0, Z0, true, 11);         // الجدار الخلفي
windowWall(D, X0, 0, false, 7);          // يسار
windowWall(D, X1, 0, false, 7);          // يمين
// الجدار الأمامي مع مدخل بالنص
windowWall(W / 2 - 2, -(W / 4 + 1), Z1, true, 5);
windowWall(W / 2 - 2, W / 4 + 1, Z1, true, 5);
// لافتة الشركة فوق المدخل (Resindle) — ألوان الماركة واللوجو
const BRAND = { light: '#F9E1E3', mid: '#E3B8C1', deep: '#C58294', ink: '#1F1A1B' };
{
  const signMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5 });
  signMat.emissiveMap = signMat.map = canvasTexture(2048, 640, (g, w, h) => {
    g.fillStyle = BRAND.light; g.fillRect(0, 0, w, h);
  });
  const draw = () => {
    const c = signMat.map.image, g = c.getContext('2d'), w = c.width, h = c.height;
    g.fillStyle = BRAND.light; g.fillRect(0, 0, w, h);
    g.strokeStyle = BRAND.deep; g.lineWidth = 16; roundRect(g, 24, 24, w - 48, h - 48, 40); g.stroke();
    const mh = h - 150, mw = mh * (markImg.width / markImg.height);
    const wh = h - 230, ww = wh * (wordImg.width / wordImg.height);
    const total = mw + 90 + ww, x0 = (w - total) / 2;
    g.drawImage(markImg, x0, 75, mw, mh);
    g.drawImage(wordImg, x0 + mw + 90, (h - wh) / 2, ww, wh);
    signMat.map.needsUpdate = true;
  };
  const markImg = new Image(), wordImg = new Image();
  let n = 0; const done = () => { if (++n === 2) draw(); };
  markImg.onload = done; wordImg.onload = done;
  markImg.src = MARK; wordImg.src = WORDMARK;
  const frame = mat(BRAND.deep, { roughness: 0.4, metalness: 0.3 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.34, 0.14), [frame, frame, frame, frame, signMat, frame]);
  sign.position.set(0, H + 1.45, Z1 + 0.15); sign.castShadow = true;
  scene.add(sign);
  for (const sx of [-2.8, 2.8]) box(0.1, 0.5, 0.1, frame, sx, H + 0.2, Z1 + 0.1);
  // سجادة مدخل بلون الماركة
  const mat2 = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2), mat(BRAND.mid, { roughness: 1 }));
  mat2.rotation.x = -Math.PI / 2; mat2.position.set(0, 0.015, Z1 - 1.3); mat2.receiveShadow = true; scene.add(mat2);
}

// باب زجاجي بالمدخل
const doorG = group(0, Z1);
box(4, 0.3, T, frameMat, 0, H - 0.15, 0, doorG);
for (const s of [-1, 1]) {
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(1.9, H - 0.3), glassMat);
  dg.position.set(s * 1.0, (H - 0.3) / 2, 0.4); dg.rotation.y = s * 0.5; doorG.add(dg);
}
// أعمدة
for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) box(0.6, H + 0.1, 0.6, mat(0xdedad2), x, (H + 0.1) / 2, z);
// حافة علوية (cornice)
box(W + 0.6, 0.2, 0.5, mat(0xdedad2), 0, H + 0.1, Z0);
box(W + 0.6, 0.2, 0.5, mat(0xdedad2), 0, H + 0.1, Z1);
box(0.5, 0.2, D, mat(0xdedad2), X0, H + 0.1, 0);
box(0.5, 0.2, D, mat(0xdedad2), X1, H + 0.1, 0);

// جدران زجاجية داخلية (غرف مغلقة)
const frostMat = mat(0xf6eef0, { transparent: true, opacity: 0.78, roughness: 0.6 });
// فاصل منخفض بين الأقسام: لوح سفلي + زجاج مصنفر فوق، مع فتحة باب عند المرّ
const dividerMat = mat(0xF3E4E7, { roughness: 0.7 });
function lowDivider(x0, z0, x1, z1, doors = []) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = group((x0 + x1) / 2, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0));
  const horiz = Math.abs(z1 - z0) < 1e-6, a0 = horiz ? x0 : z0, dir = Math.sign((horiz ? x1 - x0 : z1 - z0)) || 1;
  const gaps = doors.map((d) => (d - a0) * dir - len / 2).map((c) => [c - 0.75, c + 0.75]).sort((p, q) => p[0] - q[0]);
  const parts = []; let cur = -len / 2;
  for (const [g0, g1] of gaps) { if (g0 > cur + 0.05) parts.push([cur, g0]); cur = Math.max(cur, g1); }
  if (cur < len / 2 - 0.05) parts.push([cur, len / 2]);
  for (const [p0, p1] of parts) {
    const w = p1 - p0, c = (p0 + p1) / 2;
    box(w, 0.95, 0.07, dividerMat, c, 0.475, 0, g);
    box(w, 0.04, 0.09, frameMat, c, 0.97, 0, g, { cast: false });
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, 0.5), frostMat); gl.position.set(c, 1.24, 0); g.add(gl);
    box(w, 0.04, 0.08, frameMat, c, 1.5, 0, g, { cast: false });
    for (const e of [p0, p1]) box(0.05, 1.52, 0.09, frameMat, e, 0.76, 0, g, { cast: false });
  }
}
function glassPartition(x0, z0, x1, z1, doorAt = null) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = group((x0 + x1) / 2, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0));
  const panels = Math.max(1, Math.round(len / 1.5));
  const pw = len / panels;
  for (let i = 0; i < panels; i++) {
    const px = -len / 2 + pw * (i + 0.5);
    if (doorAt !== null && i === doorAt) { box(pw, 0.12, 0.08, frameMat, px, H - 0.5, 0, g); continue; }
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.04, H - 0.4), glassMat);
    gl.position.set(px, (H - 0.4) / 2, 0); g.add(gl);
    // شريط حماية (frosted strip)
    box(pw - 0.04, 0.32, 0.02, frostMat, px, 1.25, 0, g, { cast: false });
  }
  for (let i = 0; i <= panels; i++) box(0.06, H - 0.4, 0.08, frameMat, -len / 2 + pw * i, (H - 0.4) / 2, 0, g, { cast: false });
  box(len, 0.08, 0.1, frameMat, 0, H - 0.4, 0, g, { cast: false });
  box(len, 0.06, 0.1, frameMat, 0, 0.03, 0, g, { cast: false });
}
// ---------------------------------------------------------------- furniture
const deskTopMat = new THREE.MeshStandardMaterial({ map: woodPanel().map, roughness: 0.38 });
const deskLegMat = mat(0xeeeeee, { metalness: 0.6, roughness: 0.3 });
const laptopMat = mat(0xb8bcc4, { metalness: 0.85, roughness: 0.3 });
const chairMat = mat(0x22262e, { roughness: 0.6 });

const screenColors = ['#1e293b', '#0f172a', '#111827', '#1f2937'];
const screenMats = [];
function screenMaterial(accent) {
  const tex = canvasTexture(256, 160, (g, w, h) => {
    g.fillStyle = screenColors[Math.floor(Math.random() * screenColors.length)];
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent; g.fillRect(0, 0, w, 14);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = Math.random() > 0.5 ? accent : '#94a3b8';
      g.globalAlpha = 0.55 + Math.random() * 0.4;
      g.fillRect(14 + (i % 3) * 8, 26 + i * 14, 40 + Math.random() * 150, 6);
    }
    g.globalAlpha = 1;
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.6, roughness: 0.3 });
  screenMats.push(m);
  return m;
}

function laptop(parent, x, z, rotY, accent) {
  const g = group(x, z, rotY, parent);
  g.position.y = 0.77;
  box(0.42, 0.02, 0.3, laptopMat, 0, 0.01, 0, g);
  box(0.36, 0.003, 0.14, mat(0x2b2f36), 0, 0.022, 0.03, g, { cast: false });
  const lid = new THREE.Group(); lid.position.set(0, 0.02, -0.15); lid.rotation.x = -0.28; g.add(lid);
  box(0.42, 0.28, 0.015, laptopMat, 0, 0.14, 0, lid);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.24), screenMaterial(accent));
  scr.position.set(0, 0.14, 0.009); lid.add(scr);
  return g;
}

const fabricCache = new Map();
function fabricMat(color) {
  if (!fabricCache.has(color)) { const f = fabric('#' + new THREE.Color(color).getHexString(), { seed: color % 97 }); fabricCache.set(color, new THREE.MeshStandardMaterial({ map: f.map, bumpMap: f.bump, bumpScale: 1, roughness: 0.95 })); }
  return fabricCache.get(color);
}
function chair(parent, x, z, rotY, color = 0x22262e) {
  const g = group(x, z, rotY, parent);
  const cm = fabricMat(color);
  // قاعدة بخمس أرجل
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.32, 0.04, 0.05, deskLegMat, Math.cos(a) * 0.16, 0.06, Math.sin(a) * 0.16, g);
    leg.rotation.y = -a;
    cyl(0.03, 0.03, 0.04, chairMat, Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3, g, 8);
  }
  cyl(0.03, 0.03, 0.38, deskLegMat, 0, 0.27, 0, g, 10);
  box(0.5, 0.08, 0.48, cm, 0, 0.48, 0, g);
  box(0.48, 0.55, 0.07, cm, 0, 0.82, -0.24, g).rotation.x = 0.08; // الظهر ورا القاعدة (الوجه لـ +z)
  box(0.05, 0.04, 0.32, chairMat, -0.27, 0.66, 0.02, g);
  box(0.05, 0.04, 0.32, chairMat, 0.27, 0.66, 0.02, g);
  box(0.03, 0.18, 0.03, chairMat, -0.27, 0.57, 0.02, g);
  box(0.03, 0.18, 0.03, chairMat, 0.27, 0.57, 0.02, g);
  return g;
}

// مكتب عمل كامل: طاولة + لابتوب + كرسي (+ شاشة اختيارية). الموظف رح يقعد على الكرسي.
function workstation(zone, x, z, rotY, { monitor = false, accent = '#3b82f6', agent = null, dual = false } = {}) {
  const g = group(x, z, rotY);
  box(1.6, 0.05, 0.8, deskTopMat, 0, 0.745, 0, g);
  for (const sx of [-0.75, 0.75]) {
    box(0.05, 0.72, 0.7, deskLegMat, sx, 0.36, 0, g);
  }
  box(1.4, 0.3, 0.02, mat(0xe5e2dc), 0, 0.55, -0.36, g); // modesty panel
  laptop(g, 0.15, 0.16, 0, accent);
  if (monitor) {
    box(0.2, 0.01, 0.15, deskLegMat, -0.45, 0.775, -0.2, g);
    box(0.03, 0.3, 0.03, deskLegMat, -0.45, 0.92, -0.22, g);
    box(0.62, 0.38, 0.03, mat(0x1a1d22), -0.45, 1.18, -0.2, g);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), screenMaterial(accent));
    s.position.set(-0.45, 1.18, -0.184); g.add(s);
  }
  // أغراض على الطاولة: كوب + نبتة صغيرة
  cyl(0.04, 0.035, 0.1, mat(new THREE.Color(accent).getHex()), 0.6, 0.82, 0.2, g, 12);
  if (Math.random() > 0.5) { cyl(0.06, 0.05, 0.1, mat(0xd6d3cd), 0.62, 0.82, -0.22, g, 12); const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(0x4c8c4a)); p.position.set(0.62, 0.93, -0.22); g.add(p); }
  if (dual) {
    box(0.03, 0.3, 0.03, deskLegMat, 0.25, 0.92, -0.22, g);
    box(0.62, 0.38, 0.03, mat(0x1a1d22), 0.25, 1.18, -0.2, g);
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), screenMaterial('#f59e0b'));
    s2.position.set(0.25, 1.18, -0.184); g.add(s2);
  }
  if (agent) { const tag = nameTag(agent.name, agent.role, accent); tag.position.set(0.1, 1.75, 0.95); g.add(tag); }
  const ch = chair(g, 0.1, 0.47, Math.PI + (Math.random() - 0.5) * 0.12, 0x22262e);
  // موقع الجلوس بالإحداثيات العالمية
  const seatPos = new THREE.Vector3(0.1, 0, 0.47).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(new THREE.Vector3(x, 0, z));
  seats.push({ zone: zone.id, agent, position: seatPos, rotationY: rotY + Math.PI, desk: g, chair: ch });
  return g;
}

function plant(x, z, s = 1) {
  const g = group(x, z);
  g.scale.setScalar(s);
  cyl(0.28, 0.22, 0.5, mat(0xe8e4dc, { roughness: 0.5 }), 0, 0.25, 0, g, 16);
  cyl(0.26, 0.26, 0.02, mat(0x4a3a2a), 0, 0.5, 0, g, 16);
  const leaf = mat(0x3f7f3a, { roughness: 0.8 });
  const leaf2 = mat(0x5a9c48, { roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.22 + Math.random() * 0.1, 10, 8), i % 2 ? leaf : leaf2);
    sp.position.set((Math.random() - 0.5) * 0.35, 0.75 + Math.random() * 0.6, (Math.random() - 0.5) * 0.35);
    sp.castShadow = true; g.add(sp);
  }
}

function bookshelf(x, z, rotY, accent) {
  const g = group(x, z, rotY);
  const wood = mat(0x8a6a4a, { roughness: 0.7 });
  box(1.6, 1.8, 0.04, wood, 0, 0.9, -0.18, g);
  for (const sx of [-0.78, 0.78]) box(0.04, 1.8, 0.4, wood, sx, 0.9, 0, g);
  for (let i = 0; i < 5; i++) {
    box(1.56, 0.03, 0.38, wood, 0, 0.02 + i * 0.44, 0, g);
    if (i < 4) {
      let bx = -0.72;
      while (bx < 0.65) {
        const bw = 0.05 + Math.random() * 0.06, bh = 0.25 + Math.random() * 0.12;
        const c = Math.random() > 0.7 ? new THREE.Color(accent).getHex() : [0x334155, 0x9a3412, 0x1e3a8a, 0xf1f5f9, 0x166534][Math.floor(Math.random() * 5)];
        box(bw, bh, 0.26, mat(c), bx + bw / 2, 0.04 + i * 0.44 + bh / 2, 0, g, { cast: false });
        bx += bw + 0.01;
      }
    }
  }
}

function whiteboard(x, z, rotY, w = 2.4) {
  const g = group(x, z, rotY);
  box(w, 1.2, 0.04, mat(0xffffff, { roughness: 0.2 }), 0, 1.6, 0, g);
  box(w + 0.08, 0.05, 0.08, frameMat, 0, 0.98, 0.02, g);
  const tex = canvasTexture(512, 256, (c, ww, hh) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, ww, hh);
    c.strokeStyle = '#2563eb'; c.lineWidth = 4;
    c.strokeRect(30, 40, 120, 60); c.strokeRect(200, 40, 120, 60); c.strokeRect(370, 40, 110, 60);
    c.beginPath(); c.moveTo(150, 70); c.lineTo(200, 70); c.moveTo(320, 70); c.lineTo(370, 70); c.stroke();
    c.strokeStyle = '#dc2626'; c.beginPath();
    c.moveTo(40, 200); c.bezierCurveTo(140, 130, 260, 230, 470, 150); c.stroke();
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 1.1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3 }));
  p.position.set(0, 1.6, 0.021); g.add(p);
}

function sofa(x, z, rotY, color, len = 2) {
  const g = group(x, z, rotY);
  const m = mat(color, { roughness: 0.9 });
  box(len, 0.4, 0.85, m, 0, 0.25, 0, g);
  box(len, 0.5, 0.2, m, 0, 0.65, -0.35, g);
  box(0.2, 0.55, 0.85, m, -len / 2 + 0.1, 0.38, 0, g);
  box(0.2, 0.55, 0.85, m, len / 2 - 0.1, 0.38, 0, g);
  const cush = mat(new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.2).getHex(), { roughness: 0.95 });
  const n = Math.round(len / 0.9);
  for (let i = 0; i < n; i++) box((len - 0.45) / n - 0.04, 0.12, 0.6, cush, -len / 2 + 0.22 + ((len - 0.45) / n) * (i + 0.5), 0.5, 0.05, g);
}

function ceilingLight(x, z, len = 2.4, rotY = 0) {
  const g = group(x, z, rotY);
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dd, emissiveIntensity: 0.5 });
  lightPanels.push(panelMat);
  box(len, 0.06, 0.3, frameMat, 0, H - 0.25, 0, g, { cast: false, receive: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.06, 0.24), panelMat);
  p.rotation.x = Math.PI / 2; p.position.set(0, H - 0.285, 0); g.add(p);
  for (const sx of [-len / 2 + 0.2, len / 2 - 0.2]) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.5), frameMat);
    wire.position.set(sx, H - 0.0, 0); g.add(wire);
  }
}
const lightPanels = [];

// ---- مكاتب الموظفات
const Z = Object.fromEntries(ZONES.map(z => [z.id, z]));

function nameTag(text, sub, color) {
  const tex = canvasTexture(512, 160, (g, w, h) => {
    g.fillStyle = 'rgba(249,225,227,0.95)'; roundRect(g, 4, 4, w - 8, h - 8, 40); g.fill();
    g.fillStyle = color; roundRect(g, 4, 4, 18, h - 8, 9); g.fill();
    g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#1F1A1B';
    g.font = 'bold 62px Tahoma, Arial'; g.fillText(text, w / 2, 76);
    g.font = '36px Tahoma, Arial'; g.fillStyle = '#6b5559'; g.fillText(sub, w / 2, 128);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(1.7, 0.53, 1); s.renderOrder = 9;
  nameTags.push(s);
  return s;
}

function teamDesks(zone, { monitor = true, offsetZ = 0 } = {}) {
  const team = zone.team, n = team.length;
  const cx = (zone.x0 + zone.x1) / 2, cz = (zone.z0 + zone.z1) / 2 + offsetZ;
  const cols = Math.ceil(n / 2);
  const startX = cx - ((cols - 1) * 1.75) / 2;
  team.forEach((agent, i) => {
    const col = Math.floor(i / 2), front = i % 2 === 1;
    const x = startX + col * 1.75;
    const z = n === 1 ? cz : front ? cz + 0.425 : cz - 0.425;
    workstation(zone, x, z, front || n === 1 ? 0 : Math.PI, { monitor, accent: zone.color, agent, dual: agent.video });
  });
}
for (const id of ['website', 'instagram', 'research', 'creative', 'support', 'academy']) teamDesks(Z[id], { offsetZ: Z[id].z0 < -10 ? 0.8 : 0 });

function ringLight(x, z, rotY = 0) {
  const g = group(x, z, rotY);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const l = box(0.5, 0.03, 0.03, deskLegMat, Math.cos(a) * 0.22, 0.1, Math.sin(a) * 0.22, g); l.rotation.y = -a; l.rotation.z = 0.4; }
  cyl(0.02, 0.02, 1.6, deskLegMat, 0, 0.9, 0, g, 8);
  const rm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6ee, emissiveIntensity: 1.2 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 32), rm); ring.position.y = 1.75; g.add(ring);
  box(0.08, 0.15, 0.01, mat(0x111111), 0, 1.75, 0.01, g); // هاتف
}
function tripodCamera(x, z, rotY = 0) {
  const g = group(x, z, rotY);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const l = cyl(0.015, 0.015, 1.4, deskLegMat, Math.cos(a) * 0.2, 0.68, Math.sin(a) * 0.2, g, 6); l.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15); }
  box(0.22, 0.15, 0.12, mat(0x1c1c1c), 0, 1.45, 0, g);
  cyl(0.05, 0.05, 0.12, mat(0x333333), 0, 1.45, 0.11, g, 12).rotation.x = Math.PI / 2;
}
function stickyWall(x, z, rotY, w = 3.4) {
  const g = group(x, z, rotY);
  box(w, 1.6, 0.04, mat(0xfafafa, { roughness: 0.3 }), 0, 1.55, 0, g);
  const tex = canvasTexture(1024, 480, (c, ww, hh) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, ww, hh);
    const cols = ['#F9E1E3', '#E3B8C1', '#C58294', '#fde68a', '#a7f3d0', '#bfdbfe'];
    for (let i = 0; i < 26; i++) {
      c.save(); c.translate(40 + (i % 9) * 108 + Math.random() * 10, 40 + Math.floor(i / 9) * 140 + Math.random() * 10);
      c.rotate((Math.random() - 0.5) * 0.25); c.fillStyle = cols[i % cols.length]; c.fillRect(0, 0, 86, 86);
      c.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 3; k++) c.fillRect(10, 18 + k * 20, 40 + Math.random() * 30, 6);
      c.restore();
    }
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 1.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  p.position.set(0, 1.55, 0.021); g.add(p);
}
function beanBag(x, z, color) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), mat(color, { roughness: 1 }));
  b.scale.set(1, 0.6, 1); b.position.set(x, 0.3, z); b.castShadow = b.receiveShadow = true; scene.add(b);
}
function foosball(x, z) {
  const g = group(x, z);
  box(1.3, 0.25, 0.75, mat(0x5b3a24), 0, 0.82, 0, g);
  box(1.2, 0.02, 0.66, mat(0x2f8f46), 0, 0.85, 0, g, { cast: false });
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.3, 0.3]) box(0.06, 0.7, 0.06, mat(0x3a2618), sx, 0.35, sz, g);
  for (let i = 0; i < 6; i++) { const r = cyl(0.012, 0.012, 1.1, mat(0xcccccc, { metalness: 0.8 }), -0.5 + i * 0.2, 0.92, 0, g, 6); r.rotation.x = Math.PI / 2; }
}
function brandPanel(x, z, rotY, w = 4.4, h = 2.2) {
  const pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  pm.map = canvasTexture(1024, 512, (g, ww, hh) => { g.fillStyle = BRAND.light; g.fillRect(0, 0, ww, hh); });
  const im = new Image(); im.onload = () => {
    const c = pm.map.image, g = c.getContext('2d');
    const ih = c.height * 0.8, iw = ih * im.width / im.height;
    g.drawImage(im, (c.width - iw) / 2, c.height * 0.1, iw, ih); pm.map.needsUpdate = true;
  }; im.src = MARK;
  const g = group(x, z, rotY);
  box(w, h, 0.12, mat(BRAND.deep), 0, h / 2 + 0.3, 0, g);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, h - 0.2), pm); p.position.set(0, h / 2 + 0.3, 0.065); g.add(p);
}

// ديكور الأقسام
whiteboard(-19.3, -17.2, 0, 3); bookshelf(-25, -11, Math.PI / 2, Z.website.color);
plant(-24.6, -16.6); plant(-13.8, -16.6, 0.8);
ringLight(-10.8, -15.8, 0.6); ringLight(-2, -15.8, -0.6); whiteboard(-6.4, -17.2, 0, 2.6);
plant(-12, -8.3, 0.8); plant(-0.9, -8.3, 0.8);
bookshelf(1, -11.5, Math.PI / 2, Z.research.color); whiteboard(6.5, -17.2, 0, 2.6); plant(12, -16.6, 0.8);
// شاشة اتجاهات السوق
{
  const tex = canvasTexture(512, 288, (g, w, h) => {
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#10b981'; g.lineWidth = 4; g.beginPath();
    for (let i = 0; i <= 20; i++) g.lineTo(20 + i * 23, 200 - Math.sin(i / 3) * 40 - i * 5);
    g.stroke();
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#34d399' : '#E3B8C1'; const bh = 30 + Math.random() * 60; g.fillRect(30 + i * 56, h - 20 - bh, 36, bh); }
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7 });
  screenMats.push(m);
  box(0.06, 1.35, 2.3, mat(0x111111), 12.45, 1.8, -12);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.25), m); s.position.set(12.41, 1.8, -12); s.rotation.y = -Math.PI / 2; scene.add(s);
}
// الإبداع: لوحة إلهام + زاوية تصوير
{
  const tex = canvasTexture(512, 320, (g, w, h) => {
    g.fillStyle = '#c8a27a'; g.fillRect(0, 0, w, h);
    const cols = ['#F9E1E3', '#E3B8C1', '#C58294', '#fbbf24', '#ffffff', '#8b5e3c'];
    for (let i = 0; i < 14; i++) { g.fillStyle = cols[i % 6]; g.save(); g.translate(30 + (i % 7) * 68, 40 + Math.floor(i / 7) * 140); g.rotate((Math.random() - 0.5) * 0.3); g.fillRect(0, 0, 56, 90 + Math.random() * 20); g.restore(); }
  });
  const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshStandardMaterial({ map: tex }));
  b.position.set(19.3, 1.7, -17.27); scene.add(b);
  tripodCamera(23.8, -15.6, -2.4); ringLight(22.4, -16.4, 0);
  box(1.6, 2.4, 0.05, mat(BRAND.mid, { roughness: 1 }), 24.4, 1.2, -16.9, scene).rotation.y = -0.6; // خلفية تصوير
  plant(13.8, -8.3, 0.8);
}
// خدمة الزبائن
plant(-24.6, -3.8, 0.8); plant(-24.6, 3.8, 0.8); bookshelf(-25, 0, Math.PI / 2, Z.support.color);
// الأكاديمية: ستوديو تسجيل
tripodCamera(-4, 2.6, -2.5); ringLight(-3.2, 3.4, -2.8); bookshelf(-7.5, -4.1, 0, Z.academy.color); plant(-12, 3.8, 0.8);
// الاستقبال وجدار الماركة
brandPanel(5, -4.2, 0);
{
  const g = group(5, -0.6, Math.PI);
  box(3.2, 1.05, 0.7, mat(BRAND.light, { roughness: 0.6 }), 0, 0.525, 0, g);
  box(3.3, 0.05, 0.8, mat(0xffffff, { roughness: 0.2 }), 0, 1.07, 0, g);
  box(3.2, 0.12, 0.02, mat(BRAND.deep), 0, 0.85, -0.36, g);
  sofa(0.4, 2.6, Math.PI / 2, 0xE3B8C1, 2.2); plant(-1.6, 3.6, 0.9); plant(11.6, 3.6, 0.9);
}

// ---- فواصل الأقسام (الصف الفوقاني والصف النص) — الباب عند ممر كل قسم
lowDivider(-12.9, Z0 + 0.2, -12.9, -7.6); lowDivider(0, Z0 + 0.2, 0, -7.6); lowDivider(12.9, Z0 + 0.2, 12.9, -7.6);
lowDivider(X0 + 0.2, -7.6, X1 - 0.2, -7.6, [-14, -1.1, 1.1, 14]);
lowDivider(X0 + 0.2, -4.4, -2.1, -4.4); lowDivider(-12.9, -4.4, -12.9, 4.4); lowDivider(-2.1, -4.4, -2.1, 4.4);
lowDivider(X0 + 0.2, 4.4, -2.1, 4.4, [-14, -3.2]);

// ---- غرف مغلقة (زجاج)
glassPartition(-26, 7.6, -10.2, 7.6, 9);
glassPartition(-10.2, 7.6, -10.2, 18);
glassPartition(10.2, 7.6, 26, 7.6, 1);
glassPartition(10.2, 7.6, 10.2, 18);
glassPartition(13.2, -4.6, 13.2, 4.6, 4);
glassPartition(13.2, -4.6, 26, -4.6);
glassPartition(13.2, 4.6, 26, 4.6);

// ---- غرفة الاجتماعات
{
  const cx = -17.9, cz = 12.6;
  const g = group(cx, cz);
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.07, 48), mat(0xf5f0ec, { roughness: 0.3 }));
  tbl.scale.set(4.4, 1, 1.35); tbl.position.y = 0.76; tbl.castShadow = tbl.receiveShadow = true; g.add(tbl);
  box(5, 0.7, 0.5, mat(BRAND.deep), 0, 0.37, 0, g);
  const chairs = [];
  for (let i = 0; i < 6; i++) { const x = -3.4 + i * 1.36; chairs.push([x, -1.85, 0], [x, 1.85, Math.PI]); }
  chairs.push([-5.1, 0, Math.PI / 2], [5.1, 0, -Math.PI / 2]);
  for (const [x, zz, r] of chairs) {
    chair(g, x, zz, r, 0xC58294);
    seats.push({ zone: 'meeting', position: new THREE.Vector3(cx + x, 0, cz + zz), rotationY: r, desk: null });
  }
  const tvTex = canvasTexture(640, 360, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#C58294'); gr.addColorStop(1, '#E3B8C1');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#fff';
    c.font = 'bold 54px Tahoma, Arial'; c.fillText('اجتماع فريق Resindle', w / 2, 150);
    c.font = '34px Tahoma, Arial'; c.fillStyle = '#1F1A1B'; c.fillText('خطة الأسبوع · Body & Hair care', w / 2, 215);
  });
  const tvM = new THREE.MeshStandardMaterial({ map: tvTex, emissive: 0xffffff, emissiveMap: tvTex, emissiveIntensity: 0.75 });
  screenMats.push(tvM);
  box(0.08, 1.6, 2.8, mat(0x111111), -25.75, 1.7, cz);
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.5), tvM);
  tv.position.set(-25.69, 1.7, cz); tv.rotation.y = Math.PI / 2; scene.add(tv);
  plant(-24.8, 8.4, 0.8); plant(-11, 17, 0.8);
}

// ---- الكافيتيريا
{
  const counter = (x0, x1) => {
    const len = x1 - x0, cx = (x0 + x1) / 2;
    box(len, 0.9, 0.7, mat(0x3f3a3c, { roughness: 0.5 }), cx, 0.45, 17.05);
    box(len + 0.1, 0.05, 0.75, mat(0xffffff, { roughness: 0.2 }), cx, 0.92, 17.05);
  };
  counter(-8.2, -3); counter(3, 8.2);
  box(1.0, 1.9, 0.7, mat(0xd6d9de, { metalness: 0.6, roughness: 0.3 }), 7.6, 0.95, 16.0);
  box(0.4, 0.5, 0.38, mat(0x1c1c1c), -6.5, 1.2, 17.0); box(0.4, 0.5, 0.38, mat(0x1c1c1c), -5.6, 1.2, 17.0);
  for (let i = 0; i < 5; i++) cyl(0.045, 0.04, 0.1, mat(i % 2 ? 0xffffff : 0xC58294), -4.6 + i * 0.25, 1.0, 16.9, scene, 12);
  // سلة فواكه وحلويات
  for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat([0xef4444, 0xf59e0b, 0x84cc16][i % 3])); f.position.set(4.5 + (i % 3) * 0.14, 1.02, 16.95 + Math.floor(i / 3) * 0.12); scene.add(f); }
  // طاولات
  for (const [tx, tz] of [[-5.5, 10.2], [-5.5, 13.4], [5.5, 10.2], [5.5, 13.4]]) {
    cyl(0.6, 0.6, 0.05, mat(0xffffff, { roughness: 0.3 }), tx, 0.75, tz);
    cyl(0.05, 0.25, 0.75, deskLegMat, tx, 0.37, tz, scene, 10);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + 0.4, sx = tx + Math.cos(a) * 0.95, sz = tz + Math.sin(a) * 0.95;
      cyl(0.22, 0.22, 0.06, mat(0xE3B8C1), sx, 0.47, sz, scene, 16);
      cyl(0.025, 0.18, 0.46, deskLegMat, sx, 0.23, sz, scene, 8);
      seats.push({ zone: 'cafe', position: new THREE.Vector3(sx, 0, sz), rotationY: Math.atan2(tx - sx, tz - sz), desk: null });
    }
  }
  plant(-8.1, 8.3, 0.9); plant(8.1, 8.3, 0.9);
}

// ---- الألعاب والعصف الذهني
{
  stickyWall(10.8, 13, Math.PI / 2, 4.2);
  for (const leg of [11.2, 14.8]) box(0.06, 0.8, 0.5, deskLegMat, 10.8, 0.4, leg);
  for (const [bx, bz, c] of [[12.6, 11.4, 0xC58294], [13.6, 12.5, 0xE3B8C1], [13.9, 13.8, 0xf59e0b], [13.5, 15.1, 0x14b8a6], [12.6, 16.1, 0x8b5cf6]]) {
    beanBag(bx, bz, c);
    seats.push({ zone: 'games', position: new THREE.Vector3(bx, 0, bz), rotationY: 0, desk: null });
  }
  foosball(19.2, 15.6);
  // لوح سهام
  const dart = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 32), mat(0x1f2937));
  dart.rotation.z = Math.PI / 2; dart.position.set(25.7, 1.7, 10.8); scene.add(dart);
  for (const [r, c] of [[0.25, 0xef4444], [0.12, 0x22c55e], [0.04, 0xef4444]]) {
    const d2 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 32), mat(c)); d2.rotation.z = Math.PI / 2; d2.position.set(25.68, 1.7, 10.8); scene.add(d2);
  }
  // طاولة عصف ذهني دائرية
  cyl(0.8, 0.8, 0.05, mat(0xffffff, { roughness: 0.3 }), 21.6, 0.75, 10.6);
  cyl(0.06, 0.3, 0.75, deskLegMat, 21.6, 0.37, 10.6, scene, 10);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; chair(scene, 21.6 + Math.cos(a) * 1.15, 10.6 + Math.sin(a) * 1.15, -a - Math.PI / 2, 0xec4899); }
  plant(25, 8.4, 0.8); plant(11, 17, 0.8);
}

// ---- الإدارة (مكتب ليلى)
{
  const z = Z.management, agent = z.team[0];
  const g = group(22, 0, -Math.PI / 2);
  box(2.4, 0.06, 1.0, mat(0x5b3a24, { roughness: 0.35 }), 0, 0.76, 0, g);
  box(2.3, 0.72, 0.9, mat(0x4a2f1d, { roughness: 0.5 }), 0, 0.37, -0.02, g);
  laptop(g, 0.2, 0.1, 0, z.color);
  box(0.62, 0.38, 0.03, mat(0x1a1d22), -0.6, 1.18, -0.3, g);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), screenMaterial(z.color)); s.position.set(-0.6, 1.18, -0.284); g.add(s);
  box(0.03, 0.4, 0.03, deskLegMat, -0.6, 0.97, -0.32, g);
  const ch = chair(g, 0, 0.8, Math.PI, 0xC58294);
  ch.scale.setScalar(1.12);
  const tag = nameTag(agent.name, agent.role, z.color); tag.position.set(0, 1.95, -0.1); g.add(tag);
  seats.push({ zone: 'management', agent, position: new THREE.Vector3(0, 0, 0.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2).add(new THREE.Vector3(22, 0, 0)), rotationY: Math.PI / 2, desk: g, chair: ch });
  chair(scene, 20.2, -0.6, Math.PI / 2, 0x44403c);
  chair(scene, 20.2, 0.6, Math.PI / 2, 0x44403c);
  bookshelf(25.4, -2.6, -Math.PI / 2, z.color); bookshelf(25.4, 2.6, -Math.PI / 2, z.color);
  sofa(16, -3.6, 0, 0xE3B8C1, 2.2);
  plant(13.9, 3.9, 0.8);
}

// نباتات بالممرات
for (const x of [-20, -7, 7, 20]) { plant(x, -6, 0.6); }

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0xdbeeff, 0x8a7a66, 0.45);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.15);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(-25, 32, -18);
sun.castShadow = true;
const isTouch = matchMedia('(pointer: coarse)').matches;
sun.shadow.mapSize.set(isTouch ? 2048 : 4096, isTouch ? 2048 : 4096);
const sc = sun.shadow.camera;
sc.left = -34; sc.right = 34; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 100;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.06;
scene.add(sun);

// أضواء السقف المعلّقة + أضواء نقطية داخلية
const pointLights = [];
const lightSpots = [
  [-19.3, -12.5], [-6.4, -12.5], [6.5, -12.5], [19.3, -12.5],
  [-19.3, 0], [-7.5, 0], [5, 0], [19.4, 0],
  [-17.9, 12.6], [0, 12.6], [17.9, 12.6],
];
for (const [x, z] of lightSpots) {
  ceilingLight(x - 1.6, z, 2.4); ceilingLight(x + 1.6, z, 2.4);
  const pl = new THREE.PointLight(0xffe7c4, 0, 13, 1.6);
  pl.position.set(x, H - 0.5, z);
  scene.add(pl); pointLights.push(pl);
}
// ضوء الشبابيك (يدخل من الخلف)
const windowFill = new THREE.DirectionalLight(0xcfe6ff, 0.5);
windowFill.position.set(10, 10, -30);
scene.add(windowFill);

// ---------------------------------------------------------------- day / night
let isNight = false;
function setNight(night) {
  isNight = night;
  scene.background = night ? skyTex.night : skyTex.day;
  scene.fog.color.set(night ? 0x0d1631 : 0xcfe3f3);
  sun.intensity = night ? 0.12 : 2.4;
  sun.color.set(night ? 0x8fa8ff : 0xfff1d6);
  hemi.intensity = night ? 0.1 : 0.45;
  scene.environmentIntensity = night ? 0.12 : 0.42;
  ambient.intensity = night ? 0.12 : 0.15;
  windowFill.intensity = night ? 0.05 : 0.5;
  for (const p of pointLights) p.intensity = night ? 9 : 1.5;
  for (const m of lightPanels) m.emissiveIntensity = night ? 2.2 : 0.5;
  for (const m of screenMats) m.emissiveIntensity = night ? 1.1 : 0.6;
  glassMat.color.set(night ? 0x334466 : 0xbfe3ff);
  ground.material.color.set(night ? 0x1d2b1d : 0x7fa86a);
  renderer.toneMappingExposure = night ? 1.2 : 0.95;
  document.getElementById('btn-night').textContent = night ? '☀️ نهار' : '🌙 ليل';
}

// ---------------------------------------------------------------- UI: camera fly-to
let fly = null;
function flyTo(target, camPos, duration = 1.4) {
  fly = { t: 0, duration, fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: camPos.clone() };
}
function overview() { flyTo(new THREE.Vector3(8, 0, 1), new THREE.Vector3(8, 42, 46)); }
function focusZone(z) {
  const c = z.center;
  const size = Math.max(z.x1 - z.x0, z.z1 - z.z0);
  const dir = z.z0 > 0 ? -1 : 1; // انظر من جهة الممر
  flyTo(new THREE.Vector3(c.x, 0.6, c.z), new THREE.Vector3(c.x, size * 0.85, c.z + dir * size * 0.95));
}

const list = document.getElementById('zones');
const rooms = document.createElement('div'); rooms.className = 'rooms';
for (const z of ZONES) {
  const b = document.createElement('button');
  if (!z.team.length) { b.className = 'room-btn'; b.innerHTML = `<span class="dot" style="background:${z.color}"></span>${z.name}`; b.onclick = () => focusZone(z); rooms.appendChild(b); continue; }
  b.className = 'zone-btn';
  const names = z.team.map(t => t.name).join('، ');
  b.innerHTML = `<span class="dot" style="background:${z.color}"></span><span class="nm">${z.name}${names ? `<small>${names}</small>` : ''}</span>`;
  b.onclick = () => { focusZone(z); if (innerWidth < 900) document.getElementById('panel').classList.add('min'); };
  list.appendChild(b);
}
list.appendChild(rooms);
document.getElementById('btn-overview').onclick = overview;
document.getElementById('btn-toggle').onclick = () => document.getElementById('panel').classList.toggle('min');
if (matchMedia('(pointer: coarse)').matches) document.getElementById('hint').textContent = 'اسحب بإصبع للدوران · إصبعين للتكبير والتحريك · اضغط على قسم للانتقال إليه';
document.getElementById('btn-night').onclick = () => setNight(!isNight);
document.getElementById('btn-labels').onclick = (e) => {
  const v = !ZONES[0].label.visible;
  ZONES.forEach(z => (z.label.visible = v));
  nameTags.forEach(t => (t.visible = v));
  e.target.textContent = v ? '🏷️ إخفاء الأسماء' : '🏷️ إظهار الأسماء';
};
document.getElementById('stat-seats').textContent = TEAM.length;
document.getElementById('stat-zones').textContent = ZONES.filter(z => z.team.length).length;

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const OFFICE_FRAME = [];
function animate() {
  const dt = clock.getDelta();
  if (fly) {
    fly.t += dt / fly.duration;
    const k = fly.t >= 1 ? 1 : 1 - Math.pow(1 - fly.t, 3);
    controls.target.lerpVectors(fly.fromT, fly.toT, k);
    camera.position.lerpVectors(fly.fromP, fly.toP, k);
    if (fly.t >= 1) fly = null;
  }
  controls.update();
  const t = clock.elapsedTime;
  for (const fn of OFFICE_FRAME) fn(dt, t);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
setNight(false);
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// واجهة للخطوة الجاية (إضافة الموظفين)
window.OFFICE = { THREE, scene, camera, controls, renderer, zones: ZONES, team: TEAM, seats, flyTo, focusZone, setNight, onFrame: OFFICE_FRAME };
initAgents(window.OFFICE);
document.getElementById('loading').remove();
