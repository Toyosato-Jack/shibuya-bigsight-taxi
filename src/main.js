// 交通安全タクシー 〜渋谷駅→東京ビッグサイト〜  メイン
import * as THREE from 'three';
import './style.css';
import { Renderer } from './render.js';
import { buildRoute } from './route.js';
import { buildLayout } from './layout.js';
import { World } from './world.js';
import { Landmarks } from './landmarks.js';
import { Signs } from './signs.js';
import { buildTaxi, setNPCNight } from './vehicles.js';
import { Player, CameraRig } from './taxi.js';
import { Traffic } from './traffic.js';
import { Police } from './police.js';
import { Rules } from './rules.js';
import { Audio } from './audio.js';
import { HUD, fmtTime, yen, rankOf, shareText, drawShareCard, gameURL, signIcon } from './hud.js';
import { setAniso } from './textures.js';
import { QUALITY, ARREST_POINTS, REAL_ROUTE_KM } from './config.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const BASE = import.meta.env.BASE_URL;
let isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const G = { auto: !!params.get('auto'), apStop: {}, sim: parseInt(params.get('sim') || '1'), fixed: !!params.get('fixed'), state: 'loading', time: 0, T: 0, fare: 500, realKm: 0, satisfaction: 80, slowT: 0, events: [], tod: params.get('t') || 'day', quality: params.get('q') || (isTouch ? 'low' : 'high') };
window.__game = G;

function setLoad(msg, pct) { $('loadMsg').textContent = msg; $('loadBar').style.width = pct + '%'; return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); }

async function boot() {
  const R = G.R = new Renderer($('view'));
  setAniso(Math.min(QUALITY[G.quality].anisotropy, R.renderer.capabilities.getMaxAnisotropy()));
  await setLoad('HDR環境マップ（Poly Haven）を読み込み中…', 8);
  await R.loadHDR(BASE + 'hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr', (e) => { if (e.total) $('loadBar').style.width = (8 + 20 * e.loaded / e.total) + '%'; });
  await setLoad('ルート（渋谷→六本木→東京タワー→レインボーブリッジ→有明）を生成中…', 30);
  const route = G.route = buildRoute(); const layout = G.layout = buildLayout(route);
  await setLoad('道路・高架・街路樹を生成中…', 40);
  const world = G.world = new World(R.scene, route, layout, QUALITY[G.quality]);
  await setLoad('ランドマークを建設中…', 55);
  const lm = G.landmarks = new Landmarks(R.scene, route, world.nightMats);
  await setLoad('ビル群を生成中…', 65);
  world.buildCity();
  await setLoad('道路標識・信号機を設置中…', 78);
  const signs = G.signs = new Signs(R.scene, route, layout, world.nightMats);
  await setLoad('車両と歩行者を準備中…', 88);
  const taxi = G.taxi = buildTaxi(); R.scene.add(taxi.root);
  G.player = new Player(route, layout, world, taxi);
  G.traffic = new Traffic(R.scene, route, layout, world, signs);
  G.police = new Police(R.scene, route);
  G.rules = new Rules(route, layout, world, onViolation);
  G.audio = new Audio();
  G.hud = new HUD(route, layout, signs);
  G.cam = new CameraRig(R.camera);
  // 夜間の街灯ライトプール
  G.lightPool = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffd9a0, 0, 32, 1.7); R.scene.add(l); G.lightPool.push(l); }
  await setLoad('シェーダーをコンパイル中…', 94);
  applyQuality(G.quality); applyTime(G.tod);
  try { await R.renderer.compileAsync(R.scene, R.camera); } catch (e) { }
  $('loading').classList.add('hide');
  setupUI();
  G.state = 'title'; showScreen('title');
  console.log('[taxi] world ready: buildings=' + world.buildingCount + ' far=' + world.farCount + ' trees=' + world.treeCount + ' route=' + Math.round(route.total) + 'm');
  if (params.get('autostart')) startGame();
  requestAnimationFrame(loop);
}

