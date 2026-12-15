// WebAudio による効果音（すべてシンセサイズ）：エンジン・サイレン・ウインカー・警告・チャイム・衝突・横断歩道の誘導音
export class Audio {
  constructor() { this.ctx = null; this.enabled = true; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0.7; this.master.connect(c.destination);
    // エンジン（ハイブリッド車らしく控えめ）
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth'; this.eng2 = c.createOscillator(); this.eng2.type = 'triangle';
    this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 500;
    this.engG = c.createGain(); this.engG.gain.value = 0;
    this.eng.connect(this.engF); this.eng2.connect(this.engF); this.engF.connect(this.engG); this.engG.connect(this.master);
    this.eng.start(); this.eng2.start();
    // ロードノイズ / スキール
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const n = c.createBufferSource(); n.buffer = buf; n.loop = true; this.roadF = c.createBiquadFilter(); this.roadF.type = 'lowpass'; this.roadF.frequency.value = 400; this.roadG = c.createGain(); this.roadG.gain.value = 0; n.connect(this.roadF); this.roadF.connect(this.roadG); this.roadG.connect(this.master); n.start();
    const n2 = c.createBufferSource(); n2.buffer = buf; n2.loop = true; this.skF = c.createBiquadFilter(); this.skF.type = 'bandpass'; this.skF.frequency.value = 1800; this.skF.Q.value = 6; this.skG = c.createGain(); this.skG.gain.value = 0; n2.connect(this.skF); this.skF.connect(this.skG); this.skG.connect(this.master); n2.start();
    // 街の環境音
    const n3 = c.createBufferSource(); n3.buffer = buf; n3.loop = true; const af = c.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 250; this.ambG = c.createGain(); this.ambG.gain.value = 0.05; n3.connect(af); af.connect(this.ambG); this.ambG.connect(this.master); n3.start();
    // サイレン
    this.sir = c.createOscillator(); this.sir.type = 'square'; this.sirF = c.createBiquadFilter(); this.sirF.type = 'lowpass'; this.sirF.frequency.value = 2200; this.sirG = c.createGain(); this.sirG.gain.value = 0;
    this.sir.connect(this.sirF); this.sirF.connect(this.sirG); this.sirG.connect(this.master); this.sir.start();
    this.lastBlink = false; this.beepT = 0; this.piyoT = 0;
  }
  tone(f, dur, type, vol, when, slideTo) {
    if (!this.ctx) return; const c = this.ctx; const t = c.currentTime + (when || 0);
    const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol, freq) {
    if (!this.ctx) return; const c = this.ctx; const t = c.currentTime; const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900; const g = c.createGain(); g.gain.setValueAtTime(vol || 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur);
  }
  chime() { [659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.16, i * 0.12)); }
  good() { this.tone(880, 0.12, 'sine', 0.12); this.tone(1320, 0.18, 'sine', 0.1, 0.1); }
  violation() { this.tone(220, 0.25, 'square', 0.12); this.tone(180, 0.35, 'square', 0.12, 0.22); }
  crash() { this.noise(0.6, 0.8, 1200); this.tone(90, 0.4, 'sawtooth', 0.3); }
  bump() { this.noise(0.25, 0.35, 600); }
  horn() { this.tone(420, 0.35, 'square', 0.12); this.tone(500, 0.35, 'square', 0.1); }
  click() { this.tone(2400, 0.02, 'square', 0.05); }
  meter() { this.tone(1800, 0.05, 'sine', 0.04); }
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.15, i * 0.14)); }
  update(dt, st) {
    if (!this.ctx) return; const c = this.ctx; const t = c.currentTime;
    const v = Math.abs(st.v); const gearSpan = 9; const g = Math.min(4, Math.floor(v / gearSpan)); const rpm = (v - g * gearSpan) / gearSpan;
    const f = 38 + g * 6 + rpm * 55 + st.throttle * 10;
    this.eng.frequency.setTargetAtTime(f, t, 0.05); this.eng2.frequency.setTargetAtTime(f * 2.01, t, 0.05);
    this.engF.frequency.setTargetAtTime(300 + st.throttle * 700 + v * 15, t, 0.1);
    this.engG.gain.setTargetAtTime(st.active ? 0.035 + st.throttle * 0.05 + v * 0.0015 : 0, t, 0.1);
    this.roadG.gain.setTargetAtTime(st.active ? Math.min(0.12, v * 0.004) : 0, t, 0.1); this.roadF.frequency.setTargetAtTime(200 + v * 20, t, 0.1);
    this.skG.gain.setTargetAtTime(st.active ? Math.min(0.25, st.skid * 0.08) : 0, t, 0.05);
    // サイレン（ウー → 上下）
    if (st.siren) {
      const ph = (st.time % 3.2) / 3.2; const sf = 520 + 420 * (ph < 0.5 ? ph * 2 : (1 - ph) * 2);
      this.sir.frequency.setTargetAtTime(sf, t, 0.03);
      const vol = Math.min(0.22, 6 / Math.max(6, st.sirenDist)) ; this.sirG.gain.setTargetAtTime(vol, t, 0.1);
    } else this.sirG.gain.setTargetAtTime(0, t, 0.2);
    // ウインカー音
    if (st.blink !== this.lastBlink) { this.lastBlink = st.blink; if (st.signal) this.tone(st.blink ? 1500 : 1100, 0.025, 'square', 0.06); }
    // 速度警告
    this.beepT -= dt; if (st.over && this.beepT <= 0) { this.beepT = 0.6; this.tone(2200, 0.07, 'sine', 0.06); this.tone(2200, 0.07, 'sine', 0.06, 0.12); }
    // 視覚障害者用誘導音（ピヨピヨ）
    this.piyoT -= dt; if (st.piyo && this.piyoT <= 0) { this.piyoT = 1.0; this.tone(2600, 0.09, 'sine', 0.05, 0, 1900); this.tone(2600, 0.09, 'sine', 0.05, 0.18, 1900); }
  }
  speak(text) {
    try { if (!window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = 1.05; u.pitch = 0.8; u.volume = 0.9; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch (e) { }
  }
  mute(m) { if (this.master) this.master.gain.value = m ? 0 : 0.7; }
}
