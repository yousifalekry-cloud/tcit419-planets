/* observatory.js : «محطة العمالقة الفضائية» (path 3, enrichment) - our own code on three.js + model-viewer.
   Opening: the station floats in space (Earth, Sun, nebulae, a passing ship); «ابدأ المهمة» flies the pupil inside.
   Four rooms: A «القيادة» (hologram map of the solar system, missions, stars) - B «الكواكب» (8 planets on pedestals in
   order from the Sun; tap one: it grows in the middle, the camera circles it, the pupil turns / zooms it, the facts
   appear one by one with Raed's voice and an effect of that planet, then he classifies it rocky / gas himself) -
   C «التحديات» (order the planets, sort them, a short quiz) - D «الواقع المعزز» (the whole solar system or one planet
   placed in the room: model-viewer = WebXR on Android, Scene Viewer, Quick Look on iPhone; names on/off, pick a
   planet, voice, reset, back). Guide: Raed (AI voice, disclosed in the book) and his robot «بيبو».
   Facts: textbook pp. 34-39 + NASA Science (enrichment). No sign-in; progress stays in this browser. */
const U = window.UI, $ = U.$, D = window.STATION, PL = D.planets, ORD = D.ordinals, LN = D.lines;
const P3 = ((U.data || {}).paths || []).filter(p => p.n === 3)[0] || { n: 3, page: "المسار الثالث: محطة العمالقة" };
const HEAD = '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';
const RM = U.reduced();
const MV_URL = "https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js";
/* top of each body in models/solar.glb (from tools/make_station_assets.py) */
const HOT = { sun: [0, 0.43, 0], mercury: [-0.213, 0.275, 0.149], venus: [-0.325, 0.288, -0.057], earth: [-0.235, 0.29, -0.336],
  mars: [0.085, 0.281, -0.483], jupiter: [0.572, 0.37, -0.33], saturn: [0.827, 0.428, 0.301], uranus: [0.363, 0.317, 0.996], neptune: [-0.563, 0.315, 1.06] };
const ZN = { cmd: { a: 0, name: "🛰️ غرفة القيادة" }, planets: { a: 90, name: "🪐 غرفة الكواكب" }, challenge: { a: 270, name: "🏆 غرفة التحديات" }, ar: { a: 180, name: "📱 منصة الواقع المعزز" } };

U.muteButton($("mute"));
$("i-kicker").textContent = (U.pathLabel ? U.pathLabel(P3) + " · " : "") + "مرصد العمالقة";

/* ---------------- progress (this browser only) ---------------- */
const KEY = "station-v1";
const fresh = () => ({ seen: {}, cls: {}, big: false, ring: false, ch: {}, ar: false, done: false, zones: {} });
let st = fresh();
try { const sv = JSON.parse(localStorage.getItem(KEY) || "null"); if (sv) st = Object.assign(fresh(), sv); } catch (e) { /* storage blocked */ }
if (U.param("reset") === "1") st = fresh();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } };
window.STN = st;
const cnt = o => Object.keys(o).length;
const clsN = t => PL.filter(p => p.t === t && st.cls[p.id] === t).length;
function missions() {
  return [
    { t: "زُر الكواكب الثمانية", v: U.ar(cnt(st.seen)) + " من ٨", ok: cnt(st.seen) >= 8 },
    { t: "صنّف الكواكب الصخرية", v: U.ar(clsN("rock")) + " من ٤", ok: clsN("rock") === 4 },
    { t: "صنّف العمالقة الغازية", v: U.ar(clsN("gas")) + " من ٤", ok: clsN("gas") === 4 },
    { t: "اعثر على أكبر كوكب", ok: st.big },
    { t: "اعثر على صاحب الحلقات", ok: st.ring },
    { t: "تحدي ترتيب الكواكب", ok: !!st.ch.order },
    { t: "تحدي تصنيف الكواكب", ok: !!st.ch.sort },
    { t: "اختبار العمالقة", ok: !!st.ch.quiz },
    { t: "النظام الشمسي بالواقع المعزز", ok: st.ar }
  ];
}
const starN = () => cnt(st.seen) + cnt(st.cls) + (st.big ? 2 : 0) + (st.ring ? 2 : 0) + ["order", "sort", "quiz"].filter(k => st.ch[k]).length * 3 + (st.ar ? 2 : 0);
let lastStars = -1;
function hud() {
  const m = missions(), done = m.filter(x => x.ok).length, s = starN();
  $("prog").textContent = U.ar(done) + "/" + U.ar(m.length);
  $("bar").style.width = (done / m.length * 100) + "%";
  $("stars").textContent = U.ar(s);
  if (lastStars >= 0 && s > lastStars) { const e = $("stars").parentNode; e.classList.remove("pop"); void e.offsetWidth; e.classList.add("pop"); }
  lastStars = s;
  const ol = $("mlist"); ol.innerHTML = "";
  m.forEach(x => {
    const li = U.el("li", x.ok ? "ok" : ""), ck = U.el("span", "ck", x.ok ? "✓" : ""); ck.setAttribute("aria-hidden", "true");
    li.appendChild(ck); li.appendChild(U.el("span", "", x.t)); if (x.v) li.appendChild(U.el("b", "", x.v));
    if (x.ok) li.appendChild(U.el("span", "sr-only", "، تمّت"));
    ol.appendChild(li);
  });
  document.querySelectorAll(".gate").forEach(g => { const ok = !!st.ch[g.dataset.c]; g.classList.toggle("done", ok); g.querySelector(".gs").textContent = ok ? "⭐⭐⭐ تمّ" : ""; });
  dock();
  if (G) G.refresh();
  if (!st.done && m.slice(0, 8).every(x => x.ok)) { st.done = true; save(); setTimeout(finish, 1600); }
}

/* ---------------- sound: music pad, whoosh, robot beeps (made in the browser, no files) ---------------- */
let ac = null, music = null, musicOn = true;
try { musicOn = localStorage.getItem("station-music") !== "0"; } catch (e) { /* default on */ }
function actx() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch (e) { ac = null; } return ac; }
function startMusic() {
  if (!musicOn || U.isMuted() || music) return; const a = actx(); if (!a) return;
  const out = a.createGain(); out.gain.value = 0; out.connect(a.destination); out.gain.linearRampToValueAtTime(0.045, a.currentTime + 4);
  const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 0.7; lp.connect(out);
  const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 350; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  const CH = [[220, 277.18, 329.63, 440], [196, 246.94, 329.63, 392], [174.61, 220, 261.63, 349.23], [196, 246.94, 293.66, 392]];
  const osc = CH[0].map((f, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = i % 2 ? "triangle" : "sine"; o.frequency.value = f; o.detune.value = (i - 1.5) * 6; g.gain.value = 0.25; o.connect(g); g.connect(lp); o.start(); return o; });
  let k = 0; const timer = setInterval(() => { k = (k + 1) % CH.length; osc.forEach((o, i) => o.frequency.setTargetAtTime(CH[k][i], a.currentTime, 1.6)); }, 8000);
  music = { out, osc: osc.concat([lfo]), timer };
}
function stopMusic() {
  if (!music || !ac) return; const m = music; music = null; clearInterval(m.timer);
  m.out.gain.setTargetAtTime(0, ac.currentTime, 0.4); setTimeout(() => m.osc.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }), 1500);
}
function whoosh(dur) {
  const a = actx(); if (!a || U.isMuted()) return; dur = dur || 1.2;
  const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = "bandpass"; f.Q.value = 1.2;
  f.frequency.setValueAtTime(300, a.currentTime); f.frequency.exponentialRampToValueAtTime(2400, a.currentTime + dur * 0.7);
  g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.16, a.currentTime + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  s.connect(f); f.connect(g); g.connect(a.destination); s.start();
}
function beep() {
  const a = actx(); if (!a || U.isMuted()) return; const t = a.currentTime;
  [880, 1320, 990].forEach((fr, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = "square"; o.frequency.value = fr; g.gain.setValueAtTime(0.0001, t + i * 0.08); g.gain.exponentialRampToValueAtTime(0.035, t + i * 0.08 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 0.07); o.connect(g); g.connect(a.destination); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.09); });
}
function musicBtn() { const b = $("music"); b.setAttribute("aria-pressed", musicOn ? "true" : "false"); b.setAttribute("aria-label", musicOn ? "أوقف الموسيقى" : "شغّل الموسيقى"); }
musicBtn();
$("music").addEventListener("click", () => { musicOn = !musicOn; try { localStorage.setItem("station-music", musicOn ? "1" : "0"); } catch (e) { /* ignore */ } musicBtn(); if (musicOn) startMusic(); else stopMusic(); });
$("mute").addEventListener("click", () => { if (U.isMuted()) stopMusic(); else startMusic(); });

/* ---------------- Raed's radio ---------------- */
let commT = 0;
function raed(key, text, pose) {
  $("comm-t").textContent = text; $("comm-img").src = "img/raed_" + (pose || "hello") + ".webp";
  $("comm").hidden = false; if (key) U.say("voice/" + key + ".mp3");
  clearTimeout(commT); commT = setTimeout(() => { $("comm").hidden = true; }, Math.max(7000, text.length * 95));
}
$("comm-x").addEventListener("click", () => { $("comm").hidden = true; U.stopVoice(); });

