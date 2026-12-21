import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(4, 34, 36);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 4;
controls.maxDistance = 75;
controls.target.set(4, 0, 0);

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
const W = 44, D = 30, H = 3.4;           // أبعاد المبنى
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

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(0x7fa86a, { roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; ground.receiveShadow = true;
scene.add(ground);
// رصيف حول المبنى
box(W + 6, 0.1, D + 6, mat(0xb9b4aa, { roughness: 0.95 }), 0, -0.065, 0, scene, { cast: false });

// ---------------------------------------------------------------- floor (wood planks)
const floorTex = canvasTexture(1024, 1024, (g, w, h) => {
  const rows = 16;
  for (let r = 0; r < rows; r++) {
    let x = -(r % 3) * 120;
    while (x < w) {
      const len = 240 + Math.random() * 160;
      const l = 62 + Math.random() * 10;
      g.fillStyle = `hsl(30, 35%, ${l}%)`;
      g.fillRect(x, r * (h / rows), len, h / rows);
      g.strokeStyle = 'rgba(80,50,25,0.35)';
      g.lineWidth = 2;
      g.strokeRect(x, r * (h / rows), len, h / rows);
      x += len;
    }
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(W / 6, D / 6);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.position.y = 0.001;
scene.add(floor);

// ---------------------------------------------------------------- departments (zones)
// كل قسم إله منطقة ولون ومكان. "seats" = أماكن الموظفين للخطوة الجاية.
const ZONES = [
  { id: 'engineering', name: 'الهندسة والتطوير', en: 'Engineering', color: '#3b82f6', x0: -21, x1: -11, z0: -14, z1: -2.5 },
  { id: 'design', name: 'التصميم والمنتج', en: 'Design & Product', color: '#ec4899', x0: -10, x1: 0, z0: -14, z1: -2.5 },
  { id: 'marketing', name: 'التسويق والمحتوى', en: 'Marketing', color: '#f59e0b', x0: 1, x1: 11, z0: -14, z1: -2.5 },
  { id: 'data', name: 'البيانات والأبحاث', en: 'Data & Research', color: '#10b981', x0: 12, x1: 21, z0: -14, z1: -2.5 },
  { id: 'meeting', name: 'غرفة الاجتماعات', en: 'Meeting Room', color: '#8b5cf6', x0: -21, x1: -8, z0: 3.5, z1: 14 },
  { id: 'lounge', name: 'الاستراحة والمطبخ', en: 'Lounge', color: '#14b8a6', x0: -6, x1: 6, z0: 4.5, z1: 14 },
  { id: 'management', name: 'الإدارة', en: 'Management', color: '#ef4444', x0: 8, x1: 21, z0: 3.5, z1: 14 },
];
const seats = []; // { zone, position: Vector3, rotationY, desk }

for (const z of ZONES) {
  const w = z.x1 - z.x0, d = z.z1 - z.z0;
  const cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
  z.center = new THREE.Vector3(cx, 0, cz);
  // سجادة ملونة
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, d - 0.6),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(z.color).lerp(new THREE.Color('#ffffff'), 0.72), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(cx, 0.012, cz); rug.receiveShadow = true;
  scene.add(rug);
  // إطار السجادة
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w - 0.6, d - 0.6)),
    new THREE.LineBasicMaterial({ color: z.color }));
  edge.rotation.x = -Math.PI / 2; edge.position.set(cx, 0.02, cz);
  scene.add(edge);
  // لافتة
  const label = makeLabel(z.name, z.en, z.color);
  label.position.set(cx, H + 0.9, cz);
  scene.add(label);
  z.label = label;
}

// ممر الوسط
const corridor = new THREE.Mesh(new THREE.PlaneGeometry(W - 2, 3.6), mat(0xd9d4cb, { roughness: 0.9 }));
corridor.rotation.x = -Math.PI / 2; corridor.position.set(0, 0.008, 0.5); corridor.receiveShadow = true;
scene.add(corridor);

// ---------------------------------------------------------------- walls & windows
const wallMat = mat(0xf2efe9, { roughness: 0.9 });
const frameMat = mat(0x2d3340, { roughness: 0.4, metalness: 0.6 });
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xbfe3ff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, transmission: 0, depthWrite: false,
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
    box(pw - 0.04, 0.18, 0.02, mat(0xffffff, { transparent: true, opacity: 0.55 }), px, 1.2, 0, g, { cast: false });
  }
  for (let i = 0; i <= panels; i++) box(0.06, H - 0.4, 0.08, frameMat, -len / 2 + pw * i, (H - 0.4) / 2, 0, g, { cast: false });
  box(len, 0.08, 0.1, frameMat, 0, H - 0.4, 0, g, { cast: false });
  box(len, 0.06, 0.1, frameMat, 0, 0.03, 0, g, { cast: false });
}
// غرفة الاجتماعات
glassPartition(-21.8, 3, -7.5, 3, 7);
glassPartition(-7.5, 3, -7.5, 14.8);
// مكتب الإدارة
glassPartition(7.5, 3, 21.8, 3, 1);
glassPartition(7.5, 3, 7.5, 14.8);

