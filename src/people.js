// موظفات حقيقيات: شخصيات MakeHuman (CC0) + حركات Quaternius (CC0)
// مشي، قعدة عالكرسي، شغل عاللابتوب (IK للإيدين)، مشاوير عالكافيتيريا، وحجاب مولّد من جسم الشخصية.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const BASE = './people/';
const BRAND = { deep: '#C58294', mid: '#E3B8C1', light: '#F9E1E3', ink: '#2a2224', cream: '#f4ece6', mauve: '#9c6574', rose: '#d99aa8' };

// لبس كل موظفة بألوان ريزندل (نفس اللون بدرجات/شفافية مختلفة)
const LOOK = {
  layla: { top: BRAND.ink, hijab: BRAND.deep, skin: 0.95 },
  reem: { top: BRAND.deep, hair: '#3a2418', skin: 0.97 },
  salma: { top: BRAND.mid, hair: '#2b1a12', skin: 0.93 },
  leen: { top: BRAND.cream, hair: '#4a2c1d', skin: 0.98 },
  joud: { top: BRAND.rose, hair: '#1f1510', skin: 0.9 },
  maya: { top: BRAND.mauve, hair: '#5a3a26', skin: 0.97 },
  tala: { top: BRAND.ink, hair: '#2b1a12', skin: 0.94 },
  noor: { top: BRAND.cream, hijab: BRAND.mid, skin: 0.92 },
  hala: { top: BRAND.mauve, hijab: BRAND.light, skin: 0.96 },
  sama: { top: BRAND.deep, hair: '#3a2418', skin: 0.95 },
  dima: { top: BRAND.light, hair: '#1a120d', skin: 0.86 },
  rasha: { top: BRAND.cream, hijab: BRAND.ink, skin: 0.97 },
  yasmin: { top: BRAND.ink, hair: '#4a2c1d', skin: 0.93 },
  hiba: { top: BRAND.mid, hijab: BRAND.cream, skin: 0.92 },
  sara: { top: BRAND.rose, hair: '#2b1a12', skin: 0.98 },
  muna: { top: BRAND.deep, hijab: BRAND.mauve, skin: 0.94 },
};

// ------------------------------------------------------------------ bone map (target game_engine ← source Rigify DEF)
const MAP = {
  pelvis: 'DEF-hips', spine_01: 'DEF-spine.001', spine_02: 'DEF-spine.002', spine_03: 'DEF-spine.003', neck_01: 'DEF-neck', head: 'DEF-head',
};
for (const [s, S] of [['l', 'L'], ['r', 'R']]) {
  Object.assign(MAP, {
    [`clavicle_${s}`]: `DEF-shoulder.${S}`, [`upperarm_${s}`]: `DEF-upper_arm.${S}`, [`lowerarm_${s}`]: `DEF-forearm.${S}`, [`hand_${s}`]: `DEF-hand.${S}`,
    [`thigh_${s}`]: `DEF-thigh.${S}`, [`calf_${s}`]: `DEF-shin.${S}`, [`foot_${s}`]: `DEF-foot.${S}`, [`ball_${s}`]: `DEF-toe.${S}`,
  });
  for (const f of ['index', 'middle', 'pinky', 'ring']) for (const k of [1, 2, 3]) MAP[`${f}_0${k}_${s}`] = `DEF-f_${f}.0${k}.${S}`;
  for (const k of [1, 2, 3]) MAP[`thumb_0${k}_${s}`] = `DEF-thumb.0${k}.${S}`;
}
for (const k in MAP) MAP[k] = THREE.PropertyBinding.sanitizeNodeName(MAP[k]); // three بيشيل النقاط من أسماء العظام
const PREF_CHILD = { pelvis: 'spine_01', spine_03: 'neck_01', hand_l: 'middle_01_l', hand_r: 'middle_01_r' };

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
function worldQ(o) { return o.getWorldQuaternion(new THREE.Quaternion()); }
function worldP(o) { return o.getWorldPosition(new THREE.Vector3()); }
function setWorldQ(bone, wq) {
  const pq = bone.parent ? worldQ(bone.parent) : new THREE.Quaternion();
  bone.quaternion.copy(pq.invert().multiply(wq));
  bone.updateMatrixWorld(true);
}
// لفّ العظمة بحيث اتجاهها (منها لابنها) يصير مثل الاتجاه المطلوب
function aim(bone, child, dir) {
  const cur = worldP(child).sub(worldP(bone)).normalize();
  _q.setFromUnitVectors(cur, dir.clone().normalize());
  setWorldQ(bone, _q.multiply(worldQ(bone)));
}
function bonesOf(root) { const m = {}; root.traverse((o) => { if (o.isBone || o.type === 'Object3D' || o.isObject3D) m[o.name] = m[o.name] || o; }); return m; }

