/* observatory.html : «مرصد العمالقة» (path 3, enrichment). The pupil stands in an observatory dome; the Sun and the
   eight planets stand around him in their order from the Sun (sizes brought closer so the small ones stay visible).
   Tap a planet: the «مقراب» (telescope) turns and zooms to it. The pupil reads what he sees and classifies it
   himself (rocky / gas); the answer explains why. Missions: the 4 rocky, the 4 gas giants, the biggest planet,
   the one with rings. «قارنه بالأرض» puts a small Earth beside it. «ضعه على طاولتك» opens the planet in
   model-viewer, whose AR button places it in the room (WebXR / Scene Viewer / Quick Look) - this is the WebAR part.
   Facts: textbook pp. 34-39 + NASA Space Place (enrichment). No sign-in; progress is kept in this browser only. */
(function () {
  "use strict";
  var U = window.UI, $ = U.$, S = U.data || {}, ID = S.identity || {};
  var AFRAME_URLS = ["https://cdn.jsdelivr.net/npm/aframe@1.6.0/dist/aframe-v1.6.0.min.js", "https://aframe.io/releases/1.6.0/aframe.min.js"];
  var MV_URL = "https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js";
  var HEAD = '"' + ((ID.fonts && ID.fonts.heading) || "IBM Plex Sans Arabic") + '", "Segoe UI", Tahoma, sans-serif';
  var EYE = 1.6, R = 6, FOV = 72;
  var P = (S.paths || []).filter(function (p) { return p.n === 3; })[0] || { n: 3, page: "المسار الثالث: محطة العمالقة" };
  U.muteButton($("mute"));
  $("i-kicker").textContent = U.pathLabel ? U.pathLabel(P) + " · " + (P.name || "") : "المسار الثالث";

  /* the eight planets: what the pupil SEES (a clue), and the fact he gets after classifying */
  var PL = [
    { id: "mercury", name: "عطارد", t: "rock", r: 0.13, see: "كوكب صغير، سطحه صلب رمادي مليء بالحفر.", fact: "عطارد أقرب الكواكب إلى الشمس، ويكمل دورته حولها في 88 يومًا فقط." },
    { id: "venus", name: "الزهرة", t: "rock", r: 0.21, see: "سطح صلب تغطيه سحب صفراء كثيفة.", fact: "الزهرة هي النقطة اللامعة التي نراها بجوار القمر، وهي كوكب لا نجم." },
    { id: "earth", name: "الأرض", t: "rock", r: 0.22, see: "يابسة صلبة وبحار زرقاء وسحب بيضاء.", fact: "الأرض كوكبنا، الثالث من الشمس، وتكمل دورتها في 365 يومًا." },
    { id: "mars", name: "المريخ", t: "rock", r: 0.16, see: "تربة صخرية حمراء، وعند قطبه ثلج أبيض.", fact: "المريخ «الكوكب الأحمر»، وقد هبطت على سطحه الصلب مسابير الفضاء." },
    { id: "jupiter", name: "المشتري", t: "gas", r: 0.66, see: "كرة ضخمة جدًا من الغاز، عليها أحزمة ملوّنة وبقعة حمراء.", fact: "المشتري عملاق غازي، وهو أكبر كواكب المجموعة الشمسية." },
    { id: "saturn", name: "زحل", t: "gas", r: 0.55, see: "كرة ضخمة من الغاز، تحيط بها حلقات عريضة.", fact: "زحل عملاق غازي، وحلقاته واضحة جدًا." },
    { id: "uranus", name: "أورانوس", t: "gas", r: 0.36, see: "كرة كبيرة من الغاز لونها أزرق مخضرّ، بلا سطح صلب.", fact: "أورانوس عملاق غازي بعيد جدًا عن الشمس." },
    { id: "neptune", name: "نبتون", t: "gas", r: 0.35, see: "كرة كبيرة من الغاز زرقاء داكنة، تهبّ فيها رياح قوية.", fact: "نبتون أبعد الكواكب، ويحتاج حوالي 165 سنة ليكمل دورته حول الشمس." }
  ];
  /* angle of planet i around the viewer: the Sun on the right, then the planets going left (Arabic reading order) */
  function ang(i) { return (60 - i * 21) * Math.PI / 180; }
  var SUN_A = 84 * Math.PI / 180;

  var KEY = "observatory-v1", st = { cls: {}, big: false, ring: false, done: false };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || "null"); if (sv) st = sv; } catch (e) { /* storage blocked */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } }
  if (U.param("reset") === "1") { st = { cls: {}, big: false, ring: false, done: false }; save(); }
  window.OBS = st;

  function loadScript(src, mod) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; if (mod) s.type = "module"; s.crossOrigin = "anonymous";
      s.onload = res; s.onerror = function () { s.remove(); rej(new Error(src)); }; document.head.appendChild(s);
    });
  }
  var ready = loadScript(AFRAME_URLS[0]).catch(function () { return loadScript(AFRAME_URLS[1]); })
    .then(function () { return document.fonts && document.fonts.load ? Promise.race([document.fonts.load("700 40px " + HEAD), new Promise(function (r) { setTimeout(r, 2500); })]) : null; });
  ready.catch(function () {});

  $("go").addEventListener("click", function () {
    $("intro").hidden = true; $("loading").hidden = false;
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") DeviceOrientationEvent.requestPermission().catch(function () {}); } catch (e) { /* drag still works */ }
    ready.then(build, function () { $("loading").hidden = true; flatView(); });
  });

  /* ---------- planet textures (drawn, no image files) ---------- */
  function noise(g, w, h, n, c, rmin, rmax) { g.fillStyle = c; for (var i = 0; i < n; i++) { g.globalAlpha = 0.25 + Math.random() * 0.5; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, rmin + Math.random() * (rmax - rmin), 0, 7); g.fill(); } g.globalAlpha = 1; }
  function bands(g, w, h, cols, wob) {
    g.fillStyle = cols[0]; g.fillRect(0, 0, w, h);
    var y = 0, k = 0; while (y < h) { var bh = 8 + Math.random() * 26; g.fillStyle = cols[k % cols.length]; g.beginPath(); g.moveTo(0, y);
      for (var x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 40 + k) * wob); g.lineTo(w, y + bh); for (x = w; x >= 0; x -= 16) g.lineTo(x, y + bh + Math.sin(x / 33 + k) * wob); g.closePath(); g.fill(); y += bh; k++; }
  }
  function texFor(id) {
    var cv = document.createElement("canvas"); cv.width = 512; cv.height = 256; var g = cv.getContext("2d"), w = 512, h = 256;
    if (id === "mercury") { g.fillStyle = "#9ca3af"; g.fillRect(0, 0, w, h); noise(g, w, h, 160, "#6b7280", 2, 10); noise(g, w, h, 60, "#d1d5db", 1, 4); }
    else if (id === "venus") { bands(g, w, h, ["#e9c46a", "#f4d58d", "#ddb15a", "#f1cf7a"], 10); noise(g, w, h, 40, "#fff3c4", 6, 20); }
    else if (id === "earth") { g.fillStyle = "#1d6fd1"; g.fillRect(0, 0, w, h); g.fillStyle = "#3aa655";
      [[80, 90, 50, 36], [130, 160, 30, 46], [260, 80, 60, 30], [300, 150, 34, 44], [410, 110, 50, 34], [450, 180, 24, 18]].forEach(function (b) { g.beginPath(); g.ellipse(b[0], b[1], b[2], b[3], 0.4, 0, 7); g.fill(); });
      g.fillStyle = "#c2a36b"; g.beginPath(); g.ellipse(300, 120, 22, 14, 0, 0, 7); g.fill();
      noise(g, w, h, 70, "#ffffff", 4, 16); g.fillStyle = "#fff"; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16); }
    else if (id === "mars") { g.fillStyle = "#c1440e"; g.fillRect(0, 0, w, h); noise(g, w, h, 90, "#7f2a0a", 6, 26); noise(g, w, h, 60, "#e07a4f", 3, 10); g.fillStyle = "#fff"; g.fillRect(0, 0, w, 12); }
    else if (id === "jupiter") { bands(g, w, h, ["#d8b48a", "#f1e0c5", "#b07d52", "#e8cfa9", "#c8956a", "#f5e6d0"], 5); g.fillStyle = "#b5462e"; g.beginPath(); g.ellipse(340, 165, 34, 18, 0, 0, 7); g.fill(); g.fillStyle = "#d97757"; g.beginPath(); g.ellipse(340, 165, 22, 10, 0, 0, 7); g.fill(); }
    else if (id === "saturn") { bands(g, w, h, ["#e3c47e", "#f0dba8", "#d1ad62", "#ead090"], 3); }
    else if (id === "uranus") { bands(g, w, h, ["#9be3e6", "#a9ecee", "#8fd6da"], 2); }
    else if (id === "neptune") { bands(g, w, h, ["#3f6fd8", "#3563c9", "#4b7ee6", "#2f58b8"], 4); g.fillStyle = "#1e3a8a"; g.beginPath(); g.ellipse(200, 150, 26, 14, 0, 0, 7); g.fill(); }
    return cv;
  }
  function ringTex() {
    var cv = document.createElement("canvas"); cv.width = cv.height = 512; var g = cv.getContext("2d");
    for (var r = 256; r > 130; r -= 3) { var l = 150 + Math.round(Math.random() * 80); g.strokeStyle = "rgba(" + (l + 40) + "," + (l + 20) + "," + l + "," + (0.35 + Math.random() * 0.5) + ")"; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
    return cv;
  }
  function labelCanvas(text, sub) {
    var cv = document.createElement("canvas"); cv.width = 512; cv.height = sub ? 200 : 140; var g = cv.getContext("2d");
    g.fillStyle = "rgba(8,12,32,0.8)"; g.strokeStyle = "rgba(255,210,138,0.85)"; g.lineWidth = 5;
    var r = 40; g.beginPath(); g.moveTo(r + 6, 6); g.arcTo(506, 6, 506, cv.height - 6, r); g.arcTo(506, cv.height - 6, 6, cv.height - 6, r); g.arcTo(6, cv.height - 6, 6, 6, r); g.arcTo(6, 6, 506, 6, r); g.closePath(); g.fill(); g.stroke();
    g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = "700 72px " + HEAD; g.fillText(text, 256, 72);
    if (sub) { g.font = "700 46px " + HEAD; g.fillStyle = sub.c; g.fillText(sub.t, 256, 150); }
    return cv;
  }

  /* ---------- the dome ---------- */
  var scene, cam, ents = [], cmp = null;
  function build() {
    var T = AFRAME.THREE;
    function tex(cv) { var t = new T.CanvasTexture(cv); if ("colorSpace" in t) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
    function glowTex(c1, c2) { var cv = document.createElement("canvas"); cv.width = cv.height = 256; var g = cv.getContext("2d"); var gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, c1); gr.addColorStop(0.3, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return tex(cv); }
    AFRAME.registerComponent("dome", {
      init: function () {
        var o = this.el.object3D;
        var N = 2600, pos = new Float32Array(N * 3);
        for (var i = 0; i < N; i++) { var u = Math.random() * 2 - 1, t = Math.random() * 6.283, rr = 70, s = Math.sqrt(1 - u * u); pos[i * 3] = rr * s * Math.cos(t); pos[i * 3 + 1] = rr * u; pos[i * 3 + 2] = rr * s * Math.sin(t); }
        var gg = new T.BufferGeometry(); gg.setAttribute("position", new T.BufferAttribute(pos, 3));
        o.add(new T.Points(gg, new T.PointsMaterial({ size: 0.3, color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })));
        [["rgba(147,51,234,0.45)", -30, 10, -40, 55], ["rgba(20,184,166,0.35)", 35, -5, 25, 50]].forEach(function (n) {
          var sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(n[0], "rgba(0,0,0,0)"), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); sp.scale.set(n[4], n[4], 1); sp.position.set(n[1], n[2], n[3]); sp.raycast = function () {}; o.add(sp);
        });
        // the observatory floor: a round deck with a ring of lights and a telescope in the middle
        var deck = new T.Mesh(new T.CylinderGeometry(2.2, 2.0, 0.2, 64), new T.MeshStandardMaterial({ color: 0x1a2142, roughness: 0.8, metalness: 0.2 })); deck.position.y = -0.1; o.add(deck);
        var rim = new T.Mesh(new T.RingGeometry(2.05, 2.2, 96), new T.MeshBasicMaterial({ color: 0x7dd3fc, side: T.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.01; o.add(rim);
        var tube = new T.Mesh(new T.CylinderGeometry(0.09, 0.14, 1.1, 24), new T.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.6, roughness: 0.3 })); tube.position.set(0.6, 0.95, 0.4); tube.rotation.set(-0.6, 0, -0.5); o.add(tube);
        var stand = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.8, 12), new T.MeshStandardMaterial({ color: 0x374151 })); stand.position.set(0.6, 0.4, 0.4); o.add(stand);
        // sun
        var sx = 10 * Math.sin(SUN_A), sz = -10 * Math.cos(SUN_A);
        var sun = new T.Mesh(new T.SphereGeometry(1.5, 48, 32), new T.MeshBasicMaterial({ color: 0xffc83d })); sun.position.set(sx, EYE, sz); o.add(sun);
        var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex("rgba(255,214,102,1)", "rgba(255,120,0,0)"), transparent: true, depthWrite: false, blending: T.AdditiveBlending })); halo.scale.set(7, 7, 1); halo.position.copy(sun.position); halo.raycast = function () {}; o.add(halo);
        var sl = new T.Mesh(new T.PlaneGeometry(1.6, 0.44), new T.MeshBasicMaterial({ map: tex(labelCanvas("الشمس", { t: "نجم يضيء بنفسه", c: "#fde68a" })), transparent: true, depthWrite: false })); sl.position.set(sx, EYE - 2.1, sz); sl.lookAt(0, EYE - 2.1, 0); o.add(sl);
        var light = new T.PointLight(0xffffff, 2.4, 0, 0); light.position.copy(sun.position); o.add(light);
        o.add(new T.AmbientLight(0xffffff, 0.35));
        // the orbit path in the sky (a faint arc through the planets)
        var pts = []; for (var a = 66; a >= -96; a -= 2) { var ra = a * Math.PI / 180; pts.push(new T.Vector3(R * Math.sin(ra), EYE - 0.02, -R * Math.cos(ra))); }
        o.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 })));
        this.halo = halo;
      },
      tick: function (t) { if (this.halo) this.halo.material.rotation = t / 9000; }
    });
    AFRAME.registerComponent("planet", {
      schema: { i: { type: "int" } },
      init: function () {
        var p = PL[this.data.i], o = new T.Group(); this.el.setObject3D("mesh", o);
        var mesh = new T.Mesh(new T.SphereGeometry(p.r, 48, 32), new T.MeshStandardMaterial({ map: tex(texFor(p.id)), roughness: 0.9, metalness: 0 }));
        mesh.rotation.z = p.id === "uranus" ? 1.4 : 0.2; o.add(mesh); this.mesh = mesh;
        if (p.id === "saturn") {
          var ring = new T.Mesh(new T.RingGeometry(p.r * 1.3, p.r * 2.2, 96), new T.MeshBasicMaterial({ map: tex(ringTex()), transparent: true, side: T.DoubleSide, depthWrite: false }));
          var uv = ring.geometry.attributes.uv, ps = ring.geometry.attributes.position;
          for (var k = 0; k < uv.count; k++) { uv.setXY(k, 0.5 + ps.getX(k) / (p.r * 4.4), 0.5 + ps.getY(k) / (p.r * 4.4)); }
          ring.rotation.x = -Math.PI / 2 + 0.45; o.add(ring);
        }
        var tag = new T.Mesh(new T.PlaneGeometry(0.75, 0.205), new T.MeshBasicMaterial({ map: tex(labelCanvas(p.name)), transparent: true, depthWrite: false }));
        tag.position.y = -p.r - 0.28; o.add(tag); this.tag = tag;
        this.hitBox = new T.Mesh(new T.SphereGeometry(Math.max(p.r, 0.3) * 1.2, 12, 8), new T.MeshBasicMaterial({ visible: false })); o.add(this.hitBox);
        this.redraw();
      },
      redraw: function () {
        var p = PL[this.data.i], c = st.cls[p.id];
        var sub = c ? { t: c === "rock" ? "صخري 🪨" : "غازي ☁️", c: c === "rock" ? "#fdba74" : "#93c5fd" } : null;
        this.tag.material.map.image = labelCanvas(p.name, sub); this.tag.material.map.needsUpdate = true;
        this.tag.geometry.dispose(); this.tag.geometry = new T.PlaneGeometry(0.75, sub ? 0.29 : 0.205);
      },
      tick: function (t, dt) { if (this.mesh && !U.reduced()) this.mesh.rotation.y += (dt || 16) / 1000 * (this.data.i >= 4 ? 0.5 : 0.25); }
    });

    scene = document.createElement("a-scene");
    scene.setAttribute("renderer", "antialias: true; colorManagement: true");
    scene.setAttribute("vr-mode-ui", "enabled: false"); scene.setAttribute("loading-screen", "enabled: false");
    scene.setAttribute("device-orientation-permission-ui", "enabled: false");
    scene.setAttribute("cursor", "rayOrigin: mouse; fuse: false"); scene.setAttribute("raycaster", "objects: .hit; far: 60");
    scene.setAttribute("background", "color: #060a1c");
    var dome = document.createElement("a-entity"); dome.setAttribute("dome", ""); scene.appendChild(dome);
    cam = document.createElement("a-entity"); cam.setAttribute("camera", "fov: " + FOV);
    cam.setAttribute("look-controls", "reverseMouseDrag: false; touchEnabled: true; magicWindowTrackingEnabled: true; pointerLockEnabled: false");
    cam.setAttribute("position", "0 " + EYE + " 0"); scene.appendChild(cam);
    PL.forEach(function (p, i) {
      var a = ang(i), e = document.createElement("a-entity"); e.className = "hit";
      e.setAttribute("position", (R * Math.sin(a)).toFixed(3) + " " + EYE + " " + (-R * Math.cos(a)).toFixed(3));
      e.setAttribute("planet", "i: " + i);
      e.addEventListener("click", function () { if (drag < 12) open(i); });
      scene.appendChild(e); ents.push(e);
    });
    // a small Earth for «قارنه بالأرض»
    cmp = document.createElement("a-entity"); cmp.setAttribute("planet", "i: 2"); cmp.setAttribute("visible", "false"); scene.appendChild(cmp);
    $("scene-host").appendChild(scene);
    var drag = 0;
    scene.addEventListener("loaded", function () {
      $("loading").hidden = true; $("log").hidden = false; $("dock").hidden = false;
      var cv = scene.canvas, sx = 0, sy = 0;
      cv.addEventListener("pointerdown", function (e) { sx = e.clientX; sy = e.clientY; drag = 0; });
      cv.addEventListener("pointermove", function (e) { if (e.buttons || e.pointerType === "touch") drag = Math.max(drag, Math.hypot(e.clientX - sx, e.clientY - sy)); });
      hint("اسحب الشاشة لتلتفت، ثم اضغط على كوكب ليقرّبه المقراب.", 7000);
      U.say("voice/p3-intro.mp3"); /* Raed, AI voice (tools/activity_voice.py) */
      dock(); log();
    });
  }

  /* ---------- telescope: turn + zoom ---------- */
  var zoomTo = FOV, zoomNow = FOV, cur = -1;
  function turn(a, then) {
    var lc = cam && cam.components["look-controls"]; if (!lc || !lc.yawObject) return then && then();
    var from = lc.yawObject.rotation.y, to = -a, d = ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    var t0 = performance.now(), dur = U.reduced() ? 1 : 750, p0 = lc.pitchObject.rotation.x;
    (function step(now) { var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3); lc.yawObject.rotation.y = from + d * e; lc.pitchObject.rotation.x = p0 * (1 - e); if (t < 1) requestAnimationFrame(step); else if (then) then(); })(t0);
  }
  (function zoomLoop() {
    zoomNow += (zoomTo - zoomNow) * 0.12;
    if (cam && Math.abs(zoomTo - zoomNow) > 0.05) cam.setAttribute("camera", "fov", zoomNow.toFixed(2));
    document.body.classList.toggle("scoped", zoomTo < FOV - 1);
    requestAnimationFrame(zoomLoop);
  })();

  function open(i) {
    var p = PL[i]; cur = i;
    turn(ang(i), function () { zoomTo = Math.max(14, Math.min(34, p.r * 55)); });
    showCompare(false);
    $("c-order").textContent = "الكوكب " + U.ar(i + 1) + " من الشمس";
    $("c-name").textContent = p.name; $("c-see").textContent = "🔭 أرى: " + p.see;
    var done = st.cls[p.id];
    $("c-q").hidden = !!done; $("c-more").hidden = !done;
    var fb = $("c-fb"); fb.hidden = !done; fb.className = "fb good"; if (done) fb.textContent = (p.t === "rock" ? "صخري 🪨 · " : "غازي ☁️ · ") + p.fact;
    moreBtns();
    U.say("voice/p3-" + (done ? "fact-" : "see-") + p.id + ".mp3");
    $("card").hidden = false; $("card").focus && $("card").focus();
  }
  function closeCard() { $("card").hidden = true; zoomTo = FOV; showCompare(false); cur = -1; }
  $("c-close").addEventListener("click", closeCard);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("card").hidden && $("ar").hidden) closeCard(); });

  Array.prototype.forEach.call(document.querySelectorAll(".c-btns [data-t]"), function (b) {
    b.addEventListener("click", function () {
      var p = PL[cur]; if (!p) return; var ok = b.dataset.t === p.t, fb = $("c-fb");
      fb.hidden = false;
      if (ok) {
        st.cls[p.id] = p.t; save(); U.sfx.right();
        fb.className = "fb good"; fb.textContent = "أحسنت! " + (p.t === "rock" ? "سطحه صلب، فهو كوكب صخري. " : "هو كرة ضخمة من الغاز بلا سطح صلب، فهو عملاق غازي. ") + p.fact;
        $("c-q").hidden = true; $("c-more").hidden = false; moreBtns();
        U.say("voice/p3-fact-" + p.id + ".mp3");
        var c = ents[cur] && ents[cur].components.planet; if (c) c.redraw();
        log();
      } else {
        U.sfx.wrong(); fb.className = "fb bad";
        fb.textContent = p.t === "rock" ? "انظر جيدًا: هل ترى سطحًا صلبًا وحُفرًا وتربة؟ هذا يدل على الصخر." : "انظر جيدًا: كرة ضخمة بأحزمة من الغاز ولا سطح صلب لها.";
      }
    });
  });
  function moreBtns() {
    var p = PL[cur]; if (!p) return;
    $("c-big").hidden = st.big; $("c-ring").hidden = st.ring;
    $("c-cmp").setAttribute("aria-pressed", "false"); $("c-cmp").hidden = p.id === "earth";
  }
  $("c-big").addEventListener("click", function () {
    var p = PL[cur], fb = $("c-fb"); fb.hidden = false;
    if (p.id === "jupiter") { st.big = true; save(); U.sfx.win(); U.confetti(1400); fb.className = "fb good"; fb.textContent = "🏆 اكتشاف رائع! المشتري أكبر كواكب المجموعة الشمسية."; moreBtns(); log(); }
    else { U.sfx.wrong(); fb.className = "fb bad"; fb.textContent = p.r > 0.4 ? "«" + p.name + "» عملاق كبير، لكن قارنه بالمشتري: أيّهما أكبر؟" : "«" + p.name + "» ليس أكبرها. ابحث بين العمالقة الغازية."; }
  });
  $("c-ring").addEventListener("click", function () {
    var p = PL[cur], fb = $("c-fb"); fb.hidden = false;
    if (p.id === "saturn") { st.ring = true; save(); U.sfx.win(); U.confetti(1400); fb.className = "fb good"; fb.textContent = "💍 صحيح! زحل تحيط به حلقات واضحة."; moreBtns(); log(); }
    else { U.sfx.wrong(); fb.className = "fb bad"; fb.textContent = "لا أرى حلقات واضحة حول «" + p.name + "». ابحث عن كوكب حوله حلقات عريضة."; }
  });

  /* «قارنه بالأرض»: a small Earth at the same distance, beside the planet */
  function showCompare(on) {
    if (!cmp) return;
    cmp.setAttribute("visible", on ? "true" : "false");
    $("c-cmp").setAttribute("aria-pressed", on ? "true" : "false");
    if (on && cur >= 0) {
      var p = PL[cur], a = ang(cur), side = p.r + 0.4, ox = Math.cos(a) * side, oz = Math.sin(a) * side;
      cmp.setAttribute("position", (R * Math.sin(a) - ox).toFixed(3) + " " + EYE + " " + (-R * Math.cos(a) - oz).toFixed(3));
      zoomTo = Math.max(16, Math.min(40, (p.r + 0.6) * 55));
    } else if (cur >= 0) zoomTo = Math.max(14, Math.min(34, PL[cur].r * 55));
  }
  $("c-cmp").addEventListener("click", function () { showCompare($("c-cmp").getAttribute("aria-pressed") !== "true"); });

  /* ---------- WebAR: the planet on the table ---------- */
  var mvReady = null;
  $("c-ar").addEventListener("click", function () {
    var p = PL[cur]; if (!p) return;
    $("ar-t").textContent = "📱 " + p.name + " على طاولتك";
    var box = $("ar-box"); box.innerHTML = '<span class="spinner" aria-hidden="true"></span>';
    $("ar").hidden = false;
    mvReady = mvReady || loadScript(MV_URL, true);
    mvReady.then(function () {
      box.innerHTML = "";
      var mv = document.createElement("model-viewer");
      mv.setAttribute("src", "models/" + p.id + ".glb"); mv.setAttribute("alt", "مجسم ثلاثي الأبعاد لكوكب " + p.name);
      ["ar", "camera-controls", "auto-rotate"].forEach(function (a) { mv.setAttribute(a, ""); });
      mv.setAttribute("ar-modes", "webxr scene-viewer quick-look"); mv.setAttribute("ar-scale", "auto");
      mv.setAttribute("shadow-intensity", "1"); mv.setAttribute("exposure", "1.1"); mv.setAttribute("touch-action", "pan-y");
      var btn = document.createElement("button"); btn.setAttribute("slot", "ar-button"); btn.className = "btn mv-ar"; btn.textContent = "📷 شغّل الواقع المعزز";
      mv.appendChild(btn); box.appendChild(mv);
      mv.addEventListener("ar-status", function (e) { if (e.detail.status === "session-started") { st.ar = true; save(); log(); } });
      setTimeout(function () { if (!mv.canActivateAR) $("ar-note").textContent = "هذا الجهاز لا يدعم الواقع المعزز، فأدِر الكوكب بإصبعك أو بالفأرة. افتح الصفحة على جوال لتراه على طاولتك."; }, 1500);
      st.arSeen = true; save();
    }, function () { box.textContent = "تعذّر تحميل المجسم. تأكد من الإنترنت ثم جرّب مرة أخرى."; });
  });
  $("ar-close").addEventListener("click", function () { $("ar").hidden = true; $("ar-box").innerHTML = ""; });

  /* ---------- the log, the dock, the end ---------- */
  function count(t) { return PL.filter(function (p) { return p.t === t && st.cls[p.id] === t; }).length; }
  function log() {
    var r = count("rock"), g = count("gas");
    $("m1n").textContent = U.ar(r) + " من ٤"; $("m2n").textContent = U.ar(g) + " من ٤";
    $("m1").className = r === 4 ? "ok" : ""; $("m2").className = g === 4 ? "ok" : "";
    $("m3").className = st.big ? "ok" : ""; $("m4").className = st.ring ? "ok" : "";
    var n = (r === 4) + (g === 4) + (st.big ? 1 : 0) + (st.ring ? 1 : 0);
    $("count").textContent = "المهمات " + U.ar(n) + " من ٤";
    dock();
    if (n === 4 && !st.done) { st.done = true; save(); setTimeout(finish, 900); }
  }
  function dock() {
    var d = $("dock"); d.innerHTML = "";
    PL.forEach(function (p, i) {
      var b = U.el("button", "pchip" + (st.cls[p.id] ? " done " + st.cls[p.id] : "")); b.type = "button";
      b.setAttribute("aria-label", p.name + (st.cls[p.id] ? "، " + (st.cls[p.id] === "rock" ? "صخري" : "غازي") : ""));
      b.innerHTML = '<img alt="" src="img/pl_' + p.id + '.webp"><span></span>'; b.lastChild.textContent = p.name;
      b.addEventListener("click", function () { open(i); });
      d.appendChild(b);
    });
  }
  var hintT = 0;
  function hint(t, ms) { var h = $("hint"); h.textContent = t; h.hidden = false; clearTimeout(hintT); hintT = setTimeout(function () { h.hidden = true; }, ms || 4500); }
  function finish() {
    closeCard();
    U.say("voice/p3-end.mp3");
    var ov = U.el("div", "overlay"), dlg = U.el("div", "dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "end-t");
    var em = U.el("span", "emoji big", "🏅"); em.setAttribute("aria-hidden", "true");
    var h = U.el("h2", "", "أنت مستكشف العمالقة!"); h.id = "end-t";
    dlg.appendChild(em); dlg.appendChild(h);
    dlg.appendChild(U.el("p", "", "اكتشفت أن الكواكب الأربعة القريبة من الشمس صخرية، والأربعة البعيدة عمالقة غازية، وأن المشتري أكبرها، وأن زحل صاحب الحلقات."));
    var a = U.el("a", "btn block", "حلّ تقييم محطة العمالقة ←"); a.href = "assessment.html?id=path3";
    var back = U.el("button", "btn block ghost", "ارجع إلى الكتاب"); back.type = "button";
    var stay = U.el("button", "btn block ghost", "ابقَ في المرصد"); stay.type = "button";
    dlg.appendChild(a); dlg.appendChild(back); dlg.appendChild(stay);
    ov.appendChild(dlg); document.body.appendChild(ov);
    U.sfx.win(); U.confetti(3200); a.focus();
    back.addEventListener("click", function () { U.backToBook(P.page); });
    stay.addEventListener("click", function () { ov.remove(); });
  }
  /* no WebGL: the same planets as cards (classify still works) */
  function flatView() {
    document.body.classList.add("is-flat"); $("log").hidden = false; $("dock").hidden = false; dock(); log();
    hint("هذا الجهاز لا يعرض المرصد ثلاثي الأبعاد؛ اضغط على كوكب من الشريط.", 8000);
  }
})();