function applyQuality(q) {
  G.quality = q; const Q = QUALITY[q];
  G.R.setQuality(q); G.world.setQuality(Q);
  if (G.traffic) { G.traffic.maxCars = Q.npc; G.traffic.setPedScale(Q.peds); }
  document.querySelectorAll('.seg.q button').forEach(b => b.classList.toggle('on', b.dataset.v === q));
}
function applyTime(t) {
  G.tod = t; G.R.setTimeOfDay(t); G.world.setNight(t); G.landmarks.setNight(t); setNPCNight(t);
  const tx = G.taxi; const night = t !== 'day';
  tx.mats.head.emissiveIntensity = night ? 10 : 0.3; tx.spot.intensity = t === 'night' ? 120 : t === 'evening' ? 50 : 0; tx.mats.andon.emissiveIntensity = night ? 3 : 0.6;
  G.player.nightTail = night ? 2.5 : 0.4;
  for (const l of G.lightPool) l.intensity = 0;
  document.querySelectorAll('.seg.t button').forEach(b => b.classList.toggle('on', b.dataset.v === t));
}

function showScreen(id) { for (const s of ['title', 'pause', 'result']) $(s).classList.toggle('show', s === id); $('hud').classList.toggle('show', id === null && G.state === 'play'); $('touch').classList.toggle('show', id === null && isTouch && G.state === 'play'); }

function startGame() {
  G.audio.init();
  G.player.reset(); G.rules.reset(); G.traffic.reset(); G.police.reset();
  const s0 = parseFloat(params.get('s') || '0'); if (s0 > 0) { const p = G.route.point(s0, 5.25); G.player.x = p.x; G.player.z = p.z; G.player.y = p.y; G.player.h = G.route.heading(s0); G.player.idx = Math.floor(s0 / G.route.STEP); G.player.s = G.player.prevS = s0; G.player.sync(); }
  G.time = 0; G.fare = 500; G.realKm = 0; G.satisfaction = 80; G.slowT = 0; G.cpIdx = 0; G.smoothT = 0; G.cool = {}; G.fled = false; G.endT = null; G.ticketFines = 0; G.arrestPending = 0; G.lastFare = 500; G.crashes = 0;
  G.apStop = {}; G.state = 'play'; G.cam.mode = 0; G.cam.init = false; showScreen(null);
  G.hud.banner('出発！', 'お客様「東京ビッグサイトまでお願いします」');
  G.audio.speak('東京ビッグサイトまでお願いします');
  if (params.get('end')) setTimeout(() => endGame(params.get('end')), 2500);
}

