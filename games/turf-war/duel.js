/* The duel: touch, animation and sound. The rules are in engine.js, the cards in cards.js.
   Against Sini:      Duel.start(yourFiveCards, allCards, sloppiness, onLeave, { after, again })
   Against a person:  the same, with { foe: { name, hand }, setup, net, tag } from versus.js.
     foe.hand  their five cards          setup  { first, blocked, gold }, the same for both
     net       { send(move), broken() }  their moves come back in through Duel.receive(move)
     tag       { text, kind, banner, more() }  the "Standard match" / "Playtest match" label
     after({ won, box })  fill the box on the end screen (build picker and so on)
     again()              what "Play again" does, if not simply the same match again */
const Duel = (() => {
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 250) : ms));
const ME = 0, FOE = 1;
let match, team, pool, leave, level = 1.1, busy = true, picked = null, game = 0;
let how = {}, foe = { name: "Sini" }, net = null, inbox = [], wake = null;

function about(c) {
  const parts = c.kws.map(k => `<em>${Turf.ABILITIES[k][0]}:</em> ${rich(Turf.ABILITIES[k][1])}`);
  if (c.bonded) parts.push(`<em>Bonded with ${c.bond.name}</em>`);
  return `<span><b>${esc(c.name)}</b> ${parts.join(" ") || "No ability. Just good numbers."}</span>`;
}
function info(html) {
  $(".info").innerHTML = html ?? (busy || match.over ? "" : match.team === ME ?
    "<span>Drag from a card to a space. Click any card to see it in full.</span>" : `<span>${net ? `Waiting for ${esc(foe.name)}…` : `${esc(foe.name)} is thinking…`}</span>`);
}

/* ----------------------------------------------------------------- layout -- */
function size() {
  const W = innerWidth, H = innerHeight;
  const h = Math.min((H - 232 - (how.tag ? 24 : 0)) / 4.06, (Math.min(W, 620) - 44) / 3 * 1.25, 200);
  document.documentElement.style.setProperty("--w", Math.max(74, Math.floor(h / 1.25)) + "px");
  if (match && !$("#duel").hidden) fan();
}
addEventListener("resize", size);
const handEls = () => $$(".hand .card");
function fan() {
  const els = handEls(), n = els.length, w = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--w"));
  // on a phone a full hand is a little smaller, so no card hides another's numbers
  const room = $(".hand").clientWidth - 14, hs = Math.max(.6, Math.min(1, room / (n * w * 1.1))), step = Math.min(w * 1.09 * hs, (room - w * hs) / Math.max(1, n - 1));
  $(".hand").style.setProperty("--hs", hs);
  els.forEach((el, i) => {
    const k = i - (n - 1) / 2;
    el.style.setProperty("--x", k * step + "px"); el.style.setProperty("--y", k * k * 3 + "px");
    el.style.setProperty("--r", k * 3.4 + "deg"); el.style.zIndex = i + 1;
  });
}
function foeFan() {
  const n = match.hands[FOE].length, box = $(".foehand");
  while (box.children.length > n) box.lastChild.remove();
  while (box.children.length < n) box.append(document.createElement("span"));
  [...box.children].forEach((s, i) => { s.className = ""; s.style.transform = `rotate(${-(i - (n - 1) / 2) * 5}deg)`; });
}
const tiles = () => $$(".tile");
function status() {
  const [a, b] = match.score();
  for (const [q, v] of [["#s0", a], ["#s1", b]]) {
    const el = $(q);
    if (el.textContent !== String(v)) { el.textContent = v; el.animate([{ transform: "scale(1)" }, { transform: "scale(1.6)" }, { transform: "scale(1)" }], 450); }
  }
  $(".bar i:first-child").style.width = a / 9 * 100 + "%"; $(".bar i:last-child").style.width = b / 9 * 100 + "%";
  $(".pips").innerHTML = match.order.map((t, i) => `<i class="p${t}${i < match.turn ? " done" : i === match.turn ? " now" : ""}"></i>`).join("");
  $("#duel").className = match.over || busy ? "waiting" : match.team === ME ? "mine" : "waiting";
}
/* numbers in your hand change with toys, so what you see is what gets played */
function refreshHand(show) {
  for (const el of handEls()) setSides(el, match.ready(el.card, ME), el.card.base, show);
}
function locks() { tiles().forEach((t, i) => $(".card", t)?.classList.toggle("safe", !!match.cells[i] && !!match.safe(i))); }

