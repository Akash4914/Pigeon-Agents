import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* ================= CrazyGames SDK (guarded: game runs without it) ================= */
const CG = {
  sdk: null,
  async init() {
    try {
      if (window.CrazyGames && window.CrazyGames.SDK) {
        this.sdk = window.CrazyGames.SDK;
        await this.sdk.init();
      }
    } catch (e) { this.sdk = null; }
  },
  gameplayStart() { try { this.sdk?.game?.gameplayStart?.(); } catch (e) {} },
  gameplayStop() { try { this.sdk?.game?.gameplayStop?.(); } catch (e) {} },
  loadingStart() { try { this.sdk?.game?.loadingStart?.(); } catch (e) {} },
  loadingStop() { try { this.sdk?.game?.loadingStop?.(); } catch (e) {} }
};
CG.init();

/* ================= Constants ================= */
const ROOF_W = 64, ROOF_D = 46;          // rooftop size (m)
const FLOCK = 36, ENEMIES = 5;
const ROUND_TIME = 150;
const MODEL_YAW = 0;               // GLB head faces -Z after this flip (checked visually)
const params = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/* ================= Renderer / scene ================= */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('game-canvas'), antialias: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('no webgl');
} catch (e) {
  $('home').classList.add('hidden');
  $('webgl-error').classList.remove('hidden');
  throw e;
}
const LOW_Q = params.get('quality') === 'low';
renderer.setPixelRatio(LOW_Q ? 1 : Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc7d8e8, 70, 260);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.05, 600);

const sun = new THREE.DirectionalLight(0xfff2dd, 3.1);
sun.position.set(38, 52, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(LOW_Q ? 1024 : 2048, LOW_Q ? 1024 : 2048);
sun.shadow.camera.left = -42; sun.shadow.camera.right = 42;
sun.shadow.camera.top = 36; sun.shadow.camera.bottom = -36;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x8a7a66, 0.95));
const bounce = new THREE.DirectionalLight(0xdfeaff, 0.35);
bounce.position.set(-30, 18, -26);
scene.add(bounce);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ================= Procedural textures ================= */
function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function grain(ctx, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    const v = Math.random();
    ctx.fillStyle = v < 0.5 ? `rgba(0,0,0,${alpha * Math.random()})` : `rgba(255,255,255,${alpha * Math.random()})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, rand(1, 2.6), rand(1, 2.6));
  }
}
const concreteTex = canvasTex(1024, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#9a948c'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { // large tonal patches
    const g = ctx.createRadialGradient(rand(0, w), rand(0, h), 0, rand(0, w), rand(0, h), rand(60, 260));
    const dark = Math.random() < 0.55;
    g.addColorStop(0, dark ? 'rgba(70,66,60,0.20)' : 'rgba(196,190,180,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < 26; i++) { // stains / droppings
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '52,50,46' : '228,226,218'},${rand(0.05, 0.22)})`;
    ctx.beginPath(); ctx.ellipse(rand(0, w), rand(0, h), rand(6, 60), rand(4, 34), rand(0, 3), 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,38,34,0.35)'; ctx.lineWidth = 1.4; // cracks
  for (let i = 0; i < 14; i++) {
    ctx.beginPath(); let x = rand(0, w), y = rand(0, h); ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) { x += rand(-46, 46); y += rand(-46, 46); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  grain(ctx, w, h, 26000, 0.16);
  ctx.fillStyle = 'rgba(38,36,32,0.85)'; // expansion joints
  ctx.fillRect(0, 0, w, 5); ctx.fillRect(0, 0, 5, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 5, w, 2); ctx.fillRect(5, 0, 2, h);
}, ROOF_W / 8, ROOF_D / 8);

const wallTex = canvasTex(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#8d857b'; ctx.fillRect(0, 0, w, h);
  const bh = 32, bw = 104;
  for (let y = 0, row = 0; y < h; y += bh, row++) {
    for (let x = -bw; x < w + bw; x += bw) {
      const ox = x + (row % 2 ? bw / 2 : 0);
      const v = rand(-14, 14);
      ctx.fillStyle = `rgb(${148 + v},${138 + v},${126 + v})`;
      ctx.fillRect(ox + 2, y + 2, bw - 4, bh - 4);
    }
  }
  for (let i = 0; i < 40; i++) { // grime streaks
    ctx.fillStyle = `rgba(50,48,44,${rand(0.04, 0.16)})`;
    ctx.fillRect(rand(0, w), rand(0, h * 0.5), rand(3, 16), rand(60, 300));
  }
  grain(ctx, w, h, 9000, 0.14);
}, 6, 1);