function onViolation(rec) {
  if (rec.info && rec.warn) { G.hud.toast('🔔 ' + rec.text, 'info', 3200); return; }
  if (rec.info) { G.hud.toast('✅ ' + rec.text, 'good', 2000); G.audio.good(); bumpSat(1.5); return; }
  G.hud.toast('<b>⚠ ' + rec.name + '</b>' + (rec.extra ? '<br><small>' + rec.extra + '</small>' : '') + '<br><small>違反点数 +' + rec.points + (rec.fine ? ' ／ 反則金 ' + yen(rec.fine) : ' ／ 赤切符（罰金）') + '</small>', 'bad', 4200);
  G.audio.violation();
  bumpSat(-Math.max(6, rec.points * 7), rec.points >= 2 ? pick(['ちょっと運転手さん！', 'えっ、今の違反じゃ…？', '安全運転でお願いします！']) : null);
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function bumpSat(d, say) { G.satisfaction = Math.max(0, Math.min(100, G.satisfaction + d)); if (say) G.hud.toast('🧑‍💼 お客様「' + say + '」', 'talk', 2600); }
function cool(k, t) { const n = G.time; if (G.cool[k] && n - G.cool[k] < t) return false; G.cool[k] = n; return true; }

// ---------------- 入力 ----------------
const keys = {}; const touch = { l: 0, r: 0, gas: 0, brake: 0 };
let steerKb = 0;
function autopilot(dt) {
  const p = G.player, r = G.route; const cls = r.classAt(p.s); const nm = r.clsName(p.s);
  const lane = nm === 'narrow' ? 0 : nm === 'ramp' ? 2.2 : 5.25;
  const look = r.point(Math.min(r.total, p.s + 7 + Math.abs(p.v) * 0.6), lane);
  const want = Math.atan2(look.x - p.x, look.z - p.z); let d = want - p.h; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  let target = r.limitAt(p.s) / 3.6 - 1.5; const front = p.s + 2.2;
  for (const X of G.layout.intersections) {
    const dist = X.sStop - front; if (dist < -0.5 || dist > 60) continue;
    if (X.type === 'signal' && X.state && (X.state.main === 'R' || (X.state.main === 'Y' && dist > 8))) target = Math.min(target, Math.max(0, (dist - 1.0) * 0.45));
    if (X.type === 'stop' && !G.apStop[X.id]) { target = Math.min(target, Math.max(0, (dist - 0.6) * 0.45)); if (dist < 2.5 && Math.abs(p.v) < 0.2) G.apStop[X.id] = 1; }
    if (X.corner) target = Math.min(target, 7);
  }
  for (const g of G.traffic.groups) { if (!g.cw || !g.active) continue; const dist = g.cw.s - g.cw.width / 2 - 1.5 - front; if (dist < -1 || dist > 35) continue; if (g.peds.some(q => q.walking && Math.abs(q.w) < cls.half + 1.5)) target = Math.min(target, Math.max(0, (dist - 0.5) * 0.45)); }
  { const fx = Math.sin(p.h), fz = Math.cos(p.h); for (const { p: q } of G.traffic.allPeds()) { if (q.fallen || q.x == null) continue; const dx = q.x - p.x, dz = q.z - p.z; const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (ahead > 1 && ahead < 22 && side < 2.6) target = Math.min(target, Math.max(0, (ahead - 5) * 0.4)); } }
  for (const c of G.traffic.cars) { if (c.dir < 0 || Math.abs(c.lat - p.lat) > 2.2) continue; const gap = c.s - p.s - (c.len + 4.4) / 2; if (gap > 0 && gap < 40) target = Math.min(target, Math.max(0, (gap - 4) * 0.4 + c.v * 0.8)); }
  const T = G.layout.turns.find(t => t.X.sA > p.s); if (T && T.X.sA - p.s < 40 && p.signal !== T.dir) p.setSignal(T.dir);
  if (p.signal && !T && p.s > (G.lastTurnS || 0) + 40) p.signal = null;
  const dv = target - p.v;
  return { throttle: dv > 0.3 ? Math.min(1, dv * 0.5) : 0, brake: dv < -0.5 ? Math.min(1, -dv * 0.35) : (target < 0.2 && p.v < 0.6 ? 1 : 0), steer: THREE.MathUtils.clamp(d * 3.0, -1, 1), reverse: false };
}
function input(dt) {
  if (G.auto) return autopilot(dt);
  let st = (keys.KeyA || keys.ArrowLeft || touch.l ? 1 : 0) - (keys.KeyD || keys.ArrowRight || touch.r ? 1 : 0);
  steerKb += THREE.MathUtils.clamp(st - steerKb, -dt * 5, dt * 5); if (st === 0) steerKb *= Math.max(0, 1 - dt * 8);
  let thr = keys.KeyW || keys.ArrowUp || touch.gas ? 1 : 0;
  let brk = keys.KeyS || keys.ArrowDown || keys.Space || touch.brake ? 1 : 0;
  let rev = !!(keys.KeyS || keys.ArrowDown || touch.brake);
  let steer = steerKb;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) { if (!gp) continue; if (Math.abs(gp.axes[0]) > 0.12) steer = -gp.axes[0]; if (gp.buttons[7] && gp.buttons[7].value > 0.05) thr = gp.buttons[7].value; if (gp.buttons[6] && gp.buttons[6].value > 0.05) { brk = gp.buttons[6].value; rev = true; } }
  return { throttle: thr, brake: brk, steer: steer, reverse: rev };
}
function setupUI() {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (keys[e.code]) return; keys[e.code] = true;
    if (G.state === 'play') {
      if (e.code === 'KeyQ') { G.player.setSignal('L'); G.syncSigBtns && G.syncSigBtns(); } if (e.code === 'KeyE') { G.player.setSignal('R'); G.syncSigBtns && G.syncSigBtns(); }
      if (e.code === 'KeyC') G.hud.toast('📷 カメラ：' + G.cam.next(), 'info', 1200);
      if (e.code === 'KeyH') G.audio.horn();
      if (e.code === 'Escape' || e.code === 'KeyP') pause();
      if (e.code === 'KeyM') { G.muted = !G.muted; G.audio.mute(G.muted); }
    } else if (G.state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) resume();
    else if (G.state === 'title' && e.code === 'Enter') startGame();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  // 長押しボタン（ハンドル・アクセル・ブレーキ）：ポインターごとに保持し、指がボタンの外に滑っても解除しない
  const hold = (id, k) => {
    const el = $(id); let pid = null;
    const release = () => { pid = null; touch[k] = 0; el.classList.remove('down'); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (pid !== null) return; pid = e.pointerId; touch[k] = 1; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (_) {} });
    const up = (e) => { if (pid === null || e.pointerId !== pid) return; release(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el._release = release;
  };
  hold('tLeft', 'l'); hold('tRight', 'r'); hold('tGas', 'gas'); hold('tBrake', 'brake');
  // タップボタン：pointerdown で即反応する。複数指タッチでは 2 本目以降の指に click が合成されないため、click には頼らない
  const tap = (id, fn) => {
    const el = $(id); let lastPointer = -1e9;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.pointerType === 'mouse' && e.button !== 0) return; lastPointer = performance.now(); el.classList.add('down'); fn(); });
    const undown = () => el.classList.remove('down');
    el.addEventListener('pointerup', undown); el.addEventListener('pointercancel', undown); el.addEventListener('lostpointercapture', undown); el.addEventListener('pointerleave', undown);
    el.addEventListener('click', (e) => { if (performance.now() - lastPointer < 800) return; if (e.detail === 0) fn(); }); // キーボード操作（Enter/Space）のみ
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  const syncSigBtns = () => { $('tSigL').classList.toggle('on', G.player.signal === 'L'); $('tSigR').classList.toggle('on', G.player.signal === 'R'); };
  G.syncSigBtns = syncSigBtns;
  tap('tSigL', () => { G.player.setSignal('L'); syncSigBtns(); }); tap('tSigR', () => { G.player.setSignal('R'); syncSigBtns(); });
  tap('tCam', () => G.hud.toast('📷 カメラ：' + G.cam.next(), 'info', 1200)); tap('tPause', pause);
  // タッチ操作を検出したらタッチボタンを表示（タッチ対応 PC など判定漏れ対策）
  addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; document.body.classList.add('touch'); if (G.state === 'play') $('touch').classList.add('show'); } }, { passive: true });
  // 画面回転・復帰時に押しっぱなし状態が残らないようにする
  const releaseAll = () => { for (const id of ['tLeft', 'tRight', 'tGas', 'tBrake']) { const el = $(id); if (el._release) el._release(); } touch.l = touch.r = touch.gas = touch.brake = 0; };
  addEventListener('resize', releaseAll); addEventListener('orientationchange', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  $('pauseBtn').addEventListener('click', pause);
  $('startBtn').addEventListener('click', startGame);
  $('resumeBtn').addEventListener('click', resume);
  $('restartBtn').addEventListener('click', startGame);
  $('retryBtn').addEventListener('click', startGame);
  for (const id of ['titleBtn', 'titleBtn2']) $(id).addEventListener('click', () => { G.state = 'title'; G.police.reset(); showScreen('title'); });
  document.querySelectorAll('.seg.q button').forEach(b => b.addEventListener('click', () => applyQuality(b.dataset.v)));
  document.querySelectorAll('.seg.t button').forEach(b => b.addEventListener('click', () => applyTime(b.dataset.v)));
  $('muteBtn').addEventListener('click', () => { G.muted = !G.muted; G.audio.mute(G.muted); $('muteBtn').textContent = G.muted ? '🔇 サウンド：OFF' : '🔊 サウンド：ON'; });
  if (isTouch) document.body.classList.add('touch');
  // 標識の凡例
  const legend = [['limit40', '最高速度'], ['stop', '一時停止'], ['noentry', '車両進入禁止'], ['oneway', '一方通行'], ['noparking', '駐車禁止'], ['nostopping', '駐停車禁止'], ['crosswalk', '横断歩道'], ['school', '学校あり'], ['signal_ahead', '信号機あり'], ['noturn', '転回禁止'], ['wind', '横風注意'], ['rightturn', '指定方向外進行禁止']];
  $('legend').innerHTML = legend.map(l => '<div><img src="' + signIcon(l[0]) + '"><span>' + l[1] + '</span></div>').join('');
}
function pause() { if (G.state !== 'play') return; G.state = 'pause'; showScreen('pause'); }
function resume() { if (G.state !== 'pause') return; G.state = 'play'; showScreen(null); G.R.clock.getDelta(); }

