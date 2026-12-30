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
/* An animation the game waits for. A browser can stall its animations (seen on iPads and phones: after the page was in the
   background, in low power mode, or short of memory), and then "finished" doesn't come for minutes and the duel sits frozen with
   a card half played. So the wait is never longer than the animation should take: after that it's jumped to its end. */
function motion(el, frames, options) {
  const a = el.animate(frames, options), ms = typeof options === "number" ? options : (options?.duration ?? 0) + (options?.delay ?? 0);
  return Promise.race([a.finished.catch(() => { }), new Promise(r => setTimeout(r, ms + 250))]).then(() => { try { if (a.playState !== "finished") a.finish(); } catch { /* already gone */ } });
}
const ME = 0, FOE = 1;
let match, team, pool, leave, level = 1.1, ahead = null, busy = true, picked = null, game = 0;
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
  const h = Math.min((H - 232 - (how.tag ? 24 : 0) - (how.foe?.face ? 50 : 0)) / 4.06, (Math.min(W, 620) - 44) / 3 * 1.25, 200);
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
  handEls().forEach((el, i) => { el.card = match.hands[ME][i] ?? el.card; setSides(el, match.ready(el.card, ME), el.card.base, show); });        // the card itself can have changed (a Lead the way bond): the hand on screen is in the same order as the one in the rules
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
  return motion(b, [{ transform: "none" }, { transform: `translate(${(u - x) / 2 + 40}px,${(v - y) / 2}px) scale(1.5)` }, { transform: `translate(${u - x}px,${v - y}px)` }],
    { duration: calm ? 10 : 420, easing: "ease-in" }).then(() => { b.remove(); bits(u, v, "#ffcf5a", 10, 40); });
}
/* the two faces of the coin: a sun for you, a moon for them */
const SUN = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="15"/>${Array.from({ length: 8 }, (_, n) => `<path transform="rotate(${n * 45} 50 50)" d="M50 9l${n % 2 ? 4 : 6} 19h-${n % 2 ? 8 : 12}z"/>`).join("")}</svg>`;
const MOON = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M61 16a35 35 0 1 0 22 49a29 29 0 0 1-22-49z"/><path d="M68 34l2.6 6.4 6.4 2.6-6.4 2.6-2.6 6.4-2.6-6.4-6.4-2.6 6.4-2.6z"/></svg>`;
/* Who goes first: a coin is tossed, turns over in the air and lands on one of the two
   names. Your side is gold with a sun, theirs is silver with a moon. It has some thickness (the <b>s). */
async function flip(mine, name) {
  const b = $("#banner"), turns = mine ? 4 : 5, edge = Array.from({ length: 7 }, (_, n) => `<b style="transform:translateZ(${n * 2 - 6}px)"></b>`).join("");
  b.innerHTML = `<span class="toss"><span class="flip" role="img" aria-label="A coin is tossed">${edge}<i class="a">${SUN}</i><i class="b">${MOON}</i></span><span class="fall"></span></span>`;
  const coin = $(".flip", b);
  b.animate([{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1 }], { duration: 1150, fill: "forwards" });
  $(".fall", b).animate([{ transform: "scale(1)", opacity: .5 }, { transform: "scale(.45)", opacity: .15, offset: .45 }, { transform: "scale(1)", opacity: .55, offset: .86 }, { transform: "scale(1)", opacity: .55 }], { duration: 1150, fill: "forwards" });
  await motion(coin, [
    { transform: "translateY(0) rotateX(0)", easing: "cubic-bezier(.2,.6,.4,1)" },
    { transform: `translateY(-150px) rotateX(${turns * 100}deg)`, offset: .45, easing: "cubic-bezier(.6,0,.8,.4)" },
    { transform: `translateY(0) rotateX(${turns * 180}deg)`, offset: .86 },
    { transform: `translateY(-10px) rotateX(${turns * 180}deg)`, offset: .93 },
    { transform: `translateY(0) rotateX(${turns * 180}deg)` }], { duration: 1150, fill: "forwards" });
  await wait(300);
  b.getAnimations({ subtree: true }).forEach(a => a.cancel()); b.innerHTML = "";
}
/* Who's across the table (The Climb): a Matriarch's own picture, a faction's symbol for its crews, a stranger's outline
   for a street duel and a meaner one for a hard duel. face = { kind: "boss" | "faction" | "hard" | "duel", img, faction, label } */
