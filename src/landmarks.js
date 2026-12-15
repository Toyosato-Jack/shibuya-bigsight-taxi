// ランドマーク：渋谷スクランブル周辺・六本木ヒルズ風タワー・東京タワー・レインボーブリッジ・フジテレビ風社屋・東京ビッグサイト
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BRIDGE, LOOP } from './route.js';
import { canvas, tex, latticeCanvas, facadeTextures, makeScreen, rng } from './textures.js';
import { FONT } from './config.js';

export const LANDMARK_ZONES = [
  { x: 32, z: -30, r: 22 }, { x: -28, z: -28, r: 13 }, { x: 60, z: 45, r: 27 }, { x: -62, z: 36, r: 38 }, { x: -22, z: 20, r: 9 },
  { x: 900, z: -10, r: 32 }, { x: 1330, z: 430, r: 42 }, { x: LOOP.cx, z: LOOP.cz, r: 52 }, { x: 1735, z: 465, r: 22 },
  { x: 3120, z: 985, r: 46 }, { x: 2900, z: 1005, r: 12 }, { x: 3770, z: 1520, r: 78 }, { x: 3690, z: 1462, r: 9 },
];

function textCanvas(lines, w, h, bg, fg, size) {
  const c = canvas(w, h), ctx = c.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => { ctx.font = 'bold ' + (size[i] || size[0]) + 'px ' + FONT; ctx.fillText(l, w / 2, h * (i + 0.5) / lines.length); });
  return c;
}

function facadeMat(type, seed, repU, repV, nightMats, extra) {
  const ft = facadeTextures(type, seed);
  for (const k of ['map', 'roughnessMap', 'emissiveMap']) { ft[k].repeat.set(repU, repV); }
  const m = new THREE.MeshStandardMaterial(Object.assign({ map: ft.map, roughnessMap: ft.roughnessMap, emissiveMap: ft.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: 0.3 }, extra || {}));
  nightMats.push({ mat: m, day: 0, night: 2.2, eve: 0.9 });
  return m;
}

