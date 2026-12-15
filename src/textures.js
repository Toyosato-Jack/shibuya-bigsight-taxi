// キャンバスで手続き的に生成するテクスチャ群（外部画像アセット不要）
import * as THREE from 'three';
import { FONT } from './config.js';

let ANISO = 4;
export function setAniso(a) { ANISO = a; }

export function rng(seed) {
  let a = seed >>> 0;
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(c, srgb, repeat) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = ANISO;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function heightToNormal(h, w, hh, strength, wrap) {
  const c = canvas(w, hh); const ctx = c.getContext('2d'); const img = ctx.createImageData(w, hh); const d = img.data;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const xl = wrap ? (x - 1 + w) % w : Math.max(0, x - 1), xr = wrap ? (x + 1) % w : Math.min(w - 1, x + 1);
    const yu = wrap ? (y - 1 + hh) % hh : Math.max(0, y - 1), yd = wrap ? (y + 1) % hh : Math.min(hh - 1, y + 1);
    const dx = (h[y * w + xr] - h[y * w + xl]) * strength, dy = (h[yd * w + x] - h[yu * w + x]) * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return c;
}

// ---------------- 道路 ----------------
const ROAD_DEFS = {
  arterial: { W: 14, base: 58, lines: [{ lat: 6.75, w: 0.15, c: 'w' }, { lat: -6.75, w: 0.15, c: 'w' }, { lat: 0.12, w: 0.13, c: 'y' }, { lat: -0.12, w: 0.13, c: 'y' }, { lat: 3.5, w: 0.15, c: 'w', dash: [6, 6] }, { lat: -3.5, w: 0.15, c: 'w', dash: [6, 6] }], tracks: [1.75 - 0.8, 1.75 + 0.8, 5.25 - 0.8, 5.25 + 0.8] },
  bridge:   { W: 14, base: 66, lines: [{ lat: 6.75, w: 0.15, c: 'w' }, { lat: -6.75, w: 0.15, c: 'w' }, { lat: 0.12, w: 0.13, c: 'y' }, { lat: -0.12, w: 0.13, c: 'y' }, { lat: 3.5, w: 0.15, c: 'w', dash: [6, 6] }, { lat: -3.5, w: 0.15, c: 'w', dash: [6, 6] }], tracks: [1.75 - 0.8, 1.75 + 0.8, 5.25 - 0.8, 5.25 + 0.8] },
  narrow:   { W: 6, base: 62, lines: [{ lat: 2.3, w: 0.15, c: 'w' }, { lat: -2.3, w: 0.15, c: 'w' }], green: [2.4, 3.0], tracks: [-0.8, 0.8] },
  ramp:     { W: 9.2, base: 60, lines: [{ lat: 4.4, w: 0.15, c: 'w' }, { lat: -4.4, w: 0.15, c: 'w' }, { lat: 0, w: 0.15, c: 'w', dash: [6, 6] }], tracks: [] },
  plain:    { W: 14, base: 60, lines: [], tracks: [] },
  stub:     { W: 6, base: 60, lines: [{ lat: 2.8, w: 0.15, c: 'w' }, { lat: -2.8, w: 0.15, c: 'w' }], tracks: [] },
};
export const ROAD_TEX_LEN = 24;
const roadCache = {};
export function roadTextures(kind) {
  if (roadCache[kind]) return roadCache[kind];
  const def = ROAD_DEFS[kind];
  const w = 512, h = 1024; const L = ROAD_TEX_LEN;
  const r = rng(kind.length * 977 + 13);
  const col = new Float32Array(w * h * 3), rough = new Float32Array(w * h), height = new Float32Array(w * h);
  const latOf = (x) => (x + 0.5) / w * def.W - def.W / 2;
  const sOf = (y) => (y + 0.5) / h * L;
  // 補修パッチ
  const patches = [];
  for (let i = 0; i < 5; i++) patches.push({ x0: r() * w * 0.8, y0: 40 + r() * (h - 260), ww: 30 + r() * 140, hh: 40 + r() * 180, d: (r() - 0.5) * 14 });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let v = def.base + (r() - 0.5) * 18;
    if (r() < 0.06) v += 25 * r();
    let ro = 0.86 + (r() - 0.5) * 0.12;
    let hv = r() * 0.6;
    for (const p of patches) if (x > p.x0 && x < p.x0 + p.ww && y > p.y0 && y < p.y0 + p.hh) { v += p.d; }
    const lat = latOf(x);
    for (const t of def.tracks) { const d = Math.abs(lat - t); if (d < 0.35) { const k = 1 - d / 0.35; v -= 7 * k; ro -= 0.12 * k; } }
    col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 1.03;
    rough[i] = ro; height[i] = hv;
  }
  // ひび割れ
  for (let k = 0; k < 14; k++) {
    let x = r() * w, y = 60 + r() * (h - 120); const n = 20 + r() * 60; let ang = r() * Math.PI * 2;
    for (let q = 0; q < n; q++) { ang += (r() - 0.5) * 0.9; x += Math.cos(ang) * 2; y += Math.sin(ang) * 2; const xi = x | 0, yi = y | 0; if (xi < 0 || yi < 0 || xi >= w || yi >= h) break; const i = yi * w + xi; col[i * 3] *= 0.6; col[i * 3 + 1] *= 0.6; col[i * 3 + 2] *= 0.6; height[i] -= 0.8; }
  }
  // 路面標示
  for (let y = 0; y < h; y++) {
    const s = sOf(y);
    for (let x = 0; x < w; x++) {
      const lat = latOf(x); const i = y * w + x;
      if (def.green && Math.abs(lat) > def.green[0] && Math.abs(lat) < def.green[1]) { col[i * 3] = 70; col[i * 3 + 1] = 120; col[i * 3 + 2] = 72; rough[i] = 0.7; }
      for (const ln of def.lines) {
        if (Math.abs(lat - ln.lat) < ln.w / 2) {
          if (ln.dash) { const m = s % (ln.dash[0] + ln.dash[1]); if (m > ln.dash[0]) continue; }
          const wear = 0.82 + r() * 0.18;
          if (ln.c === 'w') { col[i * 3] = 225 * wear; col[i * 3 + 1] = 225 * wear; col[i * 3 + 2] = 220 * wear; }
          else { col[i * 3] = 235 * wear; col[i * 3 + 1] = 170 * wear; col[i * 3 + 2] = 40 * wear; }
          rough[i] = 0.55; height[i] += 0.6;
        }
      }
    }
  }
  const c = canvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
  const cr = canvas(w, h), ctxr = cr.getContext('2d'), imgr = ctxr.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = col[i * 3]; img.data[i * 4 + 1] = col[i * 3 + 1]; img.data[i * 4 + 2] = col[i * 3 + 2]; img.data[i * 4 + 3] = 255;
    const g = Math.max(0, Math.min(1, rough[i])) * 255; imgr.data[i * 4] = g; imgr.data[i * 4 + 1] = g; imgr.data[i * 4 + 2] = g; imgr.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); ctxr.putImageData(imgr, 0, 0);
  const n = heightToNormal(height, w, h, 1.2, true);
  const res = { map: tex(c, true, true), roughnessMap: tex(cr, false, true), normalMap: tex(n, false, true), W: def.W, L: L };
  roadCache[kind] = res; return res;
}

