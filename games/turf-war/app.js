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
  try { cards = await CardData.load(); }
  catch (e) {
    console.error(e);
    $("#cards-tab").innerHTML = '<p class="empty">The cards didn\'t load. Try again in a minute.</p>';
    return;
  }
  const by = new Map(cards.map(c => [c.key, c])), keys = cards.map(c => c.key);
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
  const words = c => [c.name, c.species, c.role, c.rarity, ...c.factions, ...c.kind, ...c.text.flat()].join(" ").toLowerCase();
  const text = new Map(cards.map(c => [c, words(c)]));
  function wanted(c) {
    const h = $("#f-has").value, g = $("#f-group").value;
    return $("#f-text").value.toLowerCase().split(/\s+/).every(w => text.get(c).includes(w)) &&
      (!$("#f-rarity").value || c.rarity === $("#f-rarity").value) &&
      (!g || (g === "none" ? !c.factions.some(f => FACTION[f]) : c.factions.includes(g))) &&
      (!h || (h === "none" ? !c.text.length : h === "bond" ? c.bond : h === "toy" ? c.toy : c.kws.includes(h) || c.sides.includes(h) || c.bond?.gains === h)) &&
      (view() === "all" || !!own[c.key] === (view() === "mine"));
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
  function cell(c) {
    const e = el("div", "cell"), open = el("button", "open"), does = el("div", "does");
    open.setAttribute("aria-label", `${c.name}, ${c.rarity}`); open.append(bigEl(c)); open.onclick = () => look(c); carry(open, c);
    const what = abilities(c);
    does.innerHTML = `<span>${what || (c.bond ? "" : "<small>No ability</small>")}${c.bond ? `<small>Bond with ${esc(c.bond.name)}</small>` : ""}</span>`;
    const plus = el("button", "b plus", "+"); plus.onclick = () => add(c);
    does.append(plus); e.append(open, does);
    return e;
  }
  function grid() {
    const sort = $("#f-sort").value, h = hand();
    let list = cards.filter(wanted);
    if (sort === "helps") { const w = new Map(list.map(c => [c, Turf.fits(c, h) && c.plays ? Turf.worth([...h, c]) : -1])); list.sort((a, b) => w.get(b) - w.get(a) || name(a, b)); }
    else list.sort(sort === "name" ? name : (a, b) => rank(a) - rank(b) || name(a, b));
    const box = $(".grid");
    box.replaceChildren(...list.map(c => { if (!cells.has(c)) cells.set(c, cell(c)); return cells.get(c); }));
    if (!list.length) box.innerHTML = '<p class="empty" style="grid-column:1/-1">No cards match that.</p>';
    const have = own ? cards.filter(c => own[c.key]).length : 0;
    $(".count").textContent = `${list.length} of ${cards.length} cards` + (own ? `. You have ${have}.` : "");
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
    if (c.wiki) { const a = el("a", "b", "Wiki page"); a.href = `../../wiki/?character=${encodeURIComponent(c.key)}`; acts.append(a); }
    b("Close", () => closeZoom());
    const looks = el("div", "looks");
    looks.setAttribute("role", "group"); looks.setAttribute("aria-label", "Version of the card");
    for (const [k, t] of Object.entries(FINISH)) {
      const x = el("button", "", t);
      x.setAttribute("aria-pressed", k === look.finish);
      x.onclick = () => {
        look.finish = k; const next = bigEl(c, sides, k); $("#zoom .big").replaceWith(next); CardPicture.over(next, c, sides, k);
        $$("button", looks).forEach(y => y.setAttribute("aria-pressed", y === x));
      };
      looks.append(x);
    }
    const under = el("div", "under"); under.append(looks, acts);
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
      if (c.kws.includes("pack_hunt") || c.kws.includes("iron_grip")) {
        const n = c.sides.reduce((m, v, i) => Math.max(m, Turf.symbol(v) || Turf.symbol(c.base[i]) ? 0 : v - c.base[i]), 0);
        lines.push([n > 0, n > 0 ? `${esc(c.name)} gets +${n} on every side` : c.kws.includes("iron_grip") ? `${esc(c.name)} wants a {shield} in the build` : `${esc(c.name)} wants other <Pack> cards`]);
      }
    });
    const toys = h.filter(c => c.toy).length, epic = k => h.find(c => c.kws.includes(k));
    let e;
    if (e = epic("blueprint")) { const n = h.filter(c => c.sylph && c !== e).length; lines.push([n > 0, n ? `${n === 1 ? "A [Sylph] gets" : `${n} [Sylphs] get`} +3 from ${esc(e.name)}` : `${esc(e.name)} wants other [Sylphs]`]); }
    if (e = epic("worshippers")) lines.push([toys > 0, toys ? `${toys === 1 ? "A [Toy] gets" : `${toys} [Toys] get`} +3 from ${esc(e.name)}` : `${esc(e.name)} wants [Toys]`]);
    if (e = epic("failed")) { const n = h.filter(c => c.rarity === "Common").length; lines.push([n > 0, n ? `${n === 1 ? "A Common card gets" : `${n} Common cards get`} +1 from ${esc(e.name)}` : `${esc(e.name)} wants Common cards`]); }
    if (e = epic("growing")) lines.push([true, `${esc(e.name)} grows +1 every turn`]);
    if (toys && h.some(c => c.kws.includes("huntress"))) lines.push([true, `${toys === 1 ? "A [Toy]" : `${toys} [Toys]`} for your Huntress cards`]);
    lines.sort((x, y) => y[0] - x[0]);
    $(".team-notes").innerHTML = [...new Set(lines.map(([on, t]) => `<li class="${on ? "on" : ""}">${rich(t)}</li>`))].join("");
    const lent = own && lends(), miss = own ? [...new Set(b.hand.filter((k, i) => b.hand.slice(0, i + 1).filter(x => x === k).length > (own[k] || 0) && !(lent && k.startsWith("custom:"))))].map(k => by.get(k).name) : [];
    $("#miss").textContent = miss.length ? `You don't have enough copies of ${and(miss)}. In Discord, Sini will swap ${miss.length === 1 ? "it" : "them"} for your own cards.` : "";
    $("#play").disabled = $("#fill").disabled = false; $("#fill").disabled = !left;
    $("#play").textContent = left ? `Play (${left} to go)` : "Play this build"; $("#play").disabled = !!left;
    $("#code").disabled = $("#link").disabled = $("#clear").disabled = !h.length; $("#drop").disabled = builds.length < 2;
    $(".tray .minis").replaceChildren(...h.map(art), ...Array.from({ length: left }, () => el("span", "gap")));
    $(".tray .b").textContent = $(".desk").classList.contains("up") ? "Close" : `Build ${h.length}/5`;
    teams();
  }
  const copy = async (t, said) => {
    try { await navigator.clipboard.writeText(t); toast(said); }
    catch { prompt("Copy this:", t); }
  };
  $("#pick").onchange = e => { use = +e.target.value; changed(); };
  $("#title").oninput = e => { builds[use].name = e.target.value.slice(0, 30) || "My build"; delete builds[use].sini; save(); $("#pick").options[use].textContent = `${builds[use].name} (${builds[use].hand.length})`; };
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
    ["Sylphs", "Ardian makes the other Sylphs much stronger.", "ardian.eve.r-labs-caretaker.r-labs-caretaker.leona"],
    ["The Pack", "Simple and strong. They all get stronger just by being together.", "adhara.cyan.runner.runner.bruiser"],
    ["SinCorp", "Sin brings the shield that powers everyone up, and whatever she takes stays hers.", "sin.leona.marian.enforcer.enforcer"],
    ["The Resistance", "Keep them side by side and they can't be captured. Play Smuggler first.", "libby.adhara.anchor.anchor.smuggler"],
    ["Paws and toys", "Put Jay down early. He's tiny, but the next two hit very hard.", "jay.popo.juxta.tracker.trapper"],
    ["Twins and friends", "Pairs who bring out claws in each other.", "becka.bella.vex.mia.riley"]];
  let level = store.get("level", 1.1);
  function begin(h) { $(".desk").classList.remove("up"); Duel.start(h, cards, level, () => { desk(); }); }
  const five = list => list.length === Turf.HAND;
  function team(title, note, list) {
    const b = el("button", "team", `<b>${esc(title)}</b>${note ? `<p>${note}</p>` : ""}`);
    if (list) { const m = el("div", "minis"); m.style.marginTop = note ? "" : ".7rem"; m.append(...list.map(art)); b.append(m); }
    b.onclick = () => begin(list); return b;
  }
  function teams() {
    const mine = builds.map(b => [b.name, b.hand.map(k => by.get(k))]).filter(([, l]) => five(l));
    $("#my-teams").replaceChildren(...mine.map(([n, l]) => team(n, "", l)));
    $("#my-teams").hidden = !mine.length; $("#no-teams").hidden = !!mine.length;
  }
  $("#starters").append(...STARTERS.map(([n, t, code]) => [n, t, legal(Codes.readBuild(code, keys).hand).map(k => by.get(k))]).filter(x => five(x[2])).map(x => team(...x)),
    team("Surprise me", "A random hand, like the ones Sini gets.", null));
  $("#play").onclick = () => begin(hand());
  $$(".level button").forEach(b => {
    b.setAttribute("aria-pressed", +b.dataset.v === level);
    b.onclick = () => { level = +b.dataset.v; store.set("level", level); $$(".level button").forEach(x => x.setAttribute("aria-pressed", x === b)); };
  });
  $("#abilities").innerHTML = Object.values(Turf.ABILITIES).map(([n, t]) => `<li><b>${n}:</b> ${rich(t)}</li>`).join("");

  const builder = Builder.init({ cards, toast, copy, store, play: begin });

  /* ------------------------------------------------------------------------ tabs */
  const tabs = $$(".tw-tabs button");
  function tab(id) {
    tabs.forEach(t => { const on = t.dataset.tab === id; t.setAttribute("aria-selected", on); $("#" + t.dataset.tab).hidden = !on; });
    $(".tray").hidden = id !== "cards-tab"; $(".desk").classList.remove("up");
  }
  tabs.forEach(t => t.onclick = () => { tab(t.dataset.tab); scrollTo({ top: 0 }); });

  const refresh = () => { $("#f-mine").hidden = $("#mine-forget").hidden = !own; $("#mine-load").textContent = own ? "Update my cards" : "Load my cards"; grid(); desk(); };
  const made = new URLSearchParams(location.search).get("card");
  $("#f-mine").value = ["mine", "missing"].includes(store.get("view", "all")) ? store.get("view", "all") : "all";
  const came = arrive(); refresh();
  if (made) { builder.load(made); history.replaceState(null, "", location.pathname + "#builder"); }
  tab(made || location.hash === "#builder" ? "builder-tab" : came || location.hash === "#database" ? "cards-tab" : location.hash === "#rules" ? "rules-tab" : "play-tab");
  addEventListener("hashchange", () => { if (arrive()) { refresh(); tab("cards-tab"); } });
  document.body.classList.add("tw-ready");
})();
