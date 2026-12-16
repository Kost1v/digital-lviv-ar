// Відстеження Image Target (MindAR 1.2.5 Controller, Лаб. 6).
// Працює у 2 режимах:
//  1) якщо в assets/markers/targets.mind є скомпільований файл — завантажує його миттєво;
//  2) якщо targets.mind ще не згенерований вручну — автоматично компілює poster_ar_marker_v2.jpg
//     прямо в браузері (через вбудований MindAR Compiler) та кешує результат в IndexedDB!
import * as THREE from '../vendor/three/three.module.min.js';

const WARMUP = 2;
const MISS = 8; // missTolerance для стійкості до коротких відблисків (Лаб. 6)
const IDB_NAME = 'digital-lviv-mind';
const IDB_KEY = 'poster_ar_marker_v2';

function idbGet() {
  return new Promise(res => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('targets');
      req.onerror = () => res(null);
      req.onsuccess = () => {
        const tx = req.result.transaction('targets', 'readonly');
        const g = tx.objectStore('targets').get(IDB_KEY);
        g.onsuccess = () => res(g.result || null);
        g.onerror = () => res(null);
      };
    } catch (_) { res(null); }
  });
}

function idbPut(buf) {
  return new Promise(res => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('targets');
      req.onerror = () => res();
      req.onsuccess = () => {
        const tx = req.result.transaction('targets', 'readwrite');
        tx.objectStore('targets').put(buf, IDB_KEY);
        tx.oncomplete = () => res();
        tx.onerror = () => res();
      };
    } catch (_) { res(); }
  });
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

export class Tracker {
  constructor({ video, onPose, onResize }) {
    this.video = video;
    this.onPose = onPose;
    this.onResize = onResize;
    this.trackSide = 640;
    this.running = false;
    this.ready = false;
    this.gen = 0;
    this.stats = { fps: 0, ms: 0 };
    this.markerWidth = 1200;
    this.postMatrix = new THREE.Matrix4();
    this.pose = new THREE.Matrix4();
    this.controller = null;
    this.Controller = null;
    this.Compiler = null;
    this.targets = null;
  }

  async loadLibrary(targetsUrl, posterFallbackUrl, onCompileProgress) {
    const lib = this.Controller
      ? { Controller: this.Controller, Compiler: this.Compiler }
      : await import('../vendor/mindar/mindar-image.prod.js');
    this.Controller = lib.Controller;
    this.Compiler = lib.Compiler;

    if (this.targets) return;

    // 1. Пробуємо завантажити попередньо скомпільований targets.mind
    try {
      const r = await fetch(targetsUrl);
      if (r.ok) {
        const buf = await r.arrayBuffer();
        if (buf.byteLength > 1000) {
          this.targets = buf;
          onCompileProgress?.(100);
          return;
        }
      }
    } catch (_) { /* перейдемо до кешу або автокомпіляції */ }

    // 2. Перевіряємо локальний кеш IndexedDB
    const cached = await idbGet();
    if (cached && cached.byteLength > 1000) {
      this.targets = cached instanceof ArrayBuffer ? cached : cached.buffer;
      onCompileProgress?.(100);
      return;
    }

    // 3. Автоматична компіляція Image Target з плаката прямо у браузері
    const img = await loadImage(posterFallbackUrl);
    const compiler = new this.Compiler();
    await compiler.compileImageTargets([img], p => onCompileProgress?.(p));
    const exported = await compiler.exportData();
    const buf = exported instanceof ArrayBuffer ? exported : exported.buffer.slice(exported.byteOffset, exported.byteOffset + exported.byteLength);
    this.targets = buf;
    idbPut(buf);
  }

  inputSize() {
    const vw = this.video.videoWidth, vh = this.video.videoHeight;
    const k = Math.min(1, this.trackSide / Math.max(vw, vh));
    return [Math.round(vw * k), Math.round(vh * k)];
  }

