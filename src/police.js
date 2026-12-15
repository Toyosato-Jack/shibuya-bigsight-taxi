// パトカー：違反が溜まると出動し、サイレンを鳴らして追跡。停止させて反則切符 or 検挙
import * as THREE from 'three';
import { buildPolice } from './vehicles.js';

export class Police {
  constructor(scene, route) {
    this.route = route; this.m = buildPolice(); this.m.root.visible = false; scene.add(this.m.root);
    this.active = false; this.state = 'idle'; this.s = 0; this.lat = 0; this.v = 0; this.t = 0; this.wheel = 0; this.h = 0; this.x = 0; this.z = 0;
  }
  dispatch(player) {
    if (this.active) { if (this.state === 'leaving') this.state = 'chase'; return; }
    this.active = true; this.state = 'chase'; this.t = 0; this.followT = 0; this.orderT = 0; this.ordered = false;
    this.s = Math.max(1, player.s - 170); this.lat = this.route.classAt(this.s).oneWay ? 0 : 1.75; this.v = Math.max(15, player.v + 6);
    this.m.root.visible = true;
  }
  leave() { this.state = 'leaving'; }
  reset() { this.active = false; this.state = 'idle'; this.m.root.visible = false; for (const l of this.m.lights) l.intensity = 0; for (const r of this.m.red) r.emissiveIntensity = 0; }
  update(dt, player, traffic, night) {
    if (!this.active) return null;
    this.t += dt; const r = this.route; let event = null;
    const cls = r.classAt(this.s);
    const gap = player.s - this.s;
    let targetV, targetLat;
    if (this.state === 'chase') {
      targetV = THREE.MathUtils.clamp(player.v + (gap - 10) * 0.6, 0, 36);
      if (gap > 30) { targetLat = cls.oneWay ? 0 : (cls.lanes ? cls.lanes[0] : 1.75); }
      else targetLat = player.lat;
      // 前方の一般車を避ける
      for (const c of traffic.cars) { const d = (c.s - this.s) * c.dir; if (c.dir > 0 && d > 0 && d < 16 && Math.abs(c.lat - this.lat) < 2.2) { targetLat = c.lat > 3 ? c.lat - 3.6 : c.lat + 3.4; } }
      if (gap > 3 && gap < 16 && Math.abs(player.lat - this.lat) < 3.5) { this.followT += dt; } else this.followT = Math.max(0, this.followT - dt * 0.5);
      if (this.followT > 1.2 && !this.ordered) { this.ordered = true; event = 'order'; this.orderT = 0; }
      if (this.ordered) {
        this.orderT += dt;
        if (Math.abs(player.v) < 0.5 && gap < 22 && gap > -6) { this.state = 'stopped'; this.stopT = 0; event = 'caught'; }
        else if (this.orderT > 22) { event = 'flee'; this.orderT = 0; }
      }
      if (gap < -5) targetV = Math.max(0, player.v - 3);
    } else if (this.state === 'stopped') {
      this.stopT += dt; targetV = THREE.MathUtils.clamp((gap - 9) * 0.8, 0, 5); targetLat = player.lat;
    } else { // leaving
      targetV = 22; targetLat = cls.oneWay ? 0 : 1.75;
      if (this.s - player.s > 260 || this.s > r.total - 10) { this.reset(); return 'gone'; }
    }
    const acc = THREE.MathUtils.clamp((targetV - this.v) * 1.5, -9, 5);
    this.v = Math.max(0, this.v + acc * dt); this.s = Math.min(r.total - 1, this.s + this.v * dt);
    const half = cls.half - 1.0; targetLat = THREE.MathUtils.clamp(targetLat, -half, half);
    this.lat += (targetLat - this.lat) * Math.min(1, dt * 1.2);
    // 姿勢
    const a = r.at(this.s); this.x = a.x + a.lx * this.lat; this.z = a.z + a.lz * this.lat;
    const look = r.at(Math.min(r.total, this.s + 6)); const lx = look.x + look.lx * (this.lat + (targetLat - this.lat) * 0.5), lz = look.z + look.lz * (this.lat + (targetLat - this.lat) * 0.5);
    this.h = Math.atan2(lx - this.x, lz - this.z);
    this.m.root.position.set(this.x, a.y, this.z); this.m.root.rotation.set(0, this.h, 0); this.m.body.rotation.x = -Math.atan(a.grade);
    this.wheel += this.v * dt / 0.33; for (const w of this.m.wheels) w.wh.rotation.x = this.wheel;
    // 赤色灯（交互点滅）
    const siren = this.state !== 'leaving';
    const ph = Math.floor(this.t * 6) % 4; const on1 = siren && (ph === 0 || ph === 2) , on2 = siren && (ph === 1 || ph === 3);
    this.m.red[0].emissiveIntensity = on1 ? 14 : 0.3; this.m.red[1].emissiveIntensity = on2 ? 14 : 0.3;
    const li = night ? 40 : 12; this.m.lights[0].intensity = on1 ? li : 0; this.m.lights[1].intensity = on2 ? li : 0;
    return event;
  }
  distanceTo(player) { return Math.hypot(this.x - player.x, this.z - player.z); }
  circles() { const fx = Math.sin(this.h), fz = Math.cos(this.h); return [{ x: this.x + fx * 1.4, z: this.z + fz * 1.4, r: 1.0 }, { x: this.x - fx * 1.4, z: this.z - fz * 1.4, r: 1.0 }]; }
}
