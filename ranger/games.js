/* The challenges and mini-games of «رائد الفضاء» (DOM overlays over the 3D world).
   Rules for every task: a wrong answer is never punished: Raed gives a hint and the pupil tries again; a right answer
   gets a short explanation, a celebration and Star Energy. Everything works by drag, by tap (tap a card, then its
   place) and by keyboard (Tab + Enter). */
const D = window.RANGER;
const IDS = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"];
const NAME = Object.fromEntries(D.missions.map((m) => [m.id, m.ar]));
const ORD = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن"];
const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const img = (id) => `<img src="img/pl_${id}.webp" alt="" draggable="false">`;
let A; // the game API (set by init)

export function init(api) { A = api; }

/* ---------- the overlay ---------- */
let onClose = null;
export function open(html, cls = "") {
  const ov = $("#ov"); ov.className = "ov " + cls; ov.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`; ov.hidden = false;
  A.pause(true);
  const card = $(".card", ov);
  const x = $("[data-x]", card); if (x) x.addEventListener("click", () => close());
  setTimeout(() => { const f = card.querySelector("button:not([disabled]), [tabindex]"); if (f) f.focus({ preventScroll: true }); }, 60);
  return card;
}
export function close(silent) {
  const ov = $("#ov"); ov.hidden = true; ov.innerHTML = ""; A.pause(false);
  const f = onClose; onClose = null; if (f && !silent) f();
}
export function isOpen() { return !$("#ov").hidden; }
function head(icon, title, sub) {
  return `<button class="x" type="button" data-x aria-label="إغلاق">✕</button><p class="c-kick">${icon} ${esc(sub || "")}</p><h2>${esc(title)}</h2>`;
}
function fb(card, text, ok) { const f = $(".fb", card); f.className = "fb " + (ok ? "ok" : "no"); f.innerHTML = text; f.hidden = false; }

export function confetti() {
  const box = document.createElement("div"); box.className = "confetti"; document.body.appendChild(box);
  const cols = ["#ffd23f", "#5fe0ff", "#ff7aa8", "#7dff9a", "#b58cff"];
  for (let i = 0; i < 60; i++) { const s = document.createElement("i"); s.style.left = (40 + Math.random() * 20) + "%"; s.style.background = cols[i % 5];
    s.style.setProperty("--dx", (Math.random() - 0.5) * 900 + "px"); s.style.setProperty("--dy", (-200 - Math.random() * 500) + "px"); s.style.animationDelay = Math.random() * 0.15 + "s"; box.appendChild(s); }
  setTimeout(() => box.remove(), 2200);
}
const praise = () => { const k = ["ok1", "ok2", "ok3"][Math.random() * 3 | 0]; A.voice(k); return D.lines[k]; };
function right(card, text, energy) { fb(card, "✅ " + esc(text), true); A.sfx("win"); confetti(); if (energy) A.energy(energy); A.hero("celebrate"); }
function wrong(card, hint) { fb(card, "💡 " + esc(hint), false); A.sfx("no"); A.voice("try"); A.hero("sad"); }

/* ---------- drag, tap or keyboard ---------- */
function dnd(root, onDrop) {
  let sel = null, drag = null;
  const pick = (c) => { if (sel) sel.classList.remove("sel"); sel = c === sel ? null : c; if (sel) sel.classList.add("sel"); };
  root.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip:not(.used)"), tgt = e.target.closest("[data-drop]");
    if (chip && !tgt) { pick(chip); A.sfx("tick"); return; }
    if (tgt && sel) { const c = sel; pick(sel); onDrop(c, tgt); }
  });
  root.addEventListener("pointerdown", (e) => {
    const chip = e.target.closest(".chip:not(.used)"); if (!chip || e.button > 0) return;
    drag = { chip, x: e.clientX, y: e.clientY, ghost: null, id: e.pointerId };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      drag.ghost = drag.chip.cloneNode(true); drag.ghost.classList.add("ghost"); document.body.appendChild(drag.ghost); drag.chip.classList.add("lift");
    }
    if (drag.ghost) { drag.ghost.style.left = e.clientX + "px"; drag.ghost.style.top = e.clientY + "px";
      root.querySelectorAll("[data-drop]").forEach((d) => d.classList.remove("hover"));
      const t = document.elementFromPoint(e.clientX, e.clientY); const d = t && t.closest("[data-drop]"); if (d && root.contains(d)) d.classList.add("hover"); }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d0 = drag; drag = null;
    if (!d0.ghost) return; // a tap: the click handler does it
    d0.ghost.remove(); d0.chip.classList.remove("lift");
    root.querySelectorAll("[data-drop]").forEach((d) => d.classList.remove("hover"));
    const t = document.elementFromPoint(e.clientX, e.clientY); const d = t && t.closest("[data-drop]");
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 50);
    if (d && root.contains(d)) onDrop(d0.chip, d);
  };
  window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
}

/* ---------- the challenge of a mission (path-1 skill) ---------- */
export function challenge(m, done) {
  const ch = m.challenge; let miss = 0;
  const card = open(head("🛰️", ch.prompt, "تحدي نظام البيانات · " + m.ar) + `<div class="body"></div><p class="fb" hidden></p><div class="row end"><button class="btn go" type="button" data-next hidden>التالي ←</button></div>`, ch.type === "fixmap" ? "ch wide" : "ch");
  A.voice(m.id + "-ch");
  const body = $(".body", card), next = $("[data-next]", card);
  const win = () => { right(card, ch.win, miss ? 20 : 40); A.voice(m.id + "-win"); next.hidden = false; next.focus(); next.onclick = () => question(m, () => { close(true); done(miss === 0); }); };
  const miss1 = () => { miss++; wrong(card, ch.hint); };
  if (ch.type === "choose") {
    body.innerHTML = `<div class="opts">${shuffle(ch.items).map((it) => `<button class="opt" type="button" data-ok="${it.ok ? 1 : 0}"><span class="em">${it.emoji}</span>${esc(it.label)}</button>`).join("")}</div>`;
    body.addEventListener("click", (e) => { const b = e.target.closest(".opt"); if (!b || b.disabled) return;
      if (b.dataset.ok === "1") { b.classList.add("good"); body.querySelectorAll(".opt").forEach((o) => { o.disabled = true; }); win(); } else { b.classList.add("bad"); b.disabled = true; miss1(); } });
  } else if (ch.type === "sort") {
    body.innerHTML = `<div class="tray">${shuffle(ch.items.map((it, i) => ({ it, i }))).map(({ it, i }) => `<button class="chip" type="button" data-i="${i}"><span class="em">${it.emoji}</span>${esc(it.label)}</button>`).join("")}</div>
      <div class="bins">${ch.bins.map((b, k) => `<div class="bin b${k}" data-drop data-k="${k}" tabindex="0" role="button"><b>${esc(b)}</b><div class="in"></div></div>`).join("")}</div>`;
    let left = ch.items.length;
    dnd(body, (chip, bin) => {
      const it = ch.items[+chip.dataset.i];
      if (it.bin === +bin.dataset.k) { chip.classList.add("used"); $(".in", bin).appendChild(chip); A.sfx("ok"); fb(card, "👍 " + esc(it.label) + ": " + esc(ch.bins[it.bin]), true); if (--left === 0) win(); }
      else { chip.classList.add("shake"); setTimeout(() => chip.classList.remove("shake"), 500); miss1(); }
    });
  } else if (ch.type === "order" || ch.type === "fixmap") {
    const items = ch.type === "fixmap" ? IDS.map((id) => ({ id, label: NAME[id] })) : ch.items.map((it, i) => ({ id: String(i), label: it.label, emoji: it.emoji }));
    const map = ch.type === "fixmap";
    body.innerHTML = `<div class="lane ${map ? "map" : ""}">${map ? '<div class="sunbox"><img src="img/pl_sun.webp" alt="" onerror="this.remove()"><b>الشمس</b></div>' : ""}${items.map((it, k) => `<div class="slot" data-drop data-k="${k}" tabindex="0" role="button" aria-label="المكان ${ORD[k]}"><small>${ORD[k]}</small></div>`).join("")}</div>
      <div class="tray">${shuffle(items.map((it, k) => ({ it, k }))).map(({ it, k }) => `<button class="chip ${map ? "pl" : ""}" type="button" data-k="${k}">${map ? img(it.id) : `<span class="em">${it.emoji}</span>`}${esc(it.label)}</button>`).join("")}</div>`;
    let left = items.length;
    dnd(body, (chip, slot) => {
      if (slot.classList.contains("full")) return;
      if (chip.dataset.k === slot.dataset.k) { chip.classList.add("used"); slot.classList.add("full"); slot.appendChild(chip); A.sfx("ok"); if (--left === 0) win(); }
      else { chip.classList.add("shake"); setTimeout(() => chip.classList.remove("shake"), 500); slot.classList.add("nope"); setTimeout(() => slot.classList.remove("nope"), 500); miss1(); }
    });
  }
}
/* one short question about the planet itself */
export function question(m, done) {
  const q = m.q;
  const card = open(head("❓", q.ask, "سؤال عن " + m.ar) + `<div class="opts">${shuffle(q.opts.map((o, i) => ({ o, i }))).map(({ o, i }) => `<button class="opt" type="button" data-i="${i}">${esc(o)}</button>`).join("")}</div><p class="fb" hidden></p><div class="row end"><button class="btn go" type="button" data-next hidden>تابع ←</button></div>`, "ch");
  A.voice(m.id + "-q");
  card.addEventListener("click", (e) => {
    const b = e.target.closest(".opt"); if (!b || b.disabled) return;
    if (+b.dataset.i === q.ok) { b.classList.add("good"); card.querySelectorAll(".opt").forEach((o) => { o.disabled = true; }); right(card, praise() + " " + q.why, 15); const n = $("[data-next]", card); n.hidden = false; n.focus(); n.onclick = () => { close(true); done(); }; }
    else { b.classList.add("bad"); b.disabled = true; wrong(card, "فكّر في ما اكتشفته على " + m.ar + ". " + D.lines.try); }
  });
  onClose = null;
}

/* ---------- a fact card after scanning ---------- */
export function factCard(m, after) {
  const facts = D.scanFacts[m.id];
  const card = open(head("📡", m.ar + " · " + m.en, "نتيجة المسح") + `<div class="scanres"><img class="pl-big" src="img/pl_${m.id}.webp" alt="${esc(m.ar)}"><ul>${facts.map((f, i) => `<li style="--d:${i * 0.35 + 0.2}s">✔ ${esc(f)}</li>`).join("")}</ul></div><p class="saytxt">${esc(m.scan)}</p><div class="row end"><button class="btn go" type="button" data-x2>حفظ البيانات ✓</button></div>`, "fact");
  A.voice(m.id + "-scan");
  $("[data-x2]", card).onclick = () => close();
  onClose = after;
}

/* ======================================================================
   مختبر المعرفة: five mini-games
   ====================================================================== */
export function lab() {
  const card = open(head("🧪", "مختبر المعرفة", "ألعاب تجمع منها طاقة النجوم") + `<div class="games">
    <button type="button" data-g="order"><span>🪐</span><b>ترتيب الكواكب</b><small>اسحب كل كوكب إلى مكانه من الشمس</small></button>
    <button type="button" data-g="scan"><span>📡</span><b>جهاز المسح الفضائي</b><small>امسح كوكبًا واكتشف خصائصه</small></button>
    <button type="button" data-g="who"><span>🕵️</span><b>من هو الكوكب؟</b><small>رائد يصف كوكبًا، فمن يكون؟</small></button>
    <button type="button" data-g="map"><span>🗺️</span><b>أصلح خريطة النظام الشمسي</b><small>ضع الكواكب على مداراتها</small></button>
    <button type="button" data-g="quiz"><span>🏆</span><b>تحدي رائد الفضاء</b><small>ثلاثة مستويات: صورة، اختيار، توصيل</small></button>
  </div>`, "lab");
  A.voice("lab");
  card.addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (!b) return; A.sfx("tick"); ({ order: gOrder, scan: gScanPick, who: gWho, map: gMap, quiz: gQuiz })[b.dataset.g](); });
}
const backLab = `<button class="btn ghost" type="button" data-lab>↩ المختبر</button>`;
function wireBack(card) { const b = $("[data-lab]", card); if (b) b.onclick = () => { close(true); lab(); }; }
function finishGame(card, key, text, energy) {
  right(card, text, energy); A.lab(key);
  const r = $(".row.end", card); r.innerHTML = backLab; wireBack(card);
}
function gOrder() {
  const fake = { id: "lab", ar: "المختبر", challenge: { type: "fixmap", prompt: "رتّب الكواكب الثمانية من الأقرب إلى الأبعد عن الشمس", hint: "تذكّر الترتيب: عطارد، الزهرة، الأرض، المريخ، المشتري، زحل، أورانوس، نبتون.", win: "رائع! رتّبت الكواكب الثمانية كلها." } };
  const card = open(head("🪐", fake.challenge.prompt, "ترتيب الكواكب") + `<div class="body"></div><p class="fb" hidden></p><div class="row end">${backLab}</div>`, "ch wide");
  wireBack(card); miniOrder(card, fake.challenge, false, (miss) => finishGame(card, "order", fake.challenge.win, miss ? 20 : 40));
}
function gMap() {
  const c = { prompt: "أصلح خريطة النظام الشمسي: ضع كل كوكب على مداره", hint: "المدار الأقرب إلى الشمس لعطارد، والأبعد لنبتون.", win: "عادت خريطة النظام الشمسي تعمل!" };
  const card = open(head("🗺️", c.prompt, "أصلح الخريطة") + `<div class="body"></div><p class="fb" hidden></p><div class="row end">${backLab}</div>`, "ch wide");
  wireBack(card); miniOrder(card, c, true, (miss) => finishGame(card, "map", c.win, miss ? 20 : 40));
}
function miniOrder(card, c, orbits, done) {
  const body = $(".body", card); let miss = 0, left = 8;
  body.innerHTML = orbits
    ? `<div class="orbits">${IDS.map((id, k) => `<div class="orb" style="--k:${k}"><div class="slot" data-drop data-k="${k}" tabindex="0" role="button" aria-label="المدار ${ORD[k]}"><small>${k + 1}</small></div></div>`).join("")}<div class="osun"></div></div><div class="tray">${shuffle(IDS.map((id, k) => ({ id, k }))).map(({ id, k }) => `<button class="chip pl" type="button" data-k="${k}">${img(id)}${esc(NAME[id])}</button>`).join("")}</div>`
    : `<div class="lane map"><div class="sunbox"><b>☀️ الشمس</b></div>${IDS.map((id, k) => `<div class="slot" data-drop data-k="${k}" tabindex="0" role="button" aria-label="المكان ${ORD[k]}"><small>${ORD[k]}</small></div>`).join("")}</div><div class="tray">${shuffle(IDS.map((id, k) => ({ id, k }))).map(({ id, k }) => `<button class="chip pl" type="button" data-k="${k}">${img(id)}${esc(NAME[id])}</button>`).join("")}</div>`;
  dnd(body, (chip, slot) => {
    if (slot.classList.contains("full")) return;
    if (chip.dataset.k === slot.dataset.k) { chip.classList.add("used"); slot.classList.add("full"); slot.appendChild(chip); A.sfx("ok"); fb(card, "👍 " + esc(chip.textContent) + " هو الكوكب " + ORD[+slot.dataset.k] + " من الشمس.", true); if (--left === 0) done(miss); }
    else { miss++; chip.classList.add("shake"); setTimeout(() => chip.classList.remove("shake"), 500); wrong(card, c.hint); }
  });
}
function gScanPick() {
  const card = open(head("📡", "اختر كوكبًا لتمسحه", "جهاز المسح الفضائي") + `<div class="grid8">${IDS.map((id) => `<button type="button" data-id="${id}">${img(id)}<b>${esc(NAME[id])}</b></button>`).join("")}</div><div class="row end">${backLab}</div>`, "ch");
  wireBack(card);
  card.addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) gScan(b.dataset.id); });
}
function gScan(id) {
  close(true);
  A.scanner(id, () => {
    const m = D.missions.find((x) => x.id === id), facts = D.scanFacts[id];
    const others = shuffle(IDS.filter((x) => x !== id)).slice(0, 2).map((x) => D.scanFacts[x][1 + (Math.random() * 2 | 0)]);
    const right1 = facts[1 + (Math.random() * 2 | 0)];
    const opts = shuffle([right1, ...others]);
    const card = open(head("📡", "ماذا اكتشف الجهاز عن " + m.ar + "؟", "جهاز المسح الفضائي") + `<div class="scanres"><img class="pl-big" src="img/pl_${id}.webp" alt=""><ul>${facts.map((f, i) => `<li style="--d:${i * 0.4 + 0.2}s">✔ ${esc(f)}</li>`).join("")}</ul></div>
      <p class="q2">سؤال: أيّ هذه المعلومات صحيحة عن ${esc(m.ar)}؟</p><div class="opts">${opts.map((o) => `<button class="opt" type="button" data-ok="${o === right1 ? 1 : 0}">${esc(o)}</button>`).join("")}</div><p class="fb" hidden></p><div class="row end">${backLab}</div>`, "ch");
    wireBack(card); A.voice(id + "-scan");
    card.addEventListener("click", (e) => { const b = e.target.closest(".opt"); if (!b || b.disabled) return;
      if (b.dataset.ok === "1") { b.classList.add("good"); card.querySelectorAll(".opt").forEach((o) => { o.disabled = true; }); finishGame(card, "scan", praise() + " " + m.ar + ": " + right1 + ".", 25); }
      else { b.classList.add("bad"); b.disabled = true; wrong(card, "اقرأ نتائج المسح مرة أخرى، المعلومة الصحيحة فيها."); } });
  });
}
function gWho() {
  const list = shuffle(D.whoami).slice(0, 5); let k = 0, first = 0;
  const card = open(head("🕵️", "من هو الكوكب؟", "لغز رائد") + `<p class="riddle"></p><div class="opts pics"></div><p class="fb" hidden></p><div class="row end"><span class="cnt"></span><button class="btn go" type="button" data-next hidden>اللغز التالي ←</button>${backLab}</div>`, "ch");
  wireBack(card);
  const show = () => {
    const w = list[k], opts = shuffle([w.id, ...shuffle(IDS.filter((x) => x !== w.id)).slice(0, 2)]); let tried = false;
    $(".riddle", card).textContent = "🔊 " + w.t; $(".cnt", card).textContent = (k + 1) + " / " + list.length;
    $(".fb", card).hidden = true; $("[data-next]", card).hidden = true;
    const box = $(".opts", card); box.innerHTML = opts.map((id) => `<button class="opt pic" type="button" data-id="${id}">${img(id)}${esc(NAME[id])}</button>`).join("");
    A.voice("who-" + w.id);
    box.onclick = (e) => { const b = e.target.closest(".opt"); if (!b || b.disabled) return;
      if (b.dataset.id === w.id) { if (!tried) first++; b.classList.add("good"); box.querySelectorAll(".opt").forEach((o) => { o.disabled = true; });
        if (k === list.length - 1) finishGame(card, "who", "أحسنت! حللت الألغاز الخمسة (" + first + " من المحاولة الأولى).", 10 + first * 6);
        else { right(card, praise() + " إنه " + NAME[w.id] + ".", 5); const n = $("[data-next]", card); n.hidden = false; n.focus(); n.onclick = () => { k++; show(); }; } }
      else { tried = true; b.classList.add("bad"); b.disabled = true; wrong(card, "اسمع اللغز مرة أخرى وفكّر في صفات " + NAME[b.dataset.id] + ": هل تنطبق؟"); } };
  };
  show();
}
function gQuiz(level = 1) {
  const titles = { 1: "المستوى 1: تعرّف على الكوكب من صورته", 2: "المستوى 2: اختر الإجابة الصحيحة", 3: "المستوى 3: صِل كل كوكب بصفته" };
  const card = open(head("🏆", titles[level], "تحدي رائد الفضاء") + `<div class="lv">${[1, 2, 3].map((l) => `<i class="${l < level ? "done" : l === level ? "on" : ""}">${l}</i>`).join("")}</div><div class="body"></div><p class="fb" hidden></p><div class="row end"><span class="cnt"></span><button class="btn go" type="button" data-next hidden>التالي ←</button>${backLab}</div>`, "ch");
  wireBack(card);
  const body = $(".body", card), next = $("[data-next]", card), cnt = $(".cnt", card);
  const levelDone = () => { if (level < 3) { right(card, "أنهيت المستوى " + level + "! إلى المستوى التالي.", 20); next.hidden = false; next.textContent = "المستوى " + (level + 1) + " ←"; next.onclick = () => { close(true); gQuiz(level + 1); }; } else finishGame(card, "quiz", "أنهيت تحدي رائد الفضاء بمستوياته الثلاثة!", 40); };
  if (level === 3) {
    const pairs = shuffle(D.match).slice(0, 4), rightCol = shuffle(pairs);
    body.innerHTML = `<div class="match"><div class="mc">${pairs.map((p) => `<button class="opt pic" type="button" data-a="${p.id}">${img(p.id)}${esc(NAME[p.id])}</button>`).join("")}</div><div class="mc">${rightCol.map((p) => `<button class="opt" type="button" data-b="${p.id}">${esc(p.t)}</button>`).join("")}</div></div><p class="tip">اضغط كوكبًا، ثم اضغط صفته.</p>`;
    let a = null, left = 4;
    body.onclick = (e) => { const x = e.target.closest(".opt"); if (!x || x.disabled) return;
      if (x.dataset.a) { body.querySelectorAll("[data-a]").forEach((o) => o.classList.remove("sel")); a = x; x.classList.add("sel"); A.sfx("tick"); return; }
      if (!a) { fb(card, "👆 اضغط الكوكب أولًا، ثم صفته.", false); return; }
      if (a.dataset.a === x.dataset.b) { a.classList.remove("sel"); a.classList.add("good"); x.classList.add("good"); a.disabled = x.disabled = true; A.sfx("ok"); fb(card, "👍 " + esc(NAME[x.dataset.b]) + ": " + esc(x.textContent), true); a = null; if (--left === 0) levelDone(); }
      else { x.classList.add("shake"); setTimeout(() => x.classList.remove("shake"), 500); wrong(card, "هذه ليست صفة " + NAME[a.dataset.a] + ". جرّب صفة أخرى."); } };
    return;
  }
  const qs = level === 1
    ? shuffle(IDS).slice(0, 4).map((id) => ({ pic: id, ask: "ما اسم هذا الكوكب؟", opts: shuffle([id, ...shuffle(IDS.filter((x) => x !== id)).slice(0, 2)]).map((x) => NAME[x]), okText: NAME[id], why: D.scanFacts[id][0] + "، " + D.scanFacts[id][1] + "." }))
    : shuffle(D.quiz).slice(0, 4).map((q) => ({ ask: q.ask, opts: shuffle(q.opts), okText: q.opts[q.ok], why: q.why }));
  let k = 0;
  const show = () => {
    const q = qs[k]; cnt.textContent = (k + 1) + " / " + qs.length; $(".fb", card).hidden = true; next.hidden = true;
    body.innerHTML = (q.pic ? `<img class="pl-big" src="img/pl_${q.pic}.webp" alt="كوكب">` : "") + `<p class="q2">${esc(q.ask)}</p><div class="opts">${q.opts.map((o) => `<button class="opt" type="button">${esc(o)}</button>`).join("")}</div>`;
    body.onclick = (e) => { const b = e.target.closest(".opt"); if (!b || b.disabled) return;
      if (b.textContent === q.okText) { b.classList.add("good"); body.querySelectorAll(".opt").forEach((o) => { o.disabled = true; });
        if (k === qs.length - 1) { fb(card, "✅ " + esc(q.why), true); levelDone(); }
        else { right(card, praise() + " " + q.why, 5); next.hidden = false; next.textContent = "التالي ←"; next.focus(); next.onclick = () => { k++; show(); }; } }
      else { b.classList.add("bad"); b.disabled = true; wrong(card, q.pic ? "انظر إلى لونه وشكله. " + D.lines.try : D.lines.try); } };
  };
  show();
}

/* ======================================================================
   menus: map, achievements, certificate, settings, help, pause
   ====================================================================== */
export function mapMenu(S, travel) {
  const card = open(head("🗺️", "خريطة الكواكب", "اختر مهمتك") + `<div class="pmap">${D.missions.map((m, i) => {
    const st = S.done[i] ? "done" : i <= S.unlocked ? "open" : "lock";
    return `<button type="button" class="pm ${st}" data-i="${i}" ${st === "lock" ? 'aria-disabled="true"' : ""}><small>${i + 1}</small>${img(m.id)}<b>${esc(m.ar)}</b><i>${st === "done" ? "✓ تمت" : st === "open" ? "▶ ابدأ" : "🔒"}</i></button>`;
  }).join("")}</div><p class="tip">الكواكب بترتيبها من الشمس. كل مهمة تفتح المهمة التي بعدها.</p>`, "map");
  card.addEventListener("click", (e) => { const b = e.target.closest(".pm"); if (!b) return; const i = +b.dataset.i;
    if (i > S.unlocked && !S.done[i]) { A.voice("locked"); fb2(card, "🔒 " + D.lines.locked); A.sfx("no"); return; }
    close(true); travel(i); });
}
function fb2(card, t) { let p = $(".tip", card); p.textContent = t; }
export function badges(S, cert) {
  const all = S.done.every(Boolean);
  const card = open(head("🏅", "الإنجازات", "طاقة النجوم والشارات") + `<div class="stats"><p><b>⚡ ${S.energy}</b><small>طاقة النجوم</small></p><p><b>💎 ${S.crystals}</b><small>بلورات المعرفة</small></p><p><b>🪐 ${S.done.filter(Boolean).length} / 8</b><small>كواكب استُعيدت</small></p></div>
    <div class="badges">${D.badges.map((b) => { const on = S.badges.includes(b.id); return `<div class="bd ${on ? "on" : ""}"><span>${b.icon}</span><b>${esc(b.name)}</b><small>${on ? "✓ حصلت عليها" : esc(b.how)}</small></div>`; }).join("")}</div>
    <div class="row end">${all ? '<button class="btn go" type="button" data-cert>🎓 شهادتي الرقمية</button>' : '<p class="tip">أكمل الكواكب الثمانية لتحصل على شهادتك الرقمية.</p>'}</div>`, "badges");
  const c = $("[data-cert]", card); if (c) c.onclick = () => { close(true); cert(); };
}
export function certificate(S) {
  const card = open(head("🎓", "شهادة رائد فضاء محترف", "مبروك!") + `<canvas class="cert" width="1200" height="800" aria-label="الشهادة"></canvas>
    <div class="row"><label class="nm">اكتب اسمك على الشهادة: <input type="text" maxlength="30" autocomplete="off" placeholder="اسمك"></label></div>
    <p class="tip">الاسم يبقى في جهازك فقط، ولا يُرسل إلى أي مكان.</p>
    <div class="row end"><a class="btn go" download="space-ranger-certificate.png">⬇ تحميل الشهادة</a><a class="btn" href="assessment.html?id=path1">📝 تقييم المحطة</a></div>`, "certov");
  const cv = $("canvas", card), g = cv.getContext("2d"), inp = $("input", card), dl = $("a[download]", card);
  inp.value = S.name || "";
  const draw = () => {
    const F = '"IBM Plex Sans Arabic", "Tajawal", sans-serif';
    const bg = g.createLinearGradient(0, 0, 1200, 800); bg.addColorStop(0, "#071433"); bg.addColorStop(1, "#1a0f3d"); g.fillStyle = bg; g.fillRect(0, 0, 1200, 800);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${(i * 37 % 10) / 14})`; g.fillRect((i * 733) % 1200, (i * 389) % 800, 2, 2); }
    g.strokeStyle = "#ffd23f"; g.lineWidth = 10; g.strokeRect(30, 30, 1140, 740); g.strokeStyle = "#5fe0ff"; g.lineWidth = 3; g.strokeRect(50, 50, 1100, 700);
    g.direction = "rtl"; g.textAlign = "center";
    g.fillStyle = "#5fe0ff"; g.font = "700 36px " + F; g.fillText("رائد الفضاء: مهمة إنقاذ الكواكب", 600, 130);
    g.fillStyle = "#ffd23f"; g.font = "800 78px " + F; g.fillText("شهادة رائد فضاء محترف", 600, 235);
    g.fillStyle = "#ffffff"; g.font = "600 36px " + F; g.fillText("تشهد مركبة الاستكشاف بأن المستكشف", 600, 320);
    g.fillStyle = "#ffe9a8"; g.font = "800 64px " + F; g.fillText(inp.value.trim() || "المستكشف الصغير", 600, 410);
    g.fillStyle = "#ffffff"; g.font = "600 34px " + F; g.fillText("استعاد بيانات الكواكب الثمانية وأصلح خريطة النظام الشمسي", 600, 485);
    g.font = "56px serif"; g.fillText(D.badges.map((b) => b.icon).join("  "), 600, 585);
    g.fillStyle = "#9fdcff"; g.font = "600 30px " + F; g.fillText("⚡ طاقة النجوم: " + S.energy + "   ·   💎 بلورات المعرفة: " + S.crystals, 600, 660);
    g.fillStyle = "#c8d6f0"; g.font = "500 24px " + F; g.fillText(new Date().toLocaleDateString("ar"), 600, 720);
    dl.href = cv.toDataURL("image/png");
  };
  inp.addEventListener("input", () => { S.name = inp.value; A.save(); draw(); });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(draw);
}
export function settings(S, apply, reset) {
  const t = (k, label) => `<label class="tg"><input type="checkbox" data-k="${k}" ${S.settings[k] ? "checked" : ""}><span></span>${label}</label>`;
  const card = open(head("⚙️", "إعدادات اللعبة", "الصوت والرسوم والتحكم") + `<div class="set">${t("music", "🎵 الموسيقى")}${t("sfx", "🔔 المؤثرات الصوتية")}${t("voice", "🗣️ صوت رائد")}
    <label class="sel">🖥️ جودة الرسوم <select data-q><option value="high">عالية</option><option value="low">موفّرة (للأجهزة البطيئة)</option></select></label></div>
    <div class="keys"><h3>التحكم</h3><p><kbd>W A S D</kbd> أو الأسهم: المشي · <kbd>Shift</kbd>: الركض · <kbd>مسافة</kbd>: القفز · <kbd>E</kbd>: التفاعل · <kbd>Esc</kbd>: إيقاف مؤقت · الفأرة: اسحب لتدير الكاميرا، والعجلة للتقريب.</p>
    <p>على الجوال واللوحي: عصا التحكم يسارًا، وزرا القفز والتفاعل يمينًا، واسحب بإصبعك لتدير الكاميرا.</p></div>
    <div class="row end"><button class="btn ghost" type="button" data-reset>↺ ابدأ اللعبة من جديد</button></div>`, "settings");
  const q = $("[data-q]", card); q.value = S.settings.quality;
  card.addEventListener("change", (e) => { const k = e.target.dataset.k; if (k) S.settings[k] = e.target.checked; if (e.target === q) S.settings.quality = q.value; A.save(); apply(); });
  $("[data-reset]", card).onclick = (e) => { if (e.target.dataset.sure) { close(true); reset(); } else { e.target.dataset.sure = 1; e.target.textContent = "متأكد؟ اضغط مرة أخرى لمسح التقدّم"; } };
}
export function pauseMenu(go) {
  const card = open(head("⏸️", "إيقاف مؤقت", "رائد الفضاء") + `<div class="pmenu">
    <button class="btn go" type="button" data-a="resume">▶ تابع اللعب</button><button class="btn" type="button" data-a="map">🗺️ خريطة الكواكب</button>
    <button class="btn" type="button" data-a="lab">🧪 مختبر المعرفة</button><button class="btn" type="button" data-a="badges">🏅 الإنجازات</button>
    <button class="btn" type="button" data-a="settings">⚙️ الإعدادات</button><button class="btn ghost" type="button" data-a="menu">🏠 الشاشة الرئيسية</button></div>`, "pause");
  card.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (!b) return; close(true); if (b.dataset.a !== "resume") go(b.dataset.a); });
}
export function endCard(S, cert) {
  const card = open(`<div class="endc"><p class="big">🚀</p><h2>عاد نظام الملاحة يعمل!</h2><p>${esc(D.lines.end)}</p>
    <div class="stats"><p><b>⚡ ${S.energy}</b><small>طاقة النجوم</small></p><p><b>💎 ${S.crystals}</b><small>بلورات</small></p><p><b>🏅 ${S.badges.length}</b><small>شارات</small></p></div>
    <div class="row end"><button class="btn go" type="button" data-cert>🎓 شهادتي الرقمية</button><a class="btn" href="assessment.html?id=path1">📝 تقييم المحطة</a><button class="btn ghost" type="button" data-x>🌌 أكمل الاستكشاف</button></div></div>`, "endov");
  A.voice("end"); confetti(); setTimeout(confetti, 700);
  $("[data-cert]", card).onclick = () => { close(true); cert(); };
}