// ---------------- ゲーム更新 ----------------
function update(dt) {
  const p = G.player, r = G.route, rules = G.rules, pol = G.police;
  G.time += dt;
  const inp = input(dt);
  p.update(dt, inp);
  rules.blocked = G.traffic.cars.some(c => c.dir > 0 && Math.abs(c.lat - p.lat) < 2 && c.s - p.s > 0 && c.s - p.s < 14);
  rules.update(dt, G.time, p, p.frozen > 0);
  rules.crosswalkCheck(p, G.traffic.groups);
  // ウインカーの自動解除：右左折が終わったら消す
  if (p.signal) { for (const T of G.layout.turns) { if (T.dir === p.signal && p.s > T.X.sB + 8 && p.s < T.X.sB + 40) { p.signal = null; G.syncSigBtns && G.syncSigBtns(); } } }
  if (G.syncSigBtns && G._sigShown !== p.signal) { G._sigShown = p.signal; G.syncSigBtns(); }
  // 壁・柱
  if (p.wallHit > 4 && cool('wall', 1.5)) { G.audio.bump(); bumpSat(-6, pick(['いたっ！', 'ぶつけないでくださいよ…'])); } else if (p.wallHit > 1.5 && cool('wall2', 1)) G.audio.bump();
  p.wallHit = 0;
  // 急ブレーキ・急ハンドル
  if (p.longA < -6.8 && p.v > 4 && cool('brake', 3)) bumpSat(-3, pick(['うわっ！急ブレーキ…', 'おっとっと…']));
  if (Math.abs(p.latA) > 6.2 && cool('lat', 3)) bumpSat(-2, 'ちょっと運転が荒いですね…');
  if (Math.abs(p.v) > 3 && rules.records.length === 0 || (Math.abs(p.v) > 3 && G.time - (rules.records.length ? rules.records[rules.records.length - 1].t : 0) > 15)) { G.smoothT += dt; if (G.smoothT > 12) { G.smoothT = 0; bumpSat(1.5); } }
  // 衝突（一般車）
  const pc = p.circles();
  const hitCar = (c, list) => {
    const fx = Math.sin(c.h), fz = Math.cos(c.h); const half = c.len / 2 - 0.9;
    for (const a of pc) for (const k of [-1, 0, 1]) {
      const bx = c.x + fx * half * k, bz = c.z + fz * half * k; const dx = a.x - bx, dz = a.z - bz; const d = Math.hypot(dx, dz); const m = a.r + 0.95;
      if (d < m && d > 1e-3) {
        p.x += dx / d * (m - d); p.z += dz / d * (m - d);
        const rel = Math.abs(p.v - (c.v || 0) * Math.cos(c.h - p.h));
        p.v *= 0.35; c.v = 0; c.hazard = 3; p.sync();
        if (rel > 1.5) { if (rules.crash('一般車と接触しました')) { G.audio.crash(); G.crashes++; bumpSat(-18, pick(['きゃっ！事故！？', 'ちょっと！ぶつかりましたよ！'])); G.shake = 0.6; } }
        return true;
      }
    }
    return false;
  };
  for (const c of G.traffic.cars) if (Math.abs(c.s - p.s) < 12) hitCar(c);
  for (const c of G.traffic.cross) if (Math.hypot(c.x - p.x, c.z - p.z) < 12) hitCar(c);
  // 歩行者
  for (const { p: q } of G.traffic.allPeds()) {
    if (q.fallen || q.x == null) continue; const dx = q.x - p.x, dz = q.z - p.z; if (dx * dx + dz * dz > 16) continue;
    for (const a of pc) { const d = Math.hypot(q.x - a.x, q.z - a.z); if (d < a.r + 0.35) { if (Math.abs(p.v) > 1.2) { q.fallen = 0.01; q.walking = false; rules.add('injury', '歩行者と接触する人身事故'); G.audio.crash(); bumpSat(-60, 'ひ、人をはねた…！？'); G.shake = 0.8; } else { p.v = 0; } break; } }
  }
  // パトカー
  if (rules.needPolice() && !pol.active && G.endT == null) { pol.dispatch(p); G.hud.banner('🚨 パトカー出動', '違反が確認されました。停止を命じられたら左に寄せて止まりましょう'); }
  const ev = pol.update(dt, p, G.traffic, G.tod !== 'day');
  if (ev === 'order') { G.hud.toast('📢 「前のタクシー、左に寄せて止まりなさい！」', 'bad', 4000); G.audio.speak('前のタクシー、左に寄せて止まりなさい'); }
  if (ev === 'flee') { G.fled = true; G.hud.toast('🚨 停止命令を無視しています！ 捕まると検挙されます', 'bad', 4000); G.audio.speak('止まりなさい！'); }
  if (ev === 'caught') {
    const arrest = G.fled || rules.points >= ARREST_POINTS || rules.records.some(x => x.red);
    if (arrest) { G.hud.banner('🚨 検挙', '累積違反点数 ' + rules.points + '点（免許停止相当）'); p.frozen = 99; G.arrestPending = 2.8; G.audio.speak('違反点数が累積しています。署までご同行願います'); }
    else {
      const recs = rules.records.filter(x => !x.ticketed); const f = recs.reduce((a, b) => a + b.fine, 0); G.ticketFines += f;
      G.hud.banner('📝 反則切符（青切符）', recs.map(x => x.name).join('・') + '　反則金 ' + yen(f));
      G.audio.speak('警視庁です。交通違反です。反則切符を切ります'); rules.ticketed(); p.frozen = 4; bumpSat(-8);
      setTimeout(() => pol.leave(), 4200);
    }
  }
  if (G.arrestPending > 0) { G.arrestPending -= dt; if (G.arrestPending <= 0) endGame('arrest'); }
  if (pol.active && pol.state !== 'leaving') G.satisfaction = Math.max(0, G.satisfaction - dt * 0.4);
  // パトカーとの接触
  if (pol.active) for (const a of pc) for (const b of pol.circles()) { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < a.r + b.r) { p.x += (a.x - b.x) / d * (a.r + b.r - d); p.z += (a.z - b.z) / d * (a.r + b.r - d); p.v *= 0.5; if (cool('polhit', 3) && rules.crash('パトカーと接触')) { G.audio.crash(); G.fled = true; } } }
  // 運賃（東京都内の運賃体系を参考：初乗り1.096kmまで500円、以降255mごとに100円、低速時は時間距離併用）
  G.realKm = p.odo * (REAL_ROUTE_KM / (r.goalS / 1000)) / 1000;
  if (Math.abs(p.v) < 2.8) G.slowT += dt * 3;
  const meters = G.realKm * 1000; G.fare = 500 + Math.max(0, Math.ceil((meters - 1096) / 255)) * 100 + Math.floor(G.slowT / 95) * 100;
  if (G.fare !== G.lastFare) { G.lastFare = G.fare; G.audio.meter(); }
  // チェックポイント
  const cps = r.checkpoints; if (G.cpIdx < cps.length && p.s >= cps[G.cpIdx].s) { const cp = cps[G.cpIdx]; G.cpIdx++; if (G.cpIdx > 1) { G.hud.banner(cp.name, cp.en); G.audio.chime(); const lines = { 'レインボーブリッジ': 'わぁ、レインボーブリッジからの眺め、最高ですね！', '飯倉・東京タワー': '東京タワーが見えてきましたね', '渋谷スクランブル交差点': 'スクランブル交差点は今日も人がいっぱいですね', 'お台場': 'お台場に着きましたね。もうすぐかな', '芝浦ループ': 'このループ、ぐるっと回るの好きなんですよ' }; if (lines[cp.name]) setTimeout(() => bumpSat(1, lines[cp.name]), 1500); } }
  // 誘導音（信号交差点の歩行者青）
  const nearX = G.layout.intersections.find(X => X.type === 'signal' && Math.abs(X.s - p.s) < 60);
  G.piyo = !!(nearX && nearX.state && (nearX.state.pedMain === 'G'));
  // ゴール
  if (p.s >= r.goalS && G.endT == null) { G.endT = 0; p.frozen = 99; G.hud.banner('🏁 到着！', '東京ビッグサイトに到着しました'); G.audio.fanfare(); G.audio.speak('ありがとうございました。東京ビッグサイトに到着です'); setTimeout(() => endGame('goal'), 2600); }
  if (G.satisfaction <= 0 && G.endT == null) { G.endT = 0; p.frozen = 99; if (rules.points >= ARREST_POINTS || rules.records.some(x => x.red)) { G.hud.banner('🚨 検挙', '重大な違反のため現場で検挙されました'); G.audio.speak('警視庁です。署までご同行願います'); setTimeout(() => endGame('arrest'), 2600); } else { G.hud.banner('😡 途中降車', 'お客様が怒って降りてしまいました'); setTimeout(() => endGame('quit'), 2400); } }
  G.hud.update(G);
}