// ---------------- 歩道（点字ブロック付き） ----------------
let sidewalkCache = null;
export function sidewalkTextures() {
  if (sidewalkCache) return sidewalkCache;
  const w = 256, h = 256; // 4m x 4m (u: 縁石側 0 → 外側 1)
  const c = canvas(w, h), ctx = c.getContext('2d');
  const r = rng(77);
  const hgt = new Float32Array(w * h);
  ctx.fillStyle = '#9a958c'; ctx.fillRect(0, 0, w, h);
  const tile = 16; // 25cm
  for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile * 2) {
    const off = ((y / tile) % 2) * tile;
    const v = 140 + r() * 40; const tint = r() < 0.15 ? 20 : 0;
    ctx.fillStyle = 'rgb(' + (v + tint) + ',' + (v - 4) + ',' + (v - 12 - tint) + ')';
    ctx.fillRect(x + off + 1, y + 1, tile * 2 - 2, tile - 2);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hgt[y * w + x] = ((x % tile) < 1 || (y % tile) < 1) ? 0 : 1;
  // 点字ブロック（誘導用・黄色）
  const bx = Math.round(0.15 * w), bw = Math.round(0.075 * w);
  ctx.fillStyle = '#e8b925'; ctx.fillRect(bx, 0, bw, h);
  ctx.fillStyle = '#f4ca3a';
  for (let y = 0; y < h; y += 6) { ctx.fillRect(bx + 3, y + 1, 3, 4); ctx.fillRect(bx + bw - 6, y + 1, 3, 4); for (let x = bx; x < bx + bw; x++) hgt[y * w + x] += 0.5; }
  const n = heightToNormal(hgt, w, h, 0.8, true);
  const cr = canvas(w, h), cx = cr.getContext('2d'); cx.fillStyle = '#d8d8d8'; cx.fillRect(0, 0, w, h); cx.fillStyle = '#b0b0b0'; cx.fillRect(bx, 0, bw, h);
  sidewalkCache = { map: tex(c, true, true), normalMap: tex(n, false, true), roughnessMap: tex(cr, false, true) };
  return sidewalkCache;
}

