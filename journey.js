/* «رحلة نجمة»: the immersive layer of game.html (path 1). The game itself (game.js) is unchanged; it only sends events:
     lv-begin {k}   a level starts            lv-step    a tile was placed right
     lv-miss        a tile bounced back        lv-done {k, stars}   a level was finished
   This layer draws the space behind the game (stars, the station of the level), drives Najma's train along the rail
   at the bottom, fills its fuel tank, plays a warp jump with the next station's name between levels, and adds the
   «أطفئ الشمس» experiment to the first level. Motion is calmer when the device asks for reduced motion. */
(function () {
  "use strict";
  var U = window.UI, $ = U.$;
  if (!document.getElementById("play")) return;
  var calm = U.reduced();
  var STATIONS = [
    { name: "محطة الضوء", look: "مَن يضيء بنفسه؟ ومَن يعكس الضوء؟", scene: "light" },
    { name: "محطة القمر", look: "راقب القمر وهو يدور حول الأرض.", scene: "moon" },
    { name: "محطة السنة", look: "الأرض تدور حول الشمس… كم تحتاج؟", scene: "year" },
    { name: "محطة البعيد", look: "البعيد يبدو صغيرًا، والقريب يبدو كبيرًا.", scene: "far" },
    { name: "محطة الترتيب", look: "الأول هو الأقرب.", scene: "order" },
    { name: "محطة المدارات", look: "المدار الكبير طويل، والمدار الصغير قصير.", scene: "orbits" }
  ];
  var img = function (n) { var i = new Image(); i.src = "img/" + n + ".webp"; return i; };
  var IM = { earth: img("pl_earth"), saturn: img("pl_saturn"), jupiter: img("pl_jupiter"), mars: img("pl_mars"), neptune: img("pl_neptune") };

  /* ---------- the layers ---------- */
  document.body.classList.add("journey");
  var cv = U.el("canvas", "cosmos"); cv.setAttribute("aria-hidden", "true"); document.body.insertBefore(cv, document.body.firstChild);
  var g = cv.getContext("2d");
  var rail = U.el("div", "j-rail"); rail.setAttribute("aria-hidden", "true");
  rail.innerHTML = '<div class="j-track"></div><div class="j-train"><img alt="" src="img/najma_hello.webp"><span class="j-smoke"></span><span class="j-smoke s2"></span></div>' +
    '<div class="j-fuel"><span class="j-fuel-ico">⛽</span><span class="j-fuel-bar"><i></i></span><b class="j-fuel-n">فارغ</b></div>' +
    '<div class="j-stops"></div>';
  document.body.appendChild(rail);
  var train = rail.querySelector(".j-train"), trainImg = train.querySelector("img"), fuelBar = rail.querySelector(".j-fuel-bar i"), fuelN = rail.querySelector(".j-fuel-n");
  var stops = rail.querySelector(".j-stops");
  STATIONS.forEach(function (s, i) { var d = U.el("span", "j-stop"); d.title = s.name; d.textContent = U.ar(i + 1); stops.appendChild(d); });
  var banner = U.el("div", "j-banner"); banner.hidden = true; banner.setAttribute("role", "status");
  banner.innerHTML = '<p class="j-b-k"></p><h2 class="j-b-t"></h2><p class="j-b-l"></p>';
  document.body.appendChild(banner);
  var sign = U.el("p", "j-sign"); sign.setAttribute("aria-live", "polite"); document.body.appendChild(sign);

  /* ---------- the space (canvas) ---------- */
  var W = 0, H = 0, DPR = Math.min(2, window.devicePixelRatio || 1), stars = [], speed = 0.4, target = 0.4, scene = 0, sceneA = 0, warp = 0;
  function size() {
    W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + "px"; cv.style.height = H + "px";
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    stars = [];
    for (var i = 0; i < Math.round(W * H / 2600); i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.2 + Math.random() * 0.9, t: Math.random() * 6 });
  }
  size(); addEventListener("resize", size);

  function glowDot(x, y, r, c1, c2) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c1); gr.addColorStop(0.35, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  function ball(x, y, r, c, lit) {
    var gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, lit || "#fff"); gr.addColorStop(0.25, c); gr.addColorStop(1, "#0b1030");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  function sun(x, y, r) {
    glowDot(x, y, r * 2.2, "rgba(255,214,102,0.9)", "rgba(255,140,0,0)");
    var gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    gr.addColorStop(0, "#fffbe6"); gr.addColorStop(0.5, "#ffd34d"); gr.addColorStop(1, "#f59e0b");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  function ring(x, y, rx, ry, c, w) { g.strokeStyle = c; g.lineWidth = w || 2; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.stroke(); }
  function pic(im, x, y, s) { if (im.complete && im.naturalWidth) g.drawImage(im, x - s / 2, y - s / 2, s, s); }

  /* the station of each level, drawn in the upper part of the screen (behind the card on small screens) */
  function drawScene(t, a) {
    if (a <= 0.01) return;
    g.save(); g.globalAlpha = a;
    // wide screen: the scene sits in the margins beside the card; narrow screen: small, at the top
    var side = (W - 700) / 2, wide = side >= 120;
    var rx = wide ? W - side / 2 : W * 0.82, lx = wide ? side / 2 : W * 0.16, cy = wide ? H * 0.4 : 92;
    var s = wide ? Math.min(1.25, side / 240) : 0.55;
    var kind = STATIONS[scene] && STATIONS[scene].scene;
    if (kind === "light") {
      sun(rx, cy, 46 * s);
      for (var i = 0; i < 8; i++) { var an = t / 1800 + i * 0.785; g.strokeStyle = "rgba(255,214,102,0.35)"; g.lineWidth = 3; g.beginPath(); g.moveTo(rx + Math.cos(an) * 70 * s, cy + Math.sin(an) * 70 * s); g.lineTo(rx + Math.cos(an) * 100 * s, cy + Math.sin(an) * 100 * s); g.stroke(); }
      ball(lx, cy, 30 * s, "#d4d4d8", "#ffffff");
    } else if (kind === "moon") {
      pic(IM.earth, rx, cy, 100 * s); ring(rx, cy, 105 * s, 34 * s, "rgba(148,163,184,0.5)", 1.5);
      var ma = t / 1500; ball(rx + Math.cos(ma) * 105 * s, cy + Math.sin(ma) * 34 * s, 15 * s, "#d4d4d8");
      sun(lx, cy, 30 * s);
    } else if (kind === "year") {
      sun(rx, cy, 26 * s); ring(rx, cy, 105 * s, 40 * s, "rgba(148,163,184,0.5)", 1.5);
      var ya = t / 2600; pic(IM.earth, rx + Math.cos(ya) * 105 * s, cy + Math.sin(ya) * 40 * s, 36 * s);
      pic(IM.jupiter, lx, cy, 70 * s);
    } else if (kind === "far") {
      var f = (t / 5000) % 1; pic(IM.saturn, rx, cy, 170 * s * (1 - f * 0.75)); pic(IM.mars, lx, cy, 34 * s);
    } else if (kind === "order") {
      [0, 1, 2].forEach(function (k) { var y = cy - 70 * s + k * 70 * s; ball(rx, y, (26 - k * 5) * s, ["#facc15", "#ef4444", "#3b82f6"][k]); g.fillStyle = "#fff"; g.font = "700 " + Math.round(18 * s + 6) + "px Tajawal, sans-serif"; g.textAlign = "center"; g.fillText(U.ar(k + 1), rx + 52 * s, y + 7); });
      pic(IM.neptune, lx, cy, 60 * s);
    } else if (kind === "orbits") {
      sun(rx, cy, 16 * s);
      ring(rx, cy, 45 * s, 16 * s, "rgba(34,197,94,0.8)", 2); ring(rx, cy, 105 * s, 38 * s, "rgba(249,115,22,0.8)", 2);
      var v = t / 1000 * 0.9; ball(rx + Math.cos(v / 0.45) * 45 * s, cy + Math.sin(v / 0.45) * 16 * s, 8 * s, "#22c55e"); ball(rx + Math.cos(v / 1.05) * 105 * s, cy + Math.sin(v / 1.05) * 38 * s, 10 * s, "#f97316");
      pic(IM.saturn, lx, cy, 90 * s);
    }
    g.restore();
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(50, now - last) / 16.7; last = now;
    speed += (target - speed) * 0.05 * dt;
    var gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "#05071a"); gr.addColorStop(0.55, "#141046"); gr.addColorStop(1, "#2a1450");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // a soft nebula
    glowDot(W * 0.15, H * 0.35, Math.max(W, H) * 0.35, "rgba(124,58,237,0.16)", "rgba(124,58,237,0)");
    glowDot(W * 0.85, H * 0.7, Math.max(W, H) * 0.3, "rgba(14,165,233,0.12)", "rgba(14,165,233,0)");
    var v = calm ? speed * 0.25 : speed;
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i]; st.x += v * st.z * dt * 1.6; if (st.x > W + 20) { st.x = -20; st.y = Math.random() * H; }
      var tw = 0.55 + 0.45 * Math.sin(now / 600 + st.t);
      if (v > 3) { g.strokeStyle = "rgba(255,255,255," + (0.35 + 0.5 * st.z) + ")"; g.lineWidth = st.z * 1.6; g.beginPath(); g.moveTo(st.x, st.y); g.lineTo(st.x - v * st.z * 6, st.y); g.stroke(); }
      else { g.fillStyle = "rgba(255,255,255," + (tw * st.z) + ")"; g.fillRect(st.x, st.y, st.z * 2, st.z * 2); }
    }
    sceneA += ((warp ? 0 : 1) - sceneA) * 0.06 * dt;
    drawScene(now, sceneA);
    rail.style.setProperty("--shift", ((now * v * 0.06) % 40).toFixed(1) + "px");
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- fuel and train ---------- */
  function fuel() {
    var G = window.GAME || {}, total = STATIONS.length;
    var frac = Math.min(1, ((G.lv || 0) + (G.need ? (G.done || 0) / G.need : 0)) / total);
    fuelBar.style.width = Math.round(frac * 100) + "%"; fuelN.textContent = frac > 0 ? U.ar(Math.round(frac * 100)) + "٪" : "فارغ";
    Array.prototype.forEach.call(stops.children, function (d, i) { d.className = "j-stop" + (i < (G.lv || 0) ? " done" : i === (G.lv || 0) ? " now" : ""); });
    train.style.setProperty("--x", (frac * 100).toFixed(1));
  }
  function face(n) { trainImg.src = "img/najma_" + n + ".webp"; }
  var signT = 0;
  function tell(t, cls) { sign.textContent = t; sign.className = "j-sign show" + (cls ? " " + cls : ""); clearTimeout(signT); signT = setTimeout(function () { sign.className = "j-sign"; }, 3200); }

  document.addEventListener("lv-begin", function (e) {
    var k = e.detail.k; scene = k; warp = 0; target = 0.4; face("hello"); fuel();
    tell("🚉 " + STATIONS[k].name + " · " + STATIONS[k].look);
    if (k === 0) addLightTest();
  });
  document.addEventListener("lv-step", function () {
    fuel(); face("cheer"); train.classList.remove("boost"); void train.offsetWidth; train.classList.add("boost");
    setTimeout(function () { face("hello"); }, 900);
  });
  document.addEventListener("lv-miss", function () {
    face("think"); train.classList.remove("shake"); void train.offsetWidth; train.classList.add("shake");
    setTimeout(function () { face("hello"); }, 1200);
  });
  document.addEventListener("lv-done", function () { fuel(); face("cheer"); target = 1.6; });

  /* the warp jump to the next station, called by game.js before the next level starts */
  window.JOURNEY = {
    jump: function (k, then) {
      var s = STATIONS[k]; if (!s || calm) return then();
      warp = 1; target = 9; face("point");
      banner.querySelector(".j-b-k").textContent = "انطلق القطار إلى المحطة " + U.ar(k + 1) + " من " + U.ar(STATIONS.length);
      banner.querySelector(".j-b-t").textContent = s.name;
      banner.querySelector(".j-b-l").textContent = s.look;
      banner.hidden = false; banner.classList.remove("go"); void banner.offsetWidth; banner.classList.add("go");
      document.body.classList.add("warping");
      try { U.say(null, s.name); } catch (e) { /* no voice */ }
      setTimeout(function () { target = 0.4; warp = 0; banner.hidden = true; document.body.classList.remove("warping"); then(); }, 2300);
    },
    finish: function () { target = 6; face("cheer"); train.classList.add("arrive"); fuel(); fuelBar.style.width = "100%"; fuelN.textContent = "١٠٠٪"; }
  };

  /* ---------- level 1: switch off the Sun, and see what still shines ---------- */
  function addLightTest() {
    var L = (window.GAME_LEVELS || [])[0]; if (!L || L.type !== "sort") return;
    var board = $("board"); if (!board || board.querySelector(".j-lab")) return;
    var box = U.el("div", "j-lab");
    var b = U.el("button", "btn j-lab-btn", "🔦 تجربة: أطفئ الشمس والمصابيح"); b.type = "button";
    var note = U.el("p", "j-lab-note", "اضغط لتجرّب، وراقب البطاقات: أيّها بقي مضيئًا؟");
    box.appendChild(b); box.appendChild(note); board.insertBefore(box, board.firstChild);
    var on = false;
    b.addEventListener("click", function () {
      on = !on; board.classList.toggle("lights-off", on);
      board.querySelectorAll(".tile").forEach(function (t) { var it = L.items[+t.dataset.i]; if (it) t.classList.toggle("reflects", it.bin === 1); });
      b.textContent = on ? "💡 أعِد الضوء" : "🔦 تجربة: أطفئ الشمس والمصابيح";
      note.textContent = on ? "في الظلام يبقى مضيئًا ما يصنع ضوءه بنفسه. وما يعكس الضوء يُظلم." : "اضغط لتجرّب، وراقب البطاقات: أيّها بقي مضيئًا؟";
      if (on) U.sfx.wrong(); else U.sfx.right();
    });
  }
  fuel();
})();
