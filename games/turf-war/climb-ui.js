/* The Climb on screen: making your card, the city map, your team, the face-off before
   a duel, rewards, the shop, the end. The rules of a run are in climb.js. The duel itself
   is the normal one (duel.js). One run is kept in this browser under "climb" and picked
   up again where it stopped. */
const ClimbUI = (() => {
  const ICON = {
    duel: '<rect x="9" y="13" width="17" height="25" rx="3" transform="rotate(-14 17 26)" fill="none" stroke="currentColor" stroke-width="3"/><rect x="22" y="10" width="17" height="25" rx="3" transform="rotate(12 30 22)"/>',
    hard: '<rect x="12" y="6" width="24" height="36" rx="4"/><g stroke="var(--cut,#1c1210)" stroke-width="3.4" stroke-linecap="round"><path d="M18 30l6-14M23 33l6-14M28 36l4-9"/></g>',
    shop: '<path d="M18 9h12l-3 7c7 3 11 9 11 15 0 6-5 9-14 9s-14-3-14-9c0-6 4-12 11-15z"/><path d="M17 6h14" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>',
    rest: '<mask id="m"><rect width="48" height="48" fill="#fff"/><circle cx="32" cy="18" r="13" fill="#000"/></mask><circle cx="23" cy="26" r="16" mask="url(#m)"/>',
    event: '<path d="M24 4 44 24 24 44 4 24z"/><path d="M19.5 19.5a4.6 4.6 0 1 1 6.6 4.1c-1.5.8-2.1 1.7-2.1 3.4" fill="none" stroke="var(--cut,#1c1210)" stroke-width="3.4" stroke-linecap="round"/><circle cx="24" cy="33" r="2.1" fill="var(--cut,#1c1210)"/>',
    boss: '<path d="M7 34 4 13l11 9 9-14 9 14 11-9-3 21z"/><rect x="8" y="37" width="32" height="5" rx="1.5"/>',
    nerve: '<path d="M25 3c1 9 12 13 12 25a13 13 0 0 1-26 0c0-6 3-9 6-13 .6 4 2.2 6 4 6.5-1.5-6.5 0-12.5 4-18.5z"/>',
    coin: '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="11.5" fill="none" stroke="var(--cut,#1c1210)" stroke-width="2.6"/><path d="M24 17v14M20 20.5h6a3 3 0 0 1 0 6h-6" fill="none" stroke="var(--cut,#1c1210)" stroke-width="2.6" stroke-linecap="round"/>',
    train: '<g fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 25 24 11l14 14"/><path d="M10 39 24 25l14 14"/></g>',
    trophy: '<path d="M14 7h20v11a10 10 0 0 1-20 0z"/><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M14 10H8v3a7 7 0 0 0 7 7"/><path d="M34 10h6v3a7 7 0 0 1-7 7"/></g><rect x="22" y="27" width="4" height="8"/><rect x="14" y="35" width="20" height="6" rx="1.5"/>',
    quirk: '<circle cx="24" cy="24" r="16" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M24 8a16 16 0 0 0 0 32z"/>',
    perk: '<rect x="5.0" y="5.0" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="18.5" y="5.0" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="32.0" y="5.0" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="5.0" y="18.5" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="18.5" y="18.5" width="11" height="11" rx="2.5" opacity="1"/><rect x="32.0" y="18.5" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="5.0" y="32.0" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="18.5" y="32.0" width="11" height="11" rx="2.5" opacity="0.38"/><rect x="32.0" y="32.0" width="11" height="11" rx="2.5" opacity="0.38"/>',
    mentor: '<g fill="none" stroke="currentColor" stroke-width="4.2"><circle cx="18" cy="24" r="10.5"/><circle cx="30" cy="24" r="10.5"/></g>',
    rank: '<polygon points="24.0,7.0 28.4,18.9 41.1,19.4 31.1,27.3 34.6,39.6 24.0,32.5 13.4,39.6 16.9,27.3 6.9,19.4 19.6,18.9"/>'
  };
  ICON.perk_first = '<path d="M16 5l11 13h-7v23h-8V18H5z"/><path d="M32 43L21 30h7V7h8v23h7z"/>';        // who goes first: one up, one down
  ICON.perk_pockets = '<ellipse cx="24" cy="12" rx="15" ry="6"/><path d="M9 18c0 3.3 6.7 6 15 6s15-2.7 15-6v6c0 3.3-6.7 6-15 6S9 27.3 9 24z"/><path d="M9 30c0 3.3 6.7 6 15 6s15-2.7 15-6v6c0 3.3-6.7 6-15 6S9 39.3 9 36z"/>';
  ICON.perk_wind = '<path d="M24 43S5 31 5 17a10.5 10.5 0 0 1 19-6 10.5 10.5 0 0 1 19 6c0 14-19 26-19 26z"/><path fill="var(--cut,#170f14)" d="M21 14h6v6h6v6h-6v6h-6v-6h-6v-6h6z"/>';
  const KIND = { recruit: "duel", train: "train", symbol: "hard", path: "rank", mentor: "mentor", perk: "perk", quirk: "quirk", nerve: "nerve", faction: "rank" };
  const SIDE = ["Top", "Right", "Bottom", "Left"];
  /* the map: how tall each kind of stop's building is, how far apart the rows are (px),
     where the lanes are (% across), and each city's far-off skyline: [colour, how tall] */
  const TALL = { duel: 30, hard: 44, shop: 22, rest: 20, event: 34, boss: 72 }, STEP = 104, LANE = [18, 50, 82];
  const SKY = { marisol: ["#7a3558", .5], alea: ["#4a2a6e", .8], angora: ["#31476e", 1] };
  const icon = (k, size = 22) => `<svg class="ci" viewBox="0 0 48 48" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${ICON[k]}</svg>`;
  let cards, by, toast, store, builder, changed, run = null, next = null;
  /* the Nerve and coins the screen last showed. When the run has moved on from these,
     the next screen shows the change as it happens, not just the new number */
  let seen = { nerve: 0, coins: 0 };
  const caught = () => { seen = { nerve: run?.nerve ?? 0, coins: run?.coins ?? 0 }; };
  const pct = n => Math.max(0, Math.min(100, n / Climb.nerve(run) * 100));
  const meter = n => `<span class="c-meter" title="Nerve">${icon("nerve")}<i class="m-bar"><i class="m-was" style="width:${pct(n)}%"></i><i class="m-now" style="width:${pct(n)}%"></i></i><b>${n}</b></span>`;
  const purse = n => `<span class="c-coins" title="Coins">${icon("coin")}<b>${n}</b></span>`;
  /* a number counting from one value to another, with the difference floating off it */
  function tally(m, from, to, delay, quiet = false) {
    if (!m || from === to) return false;
    setTimeout(() => {
      if (!m.isConnected) return;
      const b = $("b", m), chip = el("em", "chip " + (to > from ? "up" : "down"), `${to > from ? "+" : "−"}${Math.abs(to - from)}`), t0 = performance.now();
      if (!quiet) m.append(chip);
      chip.animate([{ opacity: 0, transform: "translateY(8px) scale(.7)" }, { opacity: 1, transform: "none", offset: .15 }, { opacity: 1, transform: "none", offset: .7 }, { opacity: 0, transform: "translateY(-16px)" }], { duration: 1900, fill: "forwards" }).onfinish = () => chip.remove();
      const tick = t => { const k = Math.min(1, (t - t0) / 700); b.textContent = Math.round(from + (to - from) * k); if (k < 1 && m.isConnected) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, delay);
    return true;
  }
  /* the Nerve bar moving. Down: the bar drops and what was lost lingers pale, then
     drains away. Up: what's gained shows pale first, then fills in. */
  function move(m, from, to, delay = 450) {
    if (!tally(m, from, to, delay)) return;
    setTimeout(() => {
      if (!m.isConnected) return;
      const now = $(".m-now", m), was = $(".m-was", m), up = to > from;
      m.classList.add(up ? "up" : "down"); setTimeout(() => m.classList.remove("up", "down"), 1700);
      (up ? was : now).style.width = pct(to) + "%";
      setTimeout(() => { (up ? now : was).style.width = pct(to) + "%"; }, up ? 300 : 650);
    }, delay);
  }
  /* +1 on a side of a card that's on screen: the number jumps and the gain floats off it */
  function pop(card, i, text) {
    const s = $$(".plate .s", card)[i];
    if (!s) return;
    s.animate([{ transform: "translate(-50%,-50%) scale(1)", filter: "none" }, { transform: "translate(-50%,-50%) scale(2)", filter: "drop-shadow(0 0 10px #ffcf5a)", offset: .35 }, { transform: "translate(-50%,-50%) scale(1)", filter: "none" }], { duration: 700, easing: "ease-out" });
    if (!text) return;
    const up = el("em", "c-plus", text), r = s.getBoundingClientRect();
    up.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top}px`; document.body.append(up);
    up.animate([{ opacity: 0, transform: "translate(-50%,0) scale(.6)" }, { opacity: 1, transform: "translate(-50%,-26px) scale(1.15)", offset: .3 }, { opacity: 0, transform: "translate(-50%,-64px) scale(1)" }], { duration: 1000, easing: "ease-out" }).onfinish = () => up.remove();
  }
  /* claw and shield drawn in their own colours */
  const sym = (s, size = 40) => `<u class="c-sym" role="img" aria-label="${s}" style="${mask(s)};--fc:var(--${s});width:${size}px;height:${size}px"></u>`;
  /* text of ours with the card symbols in it (the star for "on every side" and so on) */
  /* Nerve is written as its symbol, the one beside the bar at the top, wherever the word would be. NV is that symbol
     for a line of text; nerved swaps it into text that is about to become HTML; symbols does the same for a screen
     that has just been drawn, text only (titles and labels for screen readers keep the word). */
  const NV = `<span class="nv" role="img" aria-label="Nerve" title="Nerve">${icon("nerve", 16)}</span>`;
  const nerved = t => t.replace(/\bNerve\b/g, NV);
  function symbols(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found = [];
    for (let n; (n = walk.nextNode());) if (/\bNerve\b/.test(n.nodeValue) && !n.parentElement.closest(".nv, .keep, textarea, input, code")) found.push(n);
    for (const n of found) { const s = document.createElement("span"); s.innerHTML = nerved(esc(n.nodeValue)); n.replaceWith(...s.childNodes); }
  }
  const tell = t => `<span class="rich">${nerved(rich(esc(t).replace(/&lt;(Pack|Resistance|Paws|SinCorp)&gt;/g, "<$1>")))}</span>`;

  const box = () => $("#climb .panel");
  /* ONE LIVE COPY OF A RUN. A run is saved after every step, so reloading can't undo a choice. But a second tab opened
     earlier still holds the run as it was, and could play on from there: a save state, to try a shop or a duel again.
     So every save counts a step, and a tab whose copy is behind what's saved (another tab played on, started a newer run,
     or finished this one) can't save over it. It drops its copy and shows where the run really is. */
  const behind = () => {
    if (!run) return false;
    const s = store.get("climb", null);
    if (store.get("climbdone", null) === run.id && !(s && s.id === run.id)) return !run.over;     // finished elsewhere
    if (!s) return false;
    return s.id === run.id ? (s.step ?? 0) > (run.step ?? 0) : (s.born ?? 0) > (run.born ?? 0);
  };
  const stale = () => { try { sessionStorage.setItem("tw_moved", "1"); } catch {} location.reload(); };
  const save = () => { if (behind()) return stale(); run.step = (run.step ?? 0) + 1; store.set("climb", run); changed?.(); };
  const done = () => { if (run) store.set("climbdone", run.id); };
  const me = () => Climb.sigCard(run, by);
  const fight = k => k === "duel" || k === "hard" || k === "boss";
  const place = () => Climb.PLACES[Math.min(run.district, Climb.DISTRICTS - 1)];
  const boss = (p = place()) => by.get(p.boss)?.name ?? p.crowd ?? "The boss";
  const show4 = sides => sides.join(" / ");
  function show(html) {
    box().innerHTML = html; symbols(box()); $("#climb").hidden = false; $("#climb").scrollTop = 0;
    if (run && $(".c-top", box())) { move($(".c-top .c-meter", box()), seen.nerve, run.nerve); tally($(".c-top .c-coins", box()), seen.coins, run.coins, 450); }
    caught();
  }
  /* a row of far-off buildings, different for every city, as a background picture */
  function skyline(seed, [fill, tall]) {
    let s = seed * 7919 + 17, x = 0, out = "";
    const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    while (x < 400) { const w = 12 + r() * 26, h = (24 + r() * 116) * tall; out += `<rect x='${x.toFixed(0)}' y='${(160 - h).toFixed(0)}' width='${w.toFixed(0)}' height='${h.toFixed(0)}'/>`; x += w + 2; }
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 160' preserveAspectRatio='none' fill='${fill}'>${out}</svg>`)}")`;
  }
  const top = () => `<div class="c-top">${meter(seen.nerve)}${purse(seen.coins)}
    ${Number.isInteger(run.daily) ? `<span class="c-daily">${dailyName(run.daily)}</span>` : ""}<span>${esc(place().name)}${Climb.level(run).id === "normal" ? "" : " · " + Climb.level(run).name}</span><span>${run.wins} ${run.wins === 1 ? "win" : "wins"}</span><span class="c-links"><button class="c-x" data-do="close">Save and leave</button><button class="c-x warn" data-do="abandon">Abandon run</button></span></div>`;
  const small = (c, cls = "") => { const b = el("button", "c-card " + cls); b.append(bigEl(c)); b.setAttribute("aria-label", c.name); return b; };
  /* one thing you can take: a picture (the card itself, for a recruit or a mentor), a name, what it does */
  /* the round picture for something that isn't a card: a symbol, a faction's crest, two
     rings with the symbol a bond gives, or the icon for that kind of thing */
  function disc(o, size = 38) {
    const f = o.faction && FACTION[o.faction];
    const amount = o.kind === "nerve" ? o.nerve : o.kind === "train" ? (o.needs === "sides2" ? 2 : 1) : 0;
    if (amount) return `<span class="disc amt ${o.kind}"><b>+${amount}</b>${icon(KIND[o.kind], Math.round(size * .58))}</span>`;        // what you get, large: +8 and the Nerve symbol
    const inner = o.kind === "mentor" ? `${icon("mentor", size + 14)}${o.gains ? `<i class="gives">${sym(o.gains, size * .55)}</i>` : ""}` : o.symbol ? sym(o.symbol, size + 6)
      : f ? `<u class="c-sym" role="img" aria-label="${esc(o.faction)}" style="${mask(f[0])};--fc:${f[1]};width:${size + 6}px;height:${size + 6}px"></u>` : icon(ICON[`perk_${o.perk}`] ? `perk_${o.perk}` : KIND[o.kind] ?? "duel", size);
    return `<span class="disc ${o.kind === "mentor" ? "bond " + (o.gains ?? "") : o.kind === "nerve" ? "nerve" : o.symbol ?? ""}"${f ? ` style="border-color:${f[1]}"` : ""}>${inner}</span>`;
  }
  /* Your card's slots, as small marks: two for abilities, one for a bond. Filled ones are bright */
  const pips = (what = "ability", label = true) => {
    const k = what === "bond" ? +!!run.sig.bond : Climb.knows(run).length, n = what === "bond" ? 1 : Climb.ABILITIES;
    return `<span class="c-pips ${what}" role="img" aria-label="${what === "bond" ? (k ? "You have a bond: this replaces it" : "Bond slot empty") : `${k} of ${n} ability slots used`}">${label ? `<small>${what === "bond" ? "Bond" : "Abilities"}</small>` : ""}${Array.from({ length: n }, (_, i) => `<i${i < k ? ' class="on"' : ""}></i>`).join("")}</span>`;
  };
  /* A card is shown only when the card itself is what you get (a recruit). Under it, a way to read it properly. */
  function option(o, i, off = false) {
    const w = el("div", "c-optw"), b = el("button", "c-opt"), c = o.kind === "recruit" && by.get(o.key);
    b.dataset.i = i; b.disabled = off;
    const foot = o.kind === "path" ? `<span class="c-foot"><span class="c-cost" title="Taken off your card's numbers">−${o.n ?? 2} ${icon("train", 15)}</span>${pips("ability", false)}</span>` : o.kind === "mentor" ? `<span class="c-foot">${pips("bond")}</span>` : "";
    b.innerHTML = `<span class="vis">${c ? "" : disc(o)}</span><b>${esc(o.name)}</b>${o.say ? `<span class="say">${tell(o.say)}</span>` : ""}${foot}`;
    w.append(b);
    if (c) { $(".vis", b).append(bigEl(c)); const look = el("button", "c-x", "Read the card"); look.onclick = () => zoom(c); w.append(look); }
    return w;
  }
  const options = (list, off = () => false) => {
    const d = el("div", "c-opts"), tiles = list.map((o, i) => option(o, i, off(o)));
    d.style.setProperty("--n", list.length);
    // every tile the same height: one without a card keeps the room the "Read the card" button takes under the others
    if (tiles.some(w => w.children.length > 1)) for (const w of tiles) if (w.children.length === 1) { const gap = el("span", "c-x", "Read the card"); gap.style.visibility = "hidden"; gap.setAttribute("aria-hidden", "true"); w.append(gap); }
    d.append(...tiles); return d;
  };

  /* Dragging a card with a mouse, or by holding a finger on it for a moment (a quick
     swipe still scrolls the page). done(where, n) gets the data-drop it was let go over. */
  function draggable(card, done) {
    let ghost = null, timer = 0, x0 = 0, y0 = 0, live = false, moved = false;
    const zone = (x, y) => document.elementFromPoint(x, y)?.closest("[data-drop]") ?? null;
    const at = (x, y) => {
      ghost.style.transform = `translate(${x - ghost.offsetWidth / 2}px,${y - ghost.offsetHeight * .6}px) rotate(3deg)`;
      const z = zone(x, y); $$("#climb [data-drop]").forEach(e => e.classList.toggle("over", e === z));
    };
    const begin = (x, y) => {
      const r = card.getBoundingClientRect();
      live = moved = true; ghost = card.cloneNode(true); ghost.classList.add("c-ghost");
      { const from = card.querySelectorAll("canvas"); ghost.querySelectorAll("canvas").forEach((c, i) => { try { c.getContext("2d").drawImage(from[i], 0, 0); } catch { /* it goes without its picture */ } }); }        // a copied card's picture comes out blank otherwise
      ghost.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;--b:${r.width}px;--w:${r.width}px;pointer-events:none;z-index:400;margin:0;padding:0;border:0;background:none`;
      document.body.append(ghost); $("#climb").classList.add("dragging"); card.classList.add("lifted"); at(x, y);
    };
    const end = (x, y, ok) => {
      clearTimeout(timer);
      if (!live) return;
      live = false; ghost.remove(); $("#climb").classList.remove("dragging"); card.classList.remove("lifted");
      const z = ok ? zone(x, y) : null; $$("#climb [data-drop]").forEach(e => e.classList.remove("over"));
      if (z) done(z.dataset.drop, +z.dataset.n);
    };
    card.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch" || e.button) return;
      x0 = e.clientX; y0 = e.clientY; moved = false;
      const move = m => { if (!live && Math.hypot(m.clientX - x0, m.clientY - y0) > 6) begin(m.clientX, m.clientY); if (live) at(m.clientX, m.clientY); };
      const up = u => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); end(u.clientX, u.clientY, true); };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    });
    card.addEventListener("touchstart", e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; moved = false; timer = setTimeout(() => { begin(x0, y0); navigator.vibrate?.(12); }, 260); }, { passive: true });
    card.addEventListener("touchmove", e => { const t = e.touches[0]; if (live) { e.preventDefault(); at(t.clientX, t.clientY); } else if (Math.hypot(t.clientX - x0, t.clientY - y0) > 8) clearTimeout(timer); }, { passive: false });
    card.addEventListener("touchend", e => { const t = e.changedTouches[0]; end(t.clientX, t.clientY, true); });
    card.addEventListener("touchcancel", () => end(0, 0, false));
    card.addEventListener("click", e => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);      // a drag isn't also a tap
    card.addEventListener("contextmenu", e => e.preventDefault());
  }


  /* -------------------------------------------------------- the Daily Climb -- */
  /* Once a day there is a climb whose cities are the same for everyone (its seed
     comes from the date: see THE DICE in climb.js). A player gets one try at it
     a day. That is remembered in this browser under "climbdaily":
       { day, id, level, result }      result is null until that run has ended  */

  // "Daily Climb #365". Day 0 is the 1st of January 2026, so we add one.
  function dailyName(day) {
    return "Daily Climb #" + (day + 1);
  }

  // What this browser remembers about today's Daily Climb, or null if it hasn't been started.
  function dailyToday() {
    const record = store.get("climbdaily", null);
    if (record && record.day === Climb.dayNumber()) {
      return record;
    }
    return null;
  }

  // "5h 12m" until the next Daily Climb.
  function untilNextDaily() {
    const minutesLeft = Math.max(1, Math.ceil((Climb.nextDayAt() - Date.now()) / 60000));
    const hours = Math.floor(minutesLeft / 60);
    const minutes = minutesLeft % 60;
    return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
  }

  // One line saying how a finished run went: "reached Alea Panthera · 9 wins, 3 losses".
  function resultLine(result) {
    const where = result.over === "won"
      ? "climbed all three cities"
      : "reached " + (Climb.PLACES[Math.min(result.district, Climb.DISTRICTS - 1)]?.name ?? "the first city");
    const wins = `${result.wins} ${result.wins === 1 ? "win" : "wins"}`;
    const losses = `${result.losses} ${result.losses === 1 ? "loss" : "losses"}`;
    return `${where} · ${wins}, ${losses}`;
  }

  // The words under the Daily Climb button on the set-up screen.
  function dailyBlurb() {
    const record = dailyToday();
    if (!record) {
      return "The same three cities for everyone today. One try. Compare how far you got.";
    }
    const how = record.result ? "You " + resultLine(record.result) + "." : "You've used today's try.";
    return `${how} The next one starts in ${untilNextDaily()}.`;
  }

  // When a Daily Climb ends, note how it went, so the set-up screen can say so.
  function noteDailyResult() {
    const record = store.get("climbdaily", null);
    if (!record || record.id !== run.id || record.result) {
      return;
    }
    record.result = { over: run.over, district: run.district, wins: run.wins, losses: run.losses };
    store.set("climbdaily", record);
  }

  // The text a player can paste into Discord to compare results.
  function dailyShareText() {
    const result = { over: run.over, district: run.district, wins: run.wins, losses: run.losses };
    return `${dailyName(run.daily)} (${Climb.level(run).name}): ${resultLine(result)}`;
  }

  /* ---------------------------------------------------------------- your card -- */
  /* a picture of your own, made small enough to keep with the run. solid = it has no see-through background */
  async function readArt(file) {
    const url = URL.createObjectURL(file), i = new Image();
    try {
      i.src = url; await i.decode();
      const k = Math.min(1, 900 / i.naturalHeight, 700 / i.naturalWidth), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
      const x = c.getContext("2d"); x.drawImage(i, 0, 0, c.width, c.height);
      const px = x.getImageData(0, 0, c.width, c.height).data, solid = [0, c.width - 1, (c.height - 1) * c.width, c.height * c.width - 1].every(n => px[n * 4 + 3] > 250);
      let art = c.toDataURL("image/webp", .85);
      if (art.length > 500000) art = c.toDataURL("image/webp", .6);
      return { art, solid };
    } finally { URL.revokeObjectURL(url); }
  }
  function create() {
    /* the card you made last time is filled in again (name, species, picture, class): change what you like, or just start */
    const kept = store.get("climbcard", null) ?? {}; if (kept.kw === "house_edge") kept.kw = "tiebreak";
    const mine = { name: String(kept.name ?? store.get("name", "")).slice(0, 24), species: String(kept.species ?? "").slice(0, 30), cls: Climb.CLASSES.some(c => c.id === kept.cls) ? kept.cls : "Giantess", art: typeof kept.art === "string" ? kept.art : "", solid: !!kept.solid, level: Climb.LEVELS.some(l => l.id === store.get("level", "")) ? store.get("level") : "normal" };
    Object.assign(mine, (({ sides, kw, faction }) => ({ sides, kw, faction }))(Climb.opening({ cls: mine.cls, sides: kept.sides, kw: kept.kw, faction: kept.faction })));
    if (String(mine.sides) !== String(kept.sides)) mine.sides = [0, 0, 0, 0];        // nothing remembered that still adds up: every point is theirs to place        // how the card starts: its numbers and any head start, as last time if that still adds up
    show(`<h2>The Climb</h2><p>Fight your way through three mega-cities with a card of your own, and face the Matriarch of each. You start weak, with four rookies beside you. Every win makes you stronger, and every duel wears down your <span class="keep">Nerve</span> (${NV}). At 0 the run is over.</p>
      <div class="c-make"><div class="c-form">
        <label><span>Your card's name</span><input id="c-name" maxlength="24" autocomplete="off" /></label>
        <label><span>Species</span><input id="c-species" maxlength="30" autocomplete="off" placeholder="Optional" /></label>
        <div class="c-pic"><label class="go alt">Use your own picture<input id="c-art" type="file" accept="image/*" hidden /></label><button class="c-x" data-do="noart" hidden>Remove it</button></div>
        <p class="hint">The picture stays in this browser. A cut-out with a see-through background looks best.</p></div></div>
      <h3>Your class, for the whole run</h3><div class="c-classes">${Climb.CLASSES.map(c => `<button class="c-class" data-cls="${c.id}"><b>${c.id}</b><span>${esc(c.say)}</span></button>`).join("")}</div>
      <h3>Your card's numbers <small class="c-left"></small></h3><p class="hint">Each side's + and − sit on that side of the card.</p>
      <div class="c-cross c-build"><div class="c-me"></div>${SIDE.map((n, i) => `<div class="c-step s${i}" data-i="${i}"><button data-d="1" aria-label="${n} up">+</button><b aria-label="${n}"></b><button data-d="-1" aria-label="${n} down">−</button></div>`).join("")}</div>
      <h3>A head start</h3><p class="hint">Costs ${Climb.HEAD_START} of your ${Climb.POINTS} points. An ability or a faction, not both.</p><div class="c-heads"></div>
      <h3>How hard</h3><div class="c-classes c-levels">${Climb.LEVELS.map(l => `<button class="c-class" data-level="${l.id}"><b>${l.name} · ${l.nerve} Nerve</b><span>${esc(l.say)}</span></button>`).join("")}</div>
      <h3>Which climb</h3><div class="c-classes c-modes">
        <button class="c-class c-mode" data-mode="free"><b>Free climb</b><span>Cities drawn fresh for you. Play as often as you like.</span></button>
        <button class="c-class c-mode" data-mode="daily"><b>${dailyName(Climb.dayNumber())}</b><span class="c-daily-say"></span></button></div>
      <button class="go" data-do="begin">Start the climb</button><button class="go alt" data-do="close">Not now</button>${CODE("Your last reward code")}`);
    const last = store.get("claim", null);                    // from the run before, while it's still good
    if (last?.code && Date.now() - last.at < Claim.DAYS * 864e5) codeBox($(".c-code", box()), last.code);
    // Which climb: "free" or "daily". The Daily Climb can't be picked once today's try is used.
    mine.mode = "free";
    const showMode = () => {
      const used = !!dailyToday();
      if (used) {
        mine.mode = "free";
      }
      for (const button of $$(".c-mode", box())) {
        button.setAttribute("aria-pressed", button.dataset.mode === mine.mode);
        if (button.dataset.mode === "daily") {
          button.disabled = used;
        }
      }
      $(".c-daily-say", box()).textContent = dailyBlurb();
    };
    for (const button of $$(".c-mode", box())) {
      button.onclick = () => { mine.mode = button.dataset.mode; showMode(); };
    }
    const preview = () => {
      const budget = Climb.opening(mine).budget, left = budget - mine.sides.reduce((a, b) => a + b, 0);
      $(".c-me", box()).replaceChildren(bigEl(Climb.sigCard({ sig: { ...mine, name: mine.name || "Your card", sides: [...mine.sides], kws: mine.kw ? [mine.kw] : [], kw: null, faction: mine.faction, bond: null } }, by)));
      $(".c-left", box()).textContent = left ? `${left} ${left === 1 ? "point" : "points"} left to place` : "all placed"; $(".c-left", box()).classList.toggle("due", left > 0);
      $$(".c-step", box()).forEach(st => { const v = mine.sides[+st.dataset.i]; $("b", st).textContent = v; $("[data-d='-1']", st).disabled = v <= 0; $("[data-d='1']", st).disabled = left <= 0 || v >= Climb.CAP; });
      const heads = [["", "", "None", ""], ...(Climb.HEAD[mine.cls] ?? []).map(k => ["kw", k, Turf.ABILITIES[k][0], Turf.ABILITIES[k][1]]), ...Climb.FACTIONS.map(f => ["faction", f, f.replace(/^The /, ""), ""])];
      $(".c-heads", box()).innerHTML = heads.map(([kind, id, name, say]) => `<button class="c-head${kind === "faction" ? " f" : ""}" data-kind="${kind}" data-id="${esc(id)}" aria-label="${esc(id || name)}" aria-pressed="${kind === "kw" ? mine.kw === id : kind === "faction" ? mine.faction === id : !mine.kw && !mine.faction}">${kind === "faction" ? `<i>${tell(`<${name}>`)}</i><span>${esc(name)}</span>` : `<b>${esc(name)}</b><span>${tell(say)}</span>`}</button>`).join("");
      $$(".c-head", box()).forEach(b => b.onclick = () => { head(b.dataset.kind, b.dataset.id); preview(); });
      $("[data-do=begin]", box()).disabled = left !== 0;
      $$(".c-class:not(.c-mode)", box()).forEach(b => b.setAttribute("aria-pressed", b.dataset.level ? b.dataset.level === mine.level : b.dataset.cls === mine.cls));
      showMode();
      $("[data-do=noart]", box()).hidden = !mine.art;
    };
    /* a head start changes how many points there are, so the numbers start over as an even spread; so does a class whose
       abilities the chosen one isn't among */
    const head = (kind, id) => { mine.kw = kind === "kw" ? id : null; mine.faction = kind === "faction" ? id : null; mine.sides = [0, 0, 0, 0]; };
    $$(".c-step button", box()).forEach(b => b.onclick = () => { mine.sides = mine.sides.map((v, i) => i === +b.parentElement.dataset.i ? v + +b.dataset.d : v); preview(); });
    $("#c-name").value = mine.name; $("#c-species").value = mine.species;
    $("#c-name").oninput = e => { mine.name = e.target.value.trim(); preview(); };
    $("#c-species").oninput = e => { mine.species = e.target.value.trim(); preview(); };
    $$(".c-class:not(.c-mode)", box()).forEach(b => b.onclick = () => { if (b.dataset.level) { mine.level = b.dataset.level; store.set("level", mine.level); } else { mine.cls = b.dataset.cls; if (mine.kw && !Climb.HEAD[mine.cls]?.includes(mine.kw)) head("", ""); } preview(); });
    $("#c-art").onchange = async e => {
      const f = e.target.files[0]; e.target.value = "";
      if (!f) return;
      try { Object.assign(mine, await readArt(f)); preview(); } catch { toast("That picture didn't work. Try another"); }
    };
    $("[data-do=noart]", box()).onclick = () => { mine.art = ""; mine.solid = false; preview(); };
    $("[data-do=begin]", box()).onclick = () => {
      if (!mine.name) return toast("Give your card a name first");
      // the run keeps its own copy of the picture, and a browser only gives a site so much room: a very big one isn't kept twice
      store.set("climbcard", { name: mine.name, species: mine.species, cls: mine.cls, sides: mine.sides, kw: mine.kw, faction: mine.faction, ...(mine.art.length < 1.2e6 ? { art: mine.art, solid: mine.solid } : {}) });
      // A Daily Climb is started with today's day number, and today's try is marked as used.
      const isDaily = mine.mode === "daily" && !dailyToday();
      const day = Climb.dayNumber();
      run = Climb.start({ ...mine, daily: isDaily ? day : null });
      if (isDaily) {
        store.set("climbdaily", { day, id: run.id, level: run.level, result: null });
      }
      caught(); save(); draw();
    };
    preview();
  }

  /* ----------------------------------------------------------------- the city -- */
  function map() {
    const p = place(), nodes = run.map.nodes, can = new Set(Climb.choices(run).map(n => n.id)), been = new Set(run.path ?? []), high = (Climb.ROWS + 1) * STEP + 64;
    const y = n => high - 64 - n.row * STEP;                                     // street level of a stop, px from the top
    const roads = nodes.flatMap(n => n.to.map(t => { const m = nodes[t], cls = n.id === run.at ? "go" : been.has(n.id) && (been.has(m.id) || m.id === run.at) ? "was" : "";
      return `<line class="${cls}" x1="${LANE[n.lane]}" y1="${y(n)}" x2="${LANE[m.lane]}" y2="${y(m)}"/>`; })).sort((a, b) => a.includes('"go"') - b.includes('"go"')).join("");
    const stops = nodes.map(n => `<button class="c-stop ${n.kind}${n.id === run.at ? " here" : can.has(n.id) ? " can" : been.has(n.id) ? " done" : ""}" data-id="${n.id}" style="--h:${TALL[n.kind]}px;left:${LANE[n.lane]}%;top:${y(n)}px"${can.has(n.id) ? "" : " disabled"}>
      ${n.id === run.at ? '<span class="pin"><b>You</b></span>' : ""}<span class="sign">${icon(n.kind, 24)}${n.faction && FACTION[n.faction] ? `<i class="crest" style="--fc:${FACTION[n.faction][1]}"><u class="c-sym" style="${mask(FACTION[n.faction][0])}"></u></i>` : ""}</span><span class="bld"></span><span class="lab">${n.id === run.at ? "You are here" : n.kind === "boss" ? esc(boss(p)) : n.faction ? esc(n.faction.replace(/^The /, "")) + (n.kind === "hard" ? ", hard" : "") : Climb.STOPS[n.kind]}</span></button>`).join("")
      + (run.at == null ? `<span class="c-gate" style="left:${LANE[nodes[0].lane]}%;top:${y(nodes[0]) + 26}px"><span class="pin"><b>You</b></span>The city gate</span>` : "");
    show(`${top()}<div class="c-main"><div class="c-side"><div class="c-me"></div><button class="go alt" data-do="team">Your team (${run.roster.length + 1})</button><button class="go alt" data-do="dig"${run.nerve >= Climb.nerve(run) || !run.sig.sides.some(v => Number.isInteger(v) && v > 0) ? " disabled" : ""} title="Give up 1 point from a side for ${Climb.burns(run)} Nerve">Dig deep (+${Climb.burns(run)} Nerve)</button></div>
      <div class="c-city ${p.id}" style="--sky:${skyline(run.district + 1, SKY[p.id])};height:${high + 70}px" aria-label="${esc(p.name)}: the roads from where you are up to the Matriarch">
        <i class="deco"></i><div class="c-place"><b>City ${run.district + 1} of ${Climb.DISTRICTS}</b>${esc(p.name)}<small>${esc(p.say)}</small></div>
        <div class="c-grid" style="height:${high}px"><svg viewBox="0 0 100 ${high}" preserveAspectRatio="none" aria-hidden="true">${roads}</svg>${stops}</div></div></div>
      <p class="vs-status">${run.note ? esc(run.note) + " " : ""}${run.at == null ? "Your first stop is a duel." : "Follow a road to your next stop."}</p>`);
    run.note = "";
    $(".c-me", box()).append(bigEl(me()));
    ($(".c-stop.can", box()) ?? $(".c-stop.here", box()))?.scrollIntoView({ block: "center" });
    $("[data-do=team]", box()).onclick = () => team(map);
    $("[data-do=dig]", box()).onclick = dig;
    $$(".c-stop.can", box()).forEach(b => b.onclick = () => {
      const n = nodes[+b.dataset.id];
      if (fight(n.kind)) return faceoff(n);
      Climb.enter(run, n.id, cards); save(); draw();
    });
  }

  /* Who waits at a stop is decided once and kept with the run: lose, come back, and it's the same hand (a Matriarch
     doesn't change her crew between tries). Real cards are kept by name, made-up ones (thugs) whole. */
  function opponent(n) {
    const key = `${run.district}:${n.id}`; run.foes ??= {};
    for (const k of Object.keys(run.foes)) if (!k.startsWith(run.district + ":")) delete run.foes[k];        // a city left behind
    const kept = run.foes[key], back = kept && { ...kept, hand: kept.hand.map(c => typeof c === "string" ? by.get(c) : c) };
    if (back && back.hand.length === 5 && back.hand.every(Boolean)) return back;
    const f = Climb.foe(run, n.kind, cards, undefined, n.faction);
    run.foes[key] = { ...f, hand: f.hand.map(c => by.get(c.key) === c ? c.key : c) }; save();
    return f;
  }

  /* ---------------------------------------------------------------- your team -- */
  /* the hand is always four places, some of them maybe empty (null) */
  function seats(n) { const t = (run.team ?? []).map(i => i != null && i < n ? i : null); run.team = [0, 1, 2, 3].map(k => t[k] ?? null); }
  /* Your card is always in. The other four places are filled from the roster: drag cards
     between your hand and the bench, or tap them. This is also where you let cards go. */
  function team(back) {
    const s = run.sig, mate = s.bond && by.get(s.bond.with), known = Climb.knows(run);
    const bondSay = mate && ({ boost: "+1 on every side", rescue: "your card takes them back from the enemy", lead: "playing your card gives them +2" }[s.bond.kind] ?? `your ${s.bond.side} side becomes a ${s.bond.gains}`);
    const chip = (name, say) => name ? `<span class="c-chip on"><b>${esc(name)}</b>${say ? `<small>${say}</small>` : ""}</span>` : `<span class="c-chip">Empty</span>`;
    const quirks = [...new Set(run.quirks)].map(q => Climb.QUIRKS.find(y => y.id === q)).filter(Boolean), perks = run.perks.map(p => Climb.PERKS.find(y => y.id === p)).filter(Boolean);
    const about = `<div class="c-about">
        <p class="c-tags"><span class="c-tag">${esc(s.cls || "No class")}</span>${s.faction ? `<span class="c-fac">${tell(`<${s.faction.replace(/^The /, "")}>`)}${esc(s.faction)}</span>` : ""}</p>
        <h4>Abilities</h4><div class="c-chips">${Array.from({ length: Climb.ABILITIES }, (_, i) => chip(known[i] && Turf.ABILITIES[known[i]][0], known[i] && tell(Turf.ABILITIES[known[i]][1]))).join("")}</div>
        <h4>Bond</h4><div class="c-chips">${chip(mate?.name, mate && esc(bondSay))}</div>
        ${quirks.length ? `<h4>Quirks</h4><ul class="c-perks">${quirks.map(x => `<li><b>${esc(x.name)}</b> ${tell(x.say)}</li>`).join("")}</ul>` : ""}
        <h4>Perks</h4>${perks.length ? `<ul class="c-perks">${perks.map(x => `<li><b>${esc(x.name)}</b> ${tell(x.say)}</li>`).join("")}</ul>` : `<p class="c-none">None yet</p>`}</div>`;
    show(`${top()}<h2>Your team</h2><div class="c-make c-mine"><div class="c-me"></div>${about}</div>
      <h3>Your hand: your card, and four more</h3><div class="c-hand c-minis"></div>
      <h3>The bench: ${run.roster.length} of ${Climb.ROSTER} cards in your roster</h3><div class="c-cards bench c-minis" data-drop="bench"></div>
      <div class="c-letgo" data-drop="letgo">Drop a card here to let it go for good</div>
      <p class="hint">Drag a card to move it, or tap it. ${Climb.BUILD_RULE}</p>
      <button class="go" data-do="back">Done</button>`);
    $(".c-me", box()).append(bigEl(me()));
    const all = Climb.roster(run, by), line = $(".c-hand", box()), bench = $(".bench", box());
    seats(all.length);
    /* Card i into place n of the hand. Whoever was there swaps with it, or goes back to the bench.
       The rules refuse it if the hand would hold two Epics or Legendaries, and the player is told why. */
    const put = (i, n) => {
      const placed = Climb.place(run, i, n, by);
      if (!placed) {
        toast(Climb.BUILD_RULE + " Take the other one out first.", 4000);
      }
      return placed;
    };
    const drop = i => (where, n) => {
      if (where === "slot") put(i, n);
      else if (where === "bench") run.team = run.team.map(x => x === i ? null : x);
      else if (where === "letgo") return letGo(i);
      save(); lay();
    };
    const letGo = i => {
      if (run.roster.length <= 4) return toast("You need at least four cards besides your own");
      if (!confirm(`Let ${all[i].name} go? They're gone for the rest of the run.`)) return;
      const gone = Climb.dismiss(run, i, by);
      if (!gone) {
        return toast("You couldn't fill a hand without them. " + Climb.BUILD_RULE, 4500);
      }
      save(); team(back);
    };
    /* on this screen the cards are the small kind from the board: big numbers, readable at this size. Hold one to read it in full */
    const mini = (c, cls = "") => { const b = el("button", "c-card mini " + cls); b.append(cardEl(c, 0)); b.setAttribute("aria-label", c.name); b.oncontextmenu = e => { e.preventDefault(); zoom(c); }; return b; };
    const piece = (c, i, tap) => { const b = mini(c); b.onclick = tap; draggable(b, drop(i)); return b; };
    /* In the hand nothing moves but the card you moved: a place stays empty when its card leaves.
       The bench has no places of its own: it holds whoever isn't in the hand, left to right. */
    function lay() {
      const mine = mini(me(), "sig"); mine.onclick = () => zoom(me());
      line.replaceChildren(mine, ...[0, 1, 2, 3].map(n => {
        const i = run.team[n], slot = el("div", "c-slot"); slot.dataset.drop = "slot"; slot.dataset.n = n;
        if (i != null) slot.append(piece(all[i], i, () => { run.team[n] = null; save(); lay(); }));
        return slot;
      }));
      bench.replaceChildren(...all.map((c, i) => {
        if (run.team.includes(i)) return null;        // in your hand: the bench closes up, filling from the top left
        const w = el("div", "c-seat");
        const out = el("button", "c-x warn", "Let go");
        out.onclick = () => letGo(i);
        const intoHand = () => {
          const emptyPlace = run.team.indexOf(null);
          if (emptyPlace < 0) {
            return toast("Your hand is full. Take one out first");
          }
          if (put(i, emptyPlace)) {
            save(); lay();
          }
        };
        w.append(piece(c, i, intoHand), out);
        return w;
      }).filter(Boolean));
    }
    lay();
    $("[data-do=back]", box()).onclick = () => { save(); back(); };
  }

  /* -------------------------------------------- the face-off before a duel -- */
  function faceoff(n) {
    next = next?.id === n.id && next.district === run.district ? next : (Climb.enter(run, n.id, cards), { id: n.id, district: run.district, kind: n.kind, faction: n.faction ?? null, foe: opponent(n) });
    run.going = n.id;
    const all = Climb.roster(run, by), need = Math.min(4, all.length); seats(all.length); const fan = (c, i, cls = "") => { const b = small(c, cls); b.style.setProperty("--i", i); b.style.setProperty("--d", Math.abs(i - 2)); b.onclick = () => zoom(c); return b; };
    const mine = [all[run.team[0]], all[run.team[1]], me(), all[run.team[2]], all[run.team[3]]], short = need - run.team.filter(i => i != null).length;
    const handProblem = Climb.handProblem(run, by);        // null, or why this hand isn't allowed
    const led = n.kind === "boss", theirs = led ? [1, 2, 0, 3, 4].map(i => next.foe.hand[i]) : next.foe.hand;        // a boss stands in the middle of her crew
    show(`${top()}<div class="c-vs"><div class="c-crew foe${led ? " led" : ""}"><h2>${esc(next.foe.name)}</h2><p>${next.foe.title ? esc(next.foe.title) + "." : Climb.STOPS[n.kind] + "."} Tap a card to read it.</p><div class="c-fan"></div></div>
      <div class="c-mid"><span>VS</span></div>
      <div class="c-crew mine"><div class="c-fan"></div><p>${handProblem ? esc(handProblem) + " Change your team first." : short > 0 ? `You're ${short === 1 ? "a card" : `${short} cards`} short. Fill your hand first.` : "Your hand for this duel."}</p></div></div>
      ${Climb.calls(run, mine, next.foe.hand) ? `<div class="c-order" role="group" aria-label="Who plays first"><span>${Climb.has(run, "first") ? "Opening move" : "House Edge"}:</span><button data-second="0" aria-pressed="${!run.second}">You play first</button><button data-second="1" aria-pressed="${!!run.second}">They play first</button></div>` : ""}
      <button class="go" data-do="fight"${short > 0 || handProblem ? " disabled" : ""}>Fight</button><button class="go alt" data-do="team">Change your team</button><button class="go alt" data-do="back">Back to the city</button>`);
    $(".foe .c-fan", box()).append(...theirs.map((c, i) => fan(c, i, led && i === 2 ? "sig" : "")));
    $(".mine .c-fan", box()).append(...mine.map((c, i) => { if (!c) { const e = el("span", "c-card empty"); e.style.setProperty("--i", i); e.style.setProperty("--d", -Math.abs(i - 2)); return e; } const b = fan(c, i, i === 2 ? "sig" : ""); b.style.setProperty("--d", -Math.abs(i - 2)); return b; }));
    $$(".c-order button", box()).forEach(b => b.onclick = () => { run.second = b.dataset.second === "1"; save(); $$(".c-order button", box()).forEach(x => x.setAttribute("aria-pressed", x === b)); });
    $("[data-do=back]", box()).onclick = () => { run.going = null; save(); map(); };
    $("[data-do=team]", box()).onclick = () => team(() => faceoff(n));
    $("[data-do=fight]", box()).onclick = () => duel(next);
  }
  function duel({ kind, foe, faction }) {
    const her = kind === "boss" ? foe.hand.find(c => c.key === place().boss) : null;
    const face = kind === "boss" ? { kind, img: her?.face || her?.full || "", label: "Matriarch" } : faction ? { kind: "faction", faction, label: faction.replace(/^The /, "") } : kind === "hard" ? { kind, label: "Hard duel" } : { kind: "duel" };
    run.fighting = true; save(); $("#climb").hidden = true;
    const back = () => {                     // however the duel screen closes
      if (run.fighting) { run.fighting = run.left = false; Climb.quit(run); run.note = `You walked out of that one: ${Climb.QUIT_COST} Nerve.`; save(); }
      next = null; draw();
    };
    Duel.start(Climb.hand(run, by), cards, foe.play, back, {
      foe: { name: foe.name, hand: foe.hand, face }, look: foe.look, setup: Climb.setup(run, Climb.hand(run, by), foe.hand), tag: { text: `${place().name} · ${run.nerve} Nerve`, html: `${esc(place().name)} · ${run.nerve} ${NV}`, kind: "std" },
      again: () => Duel.quit(),
      after: ({ won, box: b }) => {
        const coins = run.coins, nerve = run.nerve;
        Climb.fought(run, won, Duel.state.match.score()[1], cards, undefined, Duel.state.match.takes); run.fighting = run.left = false; save();
        // what the duel cost shows here; anything won back on top of it (a boss, a perk) shows on the next screen
        const left = Math.max(0, nerve - run.last.cost), gain = run.coins - coins, tale = el("div", "c-tale", meter(nerve) + (gain ? purse(0) : ""));
        const say = run.over === "lost" ? "That was the last of your Nerve." : run.over === "won" ? "Sin’s chosen are beaten. She lets you stay." : won ? "" : "You can try that stop again, or take another road.";
        b.append(tale, ...(say ? [el("p", "vs-status", say)] : []));
        move($(".c-meter", tale), nerve, left, 900); tally($(".c-coins", tale), 0, gain, 1500, true);
        seen = { nerve: left, coins: run.coins };
        $("#again").textContent = "Continue"; $("#change").hidden = true;
      }
    });
  }

  /* -------------------------------------------------------- rewards and stops -- */
  /* a reward that needs sides picked: one for a symbol (a side that's high enough), two for training, and two to pay for an ability */
  function sides(o, done) {
    const want = o.n ?? (o.needs === "sides2" ? 2 : 1), got = [], s = run.sig.sides, pays = o.kind === "path" || o.kind === "burn", change = pays ? `−${o.cost ?? 1}` : "+1";
    const open = i => Number.isInteger(s[i]) && (o.kind === "train" ? s[i] < Climb.CAP : o.kind === "symbol" ? s[i] >= Climb.SYMBOL_AT : pays ? s[i] > 0 : true);
    const need = Math.min(want, [0, 1, 2, 3].filter(open).length);
    if (!need) return done([]);        // nothing left to pay with or to change
    show(`${top()}<h2>${esc(o.name)}</h2><p>${tell(o.say)} Pick ${["", "a side", "two sides", "three sides", "four sides"][need]}${pays ? " to pay with" : ""}.</p>
      <div class="c-cross"><div class="c-me"></div>${SIDE.map((n, i) => `<button class="c-pick p${i}" data-i="${i}"${open(i) ? "" : " disabled"}>${n}<b>${open(i) ? (o.symbol ? sym(o.symbol, 28) : change) : "–"}</b></button>`).join("")}</div>
      <button class="go" data-do="ok" disabled>Confirm</button><button class="go alt" data-do="back">Back</button>`);
    $(".c-me", box()).append(bigEl(me()));
    $$(".c-pick", box()).forEach(b => b.onclick = () => {
      const i = +b.dataset.i, at = got.indexOf(i);
      if (at >= 0) got.splice(at, 1); else { if (got.length === need) got.shift(); got.push(i); }
      $$(".c-pick", box()).forEach(x => x.setAttribute("aria-pressed", got.includes(+x.dataset.i)));
      $("[data-do=ok]", box()).disabled = got.length !== need;
    });
    $("[data-do=ok]", box()).onclick = () => {
      $$("button", box()).forEach(b => b.disabled = true);
      settled(got, o.symbol ? "" : change, () => done(got));
    };
    $("[data-do=back]", box()).onclick = o.back ?? draw;
  }
  /* An ability is paid for out of your card's numbers: so many points, from whichever sides you like, one side as often
     as it can bear. Your card on the screen shows what it would be left with. */
  function pay(o, done) {
    /* the same screen spends training points: then each tap adds one, and no side goes past the cap */
    const gain = o.kind === "train", s = run.sig.sides, paid = [0, 0, 0, 0], sum = () => paid.reduce((a, b) => a + b, 0), cap = Climb.CAP;
    const room = i => !Number.isInteger(s[i]) ? 0 : gain ? Math.max(0, cap - s[i]) : s[i];
    const need = Math.min(gain ? (o.needs === "sides2" ? 2 : 1) : o.n ?? 2, [0, 1, 2, 3].reduce((a, i) => a + room(i), 0)), pts = need === 1 ? "1 point" : `${need} points`;
    if (!need) return done([]);
    const what = gain ? "" : `<p class="c-what"><b>${esc(o.ability ?? "The ability")}</b>${tell(o.say)}</p>`;
    const price = gain ? `<p class="c-price"><span class="c-cost up">+${need} ${icon("train", 15)}</span><span>Add ${pts} to your card's numbers. Tap a side to add 1${need > 1 ? "; tap it again for another" : ""}. No side goes past ${cap}.</span></p>`
      : `<p class="c-price"><span class="c-cost">−${need} ${icon("train", 15)}</span><span>Take ${pts} off your card's numbers. Tap a side to take 1 from it; tap it again for another.</span></p>${pips()}`;
    show(`${top()}<h2>${esc(o.name)}</h2>
      <div class="c-learn">${what}${price}</div>
      <div class="c-cross"><div class="c-me"></div>${SIDE.map((n, i) => `<button class="c-pick p${i}" data-i="${i}">${n}<b></b></button>`).join("")}</div>
      <p class="hint c-left" aria-live="polite"></p>
      <button class="go" data-do="ok" disabled>Confirm</button><button class="go alt" data-do="undo">Start over</button><button class="go alt" data-do="back">Back</button>`);
    const sign = gain ? "+" : "−", paint = () => {
      const left = need - sum();
      $(".c-me", box()).replaceChildren(bigEl(Climb.sigCard({ ...run, sig: { ...run.sig, sides: s.map((v, i) => Number.isInteger(v) ? v + (gain ? paid[i] : -paid[i]) : v) } }, by)));
      $$(".c-pick", box()).forEach(b => { const i = +b.dataset.i, open = room(i) - paid[i] > 0; $("b", b).textContent = paid[i] ? `${sign}${paid[i]}` : "–"; b.disabled = !open || !left; b.setAttribute("aria-pressed", paid[i] > 0); });
      $(".c-left", box()).textContent = left ? `${left} more to ${gain ? "add" : "take"}` : gain ? "All placed" : "That covers it"; $("[data-do=ok]", box()).disabled = left > 0; $("[data-do=undo]", box()).disabled = !sum();
    };
    $$(".c-pick", box()).forEach(b => b.onclick = () => { paid[+b.dataset.i]++; paint(); });
    $("[data-do=undo]", box()).onclick = () => { paid.fill(0); paint(); };
    $("[data-do=ok]", box()).onclick = () => {
      $$("button", box()).forEach(b => b.disabled = true);
      done(paid.flatMap((k, i) => Array(k).fill(i)));
      const card = bigEl(me()); $(".c-me", box()).replaceChildren(card);
      requestAnimationFrame(() => paid.forEach((k, i) => k && pop(card, i, `${sign}${k}`)));
    };
    $("[data-do=back]", box()).onclick = o.back ?? draw;
    paint();
  }
  /* Dig deep: a point of a side for Nerve. Always there on the map, so low Nerve is a choice to make and not a sentence */
  function dig() {
    sides({ kind: "burn", name: "Dig deep", say: `Give up 1 point from a side for good, and get ${Climb.burns(run)} Nerve back. The first time in a run gives ${Climb.BURN[0]}, and each time after gives less. You're at ${run.nerve} of ${Climb.nerve(run)}.`, needs: "side", back: map },
      got => { if (Climb.burn(run, got[0])) { run.note = `You dug deep: +${Climb.burns(run)} Nerve.`; save(); } setTimeout(map, 1150); });
  }
  /* your card on this screen takes its new numbers, which jump; then the run moves on */
  function settled(list, text, change, then) {
    change();
    const card = bigEl(me()); $(".c-me", box()).replaceChildren(card);
    requestAnimationFrame(() => list.forEach(i => pop(card, i, text)));
    if (then) setTimeout(then, 1150);
  }
  /* a bond: which of the two forms on offer */
  function forms(o, done) {
    show(`${top()}<h2>${esc(o.name)}</h2><p>Which bond? It works while ${esc(by.get(o.key)?.name ?? "your partner")} is in your hand.</p><div class="c-me"></div>
      <div class="c-classes c-forms">${o.forms.map((f, i) => `<button class="c-class" data-i="${i}"><b>${esc(f.name)}</b><span>${tell(f.say)}</span></button>`).join("")}</div><button class="go alt" data-do="back">Back</button>`);
    $(".c-me", box()).append(bigEl(me()));
    $$(".c-forms .c-class", box()).forEach(b => b.onclick = () => done([+b.dataset.i]));
    $("[data-do=back]", box()).onclick = draw;
  }
  /* take something. false = it couldn't be taken, and nothing changed */
  function take(o, then) {
    if (o.kind === "recruit" && run.roster.length >= Climb.ROSTER && !run.roster.some(r => r.made)) { toast("Your roster is full. Let someone go here, then go back to take your new card", 5000); team(draw); return false; }        // straight to the team, and back to where they were: nobody should have to leave a shop to make room
    // What to tell the player about a card that just joined.
    const noteAboutRecruit = () => {
      const name = by.get(o.key)?.name ?? "A new card";
      const isInHand = run.team.some(i => run.roster[i]?.key === o.key);
      if (run.benched) {
        return `${name} joined your bench. ${Climb.BUILD_RULE}`;
      }
      if (run.swapped) {
        return `${name} took a Rookie's place${isInHand ? " in your hand" : ""}.`;
      }
      return `${name} joined your ${isInHand ? "hand" : "roster"}.`;
    };
    const got = () => {
      if (o.kind === "recruit") {
        run.note = noteAboutRecruit();
      }
      then();
    };
    if (o.needs === "form") {
      forms(o, picked => { Climb.apply(run, o, picked, by); got(); });
    } else if (o.needs) {
      const ask = o.kind === "path" || o.kind === "train" ? pay : sides;
      ask(o, picked => { Climb.apply(run, o, picked, by); setTimeout(got, 1150); });
    } else {
      Climb.apply(run, o, [], by);
      got();
    }
    return true;
  }
  const onward = () => { Climb.onward(run); save(); draw(); };
  /* a screen of things to take: your card, the choices side by side, maybe a way to skip */
  function offer(title, say, { skip = "", pick }) {
    const w = run.wait;
    show(`${top()}<h2>${title}</h2><p>${say}</p><div class="c-me"></div><div class="c-put"></div><button class="go alt" data-do="team">Your team</button>${skip ? `<button class="go alt" data-do="on">${skip}</button>` : ""}`);
    $(".c-me", box()).append(bigEl(me()));
    $(".c-put", box()).replaceWith(options(w.options));
    $$(".c-opt", box()).forEach(b => b.onclick = () => pick(w.options[+b.dataset.i]));
    $("[data-do=team]", box()).onclick = () => team(draw);
    if (skip) $("[data-do=on]", box()).onclick = onward;
  }
  /* after a win: first your card grows, then you pick a reward */
  function reward() {
    const w = run.wait, s = run.sig.sides;
    if (w.boss) {
      show(`${top()}<h2>${esc(boss())} ${place().crowd ? "are" : "is"} beaten</h2><p>${esc(place().name)} is yours to walk through. ${esc(run.sig.name)} comes out of it stronger.</p><div class="c-me"></div>
        <div class="c-gain"><p><b>${boost("+1")} on every side</b></p><p><b>+${w.boss.heal} Nerve</b>You catch your breath.</p></div><button class="go" data-do="ok">Continue</button>`);
      const card = bigEl(me()); $(".c-me", box()).append(card);
      const before = w.boss.before;
      setTimeout(() => card.isConnected && [0, 1, 2, 3].forEach(i => Number.isInteger(before[i]) && s[i] !== before[i] && pop(card, i, "+1")), 500);
      $("[data-do=ok]", box()).onclick = () => { w.boss = null; save(); draw(); };
      return;
    }
    if (w.grow) {
      show(`${top()}<h2>${esc(run.sig.name)} grows</h2><p>Winning a hard duel makes your card grow. Pick the side that gets +${w.grow.by}. No side goes past ${Climb.CAP}.</p>
        <div class="c-cross"><div class="c-me"></div>${w.grow.sides.map(i => `<button class="c-pick grow p${i}" data-i="${i}">${SIDE[i]}<b>+${Math.min(w.grow.by, Climb.CAP - s[i])}</b></button>`).join("")}</div>`);
      $(".c-me", box()).append(bigEl(me()));
      $$(".c-pick", box()).forEach(b => b.onclick = () => {
        const i = +b.dataset.i, by = w.grow.by;
        $$(".c-pick", box()).forEach(x => { x.disabled = true; x.setAttribute("aria-pressed", x === b); });
        settled([i], `+${by}`, () => { Climb.grow(run, i, by); w.grow = null; save(); }, draw);
      });
      return;
    }
    offer("Pick one", "And something to take with you.", { skip: "Take nothing", pick: o => take(o, onward) });
  }
  /* The shop: cards for sale along the top, each with its price under it, and three
     things on the counter below. One card is marked down. What's bought leaves a gap. */
  function shop() {
    const w = run.wait;
    const good = (o, i) => {
      const g = el("div", "c-good " + (o.shelf === "card" ? "g-top" : "g-low") + (o.sold ? " sold" : "")), c = o.key && by.get(o.key), poor = run.coins < o.cost;
      if (o.sold) { g.innerHTML = '<span class="stamp">Sold</span>'; return g; }
      g.innerHTML = `${o.was ? '<span class="sale">Sale</span>' : ""}<button class="it" aria-label="${esc(o.name)}">${c ? "" : disc(o, 34)}</button>
        ${c ? "" : `<b>${esc(o.name)}</b><span class="say">${tell(o.say)}</span>`}<button class="tag${poor ? " poor" : ""}"${poor ? " disabled" : ""}>${icon("coin", 18)}${o.was ? `<s>${o.was}</s>` : ""}<b>${o.cost}</b></button>`;
      if (c) { $(".it", g).append(bigEl(c)); $(".it", g).onclick = () => zoom(c); } else $(".it", g).onclick = () => $(".tag", g).click();
      $(".tag", g).onclick = () => { if (run.coins >= o.cost) take(o, () => { if (Climb.buy(run, o)) o.sold = true; run.note = ""; save(); draw(); }); };
      return g;
    };
    show(`${top()}<div class="c-shop"><div class="c-awning"><h2>The shop</h2><p>Tap a card to read it. Tap a price to buy.</p></div>
      <div class="c-rug"><div class="c-shelf s-top"></div><div class="c-shelf s-low"></div></div></div><button class="go alt" data-do="team">Your team</button><button class="go" data-do="on">Leave the shop</button>`);
    const all = w.options.map((o, i) => [o, good(o, i)]);
    $(".c-shelf.s-top", box()).append(...all.filter(([o]) => o.shelf === "card").map(x => x[1]));
    $(".c-shelf.s-low", box()).append(...all.filter(([o]) => o.shelf !== "card").map(x => x[1]));
    $("[data-do=on]", box()).onclick = onward;
    $("[data-do=team]", box()).onclick = () => team(draw);
  }

  /* ------------------------------------------------------------------ the end -- */
  /* the run in numbers, for the end screen: how rough it was, and what your card ended up with */
  function summary() {
    const st = Climb.tally(run), s = run.sig, n = (v, one, many) => `${v} ${v === 1 ? one : many ?? one + "s"}`;
    const tries = Object.entries(st.tries).sort((a, b) => b[1] - a[1])[0], stop = tries && tries[1] > 1 ? (([d, , k]) => `${Climb.STOPS[k] ?? "A duel"} in ${Climb.PLACES[d]?.name ?? "a city"}`)(tries[0].split(":")) : "";
    const mate = s.bond && by.get(s.bond.with), perks = run.perks.map(p => Climb.PERKS.find(x => x.id === p)?.name).filter(Boolean), abilities = Climb.knows(run).map(k => Turf.ABILITIES[k][0]);
    const rows = [
      ["Difficulty", Climb.level(run).name],
      ["Duels", `${n(run.wins, "win")}, ${n(run.losses, "loss", "losses")}${st.quits ? ` (${n(st.quits, "walked out", "walked out")})` : ""}`],
      ["Cards captured", `${st.taken} taken, ${st.lost} lost`],
      ...(st.clean ? [["Flawless wins", `${st.clean} (you ended holding every card)`]] : []),
      ["Nerve", `${st.nerveLost} lost, ${st.nerveBack} won back`],
      ["Dig deep", run.digs ? `${n(run.digs, "point")} given up for ${st.dugNerve} Nerve` : "never"],
      ...(stop ? [["Toughest stop", `${stop}: ${tries[1]} tries`]] : []),
      ["Coins", `${st.coins} earned, ${st.spent} spent`],
      ["Stops", ["shop", "rest"].map(k => n(st.stops[k] ?? 0, Climb.STOPS[k].toLowerCase())).join(", ")],
      ["Team", `${n(run.roster.length, "card")} besides your own`],
      ["Abilities", abilities.join(" and ") || "none"],
      ["Bond", mate ? mate.name : "none"],
      ["Perks", perks.join(", ") || "none"],
      ["Faction", s.faction ?? "none"]];
    return `<h3 class="c-sum-h">Your run</h3><dl class="c-sum">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  }
  function over() {
    const won = run.over === "won", c = me(), s = run.sig;
    const line = `${won ? "Climbed all three cities" : `Reached ${place().name}`} · ${run.wins} ${run.wins === 1 ? "win" : "wins"}, ${run.losses} ${run.losses === 1 ? "loss" : "losses"}`;
    const isDaily = Number.isInteger(run.daily);
    if (isDaily) {
      noteDailyResult();
    }
    const dailyBox = isDaily ? `<div class="c-share"><b>${dailyName(run.daily)}</b><span>Everyone climbed these same cities today. Paste your result in Discord to compare.</span><button class="go alt" data-do="share">Copy result</button></div>` : "";
    show(`<h2>${won ? "The cities are yours" : "The climb ends here"}</h2><p>${esc(line)}</p>${dailyBox}<div class="c-me final"></div><p hidden>Right-click the card (or hold your finger on it) to copy or save it.</p>
      <h3 class="c-sum-h">${won ? "The team that did it" : "Your team"}</h3><div class="c-crew"></div>
      ${CODE("Reward code")}${summary()}
      <div><button class="go" data-do="new">New run</button><button class="go alt" data-do="close">Close</button></div>`);
    const frame = $(".c-me", box()), card = bigEl(c); frame.append(card);
    // the four who fought beside it, smaller: the card of your own stays the one the eye goes to. Tap one to read it
    for (const mate of Climb.hand(run, by).filter(x => x.key !== c.key)) { const e = bigEl(mate); e.onclick = () => zoom(mate); $(".c-crew", box()).append(e); }
    // the card as a real picture, so it can be copied or saved the usual way. Until it's drawn (or if that fails) the card itself shows
    setTimeout(() => CardPicture.make(c, c.sides, "").then(({ blob }) => {
      if (!frame.isConnected) return;
      const img = el("img"); img.alt = `${s.name}, ${show4(s.sides)}`; img.src = URL.createObjectURL(blob);
      img.onload = () => { if (!frame.isConnected) return; frame.replaceChildren(img); const tip = frame.nextElementSibling; if (tip) tip.hidden = false; };
    }).catch(x => console.error(x)), 400);
    $("[data-do=new]", box()).onclick = fresh;
    const shareButton = $("[data-do=share]", box());
    if (shareButton) {
      shareButton.onclick = () => {
        const text = dailyShareText();
        navigator.clipboard.writeText(text)
          .then(() => { shareButton.textContent = "Copied"; setTimeout(() => { if (shareButton.isConnected) shareButton.textContent = "Copy result"; }, 1600); })
          .catch(() => prompt("Copy this:", text));
      };
    }
    /* A reward code for Sini, once a city has fallen: which city you got through, and how many duels you won. It's made once
       and kept with the run, so looking again shows the same code. */
    const cities = won ? Climb.DISTRICTS : run.district, slot = $(".c-code", box());
    const seen = mine => { mine.seen = true; if (run === mine) save(); };        // from here on a reload starts fresh (see open)
    if (cities === 0) seen(run);
    if (cities > 0 && run.claim) { codeBox(slot, run.claim); seen(run); }
    // the reward code carries what it's worth, which depends on the level (LEVELS in climb.js)
    else if (cities > 0) { const mine = run; Claim.make("climb", cities, Climb.level(run).pays[cities - 1], mine.id).then(code => { mine.claim = code; store.set("claim", { code, at: Date.now() }); seen(mine); if (run === mine) save(); codeBox(slot, code); }).catch(x => console.error(x)); }
  }
  /* Fill a reward code box and show it. The last code is also kept on its own for as long as it's good, so it can still be
     copied from the first screen after the finished run is gone. */
  function codeBox(slot, code) {
    if (!slot?.isConnected) return;
    $("code", slot).textContent = code; slot.hidden = false;
    const b = $("[data-do=code]", slot);
    b.onclick = () => navigator.clipboard.writeText(code).then(() => { b.textContent = "Copied"; setTimeout(() => { if (b.isConnected) b.textContent = "Copy"; }, 1600); }).catch(() => prompt("Copy this:", code));
  }
  const CODE = title => `<div class="c-code" hidden><b>${title}</b><code></code><button class="go alt" data-do="code">Copy</button><p>Give this to Sini in Discord: type <b>/credits</b> and paste it into <b>redeem</b>. It works once, and for ${Claim.DAYS} days.</p></div>`;
  const fresh = () => { done(); run = null; next = null; store.set("climb", null); changed?.(); create(); };

  function draw() {
    if (!run) return create();
    const k = run.over ? "over" : run.wait?.kind;
    if (k === "over") over();
    else if (k === "reward") reward();
    else if (k === "shop") shop();
    else if (k === "rest") offer("A quiet corner", "Somewhere to sit down for a minute. Take one.", { pick: o => take(o, onward) });
    else map();
  }
  const kept = () => {
    const r = store.get("climb", null); if (!(r && r.v === 2 && r.sig && Array.isArray(r.map?.nodes))) return null;
    if (!Number.isInteger(r.id)) { r.id = Claim.newRun(); store.set("climb", r); }
    if (!Number.isInteger(r.seed)) { r.seed = Claim.newRun(); store.set("climb", r); }        // a run from before runs had seeds: it gets one now, kept at once        // a run from before runs had a number: it gets one now, kept at once
    const now = k => k === "house_edge" ? "tiebreak" : k;        // the tie ability's old name, on a run from before it was renamed
    if (r.sig.kws) r.sig.kws = r.sig.kws.map(now); if (r.sig.kw) r.sig.kw = now(r.sig.kw);
    return r;
  };
  function open() {
    run = kept();
    if (run && Climb.tidyHand(run, by)) {
      // Saved before the build rule was enforced here: a second Epic or Legendary has gone back to the bench.
      run.note = Climb.BUILD_RULE + " One has gone back to your bench.";
      store.set("climb", run);
    }
    if (run) {                               // a run saved under older rules
      run.level ??= "normal"; run.nerve = Math.min(run.nerve, Climb.nerve(run));
      if (run.wait?.options) run.wait.options = run.wait.options.filter(o => o.kind !== "drill");
      if (run.wait?.kind === "event") { run.wait = null; run.going = null; }
      for (const n of run.map.nodes) if (n.kind === "event") n.kind = "rest";
      run.perks = run.perks.filter(p => Climb.PERKS.some(x => x.id === p));
    }
    caught();
    /* A finished run isn't one to come back to, once its end screen has been shown and its reward code made. Until then it's
       kept: the page can close between the last duel and that screen (a refresh, a phone clearing the tab), and the code is
       made there. Dropping the run at that point lost the code and the summary with it. */
    if (run?.over && run.seen) { done(); run = null; store.set("climb", null); changed?.(); }
    else if (run?.over) run.wait = { kind: "over" };
    if (run?.fighting) {                     // the page closed in the middle of a duel (a reload, a phone clearing the tab)
      run.fighting = false;
      if (run.left) { Climb.quit(run); run.note = `You left in the middle of a duel again: ${Climb.QUIT_COST} Nerve.`; }
      else { run.left = true; run.note = "You left in the middle of a duel. This once it costs nothing: the duel starts over."; }      // once a duel, so a crash isn't a loss but reloading isn't a way out
      save();
    }
    draw();
  }
  /* for the Play tab: is there a run to pick up? */
  function status() {
    const r = kept();
    return r && !r.over ? `${Number.isInteger(r.daily) ? dailyName(r.daily) + ": " : ""}${Climb.PLACES[r.district]?.name ?? ""}, ${r.nerve} Nerve, ${r.wins} ${r.wins === 1 ? "win" : "wins"}. Picks up where you left off.` : "";
  }
  function init(o) {
    ({ cards, toast, store, builder, changed } = o);
    try { if (sessionStorage.getItem("tw_moved")) { sessionStorage.removeItem("tw_moved"); setTimeout(() => toast("This climb was played on in another tab. Continue it to see where it is now.", 6000), 400); } } catch {}
    addEventListener("storage", e => { if ((e.key === "tw_climb" || e.key === "tw_climbdone") && behind()) stale(); });    // the other tab just played on
    by = new Map(cards.map(c => [c.key, c]));
    $("#climb").addEventListener("click", e => {
      if (e.target.closest("[data-do=close]")) $("#climb").hidden = true;
      else if (e.target.closest("[data-do=abandon]") && confirm("Abandon this run? Your card and everything you've gathered are gone, and you start again from nothing.")) fresh();
    });
    return { open, status };
  }
  return { init, get run() { return run; } };
})();