function facadeTex(base, winDark, cols, rows) {
  return canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 50; i++) {
      ctx.fillStyle = `rgba(0,0,0,${rand(0.03, 0.12)})`;
      ctx.fillRect(rand(0, w), 0, rand(4, 30), h);
    }
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * cw + cw * 0.22, y = r * ch + ch * 0.2, ww = cw * 0.56, hh = ch * 0.58;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 3, y + 4, ww, hh);
      const lit = Math.random();
      const g = ctx.createLinearGradient(x, y, x + ww, y + hh);
      if (lit < 0.07) { g.addColorStop(0, '#ffe9b0'); g.addColorStop(1, '#d9a84e'); }
      else if (lit < 0.45) { g.addColorStop(0, '#a8c6de'); g.addColorStop(1, winDark); }
      else { g.addColorStop(0, '#5d7488'); g.addColorStop(1, winDark); }
      ctx.fillStyle = g; ctx.fillRect(x, y, ww, hh);
      ctx.strokeStyle = 'rgba(240,240,240,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, ww, hh);
      ctx.beginPath(); ctx.moveTo(x + ww / 2, y); ctx.lineTo(x + ww / 2, y + hh); ctx.stroke();
      if (Math.random() < 0.3) { // AC unit under window
        ctx.fillStyle = '#c9ccd0'; ctx.fillRect(x + ww * 0.15, y + hh + 3, ww * 0.7, ch * 0.14);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (let s = 0; s < 3; s++) ctx.fillRect(x + ww * 0.18, y + hh + 5 + s * 4, ww * 0.64, 2);
      }
    }
    grain(ctx, w, h, 5000, 0.1);
  });
}
const metalTex = canvasTex(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#aeb4b8'; ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 26) { // louvres
    const g = ctx.createLinearGradient(0, y, 0, y + 26);
    g.addColorStop(0, '#c8ced2'); g.addColorStop(0.55, '#8f979d'); g.addColorStop(1, '#6d757b');
    ctx.fillStyle = g; ctx.fillRect(0, y, w, 26);
  }
  for (let i = 0; i < 34; i++) { // rust streaks
    ctx.fillStyle = `rgba(140,84,44,${rand(0.05, 0.28)})`;
    ctx.fillRect(rand(0, w), rand(0, h * 0.6), rand(2, 9), rand(40, 220));
  }
  grain(ctx, w, h, 7000, 0.12);
}, 2, 1);
const woodTex = canvasTex(512, 512, (ctx, w, h) => {
  ctx.fillStyle = '#9a7448'; ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 86) {
    const v = rand(-16, 16);
    ctx.fillStyle = `rgb(${158 + v},${118 + v},${74 + v})`; ctx.fillRect(0, y + 2, w, 82);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(90,60,30,${rand(0.1, 0.35)})`; ctx.lineWidth = rand(0.6, 2);
      ctx.beginPath(); const yy = y + rand(4, 80); ctx.moveTo(0, yy);
      ctx.bezierCurveTo(w * 0.3, yy + rand(-5, 5), w * 0.7, yy + rand(-5, 5), w, yy); ctx.stroke();
    }
  }
  grain(ctx, w, h, 6000, 0.12);
});
const cloudTex = canvasTex(256, 128, (ctx, w, h) => {
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 42; i++) {
    const x = rand(w * 0.18, w * 0.82), y = rand(h * 0.34, h * 0.66), r = rand(14, 42);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
});
cloudTex.wrapS = cloudTex.wrapT = THREE.ClampToEdgeWrapping;

/* ================= Environment ================= */
const colliders = []; // {x,z,r} circular obstacles for pigeons
function box(w, h, d, mat, x, y, z, ry = 0, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = shadow; m.receiveShadow = true;
  scene.add(m); return m;
}
const concreteMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.96, metalness: 0.0 });
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
const metalMat = new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.55, metalness: 0.55 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x565e64, roughness: 0.45, metalness: 0.7 });
const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 });
const copingMat = new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 0.9 });

function buildEnvironment() {
  // sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: new THREE.Vector3(38, 52, 22).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      void main(){
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(vec3(0.86,0.90,0.94), vec3(0.20,0.44,0.78), pow(max(h,0.0), 0.55));
        float s = max(dot(vDir, sunDir), 0.0);
        col += vec3(1.0,0.88,0.62) * (pow(s, 350.0) * 1.6 + pow(s, 18.0) * 0.22);
        gl_FragColor = vec4(col, 1.0);
      }`
  }));
  scene.add(sky);
  // clouds
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  for (let i = 0; i < 26; i++) {
    const sp = new THREE.Sprite(cloudMat);
    const a = rand(0, Math.PI * 2), r = rand(150, 330);
    sp.position.set(Math.cos(a) * r, rand(52, 110), Math.sin(a) * r);
    sp.scale.set(rand(60, 130), rand(18, 38), 1);
    scene.add(sp);
  }
  // rooftop slab + parapet
  const roof = new THREE.Mesh(new THREE.BoxGeometry(ROOF_W, 1.2, ROOF_D), concreteMat);
  roof.position.y = -0.6; roof.receiveShadow = true; scene.add(roof);
  const ph = 1.05, pt = 0.42;
  box(ROOF_W, ph, pt, wallMat, 0, ph / 2, -ROOF_D / 2 + pt / 2);
  box(ROOF_W, ph, pt, wallMat, 0, ph / 2, ROOF_D / 2 - pt / 2);
  box(pt, ph, ROOF_D, wallMat, -ROOF_W / 2 + pt / 2, ph / 2, 0);
  box(pt, ph, ROOF_D, wallMat, ROOF_W / 2 - pt / 2, ph / 2, 0);
  box(ROOF_W + 0.3, 0.14, pt + 0.26, copingMat, 0, ph + 0.07, -ROOF_D / 2 + pt / 2);
  box(ROOF_W + 0.3, 0.14, pt + 0.26, copingMat, 0, ph + 0.07, ROOF_D / 2 - pt / 2);
  box(pt + 0.26, 0.14, ROOF_D + 0.3, copingMat, -ROOF_W / 2 + pt / 2, ph + 0.07, 0);
  box(pt + 0.26, 0.14, ROOF_D + 0.3, copingMat, ROOF_W / 2 - pt / 2, ph + 0.07, 0);
  // our building facade below roof edge
  const ownFacade = new THREE.MeshStandardMaterial({ map: facadeTex('#7d6a58', '#33424f', 10, 8), roughness: 0.95 });
  const own = new THREE.Mesh(new THREE.BoxGeometry(ROOF_W - 0.4, 34, ROOF_D - 0.4), ownFacade);
  own.position.y = -18.2; scene.add(own);

  // HVAC units with spinning fans
  window.__fans = [];
  function hvac(x, z, ry, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s);
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.9, 2.6), metalMat);
    body.position.y = 0.95; body.castShadow = body.receiveShadow = true; g.add(body);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 24, 1, true), darkMetal);
    rim.position.set(-1.1, 2.02, 0); rim.castShadow = true; g.add(rim);
    const fan = new THREE.Group(); fan.position.set(-1.1, 1.98, 0);
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.03, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x3c4348, roughness: 0.5, metalness: 0.6 }));
      blade.position.x = 0.42;
      const holder = new THREE.Group(); holder.rotation.y = i / 5 * Math.PI * 2;
      blade.rotation.z = 0.5; holder.add(blade); fan.add(holder);
    }
    g.add(fan); window.__fans.push(fan);
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.4, 16), metalMat);
    duct.rotation.z = Math.PI / 2; duct.position.set(2.6, 1.5, 0); duct.castShadow = true; g.add(duct);
    scene.add(g);
    colliders.push({ x, z, r: 2.9 * s });
  }
  hvac(-17, -11, 0.25); hvac(15, -14, -0.15, 1.15); hvac(21, 9, 1.35, 0.9); hvac(-22, 12, 1.62, 0.85);

  // stair bulkhead + door
  box(6, 3.1, 5, wallMat, -9, 1.55, -17);
  box(6.5, 0.24, 5.5, copingMat, -9, 3.22, -17);
  box(1.15, 2.25, 0.1, new THREE.MeshStandardMaterial({ color: 0x44525c, roughness: 0.5, metalness: 0.6 }), -9, 1.12, -14.44);
  colliders.push({ x: -9, z: -17, r: 4.1 });

  // water tank on legs
  const tankG = new THREE.Group(); tankG.position.set(25, 0, -16);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 3.4, 22),
    new THREE.MeshStandardMaterial({ map: woodTex, color: 0xb08a68, roughness: 0.92 }));
  tank.position.y = 4.6; tank.castShadow = tank.receiveShadow = true; tankG.add(tank);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.2, 22),
    new THREE.MeshStandardMaterial({ color: 0x6b4a34, roughness: 0.9 }));
  cone.position.y = 6.9; cone.castShadow = true; tankG.add(cone);
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), darkMetal);
    const a = i / 4 * Math.PI * 2 + 0.4;
    leg.position.set(Math.cos(a) * 1.7, 1.55, Math.sin(a) * 1.7); leg.castShadow = true; tankG.add(leg);
  }
  scene.add(tankG); colliders.push({ x: 25, z: -16, r: 2.6 });

  // vent stacks, pipes, antenna
  function vent(x, z, hgt) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, hgt, 14), metalMat);
    v.position.set(x, hgt / 2, z); v.castShadow = v.receiveShadow = true; scene.add(v);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.42, 14), darkMetal);
    cap.position.set(x, hgt + 0.28, z); cap.castShadow = true; scene.add(cap);
    colliders.push({ x, z, r: 0.62 });
  }
  vent(-3, -8, 1.7); vent(6, 13, 1.35); vent(-26, -3, 2.0); vent(11, 3, 1.1);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x7c8890, roughness: 0.42, metalness: 0.72 });
  [[-14, 5, 0.4], [3, -16, 1.2], [18, 16, -0.5]].forEach(([x, z, ry]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 7.5, 12), pipeMat);
    p.rotation.z = Math.PI / 2; p.rotation.y = ry; p.position.set(x, 0.32, z);
    p.castShadow = p.receiveShadow = true; scene.add(p);
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 8.5, 8), darkMetal);
  mast.position.set(-28, 4.25, 17); mast.castShadow = true; scene.add(mast);
  for (let i = 0; i < 4; i++) box(2.6 - i * 0.45, 0.05, 0.05, darkMetal, -28, 6.1 + i * 0.62, 17, i * 0.5);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 10, 0, Math.PI * 2, 0, 0.95),
    new THREE.MeshStandardMaterial({ color: 0xd7dade, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }));
  dish.position.set(27, 1.5, 15); dish.rotation.set(2.25, 0, 0.5); dish.castShadow = true; scene.add(dish);
  colliders.push({ x: 27, z: 15, r: 1.3 });

  // crates & pallets
  const crateSpots = [[-13, 14, 0.3], [-11.6, 14.3, -0.2], [-12.4, 12.7, 0.9], [8, -6, 0.15], [9.4, -5.4, 0.7], [-5, 17, 0.05], [14, 17.5, -0.4]];
  crateSpots.forEach(([x, z, ry], i) => {
    const s = rand(0.95, 1.3);
    box(s, s, s, woodMat, x, s / 2, z, ry);
    if (i % 3 === 0) box(s * 0.82, s * 0.82, s * 0.82, woodMat, x + 0.1, s + s * 0.41, z, ry + 0.4);
    colliders.push({ x, z, r: s * 0.85 });
  });

  // puddles (glossy) + grain piles + debris + feathers
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x46586a, roughness: 0.08, metalness: 0.35 });
  [[-14, -8, 2.2], [13, 9, 1.9], [-19, -15, 2.2], [6, 16, 1.7]].forEach(([x, z, r]) => {
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 26), puddleMat);
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.015, z); p.scale.y = 0.62; p.receiveShadow = true; scene.add(p);
  });
  window.__grainSpots = [];
  const grainMat = new THREE.MeshStandardMaterial({ color: 0xc4a468, roughness: 1 });
  [[0, 0], [-6, 4], [7, -4], [11, 3], [-10, -3], [1, -8]].forEach(([x, z]) => {
    window.__grainSpots.push({ x, z });
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.11, 18), grainMat);
    pile.position.set(x, 0.06, z); pile.receiveShadow = true; scene.add(pile);
    const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 6, 5), grainMat, 130);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 130; i++) {
      const a = rand(0, 6.28), r = Math.pow(Math.random(), 0.6) * 1.5;
      m4.makeTranslation(x + Math.cos(a) * r, 0.025, z + Math.sin(a) * r);
      seeds.setMatrixAt(i, m4);
    }
    scene.add(seeds);
  });
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.02, 0.08),
    new THREE.MeshStandardMaterial({ roughness: 1 }), 260);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  for (let i = 0; i < 260; i++) {
    e.set(0, rand(0, 6.28), 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(rand(-ROOF_W / 2 + 2, ROOF_W / 2 - 2), 0.025, rand(-ROOF_D / 2 + 2, ROOF_D / 2 - 2)),
      q, new THREE.Vector3(rand(0.5, 2.2), 1, rand(0.5, 2)));
    debris.setMatrixAt(i, m4);
    debris.setColorAt(i, col.setHSL(rand(0.05, 0.13), rand(0.05, 0.35), rand(0.3, 0.55)));
  }
  debris.receiveShadow = true; scene.add(debris);

  // sagging wire across the roof (perch) between two poles
  const wirePts = [];
  const wA = new THREE.Vector3(-29, 6.4, -19), wB = new THREE.Vector3(29, 5.6, 13);
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, p = wA.clone().lerp(wB, t);
    p.y -= Math.sin(t * Math.PI) * 1.55;
    wirePts.push(p);
  }
  window.__wirePts = wirePts;
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 64, 0.022, 6),
    new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.6, metalness: 0.4 }));
  wire.castShadow = true; scene.add(wire);
  [wA, wB].forEach(p => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, p.y, 10), darkMetal);
    pole.position.set(p.x, p.y / 2, p.z); pole.castShadow = true; scene.add(pole);
  });

  // surrounding city buildings
  const facades = [
    facadeTex('#8a7a68', '#2e3d4a', 8, 11), facadeTex('#6f7b86', '#26333f', 9, 13),
    facadeTex('#97755c', '#33424f', 7, 10), facadeTex('#7c7468', '#2b3947', 10, 12),
    facadeTex('#5f6d7a', '#22303d', 8, 14), facadeTex('#a08b74', '#3a4a58', 7, 9)
  ].map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
  const roofMatCity = new THREE.MeshStandardMaterial({ color: 0x5c5852, roughness: 1 });
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + rand(-0.05, 0.05);
    const dist = rand(58, 175);
    const w = rand(16, 34), d = rand(16, 34), hgt = rand(18, 78) * (dist > 120 ? 1.35 : 1);
    const mat = facades[i % facades.length];
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), [mat, mat, roofMatCity, roofMatCity, mat, mat]);
    b.position.set(Math.cos(a) * dist, hgt / 2 - rand(14, 26), Math.sin(a) * dist);
    b.rotation.y = rand(0, Math.PI);
    scene.add(b);
    if (Math.random() < 0.5) { // rooftop box / tank silhouette
      const rb = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, rand(2, 4.5), d * 0.3), roofMatCity);
      rb.position.set(b.position.x + rand(-4, 4), b.position.y + hgt / 2 + 1.4, b.position.z + rand(-4, 4));
      scene.add(rb);
    }
  }
  // street far below
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700),
    new THREE.MeshStandardMaterial({ color: 0x4c5257, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -34; scene.add(ground);
}
buildEnvironment();

/* ================= Audio (synth, no files) ================= */
const AudioSys = {
  ctx: null, muted: false,
  ensure() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  noise(dur, filterFreq, gain, type = 'lowpass') {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.6);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.ctx.destination); src.start();
  },
  shot() { this.noise(0.22, 2600, 0.5); this.noise(0.08, 6000, 0.28, 'highpass'); },
  dryClick() { this.noise(0.05, 3000, 0.16, 'highpass'); },
  thud() { this.noise(0.16, 320, 0.4); },
  coo() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(390, t + 0.16);
    o.frequency.exponentialRampToValueAtTime(470, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.42);
  },
  flap() { this.noise(0.3, 900, 0.1, 'bandpass'); }
};