/* ================================================================ the 3D station ================================== */
let G = null;   // the 3D world (null on devices without WebGL: the rooms then work as plain panels)
async function build3D() {
  const T = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const cv = $("gl");
  const R3 = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
  R3.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); R3.setSize(innerWidth, innerHeight, false);
  R3.outputColorSpace = T.SRGBColorSpace; R3.toneMapping = T.ACESFilmicToneMapping; R3.toneMappingExposure = 1.1;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 4000); scene.add(cam);
  const LD = new T.TextureLoader(), texCache = {};
  const tex = f => { if (!texCache[f]) { const t = LD.load("tex/" + f); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; texCache[f] = t; } return texCache[f]; };
  const tick = [], hits = [];
  const ctex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const radial = (stops) => ctex(256, 256, (g) => { const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(s => gr.addColorStop(s[0], s[1])); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); });
  const glow = (stops, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: radial(stops), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.scale.set(size, size, 1); s.raycast = () => {}; return s; };
  function label(text, sub, col) {
    const h = sub ? 190 : 120, t = ctex(512, h, (g, w) => {
      g.fillStyle = "rgba(6,14,40,0.82)"; g.strokeStyle = col || "rgba(103,232,249,0.9)"; g.lineWidth = 5;
      g.beginPath(); g.roundRect ? g.roundRect(6, 6, w - 12, h - 12, 44) : g.rect(6, 6, w - 12, h - 12); g.fill(); g.stroke();
      g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
      const fit = (t, px) => { g.font = "700 " + px + "px " + HEAD; const m = g.measureText(t).width; if (m > 450) g.font = "700 " + Math.floor(px * 450 / m) + "px " + HEAD; };
      fit(text, 64); g.fillText(text, 256, sub ? 66 : h / 2 + 4);
      if (sub) { fit(sub.t, 44); g.fillStyle = sub.c || "#fcd34d"; g.fillText(sub.t, 256, 142); }
    });
    const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(1, h / 512, 1); s.raycast = () => {}; return s;
  }
  function fresnel(r, color, power, strength) {
    return new T.Mesh(new T.SphereGeometry(r, 48, 32), new T.ShaderMaterial({
      uniforms: { c: { value: new T.Color(color) }, p: { value: power }, k: { value: strength } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
      fragmentShader: "uniform vec3 c; uniform float p; uniform float k; varying vec3 n; varying vec3 v; void main(){ float f = pow(1.-abs(dot(n,v)), p)*k; gl_FragColor = vec4(c, f); }"
    }));
  }
  const clouds = (tint) => ctex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { const x = Math.random() * w, y = h * (0.12 + Math.random() * 0.76), r = 8 + Math.random() * 38, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, tint || "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 2.2, r * 0.7, 0, 0, 7); g.fill(); }
  });
  function ringMesh(rIn, rOut, map, opacity) {
    const geo = new T.RingGeometry(rIn, rOut, 128, 1), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, 0.02 + 0.96 * (d - rIn) / (rOut - rIn), 0.5); }
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map, transparent: true, opacity: opacity || 1, side: T.DoubleSide, depthWrite: false, roughness: 1 }));
    m.rotation.x = -Math.PI / 2; return m;
  }
  function planetMesh(p, r, detail) {
    const g = new T.Group(), body = new T.Mesh(new T.SphereGeometry(r, detail || 64, detail ? detail / 2 : 32), new T.MeshStandardMaterial({ map: tex(p.id + ".jpg"), roughness: 0.92, metalness: 0, emissive: 0x222233, emissiveIntensity: 0.25 }));
    g.add(body); g.userData.body = body;
    if (p.id === "saturn") { const rg = ringMesh(r * 1.25, r * 2.15, tex("ring.png")); g.add(rg); g.rotation.z = 0.42; g.rotation.x = 0.25; }
    if (p.id === "uranus") { const rg = new T.Mesh(new T.RingGeometry(r * 1.5, r * 1.58, 96), new T.MeshBasicMaterial({ color: 0xbfe9ee, transparent: true, opacity: 0.35, side: T.DoubleSide })); rg.rotation.x = -Math.PI / 2; g.add(rg); g.rotation.z = 1.71; }
    if (p.id === "earth") g.rotation.z = 0.41;
    if (p.id === "mars") g.rotation.z = 0.44;
    return g;
  }

  /* ---------- space ---------- */
  const sky = new T.Mesh(new T.SphereGeometry(2500, 48, 24), new T.MeshBasicMaterial({ map: tex("sky.jpg"), side: T.BackSide, depthWrite: false, color: 0x9aa4c8 }));
  scene.add(sky);
  {
    const N = 2600, pos = new Float32Array(N * 3), ph = new Float32Array(N), sz = new Float32Array(N), colr = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 6.283, r = 900 + Math.random() * 900, s = Math.sqrt(1 - u * u);
      pos.set([r * s * Math.cos(t), r * u, r * s * Math.sin(t)], i * 3); ph[i] = Math.random() * 6.283; sz[i] = 1.5 + Math.random() * Math.random() * 5;
      const k = Math.random(); colr.set(k < 0.15 ? [1, 0.85, 0.7] : k < 0.3 ? [0.7, 0.85, 1] : [1, 1, 1], i * 3); }
    const gg = new T.BufferGeometry(); gg.setAttribute("position", new T.BufferAttribute(pos, 3)); gg.setAttribute("ph", new T.BufferAttribute(ph, 1)); gg.setAttribute("sz", new T.BufferAttribute(sz, 1)); gg.setAttribute("col", new T.BufferAttribute(colr, 3));
    const sm = new T.ShaderMaterial({ uniforms: { t: { value: 0 }, dpr: { value: R3.getPixelRatio() } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: "attribute float ph; attribute float sz; attribute vec3 col; uniform float t; uniform float dpr; varying float a; varying vec3 c; void main(){ a = .55+.45*sin(t*1.7+ph); c = col; gl_PointSize = sz*dpr*(.7+.3*a); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying float a; varying vec3 c; void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor = vec4(c, a*smoothstep(.5,0.,d)); }" });
    scene.add(new T.Points(gg, sm)); tick.push(t => { sm.uniforms.t.value = t; });
  }
  [[[0, "rgba(168,85,247,0.55)"], [0.5, "rgba(88,28,135,0.22)"], [1, "rgba(0,0,0,0)"]], [[0, "rgba(34,211,238,0.4)"], [0.5, "rgba(14,116,144,0.18)"], [1, "rgba(0,0,0,0)"]], [[0, "rgba(244,114,182,0.4)"], [0.5, "rgba(157,23,77,0.15)"], [1, "rgba(0,0,0,0)"]]]
    .forEach((s, i) => { const n = glow(s, 1300 - i * 200); n.position.set([-900, 1000, 300][i], [300, -200, 600][i], [-1200, -700, 1300][i]); scene.add(n); });
  const SUNP = new T.Vector3(-900, 260, -1100);
  const sun = new T.Mesh(new T.SphereGeometry(60, 48, 24), new T.MeshBasicMaterial({ map: tex("sun.jpg") })); sun.position.copy(SUNP); scene.add(sun);
  const sg1 = glow([[0, "rgba(255,240,200,1)"], [0.25, "rgba(255,190,80,0.8)"], [1, "rgba(255,120,0,0)"]], 420), sg2 = glow([[0, "rgba(255,200,120,0.45)"], [1, "rgba(255,120,0,0)"]], 1200);
  sg1.position.copy(SUNP); sg2.position.copy(SUNP); scene.add(sg1, sg2); tick.push(t => { sun.rotation.y = t * 0.02; sg1.material.rotation = t * 0.05; });
  const dl = new T.DirectionalLight(0xfff1d6, 2.4); dl.position.copy(SUNP); scene.add(dl);
  scene.add(new T.HemisphereLight(0x9bd7ff, 0x1a1033, 0.7));
  const EP = new T.Vector3(220, -90, -460);
  const earthG = new T.Group(); earthG.position.copy(EP); scene.add(earthG);
  const earth = new T.Mesh(new T.SphereGeometry(120, 64, 48), new T.MeshStandardMaterial({ map: tex("earth.jpg"), roughness: 0.85 })); earthG.add(earth);
  const ecl = new T.Mesh(new T.SphereGeometry(121.5, 64, 48), new T.MeshStandardMaterial({ map: clouds(), transparent: true, depthWrite: false })); earthG.add(ecl);
  earthG.add(fresnel(126, 0x60a5fa, 2.2, 1.4)); earthG.rotation.z = 0.41;
  const moon = new T.Mesh(new T.SphereGeometry(22, 32, 24), new T.MeshStandardMaterial({ map: tex("mercury.jpg"), roughness: 1 })); scene.add(moon);
  tick.push(t => { earth.rotation.y = t * 0.03; ecl.rotation.y = t * 0.045; const a = t * 0.03 + 2; moon.position.set(EP.x + Math.cos(a) * 260, EP.y + 40, EP.z + Math.sin(a) * 260); });
  /* a passing spaceship */
  const ship = new T.Group();
  {
    const white = new T.MeshStandardMaterial({ color: 0xe8eef8, metalness: 0.5, roughness: 0.35 }), red = new T.MeshStandardMaterial({ color: 0xef4444, metalness: 0.3, roughness: 0.4 });
    const body = new T.Mesh(new T.CapsuleGeometry(1, 4, 8, 16), white); body.rotation.z = Math.PI / 2; ship.add(body);
    const nose = new T.Mesh(new T.ConeGeometry(1, 2, 16), red); nose.rotation.z = -Math.PI / 2; nose.position.x = 3.6; ship.add(nose);
    const wing = new T.Mesh(new T.BoxGeometry(2.4, 0.15, 6), red); wing.position.x = -1; ship.add(wing);
    const win = new T.Mesh(new T.SphereGeometry(0.45, 16, 12), new T.MeshBasicMaterial({ color: 0x67e8f9 })); win.position.set(2, 0.6, 0); ship.add(win);
    const fl = glow([[0, "rgba(255,255,255,1)"], [0.3, "rgba(251,146,60,0.9)"], [1, "rgba(251,146,60,0)"]], 6); fl.position.x = -3.6; ship.add(fl);
    ship.scale.setScalar(2.2); scene.add(ship);
    tick.push(t => { const k = ((t * 0.018) % 1), x = 420 - k * 840; ship.position.set(x, 30 + Math.sin(k * 6.28) * 18, -170 - Math.sin(k * 3.14) * 40); ship.rotation.set(0, Math.PI, Math.sin(t) * 0.05); fl.scale.setScalar(5 + Math.sin(t * 20)); });
  }

  /* ---------- the station: hub (rooms inside), habitat ring, spokes, solar wings ---------- */
  const R = 10, H = 6.6, STN = new T.Group(); scene.add(STN);
  const hull = new T.MeshStandardMaterial({ color: 0x27325e, metalness: 0.55, roughness: 0.42, side: T.DoubleSide });
  const neon = c => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, side: T.DoubleSide });
  const rad = d => d * Math.PI / 180, dir = a => new T.Vector3(Math.sin(rad(a)), 0, -Math.cos(rad(a)));
  const seg = (r, h, a0, a1, y, mat) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 48, 1, true, Math.PI - rad(a1), rad(a1 - a0)), mat); m.position.y = y; return m; };
  const floorT = ctex(1024, 1024, (g, w) => {
    g.fillStyle = "#11183a"; g.fillRect(0, 0, w, w); g.strokeStyle = "rgba(103,232,249,0.35)"; g.lineWidth = 3;
    for (let r = 60; r < 512; r += 70) { g.beginPath(); g.arc(512, 512, r, 0, 7); g.stroke(); }
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; g.beginPath(); g.moveTo(512 + Math.cos(a) * 60, 512 + Math.sin(a) * 60); g.lineTo(512 + Math.cos(a) * 512, 512 + Math.sin(a) * 512); g.stroke(); }
  });
  const floor = new T.Mesh(new T.CircleGeometry(R, 96), new T.MeshStandardMaterial({ map: floorT, metalness: 0.6, roughness: 0.38 })); floor.rotation.x = -Math.PI / 2; STN.add(floor);
  const under = new T.Mesh(new T.ConeGeometry(R, 7, 48, 1, true), hull); under.rotation.x = Math.PI; under.position.y = -3.5; STN.add(under);
  [[2.2, 0x67e8f9], [9.7, 0x22d3ee]].forEach(([r, c]) => { const m = new T.Mesh(new T.RingGeometry(r, r + 0.06, 96), neon(c)); m.rotation.x = -Math.PI / 2; m.position.y = 0.01; STN.add(m); });
  [[48, 113], [157, 203], [247, 312]].forEach(([a0, a1]) => { STN.add(seg(R, H, a0, a1, H / 2, hull)); STN.add(seg(R - 0.05, 0.05, a0, a1, 0.35, neon(0x22d3ee))); STN.add(seg(R - 0.05, 0.05, a0, a1, H - 0.35, neon(0xa855f7))); });
  [[-48, 48], [113, 157], [203, 247]].forEach(([a0, a1]) => {
    STN.add(seg(R, 0.7, a0, a1, 0.35, hull)); STN.add(seg(R, 0.9, a0, a1, H - 0.45, hull));
    const glass = seg(R, H - 1.6, a0, a1, H / 2 + 0.1, new T.MeshPhysicalMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0, side: T.DoubleSide, depthWrite: false })); STN.add(glass);
    for (let a = a0; a <= a1 + 0.1; a += (a1 - a0) / Math.max(2, Math.round((a1 - a0) / 16))) { const b = new T.Mesh(new T.BoxGeometry(0.16, H, 0.16), hull); const d = dir(a); b.position.set(d.x * R, H / 2, d.z * R); STN.add(b); }
    STN.add(seg(R - 0.06, 0.06, a0, a1, 0.72, neon(0x67e8f9)));
  });
  const roof = new T.Mesh(new T.RingGeometry(3.6, R + 0.05, 96), hull); roof.rotation.x = Math.PI / 2; roof.position.y = H; STN.add(roof);
  const dome = new T.Mesh(new T.SphereGeometry(3.6, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshPhysicalMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false })); dome.position.y = H; STN.add(dome);
  const crown = new T.Mesh(new T.TorusGeometry(3.6, 0.07, 8, 96), neon(0x67e8f9)); crown.rotation.x = Math.PI / 2; crown.position.y = H - 0.05; STN.add(crown);
  const ringH = new T.Mesh(new T.TorusGeometry(30, 2.2, 20, 120), new T.MeshStandardMaterial({ color: 0x3a4677, metalness: 0.6, roughness: 0.4 })); ringH.rotation.x = Math.PI / 2; ringH.position.y = 2.5;
  const ringL = new T.Mesh(new T.TorusGeometry(30, 2.25, 6, 120, Math.PI * 2), new T.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.18 })); ringL.rotation.x = Math.PI / 2; ringL.position.y = 2.5;
  const spin = new T.Group(); spin.add(ringH, ringL);
  [45, 135, 225, 315].forEach(a => { const d = dir(a), s = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 20, 12), hull); s.rotation.set(Math.PI / 2, 0, 0); s.lookAt(d); s.rotateX(Math.PI / 2); s.position.set(d.x * 20, 2.5, d.z * 20); spin.add(s); });
  STN.add(spin); tick.push((t, dt) => { if (!RM) spin.rotation.y += dt * 0.02; });
  const panelT = ctex(256, 128, (g, w, h) => { g.fillStyle = "#0b2a6b"; g.fillRect(0, 0, w, h); g.strokeStyle = "#5ab0ff"; g.lineWidth = 2; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
  [-1, 1].forEach(s => { const arm = new T.Mesh(new T.BoxGeometry(26, 0.5, 0.5), hull); arm.position.set(s * 46, 9, 0); STN.add(arm);
    [-1, 1].forEach(k => { const pn = new T.Mesh(new T.BoxGeometry(22, 0.15, 7), new T.MeshStandardMaterial({ map: panelT, metalness: 0.7, roughness: 0.3, emissive: 0x0b2a6b, emissiveIntensity: 0.5 })); pn.position.set(s * 47, 9, k * 4.2); STN.add(pn); }); });
  const mast = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 9, 8), hull); mast.position.y = H + 4.5; STN.add(mast);
  const beacon = glow([[0, "rgba(255,255,255,1)"], [0.3, "rgba(248,113,113,0.9)"], [1, "rgba(248,113,113,0)"]], 3); beacon.position.y = H + 9.2; STN.add(beacon);
  tick.push(t => { beacon.material.opacity = 0.3 + 0.7 * (Math.sin(t * 4) > 0.6 ? 1 : 0); });
  const ilight = new T.PointLight(0x9be7ff, 18, 22, 1.6); ilight.position.set(0, 5.2, 0); STN.add(ilight);
  const flight = new T.PointLight(0xffd89b, 10, 14, 1.6); flight.position.set(5, 4, 0); STN.add(flight);

  /* ---------- A. command room: hologram map of the solar system ---------- */
  const A = new T.Group(); A.position.copy(dir(0).multiplyScalar(5)); STN.add(A);
  const holo = new T.Mesh(new T.CylinderGeometry(1.9, 2.2, 1, 48), hull); holo.position.y = 0.5; A.add(holo);
  const disc = new T.Mesh(new T.CircleGeometry(1.85, 64), new T.MeshBasicMaterial({ map: radial([[0, "rgba(103,232,249,0.6)"], [1, "rgba(34,211,238,0.05)"]]), transparent: true, blending: T.AdditiveBlending, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 1.01; A.add(disc);
  const beam = new T.Mesh(new T.CylinderGeometry(1.8, 1.8, 1.4, 48, 1, true), new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.06, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); beam.position.y = 1.7; A.add(beam);
  const orr = new T.Group(); orr.position.y = 1.6; orr.scale.setScalar(1.3); A.add(orr);
  orr.add(new T.Mesh(new T.SphereGeometry(0.2, 32, 16), new T.MeshBasicMaterial({ map: tex("sun.jpg") })));
  const og = glow([[0, "rgba(255,220,140,1)"], [1, "rgba(255,140,0,0)"]], 0.9); orr.add(og);
  const orbP = [];
  PL.forEach((p, i) => {
    const rr = 0.42 + i * 0.17, ln = new T.Mesh(new T.RingGeometry(rr - 0.005, rr + 0.005, 128), new T.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45, side: T.DoubleSide })); ln.rotation.x = -Math.PI / 2; orr.add(ln);
    const pm = planetMesh(p, [0.04, 0.055, 0.058, 0.045, 0.12, 0.1, 0.075, 0.074][i], 24); const hit = new T.Mesh(new T.SphereGeometry(Math.max(0.085, [0.04, 0.055, 0.058, 0.045, 0.12, 0.1, 0.075, 0.074][i] * 1.25), 8, 6), new T.MeshBasicMaterial({ visible: false }));
    hit.userData.click = () => goPlanet(i); pm.add(hit); hits.push(hit); orr.add(pm);
    const lb = label(p.ar); lb.scale.multiplyScalar(0.32); lb.position.y = 0.2; pm.add(lb);
    orbP.push({ pm, rr, sp: 0.4 / Math.pow(i + 1, 1.1), a0: i * 0.8 });
  });
  tick.push((t) => { orbP.forEach(o => { const a = o.a0 + t * o.sp * (RM ? 0.2 : 1); o.pm.position.set(Math.cos(a) * o.rr, 0, Math.sin(a) * o.rr); o.pm.userData.body.rotation.y = t; }); });
  const mapT = label("خريطة النظام الشمسي"); mapT.scale.multiplyScalar(2.2); mapT.position.y = 3.05; A.add(mapT);
  const mapS = label("اضغط على كوكب لتزوره", null, "rgba(252,211,77,0.9)"); mapS.scale.multiplyScalar(1.5); mapS.position.y = 2.65; A.add(mapS);

  /* ---------- B. planet room: 8 pedestals in an arc, in order from the Sun ---------- */
  const B = new T.Group(); STN.add(B);
  const DR = [0.2, 0.28, 0.3, 0.24, 0.62, 0.52, 0.41, 0.4];
  const peds = PL.map((p, i) => {
    const a = 90 + 46 - i * (92 / 7), d = dir(a).multiplyScalar(7.2), g = new T.Group(); g.position.copy(d); B.add(g);
    const ped = new T.Mesh(new T.CylinderGeometry(0.5, 0.62, 1, 32), hull); ped.position.y = 0.5; g.add(ped);
    const rim = new T.Mesh(new T.TorusGeometry(0.52, 0.035, 8, 48), neon(0x67e8f9)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.01; g.add(rim);
    const lightCone = new T.Mesh(new T.CylinderGeometry(0.45, 0.5, 1.6, 32, 1, true), new T.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.07, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); lightCone.position.y = 1.85; g.add(lightCone);
    const pm = planetMesh(p, DR[i]); pm.position.y = 1.35 + DR[i]; g.add(pm);
    const hit = new T.Mesh(new T.SphereGeometry(Math.max(0.42, DR[i] * 1.3), 10, 8), new T.MeshBasicMaterial({ visible: false })); hit.position.copy(pm.position); hit.userData.click = () => openPlanet(i); g.add(hit); hits.push(hit);
    const num = label(ORD[i] ? U.ar(i + 1) + " · " + p.ar : p.ar); num.scale.multiplyScalar(0.85); num.position.y = 1.35 + DR[i] * 2 + 0.38; g.add(num);
    return { g, pm, rim, num, y: pm.position.y, i };
  });
  tick.push((t, dt) => { peds.forEach((o, k) => { o.pm.userData.body.rotation.y += dt * (k > 3 ? 0.5 : 0.25); o.pm.position.y = o.y + Math.sin(t * 1.3 + k) * 0.05; }); });
  const bT = label("الكواكب بترتيبها من الشمس"); bT.scale.multiplyScalar(3.4); bT.position.copy(dir(90).multiplyScalar(9.2)); bT.position.y = 4.9; STN.add(bT);

  /* ---------- C. challenge room: three portals ---------- */
  const portals = {};
  [["order", 300, "١ · رتّب الكواكب"], ["sort", 270, "٢ · صنّف الكواكب"], ["quiz", 240, "٣ · اختبار العمالقة"]].forEach(([k, a, name]) => {
    const g = new T.Group(); g.position.copy(dir(a).multiplyScalar(7.4)); g.lookAt(0, 0, 0); STN.add(g);
    const arch = new T.Mesh(new T.TorusGeometry(1.15, 0.1, 16, 64), new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3, emissive: 0x7c3aed, emissiveIntensity: 0.6 })); arch.position.y = 1.9; g.add(arch);
    const swirl = ctex(256, 256, (c) => { for (let r = 128; r > 0; r -= 4) { c.strokeStyle = "hsla(" + (190 + r) + ",90%," + (40 + r / 5) + "%,0.8)"; c.lineWidth = 5; c.beginPath(); c.arc(128, 128, r, r / 10, r / 10 + 4.4); c.stroke(); } });
    const pd = new T.Mesh(new T.CircleGeometry(1.08, 64), new T.MeshBasicMaterial({ map: swirl, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); pd.position.y = 1.9; g.add(pd);
    const base = new T.Mesh(new T.CylinderGeometry(0.9, 1.1, 0.4, 32), hull); base.position.y = 0.2; g.add(base);
    const lb = label(name); lb.scale.multiplyScalar(1.3); lb.position.y = 3.45; g.add(lb);
    const hit = new T.Mesh(new T.CircleGeometry(1.2, 16), new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide })); hit.position.y = 1.9; hit.userData.click = () => openChallenge(k); g.add(hit); hits.push(hit);
    tick.push((t, dt) => { pd.rotation.z -= dt * 1.2; arch.material.emissiveIntensity = 0.5 + 0.3 * Math.sin(t * 2 + a); });
    portals[k] = { g, lb, name };
  });

  /* ---------- D. AR launch pad: a rocket and a small hologram system ---------- */
  const Dg = new T.Group(); Dg.position.copy(dir(180).multiplyScalar(5.6)); STN.add(Dg);
  const pad = new T.Mesh(new T.CylinderGeometry(2, 2.2, 0.3, 48), hull); pad.position.y = 0.15; Dg.add(pad);
  [1.2, 1.8].forEach(r => { const m = new T.Mesh(new T.RingGeometry(r, r + 0.06, 64), neon(0xfcd34d)); m.rotation.x = -Math.PI / 2; m.position.y = 0.31; Dg.add(m); });
  const rocket = new T.Group(); rocket.position.y = 0.3; Dg.add(rocket);
  {
    const w = new T.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.4, roughness: 0.35 }), r = new T.MeshStandardMaterial({ color: 0xef4444, metalness: 0.3, roughness: 0.4 });
    const body = new T.Mesh(new T.CylinderGeometry(0.45, 0.5, 2.6, 32), w); body.position.y = 1.6; rocket.add(body);
    const nose = new T.Mesh(new T.ConeGeometry(0.45, 1, 32), r); nose.position.y = 3.4; rocket.add(nose);
    const port = new T.Mesh(new T.CircleGeometry(0.2, 24), new T.MeshBasicMaterial({ color: 0x67e8f9 })); port.position.set(0, 2.2, 0.47); rocket.add(port);
    for (let k = 0; k < 3; k++) { const f = new T.Mesh(new T.BoxGeometry(0.08, 0.8, 0.6), r); const a = k * 2.094; f.position.set(Math.sin(a) * 0.5, 0.6, Math.cos(a) * 0.5); f.rotation.y = a; rocket.add(f); }
    const fire = glow([[0, "rgba(255,255,255,1)"], [0.35, "rgba(251,191,36,0.8)"], [1, "rgba(239,68,68,0)"]], 1.2); fire.position.y = 0.15; rocket.add(fire);
    tick.push(t => { fire.scale.setScalar(1 + Math.sin(t * 25) * 0.15); rocket.rotation.y = t * 0.25; });
  }
  const mini = new T.Group(); mini.position.set(0, 4.6, 0); Dg.add(mini);
  PL.forEach((p, i) => { const pm = planetMesh(p, [0.05, 0.07, 0.075, 0.06, 0.16, 0.13, 0.1, 0.1][i], 20); const a = i * 0.8; pm.position.set(Math.cos(a) * (0.35 + i * 0.14), 0, Math.sin(a) * (0.35 + i * 0.14)); mini.add(pm); });
  mini.add(new T.Mesh(new T.SphereGeometry(0.16, 24, 12), new T.MeshBasicMaterial({ map: tex("sun.jpg") })));
  tick.push((t, dt) => { mini.rotation.y += dt * 0.4; });
  const dT = label("استكشف الكواكب بالواقع المعزز"); dT.scale.multiplyScalar(2.2); dT.position.y = 5.9; Dg.add(dT);
  const dHit = new T.Mesh(new T.CylinderGeometry(2.1, 2.1, 6, 16), new T.MeshBasicMaterial({ visible: false })); dHit.position.y = 3; dHit.userData.click = () => { if (zone !== "ar") setZone("ar"); else startAR(null); }; Dg.add(dHit); hits.push(dHit);

  /* ---------- «بيبو» the robot guide ---------- */
  const bibo = new T.Group(); STN.add(bibo);
  {
    const shell = new T.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.25, roughness: 0.25 });
    const head = new T.Mesh(new T.SphereGeometry(0.34, 32, 24), shell); bibo.add(head);
    const face = new T.Mesh(new T.SphereGeometry(0.3, 32, 16, -0.9, 1.8, 0.75, 1.3), new T.MeshStandardMaterial({ color: 0x0b1026, metalness: 0.6, roughness: 0.15 })); face.position.z = 0.06; bibo.add(face);
    const eyeM = new T.MeshBasicMaterial({ color: 0x67e8f9 }), eyes = [-0.1, 0.1].map(x => { const e = new T.Mesh(new T.CapsuleGeometry(0.035, 0.05, 4, 8), eyeM); e.position.set(x, 0.03, 0.34); bibo.add(e); return e; });
    [-1, 1].forEach(s => { const ear = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.08, 16), new T.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.8 })); ear.rotation.z = Math.PI / 2; ear.position.x = s * 0.35; bibo.add(ear); });
    const ant = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.22, 6), shell); ant.position.y = 0.42; bibo.add(ant);
    const tip = new T.Mesh(new T.SphereGeometry(0.045, 12, 8), new T.MeshBasicMaterial({ color: 0xf472b6 })); tip.position.y = 0.54; bibo.add(tip);
    const jet = glow([[0, "rgba(255,255,255,0.9)"], [0.4, "rgba(103,232,249,0.6)"], [1, "rgba(103,232,249,0)"]], 0.7); jet.position.y = -0.42; bibo.add(jet);
    const hb = new T.Mesh(new T.SphereGeometry(0.55, 8, 6), new T.MeshBasicMaterial({ visible: false })); hb.userData.click = () => { beep(); hint(); }; bibo.add(hb); hits.push(hb);
    bibo.userData = { eyes, tip, jet };
    tick.push(t => { eyes.forEach(e => { e.scale.y = (t % 4) < 0.12 ? 0.15 : 1; }); tip.material.color.setHSL((t * 0.2) % 1, 0.8, 0.65); jet.scale.setScalar(0.6 + Math.sin(t * 18) * 0.08); });
  }
  const biboTo = new T.Vector3(18, 6, 18);
  bibo.position.copy(biboTo);
  tick.push((t, dt) => { bibo.position.lerp(biboTo, Math.min(1, dt * 1.6)); bibo.position.y += Math.sin(t * 2.2) * 0.003; const c = cam.position.clone(); bibo.lookAt(c.x, bibo.position.y, c.z); });

  /* ---------- camera: intro orbit, rooms, look-around, focus orbit ---------- */
  const ctr = new OrbitControls(cam, cv); ctr.enabled = false; ctr.enablePan = false; ctr.enableDamping = true; ctr.dampingFactor = 0.08;
  let mode = "intro", tw = null, yawOff = 0, pitOff = 0, basePos = new T.Vector3(), baseLook = new T.Vector3();
  const pose = z => { const d = dir(ZN[z].a);
    if (z === "cmd") return { p: d.clone().multiplyScalar(0.9).add(new T.Vector3(0, 3.1, 0)), l: d.clone().multiplyScalar(5).add(new T.Vector3(0, 1.75, 0)) };
    return { p: d.clone().multiplyScalar(-2.6).add(new T.Vector3(0, z === "planets" ? 2.9 : 2.5, 0)), l: d.clone().multiplyScalar(7).add(new T.Vector3(0, z === "ar" ? 2.6 : 1.9, 0)) }; };
  const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  function tween(p, l, dur, done) {
    const p0 = cam.position.clone(), d0 = new T.Vector3(); cam.getWorldDirection(d0); const l0 = p0.clone().add(d0.multiplyScalar(p0.distanceTo(l)));
    tw = { p0, l0, p, l, t0: performance.now(), dur: RM ? 1 : dur, done };
  }
  let down = null;
  cv.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, yaw: yawOff, pit: pitOff, moved: 0 }; });
  cv.addEventListener("pointermove", e => {
    if (down) { down.moved = Math.max(down.moved, Math.hypot(e.clientX - down.x, e.clientY - down.y));
      if (mode === "room" && !tw) { const lim = innerWidth < innerHeight ? 1.25 : 0.75; yawOff = Math.max(-lim, Math.min(lim, down.yaw + (e.clientX - down.x) * 0.005)); pitOff = Math.max(-0.35, Math.min(0.35, down.pit + (e.clientY - down.y) * 0.004)); } }
    else if (e.pointerType === "mouse") { cv.style.cursor = pick(e) ? "pointer" : (mode === "room" ? "grab" : ""); }
  });
  cv.addEventListener("pointerup", e => { const d = down; down = null; if (d && d.moved < 10) { const h = pick(e); if (h) h.userData.click(); } });
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function pick(e) {
    if (mode === "intro" || tw) return null;
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, cam);
    const vis = hits.filter(h => { let o = h; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
    const r = ray.intersectObjects(vis, false); return r.length ? r[0].object : null;
  }
  /* move the picture away from the panels: right on wide screens, up on phones */
  let off = 0;
  function viewOffset() {
    const w = innerWidth, h = innerHeight; cam.aspect = w / h;
    if (off && w > 760) cam.setViewOffset(w, h, -Math.min(220, w * 0.17), 0, w, h);
    else if (off && w <= 760) cam.setViewOffset(w, h, 0, h * (off === 2 ? 0.22 : 0.16), w, h);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }
  addEventListener("resize", () => { R3.setSize(innerWidth, innerHeight, false); viewOffset(); });

  /* ---------- focus: one planet big in the middle ---------- */
  const F = dir(90).multiplyScalar(4.4).add(new T.Vector3(0, 2.5, 0));
  let foc = null;
  function effects(p, g, r) {
    const fx = [], add = o => { g.add(o); return o; };
    const atm = { mercury: null, venus: [0xfde68a, 1.8, 1.6], earth: [0x60a5fa, 2.2, 1.5], mars: [0xfb923c, 2.6, 0.8], jupiter: [0xfcd9a5, 2.8, 0.9], saturn: [0xfde68a, 2.8, 0.8], uranus: [0xa5f3fc, 2.2, 1.2], neptune: [0x60a5fa, 2.2, 1.4] }[p.id];
    if (atm) add(fresnel(r * 1.06, atm[0], atm[1], atm[2]));
    function swarm(n, r0, r1, col, size, speed, flat, yspread) {
      const pos = new Float32Array(n * 3), ang = new Float32Array(n), rr = new Float32Array(n), yy = new Float32Array(n);
      for (let k = 0; k < n; k++) { ang[k] = Math.random() * 6.283; rr[k] = r0 + Math.random() * (r1 - r0); yy[k] = (Math.random() - 0.5) * (yspread || 0.1); }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      const pts = add(new T.Points(geo, new T.PointsMaterial({ color: col, size, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending, map: radial([[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]) })));
      if (flat) pts.rotation.copy(flat);
      fx.push((t, dt) => { for (let k = 0; k < n; k++) { ang[k] += dt * speed * (r0 / rr[k]); pos[k * 3] = Math.cos(ang[k]) * rr[k]; pos[k * 3 + 1] = yy[k]; pos[k * 3 + 2] = Math.sin(ang[k]) * rr[k]; } geo.attributes.position.needsUpdate = true; });
    }
    function moonsOf(list) { list.forEach(([mr, orbit, sp, col], k) => { const m = add(new T.Mesh(new T.SphereGeometry(mr, 24, 16), new T.MeshStandardMaterial({ color: col, roughness: 1 }))); fx.push(t => { const a = t * sp + k * 1.7; m.position.set(Math.cos(a) * orbit, Math.sin(a * 0.5) * 0.08, Math.sin(a) * orbit); }); }); }
    if (p.id === "venus") { const c = add(new T.Mesh(new T.SphereGeometry(r * 1.025, 48, 32), new T.MeshStandardMaterial({ map: clouds("rgba(255,244,200,0.7)"), transparent: true, depthWrite: false }))); fx.push((t, dt) => { c.rotation.y -= dt * 0.12; }); }
    if (p.id === "earth") { const c = add(new T.Mesh(new T.SphereGeometry(r * 1.02, 48, 32), new T.MeshStandardMaterial({ map: clouds(), transparent: true, depthWrite: false }))); fx.push((t, dt) => { c.rotation.y += dt * 0.08; }); moonsOf([[r * 0.27, r * 2.3, 0.35, 0xbfc5cc]]); }
    if (p.id === "mars") swarm(500, r * 1.05, r * 1.35, 0xf97316, 0.05, 0.35, null, r * 1.2);
    if (p.id === "mercury") { /* the Sun's heat streaming past the nearest planet */ const n = 260, pos = new Float32Array(n * 3), geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      for (let k = 0; k < n; k++) pos.set([(Math.random() - 0.5) * r * 6, (Math.random() - 0.5) * r * 3, (Math.random() - 0.5) * r * 3], k * 3);
      add(new T.Points(geo, new T.PointsMaterial({ color: 0xfbbf24, size: 0.05, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })));
      fx.push((t, dt) => { for (let k = 0; k < n; k++) { pos[k * 3] += dt * 1.4; if (pos[k * 3] > r * 3) pos[k * 3] = -r * 3; } geo.attributes.position.needsUpdate = true; }); }
    if (p.id === "jupiter") moonsOf([[0.06, r * 1.6, 0.9, 0xfde047], [0.05, r * 1.95, 0.6, 0xe5e7eb], [0.08, r * 2.35, 0.42, 0xa8a29e], [0.07, r * 2.8, 0.3, 0x78716c]]);
    if (p.id === "saturn") swarm(700, r * 1.3, r * 2.1, 0xfff7d6, 0.035, 0.25, new T.Euler(0.25, 0, 0.42), 0.01);
    if (p.id === "neptune") swarm(420, r * 1.02, r * 1.12, 0xe0f2fe, 0.04, 2.2, null, r * 1.6);
    if (p.id === "uranus") swarm(160, r * 1.5, r * 1.62, 0xbfe9ee, 0.03, 0.3, new T.Euler(0, 0, 1.71), 0.005);
    return fx;
  }
  function focusOn(i) {
    unfocus(true);
    const p = PL[i], r = 1.15, g = new T.Group(); g.position.copy(F); STN.add(g);
    const pm = planetMesh(p, r, 96); g.add(pm);
    const fx = effects(p, g, r);
    const halo = new T.Mesh(new T.TorusGeometry(r * 2.6, 0.015, 8, 128), neon(0x67e8f9)); halo.material.opacity = 0.5; g.add(halo);
    const halo2 = new T.Mesh(new T.TorusGeometry(r * 2.9, 0.01, 8, 128), neon(0xa855f7)); halo2.material.opacity = 0.4; g.add(halo2);
    B.visible = false; bT.visible = false;
    foc = { g, pm, fx, halo, halo2, i, t0: performance.now(), cmp: null };
    g.scale.setScalar(0.05);
    mode = "focus"; off = 2; viewOffset();
    const far = innerWidth < innerHeight ? 1.55 : innerWidth < 1000 ? 1.25 : 1, start = F.clone().add(new T.Vector3(-4.6, 1.4, 2.4).multiplyScalar(far));
    tween(start, F, 900, () => { ctr.target.copy(F); ctr.minDistance = 2.3; ctr.maxDistance = 5.2 * far; ctr.enabled = true; ctr.autoRotate = !RM; ctr.autoRotateSpeed = 1.6; ctr.update(); });
    whoosh(0.9);
  }
  ctr.addEventListener("start", () => { ctr.autoRotate = false; });
  function unfocus(quiet) {
    if (!foc) return; STN.remove(foc.g); foc.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); foc = null;
    B.visible = true; bT.visible = true; ctr.enabled = false; ctr.autoRotate = false;
    if (!quiet) { mode = "room"; off = 0; viewOffset(); const q = pose("planets"); yawOff = pitOff = 0; tween(q.p, q.l, 900); }
  }
  function compare(on) {
    if (!foc) return; const p = PL[foc.i];
    if (foc.cmp) { foc.g.remove(foc.cmp); foc.cmp = null; foc.pm.scale.setScalar(1); }
    if (!on) return;
    let er = 1.15 / p.size; if (p.size < 1) { foc.pm.scale.setScalar(p.size); er = 1.15; }
    const e = new T.Group(), em = planetMesh(PL[2], Math.max(er, 0.06), 48); e.add(em);
    const lb = label("الأرض"); lb.scale.multiplyScalar(0.8); lb.position.y = Math.max(er, 0.06) + 0.3; e.add(lb);
    const side = new T.Vector3().subVectors(cam.position, F).cross(new T.Vector3(0, 1, 0)).normalize();
    e.position.copy(side.multiplyScalar((p.size < 1 ? 1.15 * p.size : 1.15) + Math.max(er, 0.06) + 0.35)); foc.g.add(e); foc.cmp = e;
  }

  /* ---------- rooms ---------- */
  function room(z, instant) {
    const q = pose(z); unfocus(true); mode = "room"; yawOff = pitOff = 0;
    const d = dir(ZN[z].a), side = new T.Vector3(-d.z, 0, d.x);
    biboTo.copy(z === "planets" ? d.clone().multiplyScalar(1.4).add(side.multiplyScalar(2.5)).add(new T.Vector3(0, 4.1, 0)) : z === "cmd" ? d.clone().multiplyScalar(4.4).add(side.multiplyScalar(1.15)).add(new T.Vector3(0, 2.75, 0)) : d.clone().multiplyScalar(1.8).add(side.multiplyScalar(1.4)).add(new T.Vector3(0, 3.1, 0)));
    off = (z === "cmd" || z === "challenge" || z === "ar") ? 1 : 0; viewOffset();
    if (instant) { cam.position.copy(q.p); cam.lookAt(q.l); basePos.copy(q.p); baseLook.copy(q.l); return; }
    tween(q.p, q.l, 1100); whoosh(0.8);
  }
  function refresh() {
    peds.forEach((o, i) => { const c = st.cls[PL[i].id]; o.rim.material.color.set(c === "rock" ? 0xfb923c : c === "gas" ? 0x60a5fa : st.seen[PL[i].id] ? 0x67e8f9 : 0x2dd4bf); });
    Object.keys(portals).forEach(k => { const P = portals[k], done = !!st.ch[k]; if (P.done === done) return; P.done = done; const nl = label(P.name, done ? { t: "✓ تمّ التحدي", c: "#86efac" } : null); nl.scale.copy(P.lb.scale); nl.scale.y = nl.scale.x * (done ? 190 : 120) / 512; nl.position.copy(P.lb.position); P.g.remove(P.lb); P.g.add(nl); P.lb = nl; });
  }

  /* ---------- intro flight ---------- */
  function fly(done) {
    mode = "fly"; const f = $("flash");
    tween(new T.Vector3(0, 4, 13), new T.Vector3(0, 3, 0), RM ? 1 : 2600, () => {
      f.classList.add("on");
      setTimeout(() => { room("cmd", true); f.classList.remove("on"); cam.fov = 60; cam.updateProjectionMatrix(); done(); }, RM ? 10 : 480);
    });
    if (!RM) { const t0 = performance.now(); (function warp(n) { const k = Math.min(1, (n - t0) / 2600); cam.fov = 60 + 35 * k * k; cam.updateProjectionMatrix(); if (k < 1) requestAnimationFrame(warp); })(t0); }
    whoosh(2.6);
  }

  /* ---------- render loop ---------- */
  const clock = new T.Clock(); let paused = false;
  cam.position.set(60, 26, 95); cam.lookAt(0, 3, -40);
  function loop() {
    requestAnimationFrame(loop); if (paused) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    tick.forEach(f => f(t, dt));
    if (foc) { foc.fx.forEach(f => f(t, dt)); foc.pm.userData.body.rotation.y += dt * 0.25; const k = Math.min(1, (performance.now() - foc.t0) / 700); foc.g.scale.setScalar(0.05 + 0.95 * ease(k)); foc.halo.rotation.x = Math.PI / 2 + Math.sin(t * 0.5) * 0.2; foc.halo.rotation.z += dt * 0.3; foc.halo2.rotation.y += dt * 0.25; }
    if (mode === "intro") { const a = t * 0.05; cam.position.set(Math.sin(a) * 70, 16 + Math.sin(t * 0.2) * 3, 62 + Math.cos(a) * 22); cam.lookAt(0, -42, -60); }
    if (tw) {
      const k = Math.min(1, (performance.now() - tw.t0) / tw.dur), e = ease(k);
      cam.position.lerpVectors(tw.p0, tw.p, e); cam.lookAt(new T.Vector3().lerpVectors(tw.l0, tw.l, e));
      if (k >= 1) { const d = tw; tw = null; basePos.copy(d.p); baseLook.copy(d.l); if (d.done) d.done(); }
    } else if (mode === "room") {
      const v = baseLook.clone().sub(basePos), len = v.length(); v.normalize().applyAxisAngle(new T.Vector3(0, 1, 0), -yawOff);
      const rightAx = new T.Vector3().crossVectors(v, new T.Vector3(0, 1, 0)).normalize(); v.applyAxisAngle(rightAx, -pitOff);
      cam.position.copy(basePos); cam.lookAt(basePos.clone().add(v.multiplyScalar(len)));
    } else if (mode === "focus" && ctr.enabled) ctr.update();
    R3.render(scene, cam);
  }
  loop();
  return { room, fly, focusOn, unfocus, compare, refresh, pause: v => { paused = v; if (!v) clock.getDelta(); } };
}