// ---------------------------------------------------------------- furniture
const deskTopMat = mat(0xf5f3ef, { roughness: 0.35 });
const deskLegMat = mat(0x30343c, { metalness: 0.7, roughness: 0.35 });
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

function chair(parent, x, z, rotY, color = 0x22262e) {
  const g = group(x, z, rotY, parent);
  const cm = mat(color, { roughness: 0.6 });
  // قاعدة بخمس أرجل
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.32, 0.04, 0.05, deskLegMat, Math.cos(a) * 0.16, 0.06, Math.sin(a) * 0.16, g);
    leg.rotation.y = -a;
    cyl(0.03, 0.03, 0.04, chairMat, Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3, g, 8);
  }
  cyl(0.03, 0.03, 0.38, deskLegMat, 0, 0.27, 0, g, 10);
  box(0.5, 0.08, 0.48, cm, 0, 0.48, 0, g);
  box(0.48, 0.55, 0.07, cm, 0, 0.82, 0.24, g).rotation.x = -0.08;
  box(0.05, 0.04, 0.32, chairMat, -0.27, 0.66, 0.02, g);
  box(0.05, 0.04, 0.32, chairMat, 0.27, 0.66, 0.02, g);
  box(0.03, 0.18, 0.03, chairMat, -0.27, 0.57, 0.02, g);
  box(0.03, 0.18, 0.03, chairMat, 0.27, 0.57, 0.02, g);
  return g;
}

