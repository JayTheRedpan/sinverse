/* The rules of Turf War, the same as cogs/cards/turf_rules.py in Sini. If a rule
   changes, change it in both.
   No drawing here. A side is a number 0-10, "claw" or "shield". */
const Turf = (() => {
  const SIDES = ["top", "right", "bottom", "left"], SIZE = 3, BOOST = 3;
  const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const ORDER = [0, 1, 0, 1, 1, 0, 1, 0];
  // keyword: [name, what it does]. [Word] is a class, {claw} a symbol, <Pack> a faction
  const ABILITIES = {
    "free_use": [
        "Free Use",
        "Your next [Giantess] or [Sylph] gets +3 on every side."
    ],
    "extraction": [
        "Extraction",
        "Your next <Resistance> card gets +3 on every side."
    ],
    "pack_hunt": [
        "Pack Hunt",
        "+1 on every side for each other <Pack> card you brought, up to +2."
    ],
    "huntress": [
        "Huntress",
        "+1 on every side for each [Toy] on the board when you place this."
    ],
    "iron_grip": [
        "Iron Grip",
        "+1 on every side if you brought a {shield}."
    ],
    "unity": [
        "Unity",
        "Can’t be captured next to another <Resistance> card of yours."
    ],
    "property": [
        "Property of Sin",
        "Cards she captures can’t be taken back."
    ],
    "everybody": [
        "Everybody’s Toy",
        "Your next two [Giantesses] or [Sylphs] get +3 on every side."
    ],
    // the Epics: weak alone, strong with the right cards around them
    "blueprint": [
        "Blueprint",
        "Your other [Sylphs] get +3 on every side."
    ],
    "failed": [
        "Failed Experiment",
        "Your other Common cards get +1 on every side."
    ],
    "growing": [
        "Growing Girl",
        "+1 on every side every turn, in your hand and on the board."
    ],
    "worshippers": [
        "Worshippers",
        "Your [Toys] get +3 on every side, and can’t be captured next to her."
    ]
  };
  const HAND = 5, WORTH = {claw: 9, shield: 6, unity: 2, free_use: 14, everybody: 22, extraction: 14, property: 3, huntress: 1, worshippers: 1, growing: 12};
  const BOOSTS = { free_use: ["big", 1], everybody: ["big", 2], extraction: ["resistance", 1] };
  const symbol = v => v === "claw" || v === "shield";
  const add = (sides, n) => sides.map(v => symbol(v) ? v : Math.min(10, v + n));

  /* cards as they come from the data file -> with everything their team gives them */
  function bring(hand) {
    const keys = new Set(hand.map(c => c.key));
    const out = hand.map(c => {
      c = { ...c, sides: [...c.sides], kws: [...c.kws], bonded: false };
      if (c.bond && keys.has(c.bond.with)) {
        c.bonded = true;
        if (symbol(c.bond.gains)) c.sides[SIDES.indexOf(c.bond.side)] = c.bond.gains;
        else if (!c.kws.includes(c.bond.gains)) c.kws.push(c.bond.gains);
      }
      return c;
    });
    const shields = out.some(c => c.sides.includes("shield"));
    const pack = out.map(c => c.pack || c.kws.includes("pack_hunt"));
    const packs = pack.filter(Boolean).length;
    out.forEach((c, i) => {
      const others = k => out.some((o, j) => j !== i && o.kws.includes(k));
      let n = 0;
      if (c.sylph && others("blueprint")) n += BOOST;
      if (c.toy && others("worshippers")) n += BOOST;
      if (c.rarity === "Common" && others("failed")) n += 1;
      if (c.kws.includes("iron_grip") && shields) n += 1;
      if (c.kws.includes("pack_hunt")) n += Math.min(2, packs - pack[i]);
      c.base = c.sides;
      c.sides = add(c.sides, n);
    });
    return out;
  }

  /* ---- hands: one Epic or Legendary, no doubles except faction cards */
  const top = c => c.rarity === "Epic" || c.rarity === "Legendary";
  function fits(card, hand) {
    if (hand.length >= HAND) return false;
    if (hand.filter(c => c.key === card.key).length >= (card.key.startsWith("custom:") ? 2 : 1)) return false;
    return !top(card) || !hand.some(top);
  }
  /* roughly how strong some cards are together */
  function worth(hand) {
    const team = bring(hand), toys = team.filter(c => c.toy).length, allies = team.filter(c => c.resistance).length;
    let total = 0;
    for (const c of team) {
      for (const v of c.sides) total += WORTH[v] ?? v;
      for (const k of c.kws)
        if (allies > 1 || (k !== "unity" && k !== "extraction")) total += WORTH[k] ?? 0;
      if (c.kws.includes("huntress")) total += 2 * toys;
    }
    return total;
  }
  /* complete a hand with whatever helps it most each time */
  function fill(hand, pool) {
    hand = [...hand];
    while (hand.length < HAND) {
      let best = null;
      for (const c of pool) if (fits(c, hand)) {
        const w = worth([...hand, c]);
        if (!best || w > best[0] || (w === best[0] && c.name > best[1].name)) best = [w, c];
      }
      if (!best) break;
      hand.push(best[1]);
    }
    return hand;
  }
  /* a hand for Sini: the best team from a dozen random cards */
  function randomHand(pool) {
    const mix = [...pool];
    for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
    return fill(fill([], mix.slice(0, 12)), mix);
  }

  function beside(i, d) {
    const x = i % SIZE + STEP[d][0], y = Math.floor(i / SIZE) + STEP[d][1];
    return x >= 0 && x < SIZE && y >= 0 && y < SIZE ? y * SIZE + x : null;
  }

  class Match {
    constructor(hands, { first, blocked, gold } = {}) {
      const r = n => Math.floor(Math.random() * n);
      this.cells = Array(9).fill(null);
      this.blocked = blocked ?? r(9);
      this.gold = gold;
      while (this.gold == null || this.gold === this.blocked) this.gold = r(9);
      this.hands = hands.map(bring);
      this.boosts = [{ big: 0, resistance: 0 }, { big: 0, resistance: 0 }];
      const a = first ?? r(2);
      this.order = ORDER.map(x => x === 0 ? a : 1 - a);
      this.turn = 0;
    }
    get over() { return this.turn >= this.order.length; }
    get team() { return this.over ? null : this.order[this.turn]; }
    points(i) { return i === this.gold ? 2 : 1; }
    score() {
      const s = [0, 0];
      this.cells.forEach((c, i) => { if (c) s[c.team] += this.points(i); });
      return s;
    }
    empty() { return this.cells.flatMap((c, i) => c || i === this.blocked ? [] : [i]); }
    around(cells, i) {
      return [0, 1, 2, 3].map(d => [d, beside(i, d)]).filter(([, j]) => j !== null && cells[j]);
    }
    safe(i, cells = this.cells) {
      const c = cells[i];
      if (c.locked) return true;
      const friends = this.around(cells, i).map(([, j]) => cells[j]).filter(f => f.team === c.team).map(f => f.c);
      return (c.c.kws.includes("unity") && friends.some(f => f.resistance)) ||
        (c.c.toy && friends.some(f => f.kws.includes("worshippers")));
    }
    boosted(card, team) {
      return ["resistance", "big"].find(k => card[k] && this.boosts[team][k]) ?? null;
    }
    ready(card, team) {
      let n = this.boosted(card, team) ? BOOST : 0;
      if (card.kws.includes("huntress")) n += this.cells.filter(c => c && c.c.toy).length;
      if (card.kws.includes("growing")) n += this.cells.filter(Boolean).length;      // one card is placed every turn
      return add(card.sides, n);
    }
    /* What placing a card here would do, on a copy of the board */
    put(i, card, team) {
      const cells = [...this.cells], sides = this.ready(card, team), met = [];
      for (const [d, j] of this.around(cells, i)) {
        if (cells[j].team === team) continue;
        const a = sides[d], b = cells[j].sides[(d + 2) % 4];
        const wins = a !== "shield" && b !== "shield" &&
          (a === "claw" || a > (b === "claw" ? 0 : b));
        met.push({ side: d, tile: j, how: !wins ? "held" : this.safe(j, cells) ? "safe" : "took" });
      }
      cells.forEach((c, j) => { if (c?.c.kws.includes("growing")) cells[j] = { ...c, sides: add(c.sides, 1) }; });      // the turn is over
      cells[i] = { c: card, team, sides, locked: false };
      const took = met.filter(m => m.how === "took").map(m => m.tile);
      for (const j of took) cells[j] = { ...cells[j], team, locked: card.kws.includes("property") };
      return { cells, took, met, sides };
    }
    play(index, tile) {
      if (this.over || !this.empty().includes(tile)) throw Error("that tile can't be used");
      const team = this.team, [card] = this.hands[team].splice(index, 1);
      const r = this.put(tile, card, team), used = this.boosted(card, team);
      this.cells = r.cells;
      if (used) this.boosts[team][used]--;
      for (const k of card.kws) if (BOOSTS[k]) this.boosts[team][BOOSTS[k][0]] += BOOSTS[k][1];
      this.turn++;
      return { ...r, card, team, tile, used };
    }
    judge(cells, team, caution) {
      let total = 0;
      cells.forEach((c, i) => {
        if (!c) return;
        let safe = 1;
        if (!this.safe(i, cells)) for (let d = 0; d < 4; d++) {
          const j = beside(i, d);
          if (j !== null && j !== this.blocked && !cells[j]) {
            const v = { claw: 0, shield: 10 }[c.sides[d]] ?? c.sides[d];
            safe *= 1 - caution * Math.min(1, (10 - v) * .055);
          }
        }
        const worth = (2 * safe - 1) * this.points(i);
        total += c.team === team ? worth : -worth;
      });
      return total;
    }
    /* Sini's move: [card index, tile]. More sloppiness = easier to beat */
    choose(sloppiness) {
      const t = this.team, n = this.order.length, hand = this.hands[t];
      const caution = this.turn < n - 1 ? .1 + .9 * (1 - this.turn / n) : 0;
      let best = null;
      hand.forEach((card, i) => {
        const rest = hand.filter((_, q) => q !== i);
        let gain = 0;
        for (const k of card.kws) if (BOOSTS[k])
          gain += Math.min(BOOSTS[k][1], rest.filter(c => c[BOOSTS[k][0]]).length);
        if (this.boosted(card, t)) gain--;
        for (const tile of this.empty()) {
          const v = this.judge(this.put(tile, card, t).cells, t, caution) + .8 * caution * gain +
            sloppiness * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
          if (!best || v > best[0]) best = [v, i, tile];
        }
      });
      return best.slice(1);
    }
  }
  return { SIDES, HAND, ABILITIES, Match, bring, symbol, fits, fill, worth, randomHand };
})();
if (typeof module !== "undefined") module.exports = Turf;