/* ---------------------------------------------------------------- effects -- */
const fx = $("#fx"), mid = r => [r.left + r.width / 2, r.top + r.height / 2];
function bits(x, y, colour, n = 14, reach = 70) {
  if (calm) return;
  for (let i = 0; i < n; i++) {
    const b = document.createElement("div"), a = Math.random() * 7, d = reach * (.4 + Math.random()), s = 3 + Math.random() * 6;
    b.className = "bit"; b.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:${colour}`;
    fx.append(b);
    b.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 20}px) scale(.2)`, opacity: 0 }],
      { duration: 450 + Math.random() * 400, easing: "cubic-bezier(.1,.7,.4,1)" }).onfinish = () => b.remove();
  }
}
function ring(r) {
  if (calm) return;
  const e = document.createElement("div"), [x, y] = mid(r), d = r.width;
  e.className = "ring"; e.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px`;
  fx.append(e);
  e.animate([{ transform: "scale(.7)", opacity: .9 }, { transform: "scale(1.9)", opacity: 0 }], { duration: 420, easing: "ease-out" }).onfinish = () => e.remove();
}
function beam(from, to) {
  const b = document.createElement("div"), [x, y] = mid(from), [u, v] = mid(to);
  b.className = "beam"; b.style.cssText = `left:${x - 7}px;top:${y - 7}px`;
  fx.append(b);
  return b.animate([{ transform: "none" }, { transform: `translate(${(u - x) / 2 + 40}px,${(v - y) / 2}px) scale(1.5)` }, { transform: `translate(${u - x}px,${v - y}px)` }],
    { duration: calm ? 10 : 420, easing: "ease-in" }).finished.then(() => { b.remove(); bits(u, v, "#ffcf5a", 10, 40); });
}
async function banner(text, small = "", ms = 900) {
  const b = $("#banner");
  b.innerHTML = text + (small ? `<small>${small}</small>` : "");
  await b.animate([{ opacity: 0, transform: "scaleX(1.25)" }, { opacity: 1, transform: "none", offset: .2 }, { opacity: 1, transform: "none", offset: .8 }, { opacity: 0, transform: "scaleX(.95)" }], { duration: ms }).finished;
}
let audio = null, loud = false;
function sound(kind) {
  if (!loud) return;
  audio ??= new (window.AudioContext || webkitAudioContext)();
  audio.resume();
  const t = audio.currentTime, tone = (f, to, at, len, v, type = "sine") => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(to, t + at + len);
    g.gain.setValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + len);
    o.connect(g).connect(audio.destination); o.start(t + at); o.stop(t + at + len);
  }, noise = (len, v, cut) => {
    const b = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    s.buffer = b; f.type = "lowpass"; f.frequency.value = cut; g.gain.value = v; s.connect(f).connect(g).connect(audio.destination); s.start(t);
  };
  if (kind === "land") { tone(130, 42, 0, .22, .7); noise(.13, .5, 900); }
  if (kind === "pick") noise(.05, .25, 3000);
  if (kind === "take") { noise(.16, .35, 2600); tone(320, 640, .04, .16, .16, "triangle"); }
  if (kind === "hold") tone(900, 700, 0, .13, .13, "square");
  if (kind === "boost") [660, 880, 1320].forEach((f, i) => tone(f, f, i * .07, .25, .12));
  if (kind === "win") [392, 494, 587, 784].forEach((f, i) => tone(f, f, i * .13, .5, .2, "triangle"));
  if (kind === "lose") [330, 262, 196].forEach((f, i) => tone(f, f, i * .2, .5, .18, "triangle"));
}

/* ------------------------------------------------------------ playing a card -- */
/* The board as a line of text, the same for both players, to check they still agree */
const digest = who => match.cells.map(c => c ? (c.team === who ? "a" : "b") + c.sides.join(",") + (c.locked ? "L" : "") : "-").join("|");
function receive(move) { inbox.push(move); wake?.(); }
async function incoming(id) {
  while (!inbox.length) { await new Promise(r => wake = r); if (id !== game) return null; }
  return inbox.shift();
}
async function play(index, tile, sum) {
  const id = game, who = match.team, turn = match.turn, before = match.cells.map((c, i) => c && match.safe(i));
  busy = true; drop();
  const mine = who === ME, src = mine ? handEls()[index] : $$(".foehand span")[index];
  const start = src.getBoundingClientRect(), cell = tiles()[tile], end = cell.getBoundingClientRect();
  const r = match.play(index, tile);
  if (net && mine) net.send({ t: "move", n: turn, i: index, tile, sum: digest(who) });
  if (net && !mine && sum !== digest(who)) return net.broken();
  src.remove();
  const el = cardEl(r.card, who, r.sides);
  el.style.left = end.left + "px"; el.style.top = end.top + "px";
  fx.append(el);
  if (mine) fan(); else foeFan();
  $("#duel").className = "waiting"; info(about(r.card));
  // from the hand, up towards you, and down hard
  const [sx, sy] = mid(start), [ex, ey] = mid(end), k = start.width / end.width, tilt = (sx - ex) / 14;
  if (!mine) $(".inner", el).animate([{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)", offset: .1 }, { transform: "rotateY(0)", offset: .7 }, { transform: "none" }], calm ? 1 : 620);
  await el.animate([
    { transform: `translate(${sx - ex}px,${sy - ey}px) scale(${k})` },
    { transform: `translate(${(sx - ex) * .25}px,${(sy - ey) * .25 - 26}px) scale(1.34) rotate(${Math.max(-9, Math.min(9, tilt))}deg)`, offset: .68, easing: "cubic-bezier(.7,0,1,.6)" },
    { transform: "none" }], { duration: calm ? 1 : mine ? 380 : 620, easing: "ease-out" }).finished;
  if (id !== game) return el.remove();
  el.style.left = el.style.top = ""; cell.append(el); cell.classList.add("full"); cell.classList.remove("open");
  ring(end); bits(ex, end.bottom - 8, "#c9a583", 12, 60); sound("land");
  if (!calm) $(".board").animate([{ transform: "none" }, { transform: "translate(-3px,4px)" }, { transform: "translate(3px,-2px)" }, { transform: "none" }], 200);
  await wait(r.met.length ? 230 : 120);
  // where it met enemies
  for (const m of r.met) {
    const t = tiles()[m.tile], c = $(".card", t), box = t.getBoundingClientRect(), [x, y] = mid(box);
    const mark = [$(`.s${m.side}`, el), $(`.s${(m.side + 2) % 4}`, c)];
    mark.forEach(s => s.animate([{ transform: "translate(-50%,-50%) scale(1)" }, { transform: "translate(-50%,-50%) scale(1.55)", filter: "brightness(1.8)" }, { transform: "translate(-50%,-50%) scale(1)" }], 360));
    if (m.how === "took") {
      await wait(130); sound("take");
      const inner = $(".inner", c), turn = m.side % 2 ? "rotateY" : "rotateX", half = calm ? 1 : 170;
      await inner.animate([{ transform: "none" }, { transform: `scale(1.14) ${turn}(90deg)` }], { duration: half, easing: "ease-in" }).finished;
      c.classList.replace(`t${1 - who}`, `t${who}`);
      bits(x, y, who === ME ? "#ff8aa2" : "#8fc4ff", 16, 80);
      await inner.animate([{ transform: `scale(1.14) ${turn}(-90deg)` }, { transform: "none" }], { duration: half * 1.3, easing: "ease-out" }).finished;
    } else {
      sound("hold");
      const h = document.createElement("div");
      h.className = "hit"; h.textContent = m.how === "safe" ? "Locked" : "Held"; h.style.cssText = `left:${box.left}px;top:${y - 14}px;width:${box.width}px`;
      fx.append(h); h.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none", offset: .25 }, { opacity: 0, transform: "translateY(-26px)" }], 950).onfinish = () => h.remove();
      await wait(140);
    }
    if (id !== game) return;
  }
  tiles().forEach((t, i) => { const c = match.cells[i], e = $(".card", t); if (c && e && c.c.kws.includes("growing")) setSides(e, c.sides, c.c.base, true); });
  locks(); status();
  if (match.cells.some((c, i) => c && match.safe(i) && !before[i])) sound("boost");
  // a toy powers up what's left in your hand
  const gives = r.card.kws.some(k => ["free_use", "everybody", "extraction"].includes(k));
  const to = mine ? handEls().filter(e => match.boosted(e.card, ME)) : $$(".foehand span").filter((_, i) => match.boosted(match.hands[FOE][i], FOE));
  if (gives && to.length) {
    sound("boost");
    await Promise.all(to.map(e => beam(cell.getBoundingClientRect(), e.getBoundingClientRect())));
    if (!mine) to.forEach(e => e.classList.add("charge"));
  }
  refreshHand(true);
  await wait(gives || r.met.length ? 420 : 200);
  if (id === game) next(who);
}
async function next(last) {
  const id = game;
  if (match.over) return finish();
  const me = match.team === ME;
  if (me) {
    if (last !== ME) await banner("Your turn", match.turn === 7 ? "Last card" : "", 850);
    else await banner("Go again", "You get two turns in a row", 1200);
    if (id !== game) return;
    busy = false; status(); info();
    return;
  }
  busy = true; status(); info();
  if (last === FOE) await banner(`${esc(foe.name)} goes again`, "", 1000);
  if (id !== game) return;
  if (net) {                                 // a person: their move arrives when they make it
    const m = await incoming(id);
    if (!m || id !== game) return;
    if (m.n !== match.turn || !Number.isInteger(m.i) || m.i < 0 || m.i >= match.hands[FOE].length || !match.empty().includes(m.tile)) return net.broken();
    $$(".foehand span")[m.i].classList.add("think"); await wait(260);
    if (id === game) play(m.i, m.tile, m.sum);
    return;
  }
  await wait(500 + Math.random() * 500);
  if (id !== game) return;
  const [i, tile] = match.choose(level), s = $$(".foehand span")[i];
  s.classList.add("think"); await wait(380);
  if (id === game) play(i, tile);
}
function finish() {
  const [a, b] = match.score(), won = a > b, end = $("#end");
  sound(won ? "win" : "lose");
  $("h2", end).textContent = won ? "Victory" : "Defeat";
  $("p", end).textContent = won ? `You held the turf, ${a} to ${b}.` : `${foe.name} held the turf, ${b} to ${a}.`;
  $("#next").replaceChildren(); $("#again").hidden = false; $("#again").textContent = "Play again";
  how.after?.({ won, box: $("#next") });
  end.classList.toggle("lost", !won); end.hidden = false; info("");
  end.animate([{ opacity: 0 }, { opacity: 1 }], 350);
  $("h2", end).animate([{ transform: "scale(2.2)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 450, easing: "cubic-bezier(.3,1.4,.5,1)" });
  if (won) for (let i = 0; i < 6; i++) setTimeout(() => bits(innerWidth * Math.random(), innerHeight * (.2 + Math.random() * .4), ["#ffcf5a", "#ff8aa2", "#fff"][i % 3], 22, 130), i * 170);
  if (!$("#again").hidden) $("#again").focus({ preventScroll: true });
}

/* ------------------------------------------------------------------- touch -- */
function pick(el) {
  drop();
  if (busy || !el) return;
  picked = el; el.classList.add("sel"); $("#duel").classList.add("picking"); info(about(el.card)); sound("pick");
}
function drop() {
  picked?.classList.remove("sel"); picked = null;
  $("#duel").classList.remove("picking"); preview(null);
}
let shown = null;
/* show where the card goes before you let go. What it takes is yours to work out */
function preview(tile, el = picked) {
  if (tile === shown) return;
  shown = tile;
  tiles().forEach(t => { t.classList.remove("hot"); $(".ghost", t)?.remove(); });
  if (tile === null || !el) return;
  tiles()[tile].classList.add("hot");
  const g = cardEl(el.card, ME, match.ready(el.card, ME));
  g.classList.add("ghost"); tiles()[tile].append(g);
}
const openAt = (x, y) => { const i = tiles().findIndex(t => { const r = t.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); return i >= 0 && match.empty().includes(i) ? i : null; };
/* a tapering arrow that bends up out of the card */
function aim(x0, y0, x1, y1, ok) {
  const svg = $("#aim"), len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 24) return svg.classList.remove("on");
  const cx = x0 + (x1 - x0) * .18, cy = y1 + (y0 - y1) * .25, head = Math.min(34, len * .4), L = [], R = [];
  const at = t => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1];
  const dir = t => { const a = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx), b = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy), n = Math.hypot(a, b) || 1; return [a / n, b / n]; };
  const end = Math.max(.3, 1 - head / len);
  for (let i = 0; i <= 18; i++) {
    const t = i / 18 * end, [x, y] = at(t), [a, b] = dir(t), w = 4 + 7 * i / 18;
    L.push(`${x - b * w},${y + a * w}`); R.unshift(`${x + b * w},${y - a * w}`);
  }
  const [x, y] = at(end), [a, b] = dir(end), w = 24;
  $("path", svg).setAttribute("d", `M${L.join("L")}L${x - b * w},${y + a * w}L${x1},${y1}L${x + b * w},${y - a * w}L${R.join("L")}Z`);
  const g = $("#shaft"); g.setAttribute("x1", x0); g.setAttribute("y1", y0); g.setAttribute("x2", x1); g.setAttribute("y2", y1);
  svg.classList.add("on"); svg.classList.toggle("ok", ok);
}
function grab(el) {
  el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", `${el.card.name}: ${el.card.sides.join(", ")}`);
  el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); zoom(el.card, match.ready(el.card, ME)); } });
  el.addEventListener("pointerenter", () => { if (!picked && match) info(about(el.card)); });
  el.addEventListener("pointerleave", () => { if (!picked && !busy) info(); });
  el.addEventListener("pointerdown", e => {
    if (e.button) return;
    if (busy) return zoom(el.card, match.ready(el.card, ME));
    const x0 = e.clientX, y0 = e.clientY, lift = e.pointerType === "touch" ? 30 : 0;
    let drag = false;
    el.setPointerCapture(e.pointerId);
    const move = m => {
      if (!drag && Math.hypot(m.clientX - x0, m.clientY - y0) < 9) return;
      if (busy) return stop();
      if (!drag) { drag = true; pick(el); document.body.classList.add("aiming"); }
      const r = el.getBoundingClientRect(), y = m.clientY - lift;   // the tip shows above a finger
      preview(openAt(m.clientX, y), el);
      aim(r.left + r.width / 2, r.top + r.height * .3, m.clientX, y, shown !== null);
    };
    const stop = u => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop);
      document.body.classList.remove("aiming"); $("#aim").classList.remove("on");
      if (!drag) { if (u?.type === "pointerup") zoom(el.card, match.ready(el.card, ME)); return; }
      if (u?.type === "pointerup" && shown !== null && !busy) play(handEls().indexOf(el), shown);
      else { drop(); info(); }
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
  });
}

/* ------------------------------------------------------------------- start -- */
async function start(cards, all, sloppiness, onLeave, opts = {}) {
  const id = ++game; team = cards; pool = all; level = sloppiness; leave = onLeave; busy = true; picked = null; shown = null;
  how = opts; foe = opts.foe ?? { name: "Sini" }; net = opts.net ?? null; inbox = []; wake?.(); wake = null;
  $("#foe-name").textContent = foe.name;
  const tag = $("#tag"); tag.hidden = !opts.tag; tag.textContent = opts.tag?.text ?? ""; tag.className = "tag " + (opts.tag?.kind ?? ""); tag.onclick = opts.tag?.more ?? null;
  $("#duel").hidden = false; $("#end").hidden = true; document.body.classList.add("dueling"); fx.innerHTML = "";
  const playable = pool.filter(c => c.plays);
  match = new Turf.Match([cards ?? Turf.randomHand(playable), foe.hand ?? Turf.randomHand(playable)], opts.setup);
  $(".board").innerHTML = "";
  for (let i = 0; i < 9; i++) {
    const t = document.createElement("button");
    t.className = "tile" + (i === match.blocked ? " crater" : " open") + (i === match.gold ? " gold" : "");
    t.setAttribute("aria-label", i === match.blocked ? "Stomped, can't be used" : `Space ${i + 1}${i === match.gold ? ", worth 2" : ""}`);
    t.addEventListener("pointerenter", () => { const c = $(".card", t); if (c && !picked) info(about(c.card)); });
    t.addEventListener("pointerleave", () => { if (!picked && !busy) info(); });
    t.addEventListener("click", () => {
      const c = $(".card", t);
      if (c) zoom(c.card, match.cells[i].sides);
    });
    $(".board").append(t);
  }
  closeZoom?.(); $(".hand").innerHTML = ""; $(".foehand").innerHTML = ""; $("#s0").textContent = $("#s1").textContent = "0";
  size(); status(); info("");
  foeFan(); $$(".foehand span").forEach((s, i) => s.animate([{ transform: "translateY(-90px)" }, { transform: s.style.transform }], { duration: 300 + i * 70, easing: "ease-out" }));
  for (const c of match.hands[ME]) { const el = cardEl(c, ME); grab(el); $(".hand").append(el); }
  fan();
  handEls().forEach((el, i) => el.animate([{ transform: `translate(${innerWidth * .5}px,-${innerHeight * .4}px) rotate(50deg) scale(.6)`, opacity: 0 }, { transform: getComputedStyle(el).transform, opacity: 1 }],
    { duration: calm ? 1 : 420, delay: calm ? 0 : i * 110, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" }));
  await wait(1000);
  if (id !== game) return;
  await banner(match.team === ME ? "You go first" : `${esc(foe.name)} goes first`, opts.tag?.banner ?? "", opts.tag?.banner ? 1700 : 1100);
  if (id !== game) return;
  if (match.team === ME) { busy = false; status(); info(); } else next(null);
}
function quit() { game++; wake?.(); closeZoom?.(); $("#duel").hidden = $("#end").hidden = true; $("#fx").innerHTML = ""; document.body.classList.remove("dueling"); leave?.(); }
$("#again").onclick = () => how.again ? how.again() : start(team, pool, level, leave, how);
$("#change").onclick = $("#quit").onclick = quit;
$("#sound").onclick = () => { loud = !loud; $("#sound").setAttribute("aria-pressed", loud); $("#sound").setAttribute("aria-label", loud ? "Sound on" : "Sound off"); $("#waves").style.display = loud ? "" : "none"; $("#mute").style.display = loud ? "none" : ""; sound("pick"); };
return { start, quit, receive, get state() { return { match, busy, picked, game }; } };
})();
