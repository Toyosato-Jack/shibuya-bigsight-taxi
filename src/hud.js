// HUD（スピードメーター・制限速度・次の標識・ミニマップ・料金メーター）と各画面（結果・SNS共有）
import { signCanvas } from './textures.js';
import { FONT, GAME_URL_FALLBACK } from './config.js';

const $ = (id) => document.getElementById(id);
const iconCache = {};
export function signIcon(key) { if (!iconCache[key]) iconCache[key] = signCanvas(key).toDataURL(); return iconCache[key]; }
export function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
export function yen(n) { return '¥' + Math.round(n).toLocaleString('ja-JP'); }

export class HUD {
  constructor(route, layout, signs) {
    this.route = route; this.L = layout; this.signs = signs;
    this.mini = $('minimap'); this.mctx = this.mini.getContext('2d');
    this.spd = $('speedo'); this.sctx = this.spd.getContext('2d');
    this.toasts = $('toasts'); this.lastLimit = 0; this.lastNext = '';
    this.buildProgress();
  }
  buildProgress() {
    const bar = $('progress'); bar.innerHTML = '<div class="pbar"><div id="pfill"></div><div id="pcar">🚕</div></div>';
    const marks = [['渋谷', 0], ['六本木', this.route.wp.roppongi.s], ['東京タワー', this.route.wp.iikura.s + 60], ['浜松町', this.route.wp.hamamatsucho.s], ['レインボーブリッジ', this.route.wp.bridgeStart.s + 200], ['お台場', this.route.wp.daiba.s], ['ビッグサイト', this.route.goalS]];
    const pb = bar.querySelector('.pbar');
    for (const [n, s] of marks) { const d = document.createElement('div'); d.className = 'pmark'; d.style.left = (s / this.route.goalS * 100) + '%'; d.innerHTML = '<i></i><span>' + n + '</span>'; pb.appendChild(d); }
  }
  toast(html, cls, dur) {
    const d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.innerHTML = html; this.toasts.prepend(d);
    while (this.toasts.children.length > 4) this.toasts.lastChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500); }, dur || 3200);
  }
  banner(text, sub) { const b = $('banner'); b.innerHTML = '<div class="b1">' + text + '</div>' + (sub ? '<div class="b2">' + sub + '</div>' : ''); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
  update(g) {
    const p = g.player, r = this.route;
    const kmh = Math.abs(p.v) * 3.6; const limit = r.limitAt(p.s);
    this.drawSpeedo(kmh, limit, g.rules.overLimit);
    if (limit !== this.lastLimit) { this.lastLimit = limit; $('limitSign').src = signIcon('limit' + limit); }
    $('limitWrap').classList.toggle('warn', g.rules.overLimit);
    // 次の標識
    const nx = this.signs.signList.find(x => x.s > p.s + 3 && x.key !== 'guide' && x.key.indexOf('aux') !== 0);
    if (nx && nx.s - p.s < 300) { const k = nx.key; if (k !== this.lastNext) { this.lastNext = k; $('nextSign').src = signIcon(k); } $('nextSignWrap').style.opacity = 1; $('nextDist').textContent = Math.round(nx.s - p.s) + 'm'; }
    else $('nextSignWrap').style.opacity = 0.25;
    // 案内
    this.guide(g);
    // メーター
    $('fare').textContent = yen(g.fare); $('dist').textContent = (g.realKm).toFixed(1) + 'km'; $('time').textContent = fmtTime(g.time);
    $('points').textContent = g.rules.points + '点'; $('points').classList.toggle('bad', g.rules.points > 0);
    const lv = Math.min(5, Math.ceil(g.rules.pending / 1.5)); $('stars').textContent = '★★★★★'.slice(0, lv) + '☆☆☆☆☆'.slice(0, 5 - lv);
    $('satBar').style.width = g.satisfaction + '%'; $('satBar').style.background = g.satisfaction > 66 ? '#3ddc84' : g.satisfaction > 33 ? '#ffc23d' : '#ff4b4b';
    $('turnL').classList.toggle('on', p.signal === 'L' && Math.floor(p.blink * 2.5) % 2 === 0); $('turnR').classList.toggle('on', p.signal === 'R' && Math.floor(p.blink * 2.5) % 2 === 0);
    // パトカー
    const pol = g.police; const chasing = pol.active && pol.state !== 'leaving';
    $('policeAlert').classList.toggle('on', chasing);
    if (chasing) $('policeText').textContent = pol.ordered ? '🚨 パトカー「前のタクシー、左に寄せて止まりなさい」— 停車してください' : '🚨 パトカー追跡中  ' + Math.round(pol.distanceTo(p)) + 'm';
    this.drawMinimap(g);
  }
  guide(g) {
    const p = g.player, r = this.route, L = this.L;
    const T = L.turns.find(t => t.X.sA > p.s - 5);
    const stopX = L.intersections.find(X => X.type === 'stop' && X.sStop > p.s && X.sStop - p.s < 150);
    const sigX = L.intersections.find(X => X.type === 'signal' && X.sStop > p.s + 1 && X.sStop - p.s < 160);
    let arrow = '⬆', main = 'ルートに沿って直進', sub = '';
    const goalD = r.goalS - p.s;
    if (T && T.X.sA - p.s < 450) { arrow = T.dir === 'R' ? '↱' : '↰'; main = (T.X.name || '交差点') + ' を' + (T.dir === 'R' ? '右折' : '左折'); sub = Math.max(0, Math.round(T.X.sA - p.s)) + 'm 先 ・ ウインカー' + (T.dir === 'R' ? '(E)' : '(Q)') + 'を出そう'; }
    else if (goalD < 600) { arrow = '🏁'; main = '東京ビッグサイト'; sub = 'ゴールまで ' + Math.round(goalD) + 'm'; }
    else { const cp = r.checkpoints.find(c => c.s > p.s); if (cp) sub = '次：' + cp.name + ' まで ' + Math.round(cp.s - p.s) + 'm'; }
    $('gArrow').textContent = arrow; $('gMain').textContent = main; $('gSub').textContent = sub;
    let warn = '';
    if (stopX) warn = '⛔ この先「止まれ」 ' + Math.round(stopX.sStop - p.s) + 'm — 停止線で完全に止まろう';
    const cw = L.crosswalks.find(c => !c.signal && c.s > p.s && c.s - p.s < 70);
    if (!warn && cw) warn = '🚸 横断歩道あり — 歩行者がいたら必ず停止';
    $('gWarn').textContent = warn; $('gWarn').style.display = warn ? 'block' : 'none';
    const sl = $('sigLight');
    if (sigX && sigX.state) { sl.style.display = 'flex'; const c = sigX.state.main; sl.className = 'sig ' + c; $('sigDist').textContent = Math.round(sigX.sStop - p.s) + 'm'; }
    else sl.style.display = 'none';
  }
  drawSpeedo(kmh, limit, over) {
    const c = this.sctx, W = 220, cx = 110, cy = 112, R = 92; c.clearRect(0, 0, W, W);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, max = 140; const ang = (v) => a0 + (a1 - a0) * Math.min(1, v / max);
    c.lineWidth = 12; c.strokeStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.arc(cx, cy, R, a0, a1); c.stroke();
    c.strokeStyle = 'rgba(255,70,70,0.55)'; c.beginPath(); c.arc(cx, cy, R, ang(limit), a1); c.stroke();
    const grd = c.createLinearGradient(0, 0, W, 0); grd.addColorStop(0, '#36d1dc'); grd.addColorStop(1, over ? '#ff4b4b' : '#5b86e5');
    c.strokeStyle = grd; c.beginPath(); c.arc(cx, cy, R, a0, ang(kmh)); c.stroke();
    c.fillStyle = '#cfd8e3'; c.font = '600 12px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let v = 0; v <= max; v += 20) { const a = ang(v); c.fillText(v, cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); }
    c.fillStyle = over ? '#ff6b6b' : '#ffffff'; c.font = 'bold 54px ' + FONT; c.fillText(Math.round(kmh), cx, cy + 4);
    c.fillStyle = '#9fb0c3'; c.font = '600 13px ' + FONT; c.fillText('km/h', cx, cy + 40);
  }
  drawMinimap(g) {
    const c = this.mctx, W = this.mini.width, H = this.mini.height, cx = W / 2, cy = H / 2; const p = g.player, r = this.route;
    const sc = 0.42; const fx = Math.sin(p.h), fz = Math.cos(p.h), rx = -Math.cos(p.h), rz = Math.sin(p.h);
    const map = (x, z) => { const dx = x - p.x, dz = z - p.z; return [cx + (dx * rx + dz * rz) * sc, cy - (dx * fx + dz * fz) * sc]; };
    c.clearRect(0, 0, W, H); c.save(); c.beginPath(); c.arc(cx, cy, W / 2 - 2, 0, 7); c.clip();
    c.fillStyle = 'rgba(14,22,34,0.82)'; c.fillRect(0, 0, W, H);
    // 海
    c.fillStyle = 'rgba(30,80,120,0.55)'; const w0 = map(2090, -800), w1 = map(2840, -800), w2 = map(2840, 2600), w3 = map(2090, 2600);
    c.beginPath(); c.moveTo(w0[0], w0[1]); c.lineTo(w1[0], w1[1]); c.lineTo(w2[0], w2[1]); c.lineTo(w3[0], w3[1]); c.closePath(); c.fill();
    // 交差道路
    c.strokeStyle = 'rgba(140,150,165,0.55)'; c.lineWidth = 4;
    for (const ax of (g.world.crossAxes || [])) { const a = map(ax.x - ax.dx * 110, ax.z - ax.dz * 110), b = map(ax.x + ax.dx * 110, ax.z + ax.dz * 110); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    // ルート
    const i0 = Math.max(0, Math.floor((p.s - 500) / r.STEP)), i1 = Math.min(r.N - 1, Math.floor((p.s + 700) / r.STEP));
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(120,130,145,0.9)'; c.lineWidth = 7; c.beginPath();
    for (let i = i0; i <= i1; i += 2) { const q = map(r.xs[i], r.zs[i]); if (i === i0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); } c.stroke();
    c.strokeStyle = '#38e1ff'; c.lineWidth = 4; c.beginPath(); let st = false;
    for (let i = Math.floor(p.s / r.STEP); i <= i1; i += 2) { const q = map(r.xs[i], r.zs[i]); if (!st) { c.moveTo(q[0], q[1]); st = true; } else c.lineTo(q[0], q[1]); } c.stroke();
    // 信号
    for (const X of this.L.intersections) { if (X.type !== 'signal' || !X.state) continue; const a = r.at(X.sStop); const q = map(a.x, a.z); c.fillStyle = X.state.main === 'G' ? '#2fe0a0' : X.state.main === 'Y' ? '#ffc000' : '#ff3b30'; c.beginPath(); c.arc(q[0], q[1], 4.5, 0, 7); c.fill(); }
    for (const X of this.L.intersections) { if (X.type !== 'stop') continue; const a = r.at(X.sStop); const q = map(a.x, a.z); c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(q[0] - 5, q[1] - 4); c.lineTo(q[0] + 5, q[1] - 4); c.lineTo(q[0], q[1] + 5); c.fill(); }
    // ゴール
    const gl = r.at(r.goalS); const gq = map(gl.x, gl.z); c.font = '16px sans-serif'; c.textAlign = 'center'; c.fillText('🏁', gq[0], gq[1]);
    // NPC
    c.fillStyle = 'rgba(255,255,255,0.7)'; for (const car of g.traffic.cars) { const q = map(car.x, car.z); c.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3); }
    // パトカー
    if (g.police.active) { const q = map(g.police.x, g.police.z); c.fillStyle = Math.floor(g.time * 6) % 2 ? '#ff2020' : '#2060ff'; c.beginPath(); c.arc(q[0], q[1], 6, 0, 7); c.fill(); }
    c.restore();
    // 自車
    c.fillStyle = '#ffd34a'; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, cy - 9); c.lineTo(cx + 6.5, cy + 7); c.lineTo(cx, cy + 3); c.lineTo(cx - 6.5, cy + 7); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, W / 2 - 2, 0, 7); c.stroke();
    // 北
    const nq = [cx + (0 * rx + -1 * rz) * (W / 2 - 14), cy - (0 * fx + -1 * fz) * (W / 2 - 14)]; c.fillStyle = '#ff6b6b'; c.font = 'bold 13px ' + FONT; c.fillText('N', nq[0], nq[1]);
    $('cpName').textContent = (r.checkpoints.filter(cp => cp.s <= p.s).pop() || r.checkpoints[0]).name;
    const pct = Math.min(100, p.s / r.goalS * 100); $('pfill').style.width = pct + '%'; $('pcar').style.left = pct + '%';
  }
}

