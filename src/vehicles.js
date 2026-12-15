// 車両モデル（プリミティブから構築）：JPN TAXI風タクシー・パトカー・一般車・バス・トラック
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvas, tex } from './textures.js';
import { FONT } from './config.js';

const cache = {};
function rbox(w, h, d, r) { const k = 'rb' + [w, h, d, r].join('_'); return cache[k] || (cache[k] = new RoundedBoxGeometry(w, h, d, 3, r)); }
const M = {};
function glassMat() { return M.glass || (M.glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1116, metalness: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 })); }
function tireMat() { return M.tire || (M.tire = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.92 })); }
function rimMat() { return M.rim || (M.rim = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.95, roughness: 0.25 })); }
function blackMat() { return M.black || (M.black = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.55, metalness: 0.2 })); }
function chromeMat() { return M.chrome || (M.chrome = new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.12 })); }
export function paint(color, opts) {
  return new THREE.MeshPhysicalMaterial(Object.assign({ color: color, metalness: 0.45, roughness: 0.32, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.2 }, opts || {}));
}
function plateTex(green) {
  const k = 'plate' + green; if (cache[k]) return cache[k];
  const c = canvas(256, 128), x = c.getContext('2d');
  x.fillStyle = green ? '#1e6b3a' : '#f4f4ee'; x.fillRect(0, 0, 256, 128); x.strokeStyle = green ? '#fff' : '#2a6a3a'; x.lineWidth = 4; x.strokeRect(4, 4, 248, 120);
  x.fillStyle = green ? '#fff' : '#1e5a30'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'bold 30px ' + FONT; x.fillText(green ? '品川 500' : '練馬 300', 128, 34); x.font = 'bold 22px ' + FONT; x.fillText(green ? 'あ' : 'さ', 30, 86);
  x.font = 'bold 64px Arial'; x.fillText(green ? '12-34' : '56-78', 140, 86);
  return cache[k] = tex(c, true);
}
function textTex(txt, bg, fg, w, h, size) {
  const c = canvas(w, h), x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold ' + size + 'px ' + FONT; x.fillText(txt, w / 2, h / 2); return tex(c, true);
}

function wheel(r, w) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(cache['tire' + r] || (cache['tire' + r] = new THREE.CylinderGeometry(r, r, w, 24).rotateZ(Math.PI / 2)), tireMat());
  const rim = new THREE.Mesh(cache['rim' + r] || (cache['rim' + r] = new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.02, 16).rotateZ(Math.PI / 2)), rimMat());
  const spoke = new THREE.Mesh(cache['sp' + r] || (cache['sp' + r] = new THREE.BoxGeometry(w + 0.03, r * 1.2, r * 0.18)), rimMat());
  const spoke2 = spoke.clone(); spoke2.rotation.x = Math.PI / 2;
  g.add(tire, rim, spoke, spoke2); g.traverse(o => { o.castShadow = true; });
  return g;
}

