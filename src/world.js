// 街・道路・歩道・高架・街路樹・街灯・ビル群（インスタンシング）
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD, BRIDGE, LOOP } from './route.js';
import { roadTextures, sidewalkTextures, groundTexture, facadeTextures, FACADE_TILE, signboardAtlas, waterNormal, rng, ROAD_TEX_LEN } from './textures.js';
import { LANDMARK_ZONES } from './landmarks.js';

const V = new THREE.Vector3();

// 2点列からリボン（帯）ジオメトリを生成
export function ribbon(rows) {
  const n = rows.length; const pos = new Float32Array(n * 6), uv = new Float32Array(n * 4); const idx = [];
  for (let i = 0; i < n; i++) {
    const r = rows[i]; pos.set([r.a.x, r.a.y, r.a.z, r.b.x, r.b.y, r.b.z], i * 6); uv.set([r.ua, r.v, r.ub, r.v], i * 4);
    if (i < n - 1) { const a = i * 2, b = i * 2 + 1, a2 = i * 2 + 2, b2 = i * 2 + 3; idx.push(a, b, a2, b, b2, a2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export class World {
  constructor(scene, route, layout, quality) {
    this.scene = scene; this.route = route; this.layout = layout; this.q = quality;
    this.group = new THREE.Group(); scene.add(this.group);
    this.nightMats = []; // {mat, day, night}
    this.obstacles = []; // 衝突用の柱 {x,z,r}
    this.streetLights = []; // 夜間ライトプール用の位置
    this.occ = new Map(); this.occCell = 20;
    this.materials();
    this.buildGround();
    this.buildRoads();
    this.buildIntersections();
    this.buildStubs();
    this.buildSidewalks();
    this.buildElevated();
    this.buildShuto();
    this.buildStreetFurniture();
    this.buildTrees();
  }

  materials() {
    const mk = (kind) => { const t = roadTextures(kind); return new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.roughnessMap, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1, metalness: 0 }); };
    this.mRoad = { arterial: mk('arterial'), bridge: mk('bridge'), narrow: mk('narrow'), ramp: mk('ramp'), stub: mk('stub'), plain: mk('plain') };
    for (const k in this.mRoad) { this.mRoad[k].polygonOffset = true; this.mRoad[k].polygonOffsetFactor = -1; this.mRoad[k].polygonOffsetUnits = -1; }
    this.mCross = mk('arterial');
    const sw = sidewalkTextures();
    this.mSidewalk = new THREE.MeshStandardMaterial({ map: sw.map, normalMap: sw.normalMap, roughnessMap: sw.roughnessMap, roughness: 1 });
    this.mCurb = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 0.85 });
    this.mConcrete = new THREE.MeshStandardMaterial({ color: 0xc9c6c0, roughness: 0.82, side: THREE.DoubleSide });
    this.mSteelWhite = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.4, metalness: 0.6 });
    this.mPole = new THREE.MeshStandardMaterial({ color: 0x8e9297, roughness: 0.45, metalness: 0.8 });
    this.mLampHead = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xfff1d0, emissiveIntensity: 0, roughness: 0.3 });
    this.nightMats.push({ mat: this.mLampHead, day: 0, night: 3, eve: 1.2 });
  }

  addOcc(x, z, c) { const k = Math.floor(x / this.occCell) + ',' + Math.floor(z / this.occCell); let a = this.occ.get(k); if (!a) this.occ.set(k, a = []); a.push(x, z, c); }
  occFree(x, z, r) {
    const cs = this.occCell; const R = r + 16; const x0 = Math.floor((x - R) / cs), x1 = Math.floor((x + R) / cs), z0 = Math.floor((z - R) / cs), z1 = Math.floor((z + R) / cs);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.occ.get(i + ',' + j); if (!a) continue; for (let k = 0; k < a.length; k += 3) { const dx = a[k] - x, dz = a[k + 1] - z, c = a[k + 2] + r; if (dx * dx + dz * dz < c * c) return false; } }
    for (const L of LANDMARK_ZONES) { const dx = L.x - x, dz = L.z - z; if (dx * dx + dz * dz < (L.r + r) * (L.r + r)) return false; }
    return true;
  }
  isLand(x, z) { return (x < BRIDGE.shoreW - 4 && x > -1400 && z > -900 && z < 2400) || (x > BRIDGE.shoreE + 4 && x < 4900 && z > 650 && z < 2400); }

  buildGround() {
    const gt = groundTexture('lot'); gt.repeat.set(1, 1);
    const mGround = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 });
    mGround.map.repeat.set(3300 / 24, 3300 / 24);
    const land1 = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.shoreW + 1400, 3, 3300), mGround);
    land1.position.set((BRIDGE.shoreW - 1400) / 2, -1.55, 750); land1.receiveShadow = true; this.group.add(land1);
    const g2 = new THREE.BoxGeometry(4900 - BRIDGE.shoreE, 3, 1750); const m2 = mGround.clone(); m2.map = gt.clone(); m2.map.repeat.set((4900 - BRIDGE.shoreE) / 24, 1750 / 24); m2.map.needsUpdate = true;
    const land2 = new THREE.Mesh(g2, m2); land2.position.set((4900 + BRIDGE.shoreE) / 2, -1.55, 650 + 875); land2.receiveShadow = true; this.group.add(land2);
    // 公園（芝公園・お台場海浜公園）
    const pt = groundTexture('park'); pt.repeat.set(20, 20);
    const mPark = new THREE.MeshStandardMaterial({ map: pt, roughness: 1 });
    const park = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mPark); m.rotation.x = -Math.PI / 2; m.position.set(x, -0.03, z); m.receiveShadow = true; this.group.add(m); };
    park(1340, 470, 150, 140); park(1380, 300, 90, 60); park(2930, 1000, 140, 90); park(3600, 1520, 120, 60);
    // 海（東京湾）
    const wn = waterNormal(); wn.repeat.set(160, 160);
    this.water = new THREE.MeshPhysicalMaterial({ color: 0x0d2a36, roughness: 0.06, metalness: 0.0, normalMap: wn, normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: 0.0, ior: 1.33, specularIntensity: 1 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), this.water); sea.rotation.x = -Math.PI / 2; sea.position.set(2400, -1.6, 900); sea.receiveShadow = true; this.group.add(sea);
  }

  // 本線の路面
  buildRoads() {
    const r = this.route;
    for (const seg of r.segments) {
      const cls = ROAD[seg.cls]; const rows = []; const s1 = Math.min(seg.s1, r.total);
      for (let s = seg.s0; s <= s1 + 0.01; s += 2) {
        const ss = Math.min(s, s1);
        rows.push({ a: r.point(ss, cls.half, new THREE.Vector3(), 0.02), b: r.point(ss, -cls.half, new THREE.Vector3(), 0.02), ua: 1, ub: 0, v: ss / ROAD_TEX_LEN });
      }
      const m = new THREE.Mesh(ribbon(rows), this.mRoad[seg.cls]); m.receiveShadow = true; this.group.add(m);
      const clear = cls.half + (cls.sidewalk || 0) + (cls.barrier ? 5 : 2);
      for (let s = seg.s0; s <= s1; s += 4) { const a = r.at(s); this.addOcc(a.x, a.z, clear); }
    }
  }

  axisStrip(cx, cy, cz, dx, dz, t0, t1, half, mat, y, kind) {
    const lx = dz, lz = -dx; const rows = [];
    for (let t = t0; t <= t1 + 0.01; t += Math.max(2, (t1 - t0) / 40)) {
      const px = cx + dx * t, pz = cz + dz * t;
      rows.push({ a: new THREE.Vector3(px + lx * half, cy + y, pz + lz * half), b: new THREE.Vector3(px - lx * half, cy + y, pz - lz * half), ua: 1, ub: 0, v: t / ROAD_TEX_LEN });
    }
    const m = new THREE.Mesh(ribbon(rows), mat); m.receiveShadow = true; this.group.add(m);
    return m;
  }
  axisSidewalks(cx, cy, cz, dx, dz, t0, t1, half, sw) {
    const lx = dz, lz = -dx;
    for (const side of [1, -1]) {
      const rows = [], curb = [];
      for (let t = t0; t <= t1 + 0.01; t += Math.max(2, (t1 - t0) / 30)) {
        const px = cx + dx * t, pz = cz + dz * t;
        const a = new THREE.Vector3(px + lx * side * (half + sw), cy + 0.17, pz + lz * side * (half + sw));
        const b = new THREE.Vector3(px + lx * side * half, cy + 0.17, pz + lz * side * half);
        rows.push(side > 0 ? { a: a, b: b, ua: 1, ub: 0, v: t / 4 } : { a: b, b: a, ua: 0, ub: 1, v: t / 4 });
        curb.push({ a: b.clone(), b: new THREE.Vector3(b.x, cy - 0.02, b.z), ua: 0, ub: 1, v: t });
        this.addOcc(px + lx * side * (half + sw / 2), pz + lz * side * (half + sw / 2), sw / 2 + 2);
      }
      const m = new THREE.Mesh(ribbon(rows), this.mSidewalk); m.receiveShadow = true; this.group.add(m);
      const c = new THREE.Mesh(ribbon(curb), this.mConcrete); c.receiveShadow = true; this.group.add(c);
    }
  }

  buildIntersections() {
    const r = this.route;
    this.crossAxes = []; // 交差道路の軸（横断車両用）
    for (const X of this.layout.intersections) {
      const a = r.at(X.s);
      const cls = ROAD[X.crossCls] || ROAD.arterial;
      const ch = X.crossHalf, csw = X.crossCls === 'stub' ? 1.5 : (cls.sidewalk || 4);
      const mainCls = r.classAt(X.s);
      if (!X.corner) {
        const dx = a.lx, dz = a.lz; // 交差道路は本線に直交
        const kind = X.crossCls === 'stub' ? 'stub' : 'arterial';
        const len = 110;
        this.axisStrip(a.x, a.y, a.z, dx, dz, -len, len, ch, X.crossCls === 'stub' ? this.mRoad.stub : this.mCross, 0.0);
        // 交差点内（白線なし）
        this.axisStrip(a.x, a.y, a.z, a.tx, a.tz, -ch, ch, mainCls.half, this.mRoad.plain, 0.03);
        const mo = mainCls.half + (mainCls.sidewalk || 0);
        this.axisSidewalks(a.x, a.y, a.z, dx, dz, mo, len, ch, csw);
        this.axisSidewalks(a.x, a.y, a.z, -dx, -dz, mo, len, ch, csw);
        for (let t = -len; t <= len; t += 4) this.addOcc(a.x + dx * t, a.z + dz * t, ch + csw + 2);
        if (X.type === 'signal') this.crossAxes.push({ X: X, x: a.x, y: a.y, z: a.z, dx: dx, dz: dz, half: ch, stopT: mainCls.half + (mainCls.sidewalk || 0) + 5 });
      } else {
        const w = r.wp[X.id]; const A = r.at(X.sA), B = r.at(X.sB);
        const inCls = r.classAt(X.sA - 1), outCls = r.classAt(X.sB + 1);
        const T = Math.hypot(w.x - A.x, w.z - A.z);
        const len = 110;
        if (!X.tee) {
          this.axisStrip(A.x, A.y, A.z, A.tx, A.tz, 0, T + len, inCls.half, inCls === ROAD.narrow ? this.mRoad.stub : this.mCross, 0.0);
          this.axisSidewalks(w.x, A.y, w.z, A.tx, A.tz, outCls.half + (outCls.sidewalk || 0), len, inCls.half, inCls.sidewalk || 2);
          for (let t = 0; t <= T + len; t += 4) this.addOcc(A.x + A.tx * t, A.z + A.tz * t, inCls.half + (inCls.sidewalk || 0) + 2);
        }
        this.axisStrip(B.x, B.y, B.z, -B.tx, -B.tz, 0, T + len, outCls.half, outCls === ROAD.narrow ? this.mRoad.stub : this.mCross, 0.0);
        this.axisSidewalks(w.x, B.y, w.z, -B.tx, -B.tz, inCls.half + (inCls.sidewalk || 0), len, outCls.half, outCls.sidewalk || 2);
        for (let t = 0; t <= T + len; t += 4) this.addOcc(B.x - B.tx * t, B.z - B.tz * t, outCls.half + (outCls.sidewalk || 0) + 2);
        // 交差点内パッチ
        this.axisStrip(w.x, A.y, w.z, A.tx, A.tz, -outCls.half, outCls.half, inCls.half, this.mRoad.plain, 0.03);
      }
    }
  }

  buildStubs() {
    const r = this.route;
    for (const b of this.layout.stubs) {
      const a = r.at(b.s); const cls = r.classAt(b.s);
      const dx = a.lx * b.side, dz = a.lz * b.side;
      this.axisStrip(a.x, a.y, a.z, dx, dz, cls.half - 0.5, cls.half + b.len, 3, this.mRoad.stub, 0.0);
      this.axisSidewalks(a.x, a.y, a.z, dx, dz, cls.half + cls.sidewalk, cls.half + b.len, 3, 1.5);
      for (let t = cls.half; t < cls.half + b.len; t += 4) this.addOcc(a.x + dx * t, a.z + dz * t, 6);
    }
  }

  // 本線の歩道（交差点・側道で切り欠き）
  buildSidewalks() {
    const r = this.route, L = this.layout;
    const gaps = []; // {s0,s1,side}
    for (const X of L.intersections) {
      if (!X.corner) { gaps.push({ s0: X.s - X.crossHalf, s1: X.s + X.crossHalf, side: 0 }); }
      else { const outer = X.turn === 'R' ? 1 : -1; gaps.push({ s0: X.sA - 1, s1: X.sB + 1, side: outer }); if (X.tee) { } }
    }
    for (const b of L.stubs) gaps.push({ s0: b.s - 3, s1: b.s + 3, side: b.side });
    const inGap = (s, side) => gaps.some(g => s > g.s0 && s < g.s1 && (g.side === 0 || g.side === side));
    for (const seg of r.segments) {
      const cls = ROAD[seg.cls]; if (!cls.sidewalk) continue;
      for (const side of [1, -1]) {
        let rows = [], curb = [];
        const flush = () => {
          if (rows.length > 1) {
            const m = new THREE.Mesh(ribbon(rows), this.mSidewalk); m.receiveShadow = true; this.group.add(m);
            const c = new THREE.Mesh(ribbon(curb), this.mConcrete); c.receiveShadow = true; this.group.add(c);
          }
          rows = []; curb = [];
        };
        const s1 = Math.min(seg.s1, r.total);
        for (let s = seg.s0; s <= s1; s += 2) {
          if (inGap(s, side)) { flush(); continue; }
          const a = r.point(s, side * (cls.half + cls.sidewalk), new THREE.Vector3(), 0.17), b = r.point(s, side * cls.half, new THREE.Vector3(), 0.17);
          rows.push(side > 0 ? { a: a, b: b, ua: 1, ub: 0, v: s / 4 } : { a: b, b: a, ua: 0, ub: 1, v: s / 4 });
          curb.push({ a: b.clone(), b: r.point(s, side * cls.half, new THREE.Vector3(), -0.02), ua: 0, ub: 1, v: s });
        }
        flush();
      }
    }
    this.sidewalkGap = inGap;
  }

  // 高架（ループ・レインボーブリッジ取付部）：防護壁・床版・橋脚
  buildElevated() {
    const r = this.route;
    const pillarG = new THREE.CylinderGeometry(1.1, 1.3, 1, 16).translate(0, 0.5, 0);
    const pm = []; const caps = [];
    for (const seg of r.segments) {
      const cls = ROAD[seg.cls]; if (!cls.barrier) continue;
      const s1 = Math.min(seg.s1, r.total);
      for (const side of [1, -1]) {
        const inner = [], top = [], outer = [];
        for (let s = seg.s0; s <= s1; s += 2) {
          const l0 = side * (cls.half + 0.05), l1 = side * (cls.half + 0.55);
          inner.push({ a: r.point(s, l0, new THREE.Vector3(), 0.95), b: r.point(s, l0, new THREE.Vector3(), 0.0), ua: 0, ub: 1, v: s });
          top.push({ a: r.point(s, l0, new THREE.Vector3(), 0.95), b: r.point(s, l1, new THREE.Vector3(), 0.95), ua: 0, ub: 1, v: s });
          outer.push({ a: r.point(s, l1, new THREE.Vector3(), 0.95), b: r.point(s, l1, new THREE.Vector3(), -1.4), ua: 0, ub: 1, v: s });
        }
        for (const rows of [inner, top, outer]) { const m = new THREE.Mesh(ribbon(rows), this.mConcrete); m.castShadow = true; m.receiveShadow = true; this.group.add(m); }
      }
      // 床版の裏面
      const under = [];
      for (let s = seg.s0; s <= s1; s += 2) under.push({ a: r.point(s, -(cls.half + 0.55), new THREE.Vector3(), -1.4), b: r.point(s, cls.half + 0.55, new THREE.Vector3(), -1.4), ua: 0, ub: 1, v: s });
      const um = new THREE.Mesh(ribbon(under), this.mConcrete); um.castShadow = true; um.receiveShadow = true; this.group.add(um);
      // 橋脚（吊橋区間は除く）
      for (let s = seg.s0 + 10; s <= s1; s += 26) {
        const a = r.at(s); if (a.y < 3) continue;
        if (a.x > BRIDGE.anchor1 - 5 && a.x < BRIDGE.anchor2 + 5 && Math.abs(a.z - BRIDGE.z) < 30) continue;
        const ground = this.isLand(a.x, a.z) ? -0.05 : -1.6;
        const h = a.y - 1.4 - ground;
        for (const lat of [-2.6, 2.6]) {
          const p = r.point(s, lat); const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, ground, p.z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)); pm.push(m);
          this.obstacles.push({ x: p.x, z: p.z, r: 1.3, yTop: a.y - 1.4 });
        }
        caps.push(new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y - 2.4, a.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(a.tx, a.tz)), new THREE.Vector3(cls.half * 2 + 1, 1.0, 2.2)));
      }
    }
    const pi = new THREE.InstancedMesh(pillarG, this.mConcrete, pm.length); pm.forEach((m, i) => pi.setMatrixAt(i, m)); pi.castShadow = true; pi.receiveShadow = true; this.group.add(pi);
    const ci = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mConcrete, caps.length); caps.forEach((m, i) => ci.setMatrixAt(i, m)); ci.castShadow = true; this.group.add(ci);
  }

  // 首都高速3号渋谷線（六本木通りの上空）
  buildShuto() {
    const r = this.route, wp = r.wp;
    const s0 = wp.scramble.s + 60, s1 = wp.roppongi.sA - 45;
    const H = 12.5, half = 8.5;
    const deckTop = [], deckBot = [], sideL = [], sideR = [], wallL = [], wallR = [];
    for (let s = s0; s <= s1; s += 2) {
      deckTop.push({ a: r.point(s, half, new THREE.Vector3(), H + 1.6), b: r.point(s, -half, new THREE.Vector3(), H + 1.6), ua: 1, ub: 0, v: s / ROAD_TEX_LEN });
      deckBot.push({ a: r.point(s, -half, new THREE.Vector3(), H), b: r.point(s, half, new THREE.Vector3(), H), ua: 0, ub: 1, v: s });
      sideL.push({ a: r.point(s, half, new THREE.Vector3(), H + 2.6), b: r.point(s, half, new THREE.Vector3(), H), ua: 0, ub: 1, v: s });
      sideR.push({ a: r.point(s, -half, new THREE.Vector3(), H), b: r.point(s, -half, new THREE.Vector3(), H + 2.6), ua: 0, ub: 1, v: s });
    }
    const top = new THREE.Mesh(ribbon(deckTop), this.mRoad.arterial); this.group.add(top);
    for (const rows of [deckBot, sideL, sideR]) { const m = new THREE.Mesh(ribbon(rows), this.mConcrete); m.castShadow = true; m.receiveShadow = true; this.group.add(m); }
    const col = []; const cap = [];
    for (let s = s0 + 15; s < s1; s += 38) {
      if (this.layout.inBox(s, 2)) continue;
      const a = r.at(s); const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(a.tx, a.tz));
      col.push(new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y, a.z), q, new THREE.Vector3(1.0, H, 1.8)));
      cap.push(new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y + H - 1.0, a.z), q, new THREE.Vector3(half * 2 - 1, 1.6, 2.2)));
      this.obstacles.push({ x: a.x, z: a.z, r: 0.75 });
    }
    const bg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const ci = new THREE.InstancedMesh(bg, this.mConcrete, col.length); col.forEach((m, i) => ci.setMatrixAt(i, m)); ci.castShadow = true; ci.receiveShadow = true; this.group.add(ci);
    const ki = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mConcrete, cap.length); cap.forEach((m, i) => ki.setMatrixAt(i, m)); ki.castShadow = true; this.group.add(ki);
    this.shuto = { s0: s0, s1: s1, H: H };
  }

  // 街灯・ガードパイプ
  buildStreetFurniture() {
    const r = this.route, L = this.layout;
    const poles = [], arms = [], heads = [], rails = [];
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (const seg of r.segments) {
      const cls = ROAD[seg.cls]; const s1 = Math.min(seg.s1, r.total);
      const spacing = seg.cls === 'narrow' ? 28 : 34;
      for (let s = seg.s0 + 8; s < s1; s += spacing) {
        if (L.inBox(s, 3)) continue;
        if (this.shuto && s > this.shuto.s0 && s < this.shuto.s1) continue;
        for (const side of (cls.oneWay && seg.cls === 'narrow') ? [1] : [1, -1]) {
          const lat = side * (cls.half + (cls.barrier ? 0.3 : 0.7));
          const p = r.point(s, lat); const a = r.at(s);
          const yaw = Math.atan2(a.tx, a.tz);
          const h = seg.cls === 'narrow' ? 6 : 9;
          poles.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + (cls.barrier ? 0.9 : 0.17), p.z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)));
          const armLen = seg.cls === 'narrow' ? 1.2 : 2.4;
          const ac = r.point(s, lat - side * armLen / 2);
          arms.push(new THREE.Matrix4().compose(new THREE.Vector3(ac.x, p.y + h + (cls.barrier ? 0.9 : 0.17) - 0.1, ac.z), new THREE.Quaternion().setFromAxisAngle(yAxis, yaw), new THREE.Vector3(armLen, 0.12, 0.12)));
          const hp = r.point(s, lat - side * armLen);
          const hy = p.y + h + (cls.barrier ? 0.9 : 0.17) - 0.25;
          heads.push(new THREE.Matrix4().compose(new THREE.Vector3(hp.x, hy, hp.z), new THREE.Quaternion().setFromAxisAngle(yAxis, yaw), new THREE.Vector3(0.9, 0.18, 0.45)));
          this.streetLights.push(new THREE.Vector3(hp.x, hy - 0.3, hp.z));
        }
      }
      // ガードパイプ（白）
      if (cls.sidewalk) {
        for (let s = seg.s0; s < s1; s += 2.5) {
          if (L.inBox(s, 1) || this.sidewalkGap(s, 1) && this.sidewalkGap(s, -1)) continue;
          for (const side of [1, -1]) {
            if (this.sidewalkGap(s, side)) continue;
            if (L.crosswalks.some(c => Math.abs(s - c.s) < 5)) continue;
            const p = r.point(s + 1.25, side * (cls.half + 0.35)); const a = r.at(s + 1.25);
            rails.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + 0.17 + 0.8, p.z), new THREE.Quaternion().setFromAxisAngle(yAxis, Math.atan2(a.tx, a.tz)), new THREE.Vector3(0.06, 0.06, 2.3)));
            rails.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + 0.17 + 0.45, p.z), new THREE.Quaternion().setFromAxisAngle(yAxis, Math.atan2(a.tx, a.tz)), new THREE.Vector3(0.06, 0.06, 2.3)));
            const pp = r.point(s, side * (cls.half + 0.35));
            rails.push(new THREE.Matrix4().compose(new THREE.Vector3(pp.x, pp.y + 0.17 + 0.42, pp.z), new THREE.Quaternion(), new THREE.Vector3(0.07, 0.84, 0.07)));
          }
        }
      }
    }
    const inst = (geo, mat, list, cast) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = !!cast; m.receiveShadow = true; this.group.add(m); return m; };
    inst(new THREE.CylinderGeometry(0.09, 0.13, 1, 8).translate(0, 0.5, 0), this.mPole, poles, true);
    inst(new THREE.BoxGeometry(1, 1, 1), this.mPole, arms, true);
    inst(new THREE.BoxGeometry(1, 1, 1), this.mLampHead, heads, false);
    inst(new THREE.BoxGeometry(1, 1, 1), this.mSteelWhite, rails, true);
  }

  buildTrees() {
    const r = this.route, L = this.layout, R = rng(11);
    const trunks = [], crowns = [], colors = [];
    const addTree = (x, y, z, sc, kind) => {
      const h = (4.5 + R() * 2.5) * sc;
      trunks.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sc, h, sc)));
      const cw = (kind === 'ginkgo' ? 2.4 : 3.2) * sc * (0.85 + R() * 0.3);
      crowns.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + h * 0.95, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6), new THREE.Vector3(cw, kind === 'ginkgo' ? cw * 2.1 : cw * 1.2, cw)));
      const c = new THREE.Color();
      if (kind === 'ginkgo') c.setHSL(0.12 + R() * 0.03, 0.75, 0.42 + R() * 0.1); else if (kind === 'pine') c.setHSL(0.3, 0.35, 0.18 + R() * 0.06); else c.setHSL(0.22 + R() * 0.08, 0.45, 0.25 + R() * 0.1);
      colors.push(c);
    };
    for (const seg of r.segments) {
      const cls = ROAD[seg.cls]; if (seg.cls !== 'arterial') continue;
      const s1 = Math.min(seg.s1, r.total);
      for (let s = seg.s0 + 5; s < s1; s += 11) {
        if (L.inBox(s, 4)) continue;
        if (this.shuto && s > this.shuto.s0 && s < this.shuto.s1) continue;
        for (const side of [1, -1]) {
          if (this.sidewalkGap(s, side)) continue;
          const p = r.point(s, side * (cls.half + cls.sidewalk - 1.0));
          addTree(p.x, p.y + 0.17, p.z, 0.9 + R() * 0.3, R() < 0.7 ? 'ginkgo' : 'zelkova');
          this.obstacles.push({ x: p.x, z: p.z, r: 0.4 });
        }
      }
    }
    // 公園の木
    const parkTrees = (cx, cz, w, d, n) => { for (let i = 0; i < n; i++) { const x = cx + (R() - 0.5) * w, z = cz + (R() - 0.5) * d; if (!this.occFree(x, z, 2)) continue; addTree(x, 0, z, 1.1 + R() * 0.8, R() < 0.3 ? 'pine' : 'zelkova'); } };
    parkTrees(1340, 470, 150, 140, 90); parkTrees(1380, 300, 90, 60, 30); parkTrees(2930, 1000, 140, 90, 50); parkTrees(3600, 1520, 120, 60, 30);
    this.treeCount = trunks.length;
    const tg = new THREE.CylinderGeometry(0.12, 0.2, 1, 6).translate(0, 0.5, 0);
    const tm = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.95 });
    const ti = new THREE.InstancedMesh(tg, tm, trunks.length); trunks.forEach((m, i) => ti.setMatrixAt(i, m)); ti.castShadow = true; this.group.add(ti);
    // 樹冠：ノイズで歪ませた多面体
    const blobs = [];
    for (const [ox, oy, oz, rr] of [[0, 0, 0, 0.42], [0.18, 0.12, 0.08, 0.3], [-0.16, 0.1, -0.1, 0.3], [0.05, 0.28, -0.05, 0.26], [-0.05, -0.12, 0.16, 0.28]]) blobs.push(new THREE.IcosahedronGeometry(rr, 3).translate(ox, oy, oz));
    let cg = mergeVertices(mergeGeometries(blobs.map(b => b.deleteAttribute('uv') && b)));
    const pa = cg.attributes.position;
    for (let i = 0; i < pa.count; i++) { V.fromBufferAttribute(pa, i); const n = Math.sin(V.x * 23.1 + V.y * 17.3) * Math.cos(V.z * 19.7 - V.y * 11.1); V.multiplyScalar(1 + n * 0.07); pa.setXYZ(i, V.x, V.y, V.z); }
    cg.computeVertexNormals();
    const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: false });
    const ci = new THREE.InstancedMesh(cg, cm, crowns.length); crowns.forEach((m, i) => { ci.setMatrixAt(i, m); ci.setColorAt(i, colors[i]); }); ci.castShadow = true; ci.receiveShadow = true; this.group.add(ci);
  }

  // ---------------- ビル群 ----------------
  buildCity(landmarkDistrict) {
    const r = this.route, wp = r.wp, R = rng(2024);
    const district = (s) => {
      if (s < wp.miyamasu.s) return { h0: 18, h1: 75, tall: 0.12, fac: [0, 1, 2, 5, 4], signs: true, fill: 0.95 };
      if (s < wp.roppongi.s) return { h0: 22, h1: 80, tall: 0.1, fac: [0, 1, 4, 5, 2], signs: true, fill: 0.95 };
      if (s < wp.iikura.s) return { h0: 18, h1: 55, tall: 0.05, fac: [1, 2, 3, 4], signs: true, fill: 0.9 };
      if (s < wp.shibakoen.s) return { h0: 7, h1: 22, tall: 0.0, fac: [3, 4, 1], signs: false, fill: 0.95, small: true };
      if (s < wp.hamamatsucho.s + 80) return { h0: 25, h1: 90, tall: 0.12, fac: [0, 1, 2, 5], signs: true, fill: 0.9 };
      if (s < wp.loopIn.s) return { h0: 14, h1: 60, tall: 0.08, fac: [3, 2, 1, 0], signs: false, fill: 0.85 };
      return { h0: 14, h1: 45, tall: 0.06, fac: [0, 2, 5, 3], signs: false, fill: 0.55 };
    };
    // 距離場のラスタライズ
    const cell = 24, ox = -900, oz = -800, NX = Math.ceil((4800 - ox) / cell), NZ = Math.ceil((2600 - oz) / cell);
    const dist = new Float32Array(NX * NZ).fill(1e9), nearS = new Float32Array(NX * NZ);
    const rad = 270;
    for (let i = 0; i < r.N; i += 5) {
      const x = r.xs[i], z = r.zs[i]; const gx0 = Math.floor((x - rad - ox) / cell), gx1 = Math.floor((x + rad - ox) / cell), gz0 = Math.floor((z - rad - oz) / cell), gz1 = Math.floor((z + rad - oz) / cell);
      for (let gx = Math.max(0, gx0); gx <= Math.min(NX - 1, gx1); gx++) for (let gz = Math.max(0, gz0); gz <= Math.min(NZ - 1, gz1); gz++) {
        const cx = ox + (gx + 0.5) * cell, cz = oz + (gz + 0.5) * cell; const d = Math.hypot(cx - x, cz - z); const k = gz * NX + gx;
        if (d < dist[k]) { dist[k] = d; nearS[k] = i * r.STEP; }
      }
    }
    const buckets = [[], [], [], [], [], []]; const roofs = []; const beacons = []; const boards = [];
    const yAxis = new THREE.Vector3(0, 1, 0);
    for (let gz = 0; gz < NZ; gz++) for (let gx = 0; gx < NX; gx++) {
      const k = gz * NX + gx; if (dist[k] > rad) continue;
      const s = nearS[k]; const D0 = district(s);
      if (R() > D0.fill) continue;
      const cx = ox + (gx + 0.5) * cell + (R() - 0.5) * 4, cz = oz + (gz + 0.5) * cell + (R() - 0.5) * 4;
      if (!this.isLand(cx, cz)) continue;
      const a = r.at(s); let yaw = Math.atan2(a.tx, a.tz);
      let w = D0.small ? 9 + R() * 8 : 14 + R() * 9, d = D0.small ? 9 + R() * 8 : 14 + R() * 9;
      let rad2 = 0.5 * Math.hypot(w, d) * 0.8;
      let tries = 0; while (!this.occFree(cx, cz, rad2) && tries < 3) { w *= 0.7; d *= 0.7; rad2 = 0.5 * Math.hypot(w, d) * 0.8; tries++; }
      if (!this.occFree(cx, cz, rad2) || w < 6) continue;
      const near = dist[k] < 60;
      let h = D0.h0 + Math.pow(R(), 1.6) * (D0.h1 - D0.h0);
      if (R() < D0.tall) h *= 1.6 + R() * 0.8;
      if (!near) h *= 0.85 + R() * 0.4;
      const ft = D0.fac[Math.floor(R() * D0.fac.length)];
      const q = new THREE.Quaternion().setFromAxisAngle(yAxis, yaw);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, -0.05, cz), q, new THREE.Vector3(w, h, d));
      const tint = new THREE.Color().setHSL(R() * 0.12, 0.08 + R() * 0.12, 0.72 + R() * 0.25);
      buckets[ft].push({ m: m, c: tint });
      // 屋上設備
      if (h < 90 && R() < 0.8) {
        const n = 1 + Math.floor(R() * 3);
        for (let i = 0; i < n; i++) { const rx = (R() - 0.5) * w * 0.6, rz = (R() - 0.5) * d * 0.6; const off = new THREE.Vector3(rx, 0, rz).applyQuaternion(q); roofs.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + off.x, h - 0.05, cz + off.z), q, new THREE.Vector3(2 + R() * 4, 1.2 + R() * 2.5, 2 + R() * 3))); }
      }
      if (h > 85) { const off = new THREE.Vector3(w * 0.45, 0, d * 0.45).applyQuaternion(q); beacons.push(new THREE.Vector3(cx + off.x, h + 0.6, cz + off.z)); beacons.push(new THREE.Vector3(cx - off.x, h + 0.6, cz - off.z)); }
      // 袖看板（道路側の面）
      if (D0.signs && near && R() < 0.55) {
        const toRoad = new THREE.Vector3(a.x - cx, 0, a.z - cz).normalize();
        const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), lft = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const useL = Math.abs(toRoad.dot(lft)) > Math.abs(toRoad.dot(fwd));
        const nrm = useL ? lft.clone().multiplyScalar(Math.sign(toRoad.dot(lft))) : fwd.clone().multiplyScalar(Math.sign(toRoad.dot(fwd)));
        const half = useL ? w / 2 : d / 2; const along = useL ? fwd : lft; const span = useL ? d / 2 : w / 2;
        const nb = 1 + Math.floor(R() * 2);
        for (let b = 0; b < nb; b++) {
          const off = nrm.clone().multiplyScalar(half + 0.9).addScaledVector(along, (R() - 0.5) * span * 1.6);
          const by = 5 + R() * Math.max(2, Math.min(h - 8, 18));
          const bq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), along.clone().multiplyScalar(R() < 0.5 ? 1 : -1));
          boards.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(cx + off.x, by, cz + off.z), bq, new THREE.Vector3(1.5, 5, 1)), cell: Math.floor(R() * 16) });
        }
      }
    }
    this.buildingMats = [];
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    for (let t = 0; t < 6; t++) {
      const list = buckets[t]; if (!list.length) continue;
      const ft = facadeTextures(t, 100 + t);
      const mat = new THREE.MeshStandardMaterial({ map: ft.map, roughnessMap: ft.roughnessMap, emissiveMap: ft.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: (t === 0 || t === 5) ? 0.25 : 0.0, envMapIntensity: 1.0 });
      patchFacade(mat);
      this.nightMats.push({ mat: mat, day: 0, night: 2.2, eve: 0.9 });
      const im = new THREE.InstancedMesh(box, mat, list.length);
      list.forEach((b, i) => { im.setMatrixAt(i, b.m); im.setColorAt(i, b.c); });
      im.castShadow = true; im.receiveShadow = true; this.group.add(im);
    }
    const rm = new THREE.MeshStandardMaterial({ color: 0x9a9a98, roughness: 0.7, metalness: 0.2 });
    const ri = new THREE.InstancedMesh(box, rm, Math.max(1, roofs.length)); roofs.forEach((m, i) => ri.setMatrixAt(i, m)); ri.castShadow = true; ri.receiveShadow = true; this.group.add(ri);
    // 航空障害灯（赤・点滅）
    this.beaconMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1a00, emissiveIntensity: 0 });
    const bi = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), this.beaconMat, Math.max(1, beacons.length)); beacons.forEach((p, i) => bi.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z))); this.group.add(bi);
    // 看板
    if (boards.length) {
      const atlas = signboardAtlas();
      const bm = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5, side: THREE.DoubleSide });
      const bg = new THREE.PlaneGeometry(1, 1); const cells = new Float32Array(boards.length);
      boards.forEach((b, i) => { cells[i] = b.cell; });
      bg.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 1));
      bm.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vec2 cuv = vec2((mod(aCell, 8.0) + uv.x) / 8.0, (1.0 - floor(aCell / 8.0) - 1.0 + uv.y) / 2.0);\n #ifdef USE_MAP\n vMapUv = cuv;\n #endif\n #ifdef USE_EMISSIVEMAP\n vEmissiveMapUv = cuv;\n #endif');
      };
      const bi2 = new THREE.InstancedMesh(bg, bm, boards.length); boards.forEach((b, i) => bi2.setMatrixAt(i, b.m)); bi2.castShadow = true; this.group.add(bi2);
      this.nightMats.push({ mat: bm, day: 0.15, night: 2.5, eve: 1.2 });
    }
    // 遠景の街並み
    this.farCity = this.buildFarCity(dist, nearS, NX, NZ, cell, ox, oz);
    this.buildingCount = buckets.reduce((a, b) => a + b.length, 0);
  }

  buildFarCity(distNear, nearS, NXn, NZn, celln, oxn, ozn) {
    const r = this.route, R = rng(99); const cell = 55; const ox = -1300, oz = -1300, NX = Math.ceil((5300 - ox) / cell), NZ = Math.ceil((3000 - oz) / cell);
    const dist = new Float32Array(NX * NZ).fill(1e9); const rad = 1300;
    for (let i = 0; i < r.N; i += 15) {
      const x = r.xs[i], z = r.zs[i];
      for (let gx = Math.max(0, Math.floor((x - rad - ox) / cell)); gx <= Math.min(NX - 1, Math.floor((x + rad - ox) / cell)); gx++) for (let gz = Math.max(0, Math.floor((z - rad - oz) / cell)); gz <= Math.min(NZ - 1, Math.floor((z + rad - oz) / cell)); gz++) {
        const cx = ox + (gx + 0.5) * cell, cz = oz + (gz + 0.5) * cell; const d = Math.hypot(cx - x, cz - z); const k = gz * NX + gx; if (d < dist[k]) dist[k] = d;
      }
    }
    const list = [[], []];
    for (let gz = 0; gz < NZ; gz++) for (let gx = 0; gx < NX; gx++) {
      const k = gz * NX + gx; const d = dist[k]; if (d < 300 || d > rad) continue;
      const cx = ox + (gx + 0.5) * cell + (R() - 0.5) * 20, cz = oz + (gz + 0.5) * cell + (R() - 0.5) * 20;
      if (!this.isLand(cx, cz) || R() < 0.15) continue;
      if (!this.occFree(cx, cz, 15)) continue;
      const odaiba = cx > BRIDGE.shoreE;
      const w = 18 + R() * 22, dd = 18 + R() * 22; let h = (odaiba ? 12 : 20) + Math.pow(R(), 2.2) * (odaiba ? 60 : 130);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, -0.05, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 0.3), new THREE.Vector3(w, h, dd));
      list[R() < 0.5 ? 0 : 1].push({ m: m, c: new THREE.Color().setHSL(0.08 + R() * 0.5, 0.05, 0.6 + R() * 0.3) });
    }
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const meshes = [];
    for (let t = 0; t < 2; t++) {
      const ft = facadeTextures(t === 0 ? 1 : 0, 300 + t);
      const mat = new THREE.MeshStandardMaterial({ map: ft.map, emissiveMap: ft.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.8, metalness: 0.1 });
      patchFacade(mat); this.nightMats.push({ mat: mat, day: 0, night: 2.0, eve: 0.8 });
      const im = new THREE.InstancedMesh(box, mat, Math.max(1, list[t].length)); list[t].forEach((b, i) => { im.setMatrixAt(i, b.m); im.setColorAt(i, b.c); });
      im.castShadow = false; im.receiveShadow = false; this.group.add(im); meshes.push(im);
    }
    this.farCount = list[0].length + list[1].length;
    return meshes;
  }

  setQuality(q) { this.q = q; if (this.farCity) for (const m of this.farCity) m.visible = q.farCity; }

  setNight(mode) {
    this.mode = mode;
    for (const n of this.nightMats) n.mat.emissiveIntensity = mode === 'night' ? n.night : mode === 'evening' ? n.eve : n.day;
  }

  update(dt, t) {
    if (this.water && this.water.normalMap) { this.water.normalMap.offset.x = t * 0.004; this.water.normalMap.offset.y = t * 0.0025; }
    if (this.beaconMat) this.beaconMat.emissiveIntensity = (Math.sin(t * 3.0) > 0.2 ? (this.mode === 'day' ? 2 : 8) : 0);
  }
}

// ビル外壁：インスタンスの拡大率から窓のUVを計算（窓が引き伸ばされない）
export function patchFacade(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', [
      '#include <uv_vertex>',
      '#ifdef USE_INSTANCING',
      ' vec3 fsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));',
      '#else',
      ' vec3 fsc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));',
      '#endif',
      ' vec2 frep = abs(normal.x) > 0.5 ? vec2(fsc.z, fsc.y) : (abs(normal.z) > 0.5 ? vec2(fsc.x, fsc.y) : vec2(0.0));',
      ' vec2 fuv = uv * frep / vec2(' + FACADE_TILE[0].toFixed(1) + ', ' + FACADE_TILE[1].toFixed(1) + ') + 0.004;',
      '#ifdef USE_MAP', ' vMapUv = fuv;', '#endif',
      '#ifdef USE_ROUGHNESSMAP', ' vRoughnessMapUv = fuv;', '#endif',
      '#ifdef USE_EMISSIVEMAP', ' vEmissiveMapUv = fuv;', '#endif',
    ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'facade';
}