// ---------------- 地面（コンクリート・敷地） ----------------
export function groundTexture(kind) {
  const w = 512, h = 512; const c = canvas(w, h), ctx = c.getContext('2d'); const r = rng(kind === 'park' ? 5 : 9);
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    let v, g, b;
    if (kind === 'park') { const k = r(); v = 55 + k * 30; g = 85 + k * 40; b = 40 + k * 20; }
    else { const k = r(); v = 105 + k * 25; g = v - 2; b = v - 6; }
    img.data[i * 4] = v; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (kind !== 'park') {
    ctx.strokeStyle = 'rgba(60,60,60,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
    for (let k = 0; k < 40; k++) { ctx.fillStyle = 'rgba(40,40,40,' + (0.04 + r() * 0.08) + ')'; ctx.beginPath(); ctx.arc(r() * w, r() * h, 10 + r() * 50, 0, 7); ctx.fill(); }
  } else {
    for (let k = 0; k < 400; k++) { ctx.fillStyle = 'rgba(' + (40 + r() * 50 | 0) + ',' + (80 + r() * 60 | 0) + ',30,0.4)'; ctx.fillRect(r() * w, r() * h, 2, 5); }
  }
  return tex(c, true, true);
}

// ---------------- ビル外壁（8ベイ × 8フロア = 32m × 28.8m） ----------------
export const FACADE_TILE = [32, 28.8];
export function facadeTextures(type, seed) {
  const S = 512, B = 64; // 1ベイ 64px
  const c = canvas(S, S), ctx = c.getContext('2d');
  const cr = canvas(S, S), rx = cr.getContext('2d');
  const ce = canvas(S, S), ex = ce.getContext('2d');
  const r = rng(seed || 1);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  const lit = (x, y, ww, hh, p) => { if (r() < p) { const warm = r() < 0.6; const k = 0.55 + r() * 0.45; ex.fillStyle = warm ? 'rgba(255,' + (190 + r() * 30 | 0) + ',' + (120 + r() * 40 | 0) + ',' + k + ')' : 'rgba(' + (200 + r() * 40 | 0) + ',230,255,' + k + ')'; ex.fillRect(x, y, ww, hh); } };
  const glassGrad = (x, y, ww, hh) => { const g = ctx.createLinearGradient(x, y, x, y + hh); g.addColorStop(0, '#5d7a8f'); g.addColorStop(0.5, '#34495a'); g.addColorStop(1, '#22313d'); ctx.fillStyle = g; ctx.fillRect(x, y, ww, hh); };
  if (type === 0) { // ガラスカーテンウォール
    ctx.fillStyle = '#c8ccd0'; ctx.fillRect(0, 0, S, S); rx.fillStyle = '#777'; rx.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx++) {
      const x = bx * B + 2, y = fy * B + 3, ww = B - 4, hh = B - 12;
      glassGrad(x, y, ww, hh); rx.fillStyle = '#121212'; rx.fillRect(x, y, ww, hh);
      ctx.fillStyle = '#2a3036'; ctx.fillRect(x, y + hh, ww, 9); rx.fillStyle = '#909090'; rx.fillRect(x, y + hh, ww, 9);
      lit(x, y, ww, hh, 0.45);
    }
  } else if (type === 1) { // 事務所ビル（ポツ窓）
    ctx.fillStyle = '#d9d6cf'; ctx.fillRect(0, 0, S, S); rx.fillStyle = '#dcdcdc'; rx.fillRect(0, 0, S, S);
    for (let k = 0; k < 2000; k++) { ctx.fillStyle = 'rgba(0,0,0,' + r() * 0.05 + ')'; ctx.fillRect(r() * S, r() * S, 2, 6); }
    for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx++) {
      const x = bx * B + 10, y = fy * B + 14, ww = B - 20, hh = B - 28;
      ctx.fillStyle = '#8a8d90'; ctx.fillRect(x - 2, y - 2, ww + 4, hh + 4);
      glassGrad(x, y, ww, hh); rx.fillStyle = '#181818'; rx.fillRect(x, y, ww, hh);
      ctx.fillStyle = '#9a9ea2'; ctx.fillRect(x + ww / 2 - 1, y, 2, hh);
      lit(x, y, ww, hh, 0.5);
    }
  } else if (type === 2) { // 横連窓
    ctx.fillStyle = '#ecebe8'; ctx.fillRect(0, 0, S, S); rx.fillStyle = '#b8b8b8'; rx.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 8; fy++) {
      const y = fy * B + 20, hh = 30; glassGrad(4, y, S - 8, hh); rx.fillStyle = '#141414'; rx.fillRect(4, y, S - 8, hh);
      for (let bx = 0; bx < 16; bx++) { ctx.fillStyle = '#c0c4c8'; ctx.fillRect(4 + bx * 32, y, 2, hh); lit(6 + bx * 32, y, 30, hh, 0.45); }
    }
  } else if (type === 3) { // マンション（バルコニー）
    ctx.fillStyle = '#d8cbb4'; ctx.fillRect(0, 0, S, S); rx.fillStyle = '#e0e0e0'; rx.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 8; fy++) {
      const y = fy * B;
      for (let bx = 0; bx < 8; bx++) { const x = bx * B + 6; glassGrad(x, y + 8, B - 12, 38); rx.fillStyle = '#1a1a1a'; rx.fillRect(x, y + 8, B - 12, 38); lit(x, y + 8, B - 12, 38, 0.55); if (r() < 0.4) { ctx.fillStyle = 'rgba(240,240,235,0.9)'; ctx.fillRect(x + 4, y + 10, 10 + r() * 20, 30); } }
      ctx.fillStyle = '#efe9dd'; ctx.fillRect(0, y + 46, S, 14); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, y + 60, S, 4);
      rx.fillStyle = '#c8c8c8'; rx.fillRect(0, y + 46, S, 14);
      for (let bx = 0; bx < 8; bx++) { ctx.fillStyle = '#b9ad98'; ctx.fillRect(bx * B, y + 8, 4, 52); }
    }
  } else if (type === 4) { // 茶色タイル（昭和オフィス）
    ctx.fillStyle = '#7d5a43'; ctx.fillRect(0, 0, S, S); rx.fillStyle = '#d0d0d0'; rx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 8) { const v = r() * 25 - 12; ctx.fillStyle = 'rgb(' + (125 + v) + ',' + (90 + v) + ',' + (67 + v) + ')'; ctx.fillRect(x + ((y / 4) % 2) * 4, y, 7, 3); }
    for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx += 2) {
      const x = bx * B + 12, y = fy * B + 16, ww = B * 2 - 24, hh = B - 30;
      ctx.fillStyle = '#c9c9c9'; ctx.fillRect(x - 3, y - 3, ww + 6, hh + 6); glassGrad(x, y, ww, hh); rx.fillStyle = '#161616'; rx.fillRect(x, y, ww, hh); lit(x, y, ww, hh, 0.5);
    }
  } else { // 5: 暗色ガラス＋縦ルーバー
    ctx.fillStyle = '#3d4248'; ctx.fillRect(0, 0, S, S); rx.fillStyle = '#555'; rx.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 16; bx++) {
      const x = bx * 32 + 3, y = fy * B + 2, ww = 26, hh = B - 6; ctx.fillStyle = '#1d262e'; ctx.fillRect(x, y, ww, hh); rx.fillStyle = '#0c0c0c'; rx.fillRect(x, y, ww, hh); lit(x, y, ww, hh, 0.4);
    }
    for (let bx = 0; bx < 16; bx++) { ctx.fillStyle = '#9aa3ab'; ctx.fillRect(bx * 32, 0, 3, S); rx.fillStyle = '#707070'; rx.fillRect(bx * 32, 0, 3, S); }
  }
  // 角(0,0)付近は屋上用に壁色
  ctx.fillStyle = type === 0 ? '#8d9196' : (type === 4 ? '#7a6a5e' : '#9a978f'); ctx.fillRect(0, 0, 6, 6); ex.fillStyle = '#000'; ex.fillRect(0, 0, 6, 6); rx.fillStyle = '#e0e0e0'; rx.fillRect(0, 0, 6, 6);
  return { map: tex(c, true, true), roughnessMap: tex(cr, false, true), emissiveMap: tex(ce, true, true) };
}

