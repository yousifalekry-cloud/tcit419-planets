/* «رائد الفضاء: مهمة إنقاذ الكواكب» - path 1's 3D adventure (vr.html). Own code (three.js), no outside models.
   menu → story → the ship's deck (hub) → eight planet missions in order → the solar-system map is fixed → certificate.
   Progress is kept in this browser only (localStorage "ranger-v1"; ?reset=1 starts again). */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeHero } from "./hero.js";
import * as WD from "./worlds.js";
import * as UI from "./games.js";

const D = window.RANGER, MS = D.missions;
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const coarse = matchMedia("(pointer: coarse)").matches;

/* ---------- progress ---------- */
const KEY = "ranger-v1";
if (/[?&]reset=1/.test(location.search)) localStorage.removeItem(KEY);
const fresh = () => ({ unlocked: 0, done: MS.map(() => false), got: {}, scanned: {}, devs: {}, secrets: {}, energy: 0, crystals: 0, badges: [], lab: {}, mapFixed: false, story: false, name: "",
  settings: { music: true, sfx: true, voice: true, quality: coarse ? "low" : "high" } });
let S; try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { S = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };
window.RANGER_STATE = () => S; // for testing

/* ---------- audio: music pad, effects, Raed's voice ---------- */
let AC = null, musicG, sfxG, musicNodes = [];
function audioInit() {
  if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  musicG = AC.createGain(); musicG.gain.value = S.settings.music ? 0.13 : 0; musicG.connect(AC.destination);
  sfxG = AC.createGain(); sfxG.gain.value = S.settings.sfx ? 0.5 : 0; sfxG.connect(AC.destination);
  const lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 0.6; lp.connect(musicG);
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 380; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]];
  const voices = [0, 1, 2].map(() => { const o1 = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(); o1.type = "sawtooth"; o2.type = "triangle"; o2.detune.value = 7; g.gain.value = 0.12; o1.connect(g); o2.connect(g); g.connect(lp); o1.start(); o2.start(); return [o1, o2]; });
  let ci = 0; const step = () => { const c = chords[ci++ % 4]; voices.forEach(([a, b], k) => { a.frequency.setTargetAtTime(c[k] / 2, AC.currentTime, 1.2); b.frequency.setTargetAtTime(c[k], AC.currentTime, 1.2); }); };
  step(); setInterval(step, 7000);
  const sp = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  setInterval(() => { if (!S.settings.music || Math.random() < 0.4) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = sp[Math.random() * 6 | 0];
    g.gain.setValueAtTime(0, AC.currentTime); g.gain.linearRampToValueAtTime(0.05, AC.currentTime + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + 2.5); o.connect(g); g.connect(musicG); o.start(); o.stop(AC.currentTime + 2.6); }, 1900);
}
function tone(f, d, type = "sine", v = 0.3, at = 0, slide) {
  if (!AC || !S.settings.sfx) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(sfxG); o.start(t); o.stop(t + d + 0.05);
}
function noise(d, v = 0.2, f0 = 400, f1 = 3000) {
  if (!AC || !S.settings.sfx) return; const n = AC.createBufferSource(), b = AC.createBuffer(1, AC.sampleRate * d, AC.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; n.buffer = b; const bp = AC.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(f0, AC.currentTime); bp.frequency.exponentialRampToValueAtTime(f1, AC.currentTime + d); bp.Q.value = 1.4;
  const g = AC.createGain(); g.gain.setValueAtTime(v, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d); n.connect(bp); bp.connect(g); g.connect(sfxG); n.start();
}
const SFX = {
  tick: () => tone(880, 0.06, "triangle", 0.15),
  ok: () => { tone(660, 0.12, "triangle", 0.25); tone(990, 0.16, "triangle", 0.22, 0.08); },
  no: () => tone(220, 0.25, "sine", 0.18, 0, 170),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, "triangle", 0.22, i * 0.09)),
  crystal: () => { [1318, 1760, 2093].forEach((f, i) => tone(f, 0.35, "sine", 0.18, i * 0.06)); },
  jump: () => tone(300, 0.18, "sine", 0.12, 0, 520),
  land: () => noise(0.12, 0.08, 300, 120),
  scan: () => { tone(400, 1.6, "sawtooth", 0.05, 0, 1600); noise(1.4, 0.05, 2000, 6000); },
  warp: () => { noise(1.2, 0.35, 200, 4000); tone(120, 1.2, "sawtooth", 0.08, 0, 900); },
  beep: () => { tone(1200, 0.07, "square", 0.08); tone(1600, 0.07, "square", 0.08, 0.09); },
  badge: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.4, "sine", 0.2, i * 0.11)),
  device: () => { tone(180, 0.5, "sawtooth", 0.08, 0, 360); tone(540, 0.3, "triangle", 0.12, 0.35); },
};
const sfx = (n) => SFX[n] && SFX[n]();
let VO = null, voKey = "";
function voice(key, soft) {
  if (!S.settings.voice) return; if (soft && VO && !VO.paused && !VO.ended) return;
  if (VO) VO.pause(); VO = new Audio("voice/r-" + key + ".mp3"); voKey = key; VO.play().catch(() => {});
}

