/* The Climb: the rules of a run, with no drawing (that's climb-ui.js) and no rule changes
   to the duel itself (that's engine.js, shared with Sini).

   A run is one plain object, saved as JSON after every step:
     sig      your signature card: { name, species, cls, art, sides, kw, faction, bond }
     roster   the other cards you can bring: real card keys, or { made: {...} } rookies
     team     which four of the roster come to the next duel (indexes into roster)
     nerve    your HP. Every duel costs what the opponent scored, win or lose. 0 ends the run
     coins    for the shop
     district 0, 1, 2: which city (PLACES)
     map      this city's stops and the roads between them: { nodes: [{ id, row, lane, kind, to }] }
     at       the stop you're standing on (null before the first)     going = the one you're trying
     perks    ids from PERKS      quirks, wins, losses
     wait     what the screen is waiting for: null (the map), or { kind: "reward" | "shop" |
              "rest" | "event" | "over", ... }

   Everything random goes through the rng you pass in, so a run can be simulated
   (the balance numbers below were set that way). Numbers to tune are right here. */
const Climb = (() => {
  const NERVE = 30, ROSTER = 12, DISTRICTS = 3, ROWS = 6, LANES = 3, QUIT_COST = 7;
  const COINS = { duel: 10, hard: 16, boss: 25 }, PRICE = { recruit: 14, better: 20, nerve: 10, train: 12, more: 6, perk: 26 };
  const REST = 8, BOSS_HEAL = 10, SHOP_HEAL = 7;
  const START = { you: [2, 2, 2, 2], rookie: [3, 2, 2, 3] };
  /* How well each city's opponents play (Sini's sloppiness: lower is sharper), by row; the last is the boss */
  const PLAY = [[3.4, 3.0, 2.6, 2.2, 2.0, 1.9, 1.7], [1.4, 1.3, 1.2, 1.1, 1.0, .9, .7], [.9, .8, .7, .6, .5, .4, .3]];
  /* Faction duels: some stops belong to a faction, anywhere in the run (never tied to a
     city, so no city pushes you into one). Their crew comes from that faction, the
     board is an ordinary one, and the cards you're offered after are theirs too. */
  const FACTIONS = ["SinCorp", "The Pack", "The Paws", "The Resistance"], FACTION_SHARE = .35, FAVOUR = .3;
  const crew = f => f.replace(/^The /, "") + " crew";
  /* The first city is fought against street cards made up here. total = the sum of a
     card's four sides on the first row, +grow per row, +hard for a hard duel. From row
     `real` on, one of the five is a real Common. Later cities use real cards. */
  const STREET = { total: 9, grow: 1.3, hard: 3, real: 3, ease: [3.5, 3, 1.5] };       // ease: the first rows' thugs are weaker by this much, so the opening duels teach instead of punish
  const TIER = [null, { duel: ["Common"], late: ["Common", "Uncommon"], hard: ["Uncommon", "Cherished"], crew: ["Uncommon", "Cherished", "Rare"] },
    { duel: ["Uncommon", "Cherished"], late: ["Cherished", "Rare"], hard: ["Rare"], crew: ["Rare", "Epic"] }];
  /* What you can recruit in each city: [after a duel, after a hard duel or boss] */
  const RECRUITS = [[["Common"], ["Common", "Uncommon"]], [["Uncommon", "Cherished"], ["Cherished", "Rare"]], [["Cherished", "Rare"], ["Rare", "Epic"]]];
  /* The three cities, bottom to top, and who waits at the top of each. Marisol and Alea
     Panthera have their Matriarch. Angora is Sin's, and nobody topples Sin: there you face
     the ones she sends. Each boss has two hands built to work together, picked at random:
     the first card leads, and any card that's missing from the data is filled in. */
  const PLACES = [
    { id: "marisol", name: "Marisol", say: "The island of endless summer.", boss: "canon:hannah", title: "Matriarch of Marisol", teams: [
      ["canon:hannah", "custom:enforcer", "custom:enforcer", "custom:r-labs-caretaker", "custom:r-labs-caretaker"],      // four of SinCorp: a line of three is an Enforcer's Iron Grip
      ["canon:hannah", "custom:tracker", "custom:trapper", "custom:runner", "custom:bruiser"]] },                        // a bonded pair of hunters and two of the Pack
    { id: "alea", name: "Alea Panthera", say: "Neon, gold and loaded dice.", boss: "canon:meg", title: "Matriarch of Alea Panthera", teams: [
      ["canon:meg", "fan:candy", "canon:marian", "fan:dierdra", "custom:enforcer"],                                      // Candy gives Meg a shield, the shield feeds three Iron Grips
      ["canon:meg", "fan:candy", "canon:brandy", "fan:koko", "fan:defect"]] },                                           // two Toys whose Free Use feeds Meg and Brandy
    { id: "angora", name: "Angora", say: "The first city. Cold, ordered, hers.", boss: null, crowd: "Sin’s chosen", title: "Sent by the First Matriarch", teams: [
      ["canon:ardian", "canon:eve", "custom:r-labs-caretaker", "custom:r-labs-caretaker", "canon:hydey"],               // Blueprint and three Loyal Sylphs: hard to keep once taken
      ["canon:leona", "canon:marian", "fan:dierdra", "custom:enforcer", "canon:contra"]] }                               // the bonded enforcers, four Iron Grips and a shield
  ];
  /* the symbols your card can come to wear, and what looks for them */
  const SYMBOLS = [
    { id: "The Pack", say: "Your card wears the <Pack> symbol, and Pack Hunt counts it. Pack cards turn up more often, and your card can learn Pack Hunt later." },
    { id: "The Resistance", say: "Your card wears the <Resistance> symbol, and Unity counts it. Resistance cards turn up more often, and your card can learn Unity later." },
    { id: "SinCorp", say: "Your card wears the <SinCorp> symbol, and counts in a line for Iron Grip. SinCorp cards turn up more often, and your card can learn Iron Grip later." },
    { id: "The Paws", say: "Your card wears the <Paws> symbol, and Flank cards can pin an enemy against it. Paws cards turn up more often, and your card can learn Flank later." }
  ];
  /* What your card is, for the whole run. More can hang off these later (a starting
     bonus, rewards only that class sees): everything about a class is in this list. */
  const CLASSES = [
    { id: "Giantess", say: "Towering and sure of herself. Plenty of cards in the city look after their Giantesses." },
    { id: "Sylph", say: "Grown in a lab, tall and rare. Fewer friends, but the ones she has give a lot." },
    { id: "Toy", say: "Small, and at the bottom of the order. The right company keeps a Toy safe, and makes it bite." }
  ];
  const STOPS = { duel: "Duel", hard: "Hard duel", shop: "Shop", rest: "Rest", event: "Event", boss: "Boss" };
  /* which stops can show up on each row of a city (row 0 is the single first stop), with
     how likely each is */
  const ROWS_OF = [{ duel: 1 }, { duel: 1 }, { duel: 3, hard: 1, shop: 1 }, { duel: 2, hard: 2, shop: 1, rest: 1 }, { duel: 2, hard: 2, shop: 1 }, { rest: 2, shop: 1, duel: 1 }];
  const PATHS = [
    { id: "pack", name: "Learn Pack Hunt", kw: "pack_hunt", faction: "The Pack" },
    { id: "resistance", name: "Learn Unity", kw: "unity", faction: "The Resistance" },
    { id: "grip", name: "Learn Iron Grip", kw: "iron_grip", faction: "SinCorp" },
    { id: "huntress", name: "Learn Flank", kw: "huntress", faction: "The Paws" },
    // what your class can learn, whatever faction you're in: its two own abilities
    { id: "crush", name: "Learn Crush", kw: "crush", cls: "Giantess" }, { id: "macro", name: "Learn Macro", kw: "macro", cls: "Giantess" },
    { id: "free_use", name: "Learn Free Use", kw: "free_use", cls: "Toy" }, { id: "underdog", name: "Learn Underdog", kw: "underdog", cls: "Toy" },
    { id: "loyal", name: "Learn Loyal", kw: "loyal", cls: "Sylph" }, { id: "devoted", name: "Learn Devoted", kw: "devoted", cls: "Sylph" }
  ];
  /* Quirks: a gain with a cost. add = [top, right, bottom, left] */
  const QUIRKS = [
    { id: "topheavy", name: "Top-heavy", say: "+3 top, −2 bottom.", add: [3, 0, -2, 0] },
    { id: "lowblow", name: "Low blow", say: "+3 bottom, −2 top.", add: [-2, 0, 3, 0] },
    { id: "lefty", name: "Lefty", say: "+3 left, −2 right.", add: [0, -2, 0, 3] },
    { id: "righty", name: "Righty", say: "+3 right, −2 left.", add: [0, 3, 0, -2] },
    { id: "reckless", name: "Reckless", say: "+1 on every side, but you lose 8 Nerve now.", add: [1, 1, 1, 1], nerve: -8 },
    { id: "careful", name: "Careful", say: "−1 on every side, but you get 12 Nerve back.", add: [-1, -1, -1, -1], nerve: 12 }
  ];
  /* Perks last the whole run. The ones that change the board itself come later: they
     need new rules in engine.js. */
  const PERKS = [
    { id: "first", name: "Opening move", say: "Before every duel, you choose who plays first." },
    { id: "pockets", name: "Deep pockets", say: "Half again as many coins from every win." },
    { id: "wind", name: "Second wind", say: "Every win gives 2 Nerve back." }
  ];

  const num = v => Number.isInteger(v), clamp = v => Math.max(0, Math.min(10, v));
  const pick = (rng, list) => list[Math.floor(rng() * list.length)];
  const mix = (rng, list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const weighed = (rng, odds) => { const all = Object.entries(odds); let n = rng() * all.reduce((s, [, w]) => s + w, 0); for (const [k, w] of all) if ((n -= w) < 0) return k; return all[0][0]; };
  const plain = (key, name, sides, extra = {}) => ({ key, name, rarity: "Common", plays: true, sides, kws: [], bond: null, toy: false, sylph: false, big: false, pack: false, resistance: false,
    factions: [], kind: [], cls: "", species: "", role: "", tall: "", text: [], face: "", full: "", wiki: null, custom: true, ...extra });

  /* ------------------------------------------------------------------ the cards -- */
  /* Your card has no rarity of its own. Its frame follows how strong it has become, so
     it looks the part; nothing in the rules reads it. */
  const power = sides => sides.reduce((n, v) => n + (num(v) ? v : 8), 0);
  const look = sides => { const p = power(sides); return p < 14 ? "Common" : p < 20 ? "Uncommon" : p < 26 ? "Rare" : p < 32 ? "Epic" : "Legendary"; };
  /* your signature card as the duel and the card drawing want it */
  function sigCard(run, by = new Map()) {
    const s = run.sig, mate = s.bond && by.get(s.bond.with), bond = mate ? { ...s.bond, name: mate.name } : null;
    return plain("run:me", s.name, [...s.sides], { sil: "hero", plainScene: true, face: s.art || "", full: s.art || "", solid: !!s.solid, rarity: look(s.sides), kws: s.kw ? [s.kw] : [], bond, toy: s.cls === "Toy", sylph: s.cls === "Sylph", big: s.cls === "Giantess" || s.cls === "Sylph",
      pack: s.faction === "The Pack", resistance: s.faction === "The Resistance", factions: s.faction ? [s.faction] : [], kind: s.cls ? [s.cls] : [], cls: s.cls, species: s.species,
      text: typeof CardData === "undefined" ? [] : CardData.text({ keyword: s.kw, bond }, bond ? { [bond.with]: bond.name } : {}) });
  }
  const rosterCard = (r, i, by) => r.key ? by.get(r.key) : plain(`run:r${i}`, r.made.name, [...r.made.sides], { sil: "rookie" });
  const roster = (run, by) => run.roster.map((r, i) => rosterCard(r, i, by));
  /* the five you bring: your card, then the four picked */
  const hand = (run, by) => [sigCard(run, by), ...run.team.map(i => i != null && run.roster[i] && rosterCard(run.roster[i], i, by)).filter(Boolean)];
  /* let a card go, to make room. Never below four, so you can always field a hand */
  function dismiss(run, i) {
    if (run.roster.length <= 4 || !run.roster[i]) return false;
    if (run.sig.bond?.with === run.roster[i].key) run.sig.bond = null;
    run.roster.splice(i, 1); run.team = run.team.map(x => x == null || x === i ? null : x > i ? x - 1 : x);        // their place in your hand stays empty
    return true;
  }

  /* -------------------------------------------------------------------- the map -- */
  /* One city: a single first stop, ROWS rows of stops in LANES lanes with roads that
     split and join again, then the boss. A road only goes straight up or one lane over,
     and roads never cross. */
  function chart(rng) {
    const nodes = [], at = {}, node = (row, lane) => at[`${row}:${lane}`] ??= nodes[nodes.push({ id: nodes.length, row, lane, kind: "duel", to: [] }) - 1];
    const mid = Math.floor(LANES / 2), roads = [];              // roads[row] = [[from lane, to lane]]
    node(0, mid);
    for (let walker = 0; walker < LANES + 1; walker++) {
      let lane = mid;
      for (let row = 1; row < ROWS; row++) {
        const taken = roads[row] ??= [], from = lane;
        const fine = to => to >= 0 && to < LANES && !taken.some(([a, b]) => (a < from && b > to) || (a > from && b < to));
        // the first walkers spread out, so a city always has a left, a middle and a right way through
        const want = row === 1 && walker < LANES ? [walker] : mix(rng, [from - 1, from, from + 1]);
        lane = want.find(fine) ?? from;
        if (!taken.some(([a, b]) => a === from && b === lane)) taken.push([from, lane]);
        const a = node(row - 1, from), b = node(row, lane);
        if (!a.to.includes(b.id)) a.to.push(b.id);
      }
    }
    for (const n of nodes) {
      n.kind = weighed(rng, ROWS_OF[n.row]); n.to.sort((x, y) => nodes[x].lane - nodes[y].lane);
      if (n.row > 0 && (n.kind === "duel" || n.kind === "hard") && rng() < FACTION_SHARE) n.faction = pick(rng, FACTIONS);
    }
    const boss = { id: nodes.length, row: ROWS, lane: mid, kind: "boss", to: [] };
    for (const n of nodes) if (n.row === ROWS - 1) n.to.push(boss.id);
    nodes.push(boss);
    return { nodes };
  }
  /* where you can go from here */
  const choices = run => (run.at == null ? [run.map.nodes[0]] : run.map.nodes[run.at].to.map(i => run.map.nodes[i]));
  const row = run => (run.going != null ? run.map.nodes[run.going].row : run.at == null ? 0 : run.map.nodes[run.at].row + 1);

  /* ------------------------------------------------------------------- the run -- */
  function start({ name, species = "", cls = "", art = "", solid = false }, rng = Math.random) {
    return { v: 2, sig: { name: String(name || "You").slice(0, 24), species: String(species).slice(0, 30), cls: CLASSES.some(c => c.id === cls) ? cls : "", art, solid, sides: [...START.you], kw: null, faction: null, bond: null },
      roster: [0, 1, 2, 3].map(() => ({ made: { name: "Rookie", sides: [...START.rookie] } })), team: [0, 1, 2, 3], nerve: NERVE, coins: 0, district: 0, map: chart(rng), at: null, going: null,
      perks: [], quirks: [], wins: 0, losses: 0, wait: null, over: null };
  }
  const has = (run, perk) => run.perks.includes(perk);

  /* who you fight at a stop: { name, title, hand, play, kind } */
  function foe(run, kind, cards, rng = Math.random, faction = null) {
    const d = run.district, theirs = c => c.factions.includes(faction), about = faction ? "A faction duel" : "", r = row(run), play = PLAY[d][Math.min(r, ROWS)] - (kind === "hard" ? .2 : 0), real = cards.filter(c => c.plays), of = list => real.filter(c => list.includes(c.rarity));
    if (kind === "boss") {
      const place = PLACES[d], team = pick(rng, place.teams).map(k => real.find(c => c.key === k)).filter(Boolean);
      const pool = mix(rng, d === 0 ? of(["Common"]) : of(TIER[d].crew)).filter(c => !team.includes(c));
      const cards5 = team.length === 5 ? team : Turf.fill(team, pool);
      return { name: place.crowd ?? cards5[0].name, title: place.title, kind, play, hand: cards5 };
    }
    if (d === 0) {
      const total = STREET.total + STREET.grow * r + (kind === "hard" ? STREET.hard : 0) - (d === 0 ? STREET.ease[r] ?? 0 : 0);
      const made = [0, 1, 2, 3, 4].map(i => {
        const sides = [0, 0, 0, 0];
        for (let k = Math.round(total + rng() * 2 - 1); k > 0; k--) sides[Math.floor(rng() * 4)]++;
        return plain(`foe:${i}`, "Thug", sides.map(clamp), { sil: "tough" });
      });
      const n = faction ? (r >= STREET.real ? 2 : 1) + (kind === "hard") : r >= STREET.real ? (kind === "hard" ? 2 : 1) : 0;      // the first real cards show up; a faction sends its own early
      const sent = n ? mix(rng, of(["Common"]).filter(c => !faction || theirs(c))).slice(0, n) : [];      // a faction may not have that many: never leave the crew short
      made.splice(0, sent.length, ...sent);
      return { name: faction ? crew(faction) : kind === "hard" ? "A rough crew" : "A street crew", title: about, kind, play, hand: made, faction };
    }
    const t = TIER[d], pool = of(kind === "hard" ? [...t.late, ...t.hard] : r >= 3 ? t.late : t.duel), wide = pool.length >= 8 ? pool : real;
    if (faction) return { name: crew(faction), title: about, kind, play, hand: Turf.fill(Turf.fill([], mix(rng, wide.filter(theirs))), mix(rng, wide)), faction };
    return { name: kind === "hard" ? "A hardened crew" : "A rival crew", title: "", kind, play, hand: Turf.randomHand(wide) };
  }

  /* ---------------------------------------------------------------- rewards -- */
  /* Each reward is { kind, name, say, ... }. Some need a choice from the player before
     they can be applied: needs = "sides2" (two sides), "side" (one side). */
  const open = run => [0, 1, 2, 3].filter(i => num(run.sig.sides[i]) && run.sig.sides[i] < 10);
  const symbols = run => run.sig.sides.filter(v => !num(v)).length;
  const rookies = run => run.roster.filter(r => r.made).length;
  function recruit(run, cards, rng, better, faction = null) {
    const mine = new Set(run.roster.map(r => r.key)), all = cards.filter(c => c.plays && !mine.has(c.key) && !PLACES.some(p => p.boss === c.key) && RECRUITS[run.district][better ? 1 : 0].includes(c.rarity));
    faction ??= run.sig.faction && rng() < FAVOUR ? run.sig.faction : null;        // your card's own faction turns up a little more often
    const own = faction ? all.filter(c => c.factions.includes(faction)) : [], pool = own.length ? own : all;        // after a faction duel, that faction's cards if there are any
    const c = pool.length ? pick(rng, pool) : null;
    return c && { kind: "recruit", name: `Recruit ${c.name}`, say: `${c.rarity}. Joins your roster.`, key: c.key };
  }
  const train = run => open(run).length > 0 && { kind: "train", name: "Training", say: "+1 on two sides of your card.", needs: "sides2" };
  const lesson = run => open(run).length > 0 && { kind: "train", name: "A lesson", say: "+1 on one side of your card.", needs: "side" };
  const symbol = (run, rng) => symbols(run) < 2 && (s => ({ kind: "symbol", name: s === "claw" ? "Claws" : "A shield", symbol: s, needs: "side",
    say: s === "claw" ? "One side becomes a claw for good: it always takes the card next to it, but defends as 0." : "One side becomes a shield for good: it can't be taken from there, but can't take either." }))(pick(rng, ["claw", "shield"]));
  /* a faction's ability is only taught to its own: your card has to have joined first */
  /* ...and your class teaches its own two from the start. A card has one ability, so this is only offered until it has one. */
  const path = (run, rng = Math.random) => !run.sig.kw && (p => p && ({ kind: "path", name: p.name, say: `Your card gets ${Turf.ABILITIES[p.kw][0]}: ${Turf.ABILITIES[p.kw][1]}`, path: p.id }))(
    (list => list.length ? pick(rng, list) : null)(PATHS.filter(p => p.cls ? p.cls === run.sig.cls : p.faction === run.sig.faction)));
  function mentor(run, cards, rng) {
    const by = new Map(cards.map(c => [c.key, c])), real = run.roster.filter(r => r.key && by.has(r.key)), free = [0, 1, 2, 3].filter(i => num(run.sig.sides[i]));
    if (!real.length || !free.length) return null;
    const m = by.get(pick(rng, real).key), side = pick(rng, free), gains = pick(rng, ["claw", "shield"]);
    return { kind: "mentor", name: `A bond with ${m.name}`, say: `${m.name} is already on your team. While ${m.name} is in your hand, your ${Turf.SIDES[side]} side becomes a ${gains}.${run.sig.bond ? " Replaces the bond you have." : ""}`, key: m.key, side, gains };
  }
  /* Joining a faction. The more of a faction's cards you've gathered, the likelier it's the one that asks, and (see rewards)
     the likelier the offer turns up at all: a team of SinCorp cards gets noticed by SinCorp. */
  const gathered = (run, cards) => { const by = new Map(cards.map(c => [c.key, c])), n = {}; for (const r of run.roster) for (const f of by.get(r.key)?.factions ?? []) n[f] = (n[f] || 0) + 1; return n; };
  function colours(run, rng, cards = []) {
    if (run.sig.faction) return null;
    const n = gathered(run, cards), weight = SYMBOLS.map(f => 1 + ((n[f.id] || 0) >= 2 ? 3 * n[f.id] ** 2 : 0));        // one card of a faction changes nothing: it takes two to be noticed
    let at = rng() * weight.reduce((a, b) => a + b, 0), f = SYMBOLS[0];
    for (let i = 0; i < SYMBOLS.length; i++) { at -= weight[i]; if (at < 0) { f = SYMBOLS[i]; break; } }
    return { kind: "faction", name: `Join ${f.id}`, say: f.say, faction: f.id };
  }
  const perk = (run, rng) => (list => list.length ? (p => ({ kind: "perk", name: p.name, say: p.say, perk: p.id }))(pick(rng, list)) : null)(PERKS.filter(p => !has(run, p.id)));
  const quirk = (run, rng) => (q => ({ kind: "quirk", name: q.name, say: q.say, quirk: q.id }))(pick(rng, QUIRKS));
  const rest = (n = REST) => ({ kind: "nerve", name: "Catch your breath", say: `Get ${n} Nerve back.`, nerve: n });

  /* After a win your card always grows a little, whatever else you take: +1 on one of
     two sides, drawn at random so no two runs build the same card. A hard duel gives +2. */
  function growth(run, kind, rng) {
    const sides = mix(rng, open(run)).slice(0, 2).sort();
    return sides.length ? { sides, by: kind === "hard" ? 2 : 1 } : null;
  }
  const grow = (run, side, by) => { if (num(run.sig.sides[side])) run.sig.sides[side] = clamp(run.sig.sides[side] + by); };
  /* three different things to choose from after a win. A card is always one of them */
  function rewards(run, kind, cards, rng = Math.random) {
    /* Two cards to choose between, so every win is a team decision, and one thing that isn't a card */
    const better = kind !== "duel", out = [], kinds = new Set(), seen = new Set();
    const faction = run.map.nodes[run.going]?.faction ?? null;
    for (let tries = 0; tries < 12 && out.length < 2; tries++) { const r = recruit(run, cards, rng, better, tries < 8 ? faction : null); if (r && !seen.has(r.key)) { seen.add(r.key); out.push(r); } }
    kinds.add("recruit");
    const menu = mix(rng, [() => mentor(run, cards, rng), () => perk(run, rng), () => colours(run, rng, cards), () => path(run, rng),
      ...(better ? [() => symbol(run, rng), () => symbol(run, rng)] : []), ...(run.nerve <= NERVE * .4 ? [() => rest()] : [])]);
    /* With two or more cards of one faction and no faction of your own yet, the offer to join comes first more often. Each time
       you're offered a faction and take something else, that extra chance halves, so it never crowds out the other rewards. */
    const most = Math.max(0, ...Object.values(gathered(run, cards)));
    if (!run.sig.faction && most >= 2 && rng() < Math.min(.8, .2 * most) * .5 ** (run.passed || 0)) menu.unshift(() => colours(run, rng, cards));
    for (const make of menu) {
      const r = make();
      if (r && !kinds.has(r.kind)) { kinds.add(r.kind); out.push(r); }
      if (out.length === 3) break;
    }
    return out;
  }
  /* put a chosen reward into the run. choice = the sides picked, for the ones that ask.
     false = it couldn't be taken (a recruit with a full roster) */
  function apply(run, r, choice = []) {
    const s = run.sig;
    if (r.kind !== "faction" && run.wait?.kind === "reward" && run.wait.options?.some(o => o.kind === "faction")) run.passed = (run.passed || 0) + 1;        // offered a faction, took something else
    if (r.kind === "recruit") {
      /* A new card takes a Rookie's place if you still have one, the one in your hand first,
         and goes straight into your hand. With no Rookies left they join the bench (or a gap). */
      const held = run.team.find(i => i != null && run.roster[i]?.made), rookie = held ?? run.roster.findIndex(x => x.made);
      let i = rookie;
      if (rookie >= 0) run.roster[rookie] = { key: r.key };
      else { if (run.roster.length >= ROSTER) return false; i = run.roster.push({ key: r.key }) - 1; }
      if (!run.team.includes(i)) { const gap = run.team.indexOf(null); if (gap >= 0) run.team[gap] = i; else if (run.team.length < 4) run.team.push(i); }
      run.swapped = rookie >= 0;
    }
    else if (r.kind === "train") for (const i of choice.slice(0, r.needs === "side" ? 1 : 2)) grow(run, i, 1);
    else if (r.kind === "symbol") { if ([0, 1, 2, 3].includes(choice[0])) { s.sides[choice[0]] = r.symbol; if (s.bond?.side === Turf.SIDES[choice[0]]) s.bond = null; } }
    else if (r.kind === "path") { const p = PATHS.find(x => x.id === r.path); s.kw = p.kw; if (p.faction) s.faction ??= p.faction; }
    else if (r.kind === "faction") { if (SYMBOLS.some(f => f.id === r.faction)) s.faction = r.faction; }
    else if (r.kind === "mentor") s.bond = { with: r.key, gains: r.gains, side: Turf.SIDES[r.side] };
    else if (r.kind === "perk") { if (!has(run, r.perk)) run.perks.push(r.perk); }
    else if (r.kind === "quirk") { const q = QUIRKS.find(x => x.id === r.quirk); s.sides = s.sides.map((v, i) => num(v) ? clamp(v + q.add[i]) : v); run.nerve = Math.min(NERVE, run.nerve + (q.nerve || 0)); run.quirks.push(q.id); }
    else if (r.kind === "nerve") run.nerve = Math.min(NERVE, run.nerve + r.nerve);
    if (run.nerve <= 0) { run.nerve = 0; run.over = "lost"; }
    return true;
  }

  /* ------------------------------------------------------------------ moving on -- */
  /* setting off for a stop. A fight is settled by fought(); anything else opens its screen */
  function enter(run, id, cards, rng = Math.random) {
    const n = run.map.nodes[id];
    if (!n || !choices(run).includes(n)) return null;
    run.going = id;
    if (n.kind === "rest") run.wait = { kind: "rest", options: [rest(), train(run)].filter(Boolean) };
    else if (n.kind === "shop") run.wait = { kind: "shop", options: stock(run, cards, rng) };
    return n;
  }
  /* A duel ended. theirs = the points the opponent scored: that's what it costs you in
     Nerve, win or lose. A loss gets you nothing and leaves you where you were. */
  function fought(run, won, theirs, cards, rng = Math.random) {
    const kind = run.map.nodes[run.going].kind, cost = Math.max(0, theirs);
    run.nerve -= cost; run.last = { won, cost };
    if (!won) run.losses++;
    if (run.nerve <= 0) { run.nerve = 0; run.over = "lost"; run.wait = { kind: "over" }; return; }
    if (!won) { run.going = null; return; }
    run.wins++; run.coins += Math.round(COINS[kind] * (has(run, "pockets") ? 1.5 : 1));
    if (has(run, "wind")) run.nerve = Math.min(NERVE, run.nerve + 2);
    if (kind === "boss") {                    // a Matriarch beaten: your card grows all round, and you get your breath back
      const before = [...run.sig.sides];
      run.sig.sides = run.sig.sides.map(v => num(v) ? clamp(v + 1) : v);
      run.nerve = Math.min(NERVE, run.nerve + BOSS_HEAL);
      if (run.district === DISTRICTS - 1) { run.over = "won"; run.wait = { kind: "over" }; return; }
      run.wait = { kind: "reward", from: kind, boss: { before, heal: BOSS_HEAL }, options: rewards(run, kind, cards, rng) };
      return;
    }
    run.wait = { kind: "reward", from: kind, grow: growth(run, kind, rng), options: rewards(run, kind, cards, rng) };
  }
  /* leaving a duel half-way counts as losing it */
  const quit = run => { run.losses++; run.going = null; run.nerve -= QUIT_COST; if (run.nerve <= 0) { run.nerve = 0; run.over = "lost"; run.wait = { kind: "over" }; } };
  /* done with this stop: you're standing on it now. After a boss, the next city */
  function onward(run, rng = Math.random) {
    run.wait = null;
    if (run.over) { run.wait = { kind: "over" }; return; }
    const n = run.map.nodes[run.going];
    run.going = null;
    if (!n) return;
    if (n.kind !== "boss") { run.at = n.id; (run.path ??= []).push(n.id); return; }
    run.district++; run.at = null; run.path = []; run.map = chart(rng);
  }
  /* What a shop has: three cards on the top shelf (one of them better, one of the three
     at half price), and under them a perk, a lesson for your card (dearer every time you
     buy one in a run) and a breather. Each can be bought once. */
  function stock(run, cards, rng) {
    const seen = new Set(), shelf = [];
    for (const better of [false, false, true]) for (let tries = 0; tries < 8; tries++) {
      const r = recruit(run, cards, rng, better);
      if (r && !seen.has(r.key)) { seen.add(r.key); shelf.push({ ...r, cost: better ? PRICE.better : PRICE.recruit, shelf: "card" }); break; }
    }
    if (shelf.length) { const s = pick(rng, shelf); s.was = s.cost; s.cost = Math.ceil(s.cost / 2); }
    const extra = [[perk(run, rng), PRICE.perk], [lesson(run), PRICE.train + PRICE.more * (run.lessons || 0)], [rest(SHOP_HEAL), PRICE.nerve]];
    return [...shelf, ...extra.filter(([o]) => o).map(([o, cost]) => ({ ...o, cost, shelf: "counter" }))];
  }
  /* buying in the shop: true if it went through (the caller applies it) */
  const buy = (run, item) => run.coins >= item.cost && (run.coins -= item.cost, item.kind === "train" && (run.lessons = (run.lessons || 0) + 1), true);
  /* does the opponent go first, by the luck of the draw? You always do with the perk */
  const setup = run => ({ ...(has(run, "first") ? { first: run.second ? 1 : 0 } : {}) });        // a faction duel is fought on an ordinary board: the ×2 is worth 2 to anyone

  return { NERVE, ROSTER, DISTRICTS, ROWS, LANES, STOPS, PERKS, QUIRKS, PATHS, PLACES, CLASSES, SYMBOLS, FACTIONS, QUIT_COST,
    start, chart, choices, row, enter, foe, rewards, growth, grow, apply, fought, quit, onward, buy, setup, sigCard, roster, hand, dismiss, has, look, power };
})();
if (typeof module !== "undefined") module.exports = Climb;