/* ================================================================ rooms & UI ===================================== */
let zone = null, started = false;
function setZone(z, quiet) {
  const first = !st.zones[z]; st.zones[z] = true; save();
  zone = z; closePlanet(true);
  document.querySelectorAll(".zones button").forEach(b => b.setAttribute("aria-current", b.dataset.z === z ? "true" : "false"));
  $("missions").hidden = z !== "cmd"; $("gates").hidden = z !== "challenge"; $("arpad").hidden = z !== "ar"; $("dock").hidden = z !== "planets";
  document.body.classList.toggle("dock-open", z === "planets");
  document.body.classList.toggle("sheet-open", z !== "planets");
  const zt = $("ztitle"); zt.textContent = ZN[z].name; zt.hidden = false; zt.style.animation = "none"; void zt.offsetWidth; zt.style.animation = "";
  clearTimeout(setZone.t); setZone.t = setTimeout(() => { zt.hidden = true; }, 2600);
  if (G) G.room(z); else window.scrollTo(0, 0);
  if (first && !quiet) raed("p3s-" + z, LN[z], z === "challenge" ? "cheer" : "point");
}
document.querySelectorAll(".zones button").forEach(b => b.addEventListener("click", () => { if (b.dataset.z !== zone || $("pinfo").hidden === false) setZone(b.dataset.z); }));
function hint() {
  const m = missions(); const next = m.findIndex(x => !x.ok);
  const tips = { cmd: "اضغط على كوكب في الخريطة لتزوره، أو اذهب إلى غرفة الكواكب.", planets: "اضغط على كوكب، وراقبه جيدًا، ثم صنّفه: صخري أم غازي؟", challenge: "اضغط على بوابة لتبدأ التحدي.", ar: "اضغط زر الانطلاق، وضع النظام الشمسي في غرفتك." };
  raed("", "بيبو يقول: " + (tips[zone] || "") + (next >= 0 ? " مهمتك التالية: " + m[next].t + "." : " أكملت كل المهمات!"), "think");
}