// ---------------- 看板アトラス（ネオン・縦看板） ----------------
export function signboardAtlas() {
  const c = canvas(1024, 512), ctx = c.getContext('2d');
  const words = ['ラーメン', 'カラオケ', '居酒屋', '薬局', '不動産', '歯科', '書店', '焼肉', 'カフェ', 'ホテル', '珈琲', '寿司', '眼科', '英会話', '中華', '牛丼'];
  const cols = ['#d6262d', '#1d5fbf', '#f0b400', '#11905a', '#7b2fbf', '#ffffff', '#e65c00', '#00a0c8'];
  const r = rng(3);
  for (let i = 0; i < 16; i++) {
    const x = (i % 8) * 128, y = Math.floor(i / 8) * 256;
    const bg = cols[i % cols.length]; ctx.fillStyle = bg; ctx.fillRect(x + 6, y + 6, 116, 244);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeRect(x + 10, y + 10, 108, 236);
    ctx.fillStyle = bg === '#ffffff' || bg === '#f0b400' ? '#222' : '#fff';
    const wd = words[i]; const n = wd.length; const fs = Math.min(70, 220 / n);
    ctx.font = 'bold ' + fs + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < n; k++) ctx.fillText(wd[k], x + 64, y + 128 + (k - (n - 1) / 2) * fs * 1.05);
  }
  return tex(c, true, false);
}

