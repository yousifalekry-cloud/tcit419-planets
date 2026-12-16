/* vr.html : «رحلة نجمة ثلاثية الأبعاد» - path 1 as a 3D / VR game (A-Frame, WebXR).
   The pupil rides in an open wagon of Najma's train through space. The train stops at six stations, one per level of
   paths[0].activity.levels (the same skills, items and answers as game.html, so the alignment with the pretest and the
   station assessment stays). At each station a small live scene shows the idea, and the pupil touches cards:
     choose  touch the right card        sort  touch a card, then the wagon it belongs to        order  touch in order
   Station 1 has a switch that turns the Sun off: the Moon, the Earth and the mirror go dark, the lamp and the star stay lit.
   Raed (AI voice, disclosed in the book) reads each task: voice/p1-*.mp3 (tools/activity_voice.py).
   A-Frame cannot draw Arabic, so every sign is a canvas texture. No WebGL: the page offers game.html instead. */
(function () {
  "use strict";
  var U = window.UI, S = U.data || {}, $ = U.$, ID = S.identity || {};
  var URLS = ["https://cdn.jsdelivr.net/npm/aframe@1.6.0/dist/aframe-v1.6.0.min.js", "https://aframe.io/releases/1.6.0/aframe.min.js"];
  var HEAD = '"' + ((ID.fonts && ID.fonts.heading) || "IBM Plex Sans Arabic") + '", "Tajawal", "Segoe UI", Tahoma, sans-serif';
  var P = (S.paths || []).filter(function (p) { return p.n === 1 && p.activity && p.activity.levels; })[0];
  U.muteButton($("mute"));
  if (!P) { $("go").disabled = true; return; }
  var LV = P.activity.levels, total = LV.length, GAP = 70;
  var st = { k: 0, stars: [], miss: 0, done: 0, need: 1, sel: null, busy: false, sunOn: true, fuel: 0 };
  window.VRGAME = st; // for testing in the browser console
  st.stages = function () { return stages; }; st.pl = function () { return pl; };

  function loadScript(src) {
    return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.crossOrigin = "anonymous"; s.onload = res; s.onerror = function () { s.remove(); rej(new Error(src)); }; document.head.appendChild(s); });
  }
  function webgl() { try { var c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; } }
  var ready = webgl() ? loadScript(URLS[0]).catch(function () { return loadScript(URLS[1]); })
    .then(function () { return document.fonts && document.fonts.load ? Promise.race([document.fonts.load("700 40px " + HEAD), new Promise(function (r) { setTimeout(r, 2500); })]) : null; }) : Promise.reject(new Error("no webgl"));
  ready.catch(function () {});

  $("go").addEventListener("click", function () {
    $("intro").hidden = true; $("loading").hidden = false;
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") DeviceOrientationEvent.requestPermission().catch(function () {}); } catch (e) { /* drag still works */ }
    ready.then(build, function () { location.href = "game.html?path=1"; });
  });

  function voice(key) { U.say("voice/" + key + ".mp3"); }
  function say(html, cls) { var s = $("say"); s.hidden = !html; s.innerHTML = html; s.className = "vr-say" + (cls ? " " + cls : ""); }
  function esc(t) { return String(t).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }

  /* ---------- canvas signs ---------- */
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function lines(g, text, maxW) {
    var words = String(text).split(" "), out = [], cur = "";
    words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; });
    if (cur) out.push(cur); return out;
  }
  function sign(text, o) {
    o = o || {}; var W = o.w || 1024, H = o.h || 256, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var g = cv.getContext("2d");
    g.fillStyle = o.bg || "rgba(10,16,40,0.9)"; rr(g, 8, 8, W - 16, H - 16, Math.min(56, H / 4)); g.fill();
    g.lineWidth = 10; g.strokeStyle = o.ring || "rgba(255,210,138,0.95)"; g.stroke();
    g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = o.ink || "#fff";
    var fs = o.fs || Math.round(H * 0.3), ls;
    do { g.font = "700 " + fs + "px " + HEAD; ls = lines(g, text, W - 90); fs -= 3; } while ((ls.length * fs * 1.35 > H - 50) && fs > 18);
    var lh = (fs + 3) * 1.3, y0 = H / 2 - (ls.length - 1) * lh / 2;
    ls.forEach(function (l, i) { g.fillText(l, W / 2, y0 + i * lh + 2); });
    return cv;
  }
  function card(item, state) {
    var cv = document.createElement("canvas"); cv.width = 512; cv.height = 360; var g = cv.getContext("2d");
    var bg = state === "ok" ? "#14532d" : state === "sel" ? "#1e3a8a" : state === "bad" ? "#7f1d1d" : "#ffffff";
    var ink = state ? "#ffffff" : "#1b2559";
    g.fillStyle = bg; rr(g, 10, 10, 492, 340, 46); g.fill();
    g.lineWidth = 12; g.strokeStyle = state === "ok" ? "#4ade80" : state === "sel" ? "#93c5fd" : state === "bad" ? "#f87171" : "#ffb347"; g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle"; g.direction = "rtl";
    g.font = "120px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif"; g.fillText(item.emoji || "⭐", 256, 125);
    g.fillStyle = ink; var fs = 64; do { g.font = "700 " + fs + "px " + HEAD; fs -= 3; } while (g.measureText(item.label).width > 450 && fs > 22);
    g.fillText(item.label, 256, 280);
    return cv;
  }

  /* ---------- the world ---------- */
  var T, scene, rig, train, world, stages = [], hudSign, rideT = null;
  function tex(cv) { var t = new T.CanvasTexture(cv); if ("colorSpace" in t) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  function plane(cv, w) { var m = new T.Mesh(new T.PlaneGeometry(w, w * cv.height / cv.width), new T.MeshBasicMaterial({ map: tex(cv), transparent: true, side: T.DoubleSide })); return m; }
  function std(c, o) { o = o || {}; return new T.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.6 : o.r, metalness: o.m || 0.05, emissive: o.e || 0x000000, emissiveIntensity: o.ei == null ? 1 : o.ei }); }
  function glow(c, size) {
    var cv = document.createElement("canvas"); cv.width = cv.height = 128; var g = cv.getContext("2d");
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, c); gr.addColorStop(0.35, c); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex(cv), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); s.scale.set(size, size, 1); s.raycast = function () {}; return s;
  }
  function ball(r, c, o) { return new T.Mesh(new T.SphereGeometry(r, 32, 20), std(c, o)); }
  /* an entity that can be touched (mouse, finger, VR laser): the raycaster looks for .hit */
  function hitEnt(obj, parent, pos, onTap) {
    var e = document.createElement("a-entity"); e.classList.add("hit");
    e.setObject3D("mesh", obj); e.object3D.position.set(pos[0], pos[1], pos[2]);
    e.addEventListener("click", function (ev) { ev.stopPropagation && ev.stopPropagation(); if (!st.busy) onTap(e); });
    e.addEventListener("mouseenter", function () { e.object3D.scale.setScalar(1.08); });
    e.addEventListener("mouseleave", function () { e.object3D.scale.setScalar(1); });
    parent.appendChild(e); return e;
  }
  function ent(parent, pos) { var e = document.createElement("a-entity"); if (pos) e.setAttribute("position", pos.join(" ")); parent.appendChild(e); return e; }
  function setCard(e, item, state) { var m = e.getObject3D("mesh"); m.material.map.dispose(); m.material.map = tex(card(item, state)); m.material.needsUpdate = true; }

  /* ---------- the open world ----------
     Hub (Najma's train) in the middle; six zones on a circle around it, joined by roads. A zone's root stands on its
     glowing start circle, with local -z pointing away from the hub: its live scene and cards are in front of it. */
  var ZN = ["مدينة الأضواء", "حي القمر", "ساعة السنة", "مطار البعيد", "ساحة الأصدقاء", "حديقة المدارات"];
  var ZC = ["#f59e0b", "#94a3b8", "#22c55e", "#38bdf8", "#ec4899", "#a855f7"];
  var RZ = 24, WORLD_R = 46, cam, camRig, player, pl = { x: 0, z: 9, yaw: Math.PI, phase: 0, target: null }, camYaw = 0, keys = {}, joy = { x: 0, y: 0 };
  var npcs = [], doneZ = [], arrow, boardRing, view = { task: false, look: null };
  function zonePos(k) { var a = k * Math.PI / 3 + Math.PI / 6; return { x: Math.sin(a) * RZ, z: Math.cos(a) * RZ, a: a }; }

  function build() {
    T = AFRAME.THREE;
    registerComponents();
    var host = $("scene-host");
    host.innerHTML =
      '<a-scene renderer="colorManagement: true; antialias: true" vr-mode-ui="enabled: true" loading-screen="enabled: false" background="color: #070b24" fog="type: exponential; color: #0b1030; density: 0.012" cursor="rayOrigin: mouse" raycaster="objects: .hit; far: 80">' +
      '<a-entity light="type: hemisphere; color: #c7d2fe; groundColor: #3b2a52; intensity: 0.75"></a-entity>' +
      '<a-entity light="type: directional; intensity: 0.8; color: #fff1d6" position="6 10 4"></a-entity>' +
      '<a-entity id="world" space-sky></a-entity>' +
      '<a-entity id="camrig"><a-entity id="cam" camera="fov: 70" look-controls="enabled: false" position="0 0 0"></a-entity>' +
      '<a-entity laser-controls="hand: right" raycaster="objects: .hit; far: 60; lineColor: #ffd28a" thumb-move></a-entity>' +
      '<a-entity laser-controls="hand: left" raycaster="objects: .hit; far: 60; lineColor: #ffd28a" thumb-move></a-entity></a-entity>' +
      '</a-scene>';
    scene = host.querySelector("a-scene"); world = $("world"); camRig = $("camrig"); cam = $("cam");
    scene.addEventListener("loaded", function () {
      host.removeAttribute("aria-hidden");
      makeGround(); makeHub(); makePlayer();
      LV.forEach(function (L, k) { stages.push(makeZone(L, k)); doneZ.push(false); });
      makeNpcs(); controls();
      $("loading").hidden = true; $("hud").hidden = false; $("joy").hidden = false;
      voice("p1-intro");
      say("أهلًا! أنا <b>رائد</b>. امشِ في العالم وزُر <b>المناطق الست</b>. اتبع السهم، وادخل الدائرة المضيئة لتبدأ المهمة.");
      hud();
      requestAnimationFrame(frame);
    });
  }

  function registerComponents() {
    AFRAME.registerComponent("space-sky", {
      init: function () {
        var g = new T.BufferGeometry(), n = 2500, a = new Float32Array(n * 3);
        for (var i = 0; i < n; i++) { var r = 160 + Math.random() * 60, th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random()); a[i * 3] = r * Math.sin(ph) * Math.cos(th); a[i * 3 + 1] = r * Math.cos(ph) - 10; a[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th); }
        g.setAttribute("position", new T.BufferAttribute(a, 3));
        this.el.setObject3D("stars", new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 0.7, sizeAttenuation: true, fog: false })));
        var o = new T.Group();
        [["rgba(147,51,234,0.55)", -60, 40, -150, 160], ["rgba(20,184,166,0.45)", 140, 30, -60, 140], ["rgba(236,72,153,0.4)", -40, 50, 150, 150]].forEach(function (nb) { var s = glow(nb[0], nb[4]); s.material.fog = false; s.position.set(nb[1], nb[2], nb[3]); o.add(s); });
        var planet = ball(14, "#7c3aed", { e: "#4c1d95", ei: 0.5 }); planet.material.fog = false; planet.position.set(80, 45, -120); o.add(planet);
        var ring = new T.Mesh(new T.TorusGeometry(22, 1.2, 8, 80), new T.MeshBasicMaterial({ color: 0xfbbf24, fog: false })); ring.position.copy(planet.position); ring.rotation.x = 1.2; o.add(ring);
        this.el.setObject3D("neb", o);
      }
    });
    /* VR: the thumbstick walks Raed */
    AFRAME.registerComponent("thumb-move", {
      init: function () { this.el.addEventListener("thumbstickmoved", function (e) { joy.x = e.detail.x; joy.y = -e.detail.y; }); }
    });
  }

  function makeGround() {
    var o = new T.Group();
    var cv = document.createElement("canvas"); cv.width = cv.height = 512; var g = cv.getContext("2d");
    g.fillStyle = "#2a2350"; g.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.12)"; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 10, 0, 7); g.fill(); }
    var t = tex(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(10, 10);
    var ground = new T.Mesh(new T.CircleGeometry(WORLD_R + 6, 96), new T.MeshStandardMaterial({ map: t, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; o.add(ground);
    var rim = new T.Mesh(new T.TorusGeometry(WORLD_R + 6, 0.35, 10, 160), std("#ffb347", { e: "#ffb347", ei: 0.7 })); rim.rotation.x = Math.PI / 2; o.add(rim);
    /* roads from the hub to each zone */
    for (var k = 0; k < total; k++) {
      var p = zonePos(k), len = RZ - 6, road = new T.Mesh(new T.PlaneGeometry(3, len), std("#41386e"));
      road.rotation.x = -Math.PI / 2; road.rotation.z = -p.a; road.position.set(Math.sin(p.a) * (6 + len / 2), 0.01, Math.cos(p.a) * (6 + len / 2)); o.add(road);
      for (var d = 7; d < RZ - 1; d += 2.2) { var dot = new T.Mesh(new T.CircleGeometry(0.16, 12), new T.MeshBasicMaterial({ color: 0xffd28a })); dot.rotation.x = -Math.PI / 2; dot.position.set(Math.sin(p.a) * d, 0.02, Math.cos(p.a) * d); o.add(dot); }
    }
    /* scattered space rocks and crystals */
    for (var r = 0; r < 40; r++) {
      var a = Math.random() * Math.PI * 2, rad = 8 + Math.random() * (WORLD_R - 8);
      var near = false; for (var z = 0; z < total; z++) { var q = zonePos(z); if (Math.hypot(Math.sin(a) * rad - q.x, Math.cos(a) * rad - q.z) < 12) near = true; }
      if (near || Math.abs(((a - Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6) < 0.15) continue;
      var m = r % 3 ? new T.Mesh(new T.DodecahedronGeometry(0.4 + Math.random() * 0.9), std("#5b4d8c")) : new T.Mesh(new T.OctahedronGeometry(0.5 + Math.random() * 0.5), std("#67e8f9", { e: "#0891b2", ei: 0.6 }));
      m.position.set(Math.sin(a) * rad, 0.3, Math.cos(a) * rad); m.rotation.set(Math.random(), Math.random(), Math.random()); o.add(m);
    }
    world.setObject3D("ground", o);
    /* tap on the ground: walk there */
    var gEl = hitEnt(new T.Mesh(new T.CircleGeometry(WORLD_R + 6, 48), new T.MeshBasicMaterial({ visible: false })), world, [0, 0.005, 0], function () {});
    gEl.object3D.children[0] && (gEl.object3D.children[0].rotation.x = -Math.PI / 2);
    gEl.getObject3D("mesh").rotation.x = -Math.PI / 2;
    gEl.removeEventListener("mouseenter", function () {});
    gEl.addEventListener("mouseenter", function () { gEl.object3D.scale.setScalar(1); });
    gEl.addEventListener("click", function (e) { var p = e.detail && e.detail.intersection && e.detail.intersection.point; if (p && dragMoved < 10 && !view.task) pl.target = { x: p.x, z: p.z }; });
  }

  /* the hub: Najma's train at its station; after the six zones, step into the gold ring to board */
  function makeHub() {
    var o = new T.Group();
    var deck = new T.Mesh(new T.CylinderGeometry(6, 6.3, 0.4, 48), std("#1d2747", { m: 0.2 })); deck.position.y = 0.2; o.add(deck);
    var edge = new T.Mesh(new T.TorusGeometry(6, 0.12, 8, 96), std("#ffb347", { e: "#ffb347", ei: 0.9 })); edge.rotation.x = Math.PI / 2; edge.position.y = 0.42; o.add(edge);
    var tr = trainModel(); tr.position.set(0, 0.45, -1.5); o.add(tr);
    var nm = plane(sign("محطة قطار نجمة", { w: 1024, h: 180, bg: "rgba(255,179,71,0.95)", ink: "#1b2559", ring: "#fff" }), 4); nm.position.set(0, 4.2, -1.5); o.add(nm);
    var nm2 = nm.clone(); nm2.rotation.y = Math.PI; nm2.position.z = -1.6; o.add(nm2);
    boardRing = new T.Mesh(new T.RingGeometry(1.1, 1.5, 48), new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, side: T.DoubleSide })); boardRing.rotation.x = -Math.PI / 2; boardRing.position.set(0, 0.45, 2.2); boardRing.visible = false; o.add(boardRing);
    world.setObject3D("hub", o);
  }
  function trainModel() {
    var o = new T.Group();
    function wagon(c, x) { var w = new T.Mesh(new T.BoxGeometry(2.4, 1.1, 1.6), std(c, { m: 0.2 })); w.position.set(x, 0.75, 0); o.add(w); var rf = new T.Mesh(new T.BoxGeometry(2.6, 0.12, 1.8), std("#1e3a8a")); rf.position.set(x, 1.36, 0); o.add(rf); [-0.8, 0.8].forEach(function (dx) { [-0.82, 0.82].forEach(function (z) { var wh = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.14, 18), std("#111827", { m: 0.6 })); wh.rotation.x = Math.PI / 2; wh.position.set(x + dx, 0.28, z); o.add(wh); }); }); }
    var body = new T.Mesh(new T.CylinderGeometry(0.75, 0.75, 2.6, 28), std("#ef4444", { m: 0.3, r: 0.4 })); body.rotation.z = Math.PI / 2; body.position.set(-3.3, 0.95, 0); o.add(body);
    var cab = new T.Mesh(new T.BoxGeometry(1.2, 1.7, 1.7), std("#ef4444", { m: 0.3, r: 0.4 })); cab.position.set(-1.6, 1.1, 0); o.add(cab);
    var chim = new T.Mesh(new T.CylinderGeometry(0.2, 0.28, 0.7, 18), std("#1f2937")); chim.position.set(-4, 1.9, 0); o.add(chim);
    var fc = document.createElement("canvas"); fc.width = fc.height = 256; var g = fc.getContext("2d");
    g.fillStyle = "#fde68a"; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.fillStyle = "#1b2559"; [[88, 108], [168, 108]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 16, 0, 7); g.fill(); });
    g.lineWidth = 12; g.strokeStyle = "#1b2559"; g.beginPath(); g.arc(128, 140, 50, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    var face = plane(fc, 1.2); face.position.set(-4.62, 0.95, 0); face.rotation.y = -Math.PI / 2; o.add(face);
    wagon("#facc15", 0.2); wagon("#3b82f6", 2.9); wagon("#22c55e", 5.6);
    o.position.x = -1; return o;
  }

  /* Raed: a small astronaut built from simple shapes; arms and legs swing while he walks */
  function person(suit, skin, o) {
    o = o || {}; var g = new T.Group(), parts = {};
    var body = new T.Mesh(new T.CylinderGeometry(0.26, 0.3, 0.62, 18), std(suit)); body.position.y = 0.78; g.add(body);
    var head = ball(0.24, skin); head.position.y = 1.32; g.add(head);
    if (o.helmet) { var hm = new T.Mesh(new T.SphereGeometry(0.33, 28, 18), new T.MeshStandardMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.3 })); hm.position.y = 1.32; g.add(hm); }
    if (o.hair) { var hr = new T.Mesh(new T.SphereGeometry(0.25, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(o.hair)); hr.position.y = 1.36; g.add(hr); }
    [-0.1, 0.1].forEach(function (x) { var e = ball(0.035, "#111827"); e.position.set(x, 1.36, -0.22); g.add(e); });
    var sm = new T.Mesh(new T.TorusGeometry(0.06, 0.012, 6, 16, Math.PI), std("#7f1d1d")); sm.position.set(0, 1.25, -0.225); sm.rotation.z = Math.PI; g.add(sm);
    function limb(x, y, len, c) { var piv = new T.Group(); piv.position.set(x, y, 0); var m = new T.Mesh(new T.CylinderGeometry(0.075, 0.07, len, 10), std(c)); m.position.y = -len / 2; piv.add(m); g.add(piv); return piv; }
    parts.la = limb(-0.33, 1.02, 0.5, suit); parts.ra = limb(0.33, 1.02, 0.5, suit);
    parts.ll = limb(-0.12, 0.48, 0.48, o.legs || "#1e3a8a"); parts.rl = limb(0.12, 0.48, 0.48, o.legs || "#1e3a8a");
    if (o.pack) { var bp = new T.Mesh(new T.BoxGeometry(0.4, 0.45, 0.18), std(o.pack)); bp.position.set(0, 0.85, 0.3); g.add(bp); }
    g.userData.parts = parts; return g;
  }
  function animate(g, phase, moving) {
    var p = g.userData.parts, s = moving ? Math.sin(phase) * 0.7 : 0;
    p.la.rotation.x = s; p.ra.rotation.x = -s; p.ll.rotation.x = -s; p.rl.rotation.x = s;
    g.children[0].position.y = 0.78 + (moving ? Math.abs(Math.sin(phase)) * 0.05 : 0);
  }
  function makePlayer() {
    player = person("#f8fafc", "#f2c9a0", { helmet: true, pack: "#ef4444", legs: "#e2e8f0" });
    var flag = plane(sign("رائد", { w: 320, h: 120, bg: "rgba(37,99,235,0.95)", ring: "#fff" }), 0.7); flag.position.y = 2.05; player.add(flag); player.userData.flag = flag;
    world.setObject3D("player", player);
    arrow = new T.Mesh(new T.ConeGeometry(0.28, 0.7, 16), std("#facc15", { e: "#facc15", ei: 0.8 })); arrow.rotation.x = -Math.PI / 2;
    var ag = new T.Group(); ag.add(arrow); world.object3D.add(ag); arrow = ag;
  }

  /* other characters: explorers walking around the hub roads, and a guide waving in each zone */
  function makeNpcs() {
    var looks = [["#22c55e", "#8d5524", { hair: "#1f2937" }], ["#ec4899", "#f2c9a0", { hair: "#4a2c0a" }], ["#f8fafc", "#c68642", { helmet: true, pack: "#3b82f6", legs: "#cbd5e1" }], ["#a855f7", "#e0ac69", { hair: "#111827" }], ["#f97316", "#f2c9a0", { hair: "#7c2d12" }], ["#f8fafc", "#f2c9a0", { helmet: true, pack: "#22c55e", legs: "#cbd5e1" }], ["#06b6d4", "#8d5524", { hair: "#111827" }], ["#eab308", "#c68642", { hair: "#1f2937" }]];
    looks.forEach(function (lk, i) {
      var g = person(lk[0], lk[1], lk[2]); world.object3D.add(g);
      var r = 9 + (i % 4) * 7, a0 = i * 0.8;
      npcs.push({ g: g, tick: function (t) { var sp = (i % 2 ? 1 : -1) * 0.18 / (r / 10), a = a0 + t / 1000 * sp; g.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); g.rotation.y = a + (sp > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI; animate(g, t / 160 + i, true); } });
    });
    stages.forEach(function (s, k) {
      var g = person(ZC[k], ["#f2c9a0", "#c68642", "#8d5524"][k % 3], k % 2 ? { helmet: true, pack: ZC[k], legs: "#cbd5e1" } : { hair: "#1f2937" });
      var holder = hitEnt(g, s.root, [-2.6, 0, -0.8], function () { voice("p1-l" + k); say("<b>" + esc(s.L.prompt) + "</b>"); });
      g.rotation.y = 0.6;
      var bubble = plane(sign("المسني لأعيد المهمة", { w: 640, h: 120 }), 1.4); bubble.position.y = 2.05; g.add(bubble); s.bubble = bubble;
      npcs.push({ g: g, tick: function (t) { var p = g.userData.parts; p.ra.rotation.z = -2.4 + Math.sin(t / 250) * 0.4; p.ra.rotation.x = 0; g.children[0].position.y = 0.78 + Math.abs(Math.sin(t / 400)) * 0.03; } });
      void holder;
    });
  }

  /* ---------- one zone ---------- */
  function makeZone(L, k) {
    var p = zonePos(k), root = ent(world, [p.x, 0.35, p.z]);
    root.object3D.rotation.y = p.a + Math.PI;
    var s = { root: root, L: L, cards: [], k: k, pos: p };
    var g = new T.Group();
    var patch = new T.Mesh(new T.CircleGeometry(9.5, 64), std(ZC[k], { r: 0.9 })); patch.material.color.multiplyScalar(0.45); patch.rotation.x = -Math.PI / 2; patch.position.set(0, -0.33, -2.5); g.add(patch);
    var ring = new T.Mesh(new T.RingGeometry(1.1, 1.45, 48), new T.MeshBasicMaterial({ color: new T.Color(ZC[k]), transparent: true, opacity: 0.95, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = -0.3; g.add(ring); s.ring = ring;
    /* gate with the zone name, facing the road */
    var gate = new T.Group(); [-2.3, 2.3].forEach(function (x) { var pl2 = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 3.6, 12), std(ZC[k], { e: ZC[k], ei: 0.25 })); pl2.position.set(x, 1.45, 0); gate.add(pl2); });
    var gn = plane(sign(ZN[k], { w: 1024, h: 200, bg: "rgba(10,16,40,0.92)", ring: ZC[k] }), 4.4); gn.position.set(0, 3.2, 0); gn.rotation.y = Math.PI; gate.add(gn);
    var gn2 = gn.clone(); gn2.rotation.y = 0; gn2.position.z = -0.02; gate.add(gn2);
    gate.position.set(0, -0.35, 5.2); g.add(gate); s.gate = gate;
    /* beacon: grey until the zone is done, then green */
    var bc = new T.Mesh(new T.CylinderGeometry(0.3, 0.45, 5, 16), std("#475569")); bc.position.set(6.2, 2.1, -6); g.add(bc);
    var bl = ball(0.55, "#64748b", { e: "#000000" }); bl.position.set(6.2, 4.9, -6); g.add(bl); s.beacon = bl;
    var bg = glow("rgba(74,222,128,0.9)", 4); bg.position.copy(bl.position); bg.visible = false; g.add(bg); s.beaconGlow = bg;
    root.setObject3D("platform", g);
    s.prompt = plane(sign(L.prompt, { w: 1024, h: 220 }), 2.5); s.prompt.position.set(0, 2.45, -3.5); s.prompt.visible = false; g.add(s.prompt);
    decor(s, k);
    return s;
  }

  function decor(s, k) {
    var g = new T.Group(), root = s.root; root.setObject3D("decor", g);
    if (k === 0) {
      /* light: the Sun (switch), a star and a lamp glow by themselves; Moon, Earth and mirror only reflect */
      var sun = ball(0.9, "#ffb703", { e: "#ff8c00", ei: 1.3 }); sun.position.set(3.6, 4.2, -9); g.add(sun);
      var halo = glow("rgba(255,200,90,1)", 4.5); halo.position.copy(sun.position); g.add(halo);
      var sl = new T.PointLight(0xffd59a, 2.2, 30, 1); sl.position.copy(sun.position); g.add(sl);
      var refl = [], self = [];
      var moon = ball(0.45, "#d1d5db"); moon.position.set(-1.2, 4.6, -9); g.add(moon); refl.push(moon);
      var earth = ball(0.5, "#3b82f6"); earth.position.set(0.4, 4.4, -9); g.add(earth); refl.push(earth);
      var mir = new T.Mesh(new T.BoxGeometry(0.9, 1.2, 0.06), std("#e5e7eb", { m: 0.9, r: 0.1 })); mir.position.set(-3, 4.2, -9); g.add(mir); refl.push(mir);
      var star = new T.Mesh(new T.OctahedronGeometry(0.4), std("#fff7ae", { e: "#ffe066", ei: 1.4 })); star.position.set(-4.6, 5.2, -9); g.add(star); self.push(star);
      var sg = glow("rgba(255,240,150,0.9)", 1.8); sg.position.copy(star.position); g.add(sg);
      var bulb = ball(0.28, "#fff7cc", { e: "#ffe08a", ei: 1.5 }); bulb.position.set(5.4, 4.3, -8); g.add(bulb);
      var pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 4.6, 10), std("#475569")); pole.position.set(5.4, 2, -8); g.add(pole);
      var bg2 = glow("rgba(255,236,170,0.9)", 1.6); bg2.position.copy(bulb.position); g.add(bg2);
      var sw = { label: "أطفئ الشمس", emoji: "☀️" };
      var swE = hitEnt(plane(card(sw), 1.0), root, innerHeight > innerWidth ? [0, 3.45, -4.6] : [3.3, 2.75, -4.6], function () {
        st.sunOn = !st.sunOn; sun.material.emissiveIntensity = st.sunOn ? 1.3 : 0.05; sun.material.color.set(st.sunOn ? "#ffb703" : "#3f3f46");
        halo.visible = st.sunOn; sl.intensity = st.sunOn ? 2.2 : 0;
        refl.forEach(function (m) { m.material.color.multiplyScalar(st.sunOn ? 4 : 0.25); });
        sw.label = st.sunOn ? "أطفئ الشمس" : "أشعل الشمس"; setCard(swE, sw);
        say(st.sunOn ? "أشعلت الشمس: عاد القمر والأرض والمرآة يلمعون." : "أطفأت الشمس! انظر: <b>القمر والأرض والمرآة أظلمت</b>، والنجمة والمصباح ما زالا يضيئان.");
        U.sfx.drop();
      });
    } else if (k === 1) {
      var e1 = ball(0.8, "#3b82f6"); e1.position.set(0, 4.3, -9); g.add(e1);
      var piv = new T.Group(); piv.position.copy(e1.position); g.add(piv);
      var m1 = ball(0.3, "#e5e7eb"); m1.position.set(-4, 0.6, 1); piv.add(m1); s.moon = m1; s.piv = piv;
      var cl = new T.Group(); [[0, 0, 0.5], [0.5, 0.1, 0.4], [-0.5, 0.05, 0.4], [0.2, 0.35, 0.35]].forEach(function (c) { var b = ball(c[2], "#f8fafc"); b.position.set(c[0], c[1], c[2] * 0); cl.add(b); }); cl.position.set(4, 4.6, -9); g.add(cl);
      var stx = new T.Mesh(new T.OctahedronGeometry(0.45), std("#fff7ae", { e: "#ffe066", ei: 1.3 })); stx.position.set(-4.4, 5, -9.5); g.add(stx);
      s.tick = function (t) { if (s.orbit) { piv.rotation.y = t / 1400; } else { m1.position.y = 0.6 + Math.sin(t / 700) * 0.3; } };
    } else if (k === 2) {
      var sun2 = ball(0.8, "#ffb703", { e: "#ff8c00", ei: 1.3 }); sun2.position.set(0, 4.4, -10); g.add(sun2);
      var h2 = glow("rgba(255,200,90,1)", 4); h2.position.copy(sun2.position); g.add(h2);
      var orb = new T.Mesh(new T.TorusGeometry(3, 0.02, 8, 120), new T.MeshBasicMaterial({ color: 0x8aa0ff })); orb.position.copy(sun2.position); orb.rotation.x = Math.PI / 2.3; g.add(orb);
      var piv2 = new T.Group(); piv2.position.copy(sun2.position); piv2.rotation.x = Math.PI / 2.3 - Math.PI / 2; g.add(piv2);
      var e2 = ball(0.35, "#3b82f6"); e2.position.set(3, 0, 0); piv2.add(e2);
      var dayM = plane(sign("اليوم ١", { w: 512, h: 140 }), 1.6); dayM.position.set(3.8, 2.4, -6); g.add(dayM);
      var last = -1;
      s.tick = function (t) {
        var d = Math.floor((t / 30) % 365) + 1; piv2.rotation.y = -d / 365 * Math.PI * 2;
        var shown = Math.floor(d / 5); if (shown !== last) { last = shown; dayM.material.map.dispose(); dayM.material.map = tex(sign(d >= 360 ? "سنة كاملة! ٣٦٥ يومًا" : "اليوم " + U.ar(d), { w: 512, h: 140 })); }
      };
    } else if (k === 3) {
      var pl = new T.Group();
      var fus = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 2.4, 16), std("#f8fafc")); fus.rotation.z = Math.PI / 2; pl.add(fus);
      var wing = new T.Mesh(new T.BoxGeometry(0.7, 0.06, 2.6), std("#60a5fa")); pl.add(wing);
      var tl = new T.Mesh(new T.BoxGeometry(0.4, 0.7, 0.06), std("#60a5fa")); tl.position.set(1.1, 0.35, 0); pl.add(tl);
      g.add(pl);
      s.tick = function (t) { var f = (t / 6000) % 1; pl.position.set(-2 + f * 6, 3.4 + f * 3, -5 - f * 60); };
    } else if (k === 4) {
      var chair = new T.Group();
      var seat = new T.Mesh(new T.BoxGeometry(0.8, 0.1, 0.8), std("#a16207")); seat.position.y = 0.55; chair.add(seat);
      var back = new T.Mesh(new T.BoxGeometry(0.8, 0.9, 0.1), std("#a16207")); back.position.set(0, 1, -0.35); chair.add(back);
      [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]].forEach(function (p) { var l = new T.Mesh(new T.BoxGeometry(0.08, 0.55, 0.08), std("#713f12")); l.position.set(p[0], 0.27, p[1]); chair.add(l); });
      chair.position.set(3.6, -0.35, -6.5); g.add(chair);
      var cols = ["#ec4899", "#22c55e", "#a855f7"];
      s.L.items.forEach(function (it, i) {
        var steps = [1, 3, 5][i] || i * 2 + 1, kid = new T.Group();
        var body = new T.Mesh(new T.CylinderGeometry(0.22, 0.28, 0.8, 16), std(cols[i % 3])); body.position.y = 0.4; kid.add(body);
        var head = ball(0.2, "#f2c9a0"); head.position.y = 1.0; kid.add(head);
        kid.position.set(3.6 - steps * 0.75, -0.35, -6.5); g.add(kid);
        var nm = plane(sign(it.label.split(":")[0], { w: 400, h: 140 }), 0.8); nm.position.set(3.6 - steps * 0.75, 1.5, -6.5); g.add(nm);
        for (var j = 1; j <= steps; j++) { var fp = new T.Mesh(new T.CircleGeometry(0.12, 16), new T.MeshBasicMaterial({ color: 0xffd28a })); fp.rotation.x = -Math.PI / 2; fp.position.set(3.6 - j * 0.75, -0.34, -6.2); g.add(fp); }
      });
    } else if (k === 5) {
      var tree = new T.Group();
      var trunk = new T.Mesh(new T.CylinderGeometry(0.15, 0.2, 1.2, 12), std("#7c4a1e")); trunk.position.y = 0.6; tree.add(trunk);
      var top = ball(0.7, "#16a34a"); top.position.y = 1.5; tree.add(top);
      tree.position.set(0, -0.35, -8); g.add(tree);
      var runners = [];
      [[1.3, "#ef4444"], [3.2, "#3b82f6"]].forEach(function (r) {
        var ring = new T.Mesh(new T.TorusGeometry(r[0], 0.04, 8, 120), new T.MeshBasicMaterial({ color: r[1] })); ring.rotation.x = Math.PI / 2; ring.position.set(0, -0.3, -8); g.add(ring);
        var b = ball(0.2, r[1], { e: r[1], ei: 0.4 }); g.add(b); runners.push({ r: r[0], b: b, laps: 0 });
      });
      var lapM = plane(sign("", { w: 768, h: 140 }), 2.6); lapM.position.set(0, 2.2, -6); g.add(lapM); var lastL = "";
      s.tick = function (t) {
        runners.forEach(function (x) { var dist = t / 1000 * 1.2, a = dist / x.r; x.laps = Math.floor(a / (Math.PI * 2)); x.b.position.set(Math.cos(a) * x.r, -0.1, -8 + Math.sin(a) * x.r); });
        var txt = "الصغيرة: " + U.ar(runners[0].laps) + " دورات · الكبيرة: " + U.ar(runners[1].laps);
        if (txt !== lastL) { lastL = txt; lapM.material.map.dispose(); lapM.material.map = tex(sign(txt, { w: 768, h: 140 })); }
      };
    }
  }

  /* ---------- a level at a station ---------- */
  function begin(k) {
    st.k = k; st.miss = 0; st.done = 0; st.sel = null; st.busy = false;
    var s = stages[k], L = s.L, root = s.root;
    voice("p1-l" + k);
    say("<b>" + esc(L.prompt) + "</b>");
    hud();
    var n = L.items.length, items = L.items.map(function (it, i) { return { it: it, i: i }; });
    var order = U.shuffle(items); if (L.type === "order" && order.every(function (o, j) { return o.i === j; }) && n > 1) order.reverse();
    var TALL = innerHeight > innerWidth, span = Math.min(TALL ? 2.6 : 4.6, n * 1.05), y = L.type === "sort" ? 1.75 : 1.45;
    st.need = L.type === "choose" ? L.items.filter(function (x) { return x.ok; }).length : n;
    s.cards = [];
    order.forEach(function (o, j) {
      var x = n === 1 ? 0 : span / 2 - j * span / (n - 1), yy = y;
      if (TALL && n > 3) { var per = Math.ceil(n / 2), row = Math.floor(j / per), c = j % per, sp2 = 2.2; x = per === 1 ? 0 : sp2 / 2 - c * sp2 / (per - 1); yy = y + 0.12 - row * 0.72; }
      var e = hitEnt(plane(card(o.it), 0.9), root, [x, yy, -3.2], function (el) { tap(el); });
      e._it = o.it; e._i = o.i; s.cards.push(e);
    });
    if (L.type === "sort") {
      s.bins = L.bins.map(function (name, bi) {
        var gB = new T.Group();
        var box = new T.Mesh(new T.BoxGeometry(TALL ? 1.5 : 1.7, 0.7, 1), std(bi ? "#2563eb" : "#f59e0b", { m: 0.2 })); gB.add(box);
        var lb = plane(sign(name, { w: 768, h: 200 }), 1.6); lb.position.set(0, 0.62, 0.52); gB.add(lb);
        var e = hitEnt(gB, root, [bi ? (TALL ? -1.0 : -1.6) : (TALL ? 1.0 : 1.6), 0.25, -3.4], function () { putIn(bi, e); });
        e._got = 0; return e;
      });
    }
    if (L.type === "order") {
      s.slots = L.items.map(function (_, i) { var x = n === 1 ? 0 : span / 2 - i * span / (n - 1); var m = plane(sign(U.ar(i + 1), { w: 256, h: 256 }), 0.45); m.position.set(x, 0.55, -3.2); root.object3D.add(m); return { x: x, m: m }; });
    }
  }
  function tap(el) {
    var L = stages[st.k].L, it = el._it;
    if (el._placed) return;
    if (L.type === "choose") {
      if (it.ok) { placed(el); el.object3D.position.y += 0.15; say("نعم! «" + esc(it.label) + "» صحيح.", "good"); if (st.k === 1) stages[1].orbit = true; }
      else nope(el, "«" + esc(it.label) + "» ليس الإجابة. راقب المشهد وجرّب غيره.");
    } else if (L.type === "order") {
      if (el._i === st.done) { var sl = stages[st.k].slots[st.done]; placed(el); el.object3D.position.set(sl.x, 0.95, -3.1); say(st.done < st.need ? "صحيح! ماذا يأتي بعده؟" : "رتّبتها كلها!", "good"); }
      else nope(el, st.done === 0 ? "ليس هذا أولًا. ما الذي يأتي في البداية؟" : "ليس بعدُ. ما الذي يأتي الآن؟");
    } else {
      if (st.sel) setCard(st.sel, st.sel._it);
      st.sel = st.sel === el ? null : el;
      if (st.sel) { setCard(el, it, "sel"); say("الآن المس العربة المناسبة: <b>" + esc(L.bins.join("</b> أو <b>")) + "</b>"); }
    }
  }
  function putIn(bi, binEl) {
    var L = stages[st.k].L, el = st.sel;
    if (!el) { say("المس بطاقة أولًا، ثم العربة."); return; }
    st.sel = null;
    if (el._it.bin === bi) {
      placed(el); var c = binEl._got++;
      el.object3D.scale.setScalar(0.55); el.object3D.position.set(binEl.object3D.position.x + (c % 3 - 1) * 0.5, 0.95 + Math.floor(c / 3) * 0.45, -3.3);
      say("أحسنت! «" + esc(el._it.label) + "» في «" + esc(L.bins[bi]) + "».", "good");
    } else { setCard(el, el._it); nope(el, "«" + esc(el._it.label) + "» ليس في «" + esc(L.bins[bi]) + "». " + (st.k === 0 ? "أطفئ الشمس وراقب: هل يبقى مضيئًا؟" : "جرّب العربة الأخرى.")); }
  }
  function placed(el) {
    el._placed = true; el.classList.remove("hit"); setCard(el, el._it, "ok"); U.sfx.right();
    st.done += 1; st.fuel += 1 / (st.need * total); hud();
    if (st.done >= st.need) { st.busy = true; setTimeout(levelDone, 900); }
  }
  function nope(el, msg) {
    st.miss += 1; U.sfx.wrong(); say(msg, "bad"); setCard(el, el._it, "bad");
    var o = el.object3D, x0 = o.position.x, t0 = performance.now();
    (function shake(now) { var t = (now - t0) / 450; o.position.x = x0 + Math.sin(t * 30) * 0.06 * (1 - t); if (t < 1) requestAnimationFrame(shake); else { o.position.x = x0; setCard(el, el._it); } })(t0);
  }
  function hud() {
    var sum = st.stars.reduce(function (a, b) { return a + (b || 0); }, 0), n = doneZ.filter(Boolean).length;
    $("h-stage").textContent = n >= total ? "عُد إلى القطار!" : "المناطق " + U.ar(n) + " من " + U.ar(total);
    $("h-stars").textContent = U.ar(sum);
    $("h-fuel").style.width = Math.round(Math.min(1, st.fuel) * 100) + "%";
  }
  /* entering a zone's circle starts its task */
  function startTask(k) {
    view.task = true; pl.target = null; st.k = k;
    var s = stages[k]; s.prompt.visible = true; s.ring.visible = false; s.gate.visible = false;
    var w = new T.Vector3(1.9, 0, 0.6); s.root.object3D.localToWorld(w); pl.x = w.x; pl.z = w.z; pl.yaw = s.pos.a + Math.PI;
    var lk = new T.Vector3(0, 1.6, -3.2); s.root.object3D.localToWorld(lk);
    var tall = innerHeight > innerWidth, cp = new T.Vector3(0, tall ? 3.0 : 2.7, tall ? 4.6 : 2.7); s.root.object3D.localToWorld(cp);
    view.look = { p: cp, t: lk };
    begin(k);
  }
  function levelDone() {
    var k = st.k, s = stages[k], L = s.L, sc = st.miss === 0 ? 3 : st.miss <= 2 ? 2 : 1;
    st.stars[k] = sc; doneZ[k] = true; U.sfx.win(); voice("p1-w" + k);
    s.beacon.material.color.set("#4ade80"); s.beacon.material.emissive.set("#16a34a"); s.beaconGlow.visible = true;
    say("⭐".repeat(sc) + " <b>" + esc(L.win || "أحسنت!") + "</b>", "good"); hud();
    if (sc === 3) U.confetti(1400);
    setTimeout(function () {
      s.cards.forEach(function (c) { c.object3D.visible = false; c.classList.remove("hit"); });
      if (s.bins) s.bins.forEach(function (b) { b.object3D.visible = false; b.classList.remove("hit"); });
      if (s.slots) s.slots.forEach(function (x) { x.m.visible = false; });
      s.prompt.visible = false; s.gate.visible = true; st.busy = false; view.task = false; view.look = null;
      var left = doneZ.filter(function (d) { return !d; }).length;
      if (!left) { boardRing.visible = true; say("🎉 أنجزت المناطق الست! امتلأ الوقود. <b>عُد إلى محطة القطار</b> وادخل الدائرة الذهبية لتركب."); }
      else say("رائع! اتبع السهم إلى المنطقة التالية. باقي " + U.ar(left) + ".");
    }, 3200);
  }
  function finish() {
    if (st.k === total) return; st.k = total; hud(); voice("p1-end"); U.confetti(3500);
    view.task = true;
    var sum = st.stars.reduce(function (a, b) { return a + b; }, 0);
    say("🎉 <b>امتلأ خزان الوقود، وانطلق قطار نجمة!</b> جمعت ⭐ " + U.ar(sum) + " من " + U.ar(total * 3), "good");
    var hub = world.getObject3D("hub"), tr = hub.children[2], t0 = performance.now();
    pl.x = 0; pl.z = -0.2; player.visible = false;
    view.look = { p: new T.Vector3(10, 5, 10), t: new T.Vector3(0, 1, -1.5) };
    (function step(now) { var t = Math.min(1, (now - t0) / 5000); tr.position.x = -1 - t * t * 40; if (t < 1) requestAnimationFrame(step); else endDialog(sum); })(t0);
    try { localStorage.setItem("vr-path1", JSON.stringify({ stars: st.stars, at: Date.now() })); } catch (e) { /* storage blocked */ }
  }
  function endDialog(sum) {
    if (scene && scene.is("vr-mode")) { try { scene.exitVR(); } catch (e) { /* not in VR */ } }
    $("joy").hidden = true;
    var ov = U.el("div", "overlay"), dlg = U.el("div", "dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true");
    dlg.innerHTML = '<span class="emoji big" aria-hidden="true">🚂</span><h2>أكملت رحلة نجمة!</h2><p class="end-stars"></p><p>أنت جاهز الآن لتقييم المحطة في الكتاب.</p>';
    dlg.querySelector(".end-stars").textContent = "⭐ " + U.ar(sum) + " من " + U.ar(total * 3);
    var back = U.el("button", "btn block", "ارجع إلى الكتاب"); back.type = "button";
    var again = U.el("button", "btn block ghost", "العب مرة أخرى"); again.type = "button";
    dlg.appendChild(back); dlg.appendChild(again); ov.appendChild(dlg); document.body.appendChild(ov); back.focus();
    back.addEventListener("click", function () { U.backToBook(P.page); });
    again.addEventListener("click", function () { location.reload(); });
  }

  /* ---------- controls: keys, on-screen stick, tap the ground, drag to turn the camera, VR thumbstick ---------- */
  var dragMoved = 0;
  function controls() {
    addEventListener("keydown", function (e) { keys[e.key.toLowerCase()] = true; if (/^arrow/.test(e.key.toLowerCase())) e.preventDefault(); });
    addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
    var cv = scene.canvas, sx = 0, lx = 0, down = false;
    cv.addEventListener("pointerdown", function (e) { down = true; sx = lx = e.clientX; dragMoved = 0; });
    addEventListener("pointermove", function (e) { if (!down) return; dragMoved = Math.max(dragMoved, Math.abs(e.clientX - sx)); if (!view.task) camYaw -= (e.clientX - lx) * 0.006; lx = e.clientX; });
    addEventListener("pointerup", function () { down = false; });
    var pad = $("joy"), knob = pad.firstElementChild, id = null;
    pad.addEventListener("pointerdown", function (e) { id = e.pointerId; pad.setPointerCapture(id); mv(e); });
    pad.addEventListener("pointermove", function (e) { if (e.pointerId === id) mv(e); });
    function end() { id = null; joy.x = joy.y = 0; knob.style.transform = ""; }
    pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end);
    function mv(e) { var r = pad.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = -y; knob.style.transform = "translate(" + x * 30 + "px," + y * 30 + "px)"; }
  }

  var last = 0, camPos = null;
  function frame(t) {
    var dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    stages.forEach(function (s) { if (s.tick) s.tick(t); });
    npcs.forEach(function (n) { n.tick(t); });
    var inVR = scene.is("vr-mode");
    /* movement */
    var f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) + joy.y, r = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x;
    if (keys.q) camYaw += dt * 1.8; if (keys.e) camYaw -= dt * 1.8;
    var heading = inVR ? camHeading() : camYaw, mx = 0, mz = 0, moving = false;
    if (!view.task && (Math.abs(f) > 0.1 || Math.abs(r) > 0.1)) {
      pl.target = null;
      mx = (-Math.sin(heading) * f + Math.cos(heading) * r); mz = (-Math.cos(heading) * f - Math.sin(heading) * r);
    } else if (!view.task && pl.target) {
      mx = pl.target.x - pl.x; mz = pl.target.z - pl.z; if (Math.hypot(mx, mz) < 0.3) pl.target = null;
    }
    var l = Math.hypot(mx, mz);
    if (l > 0.01) {
      moving = true; mx /= Math.max(1, l); mz /= Math.max(1, l); if (l < 1) { mx = mx / l; mz = mz / l; }
      var sp = 5.2; pl.x += mx * sp * dt; pl.z += mz * sp * dt;
      var d0 = Math.hypot(pl.x, pl.z); if (d0 > WORLD_R) { pl.x *= WORLD_R / d0; pl.z *= WORLD_R / d0; }
      var want = Math.atan2(-mx, -mz), dy = ((want - pl.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; pl.yaw += dy * Math.min(1, dt * 10);
      pl.phase += dt * 11;
    }
    var onHub = Math.hypot(pl.x, pl.z) < 6.2;
    player.position.set(pl.x, onHub ? 0.4 : 0, pl.z); player.rotation.y = pl.yaw; animate(player, pl.phase, moving);
    player.userData.flag.lookAt(camRig.object3D.position);
    /* zones and the train */
    if (!view.task) {
      for (var k = 0; k < total; k++) { if (doneZ[k]) continue; var w = stages[k].root.object3D.position; if (Math.hypot(pl.x - w.x, pl.z - w.z) < 1.5) { startTask(k); break; } }
      if (boardRing.visible && Math.hypot(pl.x - 0, pl.z - 2.2) < 1.5) { boardRing.visible = false; finish(); }
    }
    stages.forEach(function (s, k) { s.ring.material.opacity = doneZ[k] ? 0.2 : 0.6 + Math.sin(t / 300) * 0.35; s.bubble.rotation.y = 0; });
    if (boardRing.visible) boardRing.material.opacity = 0.6 + Math.sin(t / 250) * 0.35;
    /* the guide arrow at Raed's feet: to the nearest zone not done yet, or to the train */
    var goal = null, best = 1e9;
    for (var z = 0; z < total; z++) if (!doneZ[z]) { var q = stages[z].root.object3D.position, dd = Math.hypot(q.x - pl.x, q.z - pl.z); if (dd < best) { best = dd; goal = q; } }
    if (!goal && boardRing.visible) goal = { x: 0, z: 2.2 };
    arrow.visible = !!goal && !view.task;
    if (goal) { arrow.position.set(pl.x, 0.25 + Math.sin(t / 200) * 0.05, pl.z); arrow.rotation.y = Math.atan2(goal.x - pl.x, goal.z - pl.z); arrow.children[0].position.set(0, 0, 1.1); arrow.children[0].rotation.set(Math.PI / 2, 0, 0); }
    /* camera */
    if (inVR) {
      camRig.object3D.position.set(pl.x, 0, pl.z); player.visible = false;
    } else {
      if (st.k !== total) player.visible = true;
      var want2, look;
      if (view.look) { want2 = view.look.p; look = view.look.t; }
      else { want2 = new T.Vector3(pl.x + Math.sin(camYaw) * 6.5, 4.2, pl.z + Math.cos(camYaw) * 6.5); look = new T.Vector3(pl.x, 1.3, pl.z); }
      if (!camPos) camPos = want2.clone(); camPos.lerp(want2, Math.min(1, dt * 4));
      camRig.object3D.position.copy(camPos); camRig.object3D.lookAt(look); camRig.object3D.rotateY(Math.PI);
      cam.object3D.rotation.set(0, 0, 0);
    }
    requestAnimationFrame(frame);
  }
  function camHeading() { var v = new T.Vector3(); cam.object3D.getWorldDirection(v); return Math.atan2(-v.x, -v.z) + Math.PI; }
})();