/* ---------- Raed speaks (box + voice) ---------- */
let sayT = 0;
const POSE = { hello: "raed_hello", point: "raed_point", think: "raed_think", cheer: "raed_cheer" };
function say(key, text, pose = "hello", ms) {
  $("say-t").textContent = text; $("say-i").src = "img/" + POSE[pose] + ".webp"; $("say").hidden = false;
  clearTimeout(sayT); sayT = setTimeout(() => { $("say").hidden = true; }, ms || Math.max(5000, text.length * 95));
  if (key) voice(key);
}
function toast(t) { const d = document.createElement("p"); d.textContent = t; $("toast").appendChild(d); setTimeout(() => d.remove(), 2600); }

/* ---------- renderer, scene, camera ---------- */
const canvas = $("gl");
let renderer, composer, bloom, scene, cam, rig, hero, env;
function hasGL() { try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; } }
function setupGL() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: S.settings.quality === "high", powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.xr.enabled = true;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x02040c);
  cam = new THREE.PerspectiveCamera(58, 1, 0.1, 2500); rig = new THREE.Group(); rig.add(cam); scene.add(rig);
  const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, cam));
  bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.6, 0.55, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
  hero = makeHero(); hero.setEnv(env); scene.add(hero.root, hero.blob);
  applyQuality(); resize(); addEventListener("resize", resize);
}
function applyQuality() {
  const hi = S.settings.quality === "high";
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 1.75 : 1.2));
  renderer.shadowMap.enabled = hi; bloom.enabled = true; bloom.resolution.set(hi ? 512 : 256, hi ? 512 : 256);
  scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  if (musicG) musicG.gain.value = S.settings.music ? 0.13 : 0; if (sfxG) sfxG.gain.value = S.settings.sfx ? 0.5 : 0;
  if (!S.settings.voice && VO) VO.pause();
  $("mute").textContent = S.settings.music || S.settings.sfx || S.settings.voice ? "🔊" : "🔇";
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio());
  cam.aspect = w / h; cam.fov = w < h ? 68 : 58; cam.updateProjectionMatrix();
}

/* ---------- places ---------- */
let W = null, loc = "", MI = -1, mobj = null, inter = [], busy = false, paused = false;
const P = { pos: new THREE.Vector3(), vy: 0, ground: true, yaw: 0, heading: 0, speed: 0, landT: 0, airT: 0 };
const C = { yaw: 0, pitch: 0.32, dist: coarse ? 7.6 : 6.6, manualT: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
function disposeWorld() {
  if (!W) return; scene.remove(W.group); if (mobj) scene.remove(mobj.group);
  W.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); }); });
  W = null; mobj = null; inter = [];
}
function place(world, spot, faceTo) {
  disposeWorld(); W = world; scene.add(W.group);
  scene.fog = W.fog || null; scene.background = new THREE.Color(W.bg || 0x02040c);
  renderer.toneMappingExposure = W.exposure || 1;
  if (W.L) { W.L.dir.target.position.set(0, 0, 0); }
  if (spot) {
    P.pos.set(spot[0], 0, spot[1]); P.pos.y = W.h(spot[0], spot[1]); P.vy = 0; P.ground = true;
    const f = faceTo || [0, 0]; P.heading = Math.atan2(f[0] - spot[0], f[1] - spot[1]); hero.root.rotation.y = P.heading;
    C.yaw = P.heading + Math.PI; C.pitch = 0.32; snapCam();
  }
  hero.root.visible = hero.blob.visible = loc !== "menu";
}
async function travel(fn, msg) {
  if (busy) return; busy = true; sfx("warp");
  const w = $("warp"); w.classList.add("on"); if (msg) $("warp-t").textContent = msg;
  await wait(750); try { fn(); } catch (e) { console.error(e); }
  await wait(250); w.classList.remove("on"); busy = false;
}
function goMenu() {
  loc = "menu"; MI = -1; place(WD.buildMenu()); hero.root.visible = true; hero.blob.visible = true;
  P.pos.set(-1.6, 0, 3.2); hero.root.position.copy(P.pos); hero.root.rotation.y = 0.25; hero.setState("idle");
  showUI("menu"); menuButtons();
}
function goHub(after) {
  loc = "hub"; MI = -1; const w = WD.buildHub({ quality: S.settings.quality }); place(w, w.spots.spawn, [0, -1]);
  w.setRestored(S.done);
  const pt = WD.portal(0x56d8ff); pt.position.set(...[w.spots.portal[0], 0, w.spots.portal[1]]); w.group.add(pt); pt.userData.setActive(true);
  const nxt = nextMission(); const pl = WD.holo(nxt < 8 ? "البوابة ← " + MS[nxt].ar : "البوابة: خريطة الكواكب", { scale: 3 }); pl.position.set(w.spots.portal[0], 4.6, w.spots.portal[1]); w.group.add(pl);
  w.portalObj = pt;
  inter = [
    { pos: v3(-11, 0, 2), r: 2.4, label: "🧪 ادخل مختبر المعرفة", act: () => UI.lab() },
    { pos: v3(10.6, 0, 2), r: 2.6, label: "🏅 لوحة الإنجازات", act: () => UI.badges(S, cert) },
    { pos: v3(0, 0, 2.4), r: 2.2, label: "🗺️ خريطة الكواكب", act: () => UI.mapMenu(S, goMission) },
  ];
  W.guideTarget = () => v3(w.spots.portal[0], 0, w.spots.portal[1]);
  showUI("play"); tracker();
  if (after) after();
}
function nextMission() { const i = S.done.findIndex((d) => !d); return i < 0 ? 8 : Math.min(i, S.unlocked); }
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