const OUTLINE = {
  duel: `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M20 12l6 9a14 14 0 0 1 12 0l6-9 3 15a15 15 0 0 1-3 14l14 8v15H6V49l14-8a15 15 0 0 1-3-14z"/></svg>`,
  hard: `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" d="M15 4l10 15a15 15 0 0 1 14 0L49 4l1 22a17 17 0 0 1-4 15l-3 3 17 6v14H4V50l17-6-3-3a17 17 0 0 1-4-15z"/><path fill="#ff5a4d" d="M22 27l8 4-7 1zM42 27l-8 4 7 1z"/><path fill="#1b100c" d="M27 38l2 4 3-4 3 4 2-4z"/></svg>`
};
function facing(face) {
  $(".foeface")?.remove(); $("#duel").classList.toggle("faced", !!face);
  if (!face) return;
  const kind = ["boss", "faction", "hard"].includes(face.kind) ? face.kind : "duel", d = document.createElement("div"), f = typeof FACTION !== "undefined" && FACTION[face.faction];
  d.className = "foeface " + kind;
  d.innerHTML = `<span class="who">${OUTLINE[kind === "hard" ? "hard" : "duel"]}</span>${face.label ? `<span class="plate">${esc(face.label)}</span>` : ""}`;
  const pic = $(".who", d);
  if (kind === "faction" && f) { pic.innerHTML = `<i class="crest" style="${mask(f[0])}"></i>`; pic.style.color = f[1]; }
  $(".foerow").prepend(d);
  if (kind === "boss" && face.img) try { photo(pic, face.img); } catch { /* her outline stays */ }
}
/* House Edge: you brought Meg, so you say who plays first. Resolves true if you'd rather play second. Works on any screen */
function seat(name = "") {
  return new Promise(done => {
    const box = document.createElement("div"); box.className = "seat"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "House Edge: who plays first");
    box.innerHTML = `<div><b>House Edge</b><p>You brought Meg${name ? ` against ${esc(name)}` : ""}. Who plays first?</p><button data-s="0">I play first</button><button data-s="1">I play second</button></div>`;
    for (const b of box.querySelectorAll("button")) b.onclick = () => { box.remove(); done(b.dataset.s === "1"); };
    document.body.append(box); box.querySelector("button").focus?.();
  });
}
async function banner(text, small = "", ms = 900) {
  const b = $("#banner");
  b.innerHTML = text + (small ? `<small>${small}</small>` : "");
  await motion(b, [{ opacity: 0, transform: "scaleX(1.25)" }, { opacity: 1, transform: "none", offset: .2 }, { opacity: 1, transform: "none", offset: .8 }, { opacity: 0, transform: "scaleX(.95)" }], { duration: ms });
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
const digest = who => match.cells.map(c => c ? (c.team === who ? "a" : "b") + c.sides.join(",") + (c.locked ? "L" : "") : "-").join("|") + "@" + match.blocked;
function receive(move) { inbox.push(move); wake?.(); }
async function incoming(id) {
  while (!inbox.length) { await new Promise(r => wake = r); if (id !== game) return null; }
  return inbox.shift();
}
/* Iron Grip lets you take one enemy card from anywhere. With more than one to choose
   from, the board waits for a tap on one of them. */
let choosing = null;
/* The game stops here until you tap a space, and a board that has stopped looks frozen. So it says so loudly: the ability's
   name flashes across the board (and again every few seconds while it waits), and the line under the board pulses. */
function choose(list, say = '<span><b>Iron Grip.</b> Tap the enemy card to capture.</span>', title = "Iron Grip", small = "Your pick: tap a glowing card") {
  tiles().forEach((t, i) => t.classList.toggle("target", list.includes(i)));
  info(say); sound("boost");
  const line = $(".info"), flash = () => { banner(title, small, 1500); };
  line.classList.add("ask"); flash();
  const again = setInterval(flash, 6000);
  return new Promise(done => { choosing = { list, again, done: i => { choosing = null; clearInterval(again); line.classList.remove("ask"); tiles().forEach(t => t.classList.remove("target")); done(i); } }; });
}
async function play(index, tile, sum, target = null, lift = null) {
  const id = game, who = match.team, turn = match.turn, before = match.cells.map((c, i) => c && match.safe(i));
  busy = true; drop();
  const mine = who === ME;
  const stomped = match.blocked;
  const src = mine ? handEls()[index] : $$(".foehand span")[index];
  const start = src.getBoundingClientRect(), cell = tiles()[tile], end = cell.getBoundingClientRect();
  const [sx, sy] = mid(start), [ex, ey] = mid(end), k = start.width / end.width, tilt = (sx - ex) / 14;
  // the card goes from the hand, up towards you, and down hard on its space. Gives back its element, or null if the duel is gone
  const land = async (card, sides) => {
    const el = cardEl(card, who, sides);
    el.style.left = end.left + "px"; el.style.top = end.top + "px";
    fx.append(el);
    if (!mine) $(".inner", el).animate([{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)", offset: .1 }, { transform: "rotateY(0)", offset: .7 }, { transform: "none" }], calm ? 1 : 620);
    await motion(el, [
      { transform: `translate(${sx - ex}px,${sy - ey}px) scale(${k})` },
      { transform: `translate(${(sx - ex) * .25}px,${(sy - ey) * .25 - 26}px) scale(1.34) rotate(${Math.max(-9, Math.min(9, tilt))}deg)`, offset: .68, easing: "cubic-bezier(.7,0,1,.6)" },
      { transform: "none" }], { duration: calm ? 1 : mine ? 380 : 620, easing: "ease-out" });
    if (id !== game) { el.remove(); return null; }
    el.style.left = el.style.top = ""; cell.append(el); cell.classList.add("full"); cell.classList.remove("open");
    ring(end); bits(ex, end.bottom - 8, "#c9a583", 12, 60); sound("land");
    if (!calm) $(".board").animate([{ transform: "none" }, { transform: "translate(-3px,4px)" }, { transform: "translate(3px,-2px)" }, { transform: "none" }], 200);
    return el;
  };
  let el = null;
  if (mine) {
    /* Iron Grip and Island Time ask you to pick a card. The card you played lands first, so you
       can see the board you're choosing on; what it does comes after you've chosen. */
    const card = match.hands[ME][index], first = match.put(tile, card, ME), can = first.grips, near = first.lifts;
    lift = -1;
    if (can.length > 1 || near.length) {
      src.style.visibility = "hidden"; $("#duel").className = "waiting";
      el = await land(card, first.sides); if (!el) return;
      await wait(160); if (id !== game) return;
    }
    if (can.length > 1) { target = await (card.kws.includes("property") ? choose(can, '<span><b>Property of Sin.</b> Tap the enemy card she takes.</span>', "Property of Sin") : choose(can)); if (id !== game) return; }
    // Island Time: which card next to her goes to your hand. Her own space = nobody
    if (near.length) { const pick = await choose([...near, tile], '<span><b>Island Time.</b> Tap a card next to her to take it into your hand, or tap her own space to take nobody.</span>', "Island Time", "Your pick: tap a card to take, or her own space"); if (id !== game) return; if (pick !== tile) lift = pick; }
  }
  const r = match.play(index, tile, target, lift);        // Sini decides for herself (lift = null)
  if (net && mine) net.send({ t: "move", n: turn, i: index, tile, g: r.grip, l: r.lift ?? -1, sum: digest(who) });
  if (net && !mine && sum !== digest(who)) return net.broken();
  src.remove();
  if (mine) fan(); else foeFan();
  $("#duel").className = "waiting"; info(about(r.card));
  if (!el) { el = await land(r.card, r.sides); if (!el) return; }
  await wait(r.met.length ? 230 : 120);
  // where it met enemies
  for (const m of r.met) {
    const t = tiles()[m.tile], c = $(".card", t), box = t.getBoundingClientRect(), [x, y] = mid(box);
    const mark = [$(`.s${m.side}`, el), $(`.s${(m.side + 2) % 4}`, c)];
    mark.forEach(s => s.animate([{ transform: "translate(-50%,-50%) scale(1)" }, { transform: "translate(-50%,-50%) scale(1.55)", filter: "brightness(1.8)" }, { transform: "translate(-50%,-50%) scale(1)" }], 360));
    if (m.how === "took") {
      await wait(130); sound("take");
      const inner = $(".inner", c), turn = m.side % 2 ? "rotateY" : "rotateX", half = calm ? 1 : 170;
      await motion(inner, [{ transform: "none" }, { transform: `scale(1.14) ${turn}(90deg)` }], { duration: half, easing: "ease-in" });
      c.classList.replace(`t${1 - who}`, `t${who}`);
      bits(x, y, who === ME ? "#ff8aa2" : "#8fc4ff", 16, 80);
      await motion(inner, [{ transform: `scale(1.14) ${turn}(-90deg)` }, { transform: "none" }], { duration: half * 1.3, easing: "ease-out" });
    } else {
      sound("hold");
      const h = document.createElement("div");
      h.className = "hit"; h.textContent = m.how === "safe" ? "Locked" : "Held"; h.style.cssText = `left:${box.left}px;top:${y - 14}px;width:${box.width}px`;
      fx.append(h); h.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none", offset: .25 }, { opacity: 0, transform: "translateY(-26px)" }], 950).onfinish = () => h.remove();
      await wait(140);
    }
    if (id !== game) return;
  }
  if (r.across != null) {                    // Flank, corner to corner: the card in the middle turns
    const t = tiles()[r.across], c = $(".card", t), box = t.getBoundingClientRect(), [x, y] = mid(box);
    await beam(cell.getBoundingClientRect(), box); if (id !== game) return;
    sound("take");
    const inner = $(".inner", c), half = calm ? 1 : 170;
    await motion(inner, [{ transform: "none" }, { transform: "scale(1.14) rotateY(90deg)" }], { duration: half, easing: "ease-in" });
    c.classList.replace(`t${1 - who}`, `t${who}`);
    bits(x, y, who === ME ? "#ff8aa2" : "#8fc4ff", 16, 80);
    await motion(inner, [{ transform: "scale(1.14) rotateY(-90deg)" }, { transform: "none" }], { duration: half * 1.3, easing: "ease-out" });
    if (id !== game) return;
  }
  if (r.grip !== null) {                     // Iron Grip reaches across the board
    const t = tiles()[r.grip], c = $(".card", t), box = t.getBoundingClientRect(), [x, y] = mid(box), h = document.createElement("div");
    await beam(cell.getBoundingClientRect(), box); if (id !== game) return;
    h.className = "hit"; h.textContent = r.card.kws.includes("property") ? "Property of Sin" : "Iron Grip"; h.style.cssText = `left:${box.left}px;top:${y - 14}px;width:${box.width}px`;
    fx.append(h); h.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none", offset: .25 }, { opacity: 0, transform: "translateY(-26px)" }], 1100).onfinish = () => h.remove();
    sound("take");
    const inner = $(".inner", c), half = calm ? 1 : 170;
    await motion(inner, [{ transform: "none" }, { transform: "scale(1.14) rotateY(90deg)" }], { duration: half, easing: "ease-in" });
    c.classList.replace(`t${1 - who}`, `t${who}`); bits(x, y, who === ME ? "#ff8aa2" : "#8fc4ff", 16, 80);
    await motion(inner, [{ transform: "scale(1.14) rotateY(-90deg)" }, { transform: "none" }], { duration: half * 1.3, easing: "ease-out" });
    if (id !== game) return;
  }
  if (r.lift !== null) {                     // Island Time: a card goes to the hand of whoever played her
    const t = tiles()[r.lift], c = $(".card", t), from = t.getBoundingClientRect(), home = r.back.to === ME, to = $(home ? ".hand" : ".foehand").getBoundingClientRect();
    await beam(cell.getBoundingClientRect(), from); if (id !== game) return;
    sound("pick");
    if (c) {
      await motion(c, [{ transform: "none", opacity: 1 }, { transform: `translate(${(to.left + to.width / 2) - (from.left + from.width / 2)}px,${(to.top + to.height / 2) - (from.top + from.height / 2)}px) scale(.5) rotate(${home ? -14 : 14}deg)`, opacity: .2 }], { duration: calm ? 1 : 480, easing: "ease-in" });
      c.remove();
    }
    if (id !== game) return;
    t.classList.remove("full"); t.classList.add("open");
    if (home) { const back = cardEl(r.back.card, ME); grab(back); $(".hand").append(back); fan(); } else foeFan();
    await wait(200); if (id !== game) return;
  }
  if (r.paw !== stomped) {                   // Macro moved the paw print
    const from = tiles()[stomped], to = tiles()[r.paw];
    await beam(cell.getBoundingClientRect(), to.getBoundingClientRect()); if (id !== game) return;
    from.classList.replace("crater", "open"); to.classList.replace("open", "crater"); sound("land");
    from.setAttribute("aria-label", `Space ${stomped + 1}`); to.setAttribute("aria-label", "Stomped, can't be used");
    to.animate([{ transform: "scale(1.25)", filter: "brightness(2)" }, { transform: "none", filter: "none" }], { duration: 420, easing: "ease-out" });
    if (!calm) $(".board").animate([{ transform: "none" }, { transform: "translate(-4px,5px)" }, { transform: "translate(4px,-3px)" }, { transform: "none" }], 240);
    await wait(260); if (id !== game) return;
  }
  tiles().forEach((t, i) => { const c = match.cells[i], e = $(".card", t); if (c && e && (c.c.kws.includes("growing") || c.c.kws.includes("loyal"))) setSides(e, c.sides, c.c.base, true); });
  locks(); status();
  if (match.cells.some((c, i) => c && match.safe(i) && !before[i])) sound("boost");
  // a toy powers up what's left in your hand
  const gives = r.card.kws.some(k => ["free_use", "everybody"].includes(k));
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
    if ((m.g != null && !Number.isInteger(m.g)) || !Number.isInteger(m.l)) return net.broken();
    if (id === game) play(m.i, m.tile, m.sum, m.g ?? null, m.l);
    return;
  }
  await wait(500 + Math.random() * 500);
  if (id !== game) return;
  const [i, tile] = ahead == null ? match.choose(level) : match.choose(level, Math.random, ahead), s = $$(".foehand span")[i];
  s.classList.add("think"); await wait(380);
  if (id === game) play(i, tile);
}
function finish() {
  const [a, b] = match.score(), won = match.winner() === 0, end = $("#end");
  sound(won ? "win" : "lose");
  $("h2", end).textContent = won ? "Victory" : "Defeat";
  $("p", end).textContent = a === b ? `${a} to ${b}. ${won ? "You hold" : `${foe.name} holds`} the ×2 space, which settles a tie.` : `${a} to ${b}`;
  $("#next").replaceChildren(); $("#again").hidden = $("#change").hidden = false; $("#again").textContent = "Play again";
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
/* Looking at a card shows it as printed. If this match has changed its numbers (a bond,
   an ability, a boost), a line under it says what they are now. */
function inspect(card, now) {
  const plain = card.plainSides ?? card.base ?? card.sides, show = v => Turf.symbol(v) ? v : String(v);
  const more = plain.join() === now.join() ? null : el("div", "under", `<p class="now">In this match: <b>${now.map(show).join(" · ")}</b><br><small>top · right · bottom · left</small></p>`);
  zoom({ ...card, base: plain }, plain, more);
}
function grab(el) {
  el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", `${el.card.name}: ${el.card.sides.join(", ")}`);
  el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inspect(el.card, match.ready(el.card, ME)); } });
  el.addEventListener("pointerenter", () => { if (!picked && match) info(about(el.card)); });
  el.addEventListener("pointerleave", () => { if (!picked && !busy) info(); });
  el.addEventListener("pointerdown", e => {
    if (e.button) return;
    // not your turn yet: a tap still opens the card, but trying to drag it does nothing (it used to open the card too)
    const x0 = e.clientX, y0 = e.clientY, lift = e.pointerType === "touch" ? 30 : 0;
    let drag = false, pulled = false;
    el.setPointerCapture(e.pointerId);
    const move = m => {
      if (!drag && Math.hypot(m.clientX - x0, m.clientY - y0) < 9) return;
      if (busy) { pulled = true; return stop(); }
      if (!drag) { drag = true; pick(el); document.body.classList.add("aiming"); }
      const r = el.getBoundingClientRect(), y = m.clientY - lift;   // the tip shows above a finger
      preview(openAt(m.clientX, y), el);
      aim(r.left + r.width / 2, r.top + r.height * .3, m.clientX, y, shown !== null);
    };
    const stop = u => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", stop); el.removeEventListener("pointercancel", stop);
      document.body.classList.remove("aiming"); $("#aim").classList.remove("on");
      if (!drag) { if (u?.type === "pointerup" && !pulled) inspect(el.card, match.ready(el.card, ME)); return; }
      if (u?.type === "pointerup" && shown !== null && !busy) play(handEls().indexOf(el), shown);
      else { drop(); info(); }
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", stop); el.addEventListener("pointercancel", stop);
  });
}