// مكتب عمل كامل: طاولة + لابتوب + كرسي (+ شاشة اختيارية). الموظف رح يقعد على الكرسي.
function workstation(zone, x, z, rotY, { monitor = false, accent = '#3b82f6' } = {}) {
  const g = group(x, z, rotY);
  box(1.6, 0.05, 0.8, deskTopMat, 0, 0.745, 0, g);
  for (const sx of [-0.75, 0.75]) {
    box(0.05, 0.72, 0.7, deskLegMat, sx, 0.36, 0, g);
  }
  box(1.4, 0.3, 0.02, mat(0xe5e2dc), 0, 0.55, -0.36, g); // modesty panel
  laptop(g, 0.15, 0.08, 0, accent);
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
  const ch = chair(g, 0.1, 0.7, Math.PI + (Math.random() - 0.5) * 0.4, 0x22262e);
  // موقع الجلوس بالإحداثيات العالمية
  const seatPos = new THREE.Vector3(0.1, 0, 0.7).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(new THREE.Vector3(x, 0, z));
  seats.push({ zone: zone.id, position: seatPos, rotationY: rotY + Math.PI, desk: g, chair: ch });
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

// ---- الأقسام المفتوحة: مكاتب عمل
const Z = Object.fromEntries(ZONES.map(z => [z.id, z]));

function deskCluster(zone, cols, { monitor = false } = {}) {
  // صفين متقابلين من المكاتب
  const cx = (zone.x0 + zone.x1) / 2;
  const startX = cx - ((cols - 1) * 1.75) / 2;
  const rowZ = [zone.z0 + 4.2, zone.z0 + 5.05];
  for (let i = 0; i < cols; i++) {
    workstation(zone, startX + i * 1.75, rowZ[0], Math.PI, { monitor, accent: zone.color });
    workstation(zone, startX + i * 1.75, rowZ[1], 0, { monitor, accent: zone.color });
  }
}
deskCluster(Z.engineering, 3, { monitor: true });   // 6 مكاتب
deskCluster(Z.design, 2, { monitor: true });        // 4 مكاتب
deskCluster(Z.marketing, 2);                        // 4 مكاتب
deskCluster(Z.data, 2, { monitor: true });          // 4 مكاتب

// ديكور كل قسم
bookshelf(-20.3, -5, Math.PI / 2, Z.engineering.color);
whiteboard(-16, -14.3, 0, 3);
plant(-20.2, -13.2); plant(-11.6, -13.2, 0.8);
// خادم/سيرفر بالهندسة
{
  const g = group(-12.2, -4.2, -Math.PI / 2);
  box(0.7, 1.9, 0.8, mat(0x1f2329, { metalness: 0.5, roughness: 0.4 }), 0, 0.95, 0, g);
  for (let i = 0; i < 8; i++) {
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.04), new THREE.MeshBasicMaterial({ color: i % 3 ? 0x22c55e : 0x3b82f6 }));
    led.position.set(0, 0.3 + i * 0.2, 0.401); g.add(led);
  }
}
whiteboard(-5, -14.3, 0, 2.6);
plant(-9.4, -13.2, 0.9); plant(-0.6, -13.2, 0.7);
// لوحة إلهام بالتصميم
{
  const tex = canvasTexture(512, 320, (g, w, h) => {
    g.fillStyle = '#c8a27a'; g.fillRect(0, 0, w, h);
    const cols = ['#f472b6', '#60a5fa', '#fbbf24', '#34d399', '#a78bfa', '#f87171'];
    for (let i = 0; i < 14; i++) { g.fillStyle = cols[i % 6]; g.save(); g.translate(30 + (i % 7) * 68, 40 + Math.floor(i / 7) * 140); g.rotate((Math.random() - 0.5) * 0.3); g.fillRect(0, 0, 56, 90 + Math.random() * 20); g.restore(); }
  });
  const b = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.25), new THREE.MeshStandardMaterial({ map: tex }));
  b.position.set(-9.85, 1.7, -8); b.rotation.y = Math.PI / 2; scene.add(b);
}
whiteboard(6, -14.3, 0, 2.6);
plant(1.6, -13.2, 0.8); plant(10.4, -13.2);
bookshelf(10.6, -5, -Math.PI / 2, Z.marketing.color);
// شاشة داشبورد بالبيانات
{
  const tex = canvasTexture(512, 288, (g, w, h) => {
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#10b981'; g.lineWidth = 4; g.beginPath();
    for (let i = 0; i <= 20; i++) g.lineTo(20 + i * 23, 200 - Math.sin(i / 3) * 50 - i * 4);
    g.stroke();
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#34d399' : '#60a5fa'; const bh = 30 + Math.random() * 60; g.fillRect(30 + i * 56, h - 20 - bh, 36, bh); }
  });
  const m = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.7 });
  screenMats.push(m);
  box(2.3, 1.35, 0.06, mat(0x111), 16.5, 1.8, -14.25);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.25), m); s.position.set(16.5, 1.8, -14.21); scene.add(s);
}
plant(12.6, -13.2); plant(20.3, -13.2, 0.9); plant(20.3, -3.4, 0.8);

// ---- غرفة الاجتماعات
{
  const z = Z.meeting, cx = -14.5, cz = 8.8;
  const g = group(cx, cz);
  // طاولة كبيرة بيضاوية
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.07, 48), mat(0x6b4a33, { roughness: 0.4 }));
  tbl.scale.set(3.2, 1, 1.25); tbl.position.y = 0.76; tbl.castShadow = tbl.receiveShadow = true; g.add(tbl);
  box(3.6, 0.7, 0.5, deskLegMat, 0, 0.37, 0, g);
  const chairs = [];
  for (let i = 0; i < 4; i++) {
    const x = -2.2 + i * 1.45;
    chairs.push([x, -1.75, 0], [x, 1.75, Math.PI]);
  }
  chairs.push([-3.95, 0, -Math.PI / 2], [3.95, 0, Math.PI / 2]);
  for (const [x, zz, r] of chairs) {
    chair(g, x, zz, r, 0x5b21b6);
    const wp = new THREE.Vector3(cx + x, 0, cz + zz);
    seats.push({ zone: 'meeting', position: wp, rotationY: r + Math.PI, desk: null });
  }
  for (let i = 0; i < 4; i++) laptop(g, -2.2 + i * 1.45, -0.8, Math.PI * 0 + 0, '#8b5cf6').rotation.y = 0;
  // شاشة كبيرة على الجدار
  const tvTex = canvasTexture(640, 360, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#312e81'); gr.addColorStop(1, '#7c3aed');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#fff';
    c.font = 'bold 54px Tahoma, Arial'; c.fillText('اجتماع الفريق الأسبوعي', w / 2, 150);
    c.font = '32px Tahoma, Arial'; c.fillStyle = '#ddd6fe'; c.fillText('AI Agents · Weekly Sync', w / 2, 215);
  });
  const tvM = new THREE.MeshStandardMaterial({ map: tvTex, emissive: 0xffffff, emissiveMap: tvTex, emissiveIntensity: 0.75 });
  screenMats.push(tvM);
  box(0.08, 1.6, 2.8, mat(0x111111), -21.7, 1.7, cz);
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.5), tvM);
  tv.position.set(-21.64, 1.7, cz); tv.rotation.y = Math.PI / 2; scene.add(tv);
  whiteboard(-14.5, 14.2, Math.PI, 3);
  plant(-20.4, 4.2, 0.8); plant(-8.4, 13.3, 0.8);
}

