// 道路標識（インスタンシング）・信号機・方面案内・路面標示
import * as THREE from 'three';
import { ROAD } from './route.js';
import { signCanvas, signBackCanvas, guideCanvas, nameplateCanvas, decalCanvas, tex, canvas } from './textures.js';
import { FONT } from './config.js';

const UP = new THREE.Vector3(0, 1, 0);
const qYaw = (yaw) => new THREE.Quaternion().setFromAxisAngle(UP, yaw);

function pedIcon(walk, color) {
  const c = canvas(128, 128), ctx = c.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(64, 26, 11, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(64, 42); ctx.lineTo(64, 78); ctx.stroke();
  if (walk) { ctx.beginPath(); ctx.moveTo(64, 78); ctx.lineTo(44, 112); ctx.moveTo(64, 78); ctx.lineTo(86, 110); ctx.moveTo(64, 50); ctx.lineTo(42, 72); ctx.moveTo(64, 50); ctx.lineTo(88, 66); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(58, 78); ctx.lineTo(56, 114); ctx.moveTo(70, 78); ctx.lineTo(72, 114); ctx.moveTo(56, 48); ctx.lineTo(48, 80); ctx.moveTo(72, 48); ctx.lineTo(80, 80); ctx.stroke(); }
  return tex(c, true);
}

export class Signs {
  constructor(scene, route, layout, nightMats) {
    this.scene = scene; this.route = route; this.L = layout; this.nightMats = nightMats;
    this.g = new THREE.Group(); scene.add(this.g);
    this.mPole = new THREE.MeshStandardMaterial({ color: 0x9ea3a8, roughness: 0.4, metalness: 0.85 });
    this.mHousing = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.5, metalness: 0.6 });
    this.poles = []; this.beams = [];
    this.byKey = {};
    this.signList = []; // HUD用（次の標識）
    this.placeSigns();
    this.placeGuides();
    this.buildSignals();
    this.buildDecals();
    this.buildGoal();
    this.flushPoles();
  }

  signPos(s, lat, side) {
    const r = this.route; const cls = r.classAt(s);
    const l = lat != null ? lat : side * (cls.half + (cls.barrier ? 0.3 : 0.8));
    const p = r.point(s, l); const base = cls.barrier ? 0.95 : (cls.sidewalk ? 0.17 : 0.0);
    return { p: p, base: base, cls: cls };
  }
  addSign(key, pos, yaw, h, size) {
    (this.byKey[key] = this.byKey[key] || []).push(new THREE.Matrix4().compose(new THREE.Vector3(pos.x + Math.sin(yaw) * 0.07, pos.y + h, pos.z + Math.cos(yaw) * 0.07), qYaw(yaw), new THREE.Vector3(size, size, 1)));
  }
  placeSigns() {
    const r = this.route;
    for (const sg of this.L.signs) {
      const h = sg.h || 2.5; const size = sg.key.indexOf('aux') === 0 ? 0.95 : (sg.key === 'stop' ? 1.1 : 1.0);
      const make = (side, faceForward) => {
        let sp, yaw;
        if (sg.stub) {
          const b = sg.stub; const a = r.at(b.s); const cls = r.classAt(b.s);
          const p = r.point(b.s - 4.3, b.side * (cls.half + 0.9)); sp = { p: p, base: 0.17 };
          const dx = -a.lx * b.side - a.tx, dz = -a.lz * b.side - a.tz; yaw = Math.atan2(dx, dz);
        } else {
          sp = this.signPos(sg.s, sg.lat != null ? (side > 0 ? sg.lat : -Math.abs(sg.lat)) : null, side);
          yaw = r.heading(sg.s) + (faceForward ? 0 : Math.PI);
        }
        this.addSign(sg.key, sp.p.clone().setY(sp.p.y + sp.base), yaw, h, size);
        let top = h + size / 2;
        if (sg.aux) { this.addSign(sg.aux, sp.p.clone().setY(sp.p.y + sp.base), yaw, h - size * 0.62, 0.95); }
        this.poles.push({ p: sp.p.clone().setY(sp.p.y + sp.base), h: top, yaw: yaw, offset: -0.06 });
      };
      if (sg.reverse) make(-1, true);
      else make(1, false);
      if (sg.both) make(-1, true);
      if (!sg.stub && !sg.reverse) this.signList.push({ key: sg.key, s: sg.s });
    }
    this.signList.sort((a, b) => a.s - b.s);
    // インスタンス化
    for (const key in this.byKey) {
      const list = this.byKey[key];
      const front = signCanvas(key); const back = signBackCanvas(front);
      const fm = new THREE.MeshStandardMaterial({ map: tex(front, true), alphaTest: 0.5, roughness: 0.35, metalness: 0.0, emissive: 0xffffff, emissiveMap: tex(front, true), emissiveIntensity: 0 });
      this.nightMats.push({ mat: fm, day: 0, night: 0.12, eve: 0.05 }); // 反射材の簡易表現
      const bm = new THREE.MeshStandardMaterial({ map: tex(back, true), alphaTest: 0.5, roughness: 0.5, metalness: 0.6 });
      const gF = new THREE.PlaneGeometry(1, 1); const gB = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI).translate(0, 0, -0.02);
      const fi = new THREE.InstancedMesh(gF, fm, list.length), bi = new THREE.InstancedMesh(gB, bm, list.length);
      list.forEach((m, i) => { fi.setMatrixAt(i, m); bi.setMatrixAt(i, m); });
      fi.castShadow = bi.castShadow = true; fi.receiveShadow = true; this.g.add(fi); this.g.add(bi);
    }
    this.signTextures = {};
    for (const key in this.byKey) this.signTextures[key] = true;
  }

  placeGuides() {
    const r = this.route;
    for (const gd of this.L.guides) {
      const cls = r.classAt(gd.s); const a = r.at(gd.s); const yaw = r.heading(gd.s) + Math.PI;
      const c = guideCanvas(gd); const m = new THREE.MeshStandardMaterial({ map: tex(c, true), roughness: 0.4, emissive: 0xffffff, emissiveMap: tex(c, true), emissiveIntensity: 0 });
      this.nightMats.push({ mat: m, day: 0, night: 0.5, eve: 0.15 });
      const plateLat = cls.oneWay ? 0 : cls.half / 2; const center = r.point(gd.s, plateLat);
      const base = cls.barrier ? 0.95 : 0.17;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), m); plate.position.set(center.x, center.y + 6.6, center.z); plate.rotation.y = yaw; plate.castShadow = true; this.g.add(plate);
      const back = new THREE.Mesh(new THREE.BoxGeometry(5.3, 2.7, 0.12), this.mPole); back.position.copy(plate.position).add(new THREE.Vector3(a.tx * 0.08, 0, a.tz * 0.08)); back.rotation.y = yaw; back.castShadow = true; this.g.add(back);
      const poleLat = cls.half + (cls.barrier ? 0.3 : 1.2); const pp = r.point(gd.s + 0.15, poleLat);
      this.poles.push({ p: pp.clone().setY(pp.y + base), h: 8.0 - base, yaw: yaw, r: 0.2 });
      const bEnd = r.point(gd.s + 0.15, plateLat - 2.4); const bMid = pp.clone().add(bEnd).multiplyScalar(0.5);
      this.beams.push(new THREE.Matrix4().compose(new THREE.Vector3(bMid.x, pp.y + 7.6, bMid.z), qYaw(yaw), new THREE.Vector3(pp.distanceTo(bEnd), 0.25, 0.25)));
      this.signList.push({ key: 'guide', s: gd.s, guide: gd });
    }
    // レインボーブリッジのポータル標識
    const P = this.L.portal; const cls = r.classAt(P.s); const yaw = r.heading(P.s) + Math.PI; const ctr = r.point(P.s, 0);
    const c = canvas(1024, 192), ctx = c.getContext('2d'); ctx.fillStyle = '#0f4a3c'; ctx.fillRect(0, 0, 1024, 192); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(10, 10, 1004, 172);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 80px ' + FONT; ctx.fillText(P.ja, 512, 80); ctx.font = 'bold 40px Arial'; ctx.fillText(P.en, 512, 150);
    const pm = new THREE.MeshStandardMaterial({ map: tex(c, true), emissive: 0xffffff, emissiveMap: tex(c, true), emissiveIntensity: 0.05 }); this.nightMats.push({ mat: pm, day: 0.05, night: 0.6, eve: 0.2 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), pm); plate.position.set(ctr.x, ctr.y + 6.4, ctr.z); plate.rotation.y = yaw; this.g.add(plate);
    for (const sd of [1, -1]) { const pp = r.point(P.s + 0.1, sd * (cls.half + 0.3)); this.poles.push({ p: pp.clone().setY(pp.y + 0.95), h: 6.8, yaw: yaw, r: 0.2 }); }
    const pl = r.point(P.s + 0.1, cls.half + 0.3), pr = r.point(P.s + 0.1, -(cls.half + 0.3));
    this.beams.push(new THREE.Matrix4().compose(pl.clone().add(pr).multiplyScalar(0.5).setY(ctr.y + 7.5), qYaw(yaw), new THREE.Vector3(pl.distanceTo(pr), 0.3, 0.3)));
  }

  // ---------------- 信号機 ----------------
  lampMats() {
    const mk = (on) => new THREE.MeshStandardMaterial({ color: 0x151515, emissive: on, emissiveIntensity: 0, roughness: 0.25 });
    return { G: mk(0x00d0a8), Y: mk(0xffa400), R: mk(0xff2210) };
  }
  head(mats, pos, yaw) {
    const g = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.44, 0.24), this.mHousing); housing.castShadow = true; g.add(housing);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.04), new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.6 })); back.position.z = -0.14; g.add(back);
    const disc = new THREE.CircleGeometry(0.16, 20);
    [['G', -0.42], ['Y', 0], ['R', 0.42]].forEach(([k, x]) => { const m = new THREE.Mesh(disc, mats[k]); m.position.set(x, 0, 0.125); g.add(m); const vis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.18, 16, 1, true, -Math.PI / 2, Math.PI), this.mHousing); vis.rotation.x = Math.PI / 2; vis.rotation.y = 0; vis.position.set(x, 0.02, 0.2); g.add(vis); });
    g.position.copy(pos); g.rotation.y = yaw; this.g.add(g); return g;
  }
  pedHead(matsP, pos, yaw) {
    const g = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.82, 0.22), this.mHousing); housing.castShadow = true; g.add(housing);
    const pg = new THREE.PlaneGeometry(0.34, 0.34);
    const a = new THREE.Mesh(pg, matsP.R); a.position.set(0, 0.2, 0.112); g.add(a);
    const b = new THREE.Mesh(pg, matsP.G); b.position.set(0, -0.2, 0.112); g.add(b);
    g.position.copy(pos); g.rotation.y = yaw; this.g.add(g); return g;
  }
  pedMats() {
    if (!this._icons) this._icons = { R: pedIcon(false, '#ff3322'), G: pedIcon(true, '#22e0b0') };
    const mk = (k) => new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: this._icons[k], emissiveIntensity: 0, roughness: 0.3 });
    return { R: mk('R'), G: mk('G') };
  }
  approach(C, y, fwd, half, outer, mats, name, nameLat) {
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const poleP = new THREE.Vector3(C.x, y, C.z).addScaledVector(fwd, outer + 1.2).addScaledVector(left, half + 1.1);
    const headLat = half > 4 ? half / 2 : 0.5;
    const headP = new THREE.Vector3(C.x, y + 5.4, C.z).addScaledVector(fwd, outer + 1.2).addScaledVector(left, headLat);
    const yaw = Math.atan2(fwd.x, fwd.z) + Math.PI;
    this.head(mats, headP, yaw);
    this.poles.push({ p: poleP.clone().setY(y + 0.17), h: 5.9, yaw: yaw, r: 0.14 });
    const mid = poleP.clone().add(headP).multiplyScalar(0.5); mid.y = y + 5.75;
    this.beams.push(new THREE.Matrix4().compose(mid, qYaw(yaw), new THREE.Vector3(poleP.clone().setY(0).distanceTo(headP.clone().setY(0)) + 0.4, 0.14, 0.14)));
    if (name) {
      const c = nameplateCanvas(name.ja, name.en); const m = new THREE.MeshStandardMaterial({ map: tex(c, true), roughness: 0.4, emissive: 0xffffff, emissiveMap: tex(c, true), emissiveIntensity: 0 });
      this.nightMats.push({ mat: m, day: 0, night: 0.5, eve: 0.15 });
      const np = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), m); np.position.copy(headP).addScaledVector(left, headLat > 1 ? 1.9 : 1.4); np.position.y = y + 6.1; np.rotation.y = yaw; this.g.add(np);
    }
  }
  buildSignals() {
    const r = this.route;
    this.signals = [];
    for (const X of this.L.intersections) {
      if (X.type !== 'signal') continue;
      const M = this.lampMats(), Cm = this.lampMats(), PM = this.pedMats(), PC = this.pedMats();
      X.mats = { main: M, cross: Cm, pedMain: PM, pedCross: PC };
      const name = { ja: X.name, en: X.en };
      if (!X.corner) {
        const a = r.at(X.s); const C = new THREE.Vector3(a.x, a.y, a.z);
        const t = new THREE.Vector3(a.tx, 0, a.tz), l = new THREE.Vector3(a.lx, 0, a.lz);
        const mc = r.classAt(X.s); const mo = mc.half + (mc.sidewalk || 0);
        this.approach(C, a.y, t, mc.half, X.crossOuter, M, name);
        this.approach(C, a.y, t.clone().negate(), mc.half, X.crossOuter, M, null);
        this.approach(C, a.y, l, X.crossHalf, mo, Cm, null);
        this.approach(C, a.y, l.clone().negate(), X.crossHalf, mo, Cm, null);
      } else {
        const w = r.wp[X.id]; const A = r.at(X.sA), B = r.at(X.sB); const C = new THREE.Vector3(w.x, A.y, w.z);
        const d1 = new THREE.Vector3(A.tx, 0, A.tz), d2 = new THREE.Vector3(B.tx, 0, B.tz);
        const inC = r.classAt(X.sA - 1), outC = r.classAt(X.sB + 1);
        const outO = outC.half + (outC.sidewalk || 0), inO = inC.half + (inC.sidewalk || 0);
        this.approach(C, A.y, d1, inC.half, outO, M, name);
        this.approach(C, A.y, d2.clone().negate(), outC.half, inO, Cm, null);
        if (!X.tee) this.approach(C, A.y, d1.clone().negate(), inC.half, outO, M, null);
        this.approach(C, A.y, d2, outC.half, inO, Cm, null);
      }
      // 歩行者用信号（主道路を渡る横断歩道）
      for (const cw of this.L.crosswalks) {
        if (cw.X !== X) continue;
        const cls = r.classAt(cw.s); const a = r.at(cw.s);
        for (const sd of [1, -1]) {
          const p = r.point(cw.s + (cw.s < X.s ? -cw.width / 2 - 0.4 : cw.width / 2 + 0.4), sd * (cls.half + 1.3));
          const yaw = Math.atan2(-a.lx * sd, -a.lz * sd);
          this.pedHead(PM, new THREE.Vector3(p.x, p.y + 2.9, p.z), yaw);
          this.poles.push({ p: p.clone().setY(p.y + 0.17), h: 3.0, yaw: yaw, r: 0.08 });
        }
      }
      this.signals.push(X);
    }
  }
  updateSignals(t) {
    const on = 9;
    const flash = Math.floor(t * 2) % 2 === 0;
    for (const X of this.signals) {
      const st = this.L.signalState(X, t); X.state = st;
      const M = X.mats;
      for (const k of ['G', 'Y', 'R']) { M.main[k].emissiveIntensity = st.main === k ? on : 0; M.cross[k].emissiveIntensity = st.cross === k ? on : 0; }
      M.pedMain.G.emissiveIntensity = st.pedMain === 'G' || (st.pedMain === 'F' && flash) ? 4 : 0; M.pedMain.R.emissiveIntensity = st.pedMain === 'R' ? 4 : 0;
    }
  }

  // ---------------- 路面標示 ----------------
  buildDecals() {
    const r = this.route; const groups = {};
    for (const d of this.L.decals) {
      const gk = d.key + (d.zebra ? '_' + d.w : '');
      (groups[gk] = groups[gk] || { key: d.key, w: d.w, list: [] }).list.push(d);
    }
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
    for (const gk in groups) {
      const G = groups[gk]; let mat;
      if (G.key === 'stopline') mat = new THREE.MeshStandardMaterial({ color: 0xe6e6e0, roughness: 0.6 });
      else {
        const t = tex(decalCanvas(G.key), true, G.key === 'zebra');
        if (G.key === 'zebra') t.repeat.set(G.w / 0.9, 1);
        mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.6 });
      }
      mat.polygonOffset = true; mat.polygonOffsetFactor = -4; mat.polygonOffsetUnits = -4;
      const im = new THREE.InstancedMesh(geo, mat, G.list.length);
      G.list.forEach((d, i) => { const p = r.point(d.s, d.lat, null, 0.05); im.setMatrixAt(i, new THREE.Matrix4().compose(p, qYaw(r.heading(d.s)), new THREE.Vector3(d.w, 1, d.l))); });
      im.receiveShadow = true; this.g.add(im);
    }
    // スクランブル交差点
    const X = this.L.intersections.find(x => x.scramble);
    if (X) {
      const t = tex(decalCanvas('scramble'), true); const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 44).rotateX(-Math.PI / 2), m); const p = r.point(X.s, 0, null, 0.06); mesh.position.copy(p); mesh.rotation.y = r.heading(X.s); mesh.receiveShadow = true; this.g.add(mesh);
    }
  }

  buildGoal() {
    const r = this.route; const s = r.goalS; const cls = r.classAt(s); const yaw = r.heading(s) + Math.PI;
    const c = canvas(1024, 200), ctx = c.getContext('2d');
    const gr = ctx.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, '#d61f45'); gr.addColorStop(1, '#f28a00'); ctx.fillStyle = gr; ctx.fillRect(0, 0, 1024, 200);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 88px ' + FONT; ctx.fillText('GOAL  東京ビッグサイト', 512, 100);
    const m = new THREE.MeshStandardMaterial({ map: tex(c, true), emissive: 0xffffff, emissiveMap: tex(c, true), emissiveIntensity: 0.5, side: THREE.DoubleSide });
    this.nightMats.push({ mat: m, day: 0.5, night: 2.2, eve: 1.2 });
    const ctr = r.point(s, 0); const b = new THREE.Mesh(new THREE.PlaneGeometry(cls.half * 2 + 2, 2.2), m); b.position.set(ctr.x, ctr.y + 6.2, ctr.z); b.rotation.y = yaw; this.g.add(b);
    for (const sd of [1, -1]) { const pp = r.point(s, sd * (cls.half + 1.0)); this.poles.push({ p: pp.clone().setY(pp.y + 0.17), h: 7.2, yaw: yaw, r: 0.25, mat: 'goal' }); }
    // チェッカー
    const cc = canvas(256, 32), cx = cc.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cx.fillStyle = (i + j) % 2 ? '#111' : '#eee'; cx.fillRect(i * 16, j * 16, 16, 16); }
    const cm = new THREE.MeshStandardMaterial({ map: tex(cc, true), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4 });
    const ck = new THREE.Mesh(new THREE.PlaneGeometry(cls.half * 2, 1.0).rotateX(-Math.PI / 2), cm); ck.position.copy(r.point(s, 0, null, 0.05)); ck.rotation.y = yaw; this.g.add(ck);
  }

  flushPoles() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(g, this.mPole, this.poles.length);
    this.poles.forEach((p, i) => { const rr = p.r || 0.045; im.setMatrixAt(i, new THREE.Matrix4().compose(p.p, new THREE.Quaternion(), new THREE.Vector3(rr, p.h, rr))); });
    im.castShadow = true; this.g.add(im);
    const bi = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mPole, Math.max(1, this.beams.length)); this.beams.forEach((m, i) => bi.setMatrixAt(i, m)); bi.castShadow = true; this.g.add(bi);
  }
}
