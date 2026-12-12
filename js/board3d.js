/* 3D-поле для настоящей игры (three.js). Подключается лениво из app.js: ZVD3D.update(G, hl) на каждый render(). */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const Z = window.ZVD, N = 12, H = 0.7;
const COLORS = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#b36bd6'];
const cx = c => c + 0.5 - N / 2, cz = r => r + 0.5 - N / 2;
const loader = new THREE.TextureLoader(), texCache = {};
function tex(url) { return texCache[url] || (texCache[url] = Object.assign(loader.load(url), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })); }

let scene, camera, renderer, controls, box, canvas, active = false, built = false;
let lastG = null, lastHL = {}, down = null, hoverCell = -1;
const cardMesh = {}, tokenMesh = {}, monMesh = {}, lootMesh = {}, plankMesh = {}, tiles = [], tweens = [];
const cardGeo = new THREE.BoxGeometry(0.72, 0.025, 0.92);
const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8cfae, roughness: 0.8 });
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function addBox(w, h, d, mat, x, y, z, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
}
function floorPlane(url, x, z, w, h, y, tr) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(url), roughness: 0.85, transparent: !!tr }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
}

function buildScene() {
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b10); scene.fog = new THREE.Fog(0x070b10, 24, 50);
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100); camera.position.set(0, 11, 11.2);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 4; controls.maxDistance = 26; controls.maxPolarAngle = Math.PI / 2 - 0.06;

  scene.add(new THREE.HemisphereLight(0x8899cc, 0x24402a, 1.25));
  const moon = new THREE.DirectionalLight(0xaabbee, 1.6); moon.position.set(-8, 16, 7); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 }); moon.shadow.bias = -0.0004; scene.add(moon);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x15281a, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
  floorPlane('img/map/yard.jpg', 0, 0, N, N, 0);
  floorPlane('img/map/grave.webp', cx(1), cz(6), 3, 3, 0.006, true);
  floorPlane('img/map/sand.webp', cx(10), cz(10), 3, 3, 0.006, true);
  floorPlane('img/map/carred.webp', cx(10.5), cz(0.5), 2.2, 2.2, 0.008, true);
  floorPlane('img/map/caryellow.webp', cx(0.5), cz(10.5), 2.2, 2.2, 0.008, true);
  const RI = { K: 'k', B: 'b', T: 't', C: 'c', L: 'l', H: 'h', S: 's' };
  Object.keys(RI).forEach(ch => {
    let x1 = 99, y1 = 99, x2 = -1, y2 = -1;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (Z.ROOMS[r][c] === ch) { x1 = Math.min(x1, c); y1 = Math.min(y1, r); x2 = Math.max(x2, c + 1); y2 = Math.max(y2, r + 1); }
    const w = x2 - x1, h = y2 - y1, x = x1 + w / 2 - N / 2, z = y1 + h / 2 - N / 2;
    floorPlane('img/map/' + RI[ch] + '.jpg', x, z, w, h, 0.012);
    const pl = new THREE.PointLight(0xffa860, 5, 6.5, 1.5); pl.position.set(x, 1.3, z); scene.add(pl);
  });

  // стены
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x4a3d34, roughness: 0.95 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.22, roughness: 0.1, emissive: 0x223344 });
  function wallSeg(x, z, vertical, type) {
    const L = 1.0, T = 0.1;
    const along = (off, len, h, y, mat) => vertical ? addBox(T, h, len, mat, x, y, z + off) : addBox(len, h, T, mat, x + off, y, z);
    if (!type) { vertical ? addBox(T, H, L + T, wallMat, x, H / 2, z) : addBox(L + T, H, T, wallMat, x, H / 2, z); return; }
    if (type === 'd') {
      along(-0.4, 0.2, H, H / 2, wallMat); along(0.4, 0.2, H, H / 2, wallMat); along(0, 0.6, 0.18, H - 0.09, frameMat);
      along(-0.3, 0.05, H - 0.18, (H - 0.18) / 2, frameMat); along(0.3, 0.05, H - 0.18, (H - 0.18) / 2, frameMat);
    } else {
      along(0, L, 0.22, 0.11, wallMat); along(0, L, 0.2, H - 0.1, wallMat);
      along(-0.43, 0.14, H - 0.42, 0.22 + (H - 0.42) / 2, wallMat); along(0.43, 0.14, H - 0.42, 0.22 + (H - 0.42) / 2, wallMat);
      vertical ? addBox(0.02, H - 0.42, 0.72, glassMat, x, 0.22 + (H - 0.42) / 2, z, false) : addBox(0.72, H - 0.42, 0.02, glassMat, x, 0.22 + (H - 0.42) / 2, z, false);
      along(0, 0.74, 0.05, 0.22, frameMat);
    }
  }
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const a = Z.ROOMS[r][c];
    if (c < N - 1 && a !== Z.ROOMS[r][c + 1]) { const e = Z.MAP_EDGES[Z.ek(Z.idx(r, c), Z.idx(r, c + 1))]; wallSeg(c + 1 - N / 2, cz(r), true, e && e.t); }
    if (r < N - 1 && a !== Z.ROOMS[r + 1][c]) { const e = Z.MAP_EDGES[Z.ek(Z.idx(r, c), Z.idx(r + 1, c))]; wallSeg(cx(c), r + 1 - N / 2, false, e && e.t); }
  }
  // доски на проходах (скрыты, пока не забито)
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x9a7440, roughness: 0.9 });
  Z.OPENINGS.forEach(o => {
    const key = Z.ek(Z.idx(o[0], o[1]), Z.idx(o[2], o[3]));
    const g = new THREE.Group();
    [0.12, 0.27, 0.42, 0.57].forEach((y, k) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.06), plankMat); p.position.y = y; p.rotation.z = (k % 2 ? 1 : -1) * 0.05; p.castShadow = true; g.add(p); });
    g.position.set((cx(o[1]) + cx(o[3])) / 2, 0, (cz(o[0]) + cz(o[2])) / 2);
    if (o[0] === o[2]) g.rotation.y = Math.PI / 2;
    g.visible = false; scene.add(g); plankMesh[key] = g;
  });
  // деревья
  function tree(x, z, s) {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.14 * s, 0.9 * s, 6), new THREE.MeshStandardMaterial({ color: 0x2b1d12, roughness: 1 })); t.position.y = 0.45 * s; g.add(t);
    const gm = new THREE.MeshStandardMaterial({ color: 0x1d4a26, roughness: 1, flatShading: true });
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry((1 - i * 0.2) * s, 1.1 * s, 7), gm); c.position.y = (1 + i * 0.6) * s; c.castShadow = true; g.add(c); }
    g.position.set(x, 0, z); scene.add(g);
  }
  for (let i = 0; i < 80; i++) { const a = rnd() * Math.PI * 2, d = 8.4 + rnd() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < 6.8) continue; tree(x, z, 0.8 + rnd() * 1.0); }

  // подсветка клеток
  const tg = new THREE.PlaneGeometry(0.9, 0.9);
  for (let i = 0; i < N * N; i++) {
    const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x7fbf4d, transparent: true, opacity: 0.4, depthWrite: false }));
    const p = Z.rc(i); m.rotation.x = -Math.PI / 2; m.position.set(cx(p[1]), 0.045, cz(p[0])); m.visible = false; m.renderOrder = 2;
    scene.add(m); tiles.push(m);
  }
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const i = cellAt(e); if (i >= 0 && window.__zvd && window.__zvd.cellClick) window.__zvd.cellClick(i); }
    down = null;
  });
  canvas.addEventListener('pointermove', e => { hoverCell = cellAt(e); const hl = lastHL || {}; canvas.style.cursor = hoverCell >= 0 && (hl.move && hl.move[hoverCell] || hl.atk && hl.atk[hoverCell] || hl.mon && hl.mon[hoverCell]) ? 'pointer' : 'grab'; });
  built = true;
}
const ray = new THREE.Raycaster(), mv = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.03), hit = new THREE.Vector3();
function cellAt(e) {
  const rc = canvas.getBoundingClientRect();
  mv.x = (e.clientX - rc.left) / rc.width * 2 - 1; mv.y = -((e.clientY - rc.top) / rc.height) * 2 + 1;
  ray.setFromCamera(mv, camera);
  if (!ray.ray.intersectPlane(plane, hit)) return -1;
  const c = Math.floor(hit.x + N / 2), r = Math.floor(hit.z + N / 2);
  return c >= 0 && r >= 0 && c < N && r < N ? Z.idx(r, c) : -1;
}

