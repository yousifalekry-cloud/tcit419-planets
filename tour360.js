/* tour360.html?path=N : «رصيف القطار الفضائي» - the pupil stands on a station platform floating in space and turns around.
   Every station of paths[].activity.stations is a small LIVE 3D model the pupil watches before answering (guided inquiry):
     0 the train (engine, yellow, red, blue wagons) rolling on its rail
     1 Sun, Earth and Moon: tap the Sun to switch it off and watch the Moon go dark
     2 the door and three friends standing on numbered steps
     3 the Earth going round the Sun with a day counter (40 days arc vs the whole year)
     4 two trains at the same speed on a small and a big circular track, with lap counters
   A-Frame cannot draw Arabic text, so every label is drawn on a canvas, and every question is an HTML dialog.
   No WebGL (or the libraries do not load): the same stations as HTML cards. ?flat=1 forces that view. */
(function () {
  "use strict";
  var U = window.UI, S = U.data, $ = U.$, ID = S.identity || {}, C = U.C, col = U.color;
  var AFRAME_URLS = [
    "https://cdn.jsdelivr.net/npm/aframe@1.6.0/dist/aframe-v1.6.0.min.js",
    "https://aframe.io/releases/1.6.0/aframe.min.js"
  ];
  var RADIUS = 4.6, EYE = 1.6;
  var HEAD = '"' + ((ID.fonts && ID.fonts.heading) || "IBM Plex Sans Arabic") + '", "Segoe UI", Tahoma, sans-serif';
  var LET = ["أ", "ب", "ج", "د"];
  var SPACE = { sky: "#070b1f", sky2: "#1b1446", glow: "#ffb347", rail: "#ffd28a", deck: "#1d2747", deck2: "#2c3a66" };

  /* what to watch at each station before answering (shown in the station dialog and spoken) */
  var LOOK = [
    "راقب القطار: عُدّ العربات من بعد المحرك.",
    "اضغط على الشمس لتطفئها ثم أشعلها، وراقب القمر.",
    "عُدّ الخطوات من الباب إلى كل صديق.",
    "راقب الأرض وهي تدور حول الشمس، وانظر إلى عدّاد الأيام.",
    "راقب القطارين: لهما السرعة نفسها. من يكمل دورته أولًا؟"
  ];

  var n = parseInt(U.param("path"), 10);
  var paths = S.paths || [];
  var P = paths.filter(function (p) { return p.n === n && p.activity && p.activity.stations; })[0]
       || (isNaN(n) ? paths.filter(function (p) { return p.activity && p.activity.stations; })[0] : null);
  U.muteButton($("mute"));
  if (!P) { $("intro").hidden = true; $("missing").hidden = false; document.body.classList.add("is-flat"); return; }
  var A = P.activity, ST = A.stations, total = ST.length;
  var state = { done: ST.map(function () { return false; }), firstTry: 0, tried: ST.map(function () { return false; }), mode: null, open: -1, sunOn: true };
  window.TOUR = state; // for testing in the browser console
  document.title = A.title + " · " + (ID.book_title || "");

  /* angle of station k: the first straight ahead, the next ones to the left (the reading direction of Arabic) */
  function angle(k) { return -k * (2 * Math.PI / total); }

  /* ---------- intro ---------- */
  var EMO = ID.emoji || "⭐";
  $("i-emoji").textContent = "🛰️"; $("f-emoji").textContent = EMO;
  $("i-kicker").textContent = U.pathLabel(P) + " · " + P.name;
  $("i-title").textContent = A.title; $("f-title").textContent = A.title;
  $("f-kicker").textContent = U.pathLabel(P) + " · " + P.name;
  $("i-lead").textContent = "وصل قطار نجمة إلى رصيف يطفو في الفضاء! حولك " + U.ar(total) + " محطات، وفي كل محطة مشهد حيّ تراقبه ثم تجيب.";
  ["التفت حولك: اسحب الشاشة أو حرّك الجوال.", "راقب المشهد الحيّ في المحطة، وجرّب ما فيه.", "اضغط على لوحة المحطة لتفتح سؤالها، وأجب عن المحطات كلها."]
    .forEach(function (t) { $("i-how").appendChild(U.el("li", "", t)); });
  document.body.classList.add("space");

  function webglOK() {
    try { var c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); }
    catch (e) { return false; }
  }
  var want3d = U.param("flat") !== "1" && webglOK();
  var ready = null;
  if (want3d) { ready = loadLibs(); ready.catch(function () { /* handled when the tour starts */ }); }
  else flat("هذا الجهاز لا يعرض المشهد ثلاثي الأبعاد، فهذه المحطات نفسها في بطاقات.");

  $("go").addEventListener("click", function () {
    $("intro").hidden = true;
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") DeviceOrientationEvent.requestPermission().catch(function () {});
    } catch (e) { /* no motion: drag still works */ }
    hum(true);
    if (state.mode === "flat") { var first = document.querySelector(".st-card"); if (first) first.focus(); return; }
    $("loading").hidden = false;
    ready.then(build, function () { $("loading").hidden = true; flat("تعذّر تحميل المشهد ثلاثي الأبعاد، فهذه المحطات نفسها في بطاقات."); });
  });

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.crossOrigin = "anonymous";
      s.onload = res; s.onerror = function () { s.remove(); rej(new Error(src)); };
      document.head.appendChild(s);
    });
  }
  function loadLibs() {
    var p = loadScript(AFRAME_URLS[0]).catch(function () { return loadScript(AFRAME_URLS[1]); });
    return p.then(function () { return document.fonts && document.fonts.load ? Promise.race([document.fonts.load("700 46px " + HEAD), new Promise(function (r) { setTimeout(r, 2500); })]) : null; });
  }

  /* ---------- a soft space hum (Web Audio, follows the mute button) ---------- */
  var humNodes = null;
  function hum(on) {
    try {
      if (on && !humNodes) {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        var ac = new AC(), g = ac.createGain(), lp = ac.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 420; g.gain.value = 0;
        [55, 82.4, 110.2].forEach(function (f, i) {
          var o = ac.createOscillator(); o.type = i === 2 ? "sine" : "triangle"; o.frequency.value = f;
          var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.07 + i * 0.05; lg.gain.value = 1.5;
          lfo.connect(lg); lg.connect(o.frequency); lfo.start(); o.connect(lp); o.start();
        });
        lp.connect(g); g.connect(ac.destination);
        humNodes = { ac: ac, g: g };
        (function watch() {
          var want = U.isMuted() || document.hidden ? 0 : 0.035;
          humNodes.g.gain.setTargetAtTime(want, ac.currentTime, 0.4);
          setTimeout(watch, 400);
        })();
      }
    } catch (e) { /* no audio: the tour works without it */ }
  }

  /* ---------- canvas helpers (Arabic text, glow) ---------- */
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function labelCanvas(text, o) {
    o = o || {};
    var W = o.w || 512, H = o.h || 160, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var g = cv.getContext("2d");
    if (o.bg !== false) { g.fillStyle = o.bg || "rgba(10,16,40,0.82)"; roundRect(g, 6, 6, W - 12, H - 12, Math.min(40, H / 3)); g.fill(); g.lineWidth = 6; g.strokeStyle = o.ring || "rgba(255,210,138,0.9)"; g.stroke(); }
    g.direction = "rtl"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = o.ink || "#ffffff";
    var fs = o.fs || Math.round(H * 0.42);
    do { g.font = "700 " + fs + "px " + HEAD; fs -= 2; } while (g.measureText(text).width > W - 50 && fs > 16);
    g.fillText(text, W / 2, H / 2 + 2);
    return cv;
  }
  function glowCanvas(c1, c2) {
    var cv = document.createElement("canvas"); cv.width = cv.height = 256; var g = cv.getContext("2d");
    var gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, c1); gr.addColorStop(0.25, c1); gr.addColorStop(0.55, c2); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return cv;
  }

  /* the badge of a station (round sign above its live model) */
  function badge(k) {
    var cv = document.createElement("canvas"); cv.width = cv.height = 512;
    var g = cv.getContext("2d"), done = state.done[k], ring = done ? "#4ade80" : SPACE.glow;
    var halo = g.createRadialGradient(256, 256, 170, 256, 256, 256);
    halo.addColorStop(0, col.rgba(ring, 0.55)); halo.addColorStop(1, col.rgba(ring, 0));
    g.fillStyle = halo; g.beginPath(); g.arc(256, 256, 256, 0, 7); g.fill();
    g.fillStyle = "#0f1733"; g.beginPath(); g.arc(256, 256, 200, 0, 7); g.fill();
    g.lineWidth = 18; g.strokeStyle = ring; g.beginPath(); g.arc(256, 256, 200, 0, 7); g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = '140px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.fillText(ST[k].emoji || EMO, 256, 218);
    g.direction = "rtl"; g.fillStyle = "#ffffff";
    var fs = 46, title = ST[k].title || "";
    do { g.font = "700 " + fs + "px " + HEAD; fs -= 2; } while (g.measureText(title).width > 330 && fs > 24);
    g.fillText(title, 256, 340);
    g.font = "700 30px " + HEAD; g.fillStyle = done ? "#86efac" : "#ffd28a";
    g.fillText(done ? "تمّت ✓" : "اضغط لتجيب", 256, 395);
    g.direction = "ltr";
    var dotc = done ? "#22c55e" : "#f97316";
    g.fillStyle = dotc; g.beginPath(); g.arc(256, 62, 46, 0, 7); g.fill();
    g.lineWidth = 8; g.strokeStyle = "#0f1733"; g.stroke();
    g.fillStyle = "#ffffff";
    if (done) { g.strokeStyle = "#ffffff"; g.lineWidth = 12; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(232, 64); g.lineTo(250, 82); g.lineTo(282, 46); g.stroke(); }
    else { g.font = "700 50px " + HEAD; g.fillText(U.ar(k + 1), 256, 66); }
    return cv;
  }

  /* ---------- the 3D scene ---------- */
  var scene = null, cam = null, marks = [], dragMoved = 0;
  function build() {
    registerComponents();
    var host = $("scene-host");
    scene = document.createElement("a-scene");
    scene.setAttribute("renderer", "antialias: true; colorManagement: true");
    scene.setAttribute("vr-mode-ui", "enabled: false");
    scene.setAttribute("loading-screen", "enabled: false");
    scene.setAttribute("device-orientation-permission-ui", "enabled: false");
    scene.setAttribute("cursor", "rayOrigin: mouse; fuse: false");
    scene.setAttribute("raycaster", "objects: .hit; far: 40");
    scene.setAttribute("background", "color: " + SPACE.sky);
    var world = document.createElement("a-entity"); world.setAttribute("space-world", ""); scene.appendChild(world);
    cam = document.createElement("a-entity");
    cam.setAttribute("camera", "fov: 72");
    cam.setAttribute("look-controls", "reverseMouseDrag: false; touchEnabled: true; magicWindowTrackingEnabled: true; pointerLockEnabled: false");
    cam.setAttribute("position", "0 " + EYE + " 0");
    scene.appendChild(cam);
    var calm = U.reduced();
    ST.forEach(function (s, k) {
      var a = angle(k), root = document.createElement("a-entity");
      root.setAttribute("position", (RADIUS * Math.sin(a)).toFixed(3) + " " + EYE + " " + (-RADIUS * Math.cos(a)).toFixed(3));
      root.setAttribute("rotation", "0 " + (-a * 180 / Math.PI).toFixed(2) + " 0");
      var face = document.createElement("a-entity");
      face.className = "hit"; face.setAttribute("station-badge", "k: " + k);
      face.setAttribute("position", "0 1.25 0");
      if (!calm) face.setAttribute("animation__float", "property: position; from: 0 1.2 0; to: 0 1.3 0; dir: alternate; loop: true; dur: " + (1600 + k * 170) + "; easing: easeInOutSine");
      root.appendChild(face);
      var model = document.createElement("a-entity");
      model.className = "hit"; model.setAttribute("diorama", "k: " + k);
      model.setAttribute("position", "0 -0.62 0"); model.setAttribute("scale", "1.55 1.55 1.55");
      root.appendChild(model);
      // a small floating stage under the live model; its rim turns green when the station is done
      var pad = document.createElement("a-ring");
      pad.setAttribute("radius-inner", "1.45"); pad.setAttribute("radius-outer", "1.55"); pad.setAttribute("rotation", "-90 0 0");
      pad.setAttribute("position", "0 -0.66 0");
      pad.setAttribute("material", "shader: flat; side: double; color: " + SPACE.glow);
      root.appendChild(pad);
      var beam = document.createElement("a-cylinder");
      beam.setAttribute("radius", "1.45"); beam.setAttribute("height", "0.12");
      beam.setAttribute("position", "0 -0.73 0");
      beam.setAttribute("material", "color: #1d2747; metalness: 0.2; roughness: 0.85");
      root.appendChild(beam);
      if (!calm) root.setAttribute("animation__bob", "property: object3D.position.y; from: " + (EYE - 0.04) + "; to: " + (EYE + 0.04) + "; dir: alternate; loop: true; dur: " + (2600 + k * 240) + "; easing: easeInOutSine");
      function open() { if (dragMoved < 12) openStation(k); }
      face.addEventListener("click", open); model.addEventListener("click", open);
      [face, model].forEach(function (el) {
        el.addEventListener("mouseenter", function () { face.object3D.scale.set(1.12, 1.12, 1.12); scene.canvas && (scene.canvas.style.cursor = "pointer"); });
        el.addEventListener("mouseleave", function () { face.object3D.scale.set(1, 1, 1); scene.canvas && (scene.canvas.style.cursor = ""); });
      });
      marks.push({ root: root, face: face, pad: pad, beam: beam });
      scene.appendChild(root);
    });
    host.appendChild(scene);
    scene.addEventListener("loaded", function () {
      U.say("voice/p2-intro.mp3");
      $("loading").hidden = true;
      state.mode = "3d";
      $("radar").hidden = false; $("dock").hidden = false; $("hint").hidden = false;
      $("hint").textContent = "اسحب الشاشة لتلتفت. في كل محطة مشهد حيّ: راقبه، ثم اضغط على لوحته.";
      setTimeout(function () { $("hint").hidden = true; }, 8000);
      var cv = scene.canvas, sx = 0, sy = 0;
      cv.addEventListener("pointerdown", function (e) { sx = e.clientX; sy = e.clientY; dragMoved = 0; });
      cv.addEventListener("pointermove", function (e) { if (e.buttons || e.pointerType === "touch") dragMoved = Math.max(dragMoved, Math.hypot(e.clientX - sx, e.clientY - sy)); });
      dock(); radarLoop();
    });
    update();
  }

  function registerComponents() {
    if (AFRAME.components["station-badge"]) return;
    var T = AFRAME.THREE;
    function tex(cv) { var t = new T.CanvasTexture(cv); if ("colorSpace" in t) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
    function plane(cv, w, h) {
      var m = new T.MeshBasicMaterial({ map: tex(cv), transparent: true, depthWrite: false, side: T.DoubleSide });
      return new T.Mesh(new T.PlaneGeometry(w, h), m);
    }
    function label(text, w, o) { o = o || {}; var cv = labelCanvas(text, o); return plane(cv, w, w * cv.height / cv.width); }
    function glow(c1, c2, size) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: tex(glowCanvas(c1, c2)), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      s.scale.set(size, size, 1); s.raycast = function () {}; return s;
    }
    function std(color, o) { o = o || {}; return new T.MeshStandardMaterial({ color: color, roughness: o.r == null ? 0.55 : o.r, metalness: o.m || 0.1, emissive: o.e || 0x000000, emissiveIntensity: o.ei || 1 }); }
    /* a sphere lit only by one sun (position + on/off), so it can go dark when the sun is switched off */
    function sunLit(color, map) {
      return new T.ShaderMaterial({
        uniforms: { uSun: { value: new T.Vector3() }, uOn: { value: 1 }, uColor: { value: new T.Color(color) }, uMap: { value: map || null }, uHasMap: { value: map ? 1 : 0 } },
        vertexShader: "varying vec3 vN; varying vec3 vP; varying vec2 vUv; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
        fragmentShader: "uniform vec3 uSun; uniform float uOn; uniform vec3 uColor; uniform sampler2D uMap; uniform float uHasMap; varying vec3 vN; varying vec3 vP; varying vec2 vUv;" +
          "void main(){ vec3 c=uColor; if(uHasMap>0.5){ c=texture2D(uMap,vUv).rgb; } float d=max(dot(normalize(vN),normalize(uSun-vP)),0.0); float l=0.06+uOn*(0.3+0.95*d); gl_FragColor=vec4(c*l,1.0); }"
      });
    }
    function earthMap() {
      var cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; var g = cv.getContext("2d");
      g.fillStyle = "#1d6fd1"; g.fillRect(0, 0, 256, 128);
      g.fillStyle = "#3aa655";
      [[40, 50, 26, 20], [70, 80, 16, 24], [130, 40, 30, 16], [150, 75, 18, 22], [205, 55, 26, 18], [225, 90, 12, 10]].forEach(function (b) { g.beginPath(); g.ellipse(b[0], b[1], b[2], b[3], 0.4, 0, 7); g.fill(); });
      g.fillStyle = "rgba(255,255,255,0.85)"; g.fillRect(0, 0, 256, 9); g.fillRect(0, 119, 256, 9);
      return tex(cv);
    }
    function moonMap() {
      var cv = document.createElement("canvas"); cv.width = 128; cv.height = 64; var g = cv.getContext("2d");
      g.fillStyle = "#c9c9c9"; g.fillRect(0, 0, 128, 64);
      g.fillStyle = "#9a9a9a"; for (var i = 0; i < 26; i++) { g.beginPath(); g.arc((i * 47) % 128, (i * 29) % 64, 2 + (i % 4), 0, 7); g.fill(); }
      return tex(cv);
    }
    function person(shirt, name) {
      var grp = new T.Group();
      var body = new T.Mesh(new T.CylinderGeometry(0.07, 0.09, 0.26, 16), std(shirt)); body.position.y = 0.13; grp.add(body);
      var head = new T.Mesh(new T.SphereGeometry(0.075, 20, 16), std("#f1c27d")); head.position.y = 0.34; grp.add(head);
      var hair = new T.Mesh(new T.SphereGeometry(0.078, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2.2), std("#3b2a1a")); hair.position.y = 0.35; grp.add(hair);
      var tag = label(name, 0.36, { h: 150, fs: 70 }); tag.position.y = 0.58; grp.add(tag);
      return grp;
    }
    function wagon(color, w) {
      var grp = new T.Group();
      var box = new T.Mesh(new T.BoxGeometry(w, 0.2, 0.22), std(color, { r: 0.4 })); box.position.y = 0.16; grp.add(box);
      var roof = new T.Mesh(new T.BoxGeometry(w + 0.04, 0.03, 0.26), std("#e5e7eb")); roof.position.y = 0.275; grp.add(roof);
      var win = new T.Mesh(new T.PlaneGeometry(w * 0.6, 0.07), new T.MeshBasicMaterial({ color: 0xfff3c4 })); win.position.set(0, 0.19, 0.111); grp.add(win);
      grp.wheels = [];
      [-w * 0.3, w * 0.3].forEach(function (x) {
        var wh = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.24, 18), std("#111827", { m: 0.6, r: 0.3 }));
        wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.05, 0); grp.add(wh); grp.wheels.push(wh);
      });
      return grp;
    }

    /* ----- the whole space around the platform ----- */
    AFRAME.registerComponent("space-world", {
      init: function () {
        var o = this.el.object3D;
        // sky: a big sphere with a soft gradient
        var cv = document.createElement("canvas"); cv.width = 16; cv.height = 512; var g = cv.getContext("2d");
        var gr = g.createLinearGradient(0, 0, 0, 512);
        gr.addColorStop(0, "#03050f"); gr.addColorStop(0.42, SPACE.sky); gr.addColorStop(0.5, SPACE.sky2); gr.addColorStop(0.58, "#0b1030"); gr.addColorStop(1, "#02030a");
        g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
        var sky = new T.Mesh(new T.SphereGeometry(90, 32, 24), new T.MeshBasicMaterial({ map: tex(cv), side: T.BackSide, depthWrite: false }));
        o.add(sky);
        // stars
        var N = 2200, pos = new Float32Array(N * 3), colr = new Float32Array(N * 3);
        for (var i = 0; i < N; i++) {
          var u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 60 + Math.random() * 20, s = Math.sqrt(1 - u * u);
          pos[i * 3] = r * s * Math.cos(t); pos[i * 3 + 1] = r * u; pos[i * 3 + 2] = r * s * Math.sin(t);
          var tint = Math.random(); colr[i * 3] = 0.8 + 0.2 * tint; colr[i * 3 + 1] = 0.85; colr[i * 3 + 2] = 1 - 0.15 * tint;
        }
        var gg = new T.BufferGeometry(); gg.setAttribute("position", new T.BufferAttribute(pos, 3)); gg.setAttribute("color", new T.BufferAttribute(colr, 3));
        this.stars = new T.Points(gg, new T.PointsMaterial({ size: 0.28, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
        o.add(this.stars);
        // nebulas
        [["rgba(168,85,247,0.5)", "rgba(99,102,241,0.15)", -40, 18, -50, 60], ["rgba(45,212,191,0.4)", "rgba(14,116,144,0.12)", 50, 10, 30, 55], ["rgba(251,146,60,0.35)", "rgba(190,24,93,0.1)", 10, -14, 60, 50]]
          .forEach(function (nb) { var s = glow(nb[0], nb[1], nb[5]); s.position.set(nb[2], nb[3], nb[4]); s.material.opacity = 0.55; o.add(s); });
        // a far ringed planet and a far blue planet in the sky
        var far = new T.Mesh(new T.SphereGeometry(4, 40, 30), std("#e0b973", { r: 0.8 })); far.position.set(-30, 16, 34); o.add(far);
        var ring = new T.Mesh(new T.RingGeometry(5.2, 8.2, 64), new T.MeshBasicMaterial({ color: 0xf5deb3, transparent: true, opacity: 0.55, side: T.DoubleSide })); ring.position.copy(far.position); ring.rotation.set(1.2, 0.3, 0); o.add(ring);
        var blue = new T.Mesh(new T.SphereGeometry(2.2, 32, 24), std("#5eb0e5", { r: 0.7 })); blue.position.set(34, -6, -28); o.add(blue);
        // the platform under the pupil
        var deck = new T.Mesh(new T.CylinderGeometry(2.4, 2.1, 0.25, 64), std(SPACE.deck, { m: 0.7, r: 0.35 })); deck.position.y = -0.125; o.add(deck);
        var inner = new T.Mesh(new T.CircleGeometry(1.9, 64), std(SPACE.deck2, { m: 0.5, r: 0.5 })); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.006; o.add(inner);
        var rim = new T.Mesh(new T.RingGeometry(2.25, 2.4, 96), new T.MeshBasicMaterial({ color: new T.Color(SPACE.glow), side: T.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.01; o.add(rim);
        for (var k = 0; k < 12; k++) {
          var lamp = new T.Mesh(new T.SphereGeometry(0.05, 10, 8), new T.MeshBasicMaterial({ color: k % 2 ? 0x7dd3fc : 0xffd28a }));
          var a = k / 12 * Math.PI * 2; lamp.position.set(2.15 * Math.cos(a), 0.05, 2.15 * Math.sin(a)); o.add(lamp);
        }
        // the space rail around the platform (the train's track)
        var rail = new T.Mesh(new T.TorusGeometry(RADIUS + 1.0, 0.03, 8, 160), new T.MeshBasicMaterial({ color: new T.Color(SPACE.rail), transparent: true, opacity: 0.6 }));
        rail.rotation.x = Math.PI / 2; rail.position.y = -0.9; o.add(rail);
        var rail2 = rail.clone(); rail2.scale.set((RADIUS + 1.18) / (RADIUS + 1.0), (RADIUS + 1.18) / (RADIUS + 1.0), 1); o.add(rail2);
        // a «قطار الكواكب» sign behind the pupil, high up
        var sign = label("رصيف قطار الكواكب", 3.2, { w: 1024, h: 200, fs: 96 }); sign.position.set(0, 4.2, 7.5); sign.rotation.y = Math.PI; o.add(sign);
        // light
        o.add(new T.AmbientLight(0xffffff, 0.55));
        var key = new T.DirectionalLight(0xffffff, 1.4); key.position.set(3, 8, 4); o.add(key);
        var fill = new T.DirectionalLight(0x9db4ff, 0.5); fill.position.set(-5, 2, -3); o.add(fill);
      },
      tick: function (t) { if (this.stars && !U.reduced()) this.stars.rotation.y = t * 0.000006; }
    });

    /* ----- the live model of each station ----- */
    AFRAME.registerComponent("diorama", {
      schema: { k: { type: "int" } },
      init: function () {
        var k = this.data.k, o = new T.Group(); this.g = o; this.el.setObject3D("mesh", o);
        var builder = [this.train, this.sunMoon, this.steps, this.year, this.race][k];
        if (builder) { builder.call(this, o); o.position.y = [0, 0.42, 0, 0.42, 0.4][k] || 0; } else { var b = new T.Mesh(new T.IcosahedronGeometry(0.3, 1), std(SPACE.glow)); o.add(b); this.spin = b; }
      },
      /* 0: engine + yellow + red + blue wagons on a rail; the engine is on the right (Arabic reading order) */
      train: function (o) {
        var rail = new T.Mesh(new T.BoxGeometry(3.0, 0.03, 0.3), std("#475569", { m: 0.7, r: 0.3 })); rail.position.y = -0.02; o.add(rail);
        for (var i = 0; i < 16; i++) { var sl = new T.Mesh(new T.BoxGeometry(0.06, 0.02, 0.38), std("#7c4a2d")); sl.position.set(-1.45 + i * 0.193, -0.04, 0); o.add(sl); }
        var tr = new T.Group(); o.add(tr); this.tr = tr; this.wheels = [];
        var eng = new T.Group(); tr.add(eng); eng.position.x = 0.95;
        var cab = new T.Mesh(new T.BoxGeometry(0.22, 0.32, 0.24), std("#f97316", { r: 0.35 })); cab.position.set(0.1, 0.2, 0); eng.add(cab);
        var boil = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.34, 24), std("#ea580c", { r: 0.35 })); boil.rotation.z = Math.PI / 2; boil.position.set(-0.17, 0.16, 0); eng.add(boil);
        var chim = new T.Mesh(new T.CylinderGeometry(0.035, 0.05, 0.14, 16), std("#1f2937")); chim.position.set(-0.27, 0.3, 0); eng.add(chim);
        var lamp = new T.Mesh(new T.SphereGeometry(0.035, 12, 10), new T.MeshBasicMaterial({ color: 0xfff7c2 })); lamp.position.set(-0.35, 0.18, 0); eng.add(lamp);
        var star = label("⭐ نجمة", 0.34, { h: 150, fs: 70, bg: "rgba(249,115,22,0.95)", ring: "#fff" }); star.position.set(0.1, 0.48, 0); eng.add(star);
        [[-0.25, 0.05], [0.12, 0.05]].forEach(function (p) { var wh = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.26, 18), std("#111827", { m: 0.6 })); wh.rotation.x = Math.PI / 2; wh.position.set(p[0], p[1], 0); eng.add(wh); this.wheels.push(wh); }, this);
        this.smoke = [];
        for (var s = 0; s < 6; s++) { var puff = new T.Mesh(new T.SphereGeometry(0.05, 10, 8), new T.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.6 })); puff.position.set(-0.27, 0.4, 0); eng.add(puff); this.smoke.push(puff); }
        ["#facc15", "#ef4444", "#3b82f6"].forEach(function (c, i) {
          var w = wagon(c, 0.42); w.position.x = 0.45 - i * 0.52; tr.add(w); this.wheels = this.wheels.concat(w.wheels);
        }, this);
        // couplings
        for (var c = 0; c < 3; c++) { var cp = new T.Mesh(new T.BoxGeometry(0.1, 0.03, 0.03), std("#334155")); cp.position.set(0.7 - c * 0.52, 0.1, 0); tr.add(cp); }
      },
      /* 1: Sun, Earth and the Moon going round the Earth; tap the Sun to switch it off */
      sunMoon: function (o) {
        var self = this;
        var sunG = new T.Group(); sunG.position.set(1.15, 0.25, -0.2); o.add(sunG); this.sunG = sunG;
        var sun = new T.Mesh(new T.SphereGeometry(0.3, 40, 30), new T.MeshBasicMaterial({ color: 0xffc83d })); sunG.add(sun); this.sun = sun;
        var halo = glow("rgba(255,214,102,1)", "rgba(255,140,0,0.35)", 1.6); sunG.add(halo); this.halo = halo;
        this.sunTag = label("اضغط على الشمس", 0.62, { h: 150, fs: 62, bg: "rgba(249,115,22,0.95)", ring: "#fff" }); this.sunTag.position.set(0, -0.48, 0.1); sunG.add(this.sunTag);
        this.earthMat = sunLit("#2f7ad9", earthMap());
        var earth = new T.Mesh(new T.SphereGeometry(0.2, 40, 30), this.earthMat); earth.position.set(-0.5, 0.05, 0); o.add(earth); this.earth = earth;
        this.moonMat = sunLit("#cfcfcf", moonMap());
        var moon = new T.Mesh(new T.SphereGeometry(0.09, 28, 20), this.moonMat); o.add(moon); this.moon = moon;
        var orbit = new T.Mesh(new T.RingGeometry(0.5, 0.512, 96), new T.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.6, side: T.DoubleSide }));
        orbit.position.copy(earth.position); orbit.rotation.x = -Math.PI / 2 + 0.25; o.add(orbit); this.orbitTilt = 0.25;
        var tagM = label("القمر", 0.3, { h: 150, fs: 70 }); o.add(tagM); this.tagMoon = tagM;
        var tagE = label("الأرض", 0.32, { h: 150, fs: 70 }); tagE.position.set(-0.5, -0.33, 0.05); o.add(tagE);
        // the Sun is its own clickable entity, so a tap on it does not open the question
        var sunEl = document.createElement("a-entity"); sunEl.className = "hit"; sunEl.setAttribute("position", "1.15 0.67 -0.2");
        sunEl.setAttribute("geometry", "primitive: sphere; radius: 0.42"); sunEl.setAttribute("material", "visible: false");
        this.el.appendChild(sunEl);
        sunEl.addEventListener("click", function (e) { e.stopPropagation(); if (dragMoved < 12) self.toggleSun(); });
      },
      toggleSun: function () {
        state.sunOn = !state.sunOn; var on = state.sunOn;
        this.sun.material.color.set(on ? 0xffc83d : 0x3a2a10); this.halo.visible = on;
        var g = this.sunTag.material.map.image = labelCanvas(on ? "اضغط لتطفئ الشمس" : "اضغط لتشعل الشمس", { h: 150, fs: 62, bg: on ? "rgba(249,115,22,0.95)" : "rgba(51,65,85,0.95)", ring: "#fff" });
        this.sunTag.material.map.needsUpdate = true;
        say(on ? "عادت الشمس، فأضاء القمر من جديد!" : "أطفأنا الشمس… فأظلم القمر! القمر لا يضيء بنفسه.");
        if (on) U.sfx.right(); else U.sfx.wrong();
      },
      /* 2: a door and three friends on numbered steps: علي 2, منى 3, سارة 5 */
      steps: function (o) {
        var floor = new T.Group(); floor.position.set(0, -0.05, 0); o.add(floor);
        var door = new T.Group(); door.position.set(1.25, 0, 0); floor.add(door);
        var frame = new T.Mesh(new T.BoxGeometry(0.34, 0.62, 0.06), std("#78350f")); frame.position.y = 0.31; door.add(frame);
        var panel = new T.Mesh(new T.BoxGeometry(0.26, 0.54, 0.07), std("#b45309")); panel.position.y = 0.29; door.add(panel);
        var knob = new T.Mesh(new T.SphereGeometry(0.02, 10, 8), std("#fde68a", { m: 0.8 })); knob.position.set(-0.08, 0.28, 0.04); door.add(knob);
        var dt = label("الباب", 0.3, { h: 150, fs: 70 }); dt.position.set(0, 0.78, 0); door.add(dt);
        for (var i = 1; i <= 6; i++) {
          var tile = new T.Mesh(new T.BoxGeometry(0.33, 0.02, 0.3), std(i % 2 ? "#334155" : "#475569"));
          var x = 1.25 - i * 0.37; tile.position.set(x, 0, 0.12); floor.add(tile);
          var num = label(U.ar(i), 0.16, { w: 160, h: 160, fs: 90, bg: "rgba(15,23,42,0.9)", ring: "#ffd28a" }); num.rotation.x = -Math.PI / 2.6; num.position.set(x, 0.03, 0.3); floor.add(num);
          var foot = label("👣", 0.13, { w: 160, h: 160, fs: 100, bg: false }); foot.rotation.x = -Math.PI / 2; foot.position.set(x, 0.015, 0.08); floor.add(foot);
        }
        this.kids = [];
        [["علي", 2, "#22c55e"], ["منى", 3, "#ec4899"], ["سارة", 5, "#a855f7"]].forEach(function (p, j) {
          var kid = person(p[2], p[0]); kid.position.set(1.25 - p[1] * 0.37, 0.01, -0.02); floor.add(kid); this.kids.push(kid);
        }, this);
      },
      /* 3: the Earth going round the Sun; a counter of days; the 40-day arc */
      year: function (o) {
        var c = new T.Group(); c.position.y = 0.1; o.add(c); this.yc = c;
        var tilt = new T.Group(); tilt.rotation.x = 0.5; c.add(tilt);
        var sun = new T.Mesh(new T.SphereGeometry(0.17, 32, 24), new T.MeshBasicMaterial({ color: 0xffc83d })); tilt.add(sun);
        tilt.add(glow("rgba(255,214,102,1)", "rgba(255,140,0,0.3)", 0.9));
        var R = 0.85;
        var orbit = new T.Mesh(new T.RingGeometry(R - 0.008, R + 0.008, 128), new T.MeshBasicMaterial({ color: 0x94a3b8, side: T.DoubleSide })); orbit.rotation.x = -Math.PI / 2; tilt.add(orbit);
        var arc = new T.Mesh(new T.RingGeometry(R - 0.04, R + 0.04, 64, 1, Math.PI / 2, 2 * Math.PI * 40 / 365), new T.MeshBasicMaterial({ color: 0xf97316, side: T.DoubleSide }));
        arc.rotation.x = -Math.PI / 2; tilt.add(arc);
        var a40 = label("٤٠ يومًا", 0.34, { h: 150, fs: 70, bg: "rgba(249,115,22,0.95)", ring: "#fff" });
        var mid = Math.PI / 2 + Math.PI * 40 / 365; a40.position.set(Math.cos(mid) * (R + 0.18), 0.05, -Math.sin(mid) * (R + 0.18)); tilt.add(a40); a40.rotation.x = -0.5;
        this.earthMat = sunLit("#2f7ad9", earthMap());
        var earth = new T.Mesh(new T.SphereGeometry(0.09, 28, 20), this.earthMat); tilt.add(earth); this.yEarth = earth; this.R = R; this.tilt = tilt;
        this.counter = label("اليوم ١", 0.8, { w: 640, h: 160, fs: 74 }); this.counter.position.set(0, -0.6, 0.35); c.add(this.counter);
        this.lastDay = -1;
      },
      /* 4: two trains, same speed, small and big circular tracks, lap counters */
      race: function (o) {
        this.tracks = [];
        [[0.32, 0.72, "#22c55e", "الصغيرة"], [0.62, -0.55, "#f97316", "الكبيرة"]].forEach(function (d) {
          var grp = new T.Group(); grp.position.set(d[1], 0.05, 0); grp.rotation.x = 0.75; o.add(grp);
          var ring = new T.Mesh(new T.TorusGeometry(d[0], 0.018, 8, 96), std("#cbd5e1", { m: 0.6, r: 0.3 })); ring.rotation.x = Math.PI / 2; grp.add(ring);
          var ring2 = new T.Mesh(new T.TorusGeometry(d[0] + 0.05, 0.012, 8, 96), std("#94a3b8", { m: 0.6 })); ring2.rotation.x = Math.PI / 2; grp.add(ring2);
          var start = new T.Mesh(new T.BoxGeometry(0.02, 0.02, 0.12), new T.MeshBasicMaterial({ color: 0xffffff })); start.position.set(d[0] + 0.025, 0.01, 0); grp.add(start);
          var car = new T.Group(); grp.add(car);
          var body = new T.Mesh(new T.BoxGeometry(0.1, 0.07, 0.06), std(d[2], { r: 0.35 })); body.position.set(d[0] + 0.025, 0.05, 0); car.add(body);
          var head = new T.Mesh(new T.SphereGeometry(0.018, 10, 8), new T.MeshBasicMaterial({ color: 0xfff7c2 })); head.position.set(d[0] + 0.025, 0.06, -0.045); car.add(head);
          var tag = label("السكة " + d[3], 0.5, { h: 150, fs: 60 }); tag.position.set(d[1], -0.62 - (d[0] - 0.32) * 0.3, 0.25); o.add(tag);
          var laps = label("الدورات: ٠", 0.5, { h: 150, fs: 64, bg: "rgba(15,23,42,0.9)", ring: d[2] }); laps.position.set(d[1], 0.62, 0); o.add(laps);
          this.tracks.push({ r: d[0], car: car, laps: laps, n: 0, ang: 0 });
        }, this);
      },
      tick: function (t, dt) {
        var calm = U.reduced(); dt = Math.min(dt || 16, 50) / 1000; if (calm) dt *= 0.35;
        var k = this.data.k, self = this;
        if (k === 0 && this.tr) {
          this.tr.position.x = Math.sin(t / 2200) * 0.22;
          var v = Math.cos(t / 2200) * 0.22 / 2.2;
          this.wheels.forEach(function (w) { w.rotation.y += v * dt * 60; });
          this.smoke.forEach(function (p, i) { var ph = ((t / 900) + i / 6) % 1; p.position.set(-0.27 + ph * 0.25, 0.4 + ph * 0.35, 0); p.scale.setScalar(0.6 + ph * 1.6); p.material.opacity = 0.6 * (1 - ph); });
        } else if (k === 1 && this.moon) {
          var sp = new T.Vector3(); this.sun.getWorldPosition(sp);
          [this.earthMat, this.moonMat].forEach(function (m) { m.uniforms.uSun.value.copy(sp); m.uniforms.uOn.value += ((state.sunOn ? 1 : 0) - m.uniforms.uOn.value) * Math.min(1, dt * 6); });
          var a = t / 2600;
          this.moon.position.set(this.earth.position.x + Math.cos(a) * 0.5, this.earth.position.y + Math.sin(a) * 0.5 * Math.sin(this.orbitTilt), this.earth.position.z - Math.sin(a) * 0.5 * Math.cos(this.orbitTilt));
          this.tagMoon.position.set(this.moon.position.x, this.moon.position.y + 0.15, this.moon.position.z + 0.02);
          this.earth.rotation.y += dt * 0.6;
          this.halo.material.rotation += dt * 0.2;
        } else if (k === 2 && this.kids) {
          this.kids.forEach(function (kid, i) { kid.position.y = 0.01 + Math.abs(Math.sin(t / 380 + i)) * 0.03; });
        } else if (k === 3 && this.yEarth) {
          var period = 14000, f = (t % period) / period, ang = Math.PI / 2 + f * Math.PI * 2;
          this.yEarth.position.set(Math.cos(ang) * this.R, 0, -Math.sin(ang) * this.R);
          this.yEarth.rotation.y += dt * 3;
          var sp2 = new T.Vector3(); this.tilt.getWorldPosition(sp2); this.earthMat.uniforms.uSun.value.copy(sp2);
          var day = Math.floor(f * 365) + 1;
          if (day !== this.lastDay && (day - this.lastDay > 2 || day < this.lastDay)) {
            this.lastDay = day;
            var txt = day <= 40 ? "اليوم " + U.ar(day) + " · أقل من شهرين" : day >= 360 ? "اليوم " + U.ar(day) + " · سنة كاملة!" : "اليوم " + U.ar(day) + " من ٣٦٥";
            this.counter.material.map.image = labelCanvas(txt, { w: 640, h: 160, fs: 64, ring: day <= 40 ? "#f97316" : "#ffd28a" }); this.counter.material.map.needsUpdate = true;
          }
        } else if (k === 4 && this.tracks) {
          var speed = 0.32; // the same speed on both tracks (metres per second)
          this.tracks.forEach(function (tk) {
            tk.ang += speed * dt / tk.r;
            if (tk.ang >= Math.PI * 2) { tk.ang -= Math.PI * 2; tk.n += 1; tk.laps.material.map.image = labelCanvas("الدورات: " + U.ar(tk.n), { h: 150, fs: 64, bg: "rgba(15,23,42,0.9)", ring: tk === self.tracks[0] ? "#22c55e" : "#f97316" }); tk.laps.material.map.needsUpdate = true; }
            tk.car.rotation.y = tk.ang;
          });
        } else if (this.spin) this.spin.rotation.y += dt;
      }
    });

    AFRAME.registerComponent("station-badge", {
      schema: { k: { type: "int" } },
      init: function () {
        this.tex = tex(badge(this.data.k));
        var m = new T.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, side: T.DoubleSide });
        this.el.setObject3D("mesh", new T.Mesh(new T.PlaneGeometry(1.05, 1.05), m));
      },
      redraw: function () { this.tex.image = badge(this.data.k); this.tex.needsUpdate = true; }
    });
  }

  /* a short line at the top of the screen (and spoken when a device voice exists) */
  var sayTimer = 0;
  function say(t) {
    var h = $("hint"); h.textContent = t; h.hidden = false; clearTimeout(sayTimer); sayTimer = setTimeout(function () { h.hidden = true; }, 5000);
    try { U.say(null, t); } catch (e) { /* no voice */ }
  }

  /* heading on the radar + chips that turn the view to a station */
  function yaw() { return cam ? cam.object3D.rotation.y : 0; }
  function radarLoop() {
    var g = $("r-dots");
    (function frame() {
      var y = yaw(), html = "";
      ST.forEach(function (_, k) {
        var b = angle(k) + y, x = 50 + 34 * Math.sin(b), yy = 50 - 34 * Math.cos(b);
        html += '<circle class="dot" cx="' + x.toFixed(1) + '" cy="' + yy.toFixed(1) + '" r="7" fill="' + (state.done[k] ? "#22c55e" : "#f97316") + '"/>';
      });
      g.innerHTML = html;
      requestAnimationFrame(frame);
    })();
  }
  function turnTo(k, then) {
    var lc = cam && cam.components["look-controls"];
    if (!lc || !lc.yawObject) return then && then();
    var from = lc.yawObject.rotation.y, to = -angle(k);
    var d = ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    var t0 = performance.now(), dur = U.reduced() ? 1 : 700, p0 = lc.pitchObject.rotation.x;
    (function step(now) {
      var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
      lc.yawObject.rotation.y = from + d * e;
      lc.pitchObject.rotation.x = p0 * (1 - e);
      if (t < 1) requestAnimationFrame(step); else if (then) then();
    })(t0);
  }
  function dock() {
    var d = $("dock"); d.innerHTML = "";
    ST.forEach(function (s, k) {
      var b = U.el("button", "chip" + (state.done[k] ? " done" : ""));
      b.type = "button"; b.setAttribute("aria-label", "المحطة " + (k + 1) + ": " + s.title + (state.done[k] ? "، تمّت" : ""));
      b.innerHTML = '<span class="emoji" aria-hidden="true"></span><span class="n" aria-hidden="true"></span>';
      b.firstChild.textContent = s.emoji || EMO;
      if (state.done[k]) b.lastChild.innerHTML = U.ICON.check; else b.lastChild.textContent = U.ar(k + 1);
      // first tap: turn to the station and watch it; the question opens from its sign
      b.addEventListener("click", function () { turnTo(k, function () { say("🔭 " + (LOOK[k] || "راقب المشهد، ثم اضغط على لوحة المحطة.")); }); });
      d.appendChild(b);
    });
  }

  /* ---------- flat fallback ---------- */
  function flat(note) {
    state.mode = "flat";
    document.body.classList.add("is-flat");
    $("flat").hidden = false; $("f-note").textContent = note;
    cards();
    update();
  }
  function cards() {
    var box = $("f-cards"); box.innerHTML = "";
    ST.forEach(function (s, k) {
      var b = U.el("button", "st-card" + (state.done[k] ? " done" : "")); b.type = "button";
      b.innerHTML = '<span class="emoji" aria-hidden="true"></span><span></span><small></small>';
      b.children[0].textContent = s.emoji || EMO;
      b.children[1].textContent = s.title;
      b.children[2].textContent = state.done[k] ? "✓ تمّت" : "المحطة " + U.ar(k + 1);
      b.addEventListener("click", function () { openStation(k); });
      box.appendChild(b);
    });
  }

  /* ---------- station dialog (HTML, so Arabic renders) ---------- */
  function update() {
    var c = state.done.filter(Boolean).length;
    $("count").textContent = U.ar(c) + " من " + U.ar(total);
    if (state.mode === "3d") {
      dock();
      marks.forEach(function (m, k) {
        var bc = m.face.components["station-badge"]; if (bc && bc.tex) bc.redraw();
        var colr = state.done[k] ? "#22c55e" : SPACE.glow;
        m.pad.setAttribute("material", "color", colr);
      });
    } else if (state.mode === "flat") cards();
  }
  var lastFocus = null;
  function openStation(k) {
    if (state.open >= 0) return;
    state.open = k; lastFocus = document.activeElement;
    var s = ST[k], ov = U.el("div", "overlay"), dlg = U.el("div", "dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "st-q");
    var em = U.el("span", "emoji big", s.emoji || EMO); em.setAttribute("aria-hidden", "true");
    dlg.appendChild(em);
    dlg.appendChild(U.el("p", "st-num", "المحطة " + U.ar(k + 1) + " · " + s.title));
    if (LOOK[k] && state.mode === "3d") dlg.appendChild(U.el("p", "look", "🔭 " + LOOK[k]));
    var q = U.el("h2", "", s.question); q.id = "st-q"; dlg.appendChild(q);
    var opts = U.el("div", "options"); opts.setAttribute("role", "group"); opts.setAttribute("aria-labelledby", "st-q");
    var fb = U.el("p", "fb"); fb.hidden = true; fb.setAttribute("aria-live", "polite");
    var closeBtn = U.el("button", "btn block ghost", state.mode === "3d" ? "ارجع وراقب المشهد" : "أغلق"); closeBtn.type = "button";
    var order = s.options.map(function (_, i) { return i; });
    if (s.shuffle) order = U.shuffle(order);
    order.forEach(function (i, pos) {
      var b = U.el("button", "opt"); b.type = "button"; b.dataset.k = i;
      b.innerHTML = '<span class="letter" aria-hidden="true">' + LET[pos] + '</span><span class="txt"></span><span class="mark" aria-hidden="true"></span>';
      b.querySelector(".txt").textContent = s.options[i];
      b.setAttribute("aria-label", LET[pos] + "، " + s.options[i]);
      b.addEventListener("click", function () { answer(i, b); });
      opts.appendChild(b);
    });
    dlg.appendChild(opts); dlg.appendChild(fb); dlg.appendChild(closeBtn);
    ov.appendChild(dlg); document.body.appendChild(ov);
    if (state.done[k]) {
      Array.prototype.forEach.call(opts.children, function (b) { b.disabled = true; if (+b.dataset.k === s.answer) { b.classList.add("right"); b.querySelector(".mark").innerHTML = U.ICON.check; } else b.classList.add("dim"); });
      fb.hidden = false; fb.className = "fb good"; fb.textContent = s.feedback[s.answer] || "";
      closeBtn.textContent = "متابعة"; closeBtn.className = "btn block";
    }
    dlg.tabIndex = -1; dlg.style.outline = "none"; dlg.focus();
    U.say(s.audio && s.audio.stem ? s.audio.stem : "voice/p2-s" + k + ".mp3"); /* Raed reads what to watch (tools/activity_voice.py) */
    function answer(i, b) {
      var ok = i === s.answer;
      fb.hidden = false; fb.className = "fb " + (ok ? "good" : "bad");
      fb.textContent = s.feedback[i] || (ok ? "صحيح." : "حاول مرة أخرى.");
      if (s.audio && s.audio.fb && s.audio.fb[i]) U.say(s.audio.fb[i]);
      if (ok) {
        if (!state.tried[k]) state.firstTry += 1;
        state.done[k] = true; U.sfx.right();
        Array.prototype.forEach.call(opts.children, function (x) { x.disabled = true; if (x !== b) x.classList.add("dim"); });
        b.classList.add("right"); b.querySelector(".mark").innerHTML = U.ICON.check;
        closeBtn.textContent = state.done.every(Boolean) ? "أكمل الجولة ←" : "إلى المحطة التالية ←"; closeBtn.className = "btn block";
        closeBtn.focus();
        update();
      } else {
        state.tried[k] = true; U.sfx.wrong();
        b.disabled = true; b.classList.add("wrong"); b.querySelector(".mark").innerHTML = U.ICON.cross;
        fb.textContent += " ارجع وراقب المشهد مرة أخرى، ثم جرّب.";
      }
    }
    function close() {
      ov.remove(); document.removeEventListener("keydown", esc); state.open = -1;
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (state.done.every(Boolean) && !state.finished) return finish();
      // after a right answer, turn to the next station that is not done yet
      if (state.done[k] && state.mode === "3d") {
        for (var j = 1; j <= total; j++) { var nx = (k + j) % total; if (!state.done[nx]) { turnTo(nx, function () { say("🔭 " + LOOK[nx]); }); break; } }
      }
    }
    function esc(e) { if (e.key === "Escape") close(); }
    closeBtn.addEventListener("click", close);
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    document.addEventListener("keydown", esc);
  }

  function finish() {
    state.finished = true;
    U.say("voice/p2-end.mp3");
    try { localStorage.setItem("tour360-done-" + P.n, "1"); } catch (e) { /* storage blocked */ }
    var ov = U.el("div", "overlay"), dlg = U.el("div", "dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "end-t");
    var em = U.el("span", "emoji big", "🏆"); em.setAttribute("aria-hidden", "true");
    var h = U.el("h2", "", "أكملت جولة الرصيف الفضائي!"); h.id = "end-t";
    var stars = U.el("div", "stars");
    var st = state.firstTry === total ? 3 : state.firstTry >= total / 2 ? 2 : 1;
    stars.setAttribute("aria-label", st + " نجوم من 3");
    for (var k = 0; k < 3; k++) stars.appendChild(U.el("span", k < st ? "on" : "", "⭐"));
    var back = U.el("button", "btn block", "ارجع إلى الكتاب وحلّ التقييم"); back.type = "button";
    var stay = U.el("button", "btn block ghost", "تجوّل مرة أخرى"); stay.type = "button";
    dlg.appendChild(em); dlg.appendChild(stars); dlg.appendChild(h);
    dlg.appendChild(U.el("p", "", "راقبت المشاهد " + U.ar(total) + " كلها، وأجبت من المحاولة الأولى عن " + U.ar(state.firstTry) + "."));
    dlg.appendChild(back); dlg.appendChild(stay);
    ov.appendChild(dlg); document.body.appendChild(ov);
    U.sfx.win(); U.confetti(3200);
    back.focus();
    back.addEventListener("click", function () { U.backToBook(P.page); });
    stay.addEventListener("click", function () { ov.remove(); });
  }
})();