function goMission(i) {
  if (i > S.unlocked && !S.done[i]) { say("locked", D.lines.locked, "think"); return; }
  travel(() => buildMission(i), "الانتقال إلى " + MS[i].ar + "…");
}
function buildMission(i) {
  const m = MS[i]; loc = "mission"; MI = i;
  const w = WD.buildPlanet(m.id, { quality: S.settings.quality }); place(w, w.spots.spawn, w.spots.terminal);
  const g = new THREE.Group(); scene.add(g); mobj = { group: g, crystals: [], m };
  S.got[m.id] = S.got[m.id] || [false, false, false];
  const marks = w.marks ? [0x5fb8ff, 0xf2f8ff, 0x6fe07a] : null;
  (w.crystals || []).forEach((c, k) => {
    if (S.got[m.id][k]) return;
    const cr = WD.crystal(marks ? marks[k] : 0x7fe3ff); const y = w.h(c[0], c[1]) + 1.0; cr.position.set(c[0], y, c[1]); g.add(cr);
    if (marks) { const t = WD.holo(m.marks[k], { scale: 1.3 }); t.position.y = 1.2; cr.add(t); }
    mobj.crystals.push({ obj: cr, k, y });
  });
  const pd = WD.pad(); pd.position.set(w.spots.scan[0], w.h(...w.spots.scan), w.spots.scan[1]); g.add(pd);
  const pl = WD.holo("منصة المسح", { scale: 2.2 }); pl.position.set(w.spots.scan[0], pd.position.y + 3.6, w.spots.scan[1]); g.add(pl);
  const tm = WD.terminal(); tm.position.set(w.spots.terminal[0], w.h(...w.spots.terminal), w.spots.terminal[1]); g.add(tm);
  const tl = WD.holo("تحدي نظام البيانات", { scale: 2.6 }); tl.position.set(w.spots.terminal[0], tm.position.y + 3.2, w.spots.terminal[1]); g.add(tl);
  w.solids.push({ x: w.spots.terminal[0], z: w.spots.terminal[1], r: 1.0 });
  const pt = WD.portal(); pt.position.set(w.spots.portal[0], w.h(...w.spots.portal), w.spots.portal[1]); pt.rotation.y = Math.atan2(-w.spots.portal[0], -w.spots.portal[1]); g.add(pt); pt.userData.setActive(!!S.done[i]); mobj.portal = pt;
  if (w.secret && !S.secrets[m.id]) { const so = new THREE.Group(); so.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: 0xffd23f, toneMapped: false })), WD.glow(0xffc400, 1.5, 0.9)); so.position.set(w.secret[0], w.h(...w.secret) + 0.7, w.secret[1]); g.add(so); mobj.secret = so; }
  const dv = w.device; w.solids.push({ x: w.spots.device[0], z: w.spots.device[1], r: m.id === "uranus" ? 0.6 : 1.4 });
  inter = [
    { pos: v3(w.spots.scan[0], 0, w.spots.scan[1]), r: 2.0, label: "📡 امسح الكوكب", act: scanAct },
    { pos: v3(w.spots.device[0], 0, w.spots.device[1]), r: 3.0, label: "⚙️ " + m.device.do, act: deviceAct },
    { pos: v3(w.spots.terminal[0], 0, w.spots.terminal[1]), r: 2.6, label: "🛰️ تحدي نظام البيانات", act: terminalAct },
  ];
  W.guideTarget = () => {
    const left = mobj.crystals.filter((c) => !c.taken);
    if (left.length) { let best = left[0], bd = 1e9; left.forEach((c) => { const d = c.obj.position.distanceTo(P.pos); if (d < bd) { bd = d; best = c; } }); return best.obj.position; }
    if (!S.scanned[m.id]) return inter[0].pos; if (!S.devs[m.id]) return inter[1].pos; if (!S.done[i]) return inter[2].pos; return mobj.portal.position;
  };
  showUI("play"); tracker();
  setTimeout(() => { say(m.id + "-intro", m.intro, "point"); hero.play("wave", 2); }, 600);
  if (w.gravity < 0.5 && !S.gravSaid) { S.gravSaid = true; setTimeout(() => { if (MI === i) say("gravityLow", D.lines.gravityLow, "cheer"); }, 14000); }
}
function scanAct() {
  const m = MS[MI]; busy = true; faceTo(W.scanTarget); hero.play("scan", 2.6); sfx("scan");
  setTimeout(() => { busy = false; UI.factCard(m, () => { if (!S.scanned[m.id]) { S.scanned[m.id] = true; energy(20); save(); tracker(); } }); }, 2600);
}
async function deviceAct() {
  const m = MS[MI]; if (!W.device || W.devRunning) return; W.devRunning = true; busy = true;
  faceTo(new THREE.Vector3(W.spots.device[0], 0, W.spots.device[1])); hero.play("point", 1.6); sfx("device");
  try { await W.device.run(); } catch (e) { console.error(e); }
  busy = false; W.devRunning = false;
  say(m.id + "-dev", m.device.text, "think", 12000);
  if (!S.devs[m.id]) { S.devs[m.id] = true; energy(20); save(); tracker(); }
}
function terminalAct() {
  const m = MS[MI], got = (S.got[m.id] || []).filter(Boolean).length;
  if (S.done[MI]) { say("portal", D.lines.portal, "cheer"); return; }
  if (got < 3 || !S.scanned[m.id] || !S.devs[m.id]) { say("needAll", D.lines.needAll, "think"); sfx("no"); hero.play("sad", 1.4); return; }
  UI.challenge(m, (firstTry) => {
    S.done[MI] = true; S.unlocked = Math.max(S.unlocked, MI + 1); energy(firstTry ? 50 : 35);
    if (m.id === "neptune") S.mapFixed = true;
    save(); badgeCheck(); tracker(); mobj.portal.userData.setActive(true); sfx("win"); hero.play("celebrate", 2.6);
    say("portal", D.lines.portal, "cheer");
  });
}
function faceTo(p) { P.heading = Math.atan2(p.x - P.pos.x, p.z - P.pos.z); }

