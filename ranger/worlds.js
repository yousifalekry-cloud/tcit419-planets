/* The places of «رائد الفضاء»: the main-menu scene, the ship's deck (hub) and the eight planet missions.
   Everything is made in code from the site's own planet textures (tex/*.jpg): terrain with craters for the rocky
   planets, floating exploration platforms beside the gas giants (they have no solid surface), skies, particles, and
   one working device per planet. A world gives game.js: group, ground height h(x,z), solid obstacles, spots for the
   mission objects, the scan target, gravity, and update(dt, t). */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const TL = new THREE.TextureLoader();
const TEX = {};
export function tex(name) {
  if (!TEX[name]) { TEX[name] = TL.load("tex/" + name); TEX[name].colorSpace = THREE.SRGBColorSpace; TEX[name].anisotropy = 4; }
  return TEX[name];
}
export const PLANETS = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"];
export const PCOL = { mercury: 0xb7b1a8, venus: 0xe8c27a, earth: 0x3b82f6, mars: 0xd9542f, jupiter: 0xd9a066, saturn: 0xe9d39a, uranus: 0x7fe0e6, neptune: 0x3a63e0 };

/* ---------- noise ---------- */
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- small makers ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let NOISE;
function noiseTex() {
  if (NOISE) return NOISE;
  NOISE = canvasTex(256, 256, (g, w, h) => {
    const d = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = 200 + Math.random() * 55 - (Math.random() < 0.04 ? 70 : 0); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
    g.putImageData(d, 0, 0);
  });
  NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.colorSpace = THREE.NoColorSpace; return NOISE;
}
let GLOW;
export function glowTex() {
  if (GLOW) return GLOW;
  GLOW = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  return GLOW;
}
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); return s;
}
const FONT = '"IBM Plex Sans Arabic", "Tajawal", "Segoe UI", Tahoma, sans-serif';
export function holo(text, o = {}) {
  const W = 1024, H = o.sub ? 300 : 200;
  const t = canvasTex(W, H, (g) => {
    g.direction = "rtl";
    g.fillStyle = o.bg || "rgba(6,22,48,.78)"; g.strokeStyle = o.color || "#7fe3ff"; g.lineWidth = 8;
    const r = 60; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, r); g.fill(); g.stroke();
    let fs = o.fs || 96; g.font = "700 " + fs + "px " + FONT;
    while (g.measureText(text).width > W - 120 && fs > 40) { fs -= 4; g.font = "700 " + fs + "px " + FONT; }
    g.fillStyle = o.color || "#d8f6ff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = o.color || "#38c8ff"; g.shadowBlur = 24;
    g.fillText(text, W / 2, o.sub ? 110 : H / 2 + 6);
    if (o.sub) { g.shadowBlur = 0; g.font = "600 56px " + FONT; g.fillStyle = "#ffffff"; g.fillText(o.sub, W / 2, 210); }
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  const k = o.scale || 2.6; s.scale.set(k, k * H / W, 1); s.renderOrder = 8; return s;
}
function std(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.1 }, o)); }
function mesh(geo, mat, o = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = o.cast !== false; m.receiveShadow = !!o.receive; return m; }

export function stars(n = 2500, R = 600) {
  const p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  const cols = [new THREE.Color(0xffffff), new THREE.Color(0xbfd8ff), new THREE.Color(0xffe6c0), new THREE.Color(0xcfe0ff)];
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    p.set([Math.cos(a) * r * R, u * R, Math.sin(a) * r * R], i * 3);
    const k = cols[i % 4].clone().multiplyScalar(0.55 + Math.random() * 0.6); c.set([k.r, k.g, k.b], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  const m = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: glowTex(), transparent: true, depthWrite: false, fog: false });
  const s = new THREE.Points(g, m); s.renderOrder = -2; return s;
}
function skyDome(top, mid, bottom, R = 700) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bot: { value: new THREE.Color(bottom) } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(mid, top, pow(y, 0.55)) : mix(mid, bot, pow(-y, 0.4)); gl_FragColor = vec4(c, 1.0); }",
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16), m); s.renderOrder = -3; return s;
}
export function sun(size, color = 0xfff1c4) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(size * 0.5, 32, 20), new THREE.MeshBasicMaterial({ map: tex("sun.jpg"), color: 0xffffff, fog: false, toneMapped: false }));
  core.material.color.setRGB(2.2, 1.9, 1.4);
  g.add(core, glow(color, size * 2.2, 0.9), glow(0xffb347, size * 4.5, 0.35));
  g.userData.core = core; return g;
}
export function planet(id, r, o = {}) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), new THREE.MeshStandardMaterial({ map: tex(id + ".jpg"), roughness: 0.9, metalness: 0, fog: false }));
  m.castShadow = false; g.add(m); g.userData.body = m;
  if (id === "saturn" || id === "uranus") {
    const inner = r * (id === "saturn" ? 1.25 : 1.6), outer = r * (id === "saturn" ? 2.3 : 2.0);
    const rg = new THREE.RingGeometry(inner, outer, 128, 1);
    const pos = rg.attributes.position, uv = rg.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5); }
    const rm = new THREE.MeshStandardMaterial({ map: tex("ring.png"), color: id === "uranus" ? 0x9fd8e0 : 0xffffff, transparent: true, opacity: id === "uranus" ? 0.35 : 0.95, side: THREE.DoubleSide, depthWrite: false, fog: false, roughness: 1 });
    const ringM = new THREE.Mesh(rg, rm); ringM.rotation.x = -Math.PI / 2; g.add(ringM); g.userData.ring = ringM;
  }
  if (o.atmo) {
    const a = new THREE.Mesh(new THREE.SphereGeometry(r * 1.04, 48, 32), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false,
      uniforms: { c: { value: new THREE.Color(o.atmo) } },
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform vec3 c; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); gl_FragColor = vec4(c, f*0.9); }",
    }));
    g.add(a);
  }
  return g;
}
function rockGeo(seed, detail = 1) {
  const g = new THREE.DodecahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.75 + 0.45 * hash(v.x * 3 + seed, v.z * 3 + v.y * 7); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y * 0.75, v.z); }
  g.computeVertexNormals(); return g;
}
function particles(n, box, color, size, o = {}) {
  const p = new Float32Array(n * 3), sp = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * box[0], Math.random() * box[1] + (o.y0 || 0), (Math.random() - 0.5) * box[2]], i * 3); sp[i] = 0.5 + Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({ color, size, map: glowTex(), transparent: true, opacity: o.opacity || 0.8, depthWrite: false, blending: o.add === false ? THREE.NormalBlending : THREE.AdditiveBlending, sizeAttenuation: true });
  const pts = new THREE.Points(g, m);
  pts.userData.tick = (dt) => {
    const a = g.attributes.position.array, vel = o.vel || [0, 0.3, 0];
    for (let i = 0; i < n; i++) {
      a[i * 3] += vel[0] * sp[i] * dt; a[i * 3 + 1] += vel[1] * sp[i] * dt; a[i * 3 + 2] += vel[2] * sp[i] * dt;
      if (a[i * 3] > box[0] / 2) a[i * 3] -= box[0]; if (a[i * 3] < -box[0] / 2) a[i * 3] += box[0];
      if (a[i * 3 + 2] > box[2] / 2) a[i * 3 + 2] -= box[2]; if (a[i * 3 + 2] < -box[2] / 2) a[i * 3 + 2] += box[2];
      const y0 = o.y0 || 0; if (a[i * 3 + 1] > y0 + box[1]) a[i * 3 + 1] = y0; if (a[i * 3 + 1] < y0) a[i * 3 + 1] = y0 + box[1];
    }
    g.attributes.position.needsUpdate = true;
  };
  return pts;
}

