// 一般車（本線・交差道路）と歩行者（横断歩道・スクランブル・歩道）
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD } from './route.js';
import { buildNPC, pickNPCType } from './vehicles.js';
import { rng } from './textures.js';

const R = rng(777);

// ---------------- 歩行者モデル ----------------
function colored(geo, color) { const g = geo.toNonIndexed ? geo.toNonIndexed() : geo; const n = g.attributes.position.count; const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const SHIRTS = [0x2f4a7a, 0xd8d8d8, 0x222222, 0x8a2d2d, 0x5c6b4a, 0xc9a46a, 0x6b4a8a, 0x1f6f8b, 0xe0e0d0, 0x3a3a3a];
const PANTS = [0x1c2433, 0x2a2a2a, 0x4a4a52, 0x6b5a45, 0x1d3550];
let pedAssets = null;
function buildPedAssets() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const bodies = [];
  for (let i = 0; i < 12; i++) {
    const kid = i >= 9; const sc = kid ? 0.68 : 1;
    const shirt = new THREE.Color(SHIRTS[Math.floor(R() * SHIRTS.length)]); const skin = new THREE.Color().setHSL(0.07, 0.4, 0.62 + R() * 0.12); const hair = new THREE.Color(R() < 0.8 ? 0x141210 : 0x5a3a20);
    const parts = [];
    parts.push(colored(new THREE.BoxGeometry(0.42, 0.6, 0.24).translate(0, 1.2, 0), shirt));
    parts.push(colored(new THREE.SphereGeometry(0.12, 10, 8).translate(0, 1.66, 0), skin));
    parts.push(colored(new THREE.SphereGeometry(0.128, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.68, -0.01), kid ? new THREE.Color(0xffd400) : hair));
    parts.push(colored(new THREE.BoxGeometry(0.1, 0.55, 0.1).translate(-0.27, 1.17, 0), shirt));
    parts.push(colored(new THREE.BoxGeometry(0.1, 0.55, 0.1).translate(0.27, 1.17, 0), shirt));
    if (kid) parts.push(colored(new THREE.BoxGeometry(0.34, 0.36, 0.2).translate(0, 1.25, -0.22), new THREE.Color(R() < 0.5 ? 0xb01818 : 0x111111)));
    else if (R() < 0.3) parts.push(colored(new THREE.BoxGeometry(0.3, 0.35, 0.12).translate(0.3, 0.95, 0), new THREE.Color(0x3a2a1a)));
    const g = mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p)); g.scale(sc, sc, sc); g.computeVertexNormals();
    bodies.push({ geo: g, kid: kid, pants: new THREE.Color(PANTS[Math.floor(R() * PANTS.length)]) });
  }
  const leg = new THREE.BoxGeometry(0.14, 0.9, 0.14).translate(0, -0.45, 0);
  const legMats = PANTS.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  return { mat: mat, bodies: bodies, leg: leg, legMats: legMats };
}
function makePed(kidOnly) {
  if (!pedAssets) pedAssets = buildPedAssets();
  const A = pedAssets; const list = kidOnly ? A.bodies.filter(b => b.kid) : A.bodies.filter(b => !b.kid);
  const b = list[Math.floor(R() * list.length)];
  const g = new THREE.Group(); const body = new THREE.Mesh(b.geo, A.mat); body.castShadow = true; g.add(body);
  const sc = b.kid ? 0.68 : 1; const lm = A.legMats[Math.floor(R() * A.legMats.length)];
  const l1 = new THREE.Mesh(A.leg, lm), l2 = new THREE.Mesh(A.leg, lm); l1.position.set(-0.1 * sc, 0.9 * sc, 0); l2.position.set(0.1 * sc, 0.9 * sc, 0); l1.scale.setScalar(sc); l2.scale.setScalar(sc); l1.castShadow = l2.castShadow = true; g.add(l1, l2);
  return { g: g, l1: l1, l2: l2, kid: b.kid };
}