// ---------------- 結果・SNS共有 ----------------
export function rankOf(res) {
  if (res.outcome === 'arrest') return { r: '検挙', c: '#ff4b4b', msg: '違反点数が累積し、免許停止相当で検挙されました…' };
  if (res.outcome === 'quit') return { r: '途中降車', c: '#ff9f43', msg: 'お客様が怒って降りてしまいました…' };
  if (res.points === 0 && res.satisfaction >= 85) return { r: 'S', c: '#ffd34a', msg: '模範運転！ お客様も大満足の完璧なドライブ。' };
  if (res.points === 0) return { r: 'A', c: '#3ddc84', msg: '無違反で到着！ 安全運転ありがとうございました。' };
  if (res.points <= 2) return { r: 'B', c: '#38e1ff', msg: 'ほぼ安全運転。次は無違反を目指そう！' };
  if (res.points <= 5) return { r: 'C', c: '#ffc23d', msg: '違反が目立ちます。交通ルールを守りましょう。' };
  return { r: 'D', c: '#ff6b6b', msg: '危険運転…！ 交通安全を心がけて。' };
}
export function gameURL() { try { const u = new URL(location.href); u.search = ''; u.hash = ''; if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return GAME_URL_FALLBACK; return u.toString(); } catch (e) { return GAME_URL_FALLBACK; } }