/* ---------- the explorer ship ---------- */
export function ship() {
  const g = new THREE.Group();
  const white = std(0xeef2fa, { roughness: 0.35, metalness: 0.25 }), blue = std(0x2563eb, { roughness: 0.3, metalness: 0.3 }), dark = std(0x1b2335, { roughness: 0.5, metalness: 0.6 });
  const prof = [[0, 9], [0.9, 8.2], [1.7, 6.6], [2.3, 4], [2.5, 0], [2.4, -4], [2.0, -6.5], [1.5, -7.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = mesh(new THREE.LatheGeometry(prof, 48), white); body.rotation.x = Math.PI / 2; g.add(body);
  for (const z of [2, -2.5]) { const st = mesh(new THREE.TorusGeometry(2.48, 0.12, 10, 48), blue); st.position.z = z; g.add(st); }
  const cock = mesh(new THREE.SphereGeometry(1.5, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, roughness: 0.05, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.85, emissive: 0x0a3a66, emissiveIntensity: 0.6 }));
  cock.position.set(0, 1.5, 4.6); cock.scale.set(1, 0.7, 1.6); g.add(cock);
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(7, -3.5); sh.lineTo(7.4, -5.2); sh.lineTo(0, -4.5); sh.closePath();
  const wgeo = new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 });
  for (const s of [1, -1]) {
    const w = mesh(wgeo, white); w.rotation.x = Math.PI / 2; w.position.set(1.8 * s, -0.3, 1.5); if (s < 0) w.scale.x = -1; g.add(w);
    const tip = mesh(new THREE.BoxGeometry(0.5, 0.6, 2), blue); tip.position.set(9 * s, -0.25, -2.8); g.add(tip);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshBasicMaterial({ color: s > 0 ? 0x44ff88 : 0xff4466, toneMapped: false })); tl.material.color.multiplyScalar(3); tl.position.set(9 * s, 0.15, -2.8); g.add(tl);
    const eng = mesh(new THREE.CylinderGeometry(0.9, 1.1, 3.2, 28), dark); eng.rotation.x = Math.PI / 2; eng.position.set(2.6 * s, -0.4, -6.2); g.add(eng);
    const ring = mesh(new THREE.TorusGeometry(1.0, 0.12, 8, 28), blue); ring.position.set(2.6 * s, -0.4, -6.9); g.add(ring);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(0.85, 28), new THREE.MeshBasicMaterial({ color: 0x66e0ff, toneMapped: false })); fl.material.color.multiplyScalar(3.5);
    fl.position.set(2.6 * s, -0.4, -7.85); fl.rotation.y = Math.PI; g.add(fl);
    const fg = glow(0x58d8ff, 6, 0.9); fg.position.set(2.6 * s, -0.4, -8.6); g.add(fg); (g.userData.flames = g.userData.flames || []).push(fg);
  }
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0, 3.6); fin.lineTo(-2.6, 3.8); fin.lineTo(-3.4, 0); fin.closePath();
  const f = mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 }), blue);
  f.rotation.y = -Math.PI / 2; f.position.set(-0.15, 1.6, -3.2); g.add(f);
  const star = new THREE.Mesh(new THREE.CircleGeometry(1.2, 5), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffb000, emissiveIntensity: 0.5 }));
  star.rotation.x = -Math.PI / 2; star.rotation.z = Math.PI / 2; star.position.set(5.5, 0.12, -1.6); g.add(star);
  for (const [x, z] of [[1.6, 4], [-1.6, 4], [0, -4.5]]) { const lg = mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 8), dark); lg.position.set(x, -2.6, z); g.add(lg); const ft = mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.15, 16), dark); ft.position.set(x, -3.5, z); g.add(ft); }
  g.userData.tick = (t) => (g.userData.flames || []).forEach((s, i) => s.scale.setScalar(5.5 + Math.sin(t * 20 + i) * 0.6));
  return g;
}

/* ---------- a crystal, a portal, a pad, a terminal ---------- */
export function crystal(color = 0x7fe3ff) {
  const g = new THREE.Group();
  const geo = new THREE.OctahedronGeometry(0.32, 0); geo.scale(1, 1.6, 1);
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 1.4, roughness: 0.1, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.92 }));
  m.castShadow = true; g.add(m, glow(color, 2.2, 0.75));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 8, 40), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.8 }));
  halo.rotation.x = Math.PI / 2; halo.position.y = -0.55; g.add(halo);
  g.userData.spin = m; return g;
}
export function portal(color = 0x56d8ff) {
  const g = new THREE.Group();
  const ring = mesh(new THREE.TorusGeometry(1.7, 0.16, 16, 64), new THREE.MeshStandardMaterial({ color: 0xdde8ff, metalness: 0.7, roughness: 0.25 }));
  ring.position.y = 1.9; g.add(ring);
  const lit = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.06, 8, 64), new THREE.MeshBasicMaterial({ color, toneMapped: false })); lit.material.color.multiplyScalar(2.5); lit.position.y = 1.9; lit.position.z = 0.1; g.add(lit);
  const swirl = canvasTex(256, 256, (c) => {
    const gr = c.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.4, "rgba(90,200,255,.7)"); gr.addColorStop(1, "rgba(40,60,200,0)");
    c.fillStyle = gr; c.fillRect(0, 0, 256, 256); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 5;
    for (let i = 0; i < 6; i++) { c.beginPath(); for (let a = 0; a < 5; a += 0.05) { const r = 12 + a * 22; c.lineTo(128 + Math.cos(a + i * 1.05) * r, 128 + Math.sin(a + i * 1.05) * r); } c.stroke(); }
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color }));
  disc.position.y = 1.9; g.add(disc);
  const base = mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.3, 40), std(0x26324d, { metalness: 0.6, roughness: 0.4 }), { receive: true }); base.position.y = 0.15; g.add(base);
  const bl = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color, toneMapped: false })); bl.rotation.x = Math.PI / 2; bl.position.y = 0.31; g.add(bl);
  const gl = glow(color, 6, 0.5); gl.position.y = 1.9; g.add(gl);
  g.userData.disc = disc; g.userData.glow = gl; g.userData.lit = lit;
  g.userData.setActive = (on) => { disc.visible = on; gl.visible = on; lit.material.color.setHex(on ? color : 0x334466); if (on) lit.material.color.multiplyScalar(2.5); };
  return g;
}
export function pad(color = 0x6fe7ff) {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(1.3, 1.45, 0.18, 6), std(0x223049, { metalness: 0.6, roughness: 0.35 }), { receive: true }); base.position.y = 0.09; g.add(base);
  const ln = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 6, 6), new THREE.MeshBasicMaterial({ color, toneMapped: false })); ln.material.color.multiplyScalar(2); ln.rotation.x = Math.PI / 2; ln.rotation.z = Math.PI / 6; ln.position.y = 0.19; g.add(ln);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.15, 3.2, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  col.position.y = 1.8; g.add(col); g.userData.col = col; return g;
}
export function terminal(color = 0x6fe7ff) {
  const g = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(1.6, 1.2, 0.7, 3, 0.12), std(0xdfe6f2, { metalness: 0.4, roughness: 0.3 }), { receive: true }); body.position.y = 0.6; g.add(body);
  const st = mesh(new RoundedBoxGeometry(1.7, 0.16, 0.8, 2, 0.05), std(0x2563eb, { metalness: 0.3 })); st.position.y = 1.2; g.add(st);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshBasicMaterial({ map: canvasTex(512, 320, (c) => {
    c.fillStyle = "#041a33"; c.fillRect(0, 0, 512, 320); c.strokeStyle = "#5fe0ff"; c.lineWidth = 6; c.strokeRect(10, 10, 492, 300);
    c.fillStyle = "#5fe0ff"; c.font = "700 64px " + FONT; c.textAlign = "center"; c.fillText("نظام البيانات", 256, 120);
    for (let i = 0; i < 6; i++) { c.fillStyle = i < 3 ? "#5fe0ff" : "#1e4466"; c.fillRect(70 + i * 64, 190, 46, 70); }
  }), toneMapped: false }));
  scr.position.set(0, 1.75, 0.05); scr.rotation.x = -0.15; g.add(scr);
  const frame = mesh(new RoundedBoxGeometry(1.7, 1.08, 0.12, 2, 0.04), std(0x1b2335, { metalness: 0.6 })); frame.position.set(0, 1.75, -0.03); frame.rotation.x = -0.15; g.add(frame);
  const pole = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8), std(0x1b2335)); pole.position.y = 1.3; g.add(pole);
  return g;
}
export function arrow(color = 0xffd23f) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.95 }); m.color.multiplyScalar(1.6);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 4), m); cone.rotation.x = Math.PI; g.add(cone);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 32), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; g.add(ring); g.userData.ring = ring; g.userData.cone = cone; return g;
}