/* ---------- progress helpers ---------- */
function energy(n) { S.energy += n; save(); $("en").textContent = S.energy; $("en").parentNode.classList.remove("pulse"); void $("en").offsetWidth; $("en").parentNode.classList.add("pulse"); toast("+" + n + " ⚡ طاقة النجوم"); }
function badgeCheck() {
  const d = S.done, got = (id) => (S.got[id] || []).filter(Boolean).length === 3;
  const rules = { mercury: d[0], inner: d[0] && d[1] && d[2] && d[3], earth: got("earth") && d[2], giants: d[4] && d[5], rings: got("saturn"), outer: d[4] && d[5] && d[6] && d[7], pro: S.mapFixed };
  D.badges.forEach((b, k) => { if (rules[b.id] && !S.badges.includes(b.id)) { S.badges.push(b.id); save(); setTimeout(() => { toast("🏅 شارة جديدة: " + b.name); sfx("badge"); }, 900 + k * 300); } });
}
function cert() { UI.certificate(S); }
function tracker() {
  $("en").textContent = S.energy; $("cr").textContent = S.crystals;
  const L = $("tr-l"), H = $("tr-h");
  if (loc === "hub") {
    const n = nextMission();
    H.textContent = "🚀 مركبة الاستكشاف";
    L.innerHTML = (n < 8 ? `<li>🌀 ادخل البوابة: مهمة ${MS[n].ar}</li>` : `<li class="ok">✓ أصلحت خريطة النظام الشمسي</li>`) + `<li>🗺️ الكواكب المستعادة: ${S.done.filter(Boolean).length} من 8</li><li>🧪 مختبر المعرفة: ألعاب إضافية</li>`;
    return;
  }
  if (loc !== "mission") return;
  const m = MS[MI], got = (S.got[m.id] || []).filter(Boolean).length;
  H.textContent = "المهمة " + (MI + 1) + " · " + m.ar + ": " + m.title;
  const it = [
    [got === 3, (m.marks ? "💧 اجمع علامات الماء والهواء والحياة" : "💎 اجمع بلورات المعرفة") + " (" + got + "/3)"],
    [!!S.scanned[m.id], "📡 امسح الكوكب على منصة المسح"],
    [!!S.devs[m.id], "⚙️ شغّل الجهاز: " + m.device.name],
    [!!S.done[MI], "🛰️ حل تحدي نظام البيانات"],
    [false, "🌀 ادخل البوابة للعودة"],
  ];
  let cur = it.findIndex((x) => !x[0]);
  L.innerHTML = it.map((x, k) => `<li class="${x[0] ? "ok" : k === cur ? "now" : ""}">${x[0] ? "✓ " : ""}${x[1]}</li>`).join("");
}

/* ---------- UI modes ---------- */
function showUI(mode) {
  $("menu").hidden = mode !== "menu"; $("hud").hidden = mode !== "play"; $("track").hidden = mode !== "play";
  $("touch").hidden = !(mode === "play" && coarse); $("prompt").hidden = true; if (mode !== "play") $("say").hidden = true;
}
function menuButtons() {
  const started = S.done.some(Boolean) || S.story;
  $("m-start").innerHTML = started ? "▶ تابع المغامرة" : "🚀 ابدأ المغامرة";
}