function standee(img, color, h) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.36, 0.07, 22), new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.15 }));
  base.position.y = 0.035; base.castShadow = true; g.add(base);
  const m = new THREE.MeshStandardMaterial({ map: tex(img), roughness: 0.6 });
  const pic = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.04, 0.04), [edgeMat, edgeMat, edgeMat, edgeMat, m, m]);
  pic.position.y = 0.07 + 0.52; pic.castShadow = true; g.add(pic);
  g.userData = { base, pic };
  return g;
}
function hpSprite(n, color) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
  const c = cv.getContext('2d'); c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 6; c.strokeStyle = '#000'; c.strokeText('♥' + n, 64, 34); c.fillStyle = color || '#ff5a5a'; c.fillText('♥' + n, 64, 34);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(0.7, 0.35, 1); s.renderOrder = 5; return s;
}
function tween(dur, f, done) { tweens.push({ t0: performance.now(), dur, f, done }); }

function slot(i, k, n) { const p = Z.rc(i); const off = n > 1 ? [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2], [0, 0]][k % 5] : [0, 0]; return [cx(p[1]) + off[0], cz(p[0]) + off[1]]; }

function sync(G, hl) {
  // карточки
  G.cells.forEach((d, i) => {
    const p = Z.rc(i);
    if (d.card && !cardMesh[i]) {
      const back = new THREE.MeshStandardMaterial({ map: tex('img/back.jpg'), roughness: 0.6 });
      const m = new THREE.Mesh(cardGeo, [edgeMat, edgeMat, back, back, edgeMat, edgeMat]);
      m.position.set(cx(p[1]), 0.03, cz(p[0])); m.rotation.y = (((i * 37) % 17) / 17 - 0.5) * 0.3; m.castShadow = true; m.receiveShadow = true;
      scene.add(m); cardMesh[i] = m;
    } else if (!d.card && cardMesh[i]) {
      const m = cardMesh[i]; delete cardMesh[i];
      tween(450, q => { m.position.y = 0.03 + Math.sin(q * Math.PI) * 0.9; m.rotation.z = Math.PI * q; m.scale.setScalar(1 - Math.max(0, q - 0.6) * 2.5); }, () => scene.remove(m));
    }
    // монстры
    if (d.mon && !(monMesh[i] && monMesh[i].userData.id === d.mon.id)) {
      if (monMesh[i]) scene.remove(monMesh[i]);
      const g = standee('img/' + d.mon.type + '.jpg', 0x8b1a1a); g.userData.id = d.mon.id; g.position.set(cx(p[1]), 0.012, cz(p[0]));
      g.scale.setScalar(0.01); tween(450, q => g.scale.setScalar(0.01 + 0.99 * q)); scene.add(g); monMesh[i] = g;
    } else if (!d.mon && monMesh[i]) { const g = monMesh[i]; delete monMesh[i]; tween(350, q => g.scale.setScalar(1 - q), () => scene.remove(g)); }
    // вещи убитых
    if (d.loot && !lootMesh[i]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 1 }));
      s.scale.y = 0.8; s.position.set(cx(p[1]) + 0.25, 0.18, cz(p[0]) + 0.25); s.castShadow = true; scene.add(s); lootMesh[i] = s;
    } else if (!d.loot && lootMesh[i]) { scene.remove(lootMesh[i]); delete lootMesh[i]; }
  });
  // игроки
  const byCell = {};
  G.seats.forEach(s => { if (s.role === 'survivor' && s.alive && s.pos >= 0) (byCell[s.pos] = byCell[s.pos] || []).push(s); });
  G.seats.forEach(s => {
    const here = s.role === 'survivor' && s.alive && s.pos >= 0;
    let t = tokenMesh[s.id];
    if (!here) { if (t) { scene.remove(t.g); delete tokenMesh[s.id]; } return; }
    if (t && t.char !== s.char) { scene.remove(t.g); t = null; }
    if (!t) {
      const g = standee('img/' + s.char + '.jpg', new THREE.Color(COLORS[s.id]));
      const p0 = slot(s.pos, 0, 1); g.position.set(p0[0], 0.012, p0[1]);
      scene.add(g); t = tokenMesh[s.id] = { g, char: s.char, hp: -1, tx: p0[0], tz: p0[1] };
    }
    const grp = byCell[s.pos], k = grp.indexOf(s), sl = slot(s.pos, k, grp.length);
    t.tx = sl[0]; t.tz = sl[1];
    if (t.hp !== s.hp) { if (t.sp) t.g.remove(t.sp); t.sp = hpSprite(Math.max(0, s.hp)); t.sp.position.set(0, 1.7, 0); t.g.add(t.sp); t.hp = s.hp; }
    t.turn = s.id === G.turn;
  });
  // доски
  Object.keys(plankMesh).forEach(k => { plankMesh[k].visible = !!(G.edges[k] && G.edges[k].boarded); });
  // подсветка
  tiles.forEach((m, i) => {
    let col = 0;
    if (hl.sel === i) col = 0xffffff; else if (hl.atk && hl.atk[i]) col = 0xff4a3a; else if (hl.move && hl.move[i]) col = 0x7fbf4d; else if (hl.mon && hl.mon[i]) col = 0xf1c40f;
    m.visible = !!col; if (col) m.material.color.setHex(col);
  });
}

