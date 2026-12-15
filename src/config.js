// ゲーム全体の設定
export const FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic","YuGothic","Meiryo","Noto Sans JP","Noto Sans CJK JP",sans-serif';

export const QUALITY = {
  high: { label: '高', pixelRatio: 1.5, shadowSize: 4096, shadowRange: 70, gtao: true, bloom: true, msaa: 4, npc: 26, peds: 1.0, farCity: true, probe: true, carCube: true, fogScale: 1.0, anisotropy: 8 },
  mid:  { label: '中', pixelRatio: 1.0, shadowSize: 2048, shadowRange: 60, gtao: true, bloom: true, msaa: 2, npc: 18, peds: 0.75, farCity: true, probe: false, carCube: false, fogScale: 1.25, anisotropy: 4 },
  low:  { label: '低', pixelRatio: 0.75, shadowSize: 1024, shadowRange: 45, gtao: false, bloom: false, msaa: 0, npc: 10, peds: 0.5, farCity: false, probe: false, carCube: false, fogScale: 1.8, anisotropy: 2 },
};

export const TIME_OF_DAY = {
  day:     { label: '昼' },
  evening: { label: '夕暮れ' },
  night:   { label: '夜' },
};

// 反則点数・反則金（ゲーム用の目安。普通車相当）
export const VIOLATIONS = {
  speed1:    { name: '速度超過(15km/h未満)', points: 1, fine: 9000 },
  speed2:    { name: '速度超過(15〜19km/h)', points: 1, fine: 12000 },
  speed3:    { name: '速度超過(20〜24km/h)', points: 2, fine: 15000 },
  speed4:    { name: '速度超過(25〜29km/h)', points: 3, fine: 18000 },
  speed5:    { name: '速度超過(30km/h以上)', points: 6, fine: 0, red: true },
  signal:    { name: '信号無視(赤色等)', points: 2, fine: 9000 },
  stop:      { name: '指定場所一時不停止等', points: 2, fine: 7000 },
  noEntry:   { name: '通行禁止違反(進入禁止)', points: 2, fine: 7000 },
  wrongSide: { name: '通行区分違反(右側通行)', points: 2, fine: 9000 },
  wrongWay:  { name: '通行区分違反(逆走)', points: 2, fine: 9000 },
  sidewalk:  { name: '通行区分違反(歩道通行)', points: 2, fine: 9000 },
  pedestrian:{ name: '横断歩行者等妨害等', points: 2, fine: 9000 },
  turnSignal:{ name: '合図不履行', points: 1, fine: 6000 },
  parking:   { name: '駐車違反(駐車禁止場所等)', points: 1, fine: 10000 },
  crash:     { name: '安全運転義務違反(接触事故)', points: 2, fine: 9000 },
  injury:    { name: '人身事故', points: 6, fine: 0, red: true },
};

export const POLICE_DISPATCH_POINTS = 2;   // 未処理の違反点数がこれ以上でパトカー出動
export const ARREST_POINTS = 6;            // 捕まった時点で累積がこれ以上なら検挙（免許停止相当）
export const GAME_URL_FALLBACK = 'https://toyosato-jack.github.io/shibuya-bigsight-taxi/';
export const REAL_ROUTE_KM = 13.2;         // 実際の渋谷駅→東京ビッグサイトのおおよその道のり