/* ---------- input ---------- */
const keys = {};
let joy = { x: 0, y: 0, on: false }, jumpQ = false, actQ = false, runT = false;
addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest("input,select,textarea")) return;
  if (e.code === "Escape") { if (UI.isOpen()) UI.close(); else if (loc !== "menu") pauseMenu(); return; }
  if (UI.isOpen()) return;
  keys[e.code] = true;
  if (e.code === "Space") { jumpQ = true; e.preventDefault(); }
  if (e.code === "KeyE" || e.code === "Enter") { if (loc !== "menu") { actQ = true; e.preventDefault(); } }
  if (e.code.startsWith("Arrow")) e.preventDefault();
});
addEventListener("keyup", (e) => { keys[e.code] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
let drag = null;
canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => {
  if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  C.yaw -= dx * 0.006; C.pitch = Math.min(1.15, Math.max(0.05, C.pitch + dy * 0.004)); C.manualT = 2.5;
});
canvas.addEventListener("pointerup", () => { drag = null; }); canvas.addEventListener("pointercancel", () => { drag = null; });
canvas.addEventListener("wheel", (e) => { C.dist = Math.min(12, Math.max(3.5, C.dist + e.deltaY * 0.005)); e.preventDefault(); }, { passive: false });
(function touchControls() {
  const J = $("joy"), knob = J.querySelector("i"); let jid = null, cx = 0, cy = 0;
  J.addEventListener("pointerdown", (e) => { jid = e.pointerId; J.setPointerCapture(jid); const r = J.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); e.preventDefault(); });
  const move = (e) => { if (e.pointerId !== jid) return; let dx = (e.clientX - cx) / 50, dy = (e.clientY - cy) / 50; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } joy = { x: dx, y: -dy, on: true }; knob.style.transform = `translate(${dx * 38}px, ${-joy.y * 38}px)`; };
  J.addEventListener("pointermove", move);
  const up = (e) => { if (e.pointerId !== jid) return; jid = null; joy = { x: 0, y: 0, on: false }; knob.style.transform = ""; };
  J.addEventListener("pointerup", up); J.addEventListener("pointercancel", up);
  $("b-jump").addEventListener("pointerdown", (e) => { jumpQ = true; e.preventDefault(); });
  $("b-act").addEventListener("pointerdown", (e) => { actQ = true; e.preventDefault(); });
  $("b-run").addEventListener("click", () => { runT = !runT; $("b-run").classList.toggle("on", runT); });
})();
function xrInput() {
  const s = renderer.xr.getSession(); if (!s) return null; let x = 0, y = 0, jump = false, act = false;
  for (const src of s.inputSources) { const gp = src.gamepad; if (!gp) continue; if (src.handedness !== "right") { x += gp.axes[2] || 0; y -= gp.axes[3] || 0; } else { C.yaw -= (gp.axes[2] || 0) * 0.03; }
    if (gp.buttons[0] && gp.buttons[0].pressed) act = true; if (gp.buttons[4] && gp.buttons[4].pressed) jump = true; }
  return { x, y, jump, act };
}

/* ---------- the loop ---------- */
const clock = new THREE.Clock();
let T = 0, xrAct = false, xrJump = false;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const guide = WD.arrow(); const compass = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 3), new THREE.MeshBasicMaterial({ color: 0xffd23f, toneMapped: false, transparent: true, opacity: 0.85 }));
compass.geometry.rotateX(Math.PI / 2);
function snapCam() { camTarget(tmp); C.look.copy(tmp); camPos(tmp2, tmp); C.pos.copy(tmp2); cam.position.copy(C.pos); cam.lookAt(C.look); }
function camTarget(out) { return out.set(P.pos.x, P.pos.y + 1.45, P.pos.z); }
function camPos(out, target) { const cp = Math.cos(C.pitch); return out.set(target.x + Math.sin(C.yaw) * cp * C.dist, target.y + Math.sin(C.pitch) * C.dist, target.z + Math.cos(C.yaw) * cp * C.dist); }