function endGame(outcome) {
  if (G.state === 'result') return;
  const rules = G.rules; G.state = 'result';
  const res = { outcome: outcome, time: G.time, fare: G.fare, realKm: G.realKm, points: rules.points, fines: rules.fines, satisfaction: G.satisfaction, records: rules.records.slice() };
  res.safety = Math.max(0, 100 - rules.points * 10 - G.crashes * 5);
  res.tip = outcome === 'goal' && G.satisfaction >= 90 ? 1000 : 0;
  const rk = rankOf(res);
  // スクリーンショット
  G.cam.mode = 3; G.cam.init = false; G.cam.update(0.016, G.player, G.T); G.R.render();
  let shot = null; try { shot = G.R.renderer.domElement.toDataURL('image/jpeg', 0.85); } catch (e) { }
  showScreen('result');
  $('resTitle').textContent = outcome === 'goal' ? '🏁 東京ビッグサイトに到着！' : outcome === 'arrest' ? '🚨 検挙されました' : '😡 途中降車';
  $('resRank').textContent = rk.r; $('resRank').style.color = rk.c; $('resMsg').textContent = rk.msg;
  const stats = [['タイム', fmtTime(res.time)], ['運賃', yen(res.fare) + (res.tip ? '（+チップ' + yen(res.tip) + '）' : '')], ['走行距離(実距離換算)', res.realKm.toFixed(1) + 'km'], ['違反点数', res.points + '点'], ['反則金 合計', yen(res.fines)], ['乗客満足度', Math.round(res.satisfaction) + '%'], ['安全運転スコア', res.safety + ' / 100']];
  $('resStats').innerHTML = stats.map(s => '<div><span>' + s[0] + '</span><b>' + s[1] + '</b></div>').join('');
  $('resViol').innerHTML = res.records.length ? res.records.map(x => '<li><b>' + x.name + '</b> <small>' + x.points + '点' + (x.fine ? '・' + yen(x.fine) : '・赤切符') + (x.extra ? '　' + x.extra : '') + '</small></li>').join('') : '<li class="ok">違反なし！ 模範的な安全運転でした 🎉</li>';
  const text = shareText(res, rk); const url = gameURL(); const tags = '交通安全タクシー,渋谷からビッグサイト';
  drawShareCard(res, rk, shot).then((card) => {
    const data = card.toDataURL('image/png'); $('shareImg').src = data;
    $('dlBtn').onclick = () => { const a = document.createElement('a'); a.href = data; a.download = 'koutsu-anzen-taxi-result.png'; document.body.appendChild(a); a.click(); a.remove(); };
    $('webShareBtn').onclick = async () => {
      try {
        const blob = await (await fetch(data)).blob(); const file = new File([blob], 'taxi-result.png', { type: 'image/png' });
        const payload = { title: '交通安全タクシー', text: text + ' #交通安全タクシー', url: url };
        if (navigator.canShare && navigator.canShare({ files: [file] })) payload.files = [file];
        await navigator.share(payload);
      } catch (e) { }
    };
    $('webShareBtn').style.display = navigator.share ? '' : 'none';
  });
  $('xBtn').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url) + '&hashtags=' + encodeURIComponent(tags);
  $('lineBtn').href = 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);
  $('fbBtn').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url);
  $('copyBtn').onclick = async () => { const t = text + ' #交通安全タクシー ' + url; try { await navigator.clipboard.writeText(t); } catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); } $('copyBtn').textContent = '✅ コピーしました'; setTimeout(() => { $('copyBtn').textContent = '🔗 リンクをコピー'; }, 2000); };
  G.result = res;
}

