// 交通ルール判定：速度超過・信号無視・一時不停止・逆走・歩道走行・進入禁止・横断歩行者妨害・合図不履行・駐車違反・事故
import { VIOLATIONS, POLICE_DISPATCH_POINTS } from './config.js';
import { ROAD } from './route.js';

export class Rules {
  constructor(route, layout, world, onViolation) {
    this.route = route; this.L = layout; this.world = world; this.cb = onViolation; this.reset();
  }
  reset() {
    this.records = []; this.points = 0; this.pending = 0; this.fines = 0;
    this.spd = { t: 0, band: 0, cool: 0, rec: null }; this.wrongSideT = 0; this.wrongSideEp = false; this.wrongWayT = 0; this.wrongWayEp = false;
    this.sidewalkT = 0; this.sidewalkEp = false; this.stubDone = new Set(); this.turnOk = {}; this.turnWarn = {}; this.turnDone = new Set();
    this.stopMin = {}; this.stopDone = new Set(); this.parkT = 0; this.parkDone = new Set(); this.crashCool = 0; this.cwDone = new Set(); this.redDone = new Set();
    this.overLimit = false; this.excess = 0;
  }
  add(key, extra) {
    const V = VIOLATIONS[key];
    const rec = { key: key, name: V.name, points: V.points, fine: V.fine, red: !!V.red, t: this.time, extra: extra || '' };
    this.records.push(rec); this.points += V.points; this.pending += V.points; this.fines += V.fine;
    this.cb(rec);
    return rec;
  }
  remove(rec) { const i = this.records.indexOf(rec); if (i >= 0) { this.records.splice(i, 1); this.points -= rec.points; this.pending -= rec.points; this.fines -= rec.fine; } }
  needPolice() { return this.pending >= POLICE_DISPATCH_POINTS || this.records.some(r => r.red && !r.ticketed); }
  ticketed() { for (const r of this.records) r.ticketed = true; this.pending = 0; }