// ---------------- 道路標識 ----------------
function blueFill() { return '#1f5fae'; }
function personIcon(ctx, x, y, s, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y - s * 0.9, s * 0.22, 0, 7); ctx.fill();
  ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.lineWidth = s * 0.2;
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.62); ctx.lineTo(x - s * 0.05, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s * 0.05, y); ctx.lineTo(x - s * 0.35, y + s * 0.55); ctx.moveTo(x - s * 0.05, y); ctx.lineTo(x + s * 0.3, y + s * 0.55); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s * 0.02, y - s * 0.5); ctx.lineTo(x - s * 0.35, y - s * 0.15); ctx.moveTo(x - s * 0.02, y - s * 0.5); ctx.lineTo(x + s * 0.32, y - s * 0.2); ctx.stroke();
}
function arrow(ctx, x, y, len, ang, w, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -len / 2 + w * 1.2, w, len - w * 1.2);
  ctx.beginPath(); ctx.moveTo(0, -len / 2 - w * 0.4); ctx.lineTo(w * 1.3, -len / 2 + w * 1.5); ctx.lineTo(-w * 1.3, -len / 2 + w * 1.5); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function diamond(ctx) {
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(128, 4); ctx.lineTo(252, 128); ctx.lineTo(128, 252); ctx.lineTo(4, 128); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(128, 12); ctx.lineTo(244, 128); ctx.lineTo(128, 244); ctx.lineTo(12, 128); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6c500'; ctx.beginPath(); ctx.moveTo(128, 20); ctx.lineTo(236, 128); ctx.lineTo(128, 236); ctx.lineTo(20, 128); ctx.closePath(); ctx.fill();
}
function circleReg(ctx, inner) {
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill();
  ctx.fillStyle = '#d7192a'; ctx.beginPath(); ctx.arc(128, 128, 120, 0, 7); ctx.fill();
  ctx.fillStyle = inner; ctx.beginPath(); ctx.arc(128, 128, 96, 0, 7); ctx.fill();
}
export const SIGN_SHAPES = {};
export function signCanvas(key) {
  const c = canvas(256, 256), ctx = c.getContext('2d');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let shape = 'circle';
  if (key.indexOf('limit') === 0) {
    const v = key.slice(5); circleReg(ctx, '#fff');
    ctx.fillStyle = '#1b46a6'; ctx.font = 'bold 118px Arial, ' + FONT; ctx.save(); ctx.translate(128, 136); ctx.scale(0.82, 1.15); ctx.fillText(v, 0, 0); ctx.restore();
  } else if (key === 'stop') {
    shape = 'tri';
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(4, 20); ctx.lineTo(252, 20); ctx.lineTo(128, 246); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d7192a'; ctx.beginPath(); ctx.moveTo(20, 30); ctx.lineTo(236, 30); ctx.lineTo(128, 228); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 50px ' + FONT; ctx.fillText('止まれ', 128, 88); ctx.font = 'bold 24px Arial'; ctx.fillText('STOP', 128, 128);
  } else if (key === 'noentry') {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill(); ctx.fillStyle = '#d7192a'; ctx.beginPath(); ctx.arc(128, 128, 120, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(40, 108, 176, 40);
  } else if (key === 'noparking' || key === 'nostopping') {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill();
    ctx.fillStyle = '#d7192a'; ctx.beginPath(); ctx.arc(128, 128, 120, 0, 7); ctx.fill();
    ctx.fillStyle = blueFill(); ctx.beginPath(); ctx.arc(128, 128, 96, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(128, 128, 98, 0, 7); ctx.clip(); ctx.strokeStyle = '#d7192a'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(60, 60); ctx.lineTo(196, 196); ctx.stroke(); if (key === 'nostopping') { ctx.beginPath(); ctx.moveTo(196, 60); ctx.lineTo(60, 196); ctx.stroke(); } ctx.restore();
  } else if (key === 'noturn') {
    circleReg(ctx, blueFill());
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(128, 115, 32, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.moveTo(96, 115); ctx.lineTo(96, 175); ctx.stroke(); ctx.beginPath(); ctx.moveTo(160, 115); ctx.lineTo(160, 160); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(140, 158); ctx.lineTo(180, 158); ctx.lineTo(160, 185); ctx.fill();
    ctx.strokeStyle = '#d7192a'; ctx.lineWidth = 18; ctx.beginPath(); ctx.moveTo(62, 62); ctx.lineTo(194, 194); ctx.stroke();
  } else if (key === 'straight' || key === 'leftturn' || key === 'rightturn' || key === 'straightleft') {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill(); ctx.fillStyle = blueFill(); ctx.beginPath(); ctx.arc(128, 128, 120, 0, 7); ctx.fill();
    if (key === 'straight' || key === 'straightleft') arrow(ctx, 128, 128, 150, 0, 26, '#fff');
    if (key === 'leftturn' || key === 'straightleft') { ctx.fillStyle = '#fff'; ctx.fillRect(115, 128, 26, 70); arrow(ctx, 95, 128, 80, -Math.PI / 2, 26, '#fff'); }
    if (key === 'rightturn') { ctx.fillStyle = '#fff'; ctx.fillRect(115, 128, 26, 70); arrow(ctx, 161, 128, 80, Math.PI / 2, 26, '#fff'); }
  } else if (key === 'crosswalk') {
    shape = 'square';
    ctx.fillStyle = '#fff'; ctx.fillRect(4, 4, 248, 248); ctx.fillStyle = blueFill(); ctx.fillRect(12, 12, 232, 232);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(128, 30); ctx.lineTo(228, 214); ctx.lineTo(28, 214); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#111'; for (let i = 0; i < 5; i++) ctx.fillRect(62 + i * 28, 196, 16, 10);
    personIcon(ctx, 128, 150, 52, '#111');
  } else if (key === 'school') {
    shape = 'diamond'; diamond(ctx); personIcon(ctx, 105, 138, 44, '#111'); personIcon(ctx, 155, 148, 34, '#111');
  } else if (key === 'signal_ahead') {
    shape = 'diamond'; diamond(ctx); ctx.fillStyle = '#111'; ctx.fillRect(66, 100, 124, 56);
    ctx.fillStyle = '#2fa86b'; ctx.beginPath(); ctx.arc(90, 128, 16, 0, 7); ctx.fill(); ctx.fillStyle = '#f2c200'; ctx.beginPath(); ctx.arc(128, 128, 16, 0, 7); ctx.fill(); ctx.fillStyle = '#e33'; ctx.beginPath(); ctx.arc(166, 128, 16, 0, 7); ctx.fill();
  } else if (key === 'wind') {
    shape = 'diamond'; diamond(ctx); ctx.fillStyle = '#111'; ctx.fillRect(70, 80, 8, 110); ctx.beginPath(); ctx.moveTo(78, 84); ctx.lineTo(180, 100); ctx.lineTo(180, 122); ctx.lineTo(78, 132); ctx.closePath(); ctx.fill();
  } else if (key === 'curve_right' || key === 'curve_left') {
    shape = 'diamond'; diamond(ctx); ctx.save(); if (key === 'curve_left') { ctx.translate(256, 0); ctx.scale(-1, 1); }
    ctx.strokeStyle = '#111'; ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(110, 200); ctx.lineTo(110, 130); ctx.quadraticCurveTo(110, 90, 150, 90); ctx.stroke();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(150, 62); ctx.lineTo(188, 90); ctx.lineTo(150, 118); ctx.fill(); ctx.restore();
  } else if (key === 'slope') {
    shape = 'diamond'; diamond(ctx); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.moveTo(60, 170); ctx.lineTo(196, 170); ctx.lineTo(196, 100); ctx.closePath(); ctx.fill(); ctx.font = 'bold 40px Arial'; ctx.fillText('6%', 110, 120);
  } else if (key === 'oneway') {
    shape = 'rect';
    ctx.fillStyle = '#fff'; ctx.fillRect(4, 64, 248, 128); ctx.fillStyle = blueFill(); ctx.fillRect(10, 70, 236, 116);
    arrow(ctx, 128, 128, 210, Math.PI / 2, 30, '#fff'); ctx.fillStyle = blueFill(); ctx.font = 'bold 30px ' + FONT; ctx.fillText('一方通行', 118, 130);
  } else if (key.indexOf('aux_') === 0) {
    shape = 'rect';
    const txt = { aux_koko: 'ここから', aux_time: '8 - 20', aux_school: '通学路', aux_zone: 'ゾーン30', aux_except: '自転車を除く', aux_kokomade: 'ここまで' }[key] || '';
    ctx.fillStyle = '#fff'; ctx.fillRect(8, 78, 240, 100); ctx.strokeStyle = '#1b46a6'; ctx.lineWidth = 6; ctx.strokeRect(14, 84, 228, 88);
    ctx.fillStyle = '#1b46a6'; ctx.font = 'bold 50px ' + FONT; ctx.fillText(txt, 128, 130);
  }
  SIGN_SHAPES[key] = shape;
  return c;
}
export function signBackCanvas(front) {
  const c = canvas(256, 256), ctx = c.getContext('2d');
  ctx.drawImage(front, 0, 0); ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#9aa0a6'; ctx.fillRect(0, 0, 256, 256);
  return c;
}

// 方面案内標識（青地・白文字）
export function guideCanvas(g) {
  const c = canvas(1024, 512), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1024, 512); ctx.fillStyle = '#1550a0'; ctx.fillRect(10, 10, 1004, 492);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(22, 22, 980, 468);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  const items = g.items; // [{dir: 'up'|'left'|'right', ja, en}]
  const pos = { left: [190, 300], up: [512, 160], right: [834, 300] };
  // 交差点の図（太線）
  ctx.lineWidth = 34; ctx.strokeStyle = '#fff'; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(512, 470); ctx.lineTo(512, 300); ctx.stroke();
  for (const it of items) {
    if (it.dir === 'up') { arrow(ctx, 512, 260, 120, 0, 34, '#fff'); }
    if (it.dir === 'left') { ctx.beginPath(); ctx.moveTo(512, 320); ctx.lineTo(420, 320); ctx.stroke(); arrow(ctx, 400, 320, 60, -Math.PI / 2, 34, '#fff'); }
    if (it.dir === 'right') { ctx.beginPath(); ctx.moveTo(512, 320); ctx.lineTo(604, 320); ctx.stroke(); arrow(ctx, 624, 320, 60, Math.PI / 2, 34, '#fff'); }
    const p = pos[it.dir];
    ctx.font = 'bold 70px ' + FONT; ctx.fillText(it.ja, p[0], it.dir === 'up' ? 80 : p[1] - 20);
    ctx.font = 'bold 34px Arial'; ctx.fillText(it.en, p[0], it.dir === 'up' ? 135 : p[1] + 45);
    if (it.route) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(it.dir === 'up' ? 700 : p[0], it.dir === 'up' ? 100 : p[1] + 110, 34, 0, 7); ctx.fill(); ctx.fillStyle = '#1550a0'; ctx.font = 'bold 38px Arial'; ctx.fillText(it.route, it.dir === 'up' ? 700 : p[0], it.dir === 'up' ? 102 : p[1] + 112); ctx.fillStyle = '#fff'; }
  }
  if (g.title) { ctx.font = 'bold 38px ' + FONT; ctx.fillText(g.title, 512, 440); }
  return c;
}

// 交差点名標識（青地白文字の小板）
export function nameplateCanvas(ja, en) {
  const c = canvas(512, 128), ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 512, 128); ctx.fillStyle = '#1550a0'; ctx.fillRect(6, 6, 500, 116);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px ' + FONT; ctx.fillText(ja, 256, 50); ctx.font = 'bold 26px Arial'; ctx.fillText(en, 256, 100);
  return c;
}