function update(dt) {
  T += dt;
  if (W && W.update) W.update(dt, T);
  if (loc === "menu") {
    const a = Math.sin(T * 0.12) * 0.35, wide = innerWidth > innerHeight;
    cam.position.set(Math.sin(a) * 9.5 + (wide ? 1.2 : -1.6), 2.3 + Math.sin(T * 0.2) * 0.25, Math.cos(a) * 9.5 + 2.5); cam.lookAt(wide ? 1.0 : -1.6, wide ? 2.4 : 2.9, 0);
    hero.root.position.set(-1.6, 0, 3.2); hero.setState("idle"); hero.update(dt, 0); hero.blob.position.set(-1.6, 0.03, 3.2);
    if (Math.random() < 0.002 && !hero.action) hero.play("wave", 2);
    return;
  }
  // movement
  let ix = 0, iy = 0;
  const inputOK = !paused && !busy && !UI.isOpen();
  if (inputOK) {
    if (keys.KeyW || keys.ArrowUp) iy += 1; if (keys.KeyS || keys.ArrowDown) iy -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1; if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (joy.on) { ix += joy.x; iy += joy.y; }
    const xi = xrInput(); if (xi) { ix += xi.x; iy += xi.y; if (xi.act && !xrAct) actQ = true; if (xi.jump && !xrJump) jumpQ = true; xrAct = xi.act; xrJump = xi.jump; }
  }
  const mag = Math.min(1, Math.hypot(ix, iy));
  const run = (keys.ShiftLeft || keys.ShiftRight || runT || (joy.on && mag > 0.92));
  const sp = mag * (run ? 6.2 : 3.3);
  if (mag > 0.05) {
    const fx = -Math.sin(C.yaw), fz = -Math.cos(C.yaw), rx = Math.cos(C.yaw), rz = -Math.sin(C.yaw);
    const mx = (fx * iy + rx * ix) / (mag || 1), mz = (fz * iy + rz * ix) / (mag || 1);
    P.heading = Math.atan2(mx, mz);
    const nx = P.pos.x + mx * sp * dt, nz = P.pos.z + mz * sp * dt;
    P.pos.x = nx; P.pos.z = nz;
    if (C.manualT <= 0 && iy > 0.3) { let d = (P.heading + Math.PI) - C.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); C.yaw += d * Math.min(1, dt * 0.9); }
  }
  C.manualT -= dt;
  // collisions
  for (const s of W.solids || []) { const dx = P.pos.x - s.x, dz = P.pos.z - s.z, d = Math.hypot(dx, dz), r = s.r + 0.38; if (d < r && d > 0.0001) { P.pos.x = s.x + dx / d * r; P.pos.z = s.z + dz / d * r; } }
  for (const b of W.blocks || []) { const dx = P.pos.x - b.x, dz = P.pos.z - b.z, d = Math.hypot(dx, dz), r = b.r + 0.3; if (d < r && P.pos.y < b.top - 0.45 && d > 0.0001) { P.pos.x = b.x + dx / d * r; P.pos.z = b.z + dz / d * r; } }
  const rr = Math.hypot(P.pos.x, P.pos.z), lim = (W.R || 30) - 0.8; if (rr > lim) { P.pos.x *= lim / rr; P.pos.z *= lim / rr; }
  // jump and gravity
  const g = 15 * (W.gravity || 1);
  if (jumpQ && P.ground && inputOK) { P.vy = 6.4; P.ground = false; sfx("jump"); }
  jumpQ = false;
  P.vy -= g * dt; P.pos.y += P.vy * dt;
  const gh = W.h(P.pos.x, P.pos.z, P.pos.y);
  if (P.pos.y <= gh) { if (!P.ground) { if (P.airT > 0.35) { P.landT = 0.16; sfx("land"); } } P.pos.y = gh; P.vy = 0; P.ground = true; P.airT = 0; }
  else if (P.ground && P.pos.y - gh < 0.35 && P.vy <= 0) { P.pos.y = gh; P.vy = 0; } // walk down slopes
  else { P.ground = false; P.airT += dt; }
  // hero pose
  let d = P.heading - hero.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); hero.root.rotation.y += d * Math.min(1, dt * 12);
  hero.root.position.copy(P.pos);
  P.landT -= dt;
  hero.setState(!P.ground ? (P.vy > 0 ? "jump" : "fall") : P.landT > 0 ? "land" : sp > 4.5 ? "run" : sp > 0.3 ? "walk" : "idle");
  hero.update(dt, sp);
  hero.blob.position.set(P.pos.x, gh + 0.04, P.pos.z); const hh = Math.max(0, P.pos.y - gh); hero.blob.scale.setScalar(Math.max(0.4, 1 - hh * 0.25)); hero.blob.material.opacity = Math.max(0.2, 1 - hh * 0.3);
  // camera
  camTarget(tmp); C.look.lerp(tmp, 1 - Math.exp(-dt * 10));
  camPos(tmp2, C.look); const ch = W.h(tmp2.x, tmp2.z) + 0.5; if (tmp2.y < ch) tmp2.y = ch;
  C.pos.lerp(tmp2, 1 - Math.exp(-dt * 8));
  if (renderer.xr.isPresenting) { rig.position.set(C.pos.x, C.pos.y - 1.5, C.pos.z); rig.rotation.y = C.yaw; }
  else { rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); cam.position.copy(C.pos); cam.lookAt(C.look); }
  // light follows the hero (shadow box)
  if (W.L) { const dl = W.L.dir; const off = tmp2.copy(dl.position).sub(dl.target.position); dl.target.position.set(P.pos.x, 0, P.pos.z); dl.position.copy(dl.target.position).add(off); }
  // crystals, secret, portal
  if (mobj) {
    mobj.crystals.forEach((c) => {
      if (c.taken) { c.t += dt; c.obj.position.y = c.y + c.t * 6; c.obj.scale.setScalar(Math.max(0.01, 1 - c.t * 1.6)); if (c.t > 0.7) { mobj.group.remove(c.obj); c.gone = true; } return; }
      c.obj.position.y = c.y + Math.sin(T * 2 + c.k) * 0.15; c.obj.userData.spin.rotation.y += dt * 2;
      if (c.obj.position.distanceTo(tmp.set(P.pos.x, P.pos.y + 0.8, P.pos.z)) < 1.35) collect(c);
    });
    if (mobj.secret) { mobj.secret.rotation.y += dt * 2; mobj.secret.position.y += Math.sin(T * 3) * 0.003;
      if (mobj.secret.position.distanceTo(tmp.set(P.pos.x, P.pos.y + 0.7, P.pos.z)) < 1.4) { const m = MS[MI]; S.secrets[m.id] = true; mobj.group.remove(mobj.secret); mobj.secret = null; energy(15); sfx("badge"); say(m.id + "-secret", m.secret, "cheer"); toast("🔍 " + D.lines.secret); save(); } }
    if (mobj.portal) { mobj.portal.userData.disc.rotation.z -= dt * 2; if (S.done[MI] && !busy && Math.hypot(P.pos.x - mobj.portal.position.x, P.pos.z - mobj.portal.position.z) < 1.5) backToHub(); }
  }
  if (loc === "hub" && W.portalObj) { W.portalObj.userData.disc.rotation.z -= dt * 2; if (!busy && Math.hypot(P.pos.x - W.portalObj.position.x, P.pos.z - W.portalObj.position.z) < 1.5) hubPortal(); }
  // interaction prompt
  let near = null, nd = 1e9;
  for (const it of inter) { const dd = Math.hypot(P.pos.x - it.pos.x, P.pos.z - it.pos.z); if (dd < it.r && dd < nd) { nd = dd; near = it; } }
  const pr = $("prompt");
  if (near && inputOK) { pr.hidden = false; pr.innerHTML = (coarse ? "" : "<kbd>E</kbd> ") + near.label; $("b-act").classList.add("hot"); }
  else { pr.hidden = true; $("b-act").classList.remove("hot"); }
  if (actQ) { actQ = false; if (near && inputOK) { sfx("beep"); near.act(); } }
  // guide arrow over the next goal, compass at the feet
  const gt = W.guideTarget && W.guideTarget();
  if (gt && !UI.isOpen()) {
    if (guide.parent !== scene) scene.add(guide, compass);
    guide.visible = true; guide.position.set(gt.x, (gt.y > 0.5 ? gt.y : W.h(gt.x, gt.z)) + 2.6 + Math.sin(T * 3) * 0.2, gt.z); guide.rotation.y = T * 1.5;
    const dist = Math.hypot(gt.x - P.pos.x, gt.z - P.pos.z); compass.visible = dist > 3;
    compass.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z); compass.rotation.y = Math.atan2(gt.x - P.pos.x, gt.z - P.pos.z);
    compass.translateZ(1.0);
  } else { guide.visible = false; compass.visible = false; }
}
function collect(c) {
  c.taken = true; c.t = 0; const m = MS[MI]; S.got[m.id][c.k] = true; S.crystals++; sfx("crystal"); energy(10); save(); tracker(); badgeCheck();
  const n = S.got[m.id].filter(Boolean).length;
  if (n === 3) say("crystals", D.lines.crystals, "cheer"); else voice("crystal", true);
  if (n === 3) hero.play("celebrate", 1.6);
}
function backToHub() {
  const done = MI;
  travel(() => goHub(() => {
    W.mapFlicker = 0; W.setRestored(S.done);
    if (S.mapFixed && !S.endShown) { S.endShown = true; save(); endSequence(); }
    else setTimeout(() => say("hubBack", D.lines.hubBack, "cheer"), 500);
  }), "العودة إلى المركبة…");
}
function hubPortal() {
  const n = nextMission();
  if (n < 8) goMission(n); else { busy = true; P.pos.z += 3; busy = false; UI.mapMenu(S, goMission); }
}
async function endSequence() {
  busy = true; $("letter").hidden = false; $("sub").textContent = D.lines.map; voice("map"); sfx("win");
  hero.play("celebrate", 4); await wait(4500); busy = false; $("letter").hidden = true;
  UI.endCard(S, cert);
}