/* planet dock */
function dock() {
  const d = $("dock"); d.innerHTML = "";
  PL.forEach((p, i) => {
    const c = st.cls[p.id], b = U.el("button", "pchip" + (c ? " " + c : st.seen[p.id] ? " seen" : "")); b.type = "button";
    b.setAttribute("aria-label", p.ar + "، الكوكب " + ORD[i] + " من الشمس" + (c ? "، " + (c === "rock" ? "صخري" : "غازي") : ""));
    b.innerHTML = '<img alt="" src="img/pl_' + p.id + '.webp"><span class="n"></span><span class="m"></span>';
    b.querySelector(".n").textContent = U.ar(i + 1); b.querySelector(".m").textContent = p.ar;
    b.addEventListener("click", () => goPlanet(i)); d.appendChild(b);
  });
}

/* planet card */
let cur = -1;
function goPlanet(i) { if (zone !== "planets") { setZone("planets", true); setTimeout(() => openPlanet(i), G ? 1150 : 0); } else openPlanet(i); }
function openPlanet(i) {
  const p = PL[i]; cur = i;
  if (zone !== "planets") setZone("planets", true);
  $("dock").hidden = true; document.body.classList.add("sheet-open"); document.body.classList.remove("dock-open");
  $("pi-order").textContent = "الكوكب " + ORD[i] + " من الشمس";
  $("pi-name").textContent = p.ar; $("pi-en").textContent = p.en;
  $("pi-size").textContent = p.sizeTxt; $("pi-look").textContent = p.look; $("pi-fact").textContent = p.fact;
  const px = Math.max(3, Math.min(110, 9 * p.size)); $("pi-bar").style.cssText = "width:" + px + "px;height:" + px + "px;background:" + p.color;
  const box = $("pinfo"); box.hidden = false;
  box.querySelectorAll(".pi-rows li, .pi-q").forEach(li => { li.style.animation = "none"; void li.offsetWidth; li.style.animation = ""; });
  const done = st.cls[p.id];
  $("pi-q").hidden = !!done; $("pi-fb").hidden = true; $("pi-fun").hidden = !done;
  if (done) $("pi-fun").textContent = "💡 هل تعلم؟ " + p.fun;
  $("pi-big").hidden = st.big; $("pi-ring").hidden = st.ring; $("pi-cmp").hidden = p.id === "earth"; $("pi-cmp").setAttribute("aria-pressed", "false");
  if (!st.seen[p.id]) { st.seen[p.id] = true; save(); hud(); }
  if (G) G.focusOn(i);
  U.say("voice/p3s-pl-" + p.id + ".mp3"); $("comm").hidden = true;
  box.scrollTop = 0;
}
function closePlanet(silent) {
  if ($("pinfo").hidden) return; $("pinfo").hidden = true; cur = -1; U.stopVoice();
  if (zone === "planets") { $("dock").hidden = false; document.body.classList.remove("sheet-open"); document.body.classList.add("dock-open"); }
  if (G) silent ? G.unfocus(true) : G.unfocus();
}
$("pi-x").addEventListener("click", () => closePlanet());
document.addEventListener("keydown", e => { if (e.key !== "Escape") return; if (!$("arview").hidden) closeAR(); else if (!$("ch").hidden) closeCh(); else if (!$("pinfo").hidden) closePlanet(); });
document.querySelectorAll("#pi-q [data-t]").forEach(b => b.addEventListener("click", () => {
  const p = PL[cur]; if (!p) return; const fb = $("pi-fb"); fb.hidden = false;
  if (b.dataset.t === p.t) {
    st.cls[p.id] = p.t; save(); U.sfx.right(); beep();
    fb.className = "fb good"; fb.textContent = "⭐ " + LN[p.t];
    $("pi-q").hidden = true; $("pi-fun").hidden = false; $("pi-fun").textContent = "💡 هل تعلم؟ " + p.fun;
    U.say("voice/p3s-fun-" + p.id + ".mp3"); hud();
  } else {
    U.sfx.wrong(); fb.className = "fb bad";
    fb.textContent = p.t === "rock" ? "انظر جيدًا: هل ترى سطحًا صلبًا وحُفرًا وتربة؟ هذا يدل على الصخر." : "انظر جيدًا: كرة ضخمة بأحزمة من الغاز، ولا سطح صلب لها.";
  }
}));
$("pi-big").addEventListener("click", () => {
  const p = PL[cur], fb = $("pi-fb"); fb.hidden = false;
  if (p.id === "jupiter") { st.big = true; save(); U.sfx.win(); U.confetti(1400); fb.className = "fb good"; fb.textContent = "🏆 " + LN.big; $("pi-big").hidden = true; U.say("voice/p3s-big.mp3"); hud(); }
  else { U.sfx.wrong(); fb.className = "fb bad"; fb.textContent = p.size > 3 ? "«" + p.ar + "» عملاق كبير، لكن قارنه بالمشتري: أيّهما أكبر؟" : "«" + p.ar + "» ليس أكبرها. ابحث بين العمالقة الغازية."; }
});
$("pi-ring").addEventListener("click", () => {
  const p = PL[cur], fb = $("pi-fb"); fb.hidden = false;
  if (p.id === "saturn") { st.ring = true; save(); U.sfx.win(); U.confetti(1400); fb.className = "fb good"; fb.textContent = "💍 " + LN.ring; $("pi-ring").hidden = true; U.say("voice/p3s-ring.mp3"); hud(); }
  else { U.sfx.wrong(); fb.className = "fb bad"; fb.textContent = "لا أرى حلقات عريضة واضحة حول «" + p.ar + "». ابحث عن كوكب تحيط به حلقات لامعة."; }
});
$("pi-cmp").addEventListener("click", () => { const on = $("pi-cmp").getAttribute("aria-pressed") !== "true"; $("pi-cmp").setAttribute("aria-pressed", on ? "true" : "false"); if (G) G.compare(on); else U.toast(PL[cur].sizeTxt, 4000); });
$("pi-say").addEventListener("click", () => { const p = PL[cur]; if (p) U.say("voice/p3s-" + (st.cls[p.id] ? "fun-" : "pl-") + p.id + ".mp3", "", true); });
$("pi-ar").addEventListener("click", () => { const p = PL[cur]; if (p) startAR(p.id); });