/* ================= Pigeons (instanced realistic GLB) ================= */
const pigeons = [];       // entity list; index 0 = player
let pigeonMesh = null;    // InstancedMesh
let exposedMarker = null;

function makeEntity(kind, x, z) {
  return {
    kind, // 'player' | 'bot' | 'enemy'
    pos: new THREE.Vector3(x, 0, z),
    yaw: rand(0, Math.PI * 2), pitch: 0, roll: 0,
    state: 'idle', stateT: rand(0.4, 2.4),
    target: null, speed: 0, scale: rand(0.92, 1.08),
    bobPhase: rand(0, 6.28), alive: true, perched: false,
    flyT: 0, flyFrom: null, flyTo: null,
    aimT: 0, shootCd: rand(6, 14), suspectT: rand(4, 11)
  };
}
function randomRoofPoint(margin = 3) {
  for (let tries = 0; tries < 24; tries++) {
    const x = rand(-ROOF_W / 2 + margin, ROOF_W / 2 - margin);
    const z = rand(-ROOF_D / 2 + margin, ROOF_D / 2 - margin);
    if (!colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 0.5)) return { x, z };
  }
  return { x: 0, z: 0 };
}
function setupFlock() {
  pigeons.length = 0;
  pigeons.push(makeEntity('player', rand(-2.5, 2.5), rand(2.5, 5.5)));
  // enemies hidden in flock
  for (let i = 0; i < ENEMIES; i++) {
    const g = window.__grainSpots[i % window.__grainSpots.length];
    pigeons.push(makeEntity('enemy', g.x + rand(-3, 3), g.z + rand(-3, 3)));
  }
  // bots: most near grain piles so flock clusters like the reel
  const bots = FLOCK - 1 - ENEMIES;
  for (let i = 0; i < bots; i++) {
    let p;
    if (i < 7) { // perched on wire
      const wp = window.__wirePts[Math.floor(rand(6, 35))];
      const e = makeEntity('bot', wp.x, wp.z);
      e.pos.y = wp.y + 0.02; e.perched = true; e.state = 'perch';
      e.yaw = Math.atan2(window.__wirePts[40].x - window.__wirePts[0].x, window.__wirePts[40].z - window.__wirePts[0].z) + rand(-0.5, 0.5);
      pigeons.push(e); continue;
    }
    if (Math.random() < 0.78) {
      const g = window.__grainSpots[Math.floor(Math.random() * window.__grainSpots.length)];
      p = { x: g.x + rand(-2.7, 2.7), z: g.z + rand(-2.7, 2.7) };
    } else p = randomRoofPoint(3);
    pigeons.push(makeEntity('bot', clamp(p.x, -ROOF_W / 2 + 2, ROOF_W / 2 - 2), clamp(p.z, -ROOF_D / 2 + 2, ROOF_D / 2 - 2)));
  }
}
/* Vertex-cluster decimation: 20k-tri model -> ~5k tris so 36 pigeons run
   smoothly even on weak GPUs / Chromebooks (CrazyGames requirement). */