// ---- الاستراحة والمطبخ
{
  // كاونتر المطبخ على الجدار الأمامي
  const g = group(0, 13.6, Math.PI);
  box(6, 0.9, 0.7, mat(0x3f4652, { roughness: 0.5 }), 0, 0.45, 0, g);
  box(6.1, 0.05, 0.75, mat(0xeeeeee, { roughness: 0.2 }), 0, 0.92, 0, g);
  box(1.0, 1.9, 0.7, mat(0xd6d9de, { metalness: 0.6, roughness: 0.3 }), -3.6, 0.95, 0, g); // ثلاجة
  // ماكينة قهوة
  box(0.35, 0.45, 0.35, mat(0x1c1c1c), 1.8, 1.17, -0.05, g);
  box(0.2, 0.05, 0.2, mat(0xc0c0c0, { metalness: 0.8 }), 1.8, 1.0, 0.1, g);
  cyl(0.05, 0.04, 0.1, mat(0xffffff), 1.2, 1.0, 0.1, g, 12);
  cyl(0.05, 0.04, 0.1, mat(0xef4444), 1.0, 1.0, 0.1, g, 12);
  // كنب وطاولة قهوة
  sofa(-3, 7.6, Math.PI / 2, 0x0f766e, 2.4);
  sofa(0, 10.8, Math.PI, 0x0f766e, 2.6);
  const ct = cyl(0.7, 0.7, 0.05, mat(0xe7d7c1, { roughness: 0.4 }), -0.6, 0.42, 7.6);
  cyl(0.08, 0.2, 0.4, deskLegMat, -0.6, 0.2, 7.6);
  // طاولة عالية مع كراسي بار
  cyl(0.5, 0.5, 0.05, mat(0xf5f3ef), 3.6, 1.05, 7.2);
  cyl(0.04, 0.3, 1.05, deskLegMat, 3.6, 0.52, 7.2);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    const sx = 3.6 + Math.cos(a) * 0.8, sz = 7.2 + Math.sin(a) * 0.8;
    cyl(0.2, 0.2, 0.06, mat(0x14b8a6), sx, 0.78, sz, scene, 16);
    cyl(0.025, 0.2, 0.76, deskLegMat, sx, 0.38, sz, scene, 8);
    seats.push({ zone: 'lounge', position: new THREE.Vector3(sx, 0, sz), rotationY: Math.atan2(3.6 - sx, 7.2 - sz), desk: null });
  }
  plant(-5.3, 13.3); plant(5.3, 5.2, 0.9); plant(-5.3, 5.2, 0.9);
  // مبرد مي
  cyl(0.18, 0.18, 1.0, mat(0xf1f5f9), 5.3, 0.5, 11.3);
  cyl(0.15, 0.15, 0.45, mat(0x93c5fd, { transparent: true, opacity: 0.7 }), 5.3, 1.22, 11.3);
}

// ---- الإدارة
{
  const z = Z.management;
  // مكتب المدير الكبير
  const g = group(17.5, 9, -Math.PI / 2);
  box(2.4, 0.06, 1.0, mat(0x5b3a24, { roughness: 0.35 }), 0, 0.76, 0, g);
  box(2.3, 0.72, 0.9, mat(0x4a2f1d, { roughness: 0.5 }), 0, 0.37, -0.02, g);
  laptop(g, 0.2, 0.1, 0, z.color);
  box(0.62, 0.38, 0.03, mat(0x1a1d22), -0.6, 1.18, -0.3, g);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), screenMaterial(z.color)); s.position.set(-0.6, 1.18, -0.284); g.add(s);
  box(0.03, 0.4, 0.03, deskLegMat, -0.6, 0.97, -0.32, g);
  const ch = chair(g, 0, 0.8, Math.PI, 0x7f1d1d);
  ch.scale.setScalar(1.12);
  seats.push({ zone: 'management', position: new THREE.Vector3(0, 0, 0.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2).add(new THREE.Vector3(17.5, 0, 9)), rotationY: -Math.PI / 2 + Math.PI, desk: g, chair: ch });
  // كرسيين ضيوف
  chair(scene, 15.7, 8.5, Math.PI / 2, 0x44403c);
  chair(scene, 15.7, 9.6, Math.PI / 2, 0x44403c);
  // مساعد إداري
  workstation(z, 10.5, 6, 0, { monitor: true, accent: z.color });
  sofa(11, 13.4, Math.PI, 0x44403c, 2.2);
  bookshelf(21.2, 12.3, -Math.PI / 2, z.color);
  bookshelf(21.2, 5.7, -Math.PI / 2, z.color);
  plant(20.5, 4.1, 0.9); plant(8.3, 13.4, 0.8);
}