// ---------------- タクシー（JPN TAXI風・深藍） ----------------
export function buildTaxi() {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const bodyMat = paint(0x1a2242, { metalness: 0.55, roughness: 0.28 });
  const lower = new THREE.Mesh(rbox(1.72, 0.78, 4.4, 0.2), bodyMat); lower.position.set(0, 0.74, 0); body.add(lower);
  const hood = new THREE.Mesh(rbox(1.66, 0.2, 1.0, 0.09), bodyMat); hood.position.set(0, 1.12, 1.55); hood.rotation.x = 0.12; body.add(hood);
  const cabin = new THREE.Mesh(rbox(1.6, 0.72, 2.75, 0.16), glassMat()); cabin.position.set(0, 1.45, -0.35); body.add(cabin);
  const roof = new THREE.Mesh(rbox(1.56, 0.08, 2.45, 0.04), bodyMat); roof.position.set(0, 1.82, -0.42); body.add(roof);
  // ピラー
  for (const sx of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.1), bodyMat); a.position.set(sx * 0.77, 1.45, 0.98); a.rotation.x = -0.35; body.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.1), bodyMat); b.position.set(sx * 0.795, 1.45, -0.2); body.add(b);
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.16), bodyMat); c.position.set(sx * 0.795, 1.45, -1.62); body.add(c);
    // ドアの文字
    const dm = new THREE.MeshStandardMaterial({ map: textTex('交通安全タクシー', null, '#e9d9a0', 512, 64, 44), transparent: true, roughness: 0.3 });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.2), dm); d.position.set(sx * 0.865, 0.85, -0.3); d.rotation.y = sx * Math.PI / 2; body.add(d);
    // ドアミラー
    const mi = new THREE.Mesh(rbox(0.1, 0.12, 0.18, 0.03), bodyMat); mi.position.set(sx * 0.92, 1.2, 0.9); body.add(mi);
    // サイドのモール
    const ml = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 3.6), chromeMat()); ml.position.set(sx * 0.865, 1.06, -0.1); body.add(ml);
  }
  // グリル・バンパー
  const grill = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 0.05), blackMat()); grill.position.set(0, 0.78, 2.2); body.add(grill);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.03, 0.06), chromeMat()); gl.position.set(0, 0.9, 2.21); body.add(gl);
  const bumpF = new THREE.Mesh(rbox(1.74, 0.22, 0.25, 0.08), blackMat()); bumpF.position.set(0, 0.45, 2.12); body.add(bumpF);
  const bumpR = new THREE.Mesh(rbox(1.74, 0.22, 0.25, 0.08), blackMat()); bumpR.position.set(0, 0.45, -2.12); body.add(bumpR);
  // ライト
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 0.2, roughness: 0.1 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a10, emissiveIntensity: 0.4, roughness: 0.2 });
  const turnF = new THREE.MeshStandardMaterial({ color: 0x664400, emissive: 0xff9900, emissiveIntensity: 0 });
  const turnR = turnF.clone(); const turnFL = turnF.clone(), turnRL = turnF.clone();
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16).rotateX(Math.PI / 2), head); h.position.set(sx * 0.62, 0.92, 2.21); body.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.05), tail); t.position.set(sx * 0.8, 1.15, -2.2); body.add(t);
    const tf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.05), sx > 0 ? turnFL : turnF); tf.position.set(sx * 0.62, 0.78, 2.21); body.add(tf);
    const tr = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.05), sx > 0 ? turnRL : turnR); tr.position.set(sx * 0.8, 0.87, -2.2); body.add(tr);
  }
  // ナンバー（緑ナンバー）
  const plm = new THREE.MeshStandardMaterial({ map: plateTex(true), roughness: 0.4 });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), plm); pf.position.set(0, 0.5, 2.255); body.add(pf);
  const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), plm); pr.position.set(0, 0.86, -2.205); pr.rotation.y = Math.PI; body.add(pr);
  // 行灯
  const andonTex = textTex('TAXI', '#ffd34a', '#1a2242', 256, 96, 70);
  const andon = new THREE.MeshStandardMaterial({ map: andonTex, emissive: 0xffffff, emissiveMap: andonTex, emissiveIntensity: 0.6, roughness: 0.3 });
  const an = new THREE.Mesh(rbox(0.52, 0.2, 0.22, 0.05), andon); an.position.set(0, 1.97, -0.1); body.add(an);
  // 賃走表示
  const meterTex = textTex('賃走', '#111', '#3dff6a', 128, 64, 44);
  const mm = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: meterTex, emissiveIntensity: 1.5 });
  const meter = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.14), mm); meter.position.set(-0.45, 1.24, 1.03); meter.rotation.x = -0.35; body.add(meter);
  // 室内（運転席視点用）
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 0.5), new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.8 })); dash.position.set(0, 1.1, 0.75); body.add(dash);
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 24), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 })); sw.position.set(0.38, 1.2, 0.48); sw.rotation.x = -0.5; body.add(sw);
  const seatM = new THREE.MeshStandardMaterial({ color: 0x2b2b30, roughness: 0.9 });
  for (const sx of [-0.4, 0.4]) { const s = new THREE.Mesh(rbox(0.5, 0.9, 0.18, 0.06), seatM); s.position.set(sx, 1.25, -0.25); body.add(s); }
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // 車輪
  const wheels = [];
  for (const [x, z, front] of [[-0.74, 1.4, true], [0.74, 1.4, true], [-0.74, -1.35, false], [0.74, -1.35, false]]) {
    const piv = new THREE.Group(); piv.position.set(x, 0.33, z); const wh = wheel(0.33, 0.22); piv.add(wh); root.add(piv); wheels.push({ piv: piv, wh: wh, front: front });
  }
  // ヘッドライト（スポットライト：夜間）
  const spot = new THREE.SpotLight(0xfff2dd, 0, 90, 0.55, 0.5, 1.4); spot.position.set(0, 0.9, 2.0); spot.target.position.set(0, 0, 22); root.add(spot); root.add(spot.target);
  return { root: root, body: body, wheels: wheels, mats: { head: head, tail: tail, turnL: [turnFL, turnRL], turnR: [turnF, turnR], andon: andon, paint: bodyMat }, spot: spot, len: 4.4, wid: 1.72 };
}