function decimate(geometry, cell) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal, uv = geometry.attributes.uv;
  const index = geometry.index ? geometry.index.array : null;
  const map = new Map(), verts = [];
  const remap = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
    let vi = map.get(key);
    if (vi === undefined) {
      vi = verts.length; map.set(key, vi);
      verts.push({ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, n: 0 });
    }
    const v = verts[vi];
    v.x += x; v.y += y; v.z += z;
    if (nor) { v.nx += nor.getX(i); v.ny += nor.getY(i); v.nz += nor.getZ(i); }
    if (uv) { v.u += uv.getX(i); v.v += uv.getY(i); }
    v.n++; remap[i] = vi;
  }
  const positions = new Float32Array(verts.length * 3);
  const normals = new Float32Array(verts.length * 3);
  const uvs = new Float32Array(verts.length * 2);
  verts.forEach((v, i) => {
    positions.set([v.x / v.n, v.y / v.n, v.z / v.n], i * 3);
    const nl = Math.hypot(v.nx, v.ny, v.nz) || 1;
    normals.set([v.nx / nl, v.ny / nl, v.nz / nl], i * 3);
    uvs.set([v.u / v.n, v.v / v.n], i * 2);
  });
  const tris = [];
  const triCount = index ? index.length / 3 : pos.count / 3;
  for (let t = 0; t < triCount; t++) {
    const a = remap[index ? index[t * 3] : t * 3];
    const b = remap[index ? index[t * 3 + 1] : t * 3 + 1];
    const c = remap[index ? index[t * 3 + 2] : t * 3 + 2];
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setIndex(tris);
  return out;
}
async function loadPigeons() {
  const gltf = await new GLTFLoader().loadAsync('assets/pigeon.glb');
  let src = null;
  gltf.scene.traverse(o => { if (o.isMesh && !src) src = o; });
  const geo = decimate(src.geometry, 0.052);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const height = bb.max.y - bb.min.y;
  const s = 0.42 / height;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.scale(s, s, s);
  const mat = src.material.clone();
  mat.metalness = 0.05; mat.roughness = 0.82; // feathers, not chrome
  pigeonMesh = new THREE.InstancedMesh(geo, mat, FLOCK);
  pigeonMesh.castShadow = true; pigeonMesh.receiveShadow = true;
  pigeonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.Color();
  for (let i = 0; i < FLOCK; i++) {
    const v = rand(0.86, 1.05);
    pigeonMesh.setColorAt(i, col.setRGB(v, v * rand(0.97, 1.0), v * rand(0.98, 1.06)));
  }
  scene.add(pigeonMesh);
  // red exposed marker (cone + ring) above player
  exposedMarker = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4),
    new THREE.MeshBasicMaterial({ color: 0xff2222 }));
  cone.rotation.x = Math.PI; cone.position.y = 0.95;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 28),
    new THREE.MeshBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  exposedMarker.add(cone, ring);
  exposedMarker.visible = false;
  scene.add(exposedMarker);
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _sv = new THREE.Vector3();
function syncPigeonInstances(time) {
  if (!pigeonMesh) return;
  for (let i = 0; i < pigeons.length; i++) {
    const p = pigeons[i];
    let y = p.pos.y, pitch = p.pitch, roll = p.roll;
    if (p.alive && p.state === 'walk') y += Math.abs(Math.sin(p.bobPhase)) * 0.022;
    if (!p.alive) { roll = Math.PI / 2 * 0.92; y = 0.1; }
    _e.set(pitch, p.yaw + MODEL_YAW, roll, 'YXZ'); _q.setFromEuler(_e);
    _v.set(p.pos.x, y, p.pos.z);
    _sv.setScalar(p.scale);
    _m4.compose(_v, _q, _sv);
    pigeonMesh.setMatrixAt(i, _m4);
  }
  pigeonMesh.instanceMatrix.needsUpdate = true;
  if (exposedMarker) {
    const pl = pigeons[0];
    exposedMarker.position.set(pl.pos.x, pl.pos.y + Math.sin(time * 5) * 0.06, pl.pos.z);
    exposedMarker.rotation.y = time * 2.4;
  }
}