  async build() {
    this.disposeController();
    const [w, h] = this.inputSize();
    this.video.width = w;
    this.video.height = h;
    this.builtFor = `${this.video.videoWidth}x${this.video.videoHeight}@${this.trackSide}`;
    if (!this.resizeBound) {
      this.resizeBound = () => this.handleVideoResize();
      this.video.addEventListener('resize', this.resizeBound);
    }
    const c = new this.Controller({
      inputWidth: w,
      inputHeight: h,
      maxTrack: 1,
      filterMinCF: 0.0001,
      filterBeta: 0.001,
    });
    const { dimensions } = c.addImageTargetsFromBuffer(this.targets.slice(0));
    const [mw, mh] = dimensions[0];
    this.markerWidth = mw;
    this.postMatrix.compose(new THREE.Vector3(mw / 2, mh / 2, 0), new THREE.Quaternion(), new THREE.Vector3(mw, mw, mw));
    this.controller = c;
    await c.dummyRun(this.video);
    this.ready = true;
  }

  disposeController() {
    this.ready = false;
    if (this.controller) {
      try { this.controller.dispose(); } catch (_) {}
      this.controller = null;
    }
  }

  async handleVideoResize() {
    this.onResize?.();
    const key = `${this.video.videoWidth}x${this.video.videoHeight}@${this.trackSide}`;
    if (!this.ready || key === this.builtFor || !this.video.videoWidth) return;
    await this.rebuild();
  }

  rebuild() {
    if (this.rebuilding) return this.rebuilding;
    this.ready = false;
    this.stop();
    this.rebuilding = Promise.resolve(this.loopDone)
      .then(() => this.build())
      .finally(() => { this.rebuilding = null; });
    return this.rebuilding;
  }

  projection() { return this.controller.getProjectionMatrix(); }

  start() {
    if (this.running || !this.ready) return;
    this.running = true;
    this.loopDone = this.loop(++this.gen).catch(e => {
      console.error('tracker', e);
      this.running = false;
    });
  }

  stop() {
    this.running = false;
    this.gen++;
    this.wake?.();
  }

  nextFrame() {
    return new Promise(res => {
      let done = false;
      const fin = () => { if (!done) { done = true; clearTimeout(t); this.wake = null; res(); } };
      const t = setTimeout(fin, 120);
      this.wake = fin;
      if (this.video.requestVideoFrameCallback) this.video.requestVideoFrameCallback(fin);
      else requestAnimationFrame(fin);
    });
  }

  async loop(gen) {
    const c = this.controller;
    let tracking = false, showing = false, hits = 0, miss = 0, mvt = null, last = performance.now(), n = 0, busy = 0;
    const alive = () => this.running && gen === this.gen;
    try {
      while (alive()) {
        await this.nextFrame();
        if (!alive()) break;
        if (this.video.readyState < 2) continue;
        const t0 = performance.now();
        const input = c.inputLoader.loadInput(this.video);
        try {
          if (!tracking) {
            const m = await c._detectAndMatch(input, [0]);
            if (!alive()) break;
            if (m.targetIndex === 0) { tracking = true; mvt = m.modelViewTransform; }
          }
          if (tracking) {
            const next = await c._trackAndUpdate(input, mvt, 0);
            if (!alive()) break;
            if (next === null) tracking = false; else mvt = next;
          }
        } finally {
          input.dispose();
        }
        if (tracking) {
          miss = 0;
          if (!showing && ++hits >= WARMUP) showing = true;
          if (showing) {
            this.pose.fromArray(c.getWorldMatrix(mvt, 0)).multiply(this.postMatrix);
            this.onPose(this.pose);
          }
        } else {
          hits = 0;
          if (showing && ++miss > MISS) { showing = false; this.onPose(null); }
        }
        const now = performance.now();
        busy += now - t0; n++;
        if (now - last > 1000) {
          this.stats.fps = Math.round(n * 1000 / (now - last));
          this.stats.ms = Math.round(busy / n);
          last = now; n = 0; busy = 0;
        }
      }
    } finally {
      if (showing) this.onPose(null);
    }
  }
}