/* ================================================================ challenges (HTML) ============================== */
function chip(p) { const b = U.el("button", "chip"); b.type = "button"; b.dataset.id = p.id; b.dataset.t = p.t; b.innerHTML = '<img alt="" src="img/pl_' + p.id + '.webp"><span></span>'; b.lastChild.textContent = p.ar; b.setAttribute("aria-label", p.ar); return b; }
/* drag a chip, or tap it then tap the place (also with the keyboard) */
function dnd(root, onDrop) {
  let sel = null, drag = null;
  const unsel = () => { if (sel) sel.classList.remove("sel"); sel = null; };
  const tgtAt = (x, y) => { const el = document.elementFromPoint(x, y); const t = el && el.closest("[data-drop]"); return t && root.contains(t) ? t : null; };
  function tap(el) {
    const t = el.closest("[data-drop]"), c = el.closest(".chip");
    if (c && !c.classList.contains("ok")) {
      if (sel === c) { unsel(); return; }
      if (sel && t && t.dataset.drop !== "tray" && c.parentNode === t) { const s = sel; unsel(); onDrop(s, t); return; }
      unsel(); sel = c; c.classList.add("sel"); U.sfx.drop(); return;
    }
    if (t && sel) { const s = sel; unsel(); onDrop(s, t); }
  }
  root.addEventListener("pointerdown", e => { const c = e.target.closest(".chip"); drag = { x: e.clientX, y: e.clientY, c: c && !c.classList.contains("ok") ? c : null, moved: false, g: null, target: e.target }; });
  root.addEventListener("pointermove", e => {
    if (!drag || !drag.c) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { drag.moved = true; drag.g = drag.c.cloneNode(true); drag.g.classList.add("ghost"); drag.g.classList.remove("sel"); document.body.appendChild(drag.g); drag.c.style.opacity = ".35"; try { root.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } }
    if (drag.moved) { e.preventDefault(); drag.g.style.left = e.clientX + "px"; drag.g.style.top = e.clientY + "px"; root.querySelectorAll(".over").forEach(o => o.classList.remove("over")); const t = tgtAt(e.clientX, e.clientY); if (t) t.classList.add("over"); }
  });
  root.addEventListener("pointerup", e => {
    const d = drag; drag = null; if (!d) return; root.querySelectorAll(".over").forEach(o => o.classList.remove("over"));
    if (d.moved) { d.g.remove(); d.c.style.opacity = ""; unsel(); const t = tgtAt(e.clientX, e.clientY); if (t) onDrop(d.c, t); root.dataset.skip = "1"; return; }
    tap(d.target); root.dataset.skip = "1";
  });
  root.addEventListener("pointercancel", () => { if (drag && drag.g) { drag.g.remove(); drag.c.style.opacity = ""; } drag = null; });
  root.addEventListener("click", e => { if (root.dataset.skip) { delete root.dataset.skip; return; } if (e.detail === 0) tap(e.target); });
}
function closeCh() { $("ch").hidden = true; $("ch-body").innerHTML = ""; U.stopVoice(); }
$("ch-x").addEventListener("click", closeCh);
document.querySelectorAll(".gate").forEach(g => g.addEventListener("click", () => openChallenge(g.dataset.c)));
function chFb(cls, t) { const f = $("ch-fb"); f.hidden = !t; f.className = "fb " + cls; f.textContent = t || ""; }
function chWin(key, text) {
  const first = !st.ch[key]; st.ch[key] = true; save(); hud(); U.sfx.win(); U.confetti(2200); beep();
  chFb("good", "🏆 " + text + (first ? " ⭐⭐⭐" : "")); U.say("voice/p3s-" + key + ".mp3");
  const b = U.el("button", "st-btn", "ارجع إلى غرفة التحديات ←"); b.type = "button"; b.style.marginTop = "10px"; b.addEventListener("click", closeCh); $("ch-body").appendChild(b); b.focus();
}
function openChallenge(k) {
  if (zone !== "challenge") setZone("challenge", true);
  $("ch").hidden = false; chFb("", ""); const body = $("ch-body"); body.innerHTML = "";
  if (k === "order") {
    $("ch-h").textContent = "🚂 تحدي ترتيب الكواكب";
    $("ch-ask").textContent = "رتّب الكواكب من الأقرب إلى الأبعد عن الشمس: اسحب كل كوكب إلى مكانه، أو اضغط عليه ثم اضغط على المكان.";
    const lane = U.el("div", "lane"), sun = U.el("div", "sunball", "الشمس"); lane.appendChild(sun);
    const slots = PL.map((p, i) => { const s = U.el("button", "slot"); s.type = "button"; s.dataset.drop = "slot"; s.dataset.i = i; s.setAttribute("aria-label", "المكان " + ORD[i] + " من الشمس"); s.textContent = U.ar(i + 1); lane.appendChild(s); return s; });
    const tray = U.el("div", "tray"); tray.dataset.drop = "tray"; U.shuffle(PL.slice()).forEach(p => tray.appendChild(chip(p)));
    const go = U.el("button", "st-btn big", "✔️ تحقّق من الترتيب"); go.type = "button"; go.disabled = true; go.style.marginTop = "10px";
    const wrap = U.el("div"); wrap.appendChild(lane); wrap.appendChild(tray); body.appendChild(wrap); body.appendChild(go);
    const fill = () => { go.disabled = slots.some(s => !s.querySelector(".chip")); };
    dnd(wrap, (c, t) => {
      const from = c.parentNode;
      if (t.dataset.drop === "tray") { if (from !== tray) tray.appendChild(c); }
      else if (t !== from) {
        const old = t.querySelector(".chip"); if (old && old.classList.contains("ok")) return;
        if (old) { if (from.dataset.drop === "slot") from.appendChild(old); else tray.appendChild(old); }
        t.textContent = ""; t.appendChild(c);
      }
      slots.forEach((s, i) => { s.classList.remove("right", "wrong"); if (!s.querySelector(".chip")) s.textContent = U.ar(i + 1); });
      U.sfx.drop(); fill();
    });
    go.addEventListener("click", () => {
      let ok = 0; slots.forEach((s, i) => { const c = s.querySelector(".chip"); const r = c && c.dataset.id === PL[i].id; s.classList.toggle("right", !!r); s.classList.toggle("wrong", !r); if (r) { ok++; c.classList.add("ok"); } });
      if (ok === 8) { go.remove(); chWin("order", LN.order); return; }
      U.sfx.wrong(); chFb("bad", "رتّبت " + U.ar(ok) + " من ٨ في مكانها الصحيح. الكواكب في الأماكن الحمراء ترجع إليك: فكّر، من الأقرب إلى الشمس؟");
      setTimeout(() => { slots.forEach((s, i) => { const c = s.querySelector(".chip"); if (c && !c.classList.contains("ok")) { tray.appendChild(c); s.textContent = U.ar(i + 1); s.classList.remove("wrong"); } }); fill(); }, 1400);
    });
  } else if (k === "sort") {
    $("ch-h").textContent = "🪨 تحدي تصنيف الكواكب ☁️";
    $("ch-ask").textContent = "صنّف كل كوكب: صخري أم عملاق غازي؟ اسحبه إلى السلة الصحيحة، أو اضغط عليه ثم اضغط على السلة.";
    const bins = U.el("div", "bins");
    const mk = (t, title) => { const b = U.el("div", "bin " + t); b.dataset.drop = t; b.setAttribute("role", "button"); b.tabIndex = 0; b.setAttribute("aria-label", title); const h = U.el("h3", "", title); b.appendChild(h); b.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.click(); } }); return b; };
    bins.appendChild(mk("rock", "🪨 كواكب صخرية")); bins.appendChild(mk("gas", "☁️ عمالقة غازية"));
    const tray = U.el("div", "tray"); tray.dataset.drop = "tray"; U.shuffle(PL.slice()).forEach(p => tray.appendChild(chip(p)));
    const wrap = U.el("div"); wrap.appendChild(tray); wrap.appendChild(bins); body.appendChild(wrap);
    dnd(wrap, (c, t) => {
      if (t.dataset.drop === "tray") return;
      const p = PL.filter(x => x.id === c.dataset.id)[0];
      if (t.dataset.drop === p.t) { t.appendChild(c); c.classList.add("ok"); U.sfx.right(); chFb("good", "أحسنت! «" + p.ar + "» " + (p.t === "rock" ? "كوكب صخري له سطح صلب." : "عملاق غازي بلا سطح صلب."));
        if (wrap.querySelectorAll(".bin .chip").length === 8) chWin("sort", LN.sort); }
      else { U.sfx.wrong(); c.classList.remove("shake"); void c.offsetWidth; c.classList.add("shake"); chFb("bad", p.t === "rock" ? "فكّر: «" + p.ar + "» قريب من الشمس، وله سطح صلب." : "فكّر: «" + p.ar + "» بعيد عن الشمس، وهو كرة ضخمة من الغاز."); }
    });
  } else {
    $("ch-h").textContent = "❓ اختبار العمالقة"; $("ch-ask").textContent = "اختر الإجابة الصحيحة. إذا أخطأت فاقرأ التلميح وحاول مرة أخرى.";
    const Q = [
      { s: "أيّ هذه الكواكب عملاق غازي؟", o: ["المريخ", "نبتون", "عطارد", "الأرض"], a: 1, f: ["المريخ كوكب صخري.", "صحيح! نبتون عملاق غازي.", "عطارد كوكب صخري.", "الأرض كوكب صخري."] },
      { s: "ما أكبر كواكب المجموعة الشمسية؟", o: ["زحل", "الأرض", "المشتري", "أورانوس"], a: 2, f: ["زحل كبير، لكنه ثاني أكبرها.", "الأرض صغيرة مقارنة بالعمالقة.", "أحسنت! عرض المشتري 11 ضعف عرض الأرض تقريبًا.", "أورانوس أصغر من المشتري وزحل."] },
      { s: "أيّ كوكب تحيط به حلقات عريضة لامعة؟", o: ["الزهرة", "زحل", "المريخ", "عطارد"], a: 1, f: ["الزهرة بلا حلقات.", "صحيح! حلقات زحل من الثلج والصخر.", "المريخ بلا حلقات.", "عطارد بلا حلقات."] },
      { s: "أين تقع الكواكب الصخرية الأربعة؟", o: ["قريبة من الشمس", "بعيدة عن الشمس", "داخل الشمس", "حول القمر"], a: 0, f: ["صحيح! عطارد والزهرة والأرض والمريخ هي الأقرب.", "البعيدة هي العمالقة الغازية.", "لا توجد كواكب داخل الشمس.", "الكواكب تدور حول الشمس، لا حول القمر."] },
      { s: "كم عملاقًا غازيًا في المجموعة الشمسية؟", o: ["٢", "٤", "٦", "٨"], a: 1, f: ["عدّها مرة أخرى: المشتري وزحل و…", "أحسنت! المشتري وزحل وأورانوس ونبتون.", "الكواكب كلها ٨: نصفها صخري ونصفها غازي.", "هذا عدد الكواكب كلها، ونصفها فقط غازي."] }
    ];
    let qi = 0, first = 0, tried = false;
    const show = () => {
      body.innerHTML = ""; chFb("", ""); tried = false; const q = Q[qi];
      body.appendChild(U.el("p", "qz-n", "السؤال " + U.ar(qi + 1) + " من " + U.ar(Q.length))); body.appendChild(U.el("p", "qz-stem", q.s));
      const box = U.el("div", "qz-opts"); body.appendChild(box);
      q.o.forEach((t, j) => { const b = U.el("button", "opt2", t); b.type = "button"; box.appendChild(b);
        b.addEventListener("click", () => {
          if (b.classList.contains("wrong") || box.dataset.done) return;
          if (j === q.a) { if (!tried) first++; b.classList.add("right"); box.dataset.done = "1"; U.sfx.right(); chFb("good", q.f[j]);
            setTimeout(() => { qi++; if (qi < Q.length) show(); else { body.innerHTML = ""; body.appendChild(U.el("p", "qz-stem", "أجبت من المحاولة الأولى عن " + U.ar(first) + " من " + U.ar(Q.length) + " أسئلة.")); chWin("quiz", LN.quiz); } }, 1500); }
          else { tried = true; b.classList.add("wrong"); U.sfx.wrong(); chFb("bad", q.f[j]); }
        }); });
      box.firstChild.focus();
    };
    show();
  }
  const f = $("ch").querySelector(".chip, .opt2, .st-btn"); if (f) f.focus();
}