export class Traffic {
  constructor(scene, route, layout, world, signs) {
    this.scene = scene; this.route = route; this.L = layout; this.world = world; this.signs = signs;
    this.cars = []; this.cross = []; this.peds = []; this.groups = [];
    this.group = new THREE.Group(); scene.add(this.group);
    this.maxCars = 20; this.pedScale = 1;
    this.carPool = [];
    this.setupPedGroups();
  }
  lanes(s, dir) {
    const c = this.route.clsName(s);
    if (dir > 0) { if (c === 'narrow') return null; if (c === 'ramp') return [-2.2, 2.2]; return [1.75, 5.25]; }
    if (c === 'narrow' || c === 'ramp') return null; return [-1.75, -5.25];
  }
  getCar(rnd) {
    const t = pickNPCType(rnd); const m = buildNPC(t, rnd); this.group.add(m.root); return m;
  }
  freeCar(c) { this.group.remove(c.m.root); }
  reset() { for (const c of this.cars) this.freeCar(c); for (const c of this.cross) this.freeCar(c); this.cars = []; this.cross = []; for (const p of this.peds) p.fallen = 0; }

  spawn(pS) {
    for (let tries = 0; tries < 6 && this.cars.length < this.maxCars; tries++) {
      const dir = R() < 0.55 ? 1 : -1;
      let s = dir > 0 ? (R() < 0.75 ? pS + 90 + R() * 360 : pS - 150 + R() * 80) : pS + 100 + R() * 360;
      if (s < 5 || s > this.route.total - 5) continue;
      const ln = this.lanes(s, dir); if (!ln) continue;
      if (this.L.inBox(s, 8)) continue;
      const li = R() < 0.65 ? 1 : 0;
      if (this.cars.some(c => c.dir === dir && c.li === li && Math.abs(c.s - s) < 18)) continue;
      const m = this.getCar(R);
      const limit = this.route.limitAt(s) / 3.6;
      const car = { m: m, s: s, dir: dir, li: li, lat: ln[li], v: limit * 0.8, v0: limit * (0.8 + R() * 0.2) * (m.type === 'bus' || m.type === 'truck' ? 0.9 : 1), len: m.len, stopped: {}, hazard: 0, x: 0, z: 0, h: 0 };
      this.place(car); this.cars.push(car);
    }
  }
  place(c) {
    const r = this.route; const a = r.at(c.s); c.x = a.x + a.lx * c.lat; c.z = a.z + a.lz * c.lat; c.y = a.y;
    c.h = Math.atan2(a.tx, a.tz) + (c.dir < 0 ? Math.PI : 0);
    c.m.root.position.set(c.x, a.y, c.z); c.m.root.rotation.set(-Math.atan(a.grade) * c.dir, c.h, 0);
  }
  idm(v, v0, gap, dv) {
    const aMax = 1.6, b = 2.6, s0 = 2.5, T = 1.3;
    const ss = s0 + Math.max(0, v * T + v * dv / (2 * Math.sqrt(aMax * b)));
    return aMax * (1 - Math.pow(v / Math.max(1, v0), 4) - (gap > 0.1 ? (ss / gap) * (ss / gap) : 100));
  }

