// ルート（渋谷駅 → 六本木 → 東京タワー → 浜松町 → 芝浦ループ → レインボーブリッジ → お台場 → 有明 → 東京ビッグサイト）
// 座標系: x = 東, z = 南（three.js の -z が北）。単位はメートル（ゲーム用に縮尺を約1/3に圧縮）
import * as THREE from 'three';

export const ROAD = {
  arterial: { half: 7, sidewalk: 4, oneWay: false, barrier: false, lanes: [1.75, 5.25] },
  narrow:   { half: 3, sidewalk: 1.8, oneWay: true, barrier: false, lanes: [0] },
  ramp:     { half: 4.6, sidewalk: 0, oneWay: true, barrier: true, lanes: [-2.2, 2.2] },
  bridge:   { half: 7, sidewalk: 0, oneWay: false, barrier: true, lanes: [1.75, 5.25] },
};

export const LOOP = { cx: 2000, cz: 1010, r: 60 };
export const BRIDGE = { z: 1070, x0: 2000, anchor1: 2120, tower1: 2250, tower2: 2650, anchor2: 2780, ground: 2950, shoreW: 2090, shoreE: 2840 };

function W(id, x, n, r, extra) { return Object.assign({ id: id, x: x, z: -n, r: r || 0 }, extra || {}); }

function buildWaypoints() {
  const w = [
    W('start', -170, 0),
    W('scramble', 0, 0, 0),
    W('miyamasu', 300, 60, 140),
    W('nishiazabu', 650, 90, 160),
    W('roppongi', 1000, 70, 16),
    W('gaien', 1070, -190, 90),
    W('iikura', 1150, -330, 14),
    W('narrow1', 1310, -335, 0),
    W('shibakoen', 1460, -340, 13),
    W('shibadaimon', 1470, -520, 15),
    W('hamamatsucho', 1800, -530, 16),
    W('shibaura', 1850, -800, 80),
    W('loopturn', 1880, -1070, 20),
    W('loopIn', 2000, -1070, 0),
  ];
  for (let a = 4; a < 360; a += 4) {
    const r = a * Math.PI / 180;
    w.push({ id: 'loop' + a, x: LOOP.cx + LOOP.r * Math.sin(r), z: LOOP.cz + LOOP.r * Math.cos(r), r: 0 });
  }
  w.push(W('loopOut', 2000, -1070, 0));
  w.push(W('bridgeStart', 2120, -1070, 0));
  w.push(W('odaibaGround', 2950, -1072, 0));
  w.push(W('daiba', 3030, -1080, 50));
  w.push(W('ariakeCurve', 3200, -1240, 70));
  w.push(W('ariake', 3360, -1370, 50));
  w.push(W('bigsight', 3600, -1415, 40));
  w.push(W('goal', 3730, -1425, 0));
  w.push(W('end', 3800, -1430, 0));
  return w;
}

