// プレイヤーのタクシー：アーケード寄りの自転車モデル物理 ＋ カメラ
import * as THREE from 'three';
import { ROAD } from './route.js';

export class Player {
  constructor(route, layout, world, model) {
    this.route = route; this.layout = layout; this.world = world; this.m = model;
    this.obsHash = new Map();
    for (const o of world.obstacles) { const k = Math.floor(o.x / 20) + ',' + Math.floor(o.z / 20); let a = this.obsHash.get(k); if (!a) this.obsHash.set(k, a = []); a.push(o); }
    this.reset();
  }
  reset() {
    const r = this.route; const s = 6, lat = 5.25;
    const p = r.point(s, lat); this.x = p.x; this.z = p.z; this.y = p.y;
    this.h = r.heading(s); this.v = 0; this.steer = 0; this.s = s; this.lat = lat; this.idx = Math.floor(s / r.STEP);
    this.prevS = s; this.longA = 0; this.latA = 0; this.yawRate = 0; this.signal = null; this.signalT = 0; this.blink = 0;
    this.wallHit = 0; this.braking = false; this.frozen = 0; this.odo = 0; this.inStub = null; this.onSidewalk = false; this.roll = 0; this.pitch = 0;
    this.wheelSpin = 0; this.skid = 0;
    this.sync();
  }
  get fwd() { return { x: Math.sin(this.h), z: Math.cos(this.h) }; }
  update(dt, inp) {
    const r = this.route;
    let thr = inp.throttle, brk = inp.brake, st = inp.steer;
    if (this.frozen > 0) { this.frozen -= dt; thr = 0; brk = 1; }
    const v = this.v;
    // 駆動・制動
    let a = 0;
    if (thr > 0) { if (v >= -0.3) a += thr * 3.6 * Math.max(0.15, 1 - v / 36); else a += thr * 8; }
    if (brk > 0) { if (v > 0.3) a -= brk * 8.5; else if (inp.reverse) a -= brk * 2.5; else a -= Math.sign(v) * Math.min(Math.abs(v) / dt, 8); }
    a -= 0.00042 * v * Math.abs(v) * 1.0 + 0.12 * Math.sign(v) * (Math.abs(v) > 0.05 ? 1 : 0);
    a -= 9.8 * (r.grade[Math.min(r.N - 1, this.idx)] || 0) * 0.55;
    let nv = v + a * dt;
    if (inp.reverse && brk > 0 && v <= 0.3) nv = Math.max(nv, -5); else if (v >= 0 && nv < 0 && !(inp.reverse && brk > 0)) nv = 0;
    if (Math.abs(nv) < 0.02 && thr === 0) nv = 0;
    this.longA = (nv - v) / dt; this.v = nv; this.braking = brk > 0 && v > 0.3;
    // ステアリング
    const maxSteer = 0.6 / (1 + Math.abs(nv) / 9);
    const target = st * maxSteer; const rate = 2.4 * dt;
    this.steer += THREE.MathUtils.clamp(target - this.steer, -rate, rate);
    let yaw = nv / 2.75 * Math.tan(this.steer);
    const latMax = 7.5; if (Math.abs(nv) > 1) yaw = THREE.MathUtils.clamp(yaw, -latMax / Math.abs(nv), latMax / Math.abs(nv));
    this.yawRate = yaw; this.latA = yaw * nv;
    this.skid = Math.max(0, Math.abs(this.latA) - 6) + (this.braking && brk > 0.8 && nv > 12 ? 2 : 0);
    this.h += yaw * dt;
    this.x += Math.sin(this.h) * nv * dt; this.z += Math.cos(this.h) * nv * dt;
    this.odo += Math.abs(nv) * dt;
    // ルートへの射影・壁
    this.prevS = this.s;
    const pr = r.project(this.x, this.z, this.idx, this.y);
    this.idx = pr.i; this.s = pr.s; this.lat = pr.lat; const A = pr.a;
    const cls = r.classAt(this.s);
    let maxL = cls.barrier ? cls.half - 0.95 : cls.half + cls.sidewalk + 0.4;
    let minL = -maxL;
    this.inStub = null;
    for (const b of this.layout.stubs) {
      if (Math.abs(this.s - b.s) < 3.2 && b.side * this.lat > cls.half) { this.inStub = b; if (b.side > 0) maxL = cls.half + b.len; else minL = -(cls.half + b.len); }
    }
    let hit = 0;
    if (this.lat > maxL) { hit = this.lat - maxL; this.x -= A.lx * hit; this.z -= A.lz * hit; this.lat = maxL; }
    else if (this.lat < minL) { hit = minL - this.lat; this.x += A.lx * hit; this.z += A.lz * hit; this.lat = minL; }
    if (this.inStub && Math.abs(this.lat) > cls.half + 0.5) { const d = this.s - this.inStub.s; if (Math.abs(d) > 2.2) { const k = d - Math.sign(d) * 2.2; this.x -= A.tx * k; this.z -= A.tz * k; hit = Math.max(hit, Math.abs(k)); } }
    if (hit > 0.02) { const imp = Math.abs(this.v); this.v *= 0.55; this.wallHit = imp; const th = Math.atan2(A.tx, A.tz); let dh = th - this.h; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2; if (Math.abs(dh) < Math.PI / 2) this.h += dh * 0.3; }
    // 柱・街路樹
    const k0 = Math.floor(this.x / 20), k1 = Math.floor(this.z / 20);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const arr = this.obsHash.get((k0 + i) + ',' + (k1 + j)); if (!arr) continue;
      for (const o of arr) {
        if (o.yTop != null && this.y > o.yTop) continue;
        for (const off of [1.3, -1.3, 0]) {
          const cx = this.x + Math.sin(this.h) * off, cz = this.z + Math.cos(this.h) * off;
          const dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz), m = o.r + 0.9;
          if (d < m && d > 1e-4) { const push = m - d; this.x += dx / d * push; this.z += dz / d * push; this.wallHit = Math.max(this.wallHit, Math.abs(this.v)); this.v *= 0.5; }
        }
      }
    }
    // 高さ・姿勢
    const side = this.lat > 0 ? 1 : -1;
    this.onSidewalk = !cls.barrier && cls.sidewalk > 0 && Math.abs(this.lat) > cls.half + 0.3 && !this.layout.inBox(this.s, 0) && !this.world.sidewalkGap(this.s, side) && !this.inStub;
    const ty = A.y + (this.onSidewalk ? 0.17 : 0);
    this.y += (ty - this.y) * Math.min(1, dt * 12);
    this.pitch += (-Math.atan(A.grade) - this.longA * 0.006 - this.pitch) * Math.min(1, dt * 6);
    this.roll += (-this.latA * 0.01 - this.roll) * Math.min(1, dt * 5);
    // ウインカー
    if (this.signal) { this.signalT += dt; this.blink += dt; if (this.signalT > 25) this.signal = null; }
    this.wheelSpin += nv * dt / 0.33;
    this.sync();
  }
  setSignal(d) { this.signal = this.signal === d ? null : d; this.signalT = 0; this.blink = 0; }
  sync() {
    const m = this.m;
    m.root.position.set(this.x, this.y, this.z); m.root.rotation.set(0, this.h, 0);
    m.body.rotation.set(this.pitch, 0, this.roll);
    for (const w of m.wheels) { w.wh.rotation.x = this.wheelSpin; if (w.front) w.piv.rotation.y = this.steer; }
    m.mats.tail.emissiveIntensity = this.braking ? 8 : (this.nightTail || 0.4);
    const on = this.signal && (Math.floor(this.blink * 2.5) % 2 === 0);
    for (const mm of m.mats.turnL) mm.emissiveIntensity = on && this.signal === 'L' ? 8 : 0;
    for (const mm of m.mats.turnR) mm.emissiveIntensity = on && this.signal === 'R' ? 8 : 0;
  }
  // 当たり判定用の円（前後2つ）
  circles() { const f = this.fwd; return [{ x: this.x + f.x * 1.25, z: this.z + f.z * 1.25, r: 0.95 }, { x: this.x - f.x * 1.25, z: this.z - f.z * 1.25, r: 0.95 }]; }
}