/* ================= Game state ================= */
const G = {
  mode: 'home', // home | playing | over
  health: 100, ammo: 6, timeLeft: ROUND_TIME,
  suspicion: 0, exposedT: 0, shots: 0, hits: 0,
  camYaw: 0.6, camPitch: 0.34, attractT: 0,
  peckT: 0, bannerT: 0
};
const keys = {};
let joyVec = { x: 0, y: 0 };

function banner(text, secs = 2.4) {
  const b = $('banner');
  b.textContent = text; b.classList.remove('hidden');
  G.bannerT = secs;
}
function updateHUD() {
  const t = Math.max(0, Math.ceil(G.timeLeft));
  $('timer').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('timer').style.color = t <= 20 ? '#ff7b72' : '#fff';
  const left = pigeons.filter(p => p.kind === 'enemy' && p.alive).length;
  $('agents-left').textContent = `Enemy agents left: ${left}`;
  $('health-num').textContent = Math.max(0, Math.round(G.health));
  $('health-fill').style.width = clamp(G.health, 0, 100) + '%';
  $('health-fill').style.background = G.health < 35 ? '#ff3b30' : '';
  $('ammo-num').innerHTML = `${G.ammo}<span>/6</span>`;
  $('ammo-pips').textContent = '▮'.repeat(G.ammo) + '▯'.repeat(6 - G.ammo);
  $('suspicion-fill').style.width = clamp(G.suspicion, 0, 100) + '%';
}
function startGame() {
  setupFlock();
  G.mode = 'playing';
  G.health = 100; G.ammo = 6; G.timeLeft = ROUND_TIME;
  G.suspicion = 0; G.exposedT = 0; G.shots = 0; G.hits = 0;
  const pl = pigeons[0];
  G.camYaw = Math.atan2(-pl.pos.x, -pl.pos.z); G.camPitch = 0.33;
  pl.yaw = G.camYaw;
  $('home').classList.add('hidden');
  $('result').classList.add('hidden');
  $('hud').classList.remove('hidden');
  banner('Blend in. Find the 5 enemy agents.', 3);
  updateHUD();
  AudioSys.ensure();
  CG.gameplayStart();
}
function endGame(win, reason) {
  if (G.mode !== 'playing') return;
  G.mode = 'over';
  CG.gameplayStop();
  document.exitPointerLock?.();
  $('hud').classList.add('hidden');
  $('result-title').textContent = win ? '🏆 YOU WIN' : '💀 YOU LOSE';
  $('result-title').style.color = win ? '#ffcf4d' : '#ff7b72';
  const left = pigeons.filter(p => p.kind === 'enemy' && p.alive).length;
  $('result-text').innerHTML =
    `${reason}<br><br>Enemy agents eliminated: <b>${ENEMIES - left} / ${ENEMIES}</b> · ` +
    `Shots fired: <b>${G.shots}</b> · Health left: <b>${Math.max(0, Math.round(G.health))}</b>`;
  $('result').classList.remove('hidden');
}

/* ================= Effects: tracers, feathers ================= */
const tracers = [], featherBursts = [];
function tracer(from, to, color = 0xffe9a0) {
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 }));
  scene.add(line);
  tracers.push({ line, t: 0.09 });
  const flash = new THREE.PointLight(0xffc266, 14, 7);
  flash.position.copy(from); scene.add(flash);
  tracers.push({ line: flash, t: 0.06, isLight: true });
}
function featherBurst(pos) {
  const n = 42, positions = new Float32Array(n * 3), vels = [];
  for (let i = 0; i < n; i++) {
    positions.set([pos.x, pos.y + 0.2, pos.z], i * 3);
    vels.push(new THREE.Vector3(rand(-1.4, 1.4), rand(0.8, 2.6), rand(-1.4, 1.4)));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xd9dee6, size: 0.055, transparent: true, opacity: 0.95, depthWrite: false }));
  scene.add(pts);
  featherBursts.push({ pts, vels, t: 1.15 });
}
function updateEffects(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].t -= dt;
    if (tracers[i].t <= 0) { scene.remove(tracers[i].line); tracers.splice(i, 1); }
  }
  for (let i = featherBursts.length - 1; i >= 0; i--) {
    const f = featherBursts[i]; f.t -= dt;
    const arr = f.pts.geometry.attributes.position.array;
    for (let j = 0; j < f.vels.length; j++) {
      f.vels[j].y -= 3.4 * dt;
      f.vels[j].multiplyScalar(1 - 1.7 * dt);
      arr[j * 3] += f.vels[j].x * dt;
      arr[j * 3 + 1] = Math.max(0.03, arr[j * 3 + 1] + f.vels[j].y * dt);
      arr[j * 3 + 2] += f.vels[j].z * dt;
    }
    f.pts.geometry.attributes.position.needsUpdate = true;
    f.pts.material.opacity = clamp(f.t, 0, 1) * 0.95;
    if (f.t <= 0) { scene.remove(f.pts); featherBursts.splice(i, 1); }
  }
}

