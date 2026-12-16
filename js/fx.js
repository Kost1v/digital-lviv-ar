/* Візуальні ефекти 3D-діорами «Цифровий Львів»:
   тепле підсвічування вікон ратуші й 8 вуличних ліхтарів площі Ринок у режимах «Захід» і «Ніч»,
   маяк над шпилем 65-метрової вежі, сніговий шейдер на дахах і липах, зорі, місяць, птахи,
   світловий потік екскурсійного маршруту, лазерне сканування при появі. */
import * as T from '../vendor/three/three.module.min.js';

const R = (a, b) => a + Math.random() * (b - a), AMBER = 0xE6AF2E;
const srgb = t => { t.colorSpace = T.SRGBColorSpace; return t; };
const radial = (stops, n = 64) => {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  stops.forEach(([o, col]) => r.addColorStop(o, col));
  g.fillStyle = r; g.fillRect(0, 0, n, n);
  return srgb(new T.CanvasTexture(c));
};
const glowTex = radial([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]);
const dotTex = radial([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);

function points(n, size, tex, color) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  const m = new T.PointsMaterial({ size, map: tex, color, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, vertexColors: true, opacity: 1 });
  const p = new T.Points(g, m); p.frustumCulled = false; p.userData.size = size; return p;
}

// Сніг на дахах ратуші, бруківці площі Ринок і кронах дерев
function snowify(mat, uni) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSnow = uni;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP;varying vec3 vSN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position;vSN=normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP;varying vec3 vSN;uniform float uSnow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat sm=smoothstep(.48,.82,vSN.y)*smoothstep(.007,.035,vSP.y)*uSnow;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.93,.98),sm*.88);');
  };
  mat.needsUpdate = true;
}