  update(dt, t, player, police) {
    const r = this.route; const pS = player.s;
    // 本線車両
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      const ln = this.lanes(c.s, c.dir);
      if (!ln || Math.abs(c.s - pS) > 480 || c.s < 2 || c.s > r.total - 2) { this.freeCar(c); this.cars.splice(i, 1); continue; }
      let gap = 1e9, lv = 0;
      for (const o of this.cars) { if (o === c || o.dir !== c.dir || o.li !== c.li) continue; const d = (o.s - c.s) * c.dir; if (d > 0 && d < gap + 0) { gap = d - (o.len + c.len) / 2; lv = o.v; } }
      // プレイヤー・パトカーを先行車として扱う
      const ahead = (s, lat, v, len) => { const d = (s - c.s) * c.dir; if (d > 0 && Math.abs(lat - c.lat) < 2.4) { const g = d - (len + c.len) / 2; if (g < gap) { gap = g; lv = v * c.dir; } } };
      ahead(pS, player.lat, Math.max(0, player.v), 4.4);
      if (police && police.active) ahead(police.s, police.lat, police.v, 4.9);
      // 信号・一時停止・横断歩道
      for (const X of this.L.intersections) {
        let stopS = null, state = null;
        if (c.dir > 0) { stopS = X.sStop; if (X.type === 'signal') state = X.state ? X.state.main : 'G'; }
        else { if (X.type !== 'signal') continue; stopS = X.corner ? X.sB + 8 : X.s + (X.s - X.sStop); state = X.state ? (X.corner ? X.state.cross : X.state.main) : 'G'; }
        const d = (stopS - c.s) * c.dir - c.len / 2;
        if (d < -1 || d > 90) continue;
        let mustStop = false;
        if (X.type === 'signal') { if (state === 'R') mustStop = d > -0.5; else if (state === 'Y') mustStop = d > c.v * c.v / (2 * 3.5); }
        else if (X.type === 'stop') { if (!c.stopped[X.id]) { mustStop = true; if (d < 2.5 && c.v < 0.3) { c.stopped[X.id] = t; } } else if (t - c.stopped[X.id] < 1.5) mustStop = true; }
        if (mustStop && d < gap) { gap = Math.max(0.01, d); lv = 0; }
      }
      for (const g of this.groups) {
        if (!g.cw || !g.active) continue; const d = (g.cw.s - c.s) * c.dir - c.len / 2 - g.cw.width / 2 - 1;
        if (d < -2 || d > 40) continue;
        if (g.peds.some(p => p.walking && Math.abs(p.w - c.lat) < 4.5)) { if (d < gap) { gap = Math.max(0.01, d); lv = 0; } }
      }
      let acc = this.idm(c.v, c.v0, gap, c.v - lv);
      if (c.hazard > 0) { c.hazard -= dt; acc = -6; }
      c.v = Math.max(0, c.v + Math.max(-8, acc) * dt);
      c.s += c.v * c.dir * dt;
      const tl = ln[c.li]; c.lat += (tl - c.lat) * Math.min(1, dt * 1.5);
      this.place(c);
    }
    if (this.cars.length < this.maxCars) this.spawn(pS);
    this.updateCross(dt, t, pS);
    this.updatePeds(dt, t, player);
  }

  // ---------------- 交差道路の車 ----------------
  updateCross(dt, t, pS) {
    const axes = this.world.crossAxes || [];
    for (const ax of axes) {
      const near = Math.abs(ax.X.s - pS) < 320;
      ax.timer = (ax.timer || 0) - dt;
      if (near && ax.timer <= 0 && !ax.X.scramble) {
        ax.timer = 2.5 + R() * 3.5;
        const dir = R() < 0.5 ? 1 : -1; const li = R() < 0.6 ? 1 : 0;
        const lanes = ax.half >= 7 ? [ax.half * 0.25, ax.half * 0.75] : [1.5, 1.5];
        const t0 = -dir * 110;
        if (!this.cross.some(c => c.ax === ax && c.dir === dir && c.li === li && Math.abs(c.t - t0) < 15) && this.cross.length < 16) {
          const m = this.getCar(R); const c = { m: m, ax: ax, dir: dir, li: li, lat: lanes[li], t: t0, v: 11, v0: 11 + R() * 3, len: m.len };
          this.cross.push(c);
        }
      }
    }
    for (let i = this.cross.length - 1; i >= 0; i--) {
      const c = this.cross[i]; const ax = c.ax;
      if (Math.abs(c.t) > 115 || Math.abs(ax.X.s - pS) > 400) { this.freeCar(c); this.cross.splice(i, 1); continue; }
      let gap = 1e9, lv = 0;
      for (const o of this.cross) { if (o === c || o.ax !== ax || o.dir !== c.dir || o.li !== c.li) continue; const d = (o.t - c.t) * c.dir; if (d > 0) { const g = d - (o.len + c.len) / 2; if (g < gap) { gap = g; lv = o.v; } } }
      const st = ax.X.state ? ax.X.state.cross : 'R';
      const stopT = -c.dir * ax.stopT; const d = (stopT - c.t) * c.dir - c.len / 2;
      if (d > -0.5 && d < 80) { if (st === 'R' || (st === 'Y' && d > c.v * c.v / 7)) { if (d < gap) { gap = Math.max(0.01, d); lv = 0; } } }
      const acc = this.idm(c.v, c.v0, gap, c.v - lv);
      c.v = Math.max(0, c.v + Math.max(-8, acc) * dt); c.t += c.v * c.dir * dt;
      const dx = ax.dx * c.dir, dz = ax.dz * c.dir; const lx = dz, lz = -dx;
      c.x = ax.x + ax.dx * c.t + lx * c.lat; c.z = ax.z + ax.dz * c.t + lz * c.lat; c.h = Math.atan2(dx, dz);
      c.m.root.position.set(c.x, ax.y, c.z); c.m.root.rotation.set(0, c.h, 0);
    }
  }

  // ---------------- 歩行者 ----------------
  setupPedGroups() {
    const r = this.route;
    for (const cw of this.L.crosswalks) {
      if (cw.X && cw.X.scramble) continue;
      this.groups.push({ cw: cw, n: cw.signal ? 5 : (cw.school ? 4 : 3), peds: [], active: false, school: !!cw.school, timer: 2 });
    }
    const X = this.L.intersections.find(x => x.scramble);
    if (X) this.groups.push({ scramble: X, n: 34, peds: [], active: false });
    this.groups.push({ sidewalk: true, n: 34, peds: [], active: false });
  }
  activate(g) {
    g.active = true; g.peds = [];
    const n = Math.round(g.n * this.pedScale);
    for (let i = 0; i < n; i++) {
      const p = makePed(g.school || (g.sidewalk && false));
      this.group.add(p.g);
      const ped = { mdl: p, w: 0, u: 0, walking: false, from: 0, to: 0, speed: 1.1 + R() * 0.5, wait: R() * 6, fallen: 0, phase: R() * 6 };
      if (g.cw) { const half = this.route.classAt(g.cw.s).half; ped.side = R() < 0.5 ? 1 : -1; ped.w = ped.side * (half + 1.2 + R() * 1.5); ped.u = (R() - 0.5) * (g.cw.width - 1); }
      else if (g.scramble) { ped.cx = R() < 0.5 ? 1 : -1; ped.cz = R() < 0.5 ? 1 : -1; ped.px = ped.cx * (16 + R() * 3); ped.pz = ped.cz * (12 + R() * 3); }
      else { this.respawnWalker(ped, true); }
      g.peds.push(ped);
    }
  }
  deactivate(g) { for (const p of g.peds) this.group.remove(p.mdl.g); g.peds = []; g.active = false; }
  respawnWalker(p, initial) {
    const r = this.route; const ps = this.playerS || 0;
    for (let k = 0; k < 10; k++) {
      const s = ps + (initial ? -40 + R() * 300 : 120 + R() * 180); const cls = r.classAt(s);
      if (!cls.sidewalk || s > r.total - 5) continue; const side = R() < 0.5 ? 1 : -1;
      if (this.world.sidewalkGap(s, side)) continue;
      p.s = s; p.side = side; p.latOff = cls.half + 1.3 + R() * Math.max(0.2, cls.sidewalk - 2.2); p.dir = R() < 0.5 ? 1 : -1; p.fallen = 0; return;
    }
    p.s = -9999;
  }
  setPedScale(k) { this.pedScale = k; for (const g of this.groups) if (g.active) { this.deactivate(g); } }

  updatePeds(dt, t, player) {
    const r = this.route; const pS = player.s; this.playerS = pS;
    for (const g of this.groups) {
      const gs = g.cw ? g.cw.s : g.scramble ? g.scramble.s : pS;
      const near = g.sidewalk ? true : (gs - pS < 380 && gs - pS > -120);
      if (near && !g.active) this.activate(g); else if (!near && g.active) this.deactivate(g);
      if (!g.active) continue;
      if (g.cw) this.updateCW(g, dt, t, player);
      else if (g.scramble) this.updateScramble(g, dt, t);
      else this.updateWalkers(g, dt, player);
    }
  }
  animate(p, dt, moving) {
    p.phase += dt * (moving ? 7 : 0);
    const a = moving ? Math.sin(p.phase) * 0.55 : 0;
    p.mdl.l1.rotation.x = a; p.mdl.l2.rotation.x = -a;
    if (p.fallen > 0) { p.fallen += dt; p.mdl.g.rotation.x = Math.min(Math.PI / 2, p.fallen * 6) * -1; }
  }
  updateCW(g, dt, t, player) {
    const r = this.route; const cw = g.cw; const half = r.classAt(cw.s).half; const a = r.at(cw.s);
    const X = cw.X; const st = X && X.state;
    const dist = cw.s - player.s;
    for (const p of g.peds) {
      if (p.fallen) { this.animate(p, dt, false); if (p.fallen > 6) { p.fallen = 0; p.mdl.g.rotation.x = 0; p.w = p.side * (half + 2); p.walking = false; } continue; }
      if (!p.walking) {
        p.wait -= dt;
        let go = false;
        if (cw.signal) go = st && st.pedMain === 'G' && p.wait <= 0;
        else if (p.wait <= 0) {
          const pv = player.v;
          // 遠くにいる時は渡り始める。中距離で接近中なら時々渡り始めて「止まれるか」を試す
          if (dist > 70 || dist < -8) go = R() < dt * 0.5;
          else if (dist > 28 && dist <= 70) go = R() < dt * 0.25;
          else go = pv < 1 && R() < dt * 0.8;
        }
        if (go) { p.walking = true; p.from = p.w; p.to = -Math.sign(p.w) * (half + 1.2 + R() * 1.5); }
      } else {
        const dir = Math.sign(p.to - p.w); p.w += dir * p.speed * dt;
        if ((dir > 0 && p.w >= p.to) || (dir < 0 && p.w <= p.to)) { p.w = p.to; p.walking = false; p.side = Math.sign(p.w); p.wait = cw.signal ? 1 + R() * 3 : 4 + R() * 8; }
      }
      this.animate(p, dt, p.walking);
      const x = a.x + a.lx * p.w + a.tx * p.u, z = a.z + a.lz * p.w + a.tz * p.u;
      p.x = x; p.z = z;
      p.mdl.g.position.set(x, a.y + (Math.abs(p.w) > half ? 0.17 : 0.02), z);
      const fx = p.walking ? a.lx * Math.sign(p.to - p.w) : -a.lx * Math.sign(p.w), fz = p.walking ? a.lz * Math.sign(p.to - p.w) : -a.lz * Math.sign(p.w);
      p.mdl.g.rotation.y = Math.atan2(fx, fz);
    }
  }
  updateScramble(g, dt, t) {
    const X = g.scramble; const r = this.route; const a = r.at(X.s); const st = X.state;
    for (const p of g.peds) {
      if (p.fallen) { this.animate(p, dt, false); if (p.fallen > 6) { p.fallen = 0; p.mdl.g.rotation.x = 0; p.walking = false; } continue; }
      if (!p.walking) {
        p.wait -= dt;
        if (st && st.scr && st.pedMain === 'G' && p.wait <= 0) {
          const k = R(); let nx = p.cx, nz = p.cz;
          if (k < 0.33) nx = -p.cx; else if (k < 0.66) nz = -p.cz; else { nx = -p.cx; nz = -p.cz; }
          p.tx = nx * (16 + R() * 3); p.tz = nz * (12 + R() * 3); p.cx = nx; p.cz = nz; p.walking = true;
        }
      } else {
        const dx = p.tx - p.px, dz = p.tz - p.pz, d = Math.hypot(dx, dz);
        if (d < 0.2) { p.walking = false; p.wait = R() * 4; }
        else { const sp = Math.min(d, p.speed * dt); p.px += dx / d * sp; p.pz += dz / d * sp; p.face = Math.atan2(dx, dz); }
      }
      this.animate(p, dt, p.walking);
      // ローカル座標(px: 進行方向, pz: 左方向)
      const x = a.x + a.tx * p.px + a.lx * p.pz, z = a.z + a.tz * p.px + a.lz * p.pz;
      p.x = x; p.z = z; p.w = p.pz; p.u = p.px;
      const onRoad = Math.abs(p.pz) < 7 || Math.abs(p.px) < 9;
      p.mdl.g.position.set(x, a.y + (onRoad ? 0.02 : 0.17), z);
      if (p.walking) { const lx = Math.cos(p.face), lz = Math.sin(p.face); const wx = a.tx * Math.sin(p.face) * 0 + (a.tx * (p.tx - p.px) + a.lx * (p.tz - p.pz)), wz = (a.tz * (p.tx - p.px) + a.lz * (p.tz - p.pz)); p.mdl.g.rotation.y = Math.atan2(wx, wz); }
    }
  }
  updateWalkers(g, dt, player) {
    const r = this.route;
    for (const p of g.peds) {
      if (p.fallen) { this.animate(p, dt, false); if (p.fallen > 6) { p.mdl.g.rotation.x = 0; this.respawnWalker(p, false); } continue; }
      if (p.s < player.s - 70 || p.s > player.s + 320 || p.s < 0) this.respawnWalker(p, false);
      if (p.s < 0) { p.mdl.g.visible = false; continue; }
      p.mdl.g.visible = true;
      p.s += p.dir * p.speed * dt;
      if (this.world.sidewalkGap(p.s, p.side) || !r.classAt(p.s).sidewalk) { p.dir *= -1; p.s += p.dir * 0.5; }
      const a = r.at(p.s); const lat = p.side * p.latOff;
      p.x = a.x + a.lx * lat; p.z = a.z + a.lz * lat; p.w = lat;
      p.mdl.g.position.set(p.x, a.y + 0.17, p.z); p.mdl.g.rotation.y = Math.atan2(a.tx * p.dir, a.tz * p.dir);
      this.animate(p, dt, true);
    }
  }
  allPeds() { const out = []; for (const g of this.groups) if (g.active) for (const p of g.peds) out.push({ p: p, g: g }); return out; }
}