/* ---------- ground: terrain for rocky planets ---------- */
function terrain(o) {
  const S = o.size || 170, N = o.seg || 150, R = o.R;
  const crat = o.craters || [];
  const flat = o.flat || [];
  const h = (x, z) => {
    let y = (fbm(x * o.freq + o.seed, z * o.freq - o.seed) - 0.47) * o.amp;
    for (const c of crat) {
      const d = Math.hypot(x - c[0], z - c[1]) / c[2];
      if (d < 1) y -= c[3] * (1 - d * d); y += c[3] * 0.55 * Math.exp(-((d - 1) * (d - 1)) / 0.03);
    }
    const r = Math.hypot(x, z);
    if (o.edge === "sea") y -= Math.max(0, r - R + 2) * 0.32;
    else y += Math.pow(Math.max(0, r - R), 1.35) * (o.wall || 0.45);
    for (const f of flat) { const w = smooth(f[2], f[2] * 0.45, Math.hypot(x - f[0], z - f[1])); y = y * (1 - w) + (f[3] || 0) * w; }
    return y;
  };
  const geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const [c0, c1, c2] = o.colors.map((x) => new THREE.Color(x));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = h(x, z); p.setY(i, y);
    const n = fbm(x * 0.21 + 9, z * 0.21 - 3);
    const t = Math.min(1, Math.max(0, (y - o.lo) / (o.hi - o.lo)));
    c.copy(c0).lerp(c1, Math.min(1, t * 1.6)).lerp(c2, Math.max(0, t - 0.55) * 2).multiplyScalar(0.82 + n * 0.36);
    if (o.sand && y < o.sand + 0.25) c.lerp(new THREE.Color(0xe7d39a), smooth(o.sand + 0.25, o.sand - 0.2, y));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const nt = noiseTex().clone(); nt.needsUpdate = true; nt.repeat.set(S / 3, S / 3);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: nt, roughness: 0.95, metalness: 0.02 }));
  m.receiveShadow = true; return { mesh: m, h };
}
function scatterRocks(group, h, o) {
  const solids = [];
  const mat = std(o.color, { roughness: 0.92, flatShading: true });
  for (let i = 0; i < o.n; i++) {
    const a = hash(i, o.seed) * Math.PI * 2, r = 4 + hash(o.seed, i) * (o.R + 14);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if ((o.avoid || []).some((s) => Math.hypot(x - s[0], z - s[1]) < (s[2] || 3.2))) continue;
    const sc = (0.25 + Math.pow(hash(i * 3, o.seed), 2.2) * (o.big || 1.8)) * (r > o.R ? 2.2 : 1);
    const rk = mesh(rockGeo(i + o.seed), mat, { receive: true }); rk.scale.set(sc * (0.8 + hash(i, 2) * 0.5), sc, sc); rk.position.set(x, h(x, z) + sc * 0.15, z); rk.rotation.y = a * 3;
    group.add(rk); if (sc > 0.7 && r < o.R + 1) solids.push({ x, z, r: sc * 0.95 });
  }
  return solids;
}

/* ---------- ground: a floating platform beside a gas giant ---------- */
function platform(o) {
  const g = new THREE.Group(), R = o.R || 15;
  const deckTex = canvasTex(1024, 1024, (c) => {
    c.fillStyle = o.deck || "#3a4660"; c.fillRect(0, 0, 1024, 1024);
    c.strokeStyle = "rgba(255,255,255,.08)"; c.lineWidth = 3;
    for (let i = 0; i <= 16; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 1024); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(1024, i * 64); c.stroke(); }
    c.strokeStyle = o.accent || "#5fe0ff"; c.globalAlpha = 0.55; c.lineWidth = 6;
    for (const r of [180, 330, 470]) { c.beginPath(); c.arc(512, 512, r, 0, Math.PI * 2); c.stroke(); }
    c.globalAlpha = 1;
  });
  const top = mesh(new THREE.CylinderGeometry(R, R, 0.5, 64), [std(0x2a3348, { metalness: 0.7, roughness: 0.35 }), new THREE.MeshStandardMaterial({ map: deckTex, metalness: 0.55, roughness: 0.45 }), std(0x2a3348)], { receive: true });
  top.position.y = -0.25; g.add(top);
  const under = mesh(new THREE.ConeGeometry(R * 0.92, 7, 48, 1, true), std(0x222a3c, { metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide })); under.rotation.x = Math.PI; under.position.y = -4; g.add(under);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09, 8, 96), new THREE.MeshBasicMaterial({ color: o.accentHex || 0x5fe0ff, toneMapped: false })); edge.material.color.multiplyScalar(2); edge.rotation.x = Math.PI / 2; edge.position.y = 0.02; g.add(edge);
  const rail = mesh(new THREE.TorusGeometry(R - 0.3, 0.06, 8, 96), std(0xcfd8e8, { metalness: 0.8, roughness: 0.2 })); rail.rotation.x = Math.PI / 2; rail.position.y = 1.0; g.add(rail);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.3, R - 0.3, 1.0, 96, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.1, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  glass.position.y = 0.5; g.add(glass);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; const p = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), std(0xcfd8e8, { metalness: 0.8 })); p.position.set(Math.cos(a) * (R - 0.3), 0.5, Math.sin(a) * (R - 0.3)); g.add(p); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const th = glow(o.accentHex || 0x5fe0ff, 4, 0.7); th.position.set(Math.cos(a) * R * 0.5, -7.5, Math.sin(a) * R * 0.5); g.add(th); }
  const blocks = [];
  for (const b of o.blocks || []) {
    const bm = mesh(new THREE.CylinderGeometry(b[2], b[2] * 1.05, b[3], 32), std(0x3a4660, { metalness: 0.6, roughness: 0.4 }), { receive: true }); bm.position.set(b[0], b[3] / 2, b[1]); g.add(bm);
    const lm = new THREE.Mesh(new THREE.TorusGeometry(b[2], 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: o.accentHex || 0x5fe0ff, toneMapped: false })); lm.material.color.multiplyScalar(2); lm.rotation.x = Math.PI / 2; lm.position.set(b[0], b[3] + 0.01, b[1]); g.add(lm);
    blocks.push({ x: b[0], z: b[1], r: b[2], top: b[3] });
  }
  const h = (x, z, y = 99) => { let t = 0; for (const b of blocks) if (Math.hypot(x - b.x, z - b.z) < b.r && y >= b.top - 0.45) t = Math.max(t, b.top); return t; };
  return { group: g, h, blocks, R };
}

/* ---------- lights ---------- */
function lights(group, o) {
  const hemi = new THREE.HemisphereLight(o.sky || 0xbfd8ff, o.ground || 0x30261c, o.hemi ?? 0.55); group.add(hemi);
  const d = new THREE.DirectionalLight(o.sun || 0xffffff, o.sunI ?? 2.2);
  d.position.copy(o.dir || new THREE.Vector3(30, 40, 20)); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048); const s = d.shadow.camera; s.left = s.bottom = -28; s.right = s.top = 28; s.near = 1; s.far = 160; d.shadow.bias = -0.0008; d.shadow.normalBias = 0.03;
  group.add(d, d.target); return { hemi, dir: d };
}

/* ======================================================================
   The eight planets. Each returns the world description used by game.js
   ====================================================================== */
const GROUND_SPOTS = { spawn: [0, 15], portal: [7.5, 15.5], scan: [-10, 3], device: [10, 1], terminal: [0, -9] };

function rockyWorld(id, cfg) {
  const group = new THREE.Group(), R = cfg.R || 30;
  const sp = Object.assign({}, GROUND_SPOTS, cfg.spots || {});
  const flat = [[sp.spawn[0], sp.spawn[1], 6], [sp.portal[0], sp.portal[1], 4.5], [sp.scan[0], sp.scan[1], 4], [sp.device[0], sp.device[1], cfg.devR || 5], [sp.terminal[0], sp.terminal[1], 4.5]];
  const T = terrain(Object.assign({ R, flat }, cfg.terrain));
  group.add(T.mesh);
  const avoid = flat.map((f) => [f[0], f[1], f[2] + 1]).concat((cfg.crystals || []).map((c) => [c[0], c[1], 2.2]));
  const solids = scatterRocks(group, T.h, Object.assign({ R, avoid, seed: cfg.terrain.seed }, cfg.rocks));
  return { group, h: T.h, R, solids, spots: sp };
}