// ---------------- メインループ ----------------
const tmpV = new THREE.Vector3();
function loop() {
  requestAnimationFrame(loop);
  const R = G.R; const rawDt = R.clock.getDelta(); let dt = G.fixed ? 1 / 30 : Math.min(0.05, rawDt); G.rawDt = rawDt;
  G.T += dt;
  G.signs.updateSignals(G.T);
  const p = G.player;
  for (let k = 0; k < G.sim; k++) { if (k > 0) { G.T += dt; G.signs.updateSignals(G.T); } if (G.state === 'play') update(dt);
  if (G.state === 'play' || G.state === 'title' || G.state === 'result') G.traffic.update(dt, G.T, p, G.police); }
  if (G.state === 'result' || G.state === 'title') { if (G.police.active) G.police.update(dt, p, G.traffic, G.tod !== 'day'); }
  // カメラ
  if (G.state === 'title') {
    const X = G.layout.intersections[0]; const a = G.route.at(X.s); const sw = Math.sin(G.T * 0.07);
    const c0 = G.route.point(Math.max(0, X.s - 70), sw * 4);
    R.camera.position.set(c0.x, 26 + Math.sin(G.T * 0.11) * 4, c0.z); R.camera.lookAt(a.x + sw * 15, 2, a.z);
    if (R.camera.fov !== 55) { R.camera.fov = 55; R.camera.updateProjectionMatrix(); }
  } else if (G.state !== 'pause') {
    G.cam.update(dt, p, G.T);
    if (G.shake > 0) { G.shake -= dt; R.camera.position.x += (Math.random() - 0.5) * G.shake * 0.5; R.camera.position.y += (Math.random() - 0.5) * G.shake * 0.5; }
  }
  // 音
  G.audio.update(dt, { v: p.v, throttle: G.state === 'play' ? input(0).throttle : 0, active: G.state === 'play', skid: p.skid, siren: G.police.active && G.police.state !== 'leaving' && G.state !== 'title', sirenDist: G.police.active ? G.police.distanceTo(p) : 999, time: G.T, signal: p.signal, blink: p.signal ? Math.floor(p.blink * 2.5) % 2 === 0 : false, over: G.state === 'play' && G.rules.excess > 3, piyo: G.state === 'play' && G.piyo });
  // 光・影
  const focus = G.state === 'title' ? tmpV.set(G.route.at(0).x + 120, 0, 0) : tmpV.set(p.x, p.y, p.z);
  R.followShadow(focus);
  G.world.update(dt, G.T); G.landmarks.update(dt, G.T, R.camera.position);
  if (G.tod !== 'day') updateLightPool(focus);
  if (G.state !== 'title') R.updateLocalGI(p, [G.taxi.root], dt);
  if (QUALITY[G.quality].carCube && G.taxi.mats.paint.envMap !== R.cubeRT.texture) { G.taxi.mats.paint.envMap = R.cubeRT.texture; G.taxi.mats.paint.needsUpdate = true; }
  if (!QUALITY[G.quality].carCube && G.taxi.mats.paint.envMap) { G.taxi.mats.paint.envMap = null; G.taxi.mats.paint.needsUpdate = true; }
  R.render();
  fps(rawDt);
}
let lpT = 0;
function updateLightPool(focus) {
  lpT -= 1 / 60; if (lpT > 0) return; lpT = 0.25;
  const L = G.world.streetLights; const near = [];
  for (const q of L) { const d = (q.x - focus.x) ** 2 + (q.z - focus.z) ** 2; if (d < 120 * 120) near.push([d, q]); }
  near.sort((a, b) => a[0] - b[0]);
  G.lightPool.forEach((l, i) => { const n = near[i]; if (n) { l.position.copy(n[1]); l.position.y -= 0.6; l.intensity = G.tod === 'night' ? 45 : 18; } else l.intensity = 0; });
}
let fpsAcc = 0, fpsN = 0;
function fps(dt) { fpsAcc += dt; fpsN++; if (fpsAcc > 1) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; const el = $('fps'); if (el) el.textContent = Math.round(G.fps) + ' FPS'; } }

boot().catch((e) => { console.error(e); $('loadMsg').textContent = '読み込みに失敗しました: ' + e.message; });
