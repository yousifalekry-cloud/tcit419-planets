/* Raed, the Space Ranger: a 3D astronaut built in code (no outside model), after the book's drawing of Raed:
   white suit with blue stripes, blue boots, a gold star on the chest, an oxygen pack with orange buttons, a glass
   helmet with reflections, brown hair and big blue eyes.
   Animation states (blended smoothly): idle, walk, run, jump, fall, land; one-shot actions: point, scan, celebrate,
   sad, wave, carry. The face changes with the mood (happy, joy, sad, wow) and blinks. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const JOINTS = ["hipY", "lean", "twist", "headX", "headY", "lSx", "lSz", "rSx", "rSz", "lE", "rE", "lLx", "rLx", "lK", "rK", "lLz", "rLz"];

function faceCanvas(mood, blink) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 256);
  const eye = (x) => {
    if (blink || mood === "joy") {
      g.strokeStyle = "#2b1a12"; g.lineWidth = 12; g.lineCap = "round";
      g.beginPath();
      if (mood === "joy") g.arc(x, 128, 30, Math.PI * 1.15, Math.PI * 1.85); else { g.moveTo(x - 30, 122); g.quadraticCurveTo(x, 134, x + 30, 122); }
      g.stroke(); return;
    }
    const ry = mood === "wow" ? 50 : 44;
    g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(x, 120, 34, ry, 0, 0, Math.PI * 2); g.fill();
    const gr = g.createRadialGradient(x, 128, 4, x, 128, 30);
    gr.addColorStop(0, "#7fd3ff"); gr.addColorStop(0.55, "#2b8fe0"); gr.addColorStop(1, "#0e3f86");
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, 128, 27, 33, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#0a1530"; g.beginPath(); g.ellipse(x, 130, 13, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(x - 9, 113, 9, 10, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 10, 142, 4.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#2b1a12"; g.lineWidth = 5; g.beginPath(); g.ellipse(x, 120, 34, ry, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  };
  eye(178); eye(334);
  // brows
  g.strokeStyle = "#4a2c18"; g.lineWidth = 9; g.lineCap = "round";
  const brow = (x, s) => {
    g.beginPath();
    if (mood === "sad") { g.moveTo(x - 26 * s, 58); g.lineTo(x + 22 * s, 66); }
    else if (mood === "wow") { g.moveTo(x - 26, 50); g.quadraticCurveTo(x, 38, x + 26, 50); }
    else { g.moveTo(x - 26, 64); g.quadraticCurveTo(x, 54, x + 26, 62); }
    g.stroke();
  };
  brow(178, -1); brow(334, 1);
  // cheeks
  g.fillStyle = "rgba(255,120,120,.35)";
  g.beginPath(); g.ellipse(120, 182, 26, 14, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(392, 182, 26, 14, 0, 0, Math.PI * 2); g.fill();
  // mouth
  g.lineCap = "round"; g.lineJoin = "round";
  if (mood === "joy") {
    g.fillStyle = "#7a1f1f"; g.beginPath(); g.moveTo(216, 182); g.quadraticCurveTo(256, 250, 296, 182); g.closePath(); g.fill();
    g.fillStyle = "#ff8a8a"; g.beginPath(); g.ellipse(256, 222, 18, 9, 0, 0, Math.PI * 2); g.fill();
  } else if (mood === "sad") {
    g.strokeStyle = "#6b2a1a"; g.lineWidth = 9; g.beginPath(); g.moveTo(226, 214); g.quadraticCurveTo(256, 190, 286, 214); g.stroke();
  } else if (mood === "wow") {
    g.fillStyle = "#7a1f1f"; g.beginPath(); g.ellipse(256, 204, 15, 19, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = "#7a1f1f"; g.beginPath(); g.moveTo(222, 190); g.quadraticCurveTo(256, 236, 290, 190); g.quadraticCurveTo(256, 204, 222, 190); g.fill();
  }
  return c;
}

function starTex() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#1f5fd6"; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#9fd2ff"; g.lineWidth = 10; g.stroke();
  g.fillStyle = "#ffd23f"; g.strokeStyle = "#e09a00"; g.lineWidth = 8;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 92, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeHero(opts = {}) {
  const M = {
    suit: new THREE.MeshStandardMaterial({ color: 0xf3f6fc, roughness: 0.42, metalness: 0.04 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.12 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1e2a44, roughness: 0.5, metalness: 0.3 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf6c9a4, roughness: 0.6 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.75 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xff8a1f, emissive: 0xff6a00, emissiveIntensity: 0.6, roughness: 0.3 }),
    glowB: new THREE.MeshStandardMaterial({ color: 0x7fe3ff, emissive: 0x38c8ff, emissiveIntensity: 2.2 }),
    glowY: new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffc400, emissiveIntensity: 2.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcfeaff, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.1,
      clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.35, depthWrite: false, side: THREE.FrontSide }),
  };
  const cap = (r, l, m) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 16), m); o.castShadow = true; return o; };
  const sph = (r, m, s = 24) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, s, Math.round(s * 0.75)), m); o.castShadow = true; return o; };
  const ring = (r, t, m) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 28), m); o.rotation.x = Math.PI / 2; return o; };
  const G = () => new THREE.Group();

  const root = G();             // at the feet; faces +Z
  const body = G(); root.add(body);
  const hips = G(); hips.position.y = 0.62; body.add(hips);
  const pelvis = cap(0.17, 0.06, M.suit); pelvis.position.y = 0.02; hips.add(pelvis);
  const belt = ring(0.19, 0.035, M.blue); belt.position.y = 0.06; hips.add(belt);
  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.04, 2, 0.015), M.dark); buckle.position.set(0, 0.06, 0.2); hips.add(buckle);

  const spine = G(); spine.position.y = 0.06; hips.add(spine);
  const torso = cap(0.205, 0.2, M.suit); torso.position.y = 0.2; spine.add(torso);
  const chestBand = ring(0.212, 0.03, M.blue); chestBand.position.y = 0.33; spine.add(chestBand);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), new THREE.MeshStandardMaterial({ map: starTex(), roughness: 0.4, emissive: 0x332200, emissiveIntensity: 0.4 }));
  star.position.set(0, 0.22, 0.207); spine.add(star);
  const ctrl = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.05, 0.03, 2, 0.01), M.dark); ctrl.position.set(0.09, 0.1, 0.2); spine.add(ctrl);
  const led = sph(0.012, M.glowB, 8); led.position.set(0.07, 0.1, 0.217); spine.add(led);
  const led2 = sph(0.012, M.glowY, 8); led2.position.set(0.105, 0.1, 0.217); spine.add(led2);

  // oxygen pack
  const pack = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.4, 0.17, 4, 0.06), M.suit); pack.position.set(0, 0.25, -0.24); pack.castShadow = true; spine.add(pack);
  const packEdge = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.08, 0.19, 3, 0.03), M.blue); packEdge.position.set(0, 0.42, -0.24); spine.add(packEdge);
  for (let i = 0; i < 3; i++) { const b = sph(0.026, M.orange, 12); b.position.set(-0.17, 0.3 - i * 0.07, -0.22); spine.add(b); }
  const tank = cap(0.05, 0.22, M.blue); tank.position.set(0.1, 0.22, -0.34); spine.add(tank);
  const tank2 = tank.clone(); tank2.position.x = -0.06; spine.add(tank2);
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 8, 20, Math.PI), M.dark); hose.position.set(0, 0.46, -0.12); hose.rotation.y = Math.PI / 2; spine.add(hose);

  // head + helmet
  const neck = ring(0.15, 0.045, M.blue); neck.position.y = 0.44; spine.add(neck);
  const head = G(); head.position.y = 0.48; spine.add(head);
  const skull = sph(0.25, M.skin, 32); skull.position.y = 0.25; head.add(skull);
  const faceMats = {};
  const faceMat = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, depthWrite: false });
  const setFaceTex = (mood, blink) => {
    const k = mood + (blink ? "-b" : "");
    if (!faceMats[k]) { const t = new THREE.CanvasTexture(faceCanvas(mood, blink)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; faceMats[k] = t; }
    faceMat.map = faceMats[k]; faceMat.needsUpdate = true;
  };
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.253, 40, 24, Math.PI / 2 - 0.95, 1.9, 0.95, 1.0), faceMat);
  face.position.y = 0.25; head.add(face);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.262, 32, 18, 0, Math.PI * 2, 0, 1.05), M.hair);
  hairCap.position.y = 0.26; hairCap.rotation.x = -0.32; head.add(hairCap);
  for (let i = 0; i < 6; i++) {
    const f = sph(0.075 - (i % 2) * 0.012, M.hair, 14);
    const a = -0.75 + i * 0.3; f.position.set(Math.sin(a) * 0.19, 0.43 - Math.abs(a) * 0.05, Math.cos(a) * 0.16); f.scale.set(1, 0.7, 0.8); head.add(f);
  }
  const ear = sph(0.05, M.skin, 12); ear.position.set(0.245, 0.24, 0); head.add(ear);
  const ear2 = ear.clone(); ear2.position.x = -0.245; head.add(ear2);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.37, 40, 28), M.glass); helmet.position.y = 0.24; helmet.renderOrder = 5; head.add(helmet);
  const rim = ring(0.255, 0.05, M.suit); rim.position.y = -0.03; head.add(rim);
  const rimB = ring(0.27, 0.02, M.blue); rimB.position.y = 0.0; head.add(rimB);
  const ant = cap(0.012, 0.12, M.dark); ant.position.set(0.18, 0.62, -0.08); ant.rotation.z = -0.25; head.add(ant);
  const antTip = sph(0.03, M.glowY, 12); antTip.position.set(0.2, 0.7, -0.08); head.add(antTip);
  // a soft highlight on the glass
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.372, 24, 12, Math.PI * 0.35, 0.5, 0.45, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  hl.position.y = 0.24; head.add(hl);

  // arms
  const arm = (side) => {
    const sh = G(); sh.position.set(0.26 * side, 0.36, 0); spine.add(sh);
    const pad = sph(0.095, M.suit, 18); sh.add(pad);
    const up = cap(0.075, 0.13, M.suit); up.position.y = -0.11; sh.add(up);
    const band = ring(0.08, 0.022, M.blue); band.position.y = -0.2; sh.add(band);
    const el = G(); el.position.y = -0.22; sh.add(el);
    const fo = cap(0.07, 0.11, M.suit); fo.position.y = -0.09; el.add(fo);
    const cuff = ring(0.078, 0.03, M.blue); cuff.position.y = -0.16; el.add(cuff);
    const hand = G(); hand.position.y = -0.22; el.add(hand);
    const glove = sph(0.085, M.suit, 18); glove.scale.set(1, 1.05, 0.9); hand.add(glove);
    const th = sph(0.035, M.suit, 10); th.position.set(-0.06 * side, 0.02, 0.05); hand.add(th);
    return { sh, el, hand };
  };
  const L = arm(1), R = arm(-1);
  const leg = (side) => {
    const hp = G(); hp.position.set(0.1 * side, -0.02, 0); hips.add(hp);
    const th = cap(0.095, 0.12, M.suit); th.position.y = -0.11; hp.add(th);
    const kn = G(); kn.position.y = -0.24; hp.add(kn);
    const kneePad = sph(0.07, M.blue, 14); kneePad.position.z = 0.04; kn.add(kneePad);
    const sh = cap(0.088, 0.12, M.suit); sh.position.y = -0.1; kn.add(sh);
    const boot = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.13, 0.27, 3, 0.05), M.blue); boot.position.set(0, -0.25, 0.035); boot.castShadow = true; kn.add(boot);
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.04, 0.28, 2, 0.015), M.dark); sole.position.set(0, -0.31, 0.035); kn.add(sole);
    return { hp, kn };
  };
  const LL = leg(1), RL = leg(-1);

  // the scanner (held in the right hand while scanning)
  const tool = G(); tool.visible = false; R.hand.add(tool);
  const tb = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.07, 0.2, 2, 0.02), M.dark); tb.position.set(0, -0.03, 0.08); tool.add(tb);
  const tl = sph(0.03, M.glowB, 12); tl.position.set(0, -0.03, 0.19); tool.add(tl);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.08), M.glowB); scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.006, 0.07); tool.add(scr);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x6fe7ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 24, 1, true), beamMat);
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, -0.03, 1.8); tool.add(beam);

  // blob shadow (always), real shadows when the renderer has them
  const blobTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, "rgba(0,0,0,.55)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c); })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1;

  const scale = opts.scale || 0.95; root.scale.setScalar(scale);

  // ---------- animation ----------
  const cur = {}, tgt = {};
  JOINTS.forEach((k) => { cur[k] = 0; tgt[k] = 0; });
  let state = "idle", action = null, actT = 0, actDur = 0, phase = 0, t = 0, mood = "happy", blinkT = 2, blinking = false, moodT = 0;
  setFaceTex("happy", false);

  function setMood(m, dur = 0) { mood = m; moodT = dur; setFaceTex(m, false); }
  function play(name, dur = 1.6) {
    action = name; actT = 0; actDur = dur;
    tool.visible = name === "scan";
    if (name === "celebrate") setMood("joy", dur);
    else if (name === "sad") setMood("sad", dur);
    else if (name === "scan" || name === "point") setMood("wow", dur);
  }
  function stop() { action = null; tool.visible = false; beamMat.opacity = 0; }

  function pose(dt, speed) {
    t += dt;
    JOINTS.forEach((k) => { tgt[k] = 0; });
    const s = Math.sin, c = Math.cos;
    tgt.lSz = 0.12; tgt.rSz = -0.12; tgt.lE = -0.15; tgt.rE = -0.15;
    if (state === "walk" || state === "run") {
      const run = state === "run";
      phase += dt * (run ? 11 : 7.5) * Math.max(0.6, Math.min(1.3, speed / (run ? 6 : 3.2)));
      const a = run ? 0.95 : 0.6;
      tgt.lLx = -s(phase) * a; tgt.rLx = s(phase) * a;
      tgt.lK = Math.max(0, s(phase)) * (run ? 1.4 : 0.9) + 0.08; tgt.rK = Math.max(0, -s(phase)) * (run ? 1.4 : 0.9) + 0.08;
      tgt.lSx = s(phase) * (run ? 0.9 : 0.55); tgt.rSx = -s(phase) * (run ? 0.9 : 0.55);
      tgt.lE = run ? -1.2 : -0.35; tgt.rE = run ? -1.2 : -0.35;
      tgt.hipY = Math.abs(c(phase)) * (run ? 0.07 : 0.035) - (run ? 0.04 : 0);
      tgt.lean = run ? 0.22 : 0.06; tgt.twist = s(phase) * 0.12; tgt.headX = run ? -0.1 : 0;
    } else if (state === "jump") {
      tgt.lLx = -0.9; tgt.lK = 1.2; tgt.rLx = -0.2; tgt.rK = 0.5; tgt.lSz = 1.9; tgt.rSz = -1.9; tgt.lE = -0.3; tgt.rE = -0.3; tgt.headX = -0.15;
    } else if (state === "fall") {
      tgt.lLx = -0.3; tgt.rLx = 0.15; tgt.lK = 0.4; tgt.rK = 0.3; tgt.lSz = 1.1; tgt.rSz = -1.1; tgt.headX = 0.1;
    } else if (state === "land") {
      tgt.hipY = -0.12; tgt.lLx = -0.5; tgt.rLx = -0.5; tgt.lK = 1.0; tgt.rK = 1.0; tgt.lean = 0.15; tgt.lSx = -0.4; tgt.rSx = -0.4;
    } else { // idle: breathe and look around
      tgt.hipY = s(t * 2) * 0.008; tgt.lean = s(t * 2) * 0.02; tgt.headY = s(t * 0.45) * 0.25; tgt.headX = s(t * 0.7) * 0.05;
      tgt.lSz = 0.14 + s(t * 2) * 0.03; tgt.rSz = -0.14 - s(t * 2) * 0.03;
    }
    if (action) {
      actT += dt; const k = actT;
      if (action === "point") { tgt.rSx = -1.45; tgt.rSz = -0.15; tgt.rE = 0; tgt.headY = -0.15; tgt.twist = -0.15; }
      else if (action === "wave") { tgt.rSz = -2.55; tgt.rE = -0.3 - (s(k * 10) + 1) * 0.35; tgt.headY = 0.1; tgt.twist = 0.08; }
      else if (action === "scan") { tgt.rSx = -1.5; tgt.rSz = -0.1; tgt.rE = -0.05; tgt.lSx = -0.9; tgt.lSz = 0.35; tgt.lE = -1.2; tgt.headX = -0.05 + s(k * 3) * 0.05; tgt.twist = s(k * 2) * 0.2; beamMat.opacity = 0.16 + 0.1 * (0.5 + 0.5 * s(k * 14)); beam.rotation.z = k * 2; }
      else if (action === "carry") { tgt.rSx = -1.0; tgt.lSx = -1.0; tgt.lE = -0.6; tgt.rE = -0.6; }
      else if (action === "celebrate") {
        const hop = Math.abs(s(k * 7)); tgt.hipY = hop * 0.22; tgt.lSz = 2.6 + s(k * 14) * 0.2; tgt.rSz = -2.6 - s(k * 14) * 0.2; tgt.lE = -0.2; tgt.rE = -0.2;
        tgt.lK = hop * 0.8; tgt.rK = hop * 0.8; tgt.lLx = -hop * 0.4; tgt.rLx = -hop * 0.4; tgt.headX = -0.2;
      } else if (action === "sad") { tgt.headX = 0.5; tgt.lean = 0.25; tgt.lSz = 0.04; tgt.rSz = -0.04; tgt.lSx = 0.15; tgt.rSx = 0.15; tgt.hipY = -0.03; tgt.headY = s(k * 3) * 0.15; }
      if (actT >= actDur) stop();
    }
    const kf = 1 - Math.exp(-dt * (state === "land" ? 22 : 12));
    JOINTS.forEach((j) => { cur[j] += (tgt[j] - cur[j]) * kf; });
    hips.position.y = 0.62 + cur.hipY;
    spine.rotation.set(cur.lean, cur.twist, 0);
    head.rotation.set(cur.headX - cur.lean * 0.6, cur.headY, 0);
    L.sh.rotation.set(cur.lSx, 0, cur.lSz); R.sh.rotation.set(cur.rSx, 0, cur.rSz);
    L.el.rotation.x = cur.lE; R.el.rotation.x = cur.rE;
    LL.hp.rotation.set(cur.lLx, 0, cur.lLz); RL.hp.rotation.set(cur.rLx, 0, cur.rLz);
    LL.kn.rotation.x = cur.lK; RL.kn.rotation.x = cur.rK;
    // face: blink, mood back to happy
    blinkT -= dt;
    if (!blinking && blinkT <= 0 && mood !== "joy") { blinking = true; setFaceTex(mood, true); blinkT = 0.13; }
    else if (blinking && blinkT <= 0) { blinking = false; setFaceTex(mood, false); blinkT = 2 + Math.random() * 3; }
    if (moodT > 0) { moodT -= dt; if (moodT <= 0) setMood("happy"); }
    antTip.material.emissiveIntensity = 1.6 + Math.sin(t * 5) * 0.8;
  }

  return {
    root, blob, materials: M, beam,
    get state() { return state; }, get action() { return action; },
    setState(s) { state = s; },
    play, stop, setMood,
    update(dt, speed = 0) { pose(dt, speed); },
    setEnv(env) { M.glass.envMap = env; M.glass.needsUpdate = true; },
  };
}
