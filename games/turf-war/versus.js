/* Playing another person, browser to browser. For testing builds: nothing is won or
   counted, and Sini never hears about it.

   How two players find each other: one opens a room and gets a short code. The PeerJS
   library (vendor/peerjs.min.js) asks a matchmaking server to introduce the two browsers,
   and from then on they talk to each other directly. No game data goes through a server.

   What they say to each other, as small JSON messages:
     hello   { v, name }                  once, when connected
     ready   { hand: [five cards] }       I've picked a build       unready {}  changed my mind
     start   { round, first, blocked, gold }   from the host, when both are ready
     move    { round, n, i, tile, sum }   card i of my hand onto a tile. sum = the board after
     broken  {}                           our boards disagree, call this match off
     bye     {}                           I'm leaving             full {}  the room is taken

   Each browser runs the rules itself (engine.js) and checks the other's board after every
   move. Nothing from the other player is trusted: cards are checked field by field in
   tidy(), and each side works out for itself whether the match is standard, by comparing
   every card in both hands with its own copy of the official cards. */
const Versus = (() => {
  /* null = PeerJS's free shared server. If that ever gets unreliable, run your own
     (peerjs.com/server) and put it here: { host: "example.com", port: 443, path: "/", secure: true } */
  const SERVER = null;
  const PROTO = 2, PREFIX = "sinverse-turfwar-", LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", LENGTH = 5;
  const FLAGS = ["toy", "sylph", "big", "pack", "resistance"];
  const FAILS = {
    "browser-incompatible": "This browser can't make direct connections.",
    "peer-unavailable": "There's no open room with that code. Check it with your friend.",
    "webrtc": "The direct connection didn't work. One of you may be on a network that blocks it.",
    "timeout": "That took too long. One of you may be on a network that blocks direct connections.",
    "load": "The connection part of the page didn't load. Check your internet and try again."
  };
  const OFFLINE = "Couldn't reach the matchmaking server. Try again in a minute.";

  let cards, by, toast, copy, store, choices, picked, wanted, known;
  let peer = null, conn = null, role = "", code = "", phase = "idle", timer = 0;
  let them = "Your friend", mine = null, held = null, theirs = null, round = 0, pick = 0, verdict = null, box = null, hush = false, format = "build", packs = null, mirror = false, calling = 0, asks = 0, pending = null;      // packs = { mine, theirs } during and after a draft

  /* ------------------------------------------------------------- checking cards -- */
  const word = (t, n) => String(t ?? "").replace(/[<>&"'`{}[\]\\\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  const bondOf = c => c.bond ? [c.bond.with, c.bond.gains, c.bond.side ?? ""].join("/") : "";
  /* A card as the other player sent it -> a card this page can safely draw and play, or
     null. Pictures and wording always come from this page's own copy, never from them. */
  function tidy(raw) {
    if (!raw || typeof raw !== "object") return null;
    const key = word(raw.key, 60), real = by.get(key);
    const side = v => Turf.symbol(v) || (Number.isInteger(v) && v >= 0 && v <= 10) ? v : null;
    const sides = Array.isArray(raw.sides) && raw.sides.length === 4 ? raw.sides.map(side) : [null];
    if (!key || sides.includes(null) || !RARITIES.includes(raw.rarity)) return null;
    const kws = [...new Set((Array.isArray(raw.kws) ? raw.kws : []).filter(k => Object.hasOwn(Turf.ABILITIES, k)))].slice(0, 2);
    let bond = null;
    const b = raw.bond;
    if (b && typeof b === "object" && (Turf.symbol(b.gains) ? Turf.SIDES.includes(b.side) : Object.hasOwn(Turf.ABILITIES, b.gains))) {
      const mate = word(b.with, 60);
      bond = { with: mate, gains: b.gains, ...(Turf.symbol(b.gains) ? { side: b.side } : {}), name: by.get(mate)?.name ?? (word(b.name, 30) || "someone") };
    }
    const game = { rarity: raw.rarity, sides, kws, bond, ...Object.fromEntries(FLAGS.map(f => [f, !!raw[f]])) };
    const text = CardData.text({ keyword: kws[0], bond }, bond ? { [bond.with]: bond.name } : {});
    if (real) {
      const same = !changes({ key, ...game });
      return { ...real, ...game, bond: same ? real.bond : bond, text: same ? real.text : text };
    }
    const list = (x, ok) => (Array.isArray(x) ? x : []).filter(v => ok.has(v)).slice(0, 3);
    const kind = list(raw.kind, known.kind), custom = Array.isArray(raw.text) && raw.text.length > text.length && Array.isArray(raw.text[0]) ? raw.text[0] : null;
    if (custom) text.unshift([word(custom[0], 30) || "Custom", word(custom[1], 160) || "…"]);
    return { key, name: word(raw.name, 30) || "Custom card", ...game, plays: true, factions: list(raw.factions, known.factions), kind, cls: kind[0] || "",
      species: word(raw.species, 40), role: word(raw.role, 40), tall: word(raw.tall, 8), text, face: "", full: "", wiki: null };
  }
  /* What's different from the official card, in words. "" = nothing */
  function changes(c) {
    const real = by.get(c.key), show = s => s.join("/");
    if (!real) return "made in the card builder";
    const out = [];
    if (show(c.sides) !== show(real.sides)) out.push(`${show(c.sides)} instead of ${show(real.sides)}`);
    if (c.kws.join() !== real.kws.join()) out.push("a different ability");
    if (bondOf(c) !== bondOf(real)) out.push("a different bond");
    if (c.rarity !== real.rarity) out.push(`${c.rarity} instead of ${real.rarity}`);
    if (FLAGS.some(f => !!c[f] !== !!real[f])) out.push("a different class or faction");
    return out.join(", ");
  }
  const legal = hand => hand.length === Turf.HAND && hand.every((c, i) => c.plays && Turf.fits(c, hand.slice(0, i)));
  /* Is this a standard match? Worked out here, from both hands, so the other player's
     browser can't simply claim it. */
  function judge(a, b) {
    const notes = [];
    for (const [whose, hand] of [["Your", a], [`${them}'s`, b]]) {
      for (const c of hand) { const d = changes(c); if (d) notes.push(`${whose} ${c.name}: ${d}`); }
      if (!packs && !legal(hand)) notes.push(`${whose} build breaks the building rules`);      // a draft has no building rules
      if (packs && !Draft.from(hand, whose === "Your" ? packs.mine : packs.theirs)) notes.push(`${whose} cards didn't come from the draft packs`);
    }
    return { standard: !notes.length, notes: [...new Set(notes)] };
  }
  /* my own hand: checked the same way, so both browsers play exactly the same cards */
  const own = hand => hand.map(c => { const t = tidy(c); return t && { ...t, name: c.name, text: c.text, face: c.face, full: c.full, solid: c.solid, factions: c.factions, kind: c.kind, cls: c.cls, species: c.species, role: c.role, tall: c.tall }; });
  const wire = hand => hand.map(c => ({ key: c.key, name: c.name, rarity: c.rarity, sides: c.sides, kws: c.kws, bond: c.bond && { with: c.bond.with, gains: c.bond.gains, side: c.bond.side, name: c.bond.name },
    ...Object.fromEntries(FLAGS.map(f => [f, !!c[f]])), factions: c.factions, kind: c.kind, species: c.species, role: c.role, tall: c.tall, text: by.has(c.key) ? [] : c.text }));

  /* ------------------------------------------------------------------ the screen -- */
  const sheet = () => $("#room"), panel = () => $("#room .panel");
  function show(html) { panel().innerHTML = html; sheet().hidden = false; }
  const leaveButton = (t = "Leave") => `<button class="go alt" data-do="leave">${t}</button>`;
  function fail(text) {
    shut();
    show(`<h2>That didn't work</h2><p>${esc(text)}</p>${leaveButton("Close")}`);
  }
  function waiting() {
    const link = `${location.origin}${location.pathname}?room=${code}`;
    show(`<h2>Your room</h2><p>Send this code to a friend. They type it in under <b>Play a friend</b> on this page, or just open the link.</p>
      <div class="code" aria-label="Room code">${code}</div>
      <div><button class="go" data-do="link">Copy link</button><button class="go alt" data-do="code">Copy code</button></div>
      <p class="vs-status" aria-live="polite">Waiting for them to join…</p>${leaveButton("Close room")}`);
    panel().querySelector("[data-do=link]").onclick = () => copy(link, "Link copied. Send it to your friend");
    panel().querySelector("[data-do=code]").onclick = () => copy(code, "Code copied");
  }
  function lobby() {
    phase = "lobby";
    show(`<h2>You and ${esc(them)}</h2><p>The match starts when you both have your cards.</p><div class="next"></div>${leaveButton()}`);
    box = $(".next", panel()); draw();
  }
  /* the build picker and Ready button: in the room before a match, on the end screen after */
  function draw() {
    if (!box) return;
    const host = role === "host";
    const head = (phase === "ended" && verdict ? said(verdict) : "") + (host ? `<div class="level" role="group" aria-label="Kind of match">${[["build", "Own builds"], ["draft", "Draft"]].map(([v, t]) =>
      `<button data-fmt="${v}" aria-pressed="${format === v}"${mine ? " disabled" : ""}>${t}</button>`).join("")}</div>` : "");
    if (format === "draft") {
      box.innerHTML = `${head}<p class="vs-status">${host ? "" : `${esc(them)} picked a draft. `}You each get five packs of three cards and take one from every pack. The building rules don't count.</p>` +
        (host && !mine ? `<div class="level"><button data-mirror aria-pressed="${mirror}">Same packs for both</button></div>` : "") +
        (mine ? `<p class="vs-status" aria-live="polite">Waiting for ${esc(them)} to finish drafting…</p>` : host ? '<button class="go" data-do="draft">Start the draft</button>' : `<p class="vs-status" aria-live="polite">Waiting for ${esc(them)} to start the draft…</p>`);
    } else {
      const opts = choices(), o = opts[pick = Math.min(pick, opts.length - 1)];
      const fixed = o.list ? own(o.list) : null, odd = o.make ? "This is a card from the card builder, so it will be a playtest match." :
        fixed && fixed.every(Boolean) ? [...new Set(fixed.map(c => changes(c) && `${c.name}: ${changes(c)}`).filter(Boolean))].join(". ") : "";
      box.innerHTML = `${head}<label class="pick"><span>Your build</span><select ${mine ? "disabled" : ""} aria-label="Your build">${opts.map((x, i) => `<option value="${i}"${i === pick ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
        <div class="minis"></div>${odd ? `<p class="vs-verdict test">${esc(odd)}</p>` : ""}
        <button class="go" data-do="ready">${mine ? "Change build" : "Ready"}</button>
        <p class="vs-status" aria-live="polite">${mine ? `Waiting for ${esc(them)}…` : theirs ? `${esc(them)} is ready.` : `${esc(them)} is picking a build.`}</p>`;
      if (o.list) $(".minis", box).append(...o.list.map(art));
      else $(".minis", box).replaceWith(el("p", "vs-status", o.make ? "Your card, and four that suit it." : "A random hand, different every match."));
      $("select", box).onchange = e => { pick = +e.target.value; draw(); };
      $("[data-do=ready]", box).onclick = () => mine ? unready() : ready();
    }
    $$("[data-fmt]", box).forEach(b => b.onclick = () => {
      if (mine || format === b.dataset.fmt) return;
      format = b.dataset.fmt; theirs = null; send({ t: "format", format }); draw();
    });
    const go = $("[data-do=draft]", box);
    const same = $("[data-mirror]", box), keys = p => p.map(x => x.map(c => c.key));
    if (same) same.onclick = () => { mirror = !mirror; draw(); };
    // each message is written from the reader's side: packs = yours, theirs = mine
    if (go) go.onclick = () => { const a = Draft.packs(cards), b = mirror ? a : Draft.packs(cards); send({ t: "draft", packs: keys(b), theirs: keys(a) }); drafting(a, b); };
  }
  /* each player picks from their own packs, at their own speed */
  function drafting(list, other) {
    if (phase === "ended") { hush = true; Duel.quit(); }
    phase = "drafting"; packs = { mine: list, theirs: other }; mine = held = theirs = null; box = null; sheet().hidden = true;
    const twin = list.flat().map(c => c.key).join() === other.flat().map(c => c.key).join();
    Draft.run({ packs: list, note: twin ? `${them} is picking from the same packs.` : `${them} has packs of their own.`, leave,
      done: h => { lobby(); mine = held = own(h); send({ t: "ready", hand: wire(mine) }); draw(); begin(); } });
  }
  const said = v => `<p class="vs-verdict ${v.standard ? "" : "test"}">${v.drafted && v.standard ? "That was a draft match: both hands came from packs of official cards." : v.standard ? "That was a standard match: every card was the official version." : `That was a playtest match. ${esc(v.notes.join(". "))}.`}</p>`;

  /* ----------------------------------------------------------------- connecting -- */
  const lib = () => window.Peer ? Promise.resolve() : (lib.p ??= new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "vendor/peerjs.min.js?v=1.5.5"; s.onload = ok; s.onerror = () => { lib.p = null; s.remove(); no({ type: "load" }); };
    document.head.append(s);
  }));
  const options = () => ({ debug: 0, ...(window.TW_SERVER ?? SERVER ?? {}) });
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), n => LETTERS[n % LETTERS.length]).join("");
  const myName = () => word($("#vs-name").value, 20);
  const oops = e => { if (phase === "idle") return; console.warn("[versus]", e?.type, e); fail(FAILS[e?.type] ?? OFFLINE); };
  function send(m) { try { if (conn?.open) conn.send(m); } catch (e) { console.warn("[versus] send", e); } }
  function shut() {
    clearTimeout(timer); phase = "idle"; Draft.close(); packs = null; format = "build"; mirror = false;
    try { conn?.close(); } catch { /* already gone */ }
    try { peer?.destroy(); } catch { /* already gone */ }
    peer = conn = mine = held = theirs = verdict = box = null; role = code = "";
  }
  function close() { shut(); sheet().hidden = true; }
  function leave() { hang();
    const c = conn, p = peer;
    send({ t: "bye" }); peer = conn = null; close();
    setTimeout(() => { try { c?.close(); } catch { /* gone */ } try { p?.destroy(); } catch { /* gone */ } }, 120);      // a moment for the goodbye to go out
  }

  async function open(asHost, joinCode) {
    if (phase !== "idle") return;
    store.set("name", myName());
    phase = "opening"; role = asHost ? "host" : "guest"; round = 0; them = "Your friend"; pick = Math.max(0, picked?.() ?? 0); format = asHost && wanted?.() === "draft" ? "draft" : "build";
    show(`<h2>${asHost ? "Opening a room" : "Joining"}…</h2><p class="vs-status">One moment.</p>${leaveButton("Cancel")}`);
    try { await lib(); } catch (e) { return oops(e); }
    if (phase !== "opening") return;                 // cancelled while loading
    code = asHost ? newCode() : joinCode;
    peer = asHost ? new Peer(PREFIX + code, options()) : new Peer(options());
    const p = peer;
    p.on("error", e => {
      if (p !== peer) return;
      if (asHost && e.type === "unavailable-id" && phase === "opening") { shut(); return open(true); }      // that code is taken: another
      if (conn?.open && e.type !== "webrtc") return;                                  // the matchmaker dropped, but we're already talking
      oops(e);
    });
    p.on("disconnected", () => { if (p === peer && !conn?.open && !p.destroyed) setTimeout(() => { try { if (p === peer && !p.destroyed) p.reconnect(); } catch { /* next time */ } }, 1500); });
    p.on("open", () => {
      if (p !== peer) return;
      if (asHost) { phase = "open"; waiting(); return; }
      adopt(p.connect(PREFIX + code, { reliable: true, serialization: "json" }));
      timer = setTimeout(() => { if (!conn?.open) oops({ type: "timeout" }); }, 20000);
    });
    if (asHost) p.on("connection", c => {
      if (conn) { c.on("open", () => { try { c.send({ t: "full" }); } catch { /* fine */ } setTimeout(() => c.close(), 400); }); return; }
      adopt(c);
    });
  }
  function adopt(c) {
    conn = c;
    c.on("open", () => { if (c !== conn) return; clearTimeout(timer); send({ t: "hello", v: PROTO, name: myName(), format }); });
    c.on("data", m => { if (c === conn) hear(m); });
    c.on("close", () => { if (c === conn) gone(); });
    c.on("error", e => { if (c === conn) oops({ type: "webrtc", e }); });
  }
  function gone() {
    if (phase === "idle") return; hang();
    const playing = phase === "playing" || phase === "ended";
    shut();
    if (playing) { hush = true; Duel.quit(); }
    show(`<h2>${esc(them)} left</h2><p>The room is closed. Open a new one to play again.</p>${leaveButton("Close")}`);
  }

  /* -------------------------------------------------------------------- playing -- */
  function ready() {
    const o = choices()[pick], hand = own(o.make ? o.make() : o.list ?? Turf.randomHand(cards.filter(c => c.plays)));
    if (hand.length !== Turf.HAND || !hand.every(Boolean)) return toast("That build can't be played here. Pick another.");
    hang(); mine = held = hand; send({ t: "ready", hand: wire(hand) }); draw(); begin();
  }
  function unready() { hang(); mine = null; send({ t: "unready" }); draw(); }
  /* a House Edge question that's still open is dropped when either build changes or someone leaves */
  function hang() { calling = 0; pending = null; document.querySelector(".seat")?.remove(); }
  /* the host rolls who goes first and where the special tiles are, for both. House Edge: if just one of you brought
     Meg, that player is asked instead of the coin (the host knows both hands, so a guest can't claim her falsely) */
  function begin() {
    const set = () => role === "host" && mine && theirs && (phase === "lobby" || phase === "ended");
    if (!set()) return;
    const go = first => {
      const roll = new Turf.Match([mine, theirs]), setup = { first: first ?? roll.order[0], blocked: roll.blocked, gold: roll.gold, ...(first != null ? { called: true } : {}) };
      send({ t: "start", round: ++round, ...setup }); launch(setup);
    };
    const who = Turf.chooser([mine, theirs]);
    if (who === null) return go();
    if (calling) return;
    const ask = calling = ++asks;
    if (who === 0) Duel.seat(them).then(second => { if (calling !== ask) return; calling = 0; if (set()) go(second ? 1 : 0); });
    else { pending = go; send({ t: "call", ask }); }
  }
  function launch(setup) {
    hang();
    if (setup.called) setup = { ...setup, why: "House Edge decided who plays first" };
    const a = mine, b = theirs, r = round;
    const drafted = !!packs;
    verdict = { ...judge(a, b), drafted }; phase = "playing"; mine = held = theirs = packs = null; box = null; sheet().hidden = true;
    const v = verdict, tag = v.standard ?
      { text: drafted ? "Draft match" : "Standard match", kind: "std", banner: drafted ? "Draft match" : "Standard match", more: () => toast(drafted ? "Both hands were drafted from packs of official cards." : "Every card in this match is the official version.") } :
      { text: "Playtest match", kind: "test", banner: "Playtest match: changed cards are in play", more: () => toast(v.notes.join(". ") + ".", 9000) };
    Duel.start(a, cards, 0, () => { if (hush) { hush = false; return; } leave(); }, {
      foe: { name: them, hand: b }, setup, tag,
      net: { send: m => send({ ...m, round: r }), broken: () => { send({ t: "broken" }); broken(); } },
      after: ({ box: b2 }) => { phase = "ended"; box = b2; $("#again").hidden = true; draw(); begin(); }
    });
  }
  function broken() {
    if (phase !== "playing" && phase !== "ended") return;
    hush = true; Duel.quit(); mine = held = theirs = null; lobby();
    toast("Your two games got out of step, so that match is off. Pick builds and go again.", 7000);
  }
  const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  function hear(m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "full") return fail("Someone else is already in that room.");
    if (m.t === "hello") {
      if (m.v !== PROTO) return fail("One of you has an older copy of this page. Both refresh the page and try again.");
      them = word(m.name, 20) || "Your friend";
      if (role === "guest") format = m.format === "draft" ? "draft" : "build";
      if (phase === "open" || phase === "opening") lobby();
      return;
    }
    if (phase === "idle" || phase === "open" || phase === "opening") return;
    if (m.t === "bye") return gone();
    if (m.t === "broken") return broken();
    if (m.t === "unready") { hang(); theirs = null; return draw(); }
    if (m.t === "call" && role === "guest" && (phase === "lobby" || phase === "ended") && Number.isInteger(m.ask)) {
      const a = mine ?? held; if (!a || !theirs || Turf.chooser([a, theirs]) !== 0) return;
      hang(); calling = -1;
      return void Duel.seat(them).then(second => { if (calling !== -1) return; calling = 0; send({ t: "called", ask: m.ask, second }); });
    }
    if (m.t === "called" && role === "host" && calling && m.ask === calling && typeof m.second === "boolean" && (phase === "lobby" || phase === "ended")) {
      const go = pending; if (!go || !mine || !theirs || Turf.chooser([mine, theirs]) !== 1) return hang();
      calling = 0; return go(m.second ? 0 : 1);       // they play second, so I (player 0 here) play first
    }
    if (m.t === "format" && role === "guest" && phase !== "playing" && phase !== "drafting") {
      format = m.format === "draft" ? "draft" : "build"; mine = held = null; return draw();
    }
    if (m.t === "draft" && role === "guest" && (phase === "lobby" || phase === "ended")) {
      const read = x => Array.isArray(x) ? x.map(p => Array.isArray(p) ? p.map(k => by.get(k)) : []) : null, list = read(m.packs), other = read(m.theirs);
      if (!Draft.sound(list) || !Draft.sound(other)) return toast("The draft packs didn't arrive properly. Ask them to start it again.");
      format = "draft"; return drafting(list, other);
    }
    if (m.t === "ready") {
      const hand = Array.isArray(m.hand) && m.hand.length === Turf.HAND ? m.hand.map(tidy) : [null];
      if (!hand.every(Boolean)) { hang(); theirs = null; toast(`${them}'s build didn't arrive properly. Ask them to pick it again.`); return draw(); }
      hang(); theirs = hand; draw(); return begin();
    }
    if (m.t === "start" && role === "guest" && (phase === "lobby" || phase === "ended")) {
      mine ??= held;
      if (!mine || !theirs || !whole(m.first, 1) || !whole(m.blocked, 8) || !whole(m.gold, 8) || m.gold === m.blocked) return;
      round = m.round;
      return launch({ first: 1 - m.first, blocked: m.blocked, gold: m.gold, ...(m.called === true ? { called: true } : {}) });      // on my screen I'm always player 0
    }
    if (m.t === "move" && phase === "playing" && m.round === round) Duel.receive(m);
  }

  function init(o) {
    ({ cards, toast, copy, store, choices, picked, format: wanted } = o);
    by = new Map(cards.map(c => [c.key, c]));
    known = { kind: new Set(cards.flatMap(c => c.kind)), factions: new Set(cards.flatMap(c => c.factions)) };
    $("#vs-name").value = word(store.get("name", ""), 20);
    const join = t => {
      const c = String(t).toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (c.length !== LENGTH) return toast(`A room code is ${LENGTH} letters and numbers.`);
      open(false, c);
    };
    $("#vs-join").onclick = () => join($("#vs-code").value);
    $("#vs-code").addEventListener("keydown", e => { if (e.key === "Enter") join(e.target.value); });
    sheet().addEventListener("click", e => { if (e.target.closest("[data-do=leave]")) leave(); });
    addEventListener("pagehide", () => send({ t: "bye" }));
    return { join, open: () => open(true) };
  }
  return { init, get state() { return { phase, role, code, them, round, verdict, ready: !!mine, theirs: !!theirs }; } };
})();