// ---------------- パトカー ----------------
export function buildPolice() {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const black = paint(0x070707, { metalness: 0.5, roughness: 0.25 }); const white = paint(0xf4f4f2, { metalness: 0.3, roughness: 0.3 });
  const lower = new THREE.Mesh(rbox(1.8, 0.66, 4.9, 0.18), black); lower.position.y = 0.66; body.add(lower);
  for (const sx of [-1, 1]) { const door = new THREE.Mesh(rbox(0.06, 0.5, 2.3, 0.02), white); door.position.set(sx * 0.885, 0.72, -0.15); body.add(door);
    const dm = new THREE.MeshStandardMaterial({ map: textTex('警視庁', null, '#111111', 256, 96, 70), transparent: true }); const d = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.32), dm); d.position.set(sx * 0.92, 0.75, 0.1); d.rotation.y = sx * Math.PI / 2; body.add(d); }
  const cabin = new THREE.Mesh(rbox(1.62, 0.58, 2.4, 0.14), glassMat()); cabin.position.set(0, 1.22, -0.3); body.add(cabin);
  const roof = new THREE.Mesh(rbox(1.52, 0.08, 1.9, 0.04), white); roof.position.set(0, 1.52, -0.35); body.add(roof);
  for (const sx of [-1, 1]) for (const z of [0.85, -0.3, -1.45]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.12), white); p.position.set(sx * 0.79, 1.22, z); body.add(p); }
  // 赤色灯（ライトバー）
  const redA = new THREE.MeshStandardMaterial({ color: 0x440000, emissive: 0xff0a00, emissiveIntensity: 0 }), redB = redA.clone();
  const bar = new THREE.Mesh(rbox(1.3, 0.16, 0.34, 0.05), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 })); bar.position.set(0, 1.64, -0.2); body.add(bar);
  const la = new THREE.Mesh(rbox(0.56, 0.17, 0.33, 0.05), redA); la.position.set(-0.36, 1.66, -0.2); body.add(la);
  const lb = new THREE.Mesh(rbox(0.56, 0.17, 0.33, 0.05), redB); lb.position.set(0.36, 1.66, -0.2); body.add(lb);
  const head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 2, roughness: 0.1 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a10, emissiveIntensity: 1 });
  for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.05), head); h.position.set(sx * 0.6, 0.85, 2.45); body.add(h); const t = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.05), tail); t.position.set(sx * 0.6, 0.88, -2.45); body.add(t); }
  const pm = new THREE.MeshStandardMaterial({ map: plateTex(false) }); const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), pm); pf.position.set(0, 0.5, 2.46); body.add(pf);
  const bumper = new THREE.Mesh(rbox(1.82, 0.2, 0.3, 0.08), blackMat()); bumper.position.set(0, 0.42, 2.38); body.add(bumper);
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  const wheels = [];
  for (const [x, z] of [[-0.78, 1.5], [0.78, 1.5], [-0.78, -1.5], [0.78, -1.5]]) { const piv = new THREE.Group(); piv.position.set(x, 0.33, z); const wh = wheel(0.33, 0.22); piv.add(wh); root.add(piv); wheels.push({ piv: piv, wh: wh }); }
  const lA = new THREE.PointLight(0xff1000, 0, 30, 2), lB = new THREE.PointLight(0xff1000, 0, 30, 2); lA.position.set(-0.5, 2.0, -0.2); lB.position.set(0.5, 2.0, -0.2); root.add(lA, lB);
  return { root: root, body: body, wheels: wheels, red: [redA, redB], lights: [lA, lB], len: 4.9, wid: 1.8 };
}