function loop(now) {
  if (!active) return;
  requestAnimationFrame(loop);
  for (let i = tweens.length - 1; i >= 0; i--) { const t = tweens[i], p = Math.min(1, (now - t.t0) / t.dur); t.f(p); if (p >= 1) { tweens.splice(i, 1); t.done && t.done(); } }
  Object.keys(tokenMesh).forEach(id => {
    const t = tokenMesh[id], g = t.g, dx = t.tx - g.position.x, dz = t.tz - g.position.z, d = Math.hypot(dx, dz);
    if (d > 0.01) { const stp = Math.min(d, 0.16 + d * 0.08); g.position.x += dx / d * stp; g.position.z += dz / d * stp; g.position.y = 0.012 + Math.min(0.5, d * 0.12); } else g.position.y += (0.012 - g.position.y) * 0.3;
    g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
    const s = t.turn ? 1 + Math.sin(now / 250) * 0.04 : 1; g.userData.base.scale.set(s, 1, s); g.userData.base.material.emissiveIntensity = t.turn ? 0.5 + Math.sin(now / 250) * 0.3 : 0.15;
  });
  Object.keys(monMesh).forEach(i => { const g = monMesh[i]; g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z); });
  tiles.forEach(m => { if (m.visible) m.material.opacity = 0.35 + 0.2 * Math.sin(now / 200); });
  controls.update(); renderer.render(scene, camera);
}
function resize() {
  if (!built) return;
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}