/* ================= Shooting ================= */
const raycaster = new THREE.Raycaster();
function shoot() {
  if (G.mode !== 'playing') return;
  AudioSys.ensure();
  if (G.ammo <= 0) { AudioSys.dryClick(); banner('No bullets left!', 1.4); return; }
  G.ammo--; G.shots++;
  AudioSys.shot();
  G.suspicion = clamp(G.suspicion + 26, 0, 100);
  const pl = pigeons[0];
  const from = new THREE.Vector3(pl.pos.x, 0.42, pl.pos.z);
  // ray from camera centre
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const origin = raycaster.ray.origin, dir = raycaster.ray.direction;
  let best = null, bestDist = 90;
  for (let i = 1; i < pigeons.length; i++) {
    const p = pigeons[i];
    if (!p.alive || p.perched) continue;
    const centre = new THREE.Vector3(p.pos.x, p.pos.y + 0.2, p.pos.z);
    const toC = centre.clone().sub(origin);
    const along = toC.dot(dir);
    if (along < 0.4 || along > bestDist) continue;
    const closest = origin.clone().add(dir.clone().multiplyScalar(along));
    if (closest.distanceTo(centre) < 0.34 && along < bestDist) { best = p; bestDist = along; }
  }
  const end = best
    ? new THREE.Vector3(best.pos.x, best.pos.y + 0.22, best.pos.z)
    : origin.clone().add(dir.clone().multiplyScalar(60));
  tracer(from, end);
  if (best) {
    best.alive = false; best.state = 'dead';
    featherBurst(best.pos);
    AudioSys.thud();
    startleFlock(best.pos, 7);
    if (best.kind === 'enemy') {
      G.hits++;
      const left = pigeons.filter(p => p.kind === 'enemy' && p.alive).length;
      banner(left > 0 ? `🎯 Enemy agent down! ${left} left.` : '🎯 Last agent down!', 2.4);
      if (left === 0) { updateHUD(); setTimeout(() => endGame(true, 'All 5 enemy agents eliminated. The flock is safe.'), 700); }
    } else {
      G.exposedT = 6;
      banner('⚠ Innocent pigeon! You are EXPOSED!', 3);
    }
  } else {
    startleFlock(end, 5);
  }
  updateHUD();
}
function startleFlock(near, radius) {
  for (const p of pigeons) {
    if (p.kind === 'player' || !p.alive || p.perched) continue;
    if (p.pos.distanceTo(near) < radius && Math.random() < 0.55) {
      p.state = 'fly'; p.flyT = 0;
      p.flyFrom = p.pos.clone();
      const dest = randomRoofPoint(4);
      p.flyTo = new THREE.Vector3(dest.x, 0, dest.z);
      AudioSys.flap();
    }
  }
}
function enemyShoot(e) {
  const pl = pigeons[0];
  const from = new THREE.Vector3(e.pos.x, 0.42, e.pos.z);
  const dist = e.pos.distanceTo(pl.pos);
  const hitChance = clamp(0.92 - dist * 0.016, 0.3, 0.9);
  const hit = Math.random() < hitChance;
  const target = new THREE.Vector3(
    pl.pos.x + (hit ? rand(-0.08, 0.08) : rand(-1.1, 1.1)), 0.24,
    pl.pos.z + (hit ? rand(-0.08, 0.08) : rand(-1.1, 1.1)));
  tracer(from, target, 0xff9a7a);
  AudioSys.shot();
  featherBurst(hit ? pl.pos : target);
  if (hit) {
    G.health -= 34;
    $('damage-flash').style.opacity = 1;
    setTimeout(() => $('damage-flash').style.opacity = 0, 160);
    banner('🔴 An agent shot you! Blend in!', 2.2);
    if (G.health <= 0) endGame(false, 'An enemy agent identified and shot you.');
  } else {
    banner('A shot missed you — an agent is close!', 2);
  }
  updateHUD();
}