export function buildRoute() {
  const wps = buildWaypoints();
  // フィレット（交差点の曲がり角を円弧で丸める）
  const pts = [];
  const marks = {}; // id -> {idx(point index), arcStartIdx, arcEndIdx}
  for (let i = 0; i < wps.length; i++) {
    const p = wps[i];
    if (i === 0 || i === wps.length - 1 || !p.r) {
      marks[p.id] = { a: pts.length, m: pts.length, b: pts.length };
      pts.push(new THREE.Vector2(p.x, p.z));
      continue;
    }
    const a = wps[i - 1], c = wps[i + 1];
    const d1 = new THREE.Vector2(p.x - a.x, p.z - a.z); const l1 = d1.length(); d1.normalize();
    const d2 = new THREE.Vector2(c.x - p.x, c.z - p.z); const l2 = d2.length(); d2.normalize();
    const dot = THREE.MathUtils.clamp(d1.dot(d2), -1, 1);
    const th = Math.acos(dot);
    if (th < 0.002) { marks[p.id] = { a: pts.length, m: pts.length, b: pts.length }; pts.push(new THREE.Vector2(p.x, p.z)); continue; }
    let r = p.r;
    let T = r * Math.tan(th / 2);
    const Tmax = 0.45 * Math.min(l1, l2);
    if (T > Tmax) { T = Tmax; r = T / Math.tan(th / 2); }
    const A = new THREE.Vector2(p.x - d1.x * T, p.z - d1.y * T);
    const nrm = new THREE.Vector2(d2.x - d1.x * dot, d2.y - d1.y * dot).normalize();
    const C = A.clone().addScaledVector(nrm, r);
    const a0 = Math.atan2(A.y - C.y, A.x - C.x);
    const B = new THREE.Vector2(p.x + d2.x * T, p.z + d2.y * T);
    let a1 = Math.atan2(B.y - C.y, B.x - C.x);
    let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    const n = Math.max(2, Math.ceil(Math.abs(da) * r / 1.0));
    const st = pts.length;
    for (let k = 0; k <= n; k++) {
      const ang = a0 + da * k / n;
      pts.push(new THREE.Vector2(C.x + Math.cos(ang) * r, C.y + Math.sin(ang) * r));
    }
    marks[p.id] = { a: st, m: st + Math.round(n / 2), b: pts.length - 1, turn: (d1.x * d2.y - d1.y * d2.x), radius: r };
  }
  // 累積距離
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const wp = {};
  for (const id in marks) {
    const m = marks[id];
    wp[id] = { s: cum[m.m], sA: cum[m.a], sB: cum[m.b], x: wps.find(q => q.id === id).x, z: wps.find(q => q.id === id).z, turn: m.turn || 0, radius: m.radius || 0 };
    // turn > 0 : z南x東系で外積正 = 右折（北を上にした地図で時計回り）
  }
  const total = cum[cum.length - 1];
  // 2m 間隔で再サンプリング
  const STEP = 2;
  const N = Math.floor(total / STEP) + 1;
  const xs = new Float32Array(N), zs = new Float32Array(N), ys = new Float32Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * STEP;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    xs[i] = pts[j].x + (pts[j + 1].x - pts[j].x) * t;
    zs[i] = pts[j].y + (pts[j + 1].y - pts[j].y) * t;
  }
  // 高さプロファイル
  const sLoopIn = wp.loopIn.s, sLoopOut = wp.loopOut.s;
  const sx = (x) => sLoopOut + (x - BRIDGE.x0);
  const keys = [[0, 0], [sLoopIn, 0], [sLoopOut, 21], [sx(BRIDGE.tower1), 29], [sx(2450), 32], [sx(BRIDGE.tower2), 29], [sx(BRIDGE.anchor2), 24], [sx(BRIDGE.ground), 0], [total, 0]];
  const yLin = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = i * STEP;
    let k = 0; while (k < keys.length - 2 && keys[k + 1][0] < s) k++;
    const t = THREE.MathUtils.clamp((s - keys[k][0]) / Math.max(1e-6, keys[k + 1][0] - keys[k][0]), 0, 1);
    yLin[i] = keys[k][1] + (keys[k + 1][1] - keys[k][1]) * t;
  }
  const smooth = (src, rad) => { const out = new Float32Array(N); for (let i = 0; i < N; i++) { let a = 0, c = 0; for (let q = -rad; q <= rad; q++) { const ii = THREE.MathUtils.clamp(i + q, 0, N - 1); a += src[ii]; c++; } out[i] = a / c; } return out; };
  let ysm = smooth(smooth(yLin, 14), 14);
  for (let i = 0; i < N; i++) ys[i] = ysm[i];
  // 接線・左方向
  const tx = new Float32Array(N), tz = new Float32Array(N), grade = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
    let dx = xs[b] - xs[a], dz = zs[b] - zs[a]; const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
    grade[i] = (ys[b] - ys[a]) / ((b - a) * STEP);
  }
  const route = new Route({ xs, zs, ys, tx, tz, grade, STEP, N, total, wp });
  return route;
}