/* ================================================================ WebAR (model-viewer) ========================== */
let mvReady = null;
function loadMV() { return mvReady || (mvReady = new Promise((res, rej) => { const s = document.createElement("script"); s.type = "module"; s.src = MV_URL; s.onload = res; s.onerror = () => { mvReady = null; rej(); }; document.head.appendChild(s); })); }
function startAR(single) {
  const box = $("arview"); box.hidden = false; box.className = "arview"; box.innerHTML = '<p class="av-note"><span class="spin" aria-hidden="true"></span> نجهّز النموذج ثلاثي الأبعاد…</p>';
  if (G) G.pause(true); stopMusic(); U.stopVoice(); whoosh(0.8);
  loadMV().then(() => buildMV(box, single), () => { box.innerHTML = ""; const n = U.el("p", "av-note", "تعذّر تحميل الواقع المعزز. تأكد من الإنترنت ثم جرّب مرة أخرى."); box.appendChild(n); addBack(box); });
}
function addBack(parent) { const b = U.el("button", "st-btn ghost", "🏠 ارجع إلى المحطة"); b.type = "button"; b.addEventListener("click", closeAR); const top = U.el("div", "av-top"); top.appendChild(b); parent.appendChild(top); return top; }
function buildMV(box, single) {
  box.innerHTML = "";
  const sp = single ? PL.filter(p => p.id === single)[0] : null;
  const mv = document.createElement("model-viewer");
  mv.setAttribute("src", single ? "models/" + single + ".glb" : "models/solar.glb");
  mv.setAttribute("alt", single ? "مجسم ثلاثي الأبعاد لكوكب " + sp.ar : "مجسم ثلاثي الأبعاد للنظام الشمسي: الشمس والكواكب الثمانية بترتيبها");
  ["ar", "camera-controls", "autoplay"].forEach(a => mv.setAttribute(a, ""));
  if (single) mv.setAttribute("auto-rotate", "");
  mv.setAttribute("ar-modes", "webxr scene-viewer quick-look"); mv.setAttribute("ar-placement", "floor"); mv.setAttribute("ar-scale", "auto");
  mv.setAttribute("touch-action", "pan-y"); mv.setAttribute("shadow-intensity", "1"); mv.setAttribute("exposure", "1.15"); mv.setAttribute("environment-image", "neutral");
  const ORBIT = single ? "0deg 75deg auto" : "20deg 55deg 4.6m"; mv.setAttribute("camera-orbit", ORBIT); mv.setAttribute("interaction-prompt", "auto");
  const top = addBack(mv);
  const card = U.el("div", "glass av-card"); card.hidden = true; card.setAttribute("aria-live", "polite"); mv.appendChild(card);
  let selId = null;
  function info(id) {
    const i = PL.findIndex(p => p.id === id); card.innerHTML = ""; card.hidden = false;
    if (id === "sun") { card.appendChild(U.el("h3", "", "☀️ الشمس")); card.appendChild(U.el("p", "", "نجم يضيء بنفسه، في مركز المجموعة الشمسية، وتدور حوله الكواكب الثمانية.")); }
    else { const p = PL[i]; card.appendChild(U.el("h3", "", p.ar + " · " + p.en)); card.appendChild(U.el("p", "", "الكوكب " + ORD[i] + " من الشمس · " + (p.t === "rock" ? "🪨 صخري" : "☁️ عملاق غازي")));
      card.appendChild(U.el("p", "", "📏 " + p.sizeTxt)); card.appendChild(U.el("p", "", "🎨 " + p.look)); card.appendChild(U.el("p", "", "🔬 " + p.fact)); }
    const x = U.el("button", "x", "✕"); x.type = "button"; x.setAttribute("aria-label", "أغلق البطاقة"); x.addEventListener("click", () => { card.hidden = true; mark(null); }); card.appendChild(x);
  }
  function mark(id) { selId = id; mv.querySelectorAll(".hs, .av-strip .pchip").forEach(h => h.classList.toggle("on", h.dataset.id === id)); }
  function select(id) {
    mark(id); info(id); beep();
    if (id !== "sun") U.say("voice/p3s-pl-" + id + ".mp3", "", true);
    if (!st.ar && !mv.canActivateAR) { st.ar = true; save(); hud(); }
    const h = HOT[id]; if (h && !single) { const o = mv.getCameraOrbit(); mv.cameraTarget = h[0] + "m " + (h[1] - 0.05) + "m " + h[2] + "m"; mv.cameraOrbit = o.theta + "rad " + o.phi + "rad " + (id === "sun" ? 1.8 : 1.1) + "m"; }
  }
  const tb = (t, f, extra) => { const b = U.el("button", "st-btn ghost", t); b.type = "button"; b.addEventListener("click", f); if (extra) extra(b); top.appendChild(b); return b; };
  if (!single) {
    tb("🏷️ الأسماء", () => { const off = box.classList.toggle("nonames"); nb.setAttribute("aria-pressed", off ? "false" : "true"); }, b => b.setAttribute("aria-pressed", "true"));
    var nb = top.lastChild;
    Object.keys(HOT).forEach(id => { const p = PL.filter(x => x.id === id)[0]; const h = U.el("button", "hs", p ? p.ar : "☀️ الشمس"); h.type = "button"; h.slot = "hotspot-" + id; h.dataset.id = id;
      h.dataset.position = HOT[id].join("m ") + "m"; h.dataset.normal = "0m 1m 0m"; h.addEventListener("click", () => select(id)); mv.appendChild(h); });
    const strip = U.el("div", "av-strip"); PL.forEach((p, i) => { const b = U.el("button", "pchip"); b.type = "button"; b.dataset.id = p.id; b.innerHTML = '<img alt="" src="img/pl_' + p.id + '.webp"><span class="n"></span><span></span>'; b.querySelector(".n").textContent = U.ar(i + 1); b.lastChild.textContent = p.ar; b.addEventListener("click", () => select(p.id)); strip.appendChild(b); }); mv.appendChild(strip);
  }
  tb("🔊 صوت", () => { if (selId && selId !== "sun") U.say("voice/p3s-pl-" + selId + ".mp3", "", true); else if (single) U.say("voice/p3s-pl-" + single + ".mp3", "", true); else U.say("voice/p3s-ar.mp3", "", true); });
  tb("↺ إعادة الضبط", () => { mv.cameraTarget = "auto"; mv.cameraOrbit = ORBIT; mv.fieldOfView = "auto"; card.hidden = true; mark(null); if (mv.resetTurntableRotation) mv.resetTurntableRotation(); });
  const note = U.el("p", "av-note", single ? "أدِر الكوكب بإصبعك وكبّره." : "اضغط على اسم كوكب أو على صورته في الأسفل لتعرفه."); mv.appendChild(note);
  let noteT = 0; const say = t => { note.textContent = t; note.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { note.hidden = true; }, 9000); }; say(note.textContent);
  const arb = U.el("button", "st-btn big av-ar", single ? "📷 ضعه على طاولتك" : "📷 ضع النظام الشمسي في غرفتك"); arb.type = "button"; arb.slot = "ar-button"; mv.appendChild(arb);
  mv.addEventListener("ar-status", e => {
    if (e.detail.status === "session-started") { st.ar = true; save(); hud(); say("حرّك الجوال ببطء ووجّهه إلى الأرض، ثم اضغط لتضع النموذج. اقترب منه، واضغط على كوكب، وكبّره بإصبعين."); }
    if (e.detail.status === "failed") say("تعذّر تشغيل الواقع المعزز على هذا الجهاز. أدِر النموذج بإصبعك أو بالفأرة.");
  });
  mv.addEventListener("load", () => { if (!mv.canActivateAR) say("هذا الجهاز لا يعرض الواقع المعزز، فأدِر النموذج بالفأرة أو بإصبعك وكبّره. افتح الصفحة على جوال لتضعه في غرفتك."); if (single) { info(single); mark(single); } });
  mv.setAttribute("dir", "ltr"); /* model-viewer places hotspots in LTR; our own text stays RTL */
  Array.prototype.forEach.call(mv.children, c => c.setAttribute("dir", "rtl"));
  box.appendChild(mv);
  U.say(single ? "voice/p3s-pl-" + single + ".mp3" : "voice/p3s-ar.mp3");
  top.firstChild.focus();
}
function closeAR() { const b = $("arview"); b.hidden = true; b.innerHTML = ""; U.stopVoice(); if (G) G.pause(false); startMusic(); }
$("ar-go").addEventListener("click", () => startAR(null));