export function buildPlanet(id, opts = {}) {
  const hi = opts.quality !== "low";
  let W;
  const t0 = { v: 0 };
  if (id === "mercury") {
    W = rockyWorld(id, {
      terrain: { seed: 3.1, freq: 0.05, amp: 3.2, colors: [0x4f4b47, 0x8a847c, 0xb9b3aa], lo: -2, hi: 3,
        craters: [[-16, -12, 6, 1.4], [18, -16, 7, 1.6], [22, 10, 4, 1], [-22, 12, 5, 1.2], [6, -24, 8, 2], [-6, 26, 5, 1]] },
      rocks: { n: 140, color: 0x8b857d, big: 1.6 },
      crystals: [[-15, -11, 0], [17, -6, 0], [-4, 9, 0]],
    });
    W.secret = [-24, -20]; W.crystals = [[-15, -11], [17, -6], [-4, 9]];
    W.group.add(skyDome(0x000000, 0x05060c, 0x000000)); W.group.add(stars(2600));
    const s = sun(70); s.position.set(-150, 95, -230); W.group.add(s); W.sunObj = s;
    W.L = lights(W.group, { sun: 0xfff3dd, sunI: 3.6, hemi: 0.18, sky: 0x9ab0d8, ground: 0x221d18, dir: new THREE.Vector3(-30, 22, -45) });
    W.gravity = 0.38; W.scanTarget = new THREE.Vector3(-16, 0, -12); W.fog = null; W.exposure = 1.0;
    W.device = lightLab(W);
  } else if (id === "venus") {
    W = rockyWorld(id, {
      terrain: { seed: 7.7, freq: 0.045, amp: 3.6, colors: [0x6d4a22, 0xa8783a, 0xd8ad62], lo: -2, hi: 3.5, craters: [[20, -20, 6, 1]] },
      rocks: { n: 120, color: 0x7a5530, big: 2.2 }, crystals: [[-14, -12], [16, -10], [6, 10]],
    });
    W.secret = [-21, 16]; W.crystals = [[-14, -12], [16, -10], [6, 10]];
    W.group.add(skyDome(0x8a5a1c, 0xe0a24c, 0x6a4618));
    const s = glow(0xffe0a0, 120, 0.55); s.position.set(60, 140, -260); W.group.add(s);
    for (let i = 0; i < 3; i++) {
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshBasicMaterial({ map: cloudTex(0xf4c46c), transparent: true, opacity: 0.35 - i * 0.07, depthWrite: false, fog: false }));
      cl.rotation.x = Math.PI / 2; cl.position.y = 26 + i * 10; cl.userData.speed = 0.006 + i * 0.004; W.group.add(cl); (W.clouds = W.clouds || []).push(cl);
    }
    const volc = mesh(new THREE.ConeGeometry(40, 30, 40), std(0x6d4a22, { flatShading: true, roughness: 1 })); volc.position.set(-60, 8, -95); W.group.add(volc);
    const lava = glow(0xff5a1f, 26, 0.6); lava.position.set(-60, 23, -95); W.group.add(lava);
    W.L = lights(W.group, { sun: 0xffc97a, sunI: 1.6, hemi: 0.75, sky: 0xf0b860, ground: 0x5a3a18, dir: new THREE.Vector3(20, 40, -30) });
    W.fog = new THREE.FogExp2(0xd99a48, 0.022); W.bg = 0xd99a48;
    W.parts = [particles(300, [60, 10, 60], 0xffc070, 0.25, { vel: [0.6, 0.5, 0.2], opacity: 0.6 })];
    W.gravity = 0.9; W.scanTarget = new THREE.Vector3(-60, 10, -95); W.exposure = 1.0;
    W.device = mirrorLab(W);
  } else if (id === "earth") {
    W = rockyWorld(id, {
      R: 26,
      terrain: { seed: 1.3, freq: 0.04, amp: 3.0, colors: [0x3f7a35, 0x5fa84a, 0x8cc36a], lo: -1.5, hi: 2.5, edge: "sea", sand: -0.4 },
      rocks: { n: 50, color: 0x8a8f86, big: 1.2 }, crystals: [[-21, 4], [16, -12], [7, 11]],
    });
    W.secret = [-19, -14]; W.crystals = [[-21, 4], [16, -12], [7, 11]]; W.marks = ["water", "air", "life"];
    W.group.add(skyDome(0x2f7fe6, 0xbfe3ff, 0x9fcfff));
    const s = sun(16); s.position.set(120, 150, -200); W.group.add(s);
    const moon = planet("mercury", 7); moon.position.set(-110, 90, -220); moon.userData.body.material.color.set(0xdedede); W.group.add(moon);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshPhysicalMaterial({ color: 0x1f6fd6, roughness: 0.12, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.93 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -0.9; sea.receiveShadow = true; W.group.add(sea); W.sea = sea;
    for (let i = 0; i < 26; i++) {
      const a = hash(i, 5) * Math.PI * 2, r = 9 + hash(5, i) * 15, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if ([[0, 15], [7.5, 15.5], [-10, 3], [10, 1], [0, -9], [-21, 4], [16, -12], [7, 11]].some((p) => Math.hypot(x - p[0], z - p[1]) < 4.2)) continue;
      const tr = tree(hash(i, 9)); tr.position.set(x, W.h(x, z), z); W.group.add(tr); W.solids.push({ x, z, r: 0.5 });
    }
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshStandardMaterial({ roughness: 0.6 }), 260), mtx = new THREE.Matrix4(), cc = new THREE.Color();
    for (let i = 0; i < 260; i++) { const x = (hash(i, 1) - 0.5) * 50, z = (hash(1, i) - 0.5) * 50; mtx.setPosition(x, W.h(x, z) + 0.12, z); fl.setMatrixAt(i, mtx); fl.setColorAt(i, cc.setHSL([0.0, 0.13, 0.85, 0.95][i % 4], 0.85, 0.62)); }
    W.group.add(fl);
    const mill = windmill(); mill.position.set(19, W.h(19, -15), -15); W.group.add(mill); W.mill = mill; W.solids.push({ x: 19, z: -15, r: 0.6 });
    W.birds = []; for (let i = 0; i < 5; i++) { const b = bird(); W.group.add(b); W.birds.push(b); }
    for (let i = 0; i < 10; i++) { const c = glow(0xffffff, 30 + hash(i, 3) * 30, 0.5); c.material.blending = THREE.NormalBlending; c.position.set((hash(i, 7) - 0.5) * 300, 50 + hash(7, i) * 30, -80 - hash(i, 8) * 160); W.group.add(c); }
    W.L = lights(W.group, { sun: 0xfff6e0, sunI: 2.6, hemi: 0.7, sky: 0xbfe3ff, ground: 0x3f6a2a, dir: new THREE.Vector3(40, 50, -50) });
    W.fog = new THREE.Fog(0xbfe3ff, 60, 260); W.gravity = 1; W.scanTarget = new THREE.Vector3(-30, 0, -10); W.exposure = 1.0;
    W.device = moonModel(W);
  } else if (id === "mars") {
    W = rockyWorld(id, {
      terrain: { seed: 5.5, freq: 0.05, amp: 3.4, colors: [0x7a2e17, 0xb24a26, 0xd27a44], lo: -2, hi: 3,
        craters: [[-18, -14, 6, 1.5], [21, -18, 5, 1.2], [-23, 14, 6, 1.3], [24, 12, 4, 1]] },
      rocks: { n: 150, color: 0x8c3a1e, big: 1.8 },
      devR: 7, spots: { device: [9, 2] }, crystals: [[-17, -13], [20, -8], [-6, 10]],
    });
    W.secret = [-25, -6]; W.crystals = [[-17, -13], [20, -8], [-6, 10]];
    W.group.add(skyDome(0xb98a63, 0xe3b48a, 0x7a3a1e));
    const s = sun(9, 0xfff0e0); s.position.set(-100, 120, -220); W.group.add(s);
    const oly = mesh(new THREE.ConeGeometry(110, 26, 64), std(0x9a4224, { flatShading: true, roughness: 1 })); oly.position.set(70, 2, -170); W.group.add(oly);
    for (let i = 0; i < 5; i++) { const m = mesh(new THREE.ConeGeometry(30 + i * 6, 18 + i * 3, 9), std(0x8c3a1e, { flatShading: true, roughness: 1 })); m.position.set(-120 + i * 55, 2, -120 - (i % 2) * 40); W.group.add(m); }
    const ph = planet("mercury", 2.2); ph.userData.body.material.color.set(0x9a8070); ph.position.set(80, 110, -200); W.group.add(ph);
    W.L = lights(W.group, { sun: 0xffe6cc, sunI: 2.4, hemi: 0.5, sky: 0xe3b48a, ground: 0x5a2010, dir: new THREE.Vector3(-35, 40, -40) });
    W.fog = new THREE.Fog(0xd9a27a, 50, 230); W.parts = [particles(260, [60, 8, 60], 0xd99060, 0.18, { vel: [1.4, 0.05, 0.4], opacity: 0.5, add: false })];
    W.gravity = 0.38; W.scanTarget = new THREE.Vector3(70, 14, -170); W.exposure = 1.0;
    W.device = roverDevice(W);
  } else {
    // gas giants: a floating exploration platform
    const cfg = {
      jupiter: { deck: "#3b3530", accent: "#ffb36b", accentHex: 0xffb36b, R: 15, blocks: [[-7, -9, 1.6, 0.9]] },
      saturn: { deck: "#3a3f52", accent: "#ffe08a", accentHex: 0xffe08a, R: 15, blocks: [[-8, -8, 1.5, 0.9], [9, -9, 1.4, 1.7], [-10, 6, 1.3, 1.1]] },
      uranus: { deck: "#3c5560", accent: "#9ff5ff", accentHex: 0x9ff5ff, R: 15, blocks: [[8, -9, 1.6, 1.0]] },
      neptune: { deck: "#28335a", accent: "#7fa8ff", accentHex: 0x7fa8ff, R: 15, blocks: [[-9, -7, 1.5, 1.0]] },
    }[id];
    const P = platform(cfg);
    W = { group: new THREE.Group(), R: P.R, solids: [], spots: { spawn: [0, 10.5], portal: [7, 8.5], scan: [-8.5, 1.5], device: [8, 2], terminal: [0, -9.5] }, h: P.h };
    W.group.add(P.group); W.platform = true; W.blocks = P.blocks;
    W.group.add(stars(3200));
    const big = { jupiter: [150, [-150, 60, -330]], saturn: [95, [160, 40, -300]], uranus: [80, [-140, 50, -260]], neptune: [85, [130, 70, -270]] }[id];
    const pl = planet(id, big[0], { atmo: { jupiter: 0xffd9a0, saturn: 0xfff0c0, uranus: 0x9ff5ff, neptune: 0x6f9bff }[id] });
    pl.position.set(...big[1]); W.group.add(pl); W.big = pl;
    if (id === "saturn") { pl.rotation.z = 0.35; pl.rotation.x = 0.25; }
    if (id === "uranus") { pl.rotation.z = 1.71; }
    if (id === "neptune") { pl.rotation.z = 0.5; }
    const s = sun(id === "jupiter" ? 7 : id === "saturn" ? 5 : 3); s.position.set(260, 120, 200); W.group.add(s);
    W.L = lights(W.group, { sun: 0xfff1dd, sunI: 2.4, hemi: 0.5, sky: { jupiter: 0xffd9a0, saturn: 0xffeec0, uranus: 0xbff8ff, neptune: 0x9fb8ff }[id], ground: 0x1a1f2e, dir: new THREE.Vector3(40, 30, 30) });
    W.gravity = 1; W.scanTarget = pl.position.clone(); W.exposure = 1.0;
    if (id === "jupiter") {
      W.crystals = [[-7, -9, 0.9], [11, -5], [-11, 5]]; W.secret = [12, 8];
      for (const [r, p] of [[3, [-60, 90, -200]], [2.5, [-230, 30, -240]], [4, [-40, 20, -260]]]) { const mo = planet("mercury", r); mo.userData.body.material.color.set(0xe8d8a0); mo.position.set(...p); W.group.add(mo); }
      W.device = telescope(W);
    } else if (id === "saturn") {
      W.crystals = [[-8, -8, 0.9], [9, -9, 1.7], [-10, 6, 1.1]]; W.secret = [11, 7];
      const n = hi ? 700 : 300, im = new THREE.InstancedMesh(rockGeo(4, 0), std(0xdde6ee, { roughness: 0.7, flatShading: true }), n), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), e = new THREE.Euler();
      const data = [];
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 45, y = -3 + (Math.random() - 0.5) * 3; const s2 = 0.08 + Math.pow(Math.random(), 3) * 1.6; data.push([a, r, y, s2, Math.random() * 6]); }
      W.ringRocks = { im, data, mt, q, sc, ps, e }; W.group.add(im);
      W.device = radar(W);
    } else if (id === "uranus") {
      W.crystals = [[8, -9, 1.0], [-11, -5], [-9, 8]]; W.secret = [12, 6];
      W.parts = [particles(500, [40, 14, 40], 0xe8fbff, 0.12, { vel: [0.2, -0.6, 0.1], opacity: 0.9, y0: -1 })];
      W.device = orbitRace(W);
    } else {
      W.crystals = [[-9, -7, 1.0], [11, -6], [-11, 6]]; W.secret = [10, 9];
      W.parts = [particles(420, [60, 10, 40], 0x9fc4ff, 0.14, { vel: [9, 0, 0.4], opacity: 0.7, y0: -1 })];
      const tri = planet("mercury", 4); tri.userData.body.material.color.set(0xd8c8c8); tri.position.set(40, 50, -160); W.group.add(tri);
      W.device = navSwitch(W);
    }
  }
  W.id = id;
  W.update = (dt, t) => {
    t0.v = t;
    (W.parts || []).forEach((p) => p.userData.tick(dt));
    (W.clouds || []).forEach((c) => { c.material.map.offset.x += c.userData.speed * dt; });
    if (W.big) W.big.userData.body.rotation.y += dt * 0.02;
    if (W.mill) W.mill.userData.rotor.rotation.z += dt * 1.6;
    if (W.birds) W.birds.forEach((b, i) => { const a = t * 0.25 + i * 1.3; b.position.set(Math.cos(a) * (30 + i * 4), 18 + i * 2 + Math.sin(t + i) * 1.5, Math.sin(a) * (30 + i * 4) - 10); b.rotation.y = -a; b.userData.w.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * Math.sin(t * 8 + i) * 0.5; }); });
    if (W.sea) W.sea.position.y = -0.9 + Math.sin(t * 0.8) * 0.06;
    if (W.ringRocks) { const R2 = W.ringRocks; R2.data.forEach((d, i) => { const a = d[0] + t * 0.02 * (30 / d[1]); R2.ps.set(Math.cos(a) * d[1], d[2], Math.sin(a) * d[1]); R2.e.set(d[4] + t * 0.2, d[4], 0); R2.q.setFromEuler(R2.e); R2.sc.setScalar(d[3]); R2.mt.compose(R2.ps, R2.q, R2.sc); R2.im.setMatrixAt(i, R2.mt); }); R2.im.instanceMatrix.needsUpdate = true; }
    if (W.device && W.device.tick) W.device.tick(dt, t);
  };
  return W;
}