/* ------------------------------------------------------------------- start -- */
async function start(cards, all, sloppiness, onLeave, opts = {}) {
  if (choosing) { clearInterval(choosing.again); $(".info")?.classList.remove("ask"); }        // a duel closed while it was asking
  choosing = null; if (!opts.net) document.querySelector(".seat")?.remove();
  const id = ++game; team = cards; pool = all; level = sloppiness; ahead = opts.look ?? null; leave = onLeave; busy = true; picked = null; shown = null;
  how = opts; foe = opts.foe ?? { name: "Sini" }; net = opts.net ?? null; inbox = []; wake?.(); wake = null;
  $("#foe-name").textContent = foe.name;
  facing(foe.face);
  const tag = $("#tag"); tag.hidden = !opts.tag; if (opts.tag?.html) tag.innerHTML = opts.tag.html; else tag.textContent = opts.tag?.text ?? "";        // html: only ever written by this site's own code tag.className = "tag " + (opts.tag?.kind ?? ""); tag.onclick = opts.tag?.more ?? null;
  $("#duel").hidden = false; $("#end").hidden = true; document.body.classList.add("dueling"); fx.innerHTML = "";
  const playable = pool.filter(c => c.plays);
  const hands = [cards ?? Turf.randomHand(playable), foe.hand ?? Turf.randomHand(playable)];
  /* House Edge, against Sini: whoever alone brought it says who plays first. Sini always takes second. (Against a person
     versus.js has settled it already; in The Climb, climb.js has.) */
  let setup = opts.setup, why = setup?.why ?? "", asking = false;
  if (!net && setup?.first == null) { const who = Turf.chooser(hands); if (who === 1 - ME) { setup = { ...setup, first: ME }; why = `House Edge: ${foe.name} chose to play second`; } else asking = who === ME; }
  match = new Turf.Match(hands, setup);
  $(".board").innerHTML = "";
  for (let i = 0; i < 9; i++) {
    const t = document.createElement("button");
    t.className = "tile" + (i === match.blocked ? " crater" : " open") + (i === match.gold ? " gold" : "");
    t.setAttribute("aria-label", i === match.blocked ? "Stomped, can't be used" : `Space ${i + 1}${i === match.gold ? ", worth 2" : ""}`);
    t.addEventListener("pointerenter", () => { const c = $(".card", t); if (c && !picked) info(about(c.card)); });
    t.addEventListener("pointerleave", () => { if (!picked && !busy) info(); });
    t.addEventListener("click", () => {
      if (choosing) { if (choosing.list.includes(i)) choosing.done(i); return; }
      const c = $(".card", t);
      if (c) inspect(c.card, match.cells[i].sides);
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
  if (asking) { const second = await seat(); if (id !== game) return; match.lead(second ? 1 - ME : ME); why = "House Edge: your call"; }
  else if (setup?.first == null || (opts.net && !opts.setup?.called)) await flip(match.team === ME, foe.name);      // a coin for who starts, unless something decided it already
  if (id !== game) return;
  const under = [opts.tag?.banner, why || opts.setup?.why].filter(Boolean).join(" · ");
  await banner(match.team === ME ? "You go first" : `${esc(foe.name)} goes first`, under, under ? 1700 : 1100);
  if (id !== game) return;
  if (match.team === ME) { busy = false; status(); info(); } else next(null);
}
function quit() { game++; document.querySelector(".seat")?.remove(); wake?.(); closeZoom?.(); $("#duel").hidden = $("#end").hidden = true; $("#fx").innerHTML = ""; document.body.classList.remove("dueling"); leave?.(); }
$("#again").onclick = () => how.again ? how.again() : start(team, pool, level, leave, how);
$("#change").onclick = $("#quit").onclick = quit;
$("#sound").onclick = () => { loud = !loud; $("#sound").setAttribute("aria-pressed", loud); $("#sound").setAttribute("aria-label", loud ? "Sound on" : "Sound off"); $("#waves").style.display = loud ? "" : "none"; $("#mute").style.display = loud ? "none" : ""; sound("pick"); };
return { start, quit, receive, seat, facing, get state() { return { match, busy, picked, game }; } };
})();