/* ================= AI ================= */
function moveToward(p, tx, tz, speed, dt) {
  const dx = tx - p.pos.x, dz = tz - p.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.12) return true;
  const targetYaw = Math.atan2(dx, dz);
  p.yaw = angleLerp(p.yaw, targetYaw, clamp(dt * 5.5, 0, 1));
  const step = Math.min(dist, speed * dt);
  p.pos.x += Math.sin(p.yaw) * step;
  p.pos.z += Math.cos(p.yaw) * step;
  p.bobPhase += dt * (speed > 1.2 ? 17 : 11);
  p.pitch = Math.sin(p.bobPhase) * 0.1;
  // stay on roof + avoid props
  p.pos.x = clamp(p.pos.x, -ROOF_W / 2 + 1.1, ROOF_W / 2 - 1.1);
  p.pos.z = clamp(p.pos.z, -ROOF_D / 2 + 1.1, ROOF_D / 2 - 1.1);
  for (const c of colliders) {
    const ddx = p.pos.x - c.x, ddz = p.pos.z - c.z, d = Math.hypot(ddx, ddz);
    if (d < c.r && d > 0.001) { p.pos.x = c.x + ddx / d * c.r; p.pos.z = c.z + ddz / d * c.r; }
  }
  return dist < 0.35;
}
function pickBotTarget(p) {
  if (Math.random() < 0.55) {
    const g = window.__grainSpots[Math.floor(Math.random() * window.__grainSpots.length)];
    return { x: g.x + rand(-2.6, 2.6), z: g.z + rand(-2.6, 2.6) };
  }
  // flocking: drift toward a random flock-mate
  const other = pigeons[Math.floor(Math.random() * pigeons.length)];
  if (other && other !== p && !other.perched)
    return { x: other.pos.x + rand(-2.2, 2.2), z: other.pos.z + rand(-2.2, 2.2) };
  return randomRoofPoint(3);
}
function updateBot(p, dt) {
  p.stateT -= dt;
  switch (p.state) {
    case 'perch':
      p.pitch = Math.sin(performance.now() * 0.0011 + p.bobPhase) * 0.08;
      if (p.stateT <= 0 && Math.random() < 0.25) { // hop down / fly off
        p.perched = false; p.state = 'fly'; p.flyT = 0;
        p.flyFrom = p.pos.clone();
        const d = randomRoofPoint(4); p.flyTo = new THREE.Vector3(d.x, 0, d.z);
        AudioSys.flap();
      } else if (p.stateT <= 0) p.stateT = rand(2, 6);
      break;
    case 'idle':
      p.pitch = lerp(p.pitch, 0, dt * 6);
      p.yaw += Math.sin(performance.now() * 0.0009 + p.bobPhase * 3) * dt * 0.55;
      if (p.stateT <= 0) {
        const r = Math.random();
        if (r < 0.52) { p.state = 'peck'; p.stateT = rand(1.2, 3.2); }
        else { p.state = 'walk'; p.target = pickBotTarget(p); p.stateT = rand(4, 9); }
      }
      break;
    case 'peck': {
      const cyc = (performance.now() * 0.0042 + p.bobPhase * 4) % (Math.PI * 2);
      p.pitch = Math.max(0, Math.sin(cyc)) * 0.72;
      if (p.stateT <= 0) { p.state = 'idle'; p.stateT = rand(0.5, 2.2); p.pitch = 0; }
      break;
    }
    case 'walk':
      if (!p.target || moveToward(p, p.target.x, p.target.z, 0.62, dt) || p.stateT <= 0) {
        p.state = Math.random() < 0.6 ? 'peck' : 'idle';
        p.stateT = rand(1, 3); p.pitch = 0;
      }
      break;
    case 'fly': {
      p.flyT += dt / 2.6;
      const t = clamp(p.flyT, 0, 1);
      p.pos.lerpVectors(p.flyFrom, p.flyTo, t);
      p.pos.y = Math.sin(t * Math.PI) * rand(2.6, 3.4) + p.flyFrom.y * (1 - t);
      p.yaw = Math.atan2(p.flyTo.x - p.flyFrom.x, p.flyTo.z - p.flyFrom.z);
      p.pitch = -0.24 + Math.sin(performance.now() * 0.03 + p.bobPhase) * 0.16;
      p.roll = Math.sin(t * Math.PI * 2) * 0.3;
      if (t >= 1) { p.pos.y = 0; p.roll = 0; p.pitch = 0; p.state = 'peck'; p.stateT = rand(1, 2.5); }
      break;
    }
  }
}
function updateEnemy(p, dt) {
  const pl = pigeons[0];
  p.shootCd -= dt; p.suspectT -= dt;
  const distToPlayer = p.pos.distanceTo(pl.pos);
  const playerKnown = G.exposedT > 0 || G.suspicion > 62;
  if (p.state === 'aim') {
    // suspicious: stands still, stares at player, then fires
    p.yaw = angleLerp(p.yaw, Math.atan2(pl.pos.x - p.pos.x, pl.pos.z - p.pos.z), clamp(dt * 7, 0, 1));
    p.pitch = -0.08;
    p.aimT -= dt;
    if (p.aimT <= 0) {
      if (G.mode === 'playing' && distToPlayer < 30) enemyShoot(p);
      p.shootCd = rand(7, 13);
      p.state = 'walk'; p.target = pickBotTarget(p); p.stateT = rand(3, 6);
    }
    return;
  }
  if (p.state === 'sprint') { // suspicious burst of speed
    if (!p.target || moveToward(p, p.target.x, p.target.z, 2.5, dt) || p.stateT <= 0) {
      p.state = 'peck'; p.stateT = rand(1.4, 2.6); p.pitch = 0;
    }
    return;
  }
  // mostly mimic bots
  updateBot(p, dt);
  if (G.mode !== 'playing') return;
  if (playerKnown && p.shootCd <= 0 && distToPlayer < 30 && p.state !== 'fly') {
    p.state = 'aim'; p.aimT = rand(0.85, 1.35); // visible tell before firing
  } else if (p.suspectT <= 0) {
    p.suspectT = rand(6, 14);
    if (Math.random() < 0.55 && p.state !== 'fly') { // giveaway behaviour
      p.state = 'sprint'; p.target = pickBotTarget(p); p.stateT = rand(1.1, 1.9);
    } else if (p.shootCd <= 0 && distToPlayer < 24 && G.suspicion > 34) {
      p.state = 'aim'; p.aimT = rand(1.0, 1.5);
    }
  }
}

/* ================= Player + camera ================= */
function updatePlayer(dt) {
  const pl = pigeons[0];
  let ix = 0, iz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iz += 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz -= 1;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  ix += joyVec.x; iz -= joyVec.y;
  const mag = Math.hypot(ix, iz);
  const sprint = keys['ShiftLeft'] || keys['ShiftRight'];
  if (G.peckT > 0) {
    G.peckT -= dt;
    const cyc = (0.85 - G.peckT) / 0.85 * Math.PI * 3;
    pl.pitch = Math.abs(Math.sin(cyc)) * 0.74;
    G.suspicion = clamp(G.suspicion - dt * 15, 0, 100);
  } else if (mag > 0.12) {
    const speed = sprint ? 2.7 : 1.05;
    // movement relative to camera yaw
    const sin = Math.sin(G.camYaw), cos = Math.cos(G.camYaw);
    const mx = (ix * cos - iz * sin) / Math.max(mag, 1);
    const mz = (-ix * sin - iz * cos) / Math.max(mag, 1);
    const targetYaw = Math.atan2(mx, mz);
    pl.yaw = angleLerp(pl.yaw, targetYaw, clamp(dt * 9, 0, 1));
    pl.pos.x += Math.sin(pl.yaw) * speed * dt * Math.min(mag, 1);
    pl.pos.z += Math.cos(pl.yaw) * speed * dt * Math.min(mag, 1);
    pl.pos.x = clamp(pl.pos.x, -ROOF_W / 2 + 1.1, ROOF_W / 2 - 1.1);
    pl.pos.z = clamp(pl.pos.z, -ROOF_D / 2 + 1.1, ROOF_D / 2 - 1.1);
    for (const c of colliders) {
      const dx = pl.pos.x - c.x, dz = pl.pos.z - c.z, d = Math.hypot(dx, dz);
      if (d < c.r && d > 0.001) { pl.pos.x = c.x + dx / d * c.r; pl.pos.z = c.z + dz / d * c.r; }
    }
    pl.state = 'walk';
    pl.bobPhase += dt * (sprint ? 18 : 11.5);
    pl.pitch = Math.sin(pl.bobPhase) * 0.11;
    G.suspicion = clamp(G.suspicion + dt * (sprint ? 21 : -4.5), 0, 100);
  } else {
    pl.state = 'idle';
    pl.pitch = lerp(pl.pitch, 0, dt * 7);
    G.suspicion = clamp(G.suspicion - dt * 3.2, 0, 100);
  }
  if (G.exposedT > 0) { G.exposedT -= dt; G.suspicion = 100; }
  if (exposedMarker) exposedMarker.visible = G.exposedT > 0 && G.mode === 'playing';
}
function updateCamera(dt) {
  if (G.mode === 'home' || G.mode === 'over') {
    G.attractT += dt * 0.07;
    const r = 10.5, cx = Math.cos(G.attractT) * r + 2, cz = Math.sin(G.attractT) * r;
    camera.position.lerp(new THREE.Vector3(cx, 3.1, cz), clamp(dt * 2, 0, 1));
    camera.lookAt(1, 0.25, 0);
    return;
  }
  const pl = pigeons[0];
  const dist = 2.35;
  const cx = pl.pos.x - Math.sin(G.camYaw) * Math.cos(G.camPitch) * dist;
  const cz = pl.pos.z - Math.cos(G.camYaw) * Math.cos(G.camPitch) * dist;
  const cy = 0.42 + Math.sin(G.camPitch) * dist;
  camera.position.lerp(new THREE.Vector3(cx, Math.max(cy, 0.7), cz), clamp(dt * 14, 0, 1));
  const look = new THREE.Vector3(
    pl.pos.x + Math.sin(G.camYaw) * 6, 0.5 - Math.sin(G.camPitch - 0.3) * 3.2,
    pl.pos.z + Math.cos(G.camYaw) * 6);
  camera.lookAt(look);
}