function cloudTex(hex) {
  const c = new THREE.Color(hex);
  const t = canvasTex(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) { const x = Math.random() * 512, y = Math.random() * 512, r = 30 + Math.random() * 90; const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},.5)`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t;
}
function tree(k) {
  const g = new THREE.Group();
  const tr = mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 7), std(0x7a4a26, { roughness: 0.9 })); tr.position.y = 0.8; g.add(tr);
  const leaf = std(k > 0.5 ? 0x3f9a3a : 0x2f8a46, { roughness: 0.8, flatShading: true });
  for (let i = 0; i < 3; i++) { const l = mesh(new THREE.IcosahedronGeometry(1.1 - i * 0.22, 0), leaf); l.position.y = 2 + i * 0.75; l.rotation.y = i; g.add(l); }
  g.scale.setScalar(0.85 + k * 0.6); return g;
}
function windmill() {
  const g = new THREE.Group(), w = std(0xf4f6fb, { roughness: 0.4, metalness: 0.2 });
  const tw = mesh(new THREE.CylinderGeometry(0.18, 0.35, 8, 12), w); tw.position.y = 4; g.add(tw);
  const hub = mesh(new THREE.SphereGeometry(0.35, 12, 8), w); hub.position.set(0, 8, 0.3); g.add(hub);
  const rotor = new THREE.Group(); rotor.position.set(0, 8, 0.45); g.add(rotor);
  for (let i = 0; i < 3; i++) { const b = mesh(new THREE.BoxGeometry(0.3, 3.4, 0.08), w); b.position.y = 1.7; const p = new THREE.Group(); p.rotation.z = i * Math.PI * 2 / 3; p.add(b); rotor.add(p); }
  g.userData.rotor = rotor; return g;
}
function bird() {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x223344, side: THREE.DoubleSide });
  const w = [1, -1].map((s) => { const p = new THREE.Group(); const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.25), m); sh.position.x = 0.45 * s; p.add(sh); g.add(p); return p; });
  g.userData.w = w; return g;
}

/* ======================================================================
   The devices: each teaches the path-1 skill of its mission.
   run() plays it and resolves when the pupil has seen the result.
   ====================================================================== */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function devBase(W, label) {
  const g = new THREE.Group(); const [x, z] = W.spots.device; g.position.set(x, W.h(x, z), z); W.group.add(g);
  const lab = holo(label, { scale: 2.4 }); lab.position.y = 3.4; g.add(lab); return g;
}
function lightLab(W) {
  const g = devBase(W, "مختبر الضوء");
  const table = mesh(new RoundedBoxGeometry(5.6, 0.9, 1.6, 3, 0.15), std(0x2a3348, { metalness: 0.5, roughness: 0.4 }), { receive: true }); table.position.y = 0.45; g.add(table);
  const items = [];
  const add = (obj, x, glows) => { obj.position.set(x, 1.3, 0); g.add(obj); items.push({ obj, glows }); };
  const sunM = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ map: tex("sun.jpg"), toneMapped: false })); sunM.material.color.setRGB(2, 1.7, 1.2);
  const sg = new THREE.Group(); sg.add(sunM, glow(0xffd27a, 2, 0.8)); add(sg, -2.3, true);
  const starS = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.14 : 0.34, a = Math.PI / 2 + i * Math.PI / 5; starS[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  const stM = new THREE.Mesh(new THREE.ExtrudeGeometry(starS, { depth: 0.1, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: 0xffe066, toneMapped: false })); stM.material.color.multiplyScalar(2);
  const stg = new THREE.Group(); stg.add(stM, glow(0xfff0a0, 1.6, 0.7)); add(stg, -1.4, true);
  const lamp = new THREE.Group(); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3b0, toneMapped: false })); bulb.material.color.multiplyScalar(2.2); bulb.position.y = 0.12;
  const lb = mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.25, 12), std(0x9aa3b5, { metalness: 0.8 })); lb.position.y = -0.12; lamp.add(bulb, lb, glow(0xfff0b0, 1.4, 0.6)); add(lamp, -0.5, true);
  const refl = [];
  const moonM = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshStandardMaterial({ map: tex("mercury.jpg"), color: 0xdddddd, emissive: 0xffffff, emissiveMap: tex("mercury.jpg"), emissiveIntensity: 0.55 })); add(moonM, 0.5, false); refl.push(moonM);
  const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ color: 0xcfe8ff, metalness: 1, roughness: 0.05, emissive: 0xcfe8ff, emissiveIntensity: 0.6 })); add(mir, 1.4, false); refl.push(mir);
  const frame = mesh(new THREE.BoxGeometry(0.6, 0.8, 0.04), std(0x8a6a3a)); frame.position.set(1.4, 1.3, -0.03); g.add(frame);
  const earthM = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshStandardMaterial({ map: tex("earth.jpg"), emissive: 0xffffff, emissiveMap: tex("earth.jpg"), emissiveIntensity: 0.55 })); add(earthM, 2.3, false); refl.push(earthM);
  const lever = new THREE.Group(); lever.position.set(0, 0.9, 0.85); g.add(lever);
  const stick = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), std(0xcfd8e8, { metalness: 0.8 })); stick.position.y = 0.35; lever.add(stick);
  const knob = mesh(new THREE.SphereGeometry(0.12, 12, 8), std(0xff4d4d, { emissive: 0xff2020, emissiveIntensity: 0.6 })); knob.position.y = 0.72; lever.add(knob);
  lever.rotation.x = -0.5;
  const tags = [];
  return {
    group: g, label: "أطفئ الشمس",
    async run() {
      for (let k = 0; k <= 20; k++) { lever.rotation.x = -0.5 + k / 20; await wait(18); }
      W.L.dir.intensity *= 0.15; W.L.hemi.intensity *= 0.4; if (W.sunObj) W.sunObj.visible = false;
      for (let k = 0; k <= 30; k++) { refl.forEach((m) => { m.material.emissiveIntensity = 0.55 * (1 - k / 30); m.material.color.setScalar(0.85 - 0.75 * k / 30); }); await wait(25); }
      items.forEach((it, i) => { const tg = holo(it.glows ? "يضيء بنفسه" : "يعكس الضوء", { scale: 1.1, color: it.glows ? "#ffe066" : "#9fb4d8" }); tg.position.set(it.obj.position.x, 2.05, 0); g.add(tg); tags.push(tg); });
      await wait(4500);
      W.L.dir.intensity /= 0.15; W.L.hemi.intensity /= 0.4; if (W.sunObj) W.sunObj.visible = true;
      refl.forEach((m) => { m.material.emissiveIntensity = 0.55; m.material.color.setScalar(0.85); });
      for (let k = 0; k <= 20; k++) { lever.rotation.x = 0.5 - k / 20; await wait(18); }
    },
    tick(dt, t) { items.forEach((it, i) => { it.obj.rotation.y = t * 0.6 + i; }); },
  };
}
function beamMesh(len, color = 0xfff0b0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.material.color.multiplyScalar(2.5); m.geometry.translate(0, len / 2, 0); m.rotation.x = Math.PI / 2; return m;
}
function mirrorLab(W) {
  const g = devBase(W, "مرآة الضوء");
  const lampP = mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.4, 16), std(0x2a3348, { metalness: 0.6 })); lampP.position.set(-2.4, 0.7, 1.4); g.add(lampP);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe9a0, toneMapped: false })); head.material.color.multiplyScalar(2); head.position.set(-2.4, 1.5, 1.4); const hg = glow(0xffe0a0, 2.2, 0.7); hg.position.set(-2.4, 1.5, 1.4); g.add(head, hg);
  const mpiv = new THREE.Group(); mpiv.position.set(0.6, 1.5, 1.4); g.add(mpiv);
  const mir = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), new THREE.MeshStandardMaterial({ color: 0xdff2ff, metalness: 1, roughness: 0.04, side: THREE.DoubleSide, emissive: 0x334455 })); mpiv.add(mir);
  const mf = mesh(new THREE.BoxGeometry(1.25, 1.45, 0.06), std(0x8a6a3a)); mf.position.z = -0.05; mpiv.add(mf);
  const mstand = mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.5, 8), std(0x9aa3b5, { metalness: 0.8 })); mstand.position.set(0.6, 0.75, 1.4); g.add(mstand);
  mpiv.rotation.y = Math.PI / 2;
  const panel = mesh(new RoundedBoxGeometry(1.6, 1.2, 0.15, 2, 0.05), std(0x14182a, { emissive: 0x000000 })); panel.position.set(0.6, 1.5, -2.2); g.add(panel);
  const b1 = beamMesh(3.0); b1.position.set(-2.4, 1.5, 1.4); b1.rotation.set(0, Math.PI / 2, 0); b1.rotation.order = "YXZ"; b1.rotation.x = Math.PI / 2; g.add(b1);
  const b2 = beamMesh(3.6); b2.position.set(0.6, 1.5, 1.4); b2.rotation.order = "YXZ"; b2.rotation.set(Math.PI / 2, Math.PI, 0); b2.visible = false; g.add(b2);
  return {
    group: g, label: "أدر المرآة",
    async run() {
      for (let k = 0; k <= 30; k++) { mpiv.rotation.y = Math.PI / 2 - (Math.PI / 4) * k / 30 + Math.PI / 2 * 0; await wait(20); }
      b2.visible = true;
      for (let k = 0; k <= 20; k++) { panel.material.emissive.setRGB(1.1 * k / 20, 0.85 * k / 20, 0.4 * k / 20); await wait(25); }
      const tg = holo("المرآة عكست الضوء", { scale: 1.8, color: "#ffe066" }); tg.position.set(0.6, 2.7, -2.2); g.add(tg);
      await wait(3500);
    },
  };
}
function moonModel(W) {
  const g = devBase(W, "نموذج القمر");
  const ped = mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.1, 24), std(0xdfe6f2, { metalness: 0.3 })); ped.position.y = 0.55; g.add(ped);
  const e = new THREE.Mesh(new THREE.SphereGeometry(0.7, 40, 28), new THREE.MeshStandardMaterial({ map: tex("earth.jpg"), roughness: 0.8 })); e.position.y = 1.9; e.castShadow = true; g.add(e);
  const arm = new THREE.Group(); arm.position.y = 1.9; g.add(arm);
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshStandardMaterial({ map: tex("mercury.jpg"), color: 0xdddddd })); m.position.x = 2.1; m.castShadow = true; arm.add(m);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.02, 6, 80), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0, toneMapped: false })); orbit.rotation.x = Math.PI / 2; orbit.position.y = 1.9; g.add(orbit);
  let spin = 0.1;
  return {
    group: g, label: "شغّل النموذج",
    async run() { spin = 1.3; for (let k = 0; k <= 20; k++) { orbit.material.opacity = 0.8 * k / 20; await wait(30); } const tg = holo("القمر يدور حول الأرض", { scale: 2, color: "#bff3ff" }); tg.position.y = 3.0; g.add(tg); await wait(5000); spin = 0.35; },
    tick(dt) { arm.rotation.y += dt * spin; e.rotation.y += dt * 0.3; },
  };
}
function roverDevice(W) {
  const g = devBase(W, "مركبة الاستكشاف");
  const rv = new THREE.Group(); g.add(rv); rv.position.set(-2.5, 0, 0);
  const body = mesh(new RoundedBoxGeometry(1.6, 0.5, 1.1, 3, 0.1), std(0xe8e8e0, { metalness: 0.4, roughness: 0.4 })); body.position.y = 0.75; rv.add(body);
  const sol = mesh(new THREE.BoxGeometry(1.9, 0.05, 1.3), std(0x1a2a6a, { metalness: 0.8, roughness: 0.2 })); sol.position.y = 1.03; rv.add(sol);
  const mast = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), std(0xcfcfcf)); mast.position.set(0.5, 1.45, 0.3); rv.add(mast);
  const cam = mesh(new RoundedBoxGeometry(0.3, 0.18, 0.18, 2, 0.04), std(0xe8e8e0)); cam.position.set(0.5, 1.88, 0.3); rv.add(cam);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x66e0ff, toneMapped: false })); eye.position.set(0.66, 1.88, 0.3); rv.add(eye);
  const wheels = [];
  for (const x of [-0.6, 0, 0.6]) for (const z of [-0.65, 0.65]) { const w = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 16), std(0x333333, { roughness: 0.9 })); w.rotation.x = Math.PI / 2; w.position.set(x, 0.24, z); rv.add(w); wheels.push(w); }
  const plate = new THREE.Group(); plate.position.set(3.2, 0, 0); plate.visible = false; g.add(plate);
  const cal = holo("يوم ← شهر ← سنة", { scale: 2.6, color: "#ffd27a", sub: "سنة المريخ ≈ سنتان من سنواتنا" }); cal.position.y = 2.3; plate.add(cal);
  const st = mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), std(0x9aa3b5)); st.position.y = 0.6; plate.add(st);
  return {
    group: g, label: "أرسل المركبة",
    async run() {
      for (let k = 0; k <= 70; k++) { rv.position.x = -2.5 + 4.2 * k / 70; wheels.forEach((w) => { w.rotation.y += 0.25; }); await wait(30); }
      plate.visible = true; await wait(4200);
    },
  };
}
function telescope(W) {
  const g = devBase(W, "تلسكوب الأرض");
  const leg = (a) => { const l = mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 6), std(0x9aa3b5, { metalness: 0.8 })); l.position.set(Math.cos(a) * 0.35, 0.7, Math.sin(a) * 0.35); l.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); g.add(l); };
  [0, 2.1, 4.2].forEach(leg);
  const tube = mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.6, 20), std(0xf2f4fa, { metalness: 0.3, roughness: 0.3 })); tube.position.set(-0.2, 1.65, 0); tube.rotation.z = 1.0; g.add(tube);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x5fd0ff, toneMapped: false })); lens.position.set(-0.88, 2.07, 0); lens.rotation.y = -Math.PI / 2; lens.rotation.x = -0.55; g.add(lens);
  const cv = document.createElement("canvas"); cv.width = 768; cv.height = 432; const cx = cv.getContext("2d");
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.9), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false, transparent: true, opacity: 0 })); screen.position.set(1.5, 2.4, -0.4); screen.rotation.y = -0.35; g.add(screen);
  const jup = new Image(); jup.src = "tex/jupiter.jpg";
  const starsXY = Array.from({ length: 90 }, () => [Math.random() * 768, Math.random() * 300]);
  const draw = (z) => {
    const sk = cx.createLinearGradient(0, 0, 0, 432); sk.addColorStop(0, "#020616"); sk.addColorStop(1, "#14203f"); cx.fillStyle = sk; cx.fillRect(0, 0, 768, 432);
    cx.fillStyle = "#fff"; starsXY.forEach(([x, y]) => cx.fillRect(x, y, 2, 2));
    const r = 3 + z * 150; cx.save(); cx.beginPath(); cx.arc(470, 150, r, 0, Math.PI * 2); cx.clip();
    if (jup.complete && jup.naturalWidth) cx.drawImage(jup, 470 - r * 2, 150 - r, r * 4, r * 2); else { cx.fillStyle = "#e8c090"; cx.fill(); }
    cx.restore(); if (z < 0.1) { cx.fillStyle = "rgba(255,240,200,.5)"; cx.beginPath(); cx.arc(470, 150, 9, 0, Math.PI * 2); cx.fill(); }
    cx.fillStyle = "#0b1020"; cx.beginPath(); cx.moveTo(0, 432); cx.lineTo(0, 360); for (let x = 0; x <= 768; x += 32) cx.lineTo(x, 350 + Math.sin(x * 0.03) * 14); cx.lineTo(768, 432); cx.fill();
    cx.direction = "rtl"; cx.textAlign = "center"; cx.fillStyle = "#ffe8a0"; cx.font = "700 34px " + FONT;
    cx.fillText(z < 0.1 ? "هكذا يبدو المشتري من الأرض: نقطة صغيرة" : "وهذا حجمه الحقيقي حين نقترب!", 384, 410);
    tx.needsUpdate = true;
  };
  draw(0);
  return {
    group: g, label: "انظر من الأرض",
    async run() {
      for (let k = 0; k <= 15; k++) { screen.material.opacity = k / 15; await wait(25); }
      draw(0); await wait(3200);
      for (let k = 0; k <= 50; k++) { draw(Math.pow(k / 50, 2)); await wait(30); }
      await wait(2800);
    },
  };
}
function radar(W) {
  const g = devBase(W, "رادار المسابير");
  const base = mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 16), std(0x3a4660, { metalness: 0.6 })); base.position.y = 0.45; g.add(base);
  const dish = new THREE.Group(); dish.position.y = 1.3; g.add(dish);
  const d = mesh(new THREE.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, 1.1), std(0xeef2fa, { side: THREE.DoubleSide, metalness: 0.5, roughness: 0.3 })); d.rotation.x = -1.2; dish.add(d);
  const probes = [];
  const out = new THREE.Vector3(1, 0, -0.4).normalize();
  ["أ", "ب", "ج"].forEach((n, i) => {
    const p = new THREE.Group(); const dist = [4, 9, 15][i];
    p.position.copy(out).multiplyScalar(dist).add(new THREE.Vector3(0, 2.5 + i * 0.4, 0));
    const b = mesh(new RoundedBoxGeometry(0.6, 0.4, 0.6, 2, 0.08), std(0xdfe6f2, { metalness: 0.5 })); p.add(b);
    const pan = mesh(new THREE.BoxGeometry(1.6, 0.04, 0.4), std(0x1a2a6a, { metalness: 0.8 })); p.add(pan);
    const lt = glow(0x66e0ff, 1.4, 0); p.add(lt); p.userData.lt = lt;
    const tg = holo("مسبار " + n + ": " + ["خطوة", "3 خطوات", "5 خطوات"][i], { scale: 1.6 }); tg.position.y = 0.9; tg.visible = false; p.add(tg); p.userData.tg = tg;
    g.add(p); probes.push(p);
  });
  let sweep = 0.3;
  return {
    group: g, label: "شغّل الرادار",
    async run() { sweep = 3; for (const p of probes) { await wait(900); p.userData.lt.material.opacity = 0.95; p.userData.tg.visible = true; } await wait(3500); sweep = 0.3; },
    tick(dt, t) { dish.rotation.y += dt * sweep; probes.forEach((p, i) => { p.position.y = 2.5 + i * 0.4 + Math.sin(t + i) * 0.15; p.rotation.y = t * 0.3; }); },
  };
}
function orbitRace(W) {
  const g = devBase(W, "سباق المدارات");
  const mk = (r, color) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 96), new THREE.MeshBasicMaterial({ color, toneMapped: false })); t.material.color.multiplyScalar(1.8); t.rotation.x = Math.PI / 2; t.position.y = 0.08; g.add(t); };
  mk(1.3, 0xffd27a); mk(3.0, 0x7fe3ff);
  const c = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe9a0, toneMapped: false })); c.material.color.multiplyScalar(2.4); c.position.y = 0.4; const cg = glow(0xffd27a, 2, 0.7); cg.position.set(0, 0.4, 0); g.add(c, cg);
  const ball = (color) => { const b = new THREE.Group(); b.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false })), glow(color, 1.2, 0.9)); b.position.y = 0.25; g.add(b); return b; };
  const s = ball(0xffd27a), b = ball(0x7fe3ff);
  const place = (o, r, d) => { const a = d / r; o.position.set(Math.sin(a) * r, 0.25, Math.cos(a) * r); };
  place(s, 1.3, 0); place(b, 3.0, 0);
  return {
    group: g, label: "ابدأ السباق",
    async run() {
      const v = 3.2, L1 = 2 * Math.PI * 1.3, L2 = 2 * Math.PI * 3.0; let d = 0, done1 = false;
      while (d < L2) { d = Math.min(L2, d + v * 0.03); place(s, 1.3, Math.min(d, L1)); place(b, 3.0, d);
        if (!done1 && d >= L1) { done1 = true; const tg = holo("المسار الصغير انتهى أولًا!", { scale: 2, color: "#ffd27a" }); tg.position.set(0, 2.2, 0); g.add(tg); }
        await wait(30); }
      const tg2 = holo("المسار الكبير أطول", { scale: 2, color: "#7fe3ff" }); tg2.position.set(0, 2.9, 0); g.add(tg2); await wait(3000);
    },
  };
}
function navSwitch(W) {
  const g = devBase(W, "مفتاح الملاحة");
  const con = mesh(new RoundedBoxGeometry(2.4, 1.0, 1.2, 3, 0.15), std(0x2a3348, { metalness: 0.6 })); con.position.y = 0.5; g.add(con);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 24), new THREE.MeshBasicMaterial({ color: 0xff5a5a, toneMapped: false })); btn.position.set(0, 1.06, 0.2); g.add(btn);
  const hol = new THREE.Group(); hol.position.y = 2.2; hol.visible = false; g.add(hol);
  for (let i = 0; i < 8; i++) { const r = 0.35 + i * 0.16; const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 64), new THREE.MeshBasicMaterial({ color: 0x7fa8ff, toneMapped: false, transparent: true, opacity: 0.6 })); t.rotation.x = Math.PI / 2; hol.add(t);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x55607a })); p.position.set(r, 0, 0); p.userData.a = i; hol.add(p); }
  return {
    group: g, label: "شغّل الملاحة",
    async run() { btn.material.color.setRGB(0.3, 2.2, 0.6); hol.visible = true; for (let k = 0; k <= 20; k++) { hol.scale.setScalar(k / 20); await wait(25); } await wait(3800); },
    tick(dt, t) { hol.rotation.y = t * 0.3; },
  };
}

/* ======================================================================
   The ship deck (hub) and the menu scene
   ====================================================================== */
export function buildHub(opts = {}) {
  const W = { group: new THREE.Group(), R: 17, solids: [], gravity: 1, id: "hub" };
  const P = platform({ deck: "#2e3a56", accent: "#5fe0ff", accentHex: 0x5fe0ff, R: 17 });
  W.group.add(P.group); W.h = P.h; W.platform = true;
  W.group.add(stars(3400));
  const s = sun(26); s.position.set(-300, 90, -320); W.group.add(s);
  const earth = planet("earth", 70, { atmo: 0x6fb4ff }); earth.position.set(150, -70, -200); W.group.add(earth); W.big = earth;
  const sh = ship(); sh.position.set(24, 1, 4); sh.rotation.y = -0.6; sh.scale.setScalar(0.9); W.group.add(sh); W.ship = sh;
  W.L = lights(W.group, { sun: 0xfff1dd, sunI: 2.2, hemi: 0.6, sky: 0xbfd8ff, ground: 0x1a1f2e, dir: new THREE.Vector3(-30, 35, -25) });
  // the holographic map of the solar system (planets light up as they are restored)
  const map = new THREE.Group(); map.position.set(0, 0, -1); W.group.add(map);
  const tb = mesh(new THREE.CylinderGeometry(2.6, 3, 1, 48), std(0x26324d, { metalness: 0.7, roughness: 0.3 }), { receive: true }); tb.position.y = 0.5; map.add(tb);
  const tl = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, toneMapped: false })); tl.material.color.multiplyScalar(2); tl.rotation.x = Math.PI / 2; tl.position.y = 1.01; map.add(tl);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 2.2, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 2.1; map.add(beam);
  const sys = new THREE.Group(); sys.position.y = 2.1; map.add(sys);
  const sn = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshBasicMaterial({ map: tex("sun.jpg"), toneMapped: false })); sn.material.color.setRGB(2, 1.7, 1.2); sys.add(sn, glow(0xffc864, 1.4, 0.8));
  W.mapPlanets = PLANETS.map((id, i) => {
    const r = 0.45 + i * 0.25;
    const orb = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 96), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, transparent: true, opacity: 0.35, toneMapped: false })); orb.rotation.x = Math.PI / 2; sys.add(orb);
    const pv = new THREE.Group(); sys.add(pv);
    const pm = new THREE.Mesh(new THREE.SphereGeometry([0.05, 0.07, 0.075, 0.06, 0.16, 0.13, 0.1, 0.1][i], 20, 14), new THREE.MeshStandardMaterial({ map: tex(id + ".jpg"), emissive: 0xffffff, emissiveMap: tex(id + ".jpg"), emissiveIntensity: 0.5 }));
    pm.position.x = r; pv.add(pm); pv.rotation.y = i * 1.7;
    return { id, pv, pm, orb, sp: 0.5 / Math.pow(i + 1, 0.9) };
  });
  W.setRestored = (done) => W.mapPlanets.forEach((p, i) => {
    const on = !!done[i]; p.pm.material.color.setScalar(on ? 1 : 0.15); p.pm.material.emissiveIntensity = on ? 0.55 : 0.0; p.orb.material.opacity = on ? 0.55 : 0.12;
    p.orb.material.color.setHex(on ? 0x7fe3ff : 0x445066);
  });
  W.mapFlicker = 0;
  const mapLab = holo("خريطة النظام الشمسي", { scale: 3.4 }); mapLab.position.set(0, 4.1, -1); W.group.add(mapLab);
  W.solids.push({ x: 0, z: -1, r: 3.1 });
  W.spots = { spawn: [0, 9], portal: [0, -12.5], lab: [-11, 2], badges: [11, 2], pedestal: [-11, -4] };
  // lab console + pedestal for the scanner game
  const lab = terminal(0xb58cff); lab.position.set(-11, 0, 2); lab.rotation.y = Math.PI / 2; W.group.add(lab);
  const ll = holo("مختبر المعرفة", { scale: 2.6, color: "#d6c2ff" }); ll.position.set(-11, 3.3, 2); W.group.add(ll);
  const ped = mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.0, 32), std(0x26324d, { metalness: 0.7 })); ped.position.set(-11, 0.5, -4); W.group.add(ped);
  W.pedTop = new THREE.Vector3(-11, 2.3, -4);
  const bd = new THREE.Group(); bd.position.set(11.5, 0, 2); W.group.add(bd);
  const board = mesh(new RoundedBoxGeometry(0.4, 2.6, 4, 3, 0.12), std(0x26324d, { metalness: 0.6 })); board.position.y = 1.9; bd.add(board);
  const bscr = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.1), new THREE.MeshBasicMaterial({ map: canvasTex(700, 420, (c) => {
    c.fillStyle = "#08132b"; c.fillRect(0, 0, 700, 420); c.strokeStyle = "#ffd23f"; c.lineWidth = 8; c.strokeRect(8, 8, 684, 404);
    c.direction = "rtl"; c.textAlign = "center"; c.fillStyle = "#ffd23f"; c.font = "800 70px " + FONT; c.fillText("الإنجازات", 350, 120);
    c.font = "90px serif"; c.fillText("🏅 ⭐ 🚀", 350, 290);
  }), toneMapped: false })); bscr.position.set(-0.22, 1.9, 0); bscr.rotation.y = -Math.PI / 2; bd.add(bscr);
  W.solids.push({ x: -11, z: 2, r: 1.0 }, { x: -11, z: -4, r: 1.1 }, { x: 11.5, z: 2, r: 0.6 }, { x: 11.5, z: 0.5, r: 0.6 }, { x: 11.5, z: 3.5, r: 0.6 });
  W.scanTarget = new THREE.Vector3(0, 2, -1);
  W.update = (dt, t) => {
    earth.userData.body.rotation.y += dt * 0.03; sh.userData.tick(t);
    W.mapPlanets.forEach((p) => { p.pv.rotation.y += dt * p.sp; });
    sys.rotation.y += dt * 0.05;
    if (W.mapFlicker > 0) { W.mapFlicker -= dt; sys.visible = Math.random() > 0.35; beam.material.opacity = Math.random() * 0.1; } else { sys.visible = true; beam.material.opacity = 0.07; }
  };
  return W;
}

export function buildMenu() {
  const W = { group: new THREE.Group(), id: "menu" };
  W.group.add(stars(4000, 700));
  const neb = canvasTex(512, 512, (g) => { for (let i = 0; i < 40; i++) { const x = 256 + (Math.random() - 0.5) * 300, y = 256 + (Math.random() - 0.5) * 200, r = 60 + Math.random() * 140; const gr = g.createRadialGradient(x, y, 0, x, y, r); const h = [260, 200, 300, 220][i % 4]; gr.addColorStop(0, `hsla(${h},80%,60%,.12)`); gr.addColorStop(1, "hsla(0,0%,0%,0)"); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); } });
  for (const [x, y, z, s] of [[-300, 80, -500, 700], [350, -40, -520, 600]]) { const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: neb, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 })); n.position.set(x, y, z); n.scale.setScalar(s); W.group.add(n); }
  const sn = sun(60); sn.position.set(-260, 40, -330); W.group.add(sn);
  W.planets = PLANETS.map((id, i) => {
    const r = [2.2, 3.4, 3.6, 2.8, 12, 10, 6.5, 6.3][i];
    const p = planet(id, r); const a = -0.9 + i * 0.26, d = 90 + i * 26;
    p.position.set(-260 + Math.cos(a) * d * 1.9, 40 - i * 6 + Math.sin(a) * 30, -330 + Math.sin(a + 1.5) * d * 0.9 + i * 30);
    if (id === "saturn") p.rotation.x = 0.4; if (id === "uranus") p.rotation.z = 1.7;
    W.group.add(p); return p;
  });
  const earth = planet("earth", 40, { atmo: 0x6fb4ff }); earth.position.set(70, -36, -60); W.group.add(earth); W.earth = earth;
  const deck = mesh(new THREE.CylinderGeometry(9, 9.5, 0.8, 48), std(0x2e3a56, { metalness: 0.7, roughness: 0.35 }), { receive: true }); deck.position.y = -0.4; W.group.add(deck);
  const dl = new THREE.Mesh(new THREE.TorusGeometry(9, 0.08, 8, 96), new THREE.MeshBasicMaterial({ color: 0x5fe0ff, toneMapped: false })); dl.material.color.multiplyScalar(2); dl.rotation.x = Math.PI / 2; W.group.add(dl);
  const sh = ship(); sh.position.set(3, 3.4, -10); sh.rotation.y = -1.15; sh.scale.setScalar(0.62); W.group.add(sh); W.ship = sh;
  W.L = lights(W.group, { sun: 0xfff1dd, sunI: 2.8, hemi: 0.55, sky: 0xbfd8ff, ground: 0x1a1f2e, dir: new THREE.Vector3(-25, 30, 20) });
  const rim = new THREE.DirectionalLight(0x7fb8ff, 1.6); rim.position.set(20, 10, -30); W.group.add(rim);
  W.update = (dt, t) => { earth.userData.body.rotation.y += dt * 0.05; W.planets.forEach((p, i) => { p.userData.body.rotation.y += dt * 0.1; }); sh.userData.tick(t); sh.position.y = 3.4 + Math.sin(t * 0.8) * 0.15; };
  return W;
}