// ---------------- 路面標示 ----------------
export function decalCanvas(key) {
  let c;
  if (key === 'zebra') { // 横断歩道 1本=0.45m x 4m（Uが道路横断方向、全幅分をリピート）
    c = canvas(64, 256); const ctx = c.getContext('2d'); ctx.clearRect(0, 0, 64, 256); ctx.fillStyle = 'rgba(235,235,230,1)'; ctx.fillRect(0, 0, 32, 256);
  } else if (key === 'tomare') {
    c = canvas(256, 512); const ctx = c.getContext('2d'); ctx.fillStyle = 'rgba(240,240,235,1)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(128, 256); ctx.scale(1, 2.6); ctx.font = 'bold 66px ' + FONT; ctx.fillText('止', 0, -58); ctx.fillText('ま', 0, 0); ctx.fillText('れ', 0, 58); ctx.restore();
  } else if (key.indexOf('num') === 0) {
    c = canvas(256, 512); const ctx = c.getContext('2d'); ctx.fillStyle = 'rgba(240,240,235,1)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(128, 256); ctx.scale(1, 2.8); ctx.font = 'bold 130px Arial'; ctx.fillText(key.slice(3), 0, 0); ctx.restore();
  } else if (key === 'diamond') {
    c = canvas(128, 512); const ctx = c.getContext('2d'); ctx.strokeStyle = 'rgba(240,240,235,1)'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(64, 10); ctx.lineTo(118, 256); ctx.lineTo(64, 502); ctx.lineTo(10, 256); ctx.closePath(); ctx.stroke();
  } else if (key === 'arrowS' || key === 'arrowL' || key === 'arrowR' || key === 'arrowSL') {
    c = canvas(128, 512); const ctx = c.getContext('2d'); const W = 'rgba(240,240,235,1)';
    ctx.fillStyle = W; ctx.fillRect(56, 200, 16, 300);
    if (key === 'arrowS' || key === 'arrowSL') { ctx.beginPath(); ctx.moveTo(64, 20); ctx.lineTo(100, 200); ctx.lineTo(28, 200); ctx.fill(); }
    if (key === 'arrowL' || key === 'arrowSL') { ctx.fillRect(20, 250, 44, 14); ctx.beginPath(); ctx.moveTo(4, 180); ctx.lineTo(30, 300); ctx.lineTo(10, 300); ctx.fill(); }
    if (key === 'arrowR') { ctx.fillRect(64, 250, 44, 14); ctx.beginPath(); ctx.moveTo(124, 180); ctx.lineTo(98, 300); ctx.lineTo(118, 300); ctx.fill(); ctx.beginPath(); ctx.moveTo(64, 20); ctx.lineTo(100, 200); ctx.lineTo(28, 200); ctx.fill(); }
  } else if (key === 'school') {
    c = canvas(256, 1024); const ctx = c.getContext('2d'); ctx.fillStyle = 'rgba(200,60,50,0.85)'; ctx.fillRect(8, 8, 240, 1008);
    ctx.fillStyle = 'rgba(245,245,240,1)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.save(); ctx.translate(128, 512); ctx.scale(1, 2.0);
    const t = 'スクールゾーン'; for (let i = 0; i < t.length; i++) ctx.fillText(t[i], 0, (i - 3) * 64); ctx.restore();
    ctx.font = 'bold 76px ' + FONT;
    // 再描画（フォント設定後）
    ctx.clearRect(0, 0, 256, 1024); ctx.fillStyle = 'rgba(200,60,50,0.85)'; ctx.fillRect(8, 8, 240, 1008); ctx.fillStyle = 'rgba(245,245,240,1)'; ctx.save(); ctx.translate(128, 512); ctx.scale(1, 1.8); ctx.font = 'bold 70px ' + FONT;
    for (let i = 0; i < t.length; i++) ctx.fillText(t[i], 0, (i - 3) * 70); ctx.restore();
  } else if (key === 'scramble') {
    c = canvas(1024, 1024); const ctx = c.getContext('2d'); // 44m x 44m
    const m = 1024 / 44; ctx.fillStyle = 'rgba(235,235,230,1)';
    const bars = (x0, y0, x1, y1, w) => { // 線分に沿って垂直なしま
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; const n = Math.floor(L / 0.9);
      for (let i = 0; i < n; i++) { const cx = x0 + ux * (i * 0.9 + 0.45), cy = y0 + uy * (i * 0.9 + 0.45); ctx.save(); ctx.translate(cx * m, cy * m); ctx.rotate(Math.atan2(uy, ux)); ctx.fillRect(-0.225 * m, -w / 2 * m, 0.45 * m, w * m); ctx.restore(); }
    };
    bars(10, 7, 34, 7, 5); bars(10, 37, 34, 37, 5); bars(7, 10, 7, 34, 5); bars(37, 10, 37, 34, 5);
    bars(10, 10, 34, 34, 4); bars(34, 10, 10, 34, 4);
  } else { c = canvas(16, 16); }
  return c;
}