// ---------------- 一般車 ----------------
const NPC_TYPES = [
  { k: 'sedan', w: 1.75, l: 4.6, h: 1.45, cab: [1.55, 0.5, 2.3, -0.2], low: 0.68, p: 0.32 },
  { k: 'kei', w: 1.48, l: 3.4, h: 1.7, cab: [1.4, 0.72, 2.2, -0.35], low: 0.72, p: 0.16 },
  { k: 'minivan', w: 1.75, l: 4.7, h: 1.85, cab: [1.65, 0.74, 3.4, -0.45], low: 0.78, p: 0.18 },
  { k: 'taxi', w: 1.7, l: 4.4, h: 1.75, cab: [1.58, 0.68, 2.7, -0.35], low: 0.76, p: 0.14 },
  { k: 'truck', w: 1.9, l: 6.2, h: 2.9, p: 0.12 },
  { k: 'bus', w: 2.45, l: 10.5, h: 3.1, p: 0.08 },
];
const NPC_COLORS = [0xf4f4f4, 0x111111, 0x8c9096, 0xbfc3c8, 0x2c3e6b, 0x7a1d1d, 0x3d4a3a, 0xe8e2d0, 0x4a5d73];
const TAXI_COLORS = [0xf2c418, 0x1f6e3d, 0x111111, 0xf2f2f2, 0xd94c1a];
const npcMats = {};
function npcPaint(c) { return npcMats[c] || (npcMats[c] = paint(c)); }
const lightMats = {};
function npcLights() { return lightMats.l || (lightMats.l = { head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.3 }), tail: new THREE.MeshStandardMaterial({ color: 0x440000, emissive: 0xff1508, emissiveIntensity: 0.6 }) }); }
export function setNPCNight(mode) { const l = npcLights(); l.head.emissiveIntensity = mode === 'night' ? 6 : mode === 'evening' ? 3 : 0.3; l.tail.emissiveIntensity = mode === 'night' ? 3 : mode === 'evening' ? 2 : 0.6; }

function wheelsMerged(r, w, pos) {
  const k = 'wm' + r + '_' + pos.map(p => p.join(',')).join(';');
  if (cache[k]) return cache[k];
  const t = [], rm = [];
  for (const p of pos) { t.push(new THREE.CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2).translate(p[0], r, p[1])); rm.push(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.02, 12).rotateZ(Math.PI / 2).translate(p[0], r, p[1])); }
  return cache[k] = { tire: mergeGeometries(t), rim: mergeGeometries(rm) };
}