  update(dt, t, p, frozen) {
    this.time = t; const r = this.route; const s = p.s; const front = s + 2.0; const prevFront = p.prevS + 2.0;
    const cls = r.classAt(s); const kmh = p.v * 3.6; const limit = r.limitAt(s);
    // 速度超過
    this.excess = kmh - limit; this.overLimit = this.excess > 0.5;
    const band = this.excess >= 30 ? 5 : this.excess >= 25 ? 4 : this.excess >= 20 ? 3 : this.excess >= 15 ? 2 : this.excess >= 10 ? 1 : 0;
    if (band > 0) {
      this.spd.t += dt; this.spd.cool = 0;
      if (this.spd.t > 1.2 && band > this.spd.band) {
        if (this.spd.rec) this.remove(this.spd.rec);
        this.spd.band = band; this.spd.rec = this.add('speed' + band, '制限' + limit + 'km/h → ' + Math.round(kmh) + 'km/h');
      }
    } else if (this.excess < 5) { this.spd.cool += dt; if (this.spd.cool > 3) { this.spd = { t: 0, band: 0, cool: 0, rec: null }; } }
    // 信号無視・一時不停止
    for (const X of this.L.intersections) {
      if (X.type === 'signal' && prevFront < X.sStop && front >= X.sStop && p.v > 0.5 && !this.redDone.has(X.id + Math.floor(t / 40))) {
        if (X.state && X.state.main === 'R') { this.redDone.add(X.id + Math.floor(t / 40)); this.add('signal', X.name ? X.name + '交差点' : ''); }
      }
      if (X.type === 'stop') {
        if (front > X.sStop - 18 && front < X.sStop + 0.8) { this.stopMin[X.id] = Math.min(this.stopMin[X.id] == null ? 99 : this.stopMin[X.id], Math.abs(p.v)); }
        if (prevFront < X.sStop + 0.8 && front >= X.sStop + 0.8 && !this.stopDone.has(X.id)) {
          this.stopDone.add(X.id);
          if ((this.stopMin[X.id] == null ? 99 : this.stopMin[X.id]) > 0.6) this.add('stop', '「止まれ」で完全停止しませんでした');
          else this.cb({ info: true, text: '一時停止 OK！', good: true });
        }
      }
    }
    // 合図不履行（右左折）：交差点の 120m 手前から曲がり終わりまでに正しいウインカーが出ていれば OK。
    // 出ていなければまず警告、曲がり終わっても出ていなければ違反。
    for (const T of this.L.turns) {
      const X = T.X; const ws = X.sA - 120, we = X.sB + 6;
      if (s > ws && s < we && p.signal === T.dir) this.turnOk[X.id] = true;
      if (s > X.sA - 70 && s < X.sA && !this.turnOk[X.id] && !this.turnWarn[X.id] && p.v > 0.5) { this.turnWarn[X.id] = true; this.cb({ info: true, warn: true, text: 'ウインカーを出しましょう（' + (T.dir === 'R' ? '右' : '左') + 'ウインカー：画面下のボタン / ' + (T.dir === 'R' ? 'E' : 'Q') + ' キー）' }); }
      if (p.prevS < we && s >= we && !this.turnDone.has(X.id)) {
        this.turnDone.add(X.id);
        if (!this.turnOk[X.id]) this.add('turnSignal', (T.dir === 'R' ? '右折' : '左折') + 'の合図なし'); else this.cb({ info: true, text: 'ウインカー OK！', good: true });
      }
    }
    // 右側通行（はみ出し）・逆走
    const inBox = this.L.inBox(s, 0);
    if (!cls.oneWay && p.lat < -0.5 && p.v > 2 && !inBox) { this.wrongSideT += dt; if (this.wrongSideT > 1.5 && !this.wrongSideEp) { this.wrongSideEp = true; this.add('wrongSide', 'センターライン（黄色）をはみ出しました'); } }
    else if (p.lat > 0.5 || cls.oneWay) { this.wrongSideT = 0; this.wrongSideEp = false; }
    const a = r.at(s); const f = p.fwd; const dot = (f.x * a.tx + f.z * a.tz) * p.v;
    if (dot < -2) { this.wrongWayT += dt; if (this.wrongWayT > 1.5 && !this.wrongWayEp) { this.wrongWayEp = true; this.add('wrongWay', cls.oneWay ? '一方通行を逆走' : '逆走'); } }
    else if (dot > 1) { this.wrongWayT = 0; this.wrongWayEp = false; }
    // 歩道走行
    if (p.onSidewalk && Math.abs(p.v) > 0.5) { this.sidewalkT += dt; if (this.sidewalkT > 0.4 && !this.sidewalkEp) { this.sidewalkEp = true; this.add('sidewalk'); } }
    else if (!p.onSidewalk) { this.sidewalkT = 0; this.sidewalkEp = false; }
    // 進入禁止
    if (p.inStub && p.inStub.noEntry && Math.abs(p.lat) > cls.half + 1.8 && !this.stubDone.has(p.inStub.s)) { this.stubDone.add(p.inStub.s); this.add('noEntry', '進入禁止の道路に進入'); }
    // 駐車違反
    const pz = this.L.parking.find(z => s > z.s0 && s < z.s1);
    if (pz && Math.abs(p.v) < 0.3 && !frozen) {
      const nearStop = this.L.intersections.some(X => X.sStop - s < 45 && X.sStop - s > -2) || this.L.crosswalks.some(c => c.s - s < 35 && c.s - s > -2);
      if (!nearStop && !this.blocked) { this.parkT += dt; if (this.parkT > 8 && !this.parkDone.has(pz.s0)) { this.parkDone.add(pz.s0); this.add('parking', pz.key === 'nostopping' ? '駐停車禁止区間で停車' : '駐車禁止区間で停車'); } }
    } else this.parkT = 0;
    if (this.crashCool > 0) this.crashCool -= dt;
  }
  // 横断歩道の通過チェック（歩行者がいたら妨害）
  crosswalkCheck(p, groups) {
    const front = p.s + 2.0, prev = p.prevS + 2.0;
    for (const g of groups) {
      if (!g.active || !g.cw) continue; const cw = g.cw; const half = this.route.classAt(cw.s).half;
      if (prev < cw.s && front >= cw.s && p.v > 0.5) {
        const k = cw.id + Math.floor(this.time / 30);
        if (this.cwDone.has(k)) continue;
        if (g.peds.some(q => !q.fallen && q.walking && Math.abs(q.w) < half + 0.3)) { this.cwDone.add(k); this.add('pedestrian', '横断中の歩行者がいました'); }
      }
    }
  }
  crash(what) { if (this.crashCool > 0) return false; this.crashCool = 4; this.add('crash', what); return true; }
}
