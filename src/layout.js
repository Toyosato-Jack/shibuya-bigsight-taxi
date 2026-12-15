// 交差点・横断歩道・標識・路面標示などの配置データ
import { ROAD } from './route.js';

export function buildLayout(route) {
  const wp = route.wp;
  const L = { intersections: [], crosswalks: [], stubs: [], parking: [], signs: [], decals: [], guides: [], turns: [], nameplates: [] };

  function cycleGeneric() { return [{ d: 15, m: 'G', c: 'R' }, { d: 3, m: 'Y', c: 'R' }, { d: 2, m: 'R', c: 'R' }, { d: 11, m: 'R', c: 'G' }, { d: 3, m: 'R', c: 'Y' }, { d: 2, m: 'R', c: 'R' }]; }
  function cycleScramble() { return [{ d: 15, m: 'G', c: 'R' }, { d: 3, m: 'Y', c: 'R' }, { d: 2, m: 'R', c: 'R' }, { d: 9, m: 'R', c: 'G' }, { d: 3, m: 'R', c: 'Y' }, { d: 2, m: 'R', c: 'R' }, { d: 12, m: 'R', c: 'R', scr: true }, { d: 3, m: 'R', c: 'R', scr: true, fl: true }, { d: 1, m: 'R', c: 'R' }]; }

  function addX(id, o) {
    const w = wp[id];
    const corner = !!o.corner;
    const X = Object.assign({ id: id, s: w.s, x: w.x, z: w.z, sA: w.sA, sB: w.sB, corner: corner, turn: null, type: 'signal', crossCls: 'arterial', tee: false }, o);
    if (corner) X.turn = w.turn > 0 ? 'R' : 'L';
    const cc = X.crossCls === 'scramble' ? { half: 9, sidewalk: 4 } : (ROAD[X.crossCls] || ROAD.arterial);
    X.crossHalf = cc.half; X.crossOuter = cc.half + (cc.sidewalk || 0);
    if (X.crossCls === 'scramble') { X.cwNear = X.s - 15; X.cwFar = X.s + 15; X.sStop = X.s - 19; X.cwWidth = 5; }
    else if (corner) { X.cwNear = X.sA - 4; X.cwFar = X.sB + 4; X.sStop = X.sA - 8; X.cwWidth = 4; }
    else { X.cwNear = X.s - X.crossOuter - 2.5; X.cwFar = X.s + X.crossOuter + 2.5; X.sStop = X.s - X.crossOuter - 6; X.cwWidth = 4; }
    if (X.type === 'stop') { X.sStop = corner ? X.sA - 3 : X.s - X.crossOuter - 1.5; X.cwNear = null; }
    X.box0 = X.sStop - 1; X.box1 = (corner ? X.sB : X.s + X.crossOuter) + 2;
    if (X.type === 'signal') {
      X.cycle = X.crossCls === 'scramble' ? cycleScramble() : cycleGeneric();
      X.cycleLen = X.cycle.reduce((a, b) => a + b.d, 0);
      X.offset = o.offset != null ? o.offset : Math.floor(((X.s * 7.31) % 1) * X.cycleLen * 1000) / 1000 + (X.s % 13);
    }
    L.intersections.push(X);
    if (X.cwNear != null) L.crosswalks.push({ s: X.cwNear, X: X, width: X.cwWidth, signal: X.type === 'signal', id: id + '_n' });
    if (X.cwFar != null && X.type === 'signal') L.crosswalks.push({ s: X.cwFar, X: X, width: X.cwWidth, signal: true, id: id + '_f' });
    if (corner) L.turns.push({ X: X, s: X.s, dir: X.turn });
    return X;
  }

  addX('scramble', { name: '渋谷駅前', en: 'Shibuya Sta.', crossCls: 'scramble', scramble: true, offset: 14 });
  addX('miyamasu', { name: '宮益坂下', en: 'Miyamasuzaka-shita' });
  addX('nishiazabu', { name: '西麻布', en: 'Nishi-azabu' });
  addX('roppongi', { name: '六本木', en: 'Roppongi', corner: true });
  addX('iikura', { name: '飯倉片町', en: 'Iikura-katamachi', corner: true });
  addX('narrow1', { name: '', en: '', type: 'stop', crossCls: 'stub' });
  addX('shibakoen', { name: '芝公園', en: 'Shiba Park', type: 'stop', corner: true, tee: true });
  addX('shibadaimon', { name: '芝大門', en: 'Shiba-daimon', corner: true });
  addX('hamamatsucho', { name: '浜松町', en: 'Hamamatsucho', corner: true });
  addX('shibaura', { name: '芝浦三丁目', en: 'Shibaura 3-chome' });
  addX('loopturn', { name: '芝浦ふ頭', en: 'Shibaura-futo', corner: true });
  addX('daiba', { name: '台場', en: 'Daiba' });
  addX('ariake', { name: '有明', en: 'Ariake' });

  // 信号なし横断歩道（歩行者優先！）
  const midCW = [
    { s: (wp.miyamasu.s + wp.nishiazabu.s) / 2, id: 'cw_aoyama' },
    { s: wp.gaien.s, id: 'cw_gaien' },
    { s: (wp.narrow1.s + wp.shibakoen.sA) / 2, id: 'cw_school', school: true },
    { s: (wp.daiba.s + wp.ariakeCurve.s) / 2, id: 'cw_odaiba' },
    { s: wp.bigsight.sB + 30, id: 'cw_bigsight' },
  ];
  for (const c of midCW) L.crosswalks.push({ s: c.s, X: null, width: 4, signal: false, id: c.id, school: !!c.school });

  // 交差点のパターン（信号状態）
  L.signalState = function (X, t) {
    let p = ((t + X.offset) % X.cycleLen + X.cycleLen) % X.cycleLen; let acc = 0, idx = 0;
    for (let i = 0; i < X.cycle.length; i++) { if (p < acc + X.cycle[i].d) { idx = i; break; } acc += X.cycle[i].d; }
    const ph = X.cycle[idx]; const rem = acc + ph.d - p;
    // 歩行者: 主道路を横断 = 交差道路が青の間（スクランブルは専用現示）
    let pedMain = 'R', pedCross = 'R';
    if (X.scramble) { if (ph.scr) pedMain = pedCross = ph.fl ? 'F' : 'G'; }
    else {
      if (ph.c === 'G') pedMain = rem > 3 ? 'G' : 'F';
      if (ph.m === 'G') pedCross = rem > 4 ? 'G' : 'F';
    }
    return { main: ph.m, cross: ph.c, pedMain: pedMain, pedCross: pedCross, scr: !!ph.scr, rem: rem };
  };

  // 側道（左側は進入禁止）
  const stubS = [wp.miyamasu.s + 110, wp.nishiazabu.s + 140, wp.roppongi.sB + 75, wp.shibadaimon.sB + 110, wp.hamamatsucho.sB + 105, wp.shibaura.s - 110, wp.ariakeCurve.s + 70];
  for (const s of stubS) { L.stubs.push({ s: s, side: 1, cls: 'stub', len: 60, noEntry: true }); L.stubs.push({ s: s + 9, side: -1, cls: 'stub', len: 60, noEntry: false }); }

  // 駐車禁止区間
  L.parking.push({ s0: wp.miyamasu.s + 30, s1: wp.nishiazabu.s - 40, key: 'noparking' });
  L.parking.push({ s0: wp.shibadaimon.sB + 20, s1: wp.hamamatsucho.sA - 40, key: 'nostopping' });
  L.parking.push({ s0: wp.daiba.s + 40, s1: wp.ariake.s - 40, key: 'noparking' });
  L.parking.push({ s0: wp.bridgeStart.s, s1: wp.odaibaGround.s, key: 'nostopping' });
  L.school = { s0: wp.iikura.sB + 5, s1: wp.shibakoen.sA - 5 };

  const inBox = (s, m) => L.intersections.some(X => s > X.box0 - (m || 0) && s < X.box1 + (m || 0)) || L.crosswalks.some(c => Math.abs(s - c.s) < 4 + (m || 0)) || L.stubs.some(b => Math.abs(s - b.s) < 6);
  L.inBox = inBox;
  const sign = (key, s, o) => { L.signs.push(Object.assign({ key: key, s: s, side: 1, both: false }, o || {})); };
  const decal = (key, s, lat, o) => { L.decals.push(Object.assign({ key: key, s: s, lat: lat, w: 2.6, l: 6 }, o || {})); };
  const lanesAt = (s) => route.classAt(s).lanes;

  // 最高速度標識（区間の始まり＋約220m毎）＋路面の数字
  for (const g of route.limits) {
    for (let s = g.s0 + 12; s < g.s1 - 40; s += 220) {
      let ss = s; let k = 0; while (inBox(ss, 6) && k < 30) { ss += 4; k++; }
      if (ss > route.total - 20) break;
      const cls = route.clsName(ss);
      sign('limit' + g.v, ss, { both: cls === 'arterial' || cls === 'bridge' });
      const dsS = ss + 20; if (!inBox(dsS, 8)) for (const ln of lanesAt(dsS)) decal('num' + g.v, dsS, ln, { w: 2.2, l: 5.5 });
    }
  }
  // 交差点まわり
  for (const X of L.intersections) {
    if (X.type === 'signal') {
      const prev = L.intersections.filter(Y => Y.s < X.s).pop();
      if (!prev || X.s - prev.s > 260) sign('signal_ahead', X.sStop - 100, {});
      // 停止線
      const cls = route.classAt(X.sStop);
      decal('stopline', X.sStop, cls.oneWay ? 0 : cls.half / 2, { w: cls.oneWay ? cls.half * 2 - 0.4 : cls.half - 0.3, l: 0.45 });
      // 車線の矢印
      if (X.corner) { const a = X.turn === 'R' ? 'arrowR' : 'arrowSL'; for (const ln of cls.lanes) decal(ln < 3 && X.turn === 'R' ? 'arrowR' : (X.turn === 'R' ? 'arrowS' : (ln > 3 ? 'arrowSL' : 'arrowS')), X.sStop - 12, ln, { w: 1.4, l: 5 }); }
      else for (const ln of cls.lanes) decal('arrowS', X.sStop - 12, ln, { w: 1.4, l: 5 });
      if (X.name) L.nameplates.push({ X: X });
    } else if (X.type === 'stop') {
      const cls = route.classAt(X.sStop);
      sign('stop', X.sStop + 0.5, { lat: cls.half + 0.9 });
      decal('stopline', X.sStop, 0, { w: cls.half * 2 - 0.4, l: 0.45 });
      decal('tomare', X.sStop - 7, 0, { w: 2.4, l: 6 });
      if (X.id === 'shibakoen') sign('rightturn', X.sStop - 6, { lat: cls.half + 0.9, h: 1.9 });
      if (X.id === 'narrow1') sign('straight', X.sStop - 8, { lat: cls.half + 0.9, h: 1.9 });
    }
  }
  // 横断歩道（標識＋菱形マーク＋ゼブラ）
  for (const c of L.crosswalks) {
    const cls = route.classAt(c.s);
    decal('zebra', c.s, 0, { w: cls.half * 2, l: c.width, zebra: true });
    if (!c.signal) {
      sign('crosswalk', c.s - c.width / 2 - 0.5, { both: !cls.oneWay, lat: cls.half + 0.8 });
      for (const d of [30, 50]) { const ds = c.s - d; if (!inBox(ds, 2)) for (const ln of cls.oneWay ? [0] : cls.lanes) decal('diamond', ds, ln, { w: 1.5, l: 5 }); }
      if (!c.school) decal('stopline', c.s - c.width / 2 - 2.0, cls.oneWay ? 0 : cls.half / 2, { w: cls.oneWay ? cls.half * 2 - 0.4 : cls.half - 0.3, l: 0.3 });
    } else if (c.X && c.s < c.X.s) {
      sign('crosswalk', c.s + c.width / 2 + 0.3, { lat: cls.half + 1.2, h: 2.2 });
    }
  }
  // スクールゾーン
  sign('school', L.school.s0 + 6, { aux: 'aux_school' });
  sign('limit30', L.school.s0 + 14, { aux: 'aux_zone' });
  decal('school', L.school.s0 + 30, 0, { w: 2.8, l: 11 });
  decal('school', wp.narrow1.sB + 25, 0, { w: 2.8, l: 11 });
  sign('school', wp.narrow1.sB + 15, {});
  // 一方通行
  sign('oneway', wp.iikura.sB + 8, { lat: ROAD.narrow.half + 0.8, side: 1, oneway: true });
  sign('oneway', wp.narrow1.sB + 6, { lat: ROAD.narrow.half + 0.8, side: 1, oneway: true });
  sign('noentry', wp.shibakoen.sA - 1, { lat: -(ROAD.narrow.half + 0.6), reverse: true });
  // 側道の進入禁止
  for (const b of L.stubs) if (b.noEntry) L.signs.push({ key: 'noentry', s: b.s - 4.2, side: 1, stub: b, both: false, aux: 'aux_except' });
  // 駐車禁止区間
  for (const p of L.parking) {
    sign(p.key, p.s0 + 2, { aux: 'aux_koko', both: true });
    for (let s = p.s0 + 160; s < p.s1 - 40; s += 160) if (!inBox(s, 4)) sign(p.key, s, { aux: p.key === 'noparking' ? 'aux_time' : null });
  }
  // 転回禁止・その他警戒標識
  sign('noturn', wp.miyamasu.s + 60, { both: true });
  sign('noturn', wp.hamamatsucho.sB + 160, {});
  sign('curve_left', wp.loopIn.s - 70, {});
  sign('slope', wp.loopIn.s - 40, {});
  sign('wind', wp.bridgeStart.s + 40, {});
  sign('wind', wp.bridgeStart.s + 420, { both: true });
  sign('curve_right', wp.ariakeCurve.sA - 60, {});
  // 方面案内（オーバーヘッド）
  const guide = (s, items, title) => L.guides.push({ s: s, items: items, title: title || '' });
  guide(wp.scramble.s - 75, [{ dir: 'up', ja: '六本木', en: 'Roppongi', route: '412' }, { dir: 'left', ja: '原宿', en: 'Harajuku' }, { dir: 'right', ja: '恵比寿', en: 'Ebisu' }]);
  guide(wp.roppongi.sA - 120, [{ dir: 'up', ja: '霞が関', en: 'Kasumigaseki' }, { dir: 'right', ja: '東京タワー', en: 'Tokyo Tower', route: '319' }, { dir: 'left', ja: '青山', en: 'Aoyama' }]);
  guide(wp.iikura.sA - 85, [{ dir: 'up', ja: '赤羽橋', en: 'Akabanebashi' }, { dir: 'left', ja: '芝公園', en: 'Shiba Park' }]);
  guide(wp.shibadaimon.sA - 80, [{ dir: 'up', ja: '三田', en: 'Mita' }, { dir: 'left', ja: '浜松町', en: 'Hamamatsucho' }]);
  guide(wp.hamamatsucho.sA - 110, [{ dir: 'up', ja: '新橋', en: 'Shimbashi' }, { dir: 'right', ja: '芝浦', en: 'Shibaura', route: '316' }]);
  guide(wp.loopturn.sA - 110, [{ dir: 'up', ja: '品川', en: 'Shinagawa' }, { dir: 'left', ja: 'レインボーブリッジ', en: 'Rainbow Bridge' }]);
  guide(wp.daiba.s - 120, [{ dir: 'up', ja: '有明', en: 'Ariake' }, { dir: 'right', ja: '青海', en: 'Aomi' }], '東京ビッグサイト ↑');
  guide(wp.ariake.s - 120, [{ dir: 'up', ja: '東京ビッグサイト', en: 'Tokyo Big Sight' }, { dir: 'left', ja: '豊洲', en: 'Toyosu' }]);
  L.portal = { s: wp.bridgeStart.s + 15, ja: 'レインボーブリッジ', en: 'RAINBOW BRIDGE' };
  return L;
}