export function pickNPCType(rnd) { let a = rnd(), acc = 0; for (const t of NPC_TYPES) { acc += t.p; if (a < acc) return t; } return NPC_TYPES[0]; }
export function buildNPC(type, rnd) {
  const root = new THREE.Group();
  const L = npcLights();
  let color = type.k === 'taxi' ? TAXI_COLORS[Math.floor(rnd() * TAXI_COLORS.length)] : NPC_COLORS[Math.floor(rnd() * NPC_COLORS.length)];
  const pm = npcPaint(color);
  const meshes = [];
  if (type.k === 'truck') {
    const cabM = npcPaint(0xf0f0f0);
    const cab = new THREE.Mesh(rbox(1.9, 2.0, 1.7, 0.12), cabM); cab.position.set(0, 1.35, 2.2); meshes.push(cab);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.8, 0.05), glassMat()); ws.position.set(0, 1.85, 3.06); meshes.push(ws);
    const boxM = npcPaint(rnd() < 0.5 ? 0xdcdcdc : 0x8faac8);
    const bx = new THREE.Mesh(rbox(2.0, 2.3, 4.3, 0.05), boxM); bx.position.set(0, 1.75, -0.8); meshes.push(bx);
    const ch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 6), blackMat()); ch.position.set(0, 0.55, 0); meshes.push(ch);
    const wm = wheelsMerged(0.42, 0.3, [[-0.85, 2.2], [0.85, 2.2], [-0.85, -1.6], [0.85, -1.6], [-0.85, -2.5], [0.85, -2.5]]);
    meshes.push(new THREE.Mesh(wm.tire, tireMat()), new THREE.Mesh(wm.rim, rimMat()));
    const h = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.05), L.head); h.position.set(0, 0.8, 3.08); meshes.push(h);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.05), L.tail); tl.position.set(0, 0.7, -2.98); meshes.push(tl);
  } else if (type.k === 'bus') {
    const bm = npcPaint(0xf2f2ee);
    const b = new THREE.Mesh(rbox(2.45, 2.7, 10.5, 0.25), bm); b.position.set(0, 1.75, 0); meshes.push(b);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.47, 0.35, 10.3), npcPaint(0x1f8a4c)); stripe.position.set(0, 0.95, 0); meshes.push(stripe);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.95, 9.4), glassMat()); win.position.set(0, 2.25, -0.2); meshes.push(win);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 0.05), glassMat()); ws.position.set(0, 2.05, 5.26); meshes.push(ws);
    const dc = canvas(256, 64), dx = dc.getContext('2d'); dx.fillStyle = '#000'; dx.fillRect(0, 0, 256, 64); dx.fillStyle = '#ffb300'; dx.font = 'bold 40px ' + FONT; dx.textAlign = 'center'; dx.textBaseline = 'middle'; dx.fillText('都01 新橋駅前', 128, 34);
    const dm = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: tex(dc, true), emissiveIntensity: 1.5 }); const d = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.4), dm); d.position.set(0, 2.85, 5.27); meshes.push(d);
    const wm = wheelsMerged(0.5, 0.32, [[-1.05, 3.4], [1.05, 3.4], [-1.05, -2.8], [1.05, -2.8]]);
    meshes.push(new THREE.Mesh(wm.tire, tireMat()), new THREE.Mesh(wm.rim, rimMat()));
    const h = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.05), L.head); h.position.set(0, 0.85, 5.27); meshes.push(h);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.05), L.tail); tl.position.set(0, 1.0, -5.27); meshes.push(tl);
  } else {
    const lowH = type.low; const lowY = 0.32 + lowH / 2;
    const low = new THREE.Mesh(rbox(type.w, lowH, type.l, 0.18), pm); low.position.y = lowY; meshes.push(low);
    const c = type.cab; const cab = new THREE.Mesh(rbox(c[0], c[1], c[2], 0.14), glassMat()); cab.position.set(0, 0.32 + lowH + c[1] / 2 - 0.02, c[3]); meshes.push(cab);
    const roof = new THREE.Mesh(rbox(c[0] - 0.04, 0.07, c[2] - 0.3, 0.03), pm); roof.position.set(0, 0.32 + lowH + c[1] - 0.02, c[3]); meshes.push(roof);
    const wz = type.l / 2 - 0.85;
    const wm = wheelsMerged(0.31, 0.2, [[-type.w / 2 + 0.12, wz], [type.w / 2 - 0.12, wz], [-type.w / 2 + 0.12, -wz], [type.w / 2 - 0.12, -wz]]);
    meshes.push(new THREE.Mesh(wm.tire, tireMat()), new THREE.Mesh(wm.rim, rimMat()));
    const h = new THREE.Mesh(new THREE.BoxGeometry(type.w - 0.4, 0.1, 0.05), L.head); h.position.set(0, lowY + 0.15, type.l / 2 + 0.005); meshes.push(h);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(type.w - 0.3, 0.1, 0.05), L.tail); tl.position.set(0, lowY + 0.18, -type.l / 2 - 0.005); meshes.push(tl);
    if (type.k === 'taxi') { const an = new THREE.Mesh(rbox(0.45, 0.18, 0.2, 0.04), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c0, emissiveIntensity: 0.6 })); an.position.set(0, 0.32 + lowH + c[1] + 0.1, c[3] + 0.3); meshes.push(an); }
  }
  for (const m of meshes) { m.castShadow = true; m.receiveShadow = false; root.add(m); }
  return { root: root, len: type.l, wid: type.w, type: type.k };
}