/* ---------- story ---------- */
async function story() {
  busy = true; $("letter").hidden = false; showUI("story");
  let skip = false; $("skip").onclick = () => { skip = true; if (VO) VO.pause(); };
  const line = async (key, text, ms) => { if (skip) return; $("sub").textContent = text; voice(key); const t0 = performance.now(); while (!skip && performance.now() - t0 < ms) await wait(100); };
  W.mapFlicker = 7; hero.play("sad", 3);
  C.yaw = 0.6; C.pitch = 0.25; C.dist = 9;
  await line("story1", D.lines.story1, 9500);
  hero.play("wave", 2.5); C.yaw = P.heading + Math.PI; C.dist = coarse ? 7.6 : 6.6;
  await line("story2", D.lines.story2, 10500);
  W.mapFlicker = 0; $("letter").hidden = true; busy = false; S.story = true; save(); showUI("play"); tracker();
  setTimeout(() => say("hub", D.lines.hub, "point"), 300);
}

/* ---------- menus ---------- */
function pauseMenu() { UI.pauseMenu((a) => ({ map: () => UI.mapMenu(S, goMission), lab: () => UI.lab(), badges: () => UI.badges(S, cert), settings: () => UI.settings(S, applyQuality, resetAll), menu: () => travel(goMenu) })[a]()); }
function resetAll() { localStorage.removeItem(KEY); S = fresh(); save(); travel(goMenu); }
function scanner(id, after) {
  const go = () => {
    const pl = WD.planet(id, 0.9, { atmo: WD.PCOL[id] }); pl.position.copy(W.pedTop); W.group.add(pl); W.labPlanet = pl;
    const spin = setInterval(() => { pl.rotation.y += 0.02; }, 16);
    P.pos.set(-11 + 3.2, 0, -4 + 0.5); P.heading = Math.atan2(-3.2, -0.5); hero.root.rotation.y = P.heading; C.yaw = P.heading + Math.PI + 0.5; C.pitch = 0.22; C.dist = 6; snapCam();
    const b = $("scanbtn"); b.hidden = false; const ring = b.querySelector("i"); let p = 0, hold = false, timer = 0;
    const step = () => { if (hold) { p = Math.min(1, p + 0.03); if (!hero.action) hero.play("scan", 0.4); else hero.play("scan", 0.4); if (Math.random() < 0.08) sfx("tick"); } ring.style.setProperty("--p", p); if (p >= 1) { clearInterval(timer); b.hidden = true; sfx("win"); hero.play("celebrate", 1.4); setTimeout(() => { clearInterval(spin); W.group.remove(pl); C.dist = coarse ? 7.6 : 6.6; after(); }, 900); } };
    timer = setInterval(step, 50);
    const on = (e) => { hold = true; if (p === 0) sfx("scan"); e.preventDefault(); }, off = () => { hold = false; };
    b.onpointerdown = on; b.onpointerup = off; b.onpointerleave = off; b.onkeydown = (e) => { if (e.code === "Space" || e.code === "Enter" || e.code === "KeyE") on(e); }; b.onkeyup = off; b.focus();
    say("scanHold", D.lines.scanHold, "point", 4000);
  };
  if (loc !== "hub") travel(() => goHub(go)); else go();
}
UI.init({
  pause: (on) => { paused = on; if (on) { for (const k in keys) keys[k] = false; joy = { x: 0, y: 0, on: false }; } },
  sfx, voice, energy, hero: (a) => hero.play(a, a === "celebrate" ? 1.8 : 1.3), save, scanner,
  lab: (k) => { S.lab[k] = true; save(); },
});