// ------------------------------------------------------------------ retarget: تحويل الحركات من هيكل Rigify لهيكل MakeHuman
function retarget(srcRoot, srcAnims, tgtRoot) {
  const S = bonesOf(srcRoot), T = bonesOf(tgtRoot);
  const tNames = Object.keys(MAP).filter((n) => T[n] && S[MAP[n]]);
  const order = []; tgtRoot.traverse((o) => { if (tNames.includes(o.name)) order.push(o.name); });
  const srcRest = new Map(); srcRoot.traverse((o) => srcRest.set(o, [o.position.clone(), o.quaternion.clone()]));
  const tgtRest = new Map(); tgtRoot.traverse((o) => tgtRest.set(o, [o.position.clone(), o.quaternion.clone()]));
  const resetSrc = () => { for (const [o, [p, q]] of srcRest) { o.position.copy(p); o.quaternion.copy(q); } srcRoot.updateMatrixWorld(true); };
  const resetTgt = () => { for (const [o, [p, q]] of tgtRest) { o.position.copy(p); o.quaternion.copy(q); } tgtRoot.updateMatrixWorld(true); };

  // 1) طابق وضعية الراحة: لفّ عظام الهدف لتاخد نفس اتجاهات المصدر (A-pose → T-pose)
  resetSrc(); resetTgt();
  for (const n of order) {
    const tb = T[n], sb = S[MAP[n]];
    const cn = PREF_CHILD[n] || tb.children.map((c) => c.name).find((c) => tNames.includes(c));
    if (!cn || !S[MAP[cn]]) continue;
    const sDir = worldP(S[MAP[cn]]).sub(worldP(sb));
    if (sDir.lengthSq() < 1e-8) continue;
    aim(tb, T[cn], sDir);
  }
  const refW = {}, srcW = {};
  for (const n of order) { refW[n] = worldQ(T[n]); srcW[n] = worldQ(S[MAP[n]]).invert(); }
  const hipS0 = worldP(S['DEF-hips']), hipT0 = worldP(T.pelvis);
  const ratio = hipT0.y / Math.max(hipS0.y, 0.01);

  const mixer = new THREE.AnimationMixer(srcRoot);
  const out = {};
  for (const clip of srcAnims) {
    resetSrc(); resetTgt();
    mixer.stopAllAction();
    const act = mixer.clipAction(clip); act.play();
    const fps = 30, n = Math.max(2, Math.round(clip.duration * fps) + 1);
    const times = new Float32Array(n);
    const qv = Object.fromEntries(order.map((b) => [b, new Float32Array(n * 4)]));
    const hp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const t = Math.min(clip.duration, i / fps); times[i] = t;
      mixer.setTime(t); srcRoot.updateMatrixWorld(true);
      for (const b of order) {
        const wq = worldQ(S[MAP[b]]).multiply(srcW[b]).multiply(refW[b]);
        setWorldQ(T[b], wq);
        const a = qv[b], q = T[b].quaternion;
        if (i && a[(i - 1) * 4] * q.x + a[(i - 1) * 4 + 1] * q.y + a[(i - 1) * 4 + 2] * q.z + a[(i - 1) * 4 + 3] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        q.toArray(a, i * 4);
      }
      const d = worldP(S['DEF-hips']).sub(hipS0).multiplyScalar(ratio).add(hipT0);
      T.pelvis.parent.worldToLocal(d); d.toArray(hp, i * 3);
    }
    act.stop(); mixer.uncacheClip(clip);
    const tracks = order.map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, qv[b]));
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, hp));
    out[clip.name] = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  }
  resetSrc(); resetTgt();
  return out;
}