/* ================================================================ the end ======================================= */
function finish() {
  closePlanet(true); closeCh(); U.say("voice/p3s-end.mp3");
  const ov = U.el("div", "st-ov"), dlg = U.el("div", "glass ch-box"); dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "end-t"); dlg.style.textAlign = "center";
  const im = U.el("img"); im.src = "img/raed_cheer.webp"; im.alt = "رائد يحتفل"; im.style.cssText = "width:130px;height:130px;object-fit:contain"; dlg.appendChild(im);
  const h = U.el("h2", "", "🏅 أنت رائد فضاء العمالقة!"); h.id = "end-t"; dlg.appendChild(h);
  dlg.appendChild(U.el("p", "", "اكتشفت أن الكواكب الأربعة القريبة من الشمس صخرية، والأربعة البعيدة عمالقة غازية، وأن المشتري أكبرها، وأن زحل صاحب الحلقات الواضحة. جمعت " + U.ar(starN()) + " نجمة ⭐"));
  const a = U.el("a", "st-btn big", "حلّ تقييم محطة العمالقة ←"); a.href = "assessment.html?id=path3"; a.style.cssText = "width:100%;text-decoration:none;margin-top:8px"; dlg.appendChild(a);
  const back = U.el("button", "st-btn ghost", "ارجع إلى الكتاب"); back.type = "button"; back.style.cssText = "width:100%;margin-top:8px"; back.addEventListener("click", () => U.backToBook(P3.page)); dlg.appendChild(back);
  const stay = U.el("button", "st-btn ghost", "ابقَ في المحطة"); stay.type = "button"; stay.style.cssText = "width:100%;margin-top:8px"; stay.addEventListener("click", () => ov.remove()); dlg.appendChild(stay);
  ov.appendChild(dlg); document.body.appendChild(ov); U.sfx.win(); U.confetti(3200); a.focus();
}