// 鉄骨トラス（東京タワー・レインボーブリッジ用）
export function latticeCanvas(n) {
  const c = canvas(256, 256), ctx = c.getContext('2d'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 9;
  ctx.strokeRect(0, 0, 256, 256);
  for (let i = 0; i < (n || 2); i++) { const y0 = i * 256 / (n || 2), y1 = (i + 1) * 256 / (n || 2); ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(256, y1); ctx.moveTo(256, y0); ctx.lineTo(0, y1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, y1); ctx.lineTo(256, y1); ctx.stroke(); }
  ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(4, 256); ctx.moveTo(252, 0); ctx.lineTo(252, 256); ctx.stroke();
  return c;
}

// 水面ノーマルマップ
export function waterNormal() {
  const w = 256; const h = new Float32Array(w * w); const r = rng(42);
  const waves = []; for (let i = 0; i < 24; i++) waves.push({ kx: Math.round((r() - 0.5) * 16), ky: Math.round((r() - 0.5) * 16), a: r() * 0.5 + 0.2, p: r() * 6.28 });
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { let v = 0; for (const q of waves) v += Math.sin((q.kx * x + q.ky * y) / w * Math.PI * 2 + q.p) * q.a / (1 + Math.hypot(q.kx, q.ky) * 0.15); h[y * w + x] = v; }
  return tex(heightToNormal(h, w, w, 3.0, true), false, true);
}

// 渋谷の大型ビジョン（アニメーション）
export function makeScreen(seed) {
  const c = canvas(512, 288), ctx = c.getContext('2d'); const t = tex(c, true, false);
  const r = rng(seed);
  const msgs = [['交通安全', 'ゆずりあう心'], ['SLOW DOWN', 'スピード落として'], ['TOKYO', 'BIG SIGHT'], ['シートベルト', '全席着用'], ['歩行者優先', 'ハンドルに思いやり']];
  const hue0 = r() * 360;
  function draw(time) {
    const k = Math.floor(time / 4) % msgs.length; const ph = (time % 4) / 4;
    const hue = (hue0 + time * 20) % 360;
    const g = ctx.createLinearGradient(0, 0, 512, 288); g.addColorStop(0, 'hsl(' + hue + ',80%,45%)'); g.addColorStop(1, 'hsl(' + ((hue + 80) % 360) + ',85%,25%)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 288);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = 'hsla(' + ((hue + i * 50) % 360) + ',90%,70%,0.35)'; ctx.beginPath(); ctx.arc(256 + Math.sin(time * 0.7 + i) * 220, 144 + Math.cos(time * 0.9 + i * 2) * 110, 40 + i * 10, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const a = Math.min(1, ph * 5) * Math.min(1, (1 - ph) * 5); ctx.globalAlpha = a;
    ctx.font = 'bold 80px ' + FONT; ctx.fillText(msgs[k][0], 256, 120); ctx.font = 'bold 40px ' + FONT; ctx.fillText(msgs[k][1], 256, 210); ctx.globalAlpha = 1;
    t.needsUpdate = true;
  }
  draw(0);
  return { texture: t, draw: draw };
}