// ------------------------------------------------------------------ حجاب: لفّة ناعمة حوالين الراس مع فتحة للوجه، وبتنزل على الكتاف
// منبنيه كسطح دوراني (حلقات) بمقاسات راس ورقبة وكتاف الشخصية نفسها، ومربوط بالهيكل (راس ← رقبة ← صدر)
function makeHijab(body, color) {
  const g = body.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bones = body.skeleton.bones;
  const idx = (n) => bones.findIndex((b) => b.name === n);
  const H = idx('head'), N = idx('neck_01'), S3 = idx('spine_03'), CL = idx('clavicle_l'), CR = idx('clavicle_r');
  const toB = body.bindMatrix, fromB = body.bindMatrix.clone().invert(); // مساحة الربط بالمتر ⇄ مساحة الشبكة
  const p = new THREE.Vector3();
  const box = (sel) => { const bx = new THREE.Box3(); for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (sel(si.getComponent(i, k))) w += sw.getComponent(i, k); if (w > 0.7) bx.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(toB)); } return bx; };
  const hb = box((b) => b === H), nb = box((b) => b === N), sb = box((b) => b === CL || b === CR || b === S3);
  const hc = hb.getCenter(new THREE.Vector3()), hs = hb.getSize(new THREE.Vector3());
  const chin = hb.min.y, top = hb.max.y, hh = top - chin;
  const Rx = hs.x / 2 + 0.022, Rz = hs.z / 2 + 0.026, eq = chin + hh * 0.58;
  const shY = sb.max.y - 0.01, shW = (sb.max.x - sb.min.x) / 2, torsoZ = (sb.min.z + sb.max.z) / 2;
  // البروفايل: [ارتفاع، نصف عرض، نصف عمق، مركز z]
  const prof = [];
  const NT = 9;
  for (let j = 0; j <= NT; j++) { const a = (j / NT) * Math.PI / 2; prof.push([eq + (top + 0.02 - eq) * Math.cos(a), Rx * Math.sin(a) + 0.001, Rz * Math.sin(a) + 0.001, hc.z - 0.005]); }
  const L = (t, a, b) => a + (b - a) * t;
  const under = [[0.45, 0.97, 0.98], [0.15, 0.93, 0.95], [-0.02, 0.88, 0.92], [-0.16, 0.86, 0.9]];
  for (const [f, kx, kz] of under) prof.push([chin + hh * f, Rx * kx, Rz * kz, hc.z - 0.01]);
  const neckBot = shY + 0.035;
  const drape = [[neckBot, 0.92, 1.02], [shY + 0.005, 1.25, 1.18], [shY - 0.04, 1.55, 1.32], [shY - 0.11, 1.72, 1.42], [shY - 0.19, 1.78, 1.45]];
  for (const [y, kx, kz] of drape) { const t = THREE.MathUtils.clamp((neckBot - y) / 0.2, 0, 1); prof.push([y, Math.min(Rx * kx, shW * 0.95 + 0.03), Rz * kz, L(t, hc.z - 0.015, torsoZ + 0.01)]); }
  // فتحة الوجه: من الذقن لنص الجبين
  const fTop = chin + hh * 0.80, fBot = chin + hh * 0.02, fMid = (fTop + fBot) / 2, fHalf = (fTop - fBot) / 2;
  const open = (y) => { const u = (y - fMid) / fHalf; return Math.abs(u) >= 1 ? 0 : 1.05 * Math.sqrt(1 - u * u); };
  const M = 48, P = [], SI = [], SW = [], I = [], UV = [];
  const wts = (y) => { // وزن العظام حسب الارتفاع
    if (y > chin + hh * 0.12) return [[H, 1]];
    if (y > neckBot) { const t = (y - neckBot) / (chin + hh * 0.12 - neckBot); return [[H, t], [N, 1 - t]]; }
    const t = THREE.MathUtils.clamp((neckBot - y) / 0.06, 0, 1); return [[N, 1 - t], [S3, t]];
  };
  for (const [y, rx, rz, cz] of prof) {
    const o = open(y);
    for (let k = 0; k <= M; k++) {
      const th = o + (Math.PI * 2 - 2 * o) * (k / M);
      const edge = o > 0 ? Math.max(0, 1 - Math.min(k, M - k) / 3) : 0; // طرف الفتحة يلزق شوي عالوجه
      const sx = Math.sin(th) * rx * (1 - edge * 0.06), sz = Math.cos(th) * rz * (1 - edge * 0.1);
      p.set(hc.x + sx, y, cz + sz).applyMatrix4(fromB); P.push(p.x, p.y, p.z); UV.push(th / Math.PI * 3, y * 3);
      const w = wts(y); for (let c = 0; c < 4; c++) { SI.push(w[c] ? w[c][0] : 0); SW.push(w[c] ? w[c][1] : 0); }
    }
  }
  const R = M + 1;
  for (let j = 0; j < prof.length - 1; j++) for (let k = 0; k < M; k++) {
    const a = j * R + k, b = a + 1, c = a + R, d = c + 1;
    I.push(a, c, b, b, c, d);
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  hg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  hg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  hg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  hg.setIndex(I);
  hg.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.88, side: THREE.DoubleSide, map: fabricTex() });
  const mesh = new THREE.SkinnedMesh(hg, m);
  mesh.bind(body.skeleton, body.bindMatrix);
  mesh.castShadow = true; mesh.frustumCulled = false;
  return mesh;
}
// نسيج قماش خفيف (طيّات ناعمة) للحجاب
let _fab = null;
function fabricTex() {
  if (_fab) return _fab;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) { const x = Math.random() * 256, w = 6 + Math.random() * 18; const gr = g.createLinearGradient(x - w, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, `rgba(0,0,0,${0.015 + Math.random() * 0.03})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - w, 0, w * 2, 256); }
  _fab = new THREE.CanvasTexture(c); _fab.wrapS = _fab.wrapT = THREE.RepeatWrapping; _fab.colorSpace = THREE.SRGBColorSpace;
  return _fab;
}

// الجسم تحت اللبس ما بينشاف: منشيله لحتى ما يطلع من البنطلون أو الكم وقت الحركة
function hideCovered(body, root) {
  let long = false; root.traverse((o) => { if (o.isMesh && /male_casualsuit|male_worksuit|elegantsuit/.test(o.name) && !/female/.test(o.name)) long = true; });
  const re = long ? /^(pelvis|spine_0[12]|thigh|calf|foot|ball|upperarm)/ : /^(pelvis|spine_0[12]|thigh|calf|foot|ball)/;
  const cov = new Set(); body.skeleton.bones.forEach((b, i) => re.test(b.name) && cov.add(i));
  const g = body.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const hid = new Uint8Array(si.count);
  for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (cov.has(si.getComponent(i, k))) w += sw.getComponent(i, k); hid[i] = w > 0.97 ? 1 : 0; }
  const src = g.index.array, out = [];
  for (let t = 0; t < src.length; t += 3) if (!(hid[src[t]] && hid[src[t + 1]] && hid[src[t + 2]])) out.push(src[t], src[t + 1], src[t + 2]);
  g.setIndex(out);
}

// تلوين اللبس: البلوزة بلون البراند، والبنطلون غامق — حسب العظمة اللي مربوط فيها كل جزء
const PANTS = '#3d3540';
function paintOutfit(mesh, top, pants) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const low = new Map(); mesh.skeleton.bones.forEach((b, i) => { if (/^(thigh|calf|foot|ball)/.test(b.name)) low.set(i, 1); else if (b.name === 'pelvis') low.set(i, 0.6); });
  const a = new THREE.Color(top), b = new THREE.Color(pants), c = new THREE.Color();
  const col = new Float32Array(si.count * 3);
  for (let i = 0; i < si.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) w += (low.get(si.getComponent(i, k)) || 0) * sw.getComponent(i, k);
    c.copy(a).lerp(b, THREE.MathUtils.smoothstep(w, 0.35, 0.75)); c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

// صبغة: نحوّل خامة اللبس لرمادي ونلوّنها بلون البراند (بتحافظ على الطيّات والتفاصيل)
const greyCache = new Map();
function greyTexture(tex) {
  if (!tex?.image) return tex;
  if (greyCache.has(tex.image)) return greyCache.get(tex.image);
  const img = tex.image, c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const l = Math.min(255, (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) * 1.25 + 40); a[i] = a[i + 1] = a[i + 2] = l; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = tex.flipY; t.anisotropy = 4;
  greyCache.set(tex.image, t);
  return t;
}

// ================================================================== الشخصية
const SPEED = 1.15; // م/ث
class Person {
  constructor(id, gltf, clips, seat, office) {
    this.id = id; this.seat = seat; this.office = office;
    this.root = new THREE.Group();
    this.model = gltf.scene;
    this.root.add(this.model);
    this.look = LOOK[id] || {};
    const bones = bonesOf(this.model);
    this.B = bones;
    let body = null;
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
      const n = o.name.toLowerCase(), m = o.material;
      if (/generic|body/.test(n)) { body = o; m.color.setScalar(this.look.skin || 1); m.roughness = 0.62; m.transparent = false; m.depthWrite = true; m.alphaTest = 0; }
      else if (/suit/.test(n)) { m.map = greyTexture(m.map); m.color.set(0xffffff); paintOutfit(o, this.look.top || BRAND.deep, PANTS); m.vertexColors = true; m.roughness = 0.85; m.transparent = false; m.alphaTest = 0.5; }
      else if (/eyebrow|eyelash/.test(n)) { m.alphaTest = 0.35; m.transparent = false; m.depthWrite = true; }
      else if (/high-poly|eye/.test(n)) { m.roughness = 0.15; }
      else if (/shoe/.test(n)) { m.roughness = 0.5; m.transparent = false; }
      else { // شعر
        m.alphaTest = 0.4; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.roughness = 0.7;
        if (this.look.hair) { m.map = greyTexture(m.map); m.color.set(this.look.hair); }
      }
      m.needsUpdate = true;
    });
    if (body) hideCovered(body, this.model);
    if (this.look.hijab && body) body.parent.add(makeHijab(body, this.look.hijab));
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [k, c] of Object.entries(clips)) this.actions[k] = this.mixer.clipAction(c);
    for (const k of ['Sitting_Enter', 'Sitting_Exit']) { const a = this.actions[k]; if (a) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    this.current = null;
    // نقطة فوق الراس للفقاعات + كبسولة مخفية للضغط
    this.anchor = new THREE.Object3D(); this.root.add(this.anchor);
    const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.0, 4, 8), new THREE.MeshBasicMaterial({ visible: false }));
    cap.position.y = 0.85; cap.userData.agentId = id; this.root.add(cap); this.hit = cap;
    this.state = 'sit'; this.working = false; this.path = []; this.t = 0; this.next = 20 + Math.random() * 60;
    this.sitOffset = office.sitOffset;
    this.placeAtSeat();
    this.play('Sitting_Idle_Loop', 0);
    this.mixer.setTime(Math.random() * 5);
  }
  play(name, fade = 0.35) {
    const a = this.actions[name]; if (!a || this.current === a) return a;
    a.reset().setEffectiveWeight(1).play();
    if (this.current && fade) this.current.crossFadeTo(a, fade, false); else if (this.current) this.current.stop();
    this.current = a; return a;
  }
  placeAtSeat() {
    const s = this.seat;
    this.root.position.copy(s.position); this.root.rotation.set(0, s.rotationY, 0);
    this.model.position.copy(this.sitOffset);
  }
  fwd() { return new THREE.Vector3(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)); }

  // ------------------------------------------------ مشاوير
  standPoint(seat = this.cur || this.seat) { return seat.position.clone().addScaledVector(new THREE.Vector3(Math.sin(seat.rotationY), 0, Math.cos(seat.rotationY)), -0.75); }
  goTo(points, then) {
    this.path = points.slice(); this.then = then; this.state = 'walk';
    this.model.position.set(0, 0, 0);
    this.play('Walk_Loop', 0.3);
  }
  standUp(then) {
    this.state = 'standing-up';
    const a = this.play('Sitting_Exit', 0.25);
    this.onDone = () => { this.root.position.copy(this.standPoint()); this.model.position.set(0, 0, 0); then(); };
    this.wait = a ? a.getClip().duration * 0.9 : 0.5;
  }
  sitDown(seat = this.seat) {
    this.state = 'sitting-down'; this.cur = seat;
    this.root.position.copy(seat.position); this.root.rotation.set(0, seat.rotationY, 0);
    this.model.position.copy(this.sitOffset);
    const a = this.play('Sitting_Enter', 0.25);
    this.onDone = () => { this.state = 'sit'; this.play(this.talking ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop', 0.4); this.next = 40 + Math.random() * 90; this.arrived?.(); this.arrived = null; };
    this.wait = a ? a.getClip().duration * 0.92 : 0.5;
  }
  route(dest) {
    const office = this.office;
    const out = office.routeFromSeat(this);
    return [...out, ...office.routeTo(dest)];
  }
  wander() {
    const spot = this.office.freeSpot(this);
    if (!spot) return;
    this.spot = spot;
    const pts = this.route(spot.p);
    this.standUp(() => this.goTo(pts, () => { this.state = 'idle'; this.faceDir(spot.face); this.play(Math.random() < 0.5 ? 'Idle_Talking_Loop' : 'Idle_Loop', 0.4); this.stay = 12 + Math.random() * 18; }));
  }
  goBack() {
    if (this.spot) { this.spot.busy = false; }
    const pts = [...this.office.routeTo(this.spot.p).reverse().slice(1), ...this.office.routeFromSeat(this).reverse()];
    this.spot = null;
    this.goTo(pts, () => { this.faceDir(this.seat.rotationY); this.sitDown(); });
  }
  faceDir(r) { this.root.rotation.y = r; }
  // ------------------------------------------------ اجتماع: روحي على كرسي بغرفة الاجتماعات وارجعي بعدها
  attend(seat, arrived) {
    if (this.meeting === seat) return;
    this.meeting = seat; this.arrived = arrived;
    const o = this.office;
    const go = (start) => this.goTo([...start, ...o.meetingIn(seat)], () => { this.faceDir(seat.rotationY); this.sitDown(seat); });
    const fromDesk = () => { const r = o.routeFromSeat(this); if (r[r.length - 1].z < 0) r.push(new THREE.Vector3(-1, 0, 6.1)); else r.pop(); return r; };
    if (this.state === 'sit') this.standUp(() => go(fromDesk()));
    else if (this.state === 'idle' && this.spot) { const back = o.routeTo(this.spot.p).reverse().slice(1, 2); this.spot.busy = false; this.spot = null; go(back); }
    else if (this.state === 'walk') { if (this.spot) { this.spot.busy = false; this.spot = null; } const p = this.root.position; go([new THREE.Vector3(-1, 0, p.z < -1 ? -6 : 6.1)]); }
    else { this.meeting = null; setTimeout(() => this.attend(seat, arrived), 1200); }
  }
  leave() {
    const seat = this.meeting; if (!seat) return;
    this.meeting = null; this.talk(false); this.arrived = null;
    const o = this.office;
    const home = () => { const r = o.routeFromSeat(this).reverse(); if (r[0].z > 0) r.shift(); else r.unshift(new THREE.Vector3(-1, 0, 6.1)); return r; };
    const go = () => this.goTo([...o.meetingIn(seat).reverse().slice(1), ...home()], () => { this.faceDir(this.seat.rotationY); this.sitDown(this.seat); });
    if (this.state === 'sit' && this.cur === seat) this.standUp(go);
    else if (this.state === 'walk') { this.path = [this.root.position.clone(), ...home()]; this.then = () => { this.faceDir(this.seat.rotationY); this.sitDown(this.seat); }; }
    else setTimeout(() => { this.meeting = seat; this.leave(); }, 1200);
  }
  talk(on) {
    this.talking = on;
    if (this.state === 'sit') this.play(on ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop', 0.4);
  }
  setWorking(w) {
    this.working = w;
    if (this.meeting) return;
    if (w && (this.state === 'idle')) this.goBack();
    if (w && this.state === 'walk' && this.spot) { const p = this.root.position.clone(); this.spot.busy = false; this.spot = null; this.path = [p, ...this.office.routeFromSeat(this).reverse()]; this.then = () => { this.faceDir(this.seat.rotationY); this.sitDown(); }; }
  }

  // ------------------------------------------------ كل فريم
  update(dt, t) {
    this.mixer.update(dt);
    if (this.wait !== undefined) { this.wait -= dt; if (this.wait <= 0) { this.wait = undefined; const f = this.onDone; this.onDone = null; f?.(); } }
    if (this.state === 'walk') {
      const target = this.path[0];
      if (!target) { this.state = 'arrived'; const f = this.then; this.then = null; f?.(); }
      else {
        _v.subVectors(target, this.root.position); _v.y = 0;
        const d = _v.length();
        if (d < 0.05) this.path.shift();
        else {
          const step = Math.min(d, SPEED * dt);
          this.root.position.addScaledVector(_v.normalize(), step);
          const want = Math.atan2(_v.x, _v.z);
          let diff = want - this.root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          this.root.rotation.y += diff * Math.min(1, dt * 8);
        }
      }
    } else if (this.state === 'sit') {
      this.next -= dt;
      if (!this.working && !this.meeting && this.next <= 0 && this.id !== 'layla' && this.office.canWander()) this.wander();
      else if (this.next <= 0) this.next = 30 + Math.random() * 60;
    } else if (this.state === 'idle') {
      this.stay -= dt; if (this.stay <= 0 || this.working) this.goBack();
    }
    this.model.updateMatrixWorld(true);
    if (this.state === 'sit' && this.working && this.cur === this.seat) this.typing(t);
    // مكان الفقاعة فوق الراس
    if (this.B.head) { this.B.head.getWorldPosition(_v2); this.root.worldToLocal(_v2); this.anchor.position.set(_v2.x, _v2.y + 0.42, _v2.z); }
  }
  // إيدين عالكيبورد (IK بعظمتين) + راس ناظر عالشاشة
  typing(t) {
    const B = this.B; if (!B.upperarm_l) return;
    const kb = this.root.localToWorld(new THREE.Vector3(-0.05, 0.8, 0.29));
    const right = this.root.localToWorld(new THREE.Vector3(1, 0, 0)).sub(this.root.getWorldPosition(new THREE.Vector3())).normalize();
    for (const [s, sign, ph] of [['l', 1, 0], ['r', -1, 1.7]]) {
      const up = B[`upperarm_${s}`], lo = B[`lowerarm_${s}`], hand = B[`hand_${s}`];
      const S = worldP(up), a = worldP(lo).distanceTo(S), b = worldP(hand).distanceTo(worldP(lo));
      const tgt = kb.clone().addScaledVector(right, sign * 0.13 + Math.sin(t * 7 + ph) * 0.015);
      tgt.y += Math.max(0, Math.sin(t * 13 + ph * 3)) * 0.02;
      const d = tgt.clone().sub(S); const L = Math.min(d.length(), (a + b) * 0.97); d.setLength(L);
      const cosA = THREE.MathUtils.clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
      const A = Math.acos(cosA);
      const dn = d.clone().normalize();
      const pole = right.clone().multiplyScalar(sign * 0.35).add(new THREE.Vector3(0, -1, 0)).addScaledVector(this.fwd(), -0.3).normalize();
      const axis = new THREE.Vector3().crossVectors(dn, pole).normalize();
      const elbowDir = dn.clone().applyAxisAngle(axis, A);
      const elbow = S.clone().addScaledVector(elbowDir, a);
      aim(up, lo, elbowDir);
      aim(lo, hand, S.clone().add(d).sub(elbow));
    }
    if (B.head) { const q = _q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.18 + Math.sin(t * 0.8) * 0.04); B.head.quaternion.multiply(q); B.head.updateMatrixWorld(true); }
  }
}

// ================================================================== المدير: تحميل + مسارات + كافيتيريا
export async function loadPeople(O, ids, onPerson) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const animG = await loader.loadAsync(BASE + 'anims.glb');
  const srcRoot = animG.scene; srcRoot.updateMatrixWorld(true);
  let clips = null, sitOffset = null;
  const ZONES = O.zones;
  const spots = [
    { p: new THREE.Vector3(-6.1, 0, 16.15), face: 0 }, { p: new THREE.Vector3(-4.8, 0, 16.15), face: 0 },
    { p: new THREE.Vector3(5.2, 0, 16.15), face: 0 }, { p: new THREE.Vector3(-1.6, 0, 11.8), face: Math.PI / 2 },
    { p: new THREE.Vector3(-0.4, 0, 11.8), face: -Math.PI / 2 }, { p: new THREE.Vector3(1.4, 0, 9.4), face: Math.PI },
  ].map((s) => ({ ...s, busy: false }));
  const people = {};
  const office = {
    get sitOffset() { return sitOffset; },
    canWander() { return Object.values(people).filter((p) => p.state !== 'sit').length < 2 && !document.body.classList.contains('drawer-open-' + ''); },
    freeSpot() { const f = spots.filter((s) => !s.busy); if (!f.length) return null; const s = f[Math.floor(Math.random() * f.length)]; s.busy = true; return s; },
    // من الكرسي لممر القسم ثم للممر الرئيسي
    routeFromSeat(p) {
      const z = ZONES.find((z) => z.id === p.seat.zone);
      const st = p.standPoint(p.seat);
      const top = z.z1 < -6;
      // الإدارة غرفة زجاج بابها عالجهة الغربية
      if (z.id === 'management') return [st, new THREE.Vector3(14.1, 0, st.z), new THREE.Vector3(14.1, 0, 2.3), new THREE.Vector3(12.4, 0, 2.3), new THREE.Vector3(12.4, 0, 6.1), new THREE.Vector3(-1, 0, 6.1)];
      const aisleX = Math.abs(z.x0 + 0.8 - (-1)) < Math.abs(z.x1 - 0.8 - (-1)) ? z.x0 + 0.8 : z.x1 - 0.8;
      const corZ = top ? -6 : 6.1;
      return [st, new THREE.Vector3(aisleX, 0, st.z), new THREE.Vector3(aisleX, 0, corZ), new THREE.Vector3(-1, 0, corZ)];
    },
    // من الممر لكرسي بغرفة الاجتماعات (الباب عند x=-12.36) — بنلف حوالين الطاولة
    meetingIn(seat) {
      const D = -12.36, sp = seat.position, st = sp.clone().addScaledVector(new THREE.Vector3(Math.sin(seat.rotationY), 0, Math.cos(seat.rotationY)), -0.75);
      const pts = [new THREE.Vector3(D, 0, 6.1), new THREE.Vector3(D, 0, 8.9)];
      if (sp.z < 12) pts.push(new THREE.Vector3(st.x, 0, 8.9));
      else if (sp.z > 13.2) pts.push(new THREE.Vector3(-11.2, 0, 8.9), new THREE.Vector3(-11.2, 0, 16.0), new THREE.Vector3(st.x, 0, 16.0));
      else if (sp.x > -17.9) pts.push(new THREE.Vector3(-11.2, 0, 8.9), new THREE.Vector3(-11.2, 0, st.z));
      else pts.push(new THREE.Vector3(-24.3, 0, 8.9), new THREE.Vector3(-24.3, 0, st.z));
      pts.push(st);
      return pts;
    },
    routeTo(dest) { return [new THREE.Vector3(-1, 0, -6), new THREE.Vector3(-1, 0, 6.1), new THREE.Vector3(-1, 0, 8.4), dest.clone()].filter((v, i, a) => true); },
  };

  // حمّل الموظفات وحدة وحدة (أول وحدة بتعمل retarget للحركات)
  const queue = ids.slice();
  async function next() {
    const id = queue.shift(); if (!id) return;
    try {
      const g = await loader.loadAsync(`${BASE}${id}.gltf`);
      // الموديل مصدَّر ومركزه عند الحوض: ارفعه (جسم + هيكل مع بعض) لحتى الرجلين على الأرض
      g.scene.updateMatrixWorld(true);
      const lift = -new THREE.Box3().setFromObject(g.scene).min.y;
      for (const c of g.scene.children) c.position.y += lift;
      g.scene.updateMatrixWorld(true);
      if (!clips) {
        clips = retarget(srcRoot, animG.animations, g.scene);
        // احسب إزاحة القعدة: الحوض لازم يكون فوق مقعد الكرسي
        const m = new THREE.AnimationMixer(g.scene); const a = m.clipAction(clips.Sitting_Idle_Loop); a.play(); m.setTime(0.01); g.scene.updateMatrixWorld(true);
        const hip = worldP(g.scene.getObjectByName('pelvis'));
        sitOffset = new THREE.Vector3(-hip.x, 0.6 - hip.y, -0.02 - hip.z);
        a.stop(); m.uncacheRoot(g.scene);
        g.scene.traverse((o) => { if (o.isBone) { /* reset */ } });
      }
      const seat = O.seats.find((s) => s.agent?.id === id);
      const p = new Person(id, g, clips, seat, office);
      O.scene.add(p.root);
      people[id] = p;
      onPerson?.(p);
    } catch (e) { console.warn('person failed', id, e); }
    return next();
  }
  O.onFrame.push((dt, t) => { for (const id in people) people[id].update(Math.min(dt, 0.05), t); });
  await next();
  await Promise.all([next(), next(), next()]);
  return people;
}