// نباتات بالممر
for (const x of [-18, -9, 9, 18]) plant(x, 2.3, 0.7);

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0xdbeeff, 0x8a7a66, 0.9);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.15);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(-25, 32, -18);
sun.castShadow = true;
const isTouch = matchMedia('(pointer: coarse)').matches;
sun.shadow.mapSize.set(isTouch ? 2048 : 4096, isTouch ? 2048 : 4096);
const sc = sun.shadow.camera;
sc.left = -30; sc.right = 30; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 100;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.06;
scene.add(sun);

// أضواء السقف المعلّقة + أضواء نقطية داخلية
const pointLights = [];
const lightSpots = [
  [-16, -8.5], [-5, -8.5], [6, -8.5], [16.5, -8.5],
  [-14.5, 8.8], [0, 9], [14.5, 9], [-9, 0.5], [9, 0.5],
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
  hemi.intensity = night ? 0.18 : 0.9;
  ambient.intensity = night ? 0.12 : 0.15;
  windowFill.intensity = night ? 0.05 : 0.5;
  for (const p of pointLights) p.intensity = night ? 9 : 1.5;
  for (const m of lightPanels) m.emissiveIntensity = night ? 2.2 : 0.5;
  for (const m of screenMats) m.emissiveIntensity = night ? 1.1 : 0.6;
  glassMat.color.set(night ? 0x334466 : 0xbfe3ff);
  ground.material.color.set(night ? 0x1d2b1d : 0x7fa86a);
  renderer.toneMappingExposure = night ? 1.25 : 1.05;
  document.getElementById('btn-night').textContent = night ? '☀️ نهار' : '🌙 ليل';
}

// ---------------------------------------------------------------- UI: camera fly-to
let fly = null;
function flyTo(target, camPos, duration = 1.4) {
  fly = { t: 0, duration, fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: camPos.clone() };
}
function overview() { flyTo(new THREE.Vector3(4, 0, 0), new THREE.Vector3(4, 34, 36)); }
function focusZone(z) {
  const c = z.center;
  const size = Math.max(z.x1 - z.x0, z.z1 - z.z0);
  const dir = z.z0 > 0 ? -1 : 1; // انظر من جهة الممر
  flyTo(new THREE.Vector3(c.x, 0.6, c.z), new THREE.Vector3(c.x, size * 0.85, c.z + dir * size * 0.95));
}

const list = document.getElementById('zones');
for (const z of ZONES) {
  const b = document.createElement('button');
  b.className = 'zone-btn';
  const count = seats.filter(s => s.zone === z.id).length;
  b.innerHTML = `<span class="dot" style="background:${z.color}"></span><span class="nm">${z.name}</span><span class="cnt">${count} مقاعد</span>`;
  b.onclick = () => { focusZone(z); if (innerWidth < 900) document.getElementById('panel').classList.add('min'); };
  list.appendChild(b);
}
document.getElementById('btn-overview').onclick = overview;
document.getElementById('btn-toggle').onclick = () => document.getElementById('panel').classList.toggle('min');
if (matchMedia('(pointer: coarse)').matches) document.getElementById('hint').textContent = 'اسحب بإصبع للدوران · إصبعين للتكبير والتحريك · اضغط على قسم للانتقال إليه';
document.getElementById('btn-night').onclick = () => setNight(!isNight);
document.getElementById('btn-labels').onclick = (e) => {
  const v = !ZONES[0].label.visible;
  ZONES.forEach(z => (z.label.visible = v));
  e.target.textContent = v ? '🏷️ إخفاء الأسماء' : '🏷️ إظهار الأسماء';
};
document.getElementById('stat-seats').textContent = seats.length;
document.getElementById('stat-zones').textContent = ZONES.length;

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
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
window.OFFICE = { THREE, scene, camera, controls, renderer, zones: ZONES, seats, flyTo, focusZone, setNight };
document.getElementById('loading').remove();