export function shareText(res, rk) {
  if (res.outcome === 'goal') return '🚕 交通安全タクシーで渋谷駅→東京ビッグサイトを走破！ ランク【' + rk.r + '】 タイム ' + fmtTime(res.time) + ' / 運賃 ' + yen(res.fare) + ' / 違反 ' + res.points + '点 / 満足度 ' + Math.round(res.satisfaction) + '%';
  if (res.outcome === 'arrest') return '🚨 交通安全タクシーで違反を重ねて検挙されました…（違反 ' + res.points + '点・走行 ' + res.realKm.toFixed(1) + 'km）みんなは安全運転で！';
  return '🚕 交通安全タクシーでお客様を怒らせて途中降車…（走行 ' + res.realKm.toFixed(1) + 'km）';
}

export function drawShareCard(res, rk, shot) {
  return new Promise((resolve) => {
    const W = 1200, H = 630; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const finish = () => {
      const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(8,14,26,0.94)'); g.addColorStop(0.55, 'rgba(8,14,26,0.75)'); g.addColorStop(1, 'rgba(8,14,26,0.15)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#ffd34a'; x.fillRect(0, 0, W, 8);
      x.textBaseline = 'alphabetic'; x.textAlign = 'left';
      x.fillStyle = '#ffd34a'; x.font = 'bold 30px ' + FONT; x.fillText('🚕 交通安全タクシー', 56, 74);
      x.fillStyle = '#ffffff'; x.font = 'bold 44px ' + FONT; x.fillText('渋谷駅 → 東京ビッグサイト', 56, 132);
      x.fillStyle = rk.c; x.font = 'bold 150px ' + FONT; x.fillText(rk.r, 56, 300);
      x.fillStyle = '#e8eef5'; x.font = 'bold 26px ' + FONT; x.fillText(res.outcome === 'goal' ? 'RANK' : 'RESULT', rk.r.length > 1 ? 56 + rk.r.length * 150 : 200, 300);
      const rows = [['タイム', fmtTime(res.time)], ['運賃', yen(res.fare)], ['違反点数', res.points + '点'], ['乗客満足度', Math.round(res.satisfaction) + '%'], ['安全スコア', res.safety + ' / 100'], ['走行距離', res.realKm.toFixed(1) + 'km']];
      rows.forEach((rw, i) => { const cx = 56 + (i % 2) * 300, cy = 370 + Math.floor(i / 2) * 64; x.fillStyle = '#93a4b8'; x.font = '600 22px ' + FONT; x.fillText(rw[0], cx, cy); x.fillStyle = '#ffffff'; x.font = 'bold 36px ' + FONT; x.fillText(rw[1], cx, cy + 38); });
      x.fillStyle = '#93a4b8'; x.font = '600 22px ' + FONT; x.fillText('#交通安全タクシー  ' + gameURL().replace(/^https?:\/\//, ''), 56, 600);
      resolve(c);
    };
    if (shot) { const img = new Image(); img.onload = () => { const s = Math.max(W / img.width, H / img.height); x.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); finish(); }; img.onerror = () => { x.fillStyle = '#0b1220'; x.fillRect(0, 0, W, H); finish(); }; img.src = shot; }
    else { x.fillStyle = '#0b1220'; x.fillRect(0, 0, W, H); finish(); }
  });
}