export class Route {
  constructor(o) {
    Object.assign(this, o);
    const wp = this.wp;
    // 道路種別の区間
    this.segments = [
      { s0: 0, s1: wp.iikura.s, cls: 'arterial' },
      { s0: wp.iikura.s, s1: wp.shibakoen.s, cls: 'narrow' },
      { s0: wp.shibakoen.s, s1: wp.loopturn.sB + 25, cls: 'arterial' },
      { s0: wp.loopturn.sB + 25, s1: wp.bridgeStart.s, cls: 'ramp' },
      { s0: wp.bridgeStart.s, s1: wp.odaibaGround.s + 20, cls: 'bridge' },
      { s0: wp.odaibaGround.s + 20, s1: this.total + 1, cls: 'arterial' },
    ];
    // 制限速度
    this.limits = [
      { s0: 0, s1: wp.miyamasu.s, v: 40 },
      { s0: wp.miyamasu.s, s1: wp.roppongi.sA - 20, v: 50 },
      { s0: wp.roppongi.sA - 20, s1: wp.iikura.s, v: 40 },
      { s0: wp.iikura.s, s1: wp.shibakoen.s, v: 30 },
      { s0: wp.shibakoen.s, s1: wp.shibaura.s, v: 50 },
      { s0: wp.shibaura.s, s1: wp.bridgeStart.s, v: 40 },
      { s0: wp.bridgeStart.s, s1: wp.ariake.s, v: 50 },
      { s0: wp.ariake.s, s1: wp.bigsight.s - 30, v: 40 },
      { s0: wp.bigsight.s - 30, s1: this.total + 1, v: 30 },
    ];
    this.goalS = wp.goal.s;
    // チェックポイント（区間名）
    this.checkpoints = [
      { s: 0, name: '渋谷駅', en: 'Shibuya Sta.' },
      { s: wp.scramble.s - 30, name: '渋谷スクランブル交差点', en: 'Shibuya Scramble' },
      { s: wp.miyamasu.s, name: '六本木通り', en: 'Roppongi-dori' },
      { s: wp.roppongi.s - 40, name: '六本木交差点', en: 'Roppongi' },
      { s: wp.iikura.s - 30, name: '飯倉・東京タワー', en: 'Iikura / Tokyo Tower' },
      { s: wp.shibadaimon.s - 30, name: '芝大門', en: 'Shiba-Daimon' },
      { s: wp.hamamatsucho.s - 40, name: '浜松町', en: 'Hamamatsucho' },
      { s: wp.shibaura.s - 30, name: '芝浦', en: 'Shibaura' },
      { s: wp.loopIn.s - 40, name: '芝浦ループ', en: 'Shibaura Loop' },
      { s: wp.bridgeStart.s, name: 'レインボーブリッジ', en: 'Rainbow Bridge' },
      { s: wp.odaibaGround.s, name: 'お台場', en: 'Odaiba' },
      { s: wp.ariake.s - 40, name: '有明', en: 'Ariake' },
      { s: wp.goal.s - 60, name: '東京ビッグサイト', en: 'Tokyo Big Sight' },
    ];
    this._tmp = new THREE.Vector3();
  }
  idx(s) { return THREE.MathUtils.clamp(s / this.STEP, 0, this.N - 1.0001); }
  at(s, out) {
    const f = this.idx(s); const i = Math.floor(f); const t = f - i; const j = Math.min(i + 1, this.N - 1);
    out = out || {};
    out.x = this.xs[i] + (this.xs[j] - this.xs[i]) * t;
    out.z = this.zs[i] + (this.zs[j] - this.zs[i]) * t;
    out.y = this.ys[i] + (this.ys[j] - this.ys[i]) * t;
    let dx = this.tx[i] + (this.tx[j] - this.tx[i]) * t, dz = this.tz[i] + (this.tz[j] - this.tz[i]) * t;
    const l = Math.hypot(dx, dz) || 1; out.tx = dx / l; out.tz = dz / l;
    out.lx = out.tz; out.lz = -out.tx; // 左方向
    out.grade = this.grade[i];
    return out;
  }
  point(s, lat, out, yOff) {
    const a = this.at(s, _A);
    out = out || new THREE.Vector3();
    return out.set(a.x + a.lx * lat, a.y + (yOff || 0), a.z + a.lz * lat);
  }
  heading(s) { const a = this.at(s, _A); return Math.atan2(a.tx, a.tz); }
  segAt(s) { for (const g of this.segments) if (s >= g.s0 && s < g.s1) return g; return this.segments[this.segments.length - 1]; }
  classAt(s) { return ROAD[this.segAt(s).cls]; }
  clsName(s) { return this.segAt(s).cls; }
  limitAt(s) { for (const g of this.limits) if (s >= g.s0 && s < g.s1) return g.v; return 40; }
  // 近傍探索で射影（hint: 前回のサンプル番号, y: 現在の高さ）
  project(x, z, hint, y) {
    const N = this.N;
    let best = 1e18, bi = 0, bt = 0;
    const lo = hint == null ? 0 : Math.max(0, hint - 45), hi = hint == null ? N - 2 : Math.min(N - 2, hint + 45);
    for (let i = lo; i <= hi; i++) {
      const ax = this.xs[i], az = this.zs[i], bx = this.xs[i + 1], bz = this.zs[i + 1];
      const vx = bx - ax, vz = bz - az; const vv = vx * vx + vz * vz || 1;
      let t = ((x - ax) * vx + (z - az) * vz) / vv; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + vx * t, pz = az + vz * t;
      let d = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (y != null) { const py = this.ys[i] + (this.ys[i + 1] - this.ys[i]) * t; d += (y - py) * (y - py) * 4; }
      if (d < best) { best = d; bi = i; bt = t; }
    }
    const s = (bi + bt) * this.STEP;
    const a = this.at(s, _B);
    const lat = (x - a.x) * a.lx + (z - a.z) * a.lz;
    return { s: s, lat: lat, i: bi, a: a };
  }
}
const _A = {}, _B = {};