export class CameraRig {
  constructor(camera) { this.cam = camera; this.mode = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.init = false; this.modes = ['追従', '遠景', '運転席', 'シネマ']; }
  next() { this.mode = (this.mode + 1) % this.modes.length; this.init = false; return this.modes[this.mode]; }
  update(dt, p, t) {
    const f = p.fwd; const cam = this.cam;
    const speed = Math.abs(p.v);
    let desired, look, fov = 58 + Math.min(14, speed * 0.35);
    if (this.mode === 0) { desired = new THREE.Vector3(p.x - f.x * 7.2, p.y + 2.8, p.z - f.z * 7.2); look = new THREE.Vector3(p.x + f.x * 5, p.y + 1.2, p.z + f.z * 5); }
    else if (this.mode === 1) { desired = new THREE.Vector3(p.x - f.x * 13, p.y + 6, p.z - f.z * 13); look = new THREE.Vector3(p.x + f.x * 8, p.y + 1, p.z + f.z * 8); }
    else if (this.mode === 2) {
      const lx = Math.cos(p.h), lz = -Math.sin(p.h);
      desired = new THREE.Vector3(p.x + f.x * 0.25 - lx * 0.38, p.y + 1.52, p.z + f.z * 0.25 - lz * 0.38);
      look = new THREE.Vector3(p.x + f.x * 20 - lx * 0.38, p.y + 1.2, p.z + f.z * 20 - lz * 0.38); fov = 68;
    } else {
      const a = t * 0.15; const R = 12 + Math.sin(t * 0.2) * 4;
      desired = new THREE.Vector3(p.x + Math.cos(a) * R, p.y + 3 + Math.sin(t * 0.3) * 1.5, p.z + Math.sin(a) * R); look = new THREE.Vector3(p.x, p.y + 1, p.z);
    }
    if (!this.init) { this.pos.copy(desired); this.look.copy(look); this.init = true; }
    const k = this.mode === 2 ? 1 : 1 - Math.exp(-dt * 6);
    this.pos.lerp(desired, k); this.look.lerp(look, this.mode === 2 ? 1 : 1 - Math.exp(-dt * 10));
    cam.position.copy(this.pos); cam.lookAt(this.look);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
  }
}
