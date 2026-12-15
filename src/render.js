// レンダラー・HDR環境光(IBL)・太陽光・ポストエフェクト（GTAO / Bloom）
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { LightProbeGenerator } from 'three/examples/jsm/lights/LightProbeGenerator.js';
import { QUALITY } from './config.js';

export class Renderer {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 6000);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.clock = { last: performance.now(), getDelta() { const n = performance.now(); const d = (n - this.last) / 1000; this.last = n; return d; } };
    this.qualityKey = 'high';
    this.time = 'day';
    // 光源
    this.sun = new THREE.DirectionalLight(0xffffff, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3; this.sun.shadow.blurSamples = 12;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0x000000, 0x8a8178, 0.35); // 地面からの照り返し（バウンス光の近似）
    this.scene.add(this.hemi);
    this.probe = new THREE.LightProbe(); this.probe.intensity = 0; this.scene.add(this.probe);
    this.sunDir = new THREE.Vector3(0.5, 0.7, 0.3).normalize();
    // 空（夕暮れ・夜用）
    this.sky = new Sky(); this.sky.scale.setScalar(5000); this.sky.material.uniforms.showSunDisc && (this.sky.material.uniforms.showSunDisc.value = 1);
    this.sky.frustumCulled = false;
    // 動的キューブマップ（車体の映り込み＆ローカル・ライトプローブ）
    this.cubeRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(1, 1500, this.cubeRT);
    this.cubeTimer = 0; this.probeBusy = false;
    this.composer = null;
    this.onResize = this.resize.bind(this);
    window.addEventListener('resize', this.onResize);
  }

  async loadHDR(url, onProgress) {
    const loader = new HDRLoader();
    const hdr = await new Promise((res, rej) => loader.load(url, res, onProgress, rej));
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    this.hdr = hdr;
    this.hdrEnv = this.pmrem.fromEquirectangular(hdr).texture;
    // HDRIの最も明るい画素から太陽方向を推定し、太陽光と映り込みを一致させる
    try {
      const img = hdr.image; const w = img.width, h = img.height, d = img.data;
      const isHalf = d instanceof Uint16Array; const f = isHalf ? THREE.DataUtils.fromHalfFloat : (v) => v;
      let best = -1, bx = 0, by = 0; let hr = 0, hg = 0, hb = 0, hc = 0;
      for (let y = 0; y < h / 2; y++) for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4; const R = f(d[i]), G = f(d[i + 1]), B = f(d[i + 2]); const L = R * 0.2126 + G * 0.7152 + B * 0.0722;
        if (L > best) { best = L; bx = x; by = y; }
        if (y > h * 0.44) { hr += R; hg += G; hb += B; hc++; }
      }
      const u = (bx + 0.5) / w, vt = 1 - (by + 0.5) / h;
      const lon = (u - 0.5) * Math.PI * 2, lat = (vt - 0.5) * Math.PI;
      this.hdrSunDir = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).normalize();
      if (this.hdrSunDir.y < 0.25) this.hdrSunDir.y = 0.45; this.hdrSunDir.normalize();
      const s = 1 / Math.max(1, hc); this.horizon = new THREE.Color(hr * s, hg * s, hb * s);
    } catch (e) { this.hdrSunDir = new THREE.Vector3(0.5, 0.65, 0.4).normalize(); this.horizon = new THREE.Color(0.7, 0.75, 0.82); }
  }

  setTimeOfDay(t) {
    this.time = t;
    const s = this.scene;
    const u = this.sky.material.uniforms;
    if (this.sky.parent) this.sky.parent.remove(this.sky);
    if (t === 'day') {
      this.sunDir.copy(this.hdrSunDir);
      s.background = this.hdr; s.backgroundIntensity = 0.9; s.backgroundBlurriness = 0.0;
      s.environment = this.hdrEnv; s.environmentIntensity = 1.0;
      this.sun.color.set(0xfff3e2); this.sun.intensity = 3.4;
      this.hemi.groundColor.set(0x8a8178); this.hemi.color.set(0x000000); this.hemi.intensity = 0.35;
      const fc = this.horizon.clone(); const m = Math.max(fc.r, fc.g, fc.b) || 1; fc.multiplyScalar(0.85 / m);
      s.fog = new THREE.FogExp2(fc, 0.00085);
      this.renderer.toneMappingExposure = 0.95;
      this.nightFactor = 0;
    } else {
      const elev = t === 'evening' ? 4 : -12, az = t === 'evening' ? 245 : 200;
      const phi = THREE.MathUtils.degToRad(90 - elev), th = THREE.MathUtils.degToRad(az);
      this.sunDir.setFromSphericalCoords(1, phi, th);
      u.turbidity.value = t === 'evening' ? 6 : 1.2; u.rayleigh.value = t === 'evening' ? 2.4 : 0.3; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.85;
      u.sunPosition.value.copy(this.sunDir);
      if (u.cloudCoverage) { u.cloudCoverage.value = t === 'evening' ? 0.35 : 0.25; u.cloudDensity.value = 0.5; }
      // 空からHDRの環境マップを生成（PMREM）
      const skyScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(1000); Object.assign(sky2.material.uniforms.sunPosition.value, this.sunDir);
      for (const k in u) if (sky2.material.uniforms[k] && k !== 'sunPosition') sky2.material.uniforms[k].value = u[k].value;
      sky2.material.uniforms.sunPosition.value.copy(this.sunDir);
      skyScene.add(sky2);
      if (t === 'night') { skyScene.background = new THREE.Color(0x0a1020); sky2.visible = false; const g = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: 0x0c1428 })); skyScene.add(g); }
      if (this.skyEnv) this.skyEnv.dispose();
      this.skyEnv = this.pmrem.fromScene(skyScene, 0.02).texture;
      s.environment = this.skyEnv;
      if (t === 'evening') {
        s.add(this.sky); s.background = null; s.environmentIntensity = 0.9;
        this.sun.color.set(0xffa868); this.sun.intensity = 2.2;
        this.hemi.groundColor.set(0x6a5048); this.hemi.color.set(0x101830); this.hemi.intensity = 0.35;
        s.fog = new THREE.FogExp2(new THREE.Color(0.55, 0.42, 0.38), 0.0011);
        this.renderer.toneMappingExposure = 0.9;
        this.nightFactor = 0.55;
      } else {
        s.background = new THREE.Color(0x070b16); s.environmentIntensity = 0.35;
        this.sunDir.set(-0.35, 0.75, 0.45).normalize(); // 月明かり
        this.sun.color.set(0x8fa8ff); this.sun.intensity = 0.25;
        this.hemi.groundColor.set(0x3a3028); this.hemi.color.set(0x0a1630); this.hemi.intensity = 0.5;
        s.fog = new THREE.FogExp2(new THREE.Color(0.035, 0.045, 0.07), 0.0012);
        this.renderer.toneMappingExposure = 1.15;
        this.nightFactor = 1;
      }
    }
    this.baseFogDensity = s.fog.density;
    this.applyFog();
  }

  applyFog() { const q = QUALITY[this.qualityKey]; if (this.scene.fog) this.scene.fog.density = this.baseFogDensity * q.fogScale; }

  setQuality(key) {
    this.qualityKey = key; const q = QUALITY[key];
    const pr = Math.min(window.devicePixelRatio || 1, 2) * q.pixelRatio;
    this.renderer.setPixelRatio(Math.max(0.5, Math.min(pr, 2)));
    const sh = this.sun.shadow;
    if (sh.map) { sh.map.dispose(); sh.map = null; }
    sh.mapSize.set(q.shadowSize, q.shadowSize);
    const R = q.shadowRange; const cam = sh.camera; cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.near = 1; cam.far = 600; cam.updateProjectionMatrix();
    this.buildComposer();
    this.applyFog();
    if (!q.probe) this.probe.intensity = 0;
  }

  buildComposer() {
    const q = QUALITY[this.qualityKey]; const r = this.renderer;
    if (this.composer) { this.composer.dispose && this.composer.dispose(); }
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.msaa });
    const c = new EffectComposer(r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.gtao = null; this.bloom = null;
    if (q.gtao) {
      const g = new GTAOPass(this.scene, this.camera, size.x, size.y);
      g.output = GTAOPass.OUTPUT.Default; g.blendIntensity = 0.85;
      g.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: this.qualityKey === 'high' ? 16 : 8, distanceFallOff: 1.0, screenSpaceRadius: false });
      g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: this.qualityKey === 'high' ? 16 : 8 });
      c.addPass(g); this.gtao = g;
    }
    if (q.bloom) { const b = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.4, 1.8); c.addPass(b); this.bloom = b; }
    c.addPass(new OutputPass());
    if (q.msaa === 0) c.addPass(new SMAAPass());
    this.composer = c;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
  }

  // 太陽の影カメラを車に追従（テクセル単位でスナップしてチラつき防止）
  followShadow(target) {
    const q = QUALITY[this.qualityKey];
    const texel = (q.shadowRange * 2) / q.shadowSize;
    const d = this.sunDir;
    const tx = Math.round(target.x / texel) * texel, tz = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(tx, target.y, tz);
    this.sun.position.set(tx + d.x * 250, target.y + Math.max(0.15, d.y) * 250, tz + d.z * 250);
    this.sun.target.updateMatrixWorld();
  }

  // 動的キューブマップ更新（高品質のみ）＋ 近傍の照り返しを球面調和ライトプローブとして近似
  updateLocalGI(pos, hideList, dt) {
    const q = QUALITY[this.qualityKey];
    if (!q.carCube && !q.probe) return;
    this.cubeTimer -= dt;
    if (this.cubeTimer > 0) return;
    this.cubeTimer = 0.25;
    for (const o of hideList) o.visible = false;
    this.cubeCam.position.set(pos.x, pos.y + 1.4, pos.z);
    const sm = this.renderer.shadowMap.autoUpdate; this.renderer.shadowMap.autoUpdate = false;
    this.cubeCam.update(this.renderer, this.scene);
    this.renderer.shadowMap.autoUpdate = sm;
    for (const o of hideList) o.visible = true;
    if (q.probe && !this.probeBusy) {
      this.probeBusy = true;
      LightProbeGenerator.fromCubeRenderTarget(this.renderer, this.cubeRT).then((p) => {
        this.probe.sh.copy(p.sh); this.probe.intensity = this.time === 'night' ? 0.9 : 0.45; this.probeBusy = false;
      }).catch(() => { this.probeBusy = false; });
    }
  }

  render() {
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
}