export class Landmarks {
  constructor(scene, route, nightMats) {
    this.scene = scene; this.route = route; this.nightMats = nightMats;
    this.g = new THREE.Group(); scene.add(this.g);
    this.screens = []; this.blinkers = []; this.bridgeLights = null;
    this.shibuya(); this.mori(); this.tokyoTower(); this.rainbowBridge(); this.odaiba(); this.bigSight(); this.boats(); this.wtc();
  }
  add(mesh, x, y, z, cast) { mesh.position.set(x, y, z); mesh.castShadow = cast !== false; mesh.receiveShadow = true; this.g.add(mesh); return mesh; }
  screen(w, h, x, y, z, rotY, seed) {
    const s = makeScreen(seed); const m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveMap: s.texture, emissiveIntensity: 1.6, roughness: 0.4 });
    this.nightMats.push({ mat: m, day: 1.6, night: 2.6, eve: 2.0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.position.set(x, y, z); mesh.rotation.y = rotY; this.g.add(mesh);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, h + 0.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.5 }));
    frame.position.copy(mesh.position).add(new THREE.Vector3(-Math.sin(rotY) * 0.3, 0, -Math.cos(rotY) * 0.3)); frame.rotation.y = rotY; frame.castShadow = true; this.g.add(frame);
    this.screens.push(s);
  }

  shibuya() {
    // QFRONT風（大型ビジョン付きガラスビル）
    const q = this.add(new THREE.Mesh(new THREE.BoxGeometry(30, 46, 30), facadeMat(0, 11, 30 / 32 * 4, 46 / 28.8, this.nightMats)), 32, 23, -30);
    this.screen(18, 10, 32, 22, -14.6, 0, 1);
    this.screen(14, 10, 16.6, 30, -30, -Math.PI / 2, 2);
    // 109風の円筒ビル
    const cylMat = new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 0.85, roughness: 0.28 });
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 46, 40), cylMat), -28, 23, -28);
    const band = textCanvas(['SHIBUYA', 'FASHION'], 512, 256, '#202020', '#ffffff', [100, 60]);
    const bm = new THREE.MeshStandardMaterial({ map: tex(band, true), emissive: 0xffffff, emissiveMap: tex(band, true), emissiveIntensity: 1.2 });
    this.nightMats.push({ mat: bm, day: 0.8, night: 2.5, eve: 1.6 });
    const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(10.15, 10.15, 8, 40, 1, true, Math.PI * 0.15, Math.PI * 0.7), bm); this.add(bandMesh, -28, 40, -28, false);
    // スクランブルスクエア風の超高層
    const tm = facadeMat(5, 21, 35 / 32 * 4, 150 / 28.8, this.nightMats, { metalness: 0.4 });
    this.add(new THREE.Mesh(new THREE.BoxGeometry(36, 150, 36), tm), 62, 75, 46);
    this.add(new THREE.Mesh(new THREE.BoxGeometry(30, 18, 30), tm), 62, 159, 46);
    this.add(new THREE.Mesh(new THREE.BoxGeometry(22, 4, 22), new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.7, roughness: 0.3 })), 62, 170, 46);
    this.screen(16, 9, 44, 18, 30, -Math.PI / 4 - Math.PI / 2 + Math.PI, 3);
    // 駅ビル
    const st = facadeMat(2, 31, 70 / 32 * 4, 20 / 28.8, this.nightMats, { metalness: 0.1 });
    this.add(new THREE.Mesh(new THREE.BoxGeometry(70, 20, 30), st), -62, 10, 38);
    const sc = textCanvas(['渋谷駅', 'SHIBUYA STATION'], 512, 160, '#173f8a', '#ffffff', [80, 36]);
    const sm = new THREE.MeshStandardMaterial({ map: tex(sc, true), emissive: 0xffffff, emissiveMap: tex(sc, true), emissiveIntensity: 0.6 });
    this.nightMats.push({ mat: sm, day: 0.5, night: 2.0, eve: 1.2 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), sm); sign.rotation.y = Math.PI; this.add(sign, -55, 16, 22.9, false);
    this.screen(12, 7, -40, 26, 22.8, Math.PI, 4);
    // ハチ公像（台座＋犬）
    const bronze = new THREE.MeshStandardMaterial({ color: 0x5b4a33, metalness: 0.8, roughness: 0.45 });
    const ped = new THREE.MeshStandardMaterial({ color: 0x8b8680, roughness: 0.9 });
    this.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.0), ped), -22, 0.7, 20);
    const dog = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 4, 8), bronze); body.rotation.z = Math.PI / 2; body.position.y = 0.45; dog.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bronze); head.position.set(0.42, 0.75, 0); dog.add(head);
    for (const lx of [-0.25, 0.25]) for (const lz of [-0.1, 0.1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4), bronze); leg.position.set(lx, 0.2, lz); dog.add(leg); }
    dog.position.set(-22, 1.4, 20); dog.rotation.y = -Math.PI / 2; dog.traverse(o => { o.castShadow = true; }); this.g.add(dog);
  }

  mori() {
    const ft = facadeTextures(5, 41); for (const k of ['map', 'roughnessMap', 'emissiveMap']) ft[k].repeat.set(140 / 32 * 2, 140 / 28.8);
    const m = new THREE.MeshStandardMaterial({ map: ft.map, roughnessMap: ft.roughnessMap, emissiveMap: ft.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, metalness: 0.5, roughness: 1 });
    this.nightMats.push({ mat: m, day: 0, night: 2.0, eve: 0.8 });
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(19, 25, 140, 12), m), 900, 70, -10);
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(15, 19, 12, 12), new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.8, roughness: 0.3 })), 900, 146, -10);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff2000, emissiveIntensity: 0 })); this.add(b, 900, 153, -10, false); this.blinkers.push(b.material);
  }

  tokyoTower() {
    const cx = 1330, cz = 430;
    const lat = tex(latticeCanvas(2), true, true);
    const mats = {};
    const mk = (col) => { const t = lat.clone(); t.needsUpdate = true; const m = new THREE.MeshStandardMaterial({ color: col, map: t, alphaMap: null, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.3, emissive: 0xff7a1a, emissiveMap: t, emissiveIntensity: 0 }); this.nightMats.push({ mat: m, day: 0, night: 3.0, eve: 1.2 }); return m; };
    mats.o = mk(0xff4f12); mats.w = mk(0xf2f2f2);
    // lattice の透明部分を alpha として使う
    for (const k in mats) { mats[k].alphaMap = mats[k].map; mats[k].map = null; }
    const secs = [[0, 22, 27, 19, 'o'], [22, 40, 19, 14, 'w'], [48, 62, 11, 9, 'o'], [62, 78, 9, 7, 'w'], [78, 95, 7, 5, 'o'], [99, 109, 4, 3.2, 'w'], [109, 120, 3.2, 2.2, 'o']];
    for (const s of secs) {
      const h = s[1] - s[0]; const g = new THREE.CylinderGeometry(s[3], s[2], h, 4, 1, true); g.rotateY(Math.PI / 4);
      const base = mats[s[4]]; const tm = base.clone(); tm.alphaMap = base.alphaMap.clone(); tm.alphaMap.repeat.set(4, Math.max(1, Math.round(h / 8))); tm.alphaMap.needsUpdate = true; tm.emissiveMap = tm.alphaMap; this.nightMats.push({ mat: tm, day: 0, night: 3.0, eve: 1.2 }); const mesh = new THREE.Mesh(g, tm);
      this.add(mesh, cx, s[0] + h / 2, cz);
    }
    // 脚
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(3, 26, 3), new THREE.MeshStandardMaterial({ color: 0xff4f12, roughness: 0.6, metalness: 0.3 }));
      leg.position.set(cx + sx * 21, 11, cz + sz * 21); leg.rotation.z = -sx * 0.32; leg.rotation.x = sz * 0.32; leg.castShadow = true; this.g.add(leg);
    }
    // 展望台
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c4, metalness: 0.6, roughness: 0.15, emissive: 0xfff0d0, emissiveIntensity: 0 });
    this.nightMats.push({ mat: deckMat, day: 0, night: 2.0, eve: 0.8 });
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 8, 8), deckMat), cx, 44, cz);
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 4, 8), deckMat), cx, 97, cz);
    // アンテナ（紅白）
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.0 - i * 0.12, 1.1 - i * 0.12, 5, 8), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xffffff : 0xff4f12, roughness: 0.5 })); this.add(m, cx, 122.5 + i * 5, cz); }
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff2000, emissiveIntensity: 0 })); this.add(b, cx, 151, cz, false); this.blinkers.push(b.material);
    // ライトアップ用の点光源（夜のみ）
    this.towerLight = new THREE.PointLight(0xff8a3a, 0, 160, 1.6); this.towerLight.position.set(cx, 40, cz); this.g.add(this.towerLight);
  }

  rainbowBridge() {
    const r = this.route; const wp = r.wp;
    const sAt = (x) => wp.loopOut.s + (x - BRIDGE.x0);
    const deckY = (x) => r.at(sAt(x)).y;
    const z0 = BRIDGE.z;
    const white = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.45, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0 });
    this.nightMats.push({ mat: white, day: 0, night: 0.25, eve: 0.05 });
    const topY = 100;
    for (const tx of [BRIDGE.tower1, BRIDGE.tower2]) {
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(4.5, topY + 1.6, 5.5), white); this.add(leg, tx, (topY - 1.6) / 2, z0 + side * 12.5);
      }
      for (const by of [48, 74, 97]) this.add(new THREE.Mesh(new THREE.BoxGeometry(3.5, by === 97 ? 5 : 4, 25), white), tx, by, z0);
      this.add(new THREE.Mesh(new THREE.BoxGeometry(14, 6, 40), new THREE.MeshStandardMaterial({ color: 0x8c8c88, roughness: 0.9 })), tx, -1, z0);
      for (const side of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff2000, emissiveIntensity: 0 })); this.add(b, tx, topY + 1.5, z0 + side * 12.5, false); this.blinkers.push(b.material); }
    }
    // アンカレイジ
    for (const ax of [BRIDGE.anchor1, BRIDGE.anchor2]) this.add(new THREE.Mesh(new THREE.BoxGeometry(26, deckY(ax) + 0.5, 36), new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.9 })), ax, (deckY(ax) - 2.6) / 2 - 0.4, z0);
    // メインケーブル
    const cableY = (x) => {
      const yl = deckY(2450) + 4;
      if (x <= BRIDGE.tower1) { const t = (x - BRIDGE.anchor1) / (BRIDGE.tower1 - BRIDGE.anchor1); const ya = deckY(BRIDGE.anchor1) + 1.5; return ya + (topY - ya) * t - 7 * Math.sin(Math.PI * t); }
      if (x >= BRIDGE.tower2) { const t = (BRIDGE.anchor2 - x) / (BRIDGE.anchor2 - BRIDGE.tower2); const ya = deckY(BRIDGE.anchor2) + 1.5; return ya + (topY - ya) * t - 7 * Math.sin(Math.PI * t); }
      const u = (x - 2450) / 200; return yl + (topY - yl) * u * u;
    };
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xa8aaa8, roughness: 0.75, metalness: 0.2 });
    const hangers = []; const leds = [];
    for (const side of [-1, 1]) {
      const pts = []; for (let x = BRIDGE.anchor1; x <= BRIDGE.anchor2; x += 5) pts.push(new THREE.Vector3(x, cableY(x), z0 + side * 9.3));
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 260, 0.45, 8, false), cableMat); tube.castShadow = true; this.g.add(tube);
      for (let x = BRIDGE.anchor1 + 8; x < BRIDGE.anchor2 - 4; x += 8) {
        if (Math.abs(x - BRIDGE.tower1) < 4 || Math.abs(x - BRIDGE.tower2) < 4) continue;
        const y0 = deckY(x) + 0.9, y1 = cableY(x); if (y1 - y0 < 1) continue;
        hangers.push(new THREE.Matrix4().compose(new THREE.Vector3(x, (y0 + y1) / 2, z0 + side * 9.3), new THREE.Quaternion(), new THREE.Vector3(1, y1 - y0, 1)));
      }
      for (let x = BRIDGE.anchor1; x <= BRIDGE.anchor2; x += 6) leds.push(new THREE.Vector3(x, cableY(x) + 0.6, z0 + side * 9.3));
    }
    const hi = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 5), cableMat, hangers.length); hangers.forEach((m, i) => hi.setMatrixAt(i, m)); hi.castShadow = true; this.g.add(hi);
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const li = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 6, 4), lm, leds.length); leds.forEach((p, i) => { li.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); li.setColorAt(i, new THREE.Color(4, 4, 4)); });
    li.visible = false; this.g.add(li); this.bridgeLights = { mesh: li, n: leds.length };
    // 補剛トラス
    const lat = tex(latticeCanvas(1), true, true); lat.repeat.set((BRIDGE.anchor2 - BRIDGE.anchor1) / 8, 1);
    const trussMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e2, alphaMap: lat, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 });
    for (const side of [-1, 1]) {
      const rows = [];
      for (let x = BRIDGE.anchor1; x <= BRIDGE.anchor2; x += 4) { const y = deckY(x); rows.push({ a: new THREE.Vector3(x, y - 1.4, z0 + side * 7.6), b: new THREE.Vector3(x, y - 7, z0 + side * 7.6), ua: (x - BRIDGE.anchor1) / (BRIDGE.anchor2 - BRIDGE.anchor1), ub: (x - BRIDGE.anchor1) / (BRIDGE.anchor2 - BRIDGE.anchor1), v: 0 }); rows[rows.length - 1].vb = 1; }
      const n = rows.length; const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4); const idx = [];
      rows.forEach((rw, i) => { pos.set([rw.a.x, rw.a.y, rw.a.z, rw.b.x, rw.b.y, rw.b.z], i * 6); uv.set([rw.ua, 1, rw.ua, 0], i * 4); if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, trussMat); m.castShadow = true; this.g.add(m);
    }
    const bot = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.anchor2 - BRIDGE.anchor1, 0.4, 15), new THREE.MeshStandardMaterial({ color: 0xcfcfcb, roughness: 0.7 }));
    bot.position.set((BRIDGE.anchor1 + BRIDGE.anchor2) / 2, deckY(2450) - 7, z0); this.g.add(bot);
  }

  odaiba() {
    // フジテレビ風の社屋（格子フレーム＋球体展望室）
    const cx = 3120, cz = 985;
    const fm = facadeMat(1, 51, 2, 3, this.nightMats, { metalness: 0.2 });
    for (const dx of [-24, 24]) this.add(new THREE.Mesh(new THREE.BoxGeometry(16, 90, 30), fm), cx + dx, 45, cz);
    const beam = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.7, roughness: 0.3 });
    for (const y of [20, 40, 80]) this.add(new THREE.Mesh(new THREE.BoxGeometry(34, 6, 26), beam), cx, y, cz);
    const ball = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 1.0, roughness: 0.18 });
    this.add(new THREE.Mesh(new THREE.SphereGeometry(15, 48, 32), ball), cx, 62, cz);
    // 自由の女神像（お台場のレプリカ風）
    const green = new THREE.MeshStandardMaterial({ color: 0x5f9c8a, roughness: 0.6, metalness: 0.3 });
    const sx = 2900, sz = 1005;
    this.add(new THREE.Mesh(new THREE.BoxGeometry(5, 7, 5), new THREE.MeshStandardMaterial({ color: 0xa8a29a, roughness: 0.9 })), sx, 3.5, sz);
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 7, 10), green), sx, 10.5, sz);
    this.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), green), sx, 14.6, sz);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 3.2, 6), green); arm.position.set(sx + 0.9, 15.5, sz); arm.rotation.z = -0.2; arm.castShadow = true; this.g.add(arm);
    const torch = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffcc66, emissive: 0xffaa33, emissiveIntensity: 1.5 })); this.add(torch, sx + 1.25, 17.3, sz, false);
    this.nightMats.push({ mat: torch.material, day: 1.0, night: 6, eve: 3 });
  }

  bigSight() {
    const cx = 3770, cz = 1520;
    const pc = canvas(256, 256), ctx = pc.getContext('2d'); ctx.fillStyle = '#cfd3d6'; ctx.fillRect(0, 0, 256, 256); ctx.strokeStyle = '#9aa0a5'; ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
    const pt = tex(pc, true, true); pt.repeat.set(6, 3);
    const ti = new THREE.MeshStandardMaterial({ map: pt, metalness: 0.85, roughness: 0.32, emissive: 0xfff4e0, emissiveIntensity: 0 });
    this.nightMats.push({ mat: ti, day: 0, night: 0.08, eve: 0.02 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x2c3e4c, metalness: 0.4, roughness: 0.08, emissive: 0xffe6c0, emissiveIntensity: 0 });
    this.nightMats.push({ mat: glass, day: 0, night: 1.2, eve: 0.4 });
    // 下層部（エントランスホール）
    this.add(new THREE.Mesh(new THREE.BoxGeometry(96, 14, 72), glass), cx, 7, cz);
    this.add(new THREE.Mesh(new THREE.BoxGeometry(100, 1.5, 76), ti), cx, 14.5, cz);
    // 柱とコア
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) this.add(new THREE.Mesh(new THREE.BoxGeometry(7, 26, 7), ti), cx + dx * 21, 13 + 14, cz + dz * 17);
    // 逆ピラミッド ×4
    const pyr = new THREE.ConeGeometry(28, 26, 4, 1); pyr.rotateX(Math.PI); pyr.rotateY(Math.PI / 4);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) { const m = new THREE.Mesh(pyr, ti); this.add(m, cx + dx * 21, 46, cz + dz * 17); }
    // 屋上のライン照明
    const pk = new THREE.Mesh(new THREE.BoxGeometry(84, 0.8, 76), new THREE.MeshStandardMaterial({ color: 0x8c949a, metalness: 0.7, roughness: 0.4 })); this.add(pk, cx, 59.2, cz);
    // ノコギリのオブジェ（赤い巨大なノコギリ）
    const red = new THREE.MeshStandardMaterial({ color: 0xc8231e, roughness: 0.4, metalness: 0.4 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(12, 3.5, 0.35), red); blade.position.set(3690, 1.8, 1462); blade.rotation.z = -0.45; blade.rotation.y = 0.5; blade.castShadow = true; this.g.add(blade);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.45, 8, 16, Math.PI * 1.4), red); handle.position.set(3695.5, 5.2, 1465); handle.rotation.y = 0.5; handle.castShadow = true; this.g.add(handle);
    // 名称サイン
    const nc = textCanvas(['東京ビッグサイト', 'TOKYO BIG SIGHT'], 1024, 256, '#14385f', '#ffffff', [110, 56]);
    const nm = new THREE.MeshStandardMaterial({ map: tex(nc, true), emissive: 0xffffff, emissiveMap: tex(nc, true), emissiveIntensity: 0.4 });
    this.nightMats.push({ mat: nm, day: 0.4, night: 2.0, eve: 1.0 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), nm); sign.rotation.y = Math.PI; sign.position.set(cx - 10, 4.5, cz - 36.3); this.g.add(sign);
  }

  wtc() {
    const m = facadeMat(1, 61, 30 / 32 * 4, 125 / 28.8, this.nightMats, { metalness: 0.2 });
    this.add(new THREE.Mesh(new THREE.BoxGeometry(32, 125, 32), m), 1735, 62.5, 465);
  }

  boats() {
    const R = rng(8); this.boatList = [];
    const hull = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.6 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7 });
    const lan = new THREE.MeshStandardMaterial({ color: 0x661100, emissive: 0xff3a10, emissiveIntensity: 0.3 });
    this.nightMats.push({ mat: lan, day: 0.3, night: 5, eve: 2 });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Group();
      b.add(new THREE.Mesh(new RoundedBoxGeometry(5, 1.4, 18, 2, 0.5), hull));
      const cab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 14), lan); cab.position.y = 1.7; b.add(cab);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(5, 0.4, 15), roof); rf.position.y = 3.0; b.add(rf);
      b.traverse(o => { o.castShadow = true; });
      this.g.add(b);
      this.boatList.push({ g: b, cx: 2300 + R() * 500, cz: 900 + R() * 400, r: 60 + R() * 120, w: (R() < 0.5 ? 1 : -1) * (0.01 + R() * 0.01), a: R() * 6 });
    }
  }

  setNight(mode) {
    if (this.bridgeLights) this.bridgeLights.mesh.visible = mode !== 'day';
    if (this.towerLight) this.towerLight.intensity = mode === 'night' ? 1800 : mode === 'evening' ? 300 : 0;
    this.mode = mode;
  }

  update(dt, t, camPos) {
    // 近い大型ビジョンだけ更新
    this._st = (this._st || 0) + dt;
    if (this._st > 0.08 && camPos && camPos.x < 400) { this._st = 0; for (const s of this.screens) s.draw(t); }
    const on = Math.sin(t * 3.0) > 0.2;
    for (const m of this.blinkers) m.emissiveIntensity = on ? (this.mode === 'day' ? 3 : 10) : 0;
    for (const b of this.boatList) { b.a += b.w * dt * 10; b.g.position.set(b.cx + Math.cos(b.a) * b.r, -1.2 + Math.sin(t * 1.3 + b.a) * 0.1, b.cz + Math.sin(b.a) * b.r); b.g.rotation.y = -b.a + (b.w > 0 ? 0 : Math.PI); }
    if (this.bridgeLights && this.bridgeLights.mesh.visible) {
      // 夜はゆっくり虹色に変化（レインボーライトアップ）
      const c = new THREE.Color(); const li = this.bridgeLights.mesh;
      for (let i = 0; i < this.bridgeLights.n; i++) { c.setHSL(((i / this.bridgeLights.n) * 2 + t * 0.05) % 1, 0.7, 0.6).multiplyScalar(this.mode === 'night' ? 5 : 2.5); li.setColorAt(i, c); }
      li.instanceColor.needsUpdate = true;
    }
  }
}