/* ================= Input ================= */
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (G.mode === 'playing') {
    if (e.code === 'KeyF') shoot();
    if ((e.code === 'KeyE' || e.code === 'Space') && G.peckT <= 0) { G.peckT = 0.85; AudioSys.coo(); }
    if (e.code === 'Space') e.preventDefault();
  }
});
addEventListener('keyup', e => keys[e.code] = false);

let dragging = false, lastPX = 0, lastPY = 0, dragMoved = 0, downT = 0;
const canvas = $('game-canvas');
canvas.addEventListener('pointerdown', e => {
  AudioSys.ensure();
  dragging = true; dragMoved = 0; downT = performance.now();
  lastPX = e.clientX; lastPY = e.clientY;
});
addEventListener('pointermove', e => {
  if (document.pointerLockElement === canvas && G.mode === 'playing') {
    G.camYaw -= e.movementX * 0.0026;
    G.camPitch = clamp(G.camPitch + e.movementY * 0.0022, -0.12, 1.05);
    return;
  }
  if (!dragging || G.mode !== 'playing') return;
  const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
  lastPX = e.clientX; lastPY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (dragMoved > 6) {
    G.camYaw -= dx * 0.0052;
    G.camPitch = clamp(G.camPitch + dy * 0.0042, -0.12, 1.05);
  }
});
addEventListener('pointerup', e => {
  if (!dragging) return;
  dragging = false;
  if (G.mode !== 'playing') return;
  const quick = performance.now() - downT < 350;
  if (document.pointerLockElement === canvas) { shoot(); return; }
  if (quick && dragMoved <= 6 && e.target === canvas) {
    // first click: try pointer lock for mouse aim; also counts as a shot only if already locked
    if (e.pointerType === 'mouse' && !document.body.classList.contains('touch')) {
      canvas.requestPointerLock?.();
    } else shoot();
  }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

/* mobile joystick + buttons */
if ('ontouchstart' in window) document.body.classList.add('touch');
const joy = $('joystick'), knob = $('joystick-knob');
let joyId = null;
joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
joy.addEventListener('pointerup', () => { joyId = null; joyVec = { x: 0, y: 0 }; knob.style.transform = 'translate(-50%,-50%)'; });
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const m = Math.hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m; }
  joyVec = { x: dx, y: dy };
  knob.style.transform = `translate(calc(-50% + ${dx * 36}px), calc(-50% + ${dy * 36}px))`;
}
$('btn-shoot').addEventListener('pointerdown', e => { e.preventDefault(); shoot(); });
$('btn-peck').addEventListener('pointerdown', e => { e.preventDefault(); if (G.peckT <= 0) { G.peckT = 0.85; AudioSys.coo(); } });
$('mute-btn').addEventListener('click', () => {
  AudioSys.muted = !AudioSys.muted;
  $('mute-btn').textContent = AudioSys.muted ? '🔇' : '🔊';
});
$('play-btn').addEventListener('click', startGame);
$('rematch-btn').addEventListener('click', startGame);
$('home-btn').addEventListener('click', () => {
  G.mode = 'home';
  $('result').classList.add('hidden');
  $('home').classList.remove('hidden');
  setupFlock();
});

/* ================= Main loop ================= */
let lastT = performance.now(), cooT = 4;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = clamp((now - lastT) / 1000, 0, 0.05);
  lastT = now;
  const time = now / 1000;
  for (const fan of (window.__fans || [])) fan.rotation.y += dt * 9;
  if (pigeons.length) {
    for (const p of pigeons) {
      if (!p.alive || p.kind === 'player') continue;
      if (p.kind === 'enemy' && G.mode === 'playing') updateEnemy(p, dt);
      else updateBot(p, dt);
    }
    if (G.mode === 'playing') {
      updatePlayer(dt);
      G.timeLeft -= dt;
      if (G.timeLeft <= 0) {
        const left = pigeons.filter(p => p.kind === 'enemy' && p.alive).length;
        endGame(left === 0, left === 0 ? 'All enemy agents eliminated.' : `Time up — ${left} enemy agent${left > 1 ? 's' : ''} still hiding in the flock.`);
      }
      updateHUD();
    }
    syncPigeonInstances(time);
  }
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0) $('banner').classList.add('hidden'); }
  cooT -= dt;
  if (cooT <= 0) { cooT = rand(3, 8); if (G.mode !== 'over') AudioSys.coo(); }
  updateEffects(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}

/* ================= Boot ================= */
CG.loadingStart();
setupFlock();
loadPigeons().then(() => {
  $('loading-note').textContent = 'Ready. Good luck, agent. 🕊️';
  CG.loadingStop();
  if (params.get('autostart') === '1') startGame();
}).catch(err => {
  console.error(err);
  $('loading-note').textContent = 'Could not load the pigeon model — please reload.';
});
requestAnimationFrame(loop);

/* hooks for automated testing */
window.__game = { G, pigeons, startGame, shoot, keys, THREE, camera, scene };