function create(root, route, opt = {}) {
  const fx = { lite: !!opt.lite, scanning: false, parts: {} }, ws = new T.Vector3(), tmp = new T.Vector3(), edge = new T.Vector3();
  const ext = new T.Group(); ext.name = 'extras'; root.add(ext); fx.ext = ext;
  const snowU = { value: 0 }; fx.snowU = snowU;

  // Матеріали моделі: сніг + сканування + підсвітка вікон (Windows_Glow_PBR)
  fx.plane = new T.Plane(new T.Vector3(0, -1, 0), 1e3);
  fx.mats = [];
  fx.windowMat = null;
  root.traverse(o => {
    if (o.isMesh && o.material && !o.userData.fx) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => {
        if (fx.mats.indexOf(m) < 0) {
          fx.mats.push(m);
          if (m.name === 'Windows_Glow_PBR') {
            fx.windowMat = m;
            m.emissive = new T.Color(0xffbe55);
            m.emissiveIntensity = 0.08;
          } else {
            snowify(m, snowU);
          }
        }
      });
    }
  });
  fx.solids = [];
  root.traverse(o => { if (o.isMesh && !o.userData.fx) fx.solids.push(o); });

  const setClip = on => fx.mats.forEach(m => { m.clippingPlanes = on ? [fx.plane] : null; });
  fx.setClip = setClip;

  // Теплі вогники / міський вечірній пилок
  const NF = 72, ff = points(NF, 0.007, glowTex, 0xffffff), FP = [];
  for (let i = 0; i < NF; i++) FP.push({ x: R(-0.095, 0.095), y: R(0.02, 0.16), z: R(-0.095, 0.095), rx: R(0.01, 0.028), ry: R(0.006, 0.02), rz: R(0.01, 0.028), s1: R(0.2, 0.55), s2: R(0.3, 0.75), s3: R(0.2, 0.5), ph: R(0, 6.28), tw: R(0.8, 2.2) });
  ext.add(ff); fx.parts.fire = ff;

  // Сніг, що падає над Львовом
  const NS = 320, sn = points(NS, 0.0042, dotTex, 0xffffff), SP = [];
  for (let i = 0; i < NS; i++) SP.push({ x: R(-0.11, 0.11), y: R(0, 0.24), z: R(-0.11, 0.11), v: R(0.018, 0.045), ph: R(0, 6.28) });
  sn.visible = false; ext.add(sn); fx.parts.snow = sn;

  // Зорі та місяць
  const NST = 220, st = points(NST, 0.0034, dotTex, 0xdfe8ff), sa = st.geometry.attributes.position, sc = st.geometry.attributes.color;
  for (let i = 0; i < NST; i++) {
    const th = R(0, 6.283), ph = Math.acos(R(0.12, 1)), r = R(0.30, 0.38);
    sa.setXYZ(i, Math.sin(ph) * Math.cos(th) * r, 0.08 + Math.cos(ph) * r, Math.sin(ph) * Math.sin(th) * r);
    const b = R(0.25, 1); sc.setXYZ(i, b, b, b);
  }
  st.visible = false; ext.add(st); fx.parts.stars = st; fx.starBase = Array.from(sc.array);
  const moonC = document.createElement('canvas'); moonC.width = moonC.height = 128;
  {
    const g = moonC.getContext('2d');
    const gl = g.createRadialGradient(64, 64, 18, 64, 64, 64);
    gl.addColorStop(0, 'rgba(220,232,255,.55)'); gl.addColorStop(1, 'rgba(220,232,255,0)');
    g.fillStyle = gl; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#f3f6ff'; g.beginPath(); g.arc(64, 64, 17, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(160,176,214,.45)';
    [[58, 58, 4], [70, 68, 3], [62, 72, 2.5]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); });
  }
  const moon = new T.Sprite(new T.SpriteMaterial({ map: srgb(new T.CanvasTexture(moonC)), transparent: true, depthWrite: false, opacity: 0 }));
  moon.scale.set(0.085, 0.085, 1); moon.position.set(-0.20, 0.30, -0.17); ext.add(moon); fx.parts.moon = moon;

  // Птахи (голуби/ластівки над площею Ринок удень)
  const birds = [], bm = new T.MeshBasicMaterial({ color: 0x162032, side: T.DoubleSide, transparent: true, opacity: 0.82 });
  const wg = new T.BufferGeometry();
  wg.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0.003, 0.0085, 0, -0.0016, 0, 0, -0.003]), 3));
  wg.computeVertexNormals();
  for (let i = 0; i < 3; i++) {
    const g = new T.Group(), r = new T.Mesh(wg, bm), l = new T.Mesh(wg, bm); l.scale.x = -1; g.add(r, l);
    g.userData = { r, l, a: R(0, 6.28), rad: 0.115 + i * 0.028, y: 0.195 + i * 0.018, sp: (0.00028 + i * 0.00005) * (i % 2 ? -1 : 1), fl: R(11, 15), ph: R(0, 6) };
    ext.add(g); birds.push(g);
  }
  fx.parts.birds = birds; fx.birdMat = bm;

  // Сяйво на шпилі 65-метрової вежі
  const bc = document.createElement('canvas'); bc.width = 8; bc.height = 128;
  {
    const g = bc.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(230,175,46,0)'); gr.addColorStop(0.55, 'rgba(230,175,46,.5)'); gr.addColorStop(1, 'rgba(255,226,150,1)');
    g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  }
  const [sx, sy, sz] = route.summit;
  const beam = new T.Mesh(new T.CylinderGeometry(0.002, 0.004, 0.11, 18, 1, true), new T.MeshBasicMaterial({ map: srgb(new T.CanvasTexture(bc)), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
  beam.position.set(sx, sy + 0.055, sz); ext.add(beam); fx.parts.beam = beam;
  const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: AMBER, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  halo.scale.set(0.065, 0.065, 1); halo.position.set(sx, sy + 0.005, sz); ext.add(halo); fx.parts.halo = halo;

  // 8 вуличних ліхтарів площі Ринок + тепле точкове світло
  const lamp = new T.PointLight(0xffb454, 0, 0.34, 0);
  lamp.position.set(0, 0.065, 0.055);
  ext.add(lamp);
  const lanternGlows = (route.lanterns || []).map(p => {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc062, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    sp.scale.set(0.032, 0.032, 1);
    sp.position.set(p[0], p[1], p[2]);
    ext.add(sp);
    return sp;
  });
  fx.parts.lamp = lamp;
  fx.parts.lanternGlows = lanternGlows;

  // Потік світла вздовж екскурсійного маршруту
  const fc = document.createElement('canvas'); fc.width = 256; fc.height = 4;
  {
    const g = fc.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, 'rgba(255,200,90,0)'); gr.addColorStop(0.7, 'rgba(255,206,100,.55)'); gr.addColorStop(0.92, 'rgba(255,244,200,1)'); gr.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 4);
  }
  const ftex = srgb(new T.CanvasTexture(fc)); ftex.wrapS = T.RepeatWrapping; ftex.repeat.set(6, 1);
  const pts = route.trail.map(p => new T.Vector3(...p)), curve = new T.CatmullRomCurve3(pts, false, 'centripetal');
  fx.curve = curve;
  const flow = new T.Mesh(new T.TubeGeometry(curve, 240, 0.0022, 6, false), new T.MeshBasicMaterial({ map: ftex, transparent: true, opacity: 0.45, depthWrite: false, blending: T.AdditiveBlending }));
  flow.frustumCulled = false; ext.add(flow); fx.parts.flow = flow; fx.flowTex = ftex;

  // Спалах частинок при розпізнаванні маркера
  const NB = 110, bu = points(NB, 0.006, glowTex, AMBER), BP = []; bu.visible = false; ext.add(bu); fx.parts.burst = bu; let burstT = -1;
  for (let i = 0; i < NB; i++) BP.push({ a: R(0, 6.28), r: R(0, 0.1), v: R(0.05, 0.16), s: R(0.2, 1), dx: 0, dz: 0 });
  fx.burst = () => {
    burstT = 0; bu.visible = true;
    BP.forEach(p => {
      const a = R(0, 6.28), r = Math.sqrt(Math.random()) * 0.1;
      p.x = Math.cos(a) * r; p.z = Math.sin(a) * r; p.y = R(0, 0.01);
      p.vy = R(0.06, 0.17); p.dx = Math.cos(a) * R(0, 0.02); p.dz = Math.sin(a) * R(0, 0.02);
    });
  };

  // Лазерна рамка появи 3D-моделі знизу вгору
  const sg = new T.Group(); sg.userData.fx = 1; const half = 0.104, rr = half * Math.SQRT2;
  const mk = (a, b, o) => {
    const m = new T.Mesh(new T.RingGeometry(rr * a, rr * b, 4, 1), new T.MeshBasicMaterial({ color: o.c, transparent: true, opacity: o.o, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.rotation.z = Math.PI / 4; m.userData.fx = 1; return m;
  };
  sg.add(mk(0.975, 1, { c: 0xfff0c2, o: 1 }), mk(0.9, 1.07, { c: AMBER, o: 0.35 }));
  sg.rotation.x = -Math.PI / 2; sg.visible = false; root.add(sg);
  let scanT = -1; const SD = 1500, HMAX = 0.185;
  fx.scan = () => { scanT = 0; fx.scanning = true; sg.visible = true; ext.visible = false; fx.plane.constant = 1e3; setClip(true); };
  fx.skipScan = () => { scanT = -1; fx.scanning = false; sg.visible = false; ext.visible = true; setClip(false); };

  const ease = x => 1 - Math.pow(1 - x, 3);
  fx.update = (dt, time, E) => {
    root.getWorldScale(ws); const W = ws.x || 1, t = time / 1000, vis = !fx.lite;
    [ff, sn, st, bu].forEach(p => { p.material.size = p.userData.size * W; });

    if (scanT >= 0) {
      scanT += dt; const k = Math.min(scanT / SD, 1), h = ease(k) * HMAX - 0.004;
      root.updateWorldMatrix(true, false); tmp.set(0, -1, 0).transformDirection(root.matrixWorld);
      fx.plane.setFromNormalAndCoplanarPoint(tmp, root.localToWorld(edge.set(0, h, 0)));
      sg.position.y = h;
      sg.children[0].material.opacity = k < 0.9 ? 1 : (1 - k) * 10;
      sg.children[1].material.opacity = 0.35 * (k < 0.9 ? 1 : (1 - k) * 10);
      if (k >= 1) { scanT = -1; fx.scanning = false; sg.visible = false; ext.visible = true; setClip(false); }
    }

    // Підсвічування вікон ратуші та 8 ліхтарів площі Ринок у Захід / Ніч
    const glowK = Math.max(E.night, E.dusk * 0.72);
    if (fx.windowMat) {
      fx.windowMat.emissiveIntensity = 0.06 + glowK * 1.45;
    }
    const fl = 0.90 + 0.10 * Math.sin(t * 7.5) * Math.sin(t * 4.3);
    lamp.distance = 0.16 * W;
    lamp.intensity = glowK * 1.9 * fl;
    lanternGlows.forEach((sp, i) => {
      const f2 = 0.88 + 0.12 * Math.sin(t * 5.2 + i * 1.3);
      sp.material.opacity = glowK * 0.92 * f2;
    });

    // Вогники / пилок
    const fa = ff.geometry.attributes.position, fcol = ff.geometry.attributes.color;
    ff.visible = vis && E.snow < 0.5; ff.material.opacity = 0.18 + 0.78 * glowK;
    ff.material.color.setHex(glowK > 0.35 ? 0xffd27a : 0xfffbe8);
    if (ff.visible) {
      for (let i = 0; i < NF; i++) {
        const p = FP[i];
        fa.setXYZ(i, p.x + Math.sin(t * p.s1 + p.ph) * p.rx, p.y + Math.sin(t * p.s2 + p.ph * 1.7) * p.ry, p.z + Math.cos(t * p.s3 + p.ph) * p.rz);
        const b = 0.35 + 0.65 * Math.max(0, Math.sin(t * p.tw + p.ph));
        fcol.setXYZ(i, b, b, b);
      }
      fa.needsUpdate = fcol.needsUpdate = true;
    }

    // Сніг
    sn.visible = vis && E.snow > 0.04; sn.material.opacity = Math.min(1, E.snow * 1.2);
    if (sn.visible) {
      const a = sn.geometry.attributes.position;
      for (let i = 0; i < NS; i++) {
        const p = SP[i]; p.y -= p.v * dt / 1000;
        if (p.y < 0) { p.y = 0.24; p.x = R(-0.11, 0.11); p.z = R(-0.11, 0.11); }
        a.setXYZ(i, p.x + Math.sin(t * 0.7 + p.ph) * 0.008, p.y, p.z + Math.cos(t * 0.6 + p.ph) * 0.008);
      }
      a.needsUpdate = true;
    }
    snowU.value = E.snow;

    // Зорі та місяць
    st.visible = vis && E.night > 0.04; st.material.opacity = E.night;
    moon.material.opacity = E.night * 0.95; moon.visible = E.night > 0.02;
    if (st.visible) {
      const c = st.geometry.attributes.color, B = fx.starBase;
      for (let i = 0; i < NST; i++) {
        const k = 0.65 + 0.35 * Math.sin(t * (1 + (i % 7) * 0.35) + i);
        c.setXYZ(i, B[i * 3] * k, B[i * 3 + 1] * k, B[i * 3 + 2] * k);
      }
      c.needsUpdate = true;
    }

    // Птахи
    const bv = vis && E.night < 0.6 && E.snow < 0.6;
    bm.color.setHex(E.dusk > 0.5 ? 0x2a1c14 : 0x162032);
    birds.forEach(b => {
      b.visible = bv; if (!bv) return;
      const u = b.userData; u.a += u.sp * dt;
      const a = u.a, d = u.sp > 0 ? 1 : -1;
      b.position.set(Math.cos(a) * u.rad, u.y + Math.sin(t * 0.8 + u.ph) * 0.006, Math.sin(a) * u.rad);
      b.rotation.set(0, Math.atan2(-Math.sin(a) * d, Math.cos(a) * d), -d * 0.22);
      const f = Math.sin(t * u.fl + u.ph) * 0.75 + 0.2;
      u.r.rotation.z = f; u.l.rotation.z = -f;
    });

    // Маяк над шпилем та світловий потік екскурсії
    const beamK = Math.max(E.night, E.dusk * 0.75, 0.14);
    beam.material.opacity = beamK * (0.75 + 0.25 * Math.sin(t * 2.2)) * (E.snow > 0.5 ? 0.6 : 1);
    halo.material.opacity = beamK * (0.55 + 0.25 * Math.sin(t * 2.2 + 1));
    halo.scale.setScalar(0.055 + 0.012 * Math.sin(t * 2.2));
    ftex.offset.x -= dt * 0.00032;
    flow.material.opacity = 0.35 + 0.45 * glowK + (fx.hikeBoost || 0);

    // Спалах частинок
    if (burstT >= 0) {
      burstT += dt;
      const k = burstT / 1500, a = bu.geometry.attributes.position, col = bu.geometry.attributes.color, s = burstT / 1000;
      for (let i = 0; i < NB; i++) {
        const p = BP[i];
        a.setXYZ(i, p.x + p.dx * s, p.y + p.vy * s - 0.03 * s * s, p.z + p.dz * s);
        const b = Math.max(0, 1 - k) * (0.5 + 0.5 * Math.sin(s * 14 + i));
        col.setXYZ(i, b, b, b);
      }
      a.needsUpdate = col.needsUpdate = true;
      if (k >= 1) { burstT = -1; bu.visible = false; }
    }
  };
  fx.setLite = on => { fx.lite = on; };
  return fx;
}
export const FX = { create, glowTex, dotTex, AMBER };