/* ---------- boot ---------- */
function bindButtons() {
  $("m-start").onclick = () => { audioInit(); sfx("tick"); if (!S.story) travel(() => goHub(story), "الانطلاق إلى المركبة…"); else travel(() => goHub(() => setTimeout(() => say("hub", D.lines.hub, "point"), 400))); };
  $("m-map").onclick = () => { audioInit(); UI.mapMenu(S, goMission); };
  $("m-lab").onclick = () => { audioInit(); UI.lab(); };
  $("m-badges").onclick = () => UI.badges(S, cert);
  $("m-set").onclick = () => UI.settings(S, applyQuality, resetAll);
  $("h-map").onclick = () => UI.mapMenu(S, goMission);
  $("h-badges").onclick = () => UI.badges(S, cert);
  $("h-pause").onclick = () => pauseMenu();
  $("mute").onclick = () => { const on = !(S.settings.music || S.settings.sfx || S.settings.voice); S.settings.music = S.settings.sfx = S.settings.voice = on; save(); applyQuality(); };
  $("go").onclick = () => { audioInit(); $("boot").hidden = true; sfx("win"); voice("menu"); };
  if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
    if (!ok) return; const b = $("m-vr"); b.hidden = false;
    b.onclick = async () => { audioInit(); try { const s = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] }); renderer.xr.setReferenceSpaceType("local-floor"); await renderer.xr.setSession(s); if (loc === "menu") travel(() => goHub(S.story ? null : story)); } catch (e) { toast("تعذّر تشغيل النظارة"); } };
  }).catch(() => {});
}
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  update(dt);
  if (renderer.xr.isPresenting) renderer.render(scene, cam); else composer.render(dt);
}
async function boot() {
  bindButtons();
  if (!hasGL()) { document.body.classList.add("no-gl"); $("loadline").textContent = "جهازك لا يدعم الرسوم ثلاثية الأبعاد."; return; }
  try {
    setupGL(); goMenu();
    window.RG = { cam: () => cam, hero: () => hero, P, C, W: () => W, S: () => S, hub: () => goHub(), mission: (i) => buildMission(i), keys, UI, story };
    renderer.setAnimationLoop(loop);
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, wait(2500)]);
    await wait(600);
    $("go").disabled = false; $("loadline").textContent = "جاهز! اضغط لتدخل اللعبة.";
  } catch (e) { console.error(e); document.body.classList.add("no-gl"); $("loadline").textContent = "تعذّر تشغيل اللعبة على هذا الجهاز."; }
}
boot();