export function init(container) {
  box = container; canvas = document.createElement('canvas'); canvas.id = 'c3d'; box.appendChild(canvas);
  buildScene(); new ResizeObserver(resize).observe(box); resize();
  window.ZVD3D = {
    update(G, hl) { if (!G) return; lastG = G; lastHL = hl || {}; if (built) sync(G, lastHL); },
    setActive(on) { active = on; canvas.style.display = on ? 'block' : 'none'; if (on) { resize(); if (lastG) sync(lastG, lastHL); requestAnimationFrame(loop); } },
    screenOf(i) { const p = Z.rc(i), v = new THREE.Vector3(cx(p[1]), 0.05, cz(p[0])).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
    resetView() {
      const from = camera.position.clone(), to = new THREE.Vector3(0, 11, 11.2), tf = controls.target.clone();
      tween(700, p => { const e = 1 - Math.pow(1 - p, 3); camera.position.lerpVectors(from, to, e); controls.target.lerpVectors(tf, new THREE.Vector3(0, 0, 0), e); });
    },
    topView() {
      const from = camera.position.clone(), to = new THREE.Vector3(0, 19, 0.01), tf = controls.target.clone();
      tween(700, p => { const e = 1 - Math.pow(1 - p, 3); camera.position.lerpVectors(from, to, e); controls.target.lerpVectors(tf, new THREE.Vector3(0, 0, 0), e); });
    }
  };
}
