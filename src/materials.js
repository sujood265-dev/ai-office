// خامات واقعية مرسومة بالكود (بدون ملفات خارجية): خشب، سجاد، باطون مصقول، قماش، جبس، عشب.
// كل خامة إلها خريطة لون + خريطة نتوءات (bump) عشان الضو يبين الملمس.
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
// ضجيج ناعم (value noise) لطبقات الملمس
function noiseLayer(g, w, h, r, cell, alpha, dark = true) {
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    const v = r();
    g.fillStyle = dark ? `rgba(0,0,0,${v * alpha})` : `rgba(255,255,255,${v * alpha})`;
    g.fillRect(x, y, cell, cell);
  }
}

// ------------------------------------------------------------------ أرضية خشب (باركيه بلوط)
export function woodFloor({ size = 2048, rows = 14, hue = 32, sat = 32, light = 64, seed = 7 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size), g = c.getContext('2d');
  const b = canvas(size, size), gb = b.getContext('2d');
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, size, size);
  const rh = size / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * 600;
    while (x < size) {
      const len = 500 + r() * 520, y = row * rh;
      const l = light + (r() - 0.5) * 9, s = sat + (r() - 0.5) * 8, hh = hue + (r() - 0.5) * 5;
      g.fillStyle = `hsl(${hh},${s}%,${l}%)`; g.fillRect(x, y, len, rh);
      // عروق الخشب
      const lines = 18 + r() * 14;
      for (let i = 0; i < lines; i++) {
        const yy = y + r() * rh, amp = 1 + r() * 3, ph = r() * 10, fr = 0.004 + r() * 0.01;
        g.strokeStyle = `hsla(${hh - 4},${s + 10}%,${l - 14 - r() * 10}%,${0.12 + r() * 0.22})`;
        g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath();
        for (let xx = 0; xx <= len; xx += 12) { const py = yy + Math.sin((xx + ph * 100) * fr) * amp; xx ? g.lineTo(x + xx, py) : g.moveTo(x, py); }
        g.stroke();
      }
      // عقدة خشب أحيانًا
      if (r() < 0.25) {
        const kx = x + r() * len, ky = y + rh * (0.3 + r() * 0.4), kr = 4 + r() * 8;
        const gr = g.createRadialGradient(kx, ky, 0, kx, ky, kr * 2);
        gr.addColorStop(0, `hsla(${hh - 6},${s + 10}%,${l - 30}%,0.55)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(kx, ky, kr * 3, kr, 0, 0, Math.PI * 2); g.fill();
      }
      // فواصل الألواح
      g.fillStyle = 'rgba(60,38,20,0.55)'; g.fillRect(x, y, 2, rh); g.fillRect(x, y, len, 1.5);
      gb.fillStyle = '#2a2a2a'; gb.fillRect(x, y, 3, rh); gb.fillRect(x, y, len, 2.5);
      x += len;
    }
  }
  const map = tex(c), bump = tex(b, { srgb: false });
  return { map, bump };
}

// ------------------------------------------------------------------ سجادة (موكيت) بلون معيّن
export function carpet(color, { size = 512, seed = 3 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, size, size);
  noiseLayer(g, size, size, r, 2, 0.10);
  noiseLayer(g, size, size, r, 2, 0.07, false);
  noiseLayer(g, size, size, r, 8, 0.04);
  const b = canvas(size, size), gb = b.getContext('2d');
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, size, size);
  noiseLayer(gb, size, size, r, 2, 0.5);
  return { map: tex(c), bump: tex(b, { srgb: false }) };
}

// ------------------------------------------------------------------ باطون مصقول (ممرات)
export function concrete({ size = 1024, base = '#cfc9bf', seed = 11 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = r() * size, y = r() * size, rad = 20 + r() * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const d = r() < 0.5;
    gr.addColorStop(0, d ? `rgba(90,80,70,${0.04 + r() * 0.06})` : `rgba(255,255,255,${0.04 + r() * 0.06})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  noiseLayer(g, size, size, r, 2, 0.06);
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(60,55,50,${0.2 + r() * 0.3})`; g.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2); }
  return { map: tex(c) };
}

// ------------------------------------------------------------------ قماش (كراسي وكنب)
export function fabric(color, { size = 256, seed = 5 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`; g.fillRect(0, y, size, 1); }
  for (let x = 0; x < size; x += 2) { g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.04})`; g.fillRect(x, 0, 1, size); }
  noiseLayer(g, size, size, r, 4, 0.05);
  const b = canvas(size, size), gb = b.getContext('2d');
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) { gb.fillStyle = 'rgba(0,0,0,0.35)'; gb.fillRect(0, y, size, 1); }
  return { map: tex(c, { repeat: [3, 3] }), bump: tex(b, { srgb: false, repeat: [3, 3] }) };
}

// ------------------------------------------------------------------ خشب سطح الطاولات
export function woodPanel({ size = 1024, hue = 34, sat = 30, light = 70, seed = 21 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size / 2), g = c.getContext('2d');
  g.fillStyle = `hsl(${hue},${sat}%,${light}%)`; g.fillRect(0, 0, size, size / 2);
  for (let i = 0; i < 90; i++) {
    const yy = r() * size / 2, amp = 2 + r() * 6, fr = 0.002 + r() * 0.006, ph = r() * 100;
    g.strokeStyle = `hsla(${hue - 4},${sat + 8}%,${light - 12 - r() * 12}%,${0.1 + r() * 0.2})`;
    g.lineWidth = 0.6 + r() * 1.8; g.beginPath();
    for (let x = 0; x <= size; x += 10) { const y = yy + Math.sin((x + ph) * fr) * amp; x ? g.lineTo(x, y) : g.moveTo(0, y); }
    g.stroke();
  }
  return { map: tex(c) };
}

// ------------------------------------------------------------------ جبس الحيطان
export function plaster({ size = 512, base = '#f3eee8', seed = 9 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  noiseLayer(g, size, size, r, 3, 0.035);
  noiseLayer(g, size, size, r, 16, 0.025);
  return { map: tex(c, { repeat: [4, 2] }) };
}

// ------------------------------------------------------------------ عشب
export function grass({ size = 512, seed = 13 } = {}) {
  const r = rng(seed);
  const c = canvas(size, size), g = c.getContext('2d');
  g.fillStyle = '#6f9a58'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const x = r() * size, y = r() * size;
    g.strokeStyle = `hsla(${90 + r() * 25},${35 + r() * 20}%,${30 + r() * 25}%,0.6)`;
    g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4); g.stroke();
  }
  return { map: tex(c, { repeat: [80, 80] }) };
}
