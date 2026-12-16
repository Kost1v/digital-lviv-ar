// Three.js 3D-сцена для Львівської ратуші: рендер, освітлення, атмосфери, згладжування пози.
import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { ATMOSPHERES, MODEL_SCALE, HOME } from './config.js';

const { clamp, lerp } = THREE.MathUtils;

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.width = 1;
    this.height = 1;
    this.maxDpr = 2;
    this.markerWidth = 1200;

    const renderer = new THREE.WebGLRenderer({
      canvas, alpha: true, powerPreference: 'high-performance',
      antialias: (window.devicePixelRatio || 1) < 2.6,
    });
    renderer.setClearColor(0x000000, 0);
    renderer.localClippingEnabled = true;
    this.renderer = renderer;

    const scene = this.scene = new THREE.Scene();
    const camera = this.camera = new THREE.PerspectiveCamera(45, 1, 10, 100000);
    scene.add(camera);

    const anchor = this.anchor = new THREE.Group();
    const rig = this.rig = new THREE.Group();
    const mover = this.mover = new THREE.Group();
    const dio = this.dio = new THREE.Group();
    const spin = this.spin = new THREE.Group();
    const model = this.model = new THREE.Group();
    anchor.visible = false;
    anchor.scale.setScalar(this.markerWidth);
    mover.position.set(HOME.x, HOME.y, 0);
    dio.position.set(0, 0, 0.004);
    dio.rotation.x = Math.PI / 2 + HOME.tilt;
    model.scale.setScalar(MODEL_SCALE);
    scene.add(anchor);
    anchor.add(rig);
    rig.add(mover);
    mover.add(dio);
    dio.add(spin);
    spin.add(model);

    this.inspRig = new THREE.Group();
    camera.add(this.inspRig);

    this.setupLights();

    this.targetP = new THREE.Vector3();
    this.targetQ = new THREE.Quaternion();
    this.targetS = new THREE.Vector3(1, 1, 1);
    this.hasPose = false;
  }

  setupLights() {
    const baseAmb = new THREE.AmbientLight(0xc2cad8, 0.85);
    const baseDir = new THREE.DirectionalLight(0xffffff, 1.55);
    baseDir.position.set(-0.5, 1, 1);
    this.amb = new THREE.AmbientLight(0xffffff, 0.95);
    this.hemi = new THREE.HemisphereLight(0xdfeaff, 0x2b3446, 0.58);
    this.scene.add(baseAmb, baseDir, this.amb, this.hemi);
    this.dirAR = new THREE.DirectionalLight(0xfff4dc, 2.15);
    this.anchor.add(this.dirAR, this.dirAR.target);
    this.dirCam = new THREE.DirectionalLight(0xfff4dc, 0);
    this.dirCam.position.set(-1.2, 1.8, 1.0);
    this.dirCam.target.position.set(0, 0, -2.4);
    this.camera.add(this.dirCam, this.dirCam.target);

    this.presets = ATMOSPHERES.map(a => ({
      amb: new THREE.Color(a.amb[0]), ai: a.amb[1],
      hs: new THREE.Color(a.hemi[0]), hg: new THREE.Color(a.hemi[1]), hi: a.hemi[2],
      dc: new THREE.Color(a.dir[0]), di: a.dir[1],
      ap: new THREE.Vector3(...a.ap), cp: new THREE.Vector3(...a.cp),
      night: a.night, dusk: a.dusk, snow: a.snow,
    }));
    const d = this.presets[0];
    this.cur = { amb: d.amb.clone(), ai: d.ai, hs: d.hs.clone(), hg: d.hg.clone(), hi: d.hi, dc: d.dc.clone(), di: d.di, ap: d.ap.clone(), cp: d.cp.clone() };
    this.env = { night: 0, dusk: 0, snow: 0 };
  }

  updateLights(index, dt, k) {
    const T = this.presets[index], c = this.cur, e = this.env, a = 1 - Math.exp(-dt / 380);
    c.amb.lerp(T.amb, a); c.hs.lerp(T.hs, a); c.hg.lerp(T.hg, a); c.dc.lerp(T.dc, a);
    c.ai = lerp(c.ai, T.ai, a); c.hi = lerp(c.hi, T.hi, a); c.di = lerp(c.di, T.di, a);
    c.ap.lerp(T.ap, a); c.cp.lerp(T.cp, a);
    e.night = lerp(e.night, T.night, a); e.dusk = lerp(e.dusk, T.dusk, a); e.snow = lerp(e.snow, T.snow, a);
    this.amb.color.copy(c.amb); this.amb.intensity = c.ai;
    this.hemi.color.copy(c.hs); this.hemi.groundColor.copy(c.hg); this.hemi.intensity = c.hi;
    this.dirAR.color.copy(c.dc); this.dirCam.color.copy(c.dc);
    this.dirAR.position.copy(c.ap); this.dirCam.position.copy(c.cp);
    this.dirAR.intensity = c.di * (1 - k);
    this.dirCam.intensity = c.di * k;
    return e;
  }

  async loadModel(url, onProgress) {
    const gltf = await new GLTFLoader().loadAsync(url, ev => {
      if (ev.lengthComputable && ev.total) onProgress?.(ev.loaded / ev.total);
    });
    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    gltf.scene.traverse(o => { if (o.isMesh && o.material.map) o.material.map.anisotropy = maxAniso; });
    this.model.add(gltf.scene);
  }

  async loadShadow(url) {
    const map = await new THREE.TextureLoader().loadAsync(url);
    map.colorSpace = THREE.SRGBColorSpace;
    const shadow = this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.76),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    );
    shadow.position.z = 0.004;
    this.mover.add(shadow);
  }

  async precompile(fx) {
    const vis = this.anchor.visible;
    this.anchor.visible = true;
    fx.scan();
    const a = this.renderer.compileAsync(this.scene, this.camera);
    fx.skipScan();
    const b = this.renderer.compileAsync(this.scene, this.camera);
    this.anchor.visible = vis;
    await Promise.race([Promise.all([a, b]), new Promise(res => setTimeout(res, 4000))]);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.applyPixelRatio();
  }

  setMaxDpr(v) {
    this.maxDpr = v;
    this.applyPixelRatio();
  }

  applyPixelRatio() {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxDpr));
    this.renderer.setSize(this.width, this.height, false);
  }

  studioCamera() {
    const c = this.camera;
    c.fov = 45; c.near = 10; c.far = 100000; c.aspect = this.width / this.height;
    c.updateProjectionMatrix();
  }

  arCamera(video, P) {
    const cw = this.width, ch = this.height;
    const ratio = video.videoWidth / video.videoHeight;
    const dw = ratio > cw / ch ? ch * ratio : cw;
    const dh = ratio > cw / ch ? ch : cw / ratio;
    const c = this.camera;
    c.fov = 2 * Math.atan((1 / P[5] / dh) * ch) * 180 / Math.PI;
    c.aspect = cw / ch;
    c.near = P[14] / (P[10] - 1);
    c.far = P[14] / (P[10] + 1);
    c.updateProjectionMatrix();
    const s = video.style;
    s.width = dw + 'px';
    s.height = dh + 'px';
    s.left = (cw - dw) / 2 + 'px';
    s.top = (ch - dh) / 2 + 'px';
  }

  setMarkerWidth(w) {
    this.markerWidth = w;
  }

  setPose(matrix) {
    if (!matrix) { this.hasPose = false; this.anchor.visible = false; return; }
    matrix.decompose(this.targetP, this.targetQ, this.targetS);
    if (!this.hasPose) {
      this.hasPose = true;
      this.anchor.position.copy(this.targetP);
      this.anchor.quaternion.copy(this.targetQ);
      this.anchor.scale.copy(this.targetS);
      this.anchor.visible = true;
    }
  }

  smoothPose(dt) {
    if (!this.hasPose) return;
    const a = this.anchor;
    const move = a.position.distanceTo(this.targetP) / this.markerWidth;
    const turn = a.quaternion.angleTo(this.targetQ);
    const urgency = clamp(move / 0.06 + turn / 0.1, 0, 1);
    const k = 1 - Math.exp(-dt / lerp(110, 28, urgency));
    a.position.lerp(this.targetP, k);
    a.quaternion.slerp(this.targetQ, k);
    a.scale.lerp(this.targetS, k);
  }

  render() { this.renderer.render(this.scene, this.camera); }
  clear() { this.renderer.clear(); }
}