/* ================================================================ start ========================================= */
$("i-listen").addEventListener("click", () => { actx(); U.say("voice/p3s-welcome.mp3", "", true); });
$("go").addEventListener("click", () => {
  if (started) return; started = true; actx(); startMusic(); U.stopVoice();
  try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") DeviceOrientationEvent.requestPermission().catch(() => {}); } catch (e) { /* not needed */ }
  $("intro").hidden = true;
  const arrive = () => {
    $("hud").hidden = false; $("zones").hidden = false; hud();
    setZone("cmd", true); raed("p3s-hub", LN.hub, "hello");
  };
  if (G) G.fly(arrive); else arrive();
});
(async function boot() {
  try {
    const fontsReady = document.fonts && document.fonts.load ? Promise.race([document.fonts.load("700 40px " + HEAD), new Promise(r => setTimeout(r, 2500))]) : null;
    await fontsReady;
    const test = document.createElement("canvas"); if (!(test.getContext("webgl2") || test.getContext("webgl"))) throw new Error("no webgl");
    G = await build3D();
  } catch (e) {
    G = null; document.body.classList.add("is-flat");
  }
  $("go").disabled = false; $("loadline").hidden = true;
  if (st.done || cnt(st.seen)) $("go").textContent = "🚀 أكمل المهمة";
})();
