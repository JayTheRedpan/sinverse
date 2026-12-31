/* The Turf War page: looking through the cards, making builds, and starting a duel.
   Builds and "which cards are mine" stay in this browser. */
(async () => {
  const store = {
    get(k, or) { try { return JSON.parse(localStorage.getItem("tw_" + k)) ?? or; } catch { return or; } },
    set(k, v) { try { localStorage.setItem("tw_" + k, JSON.stringify(v)); } catch { /* private window: it just won't be remembered */ } }
  };
  const toast = (t, ms = 3200) => { const e = $(".tw-toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), ms); };
  const and = a => a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`;

  let cards;
  let odds = null;
  try { cards = await CardData.load(); odds = await CardData.drops(); }
  catch (e) {
    console.error(e);
    $("#cards-tab").innerHTML = '<p class="empty">The cards didn\'t load. Try again in a minute.</p>';
    return;
  }
  const copy = async (t, said) => {
    try { await navigator.clipboard.writeText(t); toast(said); }
    catch { prompt("Copy this:", t); }
  };
  /* cards = the real ones. mine = the ones you made and saved in the card builder. They can
     go in builds and be played here, but Sini and the build codes only know the real ones. */
  const keys = cards.map(c => c.key), real = new Set(keys);
  const builder = Builder.init({ cards, toast, copy, store, play: h => begin(h, madeName(), true), changed: () => mineChanged() });
  let mine = builder.saved(), by = new Map([...cards, ...mine].map(c => [c.key, c]));
  const everything = () => [...cards, ...mine];
  let own = store.get("own", null), builds = store.get("builds", []), use = store.get("use", 0);
  builds = builds.filter(b => b && Array.isArray(b.hand)).map(b => ({ name: String(b.name || "My build"), hand: b.hand.filter(k => by.has(k)), sini: !!b.sini }));
  if (!builds.length) builds = [{ name: "My build", hand: [] }];
  if (!builds[use]) use = 0;
  const hand = () => builds[use].hand.map(k => by.get(k));
  const view = () => own ? $("#f-mine").value : "all";     // every card, only mine, or missing
  const save = () => { store.set("builds", builds); store.set("use", use); };
  const legal = list => list.reduce((h, k) => by.has(k) && by.get(k).plays && Turf.fits(by.get(k), h) ? [...h, by.get(k)] : h, []).map(c => c.key);

  /* Sini lends faction cards only to people whose own cards don't make a team of five */
  const isTop = c => c.rarity === "Epic" || c.rarity === "Legendary";
  const copies = c => Math.min(own?.[c.key] || 0, c.key.startsWith("custom:") ? 2 : 1);
  const lends = () => {
    const mine = cards.filter(c => c.plays && copies(c));
    return Math.min(1, mine.filter(isTop).length) + mine.filter(c => !isTop(c)).reduce((n, c) => n + copies(c), 0) < Turf.HAND;
  };

  /* ---------------------------------------------------- links from Sini and friends */
  function load(mine) {
    own = mine.own; store.set("own", own);
    const matched = new Set();
    for (const b of mine.builds) {        // the same name is the same build, newer, unless it was changed here
      let to = builds.find(x => x.name === b.name && !matched.has(x) && (x.sini || !x.hand.length || x.hand.join() === legal(b.hand).join()));
      if (!to) builds.push(to = { name: b.name });
      to.hand = legal(b.hand); to.sini = true; matched.add(to);
    }
    builds = builds.filter((b, i) => b.hand.length || i === 0 || b.name !== "My build");
    if (!builds[0].hand.length && builds.length > 1) builds.shift();
    use = 0;
    const n = Object.keys(own).length;
    toast(`Loaded from Sini: ${n} card${n === 1 ? "" : "s"}` + (mine.builds.length ? ` and ${mine.builds.length} build${mine.builds.length === 1 ? "" : "s"}` : ""), 4500);
    $("#f-mine").value = n ? "mine" : "all"; store.set("view", $("#f-mine").value); save();
  }
  function arrive() {
    let link = location.hash;
    try { link = sessionStorage.getItem("tw_link") || link; sessionStorage.removeItem("tw_link"); } catch { /* fine */ }
    const mine = Codes.readLink(link, keys), shared = new URLSearchParams(location.search).get("build");
    if (mine) load(mine);
    if (shared) {
      const { hand: h, lost } = Codes.readBuild(shared, keys), good = legal(h), title = Codes.readName(location.search) || "Shared build";
      if (good.length) {
        const same = builds.findIndex(b => b.hand.join() === good.join());
        if (same >= 0) use = same; else if (builds.length === 1 && !builds[0].hand.length) builds[0] = { name: title, hand: good };
        else { builds.push({ name: title, hand: good }); use = builds.length - 1; }
        toast(`${title} added` + (lost.length ? `. I don't know ${and(lost)}` : ""), 4500);
      } else toast("That build link doesn't have any cards I know");
    }
    if (mine || shared) { history.replaceState(null, "", location.pathname); save(); }
    return !!(mine || shared);
  }

  /* ---------------------------------------------------------------- the card grid */
  const has = {
    "": "Any ability", ...Object.fromEntries(Object.entries(Turf.ABILITIES).filter(([k]) => !["property", "everybody"].includes(k)).map(([k, v]) => [k, v[0]])),
    claw: "Claw", shield: "Shield", bond: "Bond", toy: "Toy", none: "No ability"
  };
  const opt = (v, t) => `<option value="${v}">${t}</option>`;
  $("#f-rarity").innerHTML = opt("", "Any rarity") + RARITIES.map(r => opt(r, r)).join("");
  $("#f-group").innerHTML = opt("", "Any faction") + Object.keys(FACTION).map(f => opt(f, f)).join("") + opt("none", "No faction");
  $("#f-has").innerHTML = Object.entries(has).map(([k, v]) => opt(k, v)).join("");
  const words = new Map(), text = c => words.get(c) ?? words.set(c, [c.name, c.species, c.role, c.rarity, ...c.factions, ...c.kind, ...c.text.flat(), c.custom ? "custom" : ""].join(" ").toLowerCase()).get(c);
  const onlyMade = () => $("#f-made").getAttribute("aria-pressed") === "true";
  function wanted(c) {
    const h = $("#f-has").value, g = $("#f-group").value;
    return $("#f-text").value.toLowerCase().split(/\s+/).every(w => text(c).includes(w)) && (!onlyMade() || c.custom) &&
      (!$("#f-rarity").value || c.rarity === $("#f-rarity").value) &&
      (!g || (g === "none" ? !c.factions.some(f => FACTION[f]) : c.factions.includes(g))) &&
      (!h || (h === "none" ? !c.text.length : h === "bond" ? c.bond : h === "toy" ? c.toy : c.kws.includes(h) || c.sides.includes(h) || c.bond?.gains === h)) &&
      (c.custom ? view() !== "missing" : view() === "all" || !!own[c.key] === (view() === "mine"));
  }
  const rank = c => RARITIES.indexOf(c.rarity), name = (a, b) => a.name.localeCompare(b.name);
  const why = c => {
    const h = hand();
    if (!c.plays) return "This card isn't in Turf War yet";
    if (h.length >= Turf.HAND) return "This build has five cards. Take one out first";
    if (Turf.fits(c, h)) return "";
    if (h.filter(x => x.key === c.key).length) return c.key.startsWith("custom:") ? "You already have two of these" : "Already in this build";
    return "One Epic or Legendary at most";
  };
  const cells = new Map();
  let listed = [];                          // the cards the Database is showing now
  /* Sini's drops: the rarity is rolled first, then any card of that rarity. 1 in how many drops is this card? */
  function oneIn(c, finish = null) {
    if (!odds || c.custom) return 0;
    const here = new Set(cards.map(x => x.rarity)), whole = [...here].reduce((n, r) => n + (+odds.rarity[r] || 0), 0), share = +odds.rarity[c.rarity] || 0;
    // finish = null: any version. "" = the regular one, which is what's left after the special ones
    const special = Object.entries(odds.finish).filter(([k]) => FINISH[k]).reduce((n, [, v]) => n + (+v || 0), 0);
    const part = finish === null ? 1 : finish === "" ? Math.max(0, 100 - special) / 100 : (+odds.finish[finish] || 0) / 100;
    return whole && share && part ? Math.round(whole / share * cards.filter(x => x.rarity === c.rarity).length / part) : 0;
  }
  /* this card in this version, and any card of its rarity in this version: a rarity with few cards in it gives each of them a bigger share */
  const rarely = (c, finish) => {
    const n = oneIn(c, finish), same = cards.filter(x => x.rarity === c.rarity).length, v = finish ? finishName(c, finish) + " " : "";
    // two facts, one to a row: this very card, and any card of its rarity in this version
    const row = (what, odds) => `<span><i>${esc(what)}</i><b>1 in ${odds.toLocaleString("en-US")}</b></span>`;
    return n ? `<small>Chance in one of Sini’s drops</small>${row(v + c.name, n)}${same > 1 ? row(`Any ${v}${c.rarity}`, Math.round(n / same)) : ""}` : "";
  };
  function cell(c) {
    const e = el("div", "cell"), open = el("button", "open"), does = el("div", "does");
    open.setAttribute("aria-label", `${c.name}, ${c.rarity}`); open.append(bigEl(c)); open.onclick = () => look(c); carry(open, c);
    const what = abilities(c);
    does.innerHTML = `<span>${what || (c.bond ? "" : "<small>No ability</small>")}${c.bond ? `<small>Bond with ${esc(c.bond.name)}</small>` : ""}</span>`;
    const plus = el("button", "b plus", "+"); plus.onclick = () => add(c);
    does.append(plus); e.append(open, does);
    if (c.custom) e.append(el("span", "made", "Custom"));
    return e;
  }
  function grid() {
    const sort = $("#f-sort").value, h = hand();
    let list = everything().filter(wanted);
    if (sort === "helps") { const w = new Map(list.map(c => [c, Turf.fits(c, h) && c.plays ? Turf.worth([...h, c]) : -1])); list.sort((a, b) => w.get(b) - w.get(a) || name(a, b)); }
    else list.sort(sort === "name" ? name : (a, b) => rank(a) - rank(b) || name(a, b));
    listed = list;
    const box = $(".grid");
    box.replaceChildren(...list.map(c => { if (!cells.has(c)) cells.set(c, cell(c)); return cells.get(c); }));
    if (!list.length) box.innerHTML = '<p class="empty" style="grid-column:1/-1">No cards match that.</p>';
    const have = own ? cards.filter(c => own[c.key]).length : 0;
    $(".count").textContent = `${list.length} of ${cards.length + mine.length} cards` + (own ? `. You have ${have}.` : "") + (mine.length ? ` ${mine.length} custom.` : "");
    if (odds && !$(".drops")) {              // how often Sini drops what: two small tables, closed until asked for
      const whole = Object.values(odds.rarity).reduce((n, v) => n + (+v || 0), 0), show = v => `${+(+v).toFixed(1)}%`;
      const rows = (t, of, name) => Object.entries(t).filter(([, v]) => +v > 0).map(([k, v]) => `<tr><th>${esc(name(k))}</th><td><i style="width:${Math.max(2, v / of * 100)}%"></i></td><td>${show(v / of * 100)}</td></tr>`).join("");
      const fin = Object.fromEntries(Object.entries(odds.finish).filter(([k]) => FINISH[k])), special = Object.values(fin).reduce((n, v) => n + (+v || 0), 0);
      const d = el("details", "drops", `<summary>Drop Rates</summary><div><table aria-label="Rarity"><caption>Rarity</caption>${rows(odds.rarity, whole, k => k)}</table>
        <table aria-label="Version"><caption>Version of the card</caption>${rows({ "": Math.max(0, 100 - special), ...fin }, 100, k => k === "giant" ? "Giant, or Micro on a Toy" : FINISH[k])}</table></div><p>Open a card to see how rare it is in each version.</p>`);
      d.open = true; $(".count").after(d);
    }
    marks();
  }
  function marks() {
    for (const [c, e] of cells) {
      const no = why(c), plus = $(".plus", e), n = own?.[c.key] || 0;
      plus.disabled = !!no; plus.title = no || "Add to this build"; plus.setAttribute("aria-label", `Add ${c.name} to this build`);
      $(".own", e)?.remove();
      if (n > 1) e.append(el("span", "own", `×${n}`));
    }
  }
  look.finish = "";                       // stays the same from card to card
  function look(c, sides) {
    const acts = el("div", "acts"), inIt = builds[use].hand.lastIndexOf(c.key), no = why(c);
    const b = (t, f, off) => { const x = el("button", "b", t); x.onclick = f; x.disabled = !!off; acts.append(x); return x; };
    if (inIt >= 0) b("Take out of build", () => { closeZoom(); out(inIt); });
    if (!no) b("Add to build", () => { closeZoom(); add(c); }).classList.add("main");
    if (c.bond && by.has(c.bond.with)) b(`See ${esc(c.bond.name)}`, () => look(by.get(c.bond.with)));
    if (c.custom) b("Change it", () => { closeZoom(); builder.edit(c.key); tab("builder-tab"); scrollTo({ top: 0 }); });
    if (c.wiki) { const a = el("a", "b", "Wiki page"); a.href = `../../wiki/?character=${encodeURIComponent(c.key)}`; acts.append(a); }
    b("Close", () => closeZoom());
    const looks = el("div", "looks");
    looks.setAttribute("role", "group"); looks.setAttribute("aria-label", "Version of the card");
    for (const [k, t] of Object.entries(FINISH)) {
      const x = el("button", "", k ? finishName(c, k) : t);
      x.setAttribute("aria-pressed", k === look.finish);
      x.onclick = () => {
        look.finish = k; const next = bigEl(c, sides, k); $("#zoom .big").replaceWith(next); CardPicture.over(next, c, sides, k);
        $$("button", looks).forEach(y => y.setAttribute("aria-pressed", y === x));
        rare.innerHTML = rarely(c, k);
      };
      looks.append(x);
    }
    const rare = el("div", "rare"); rare.innerHTML = rarely(c, look.finish ?? "");        // how rare this version of it is
    const under = el("div", "under"); under.append(looks, ...(rare.textContent ? [rare] : []), acts);
    zoom(c, sides, under, look.finish);
  }

  /* ------------------------------------------------------------------- the build */
  function add(c) {
    if (why(c)) return toast(why(c));
    builds[use].hand.push(c.key); edited();
    toast(`${c.name} added, ${builds[use].hand.length} of ${Turf.HAND}`, 1500);
  }
  /* put a card on a slot: into the build, or in place of the card that's there */
  function drop(c, i) {
    const h = builds[use].hand;
    if (i === null || !why(c) || i >= h.length) return add(c);
    const rest = hand().filter((_, j) => j !== i);
    if (!c.plays || !Turf.fits(c, rest)) return toast(why(c));
    const old = by.get(h[i]).name; h[i] = c.key; edited(); toast(`${c.name} in, ${old} out`, 1800);
  }
  /* Dragging a card into the build. A finger holds the card for a moment first, so
     scrolling still works. On a phone the build is the bar at the bottom. */
  function carry(e, c) {
    e.draggable = false;
    e.addEventListener("dragstart", x => x.preventDefault());
    e.addEventListener("contextmenu", x => { if (carry.touch) x.preventDefault(); });
    e.addEventListener("pointerdown", p => {
      if (p.button || carry.on) return;
      const touch = carry.touch = p.pointerType === "touch", x0 = p.clientX, y0 = p.clientY, pic = $("#carry"), id = p.pointerId;
      let on = false, x = x0, y = y0, spot = null, roll = 0;
      const box = () => getComputedStyle($(".tray")).display === "none" || $(".desk").classList.contains("up") ? $(".desk") : $(".tray");
      const lift = () => {
        on = carry.on = true; getSelection()?.removeAllRanges();
        pic.replaceChildren(cardEl(c, "")); pic.classList.add("on"); document.body.classList.add("carrying");
        if (touch) navigator.vibrate?.(12);
        show(); roll = requestAnimationFrame(edge);
      };
      const show = () => {
        pic.style.transform = `translate(${x}px,${y - (touch ? 46 : 0)}px) translate(-50%,-50%) rotate(-3deg)`;
        const b = box(), r = b.getBoundingClientRect(), over = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        const slots = $$(b.classList.contains("tray") ? ".tray .minis > *" : ".slots > *");
        const i = over ? slots.findIndex(s => { const q = s.getBoundingClientRect(); return x >= q.left && x <= q.right && y >= q.top && y <= q.bottom; }) : -1;
        spot = over ? { i: i < 0 ? null : i } : null;
        b.classList.toggle("over", over); slots.forEach((s, j) => s.classList.toggle("aim", j === i));
      };
      // near the top or bottom edge the page scrolls along
      const edge = () => { if (!on) return; if (!spot) { const v = y < 90 ? -9 : y > innerHeight - 40 && box() !== $(".tray") ? 9 : 0; if (v) scrollBy({ top: v, behavior: "instant" }); } roll = requestAnimationFrame(edge); };
      const timer = touch ? setTimeout(lift, 280) : 0;
      const move = m => {
        if (m.pointerId !== id) return;
        x = m.clientX; y = m.clientY;
        if (!on) { if (Math.hypot(x - x0, y - y0) > 7) touch ? end() : lift(); return; }
        show();
      };
      const still = t => { if (on) t.preventDefault(); };          // no scrolling while a card is held
      const end = u => {
        if (u && u.pointerId !== id) return;
        clearTimeout(timer); cancelAnimationFrame(roll);
        removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); removeEventListener("blur", quit); e.removeEventListener("touchmove", still);
        if (!on) return;
        on = carry.on = false; pic.classList.remove("on"); pic.replaceChildren(); document.body.classList.remove("carrying");
        $$(".over, .aim").forEach(s => s.classList.remove("over", "aim"));
        const no = k => { k.preventDefault(); k.stopPropagation(); };          // letting go isn't a click
        addEventListener("click", no, { capture: true, once: true }); setTimeout(() => removeEventListener("click", no, true), 60);
        if (u?.type === "pointerup" && spot) drop(c, spot.i);
      };
      const quit = () => end();
      addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end); addEventListener("blur", quit); e.addEventListener("touchmove", still, { passive: false });
    });
  }
  function out(i) { builds[use].hand.splice(i, 1); edited(); }
  function edited() { delete builds[use].sini; changed(); }      // yours now: Sini's next link won't replace it
  function changed() { save(); desk(); $("#f-sort").value === "helps" ? grid() : marks(); }
  function desk() {
    const h = Turf.bring(hand()), b = builds[use], left = Turf.HAND - h.length;
    $("#pick").innerHTML = builds.map((x, i) => `<option value="${i}"${i === use ? " selected" : ""}>${esc(x.name)} (${x.hand.length})</option>`).join("");
    if (document.activeElement !== $("#title")) $("#title").value = b.name;
    $(".slots").replaceChildren(...h.map((c, i) => {
      const s = el("div", "slot"), see = el("button", "look"), x = el("button", "b out", "✕");
      see.append(cardEl(c, "")); see.onclick = () => look(c, c.sides); see.setAttribute("aria-label", c.name);
      x.setAttribute("aria-label", `Take out ${c.name}`); x.onclick = () => out(i);
      s.append(see, x); return s;
    }), ...Array.from({ length: left }, () => el("div", "slot none", "Empty")));
    const lines = [];
    h.forEach(c => {
      if (c.bond) lines.push([c.bonded, `${esc(c.name)} ${c.bonded ? "is bonded with" : "has a bond with"} ${esc(c.bond.name)}`]);
      if (c.kws.includes("iron_grip")) { const n = h.filter(o => o.factions.includes("SinCorp")).length + h.some(o => o.kws.includes("company_line")); lines.push([n >= 3, n >= 3 ? `${esc(c.name)} can close a line of <SinCorp> cards` : `${esc(c.name)} wants three <SinCorp> cards in the build for a line`]); }
      if (c.kws.includes("pack_hunt")) {
        const n = c.sides.reduce((m, v, i) => Math.max(m, Turf.symbol(v) || Turf.symbol(c.base[i]) ? 0 : v - c.base[i]), 0);
        lines.push([n > 0, n > 0 ? `${esc(c.name)} gets +${n} on every side` : `${esc(c.name)} wants other <Pack> cards`]);
      }
    });
    h.forEach(c => { if (c.kws.includes("huntress")) { const ok = h.some(o => o !== c && o.factions.includes("The Paws")); lines.push([ok, ok ? `${esc(c.name)} can flank with your other <Paws> cards` : `${esc(c.name)} wants another <Paws> card to flank with`]); } });
    const toys = h.filter(c => c.toy).length, epic = k => h.find(c => c.kws.includes(k));
    let e;
    if (e = epic("blueprint")) { const n = h.filter(c => c.sylph && c !== e).length; lines.push([n > 0, n ? `${n === 1 ? "A [Sylph] gets" : `${n} [Sylphs] get`} +2 from ${esc(e.name)}` : `${esc(e.name)} wants other [Sylphs]`]); }
    if (e = epic("worshippers")) lines.push([toys > 0, toys ? `${toys === 1 ? "A [Toy] gets" : `${toys} [Toys] get`} +3 from ${esc(e.name)}` : `${esc(e.name)} wants [Toys]`]);
    if (e = epic("failed")) { const n = h.filter(c => c.rarity === "Common").length; lines.push([n > 0, n ? `${n === 1 ? "A Common card gets" : `${n} Common cards get`} +2 from ${esc(e.name)}` : `${esc(e.name)} wants Common cards`]); }
    if (e = epic("growing")) lines.push([true, `${esc(e.name)} grows +1 every turn`]);
    if (toys && h.some(c => c.kws.includes("huntress"))) lines.push([true, `${toys === 1 ? "A [Toy]" : `${toys} [Toys]`} for your Huntress cards`]);
    lines.sort((x, y) => y[0] - x[0]);
    $(".team-notes").innerHTML = [...new Set(lines.map(([on, t]) => `<li class="${on ? "on" : ""}">${rich(t)}</li>`))].join("");
    const lent = own && lends(), miss = own ? [...new Set(b.hand.filter((k, i) => real.has(k) && b.hand.slice(0, i + 1).filter(x => x === k).length > (own[k] || 0) && !(lent && k.startsWith("custom:"))))].map(k => by.get(k).name) : [];
    const made = h.filter(c => c.custom).map(c => c.name);
    $("#miss").textContent = made.length ? `${and(made)} ${made.length === 1 ? "is a custom card" : "are custom cards"}, so this build only works on this page, and matches with it count as playtests.` :
      miss.length ? `You don't have enough copies of ${and(miss)}. In Discord, Sini will swap ${miss.length === 1 ? "it" : "them"} for your own cards.` : "";
    $("#play").disabled = $("#fill").disabled = false; $("#fill").disabled = !left;
    $("#play").textContent = left ? `Play (${left} to go)` : "Play this build"; $("#play").disabled = !!left;
    $("#clear").disabled = !h.length; $("#code").disabled = $("#link").disabled = !h.length || !!made.length; $("#drop").disabled = builds.length < 2;
    $(".tray .minis").replaceChildren(...h.map(art), ...Array.from({ length: left }, () => el("span", "gap")));
    $(".tray .b").textContent = $(".desk").classList.contains("up") ? "Close" : `Build ${h.length}/5`;
    teams();
  }
  /* a card of yours was saved, changed or deleted in the builder */
  function mineChanged() {
    for (const c of mine) cells.delete(c);
    mine = builder.saved(); by = new Map(everything().map(c => [c.key, c]));
    for (const b of builds) { const good = legal(b.hand.filter(k => by.has(k))); if (good.join() !== b.hand.join()) { b.hand = good; delete b.sini; } }
    save(); refresh();
  }
  /* Every card listed, each as its own picture, in one zip: for printing the game. One at
     a time, so a phone keeps up; a card whose art won't load is left out and counted. */
  $("#f-print").onclick = async e => {
    const b = e.currentTarget, was = b.textContent, list = [...listed], parts = [], used = new Set();
    if (!list.length) return toast("No cards are listed");
    if (list.length > 20 && !confirm(`Make ${list.length} pictures? It takes a minute or two and the file is large.`)) return;
    b.disabled = true; let missed = 0;
    for (const [n, c] of list.entries()) {
      b.textContent = `${n + 1} of ${list.length}…`;
      try {
        const { blob } = await CardPicture.make(c, c.sides, "");
        let name = `${c.rarity} - ${c.name}`.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "card";
        for (let k = 2, base = name; used.has(name.toLowerCase()); k++) name = `${base} ${k}`;
        used.add(name.toLowerCase()); parts.push({ name: name + ".png", blob });
      } catch (x) { console.error(c.name, x); missed++; }
      await new Promise(r => setTimeout(r));
    }
    b.textContent = "Packing…";
    try {
      if (!parts.length) throw Error("nothing drawn");
      const url = URL.createObjectURL(await CardPicture.zip(parts)), a = document.createElement("a");
      a.href = url; a.download = "turf-war-cards.zip"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast(missed ? `${parts.length} pictures saved. ${missed} couldn't be drawn (their art didn't load)` : `${parts.length} pictures saved`, 5000);
    } catch (x) { console.error(x); toast("That didn't work. Try again, or filter to fewer cards", 5000); }
    b.textContent = was; b.disabled = false;
  };
  $("#f-made").onclick = e => { e.currentTarget.setAttribute("aria-pressed", !onlyMade()); grid(); };
  $("#pick").onchange = e => { use = +e.target.value; changed(); };
  $("#title").oninput = e => { builds[use].name = e.target.value.slice(0, 30) || "My build"; delete builds[use].sini; save(); $("#pick").options[use].textContent = `${builds[use].name} (${builds[use].hand.length})`; teams(); };
  $("#new").onclick = () => { builds.push({ name: `Build ${builds.length + 1}`, hand: [] }); use = builds.length - 1; changed(); $("#title").select(); };
  $("#drop").onclick = () => { const [gone] = builds.splice(use, 1); use = Math.max(0, use - 1); changed(); toast(`${gone.name} deleted`); };
  $("#clear").onclick = () => { builds[use].hand = []; edited(); };
  $("#fill").onclick = () => { 
    const any = view() !== "mine", lent = any || lends(), can = (c, h) => c.plays && (any || (lent && c.key.startsWith("custom:")) || copies(c) > h.filter(x => x === c).length);
    let h = hand();
    for (let n = h.length; n < Turf.HAND; n++) h = Turf.fill(h, cards.filter(c => can(c, h))).slice(0, n + 1);      // one at a time, so copies are counted
    builds[use].hand = h.map(c => c.key); edited();
  };
  $("#code").onclick = () => copy(Codes.share(builds[use].name, builds[use].hand, keys), "Code copied. In Discord: /turfwar builds, then paste it as the code");
  $("#link").onclick = () => copy(`${location.origin}${location.pathname}?build=${Codes.build(builds[use].hand, keys)}${Codes.nameInLink(builds[use].name)}`, "Link copied");
  function bringMine(t) {
    const mine = Codes.readMine(t, keys);
    if (!mine || !Object.keys(mine.own).length) return toast("That isn't a card code from Sini. It starts with own=", 4500);
    load(mine); refresh();
  }
  $("#mine-load").onclick = () => {
    const t = prompt("Paste your card code from Sini.\n\nTo get it: /turfwar builds on Discord, then My cards on the website.");
    if (t) bringMine(t);
  };
  $("#paste").onclick = () => {
    const t = prompt("Paste a build code or link:");
    if (!t) return;
    if (Codes.readMine(t, keys)) return bringMine(t);
    const { hand: h, lost } = Codes.readBuild(t, keys), good = legal(h);
    if (!good.length) return toast("That doesn't look like a build code");
    const title = Codes.readName(t) || "Shared build";
    builds.push({ name: title, hand: good }); use = builds.length - 1; changed();
    toast(`${title} added` + (lost.length ? `. I don't know ${and(lost)}` : ""));
  };
  $(".tray .b").onclick = () => { $(".desk").classList.toggle("up"); desk(); };
  for (const id of ["f-text", "f-rarity", "f-group", "f-has", "f-sort", "f-mine"]) $("#" + id).addEventListener("input", grid);
  $("#f-mine").addEventListener("input", e => store.set("view", e.target.value));
  $("#mine-forget").onclick = () => {
    if (!confirm("Remove your cards from this page? Your builds stay, and nothing changes in Discord.")) return;
    own = null; store.set("own", null); store.set("view", "all"); refresh(); toast("Your cards are off this page. You can load them again any time");
  };

  /* ------------------------------------------------------------------------ play */
  const STARTERS = [
    ["Sylphs", "Ardian makes the other Sylphs much stronger. Keep them beside Marian.", "ardian.eve.kotsi.r-labs-caretaker.marian"],
    ["The Pack", "Every Pack card makes the others stronger, and Hailey takes the limit off.", "hailey.adhara.cyan.runner.bruiser"],
    ["SinCorp", "Finish a row or column of SinCorp cards to take a card from anywhere. Sin takes one just by being played.", "sin.dierdra.marian.enforcer.enforcer"],
    ["Company Line", "Whatever stands next to Leona counts as SinCorp, so Iron Grip closes lines it never could.", "leona.marian.dierdra.enforcer.enforcer"],
    ["The Resistance", "Libby lifts every one of them by 2. Keep them side by side and they can't be captured.", "libby.adhara.kai.anchor.smuggler"],
    ["The Paws", "Get two of them touching the same enemy card and it's yours. Popo makes the rest of them tougher.", "popo.lady.alevia.tracker.trapper"],
    ["House rules", "Meg decides who plays first, and her friends win every tie.", "meg.candy.tess.kel.veronica"],
    ["Jay and friends", "Put Jay down early. He's tiny, but the next two hit very hard.", "jay.lady.candy.tracker.trapper"],
    ["Twins and friends", "Pairs who bring out claws in each other.", "becka.bella.vex.mia.riley"]];
  /* ---- Setting up a match. Two questions: who you play (MODES) and with what cards (FORMATS).
     A new way to play, like the roguelike, is one more line in MODES plus, if it needs
     settings of its own, a <div class="set mode-panel" data-mode="..."> in index.html.
     start(choice) gets what was picked under Cards: { kind, name, list } where kind is
     "mine", "starter", "random" or "draft", and list is the five cards (null if not fixed). */
  const MODES = [
    { id: "sini", name: "Sini", blurb: "Play the bot with any card. Winning streaks earn credits.", go: "Play Sini", start: c => play(c) },
    { id: "friend", name: "A friend", blurb: "Open a room and send them the code, or join theirs.", go: "Open a room", start: () => versus.open() },
    // solo = brings its own cards, so the Cards row is hidden
    { id: "climb", name: "The Climb", blurb: "Turf War as a roguelike: build a card of your own and grow it as you fight through three mega-cities.", go: "Start the climb", solo: true, start: () => climb.open() }
  ];
  const FORMATS = [
    { id: "build", name: "A build", blurb: "Five cards you chose." },
    { id: "draft", name: "Draft", blurb: "You each get five packs of three cards and take one from every pack. The building rules don't count, so a lucky draft can have more than one Epic or Legendary." },
    { id: "random", name: "Random", blurb: "A random hand, like the ones Sini gets." }
  ];
  const DRAFT = { kind: "draft", name: "Draft", note: "", list: null }, RANDOM = { kind: "random", name: "Surprise me", note: "A random hand, like the ones Sini gets.", list: null };
  const LEVELS = { 2.6: "Sleepy", 1.1: "Normal", 0.3: "Sharp" };
  /* how sloppy Sini plays at each (see Match.choose). The keys are only names for the levels, kept as they were so saved
     streaks stay with their level. Sharp looks ahead; Normal plays what looks best now, give or take; Sleepy drifts. */
  const SKILL = { 2.6: 9, 1.1: 1.5, 0.3: 0.3 };
  /* streak = wins in a row against Sini with the same cards at the same level */
  let streak = 0, streakId = null, bests = store.get("best", {});
  let level = store.get("sini", 1.1), last = null, again = null, mode = store.get("mode", "sini"), format = store.get("format", "build"), chosen = store.get("chosen", null), open = !!store.get("starters", false);
  const five = list => list.length === Turf.HAND;
  /* Streak rewards. A streak of STREAK_MIN or more against Normal or Sharp Sini earns a reward code for Sini in Discord. Each
     win is worth its place in the streak times the level's number here (so on Normal: 5, then 10, then 15…), and one code
     pays STREAK_MAX at most. Sleepy pays nothing. Sini has her own ceilings too (services/claims.py in her repo).
     The streak that hasn't been claimed yet is kept in "streak", so closing the page doesn't lose it: it's turned into a code
     the next time the page opens, like any streak that ends. */
  const STREAK = { 1.1: 5, 0.3: 10 }, STREAK_MIN = 2, STREAK_MAX = 400;
  const worth = (n, lv = level) => n >= STREAK_MIN && STREAK[lv] ? Math.min(STREAK_MAX, STREAK[lv] * n * (n + 1) / 2) : 0;
  const LEVEL_SAY = { 2.6: "Practice. <b>No rewards.</b>", 1.1: `Win ${STREAK_MIN} or more in a row for a reward code.`, 0.3: `She looks ahead. Streaks of ${STREAK_MIN} or more pay double.` };
  /* a reward code, with its Copy button */
  function codeEl(rec, title) {
    const d = el("div", "s-code", `<b>${title}</b><code></code><button class="go alt">Copy</button><p>Worth <b>${rec.credits} credits</b>. Give it to Sini in Discord: type <b>/credits</b> and paste it into <b>redeem</b>. It works once, and for ${Claim.DAYS} days.</p>`);
    const b = $("button", d); $("code", d).textContent = rec.code;
    b.onclick = () => navigator.clipboard.writeText(rec.code).then(() => { b.textContent = "Copied"; setTimeout(() => { if (b.isConnected) b.textContent = "Copy"; }, 1600); }).catch(() => prompt("Copy this:", rec.code));
    return d;
  }
  /* the last streak code, on the Play tab for as long as it's good */
  function lastCode() {
    const rec = store.get("streakcode", null), slot = $("#streak-code");
    if (!slot) return;
    const good = rec && Date.now() - rec.at < Claim.DAYS * 864e5;
    slot.hidden = !good;
    if (good) { slot.replaceChildren(...codeEl(rec, "Your last streak code").childNodes); $("button", slot).className = "b"; }
  }
  /* End the unclaimed streak and turn it into a code. Resolves to { code, credits, n }, or null if there was nothing to claim. */
  function cashIn() {
    const due = store.get("streak", null);
    store.set("streak", null);
    const credits = due ? worth(due.n, due.lv) : 0;
    if (!credits) return Promise.resolve(null);
    return Claim.make("sini", Math.min(due.n, 255), credits, due.id).then(code => { const rec = { code, credits, n: due.n, at: Date.now() }; store.set("streakcode", rec); lastCode(); return rec; }).catch(x => { console.error(x); return null; });
  }
  const setLevel = v => { level = LEVELS[v] ? v : 1.1; v = level; store.set("sini", v); $$(".level button").forEach(x => x.setAttribute("aria-pressed", +x.dataset.v === v)); const say = $("#level-blurb"); if (say) say.innerHTML = LEVEL_SAY[v]; };
  const levels = () => { const d = el("div", "level"); d.innerHTML = $(".play .level").innerHTML; $$("button", d).forEach(b => b.onclick = () => setLevel(+b.dataset.v)); return d; };
  /* every ready-made hand: your finished builds, the starters, and a random one */
  function choices() {
    const out = builds.map(b => ({ kind: "mine", name: b.name, note: "", list: b.hand.map(k => by.get(k)) })).filter(c => five(c.list));
    out.push(...starters.map(([n, t, l]) => ({ kind: "starter", name: n, note: t, list: l })), RANDOM);
    return out;
  }
  const is = (a, b) => !!a && !!b && a.kind === b.kind && a.name === b.name;
  /* what's picked under Cards. For a build, until you pick one: the one you're working on,
     else any of yours, else nothing yet */
  function current() {
    if (format === "draft") return DRAFT;
    if (format === "random") return RANDOM;
    const all = choices().filter(c => c.kind !== "random");
    return all.find(c => is(c, chosen)) ?? all.find(c => c.kind === "mine" && c.name === builds[use].name) ?? all.find(c => c.kind === "mine") ?? null;
  }
  const same = (a, b) => a === b || (!!a && !!b && a.map(c => c.key).join() === b.map(c => c.key).join());
  const madeName = () => `Trying out ${builder.name || "your card"}`;
  /* a match against Sini. choice = { kind, name, list }, foe = her hand if it isn't random */
  function begin(list, name = "The same cards", made = false, kind = "", foe = null, keep = false) {
    $(".desk").classList.remove("up"); last = { kind, name, list, made };
    if (!keep) { streak = 0; streakId = null; cashIn(); }        // starting over ends a streak: whatever it earned becomes a code
    Duel.start(list, cards, SKILL[level], () => { desk(); }, { after: between, again: () => again(), ...(foe ? { foe: { name: "Sini", hand: foe } } : {}),
      ...(streak ? { tag: { text: `Streak ${streak} · ${LEVELS[level]}${STREAK[level] ? "" : " · no rewards"}`, kind: "std" } } : {}) });
  }
  function play(c) {
    if (c.kind !== "draft") return begin(c.list, c.name, c.made, c.kind);
    if ($("#duel").hidden === false) Duel.quit();
    Draft.run({ packs: Draft.packs(cards), note: "Sini drafts from packs of her own.", done: h => begin(h, DRAFT.name, false, "draft", Draft.sini(Draft.packs(cards))) });
  }
  /* After a match against Sini. A win with fixed cards can be kept going as a streak: the
     same cards and level against a fresh hand of hers. Or pick other cards or another
     level, which starts over. A loss shows how far the streak got. */
  function between({ won, box }) {
    const runs = !!last.list && !last.made, was = streak, lvl = LEVELS[level], what = last.kind === "draft" ? "your drafted hand" : last.name;
    if (runs && won) {
      streak++;
      if (streak > (bests[level] || 0)) { bests[level] = streak; store.set("best", bests); }
      const now = worth(streak), next = worth(streak + 1), top = now >= STREAK_MAX;
      if (streak === 1 || !Number.isInteger(streakId)) streakId = Claim.newRun();      // one number for the whole streak, so it pays once
      if (now) store.set("streak", { n: streak, lv: level, id: streakId });
      const pays = !STREAK[level] ? `${lvl} Sini gives no rewards. Play Normal or Sharp to earn credits.`
        : !now ? `Win ${STREAK_MIN - streak === 1 ? "one more" : `${STREAK_MIN - streak} more`} in a row for a reward code.`
        : top ? `This streak is worth <b>${now} credits</b>, the most one streak pays. Claim it, then start a new one.`
        : `This streak is worth <b>${now} credits</b>. Win again and it's worth ${next}. Lose, and you still keep the ${now}.`;
      box.append(el("p", "streak", `Streak: ${streak}`), el("p", "vs-status", `${streak === 1 ? "One win" : `${streak} wins in a row`} against ${lvl} Sini. ${pays}`));
      const more = el("button", "go", "Keep the streak going"), cur = last, at = level;
      more.onclick = () => { setLevel(at); begin(cur.list, cur.name, false, cur.kind, cur.kind === "draft" ? Draft.sini(Draft.packs(cards)) : null, true); };
      box.append(more);
      if (now) {
        const stop = el("button", top ? "go" : "go alt", `Stop and claim ${now} credits`);
        if (top) more.classList.add("alt");
        stop.onclick = () => { stop.disabled = true; streak = 0; cashIn().then(rec => { if (!rec) { stop.textContent = "Couldn't make a code here"; return; } more.remove(); stop.replaceWith(codeEl(rec, "Your reward code")); const p = $(".vs-status", box); if (p) p.textContent = `${rec.n} wins in a row against ${lvl} Sini. Claimed.`; $("#again").textContent = "Play again"; $("#again").classList.remove("alt"); const h = $("h3", box); if (h) h.textContent = "Next match"; }); };
        box.append(stop);
      }
    } else if (runs && was) {
      $("#end h2").textContent = "Streak over";
      $("#end h2+p").textContent = was === 1 ? "One win" : `${was} wins in a row`;
      box.append(el("p", "vs-status", `Against ${lvl} Sini, with ${what}. Your best against her at this level: ${bests[level] || was}.`));
      streak = 0;
      cashIn().then(rec => { if (rec && box.isConnected) box.querySelector(".vs-status").after(codeEl(rec, "Your reward code")); });
    } else streak = 0;
    const fresh = runs && won;
    $("#again").textContent = fresh ? "Start over" : "Play again"; $("#again").classList.toggle("alt", fresh);
    const opts = [...choices(), DRAFT];
    let at = last.made ? -1 : opts.findIndex(o => last.kind === "draft" ? o.kind === "draft" : o.name === last.name && same(o.list, last.list));
    if (at < 0) { opts.unshift(last); at = 0; }
    const pick = el("label", "pick", "<span>Your cards</span>"), sel = el("select"), lv = el("div", "pick", "<span>Sini plays</span>");
    box.append(el("h3", "", fresh ? "Or start over with" : "Next match"));
    sel.setAttribute("aria-label", "Your cards"); sel.innerHTML = opts.map((o, i) => `<option value="${i}">${esc(o.kind === "draft" ? "A new draft" : o.name)}</option>`).join(""); sel.value = at;
    pick.append(sel); lv.append(levels()); box.append(pick, lv);
    again = () => play(opts[+sel.value]);
  }
  function team(c, on) {
    const b = el("button", "team", `<b>${esc(c.name)}</b>${c.note ? `<p>${c.note}</p>` : ""}`);
    if (c.list) { const m = el("div", "minis"); m.append(...c.list.map(art)); b.append(m); }
    b.setAttribute("aria-pressed", on);
    b.onclick = () => { chosen = { kind: c.kind, name: c.name }; store.set("chosen", chosen); teams(); };
    return b;
  }
  /* draw the setup panel again */
  function teams() {
    const all = choices(), now = current(), yours = all.filter(c => c.kind === "mine"), m = MODES.find(x => x.id === mode), f = FORMATS.find(x => x.id === format);
    $("#my-teams").replaceChildren(...yours.map(c => team(c, is(c, now))));
    $("#starters").replaceChildren(...all.filter(c => c.kind === "starter").map(c => team(c, is(c, now))));
    $("#my-teams").hidden = !yours.length; $("#no-teams").hidden = !!yours.length;
    $("#starters").hidden = !open; $("#starters-toggle").setAttribute("aria-expanded", open);
    $("#starters-toggle").textContent = open ? "Hide the starter hands" : "Show the starter hands";
    $("#build-pick").hidden = format !== "build";
    $("#mode-blurb").textContent = m.blurb; $("#format-blurb").textContent = f.blurb;
    $$(".modes button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === mode));
    $$(".formats button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === format));
    $$(".mode-panel").forEach(x => { x.hidden = x.dataset.mode !== mode; });
    $("#cards-set").hidden = !!m.solo;
    const going = m.solo ? climb.status() : "";
    $("#start").textContent = going ? "Continue the climb" : m.go; $("#start").disabled = !now && mode === "sini";      // only Sini needs your cards up front
    $("#start-what").textContent = m.solo ? going : mode !== "friend" && !now ? "Pick a build first, or try a draft." : mode === "friend" ? (format === "draft" ? "You'll each draft once they join." : "You can still change your cards in the room.") : now.kind === "mine" || now.kind === "starter" ? `With ${now.name}.` : "";
  }
  function setMode(id) { mode = MODES.some(m => m.id === id) ? id : MODES[0].id; store.set("mode", mode); teams(); }
  function setFormat(id) { format = FORMATS.some(f => f.id === id) ? id : FORMATS[0].id; store.set("format", format); teams(); }
  const starters = STARTERS.map(([n, t, code]) => [n, t, legal(Codes.readBuild(code, keys).hand).map(k => by.get(k))]).filter(x => five(x[2]));
  const seg = (box, list, set) => $(box).append(...list.map(x => { const b = el("button", "b", x.name); b.dataset.v = x.id; b.onclick = () => set(x.id); return b; }));
  seg(".modes", MODES, setMode); seg(".formats", FORMATS, setFormat);
  $("#starters-toggle").onclick = () => { open = !open; store.set("starters", open); teams(); };
  $("#start").onclick = () => { const now = current(); if (now || mode !== "sini") MODES.find(m => m.id === mode).start(now); };
  $("#play").onclick = () => begin(hand(), builds[use].name);
  $$(".level button").forEach(b => { b.onclick = () => setLevel(+b.dataset.v); });
  setLevel(level);
  cashIn().then(lastCode);        // a streak left unclaimed when the page was closed, and the last code if it's still good
  $("#abilities").innerHTML = Object.values(Turf.ABILITIES).map(([n, t]) => `<li><b>${n}:</b> ${rich(t)}</li>`).join("");

  const climb = ClimbUI.init({ cards, toast, store, builder, changed: () => teams() });
  const versus = Versus.init({ cards, toast, copy, store, choices, picked: () => choices().findIndex(c => is(c, current())), format: () => format === "draft" ? "draft" : "build" });

  /* ------------------------------------------------------------------------ tabs */
  const tabs = $$(".tw-tabs button");
  function tab(id) {
    tabs.forEach(t => { const on = t.dataset.tab === id; t.setAttribute("aria-selected", on); $("#" + t.dataset.tab).hidden = !on; });
    $(".tray").hidden = id !== "cards-tab"; $(".desk").classList.remove("up");
  }
  tabs.forEach(t => t.onclick = () => { tab(t.dataset.tab); scrollTo({ top: 0 }); });

  const refresh = () => { $("#f-mine").hidden = $("#mine-forget").hidden = !own; $("#f-made").hidden = !mine.length; if (!mine.length) $("#f-made").setAttribute("aria-pressed", false); $("#mine-load").textContent = own ? "Update my cards" : "Load my cards"; grid(); desk(); };
  const made = new URLSearchParams(location.search).get("card"), room = new URLSearchParams(location.search).get("room");
  $("#f-mine").value = ["mine", "missing"].includes(store.get("view", "all")) ? store.get("view", "all") : "all";
  const came = arrive(); refresh(); setFormat(format); setMode(mode);
  if (made) { builder.load(made); history.replaceState(null, "", location.pathname + "#builder"); }
  tab(made || location.hash === "#builder" ? "builder-tab" : came || location.hash === "#database" ? "cards-tab" : location.hash === "#rules" ? "rules-tab" : "play-tab");
  addEventListener("hashchange", () => { if (arrive()) { refresh(); tab("cards-tab"); } });
  if (room) { history.replaceState(null, "", location.pathname); tab("play-tab"); setMode("friend"); versus.join(room); }
  document.body.classList.add("tw-ready");
})();
