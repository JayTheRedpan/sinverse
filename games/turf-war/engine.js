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
    // the data still calls this one "huntress": it used to be another ability under that name
    "huntress": [
        "Flank",
        "Captures an enemy caught between this and another <Paws> card of yours, in any direction."
    ],
    // the Giantesses' two: only they have these, as Free Use and Underdog are the Toys'
    "crush": [
        "Crush",
        "A {shield} counts as 0 against this card."
    ],
    "macro": [
        "Macro",
        "When placed, if her {claw} points at an empty space (not the ×2), the {stomp} moves there."
    ],
    // the Sylphs' own
    "devoted": [
        "Devoted",
        "Gains {lock} while next to a [Giantess] of yours."
    ],
    "loyal": [
        "Loyal",
        "All his sides are 0 while the enemy holds him."
    ],
    "iron_grip": [
        "Iron Grip",
        "When this completes a row or column of <SinCorp> cards, capture one enemy card anywhere on the board."
    ],
    "underdog": [
        "Underdog",
        "Also captures an 8 or higher."
    ],
    "unity": [
        "Unity",
        "Gains {lock} while next to another <Resistance> card of yours."
    ],
    "property": [
        "Property of Sin",
        "Captures every card next to her, whatever the numbers. They gain {lock}."
    ],
    "everybody": [
        "Everybody’s Toy",
        "Your next two cards get +3 on every side."
    ],
    // the Epics: weak alone, strong with the right cards around them
    "blueprint": [
        "Blueprint",
        "Your other [Sylphs] get +2 on every side."
    ],
    "failed": [
        "Failed Experiment",
        "Your other Common cards get +2 on every side."
    ],
    "growing": [
        "Growing Girl",
        "+1 on every side every turn, in your hand and on the board."
    ],
    "island_time": [
        "Island Time",
        "When placed, you may take a card next to her into your hand."
    ],
    "spark": [
        "The Spark",
        "Your other <Resistance> cards get +1 on every side."
    ],
    "house_edge": [
        "House Edge",
        "Her sides capture on a tie."
    ],
    "worshippers": [
        "Worshippers",
        "Your [Toys] get +3 on every side, and gain {lock} while next to her."
    ]
  };
  const HAND = 5, WORTH = {claw: 9, shield: 6, unity: 2, spark: 6, underdog: 7, free_use: 14, everybody: 22, extraction: 14, property: 12, huntress: 1, crush: 3, macro: 3, loyal: 2, devoted: 2, house_edge: 5, island_time: 6, worshippers: 1, growing: 12};
  /* a card changes hands. A Loyal one is 0 on every side (shields and claws too) while it isn't with whoever played it */
  const taken = (cell, team, locked) => {
    const c = { ...cell, team, locked };
    if (cell.c.kws.includes("loyal")) { c.full = cell.full ?? cell.sides; c.own = cell.own ?? cell.team; c.sides = team === c.own ? c.full : [0, 0, 0, 0]; }
    return c;
  };
  const PAWS = "The Paws", paws = c => !!c.factions?.includes(PAWS), corp = c => !!c.factions?.includes("SinCorp");
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8]];
  const might = cell => cell.sides.reduce((n, v) => n + (symbol(v) ? 8 : v), 0);        // how much of a card it is, for picking what Iron Grip takes
  const BOOSTS = { free_use: ["big", 1], everybody: ["any", 2], extraction: ["resistance", 1] };
  const symbol = v => v === "claw" || v === "shield";
  const add = (sides, n) => sides.map(v => symbol(v) ? v : Math.max(0, Math.min(10, v + n)));

  /* cards as they come from the data file -> with everything their team gives them */
  function bring(hand) {
    const keys = new Set(hand.map(c => c.key));
    const out = hand.map(c => {
      c = { ...c, sides: [...c.sides], kws: [...c.kws], bonded: false, plainSides: [...c.sides] };      // plainSides: as printed, for showing what a match added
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
      if (c.sylph && others("blueprint")) n += 2;
      if (c.toy && others("worshippers")) n += BOOST;
      if (c.rarity === "Common" && others("failed")) n += 2;
      if (c.resistance && others("spark")) n += 1;        // The Spark: Libby lifts the rest of the Resistance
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
    const team = bring(hand), hunters = team.filter(paws).length, allies = team.filter(c => c.resistance).length;
    let total = 0;
    for (const c of team) {
      for (const v of c.sides) total += WORTH[v] ?? v;
      for (const k of c.kws)
        if (allies > 1 || (k !== "unity" && k !== "extraction")) total += WORTH[k] ?? 0;
      if (c.kws.includes("huntress")) total += 3 * (hunters - paws(c));        // Flank needs another of The Paws
      if (c.kws.includes("iron_grip") && corp(c)) total += [0, 0, 5, 7, 8][Math.min(4, team.filter(corp).length - 1)];        // Iron Grip needs a line of three SinCorp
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
    /* goldFor: a faction's name. The 2-point tile is then that faction's ground: only a
       card of theirs scores 2 on it, anyone else 1. (The Climb's faction duels.) */
    constructor(hands, { first, blocked, gold, goldFor } = {}) {
      this.goldFor = goldFor ?? null;
      const r = n => Math.floor(Math.random() * n);
      this.cells = Array(9).fill(null);
      this.blocked = blocked ?? r(9);
      this.gold = gold;
      while (this.gold == null || this.gold === this.blocked) this.gold = r(9);
      this.hands = hands.map(bring);
      this.boosts = [{ big: 0, resistance: 0, any: 0 }, { big: 0, resistance: 0, any: 0 }];        // any = Jay's: whatever you play next
      const a = first ?? r(2);
      this.order = ORDER.map(x => x === 0 ? a : 1 - a);
      this.turn = 0;
    }
    get over() { return this.turn >= this.order.length; }
    get team() { return this.over ? null : this.order[this.turn]; }
    points(i, cells = this.cells) { return i === this.gold && (!this.goldFor || cells[i]?.c.factions?.includes(this.goldFor)) ? 2 : 1; }
    score() {
      const s = [0, 0];
      this.cells.forEach((c, i) => { if (c) s[c.team] += this.points(i); });
      return s;
    }
    /* Who won: 0 or 1. Most boards can't tie (nine points between two). A faction's
       ground can make it eight, and then whoever holds the ×2 space takes it. */
    winner() {
      const [a, b] = this.score();
      return a !== b ? +(b > a) : this.cells[this.gold]?.team ?? 1 - this.order[0];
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
        (c.c.kws.includes("devoted") && friends.some(f => f.big && !f.sylph)) ||        // Devoted: a Sylph beside his Giantess
        (c.c.toy && friends.some(f => f.kws.includes("worshippers")));
    }
    boosted(card, team) {
      return ["resistance", "big"].find(k => card[k] && this.boosts[team][k]) ?? (this.boosts[team].any ? "any" : null);
    }
    ready(card, team) {
      let n = this.boosted(card, team) ? BOOST : 0;
      if (card.kws.includes("growing")) n += this.cells.filter(Boolean).length;      // one card is placed every turn
      return add(card.sides, n);
    }
    /* What placing a card here would do, on a copy of the board */
    put(i, card, team, target = null, lift = null) {
      const cells = [...this.cells], sides = this.ready(card, team), met = [];
      for (const [d, j] of this.around(cells, i)) {
        if (cells[j].team === team) continue;
        const a = sides[d], there = cells[j].sides[(d + 2) % 4], b = there === "shield" && card.kws.includes("crush") ? 0 : there;        // Crush: a shield is a 0
        const far = beside(j, d), flank = card.kws.includes("huntress") && far !== null && !!cells[far] && cells[far].team === team && paws(cells[far].c);        // Flank: one of The Paws on the other side
        const sin = card.kws.includes("property");        // Property of Sin: what she touches is hers. Only a padlock says no
        const low = b === "claw" ? 0 : b, wins = flank || sin || (a !== "shield" && b !== "shield" &&
          (a === "claw" || (card.kws.includes("house_edge") ? a >= low : a > low) || (card.kws.includes("underdog") && low >= 8)));        // House Edge: a tie is enough. Underdog: so is facing an 8 or higher
        met.push({ side: d, tile: j, how: !wins ? "held" : this.safe(j, cells) ? "safe" : "took", flank: flank && wins, crush: there !== b, under: wins && !flank && !sin && a !== "claw" && !(a > low) && card.kws.includes("underdog") });
      }
      cells.forEach((c, j) => { if (c?.c.kws.includes("growing")) cells[j] = { ...c, sides: add(c.sides, 1) }; });      // the turn is over
      /* Flank also works corner to corner: from a corner, with one of your Paws cards in the
         opposite corner, the enemy in the middle is caught. across = that space, if so. */
      let across = null;
      if (card.kws.includes("huntress") && [0, 2, 6, 8].includes(i) && cells[4] && cells[4].team !== team && cells[8 - i]?.team === team && paws(cells[8 - i].c) && !this.safe(4, cells)) across = 4;
      cells[i] = { c: card, team, sides, locked: false, own: team };
      const took = met.filter(m => m.how === "took").map(m => m.tile);
      if (across !== null) took.push(across);
      for (const j of took) cells[j] = taken(cells[j], team, card.kws.includes("property"));
      /* Iron Grip: this card finished a row or column of SinCorp cards, whoever holds
         the other two. One enemy card anywhere changes hands: the one asked for, or
         else the most valuable. grips = the ones that could be taken. */
      let grip = null, grips = [];
      if (card.kws.includes("iron_grip") && LINES.some(l => l.includes(i) && l.every(j => cells[j] && corp(cells[j].c)))) {
        grips = cells.flatMap((c, j) => c && c.team !== team && !this.safe(j, cells) ? [j] : []);
        if (grips.length) {
          grip = grips.includes(target) ? target : grips.reduce((best, j) => { const v = this.points(j, cells) * 100 + might(cells[j]); return v > best[0] ? [v, j] : best; }, [-1, null])[1];
          cells[grip] = taken(cells[grip], team, card.kws.includes("property"));
        }
      }
      /* Island Time: one card next to her, anyone's and locked or not, may go to the hand
         of whoever played her: theirs to play from then on. lift = its space, -1 for
         nobody; not told, she takes whichever leaves this side's board looking best, or
         nobody. lifts = the ones that could go. back = { card, to } for the hand it goes to. */
      let lifted = null, lifts = [], back = null;
      if (card.kws.includes("island_time")) {
        lifts = this.around(cells, i).map(([, j]) => j);
        if (lifts.includes(lift)) lifted = lift;
        else if (lift !== -1) lifted = lifts.reduce((best, j) => { const v = this.judge(cells.map((c, k) => k === j ? null : c), team, .5); return v > best[0] ? [v, j] : best; }, [this.judge(cells, team, .5), null])[1];
        if (lifted !== null) { back = { card: cells[lifted].c, to: team }; cells[lifted] = null; }
      }
      /* Macro: she stamps where her claw points. If that space is empty, the stomped
         space moves there (never onto the ×2 space, which has to stay in play). With
         more than one claw, the first that points at an empty space: top, right, bottom, left. */
      let stomp = this.blocked;
      if (card.kws.includes("macro")) {
        const d = sides.findIndex((v, d) => { const j = beside(i, d); return v === "claw" && j !== null && !cells[j] && j !== this.blocked && j !== this.gold; });
        if (d >= 0) stomp = beside(i, d);
      }
      return { cells, took: grip === null ? took : [...took, grip], met, sides, grip, grips, across, paw: stomp, lift: lifted, lifts, back };
    }
    play(index, tile, target = null, lift = null) {
      if (this.over || !this.empty().includes(tile)) throw Error("that tile can't be used");
      const team = this.team, [card] = this.hands[team].splice(index, 1);
      const r = this.put(tile, card, team, target, lift), used = this.boosted(card, team);
      this.cells = r.cells; this.blocked = r.paw;
      if (r.back) this.hands[r.back.to].push(r.back.card);
      if (used) this.boosts[team][used]--;
      for (const k of card.kws) if (BOOSTS[k]) this.boosts[team][BOOSTS[k][0]] += BOOSTS[k][1];
      this.turn++;
      return { ...r, card, team, tile, used };
    }
    judge(cells, team, caution, blocked = this.blocked) {
      let total = 0;
      cells.forEach((c, i) => {
        if (!c) return;
        let safe = 1;
        if (!this.safe(i, cells)) for (let d = 0; d < 4; d++) {
          const j = beside(i, d);
          if (j !== null && j !== blocked && !cells[j]) {
            const v = { claw: 0, shield: 10 }[c.sides[d]] ?? c.sides[d];
            safe *= 1 - caution * Math.min(1, (10 - v) * .055);
          }
        }
        const worth = (2 * safe - 1) * this.points(i, cells);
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
          gain += Math.min(BOOSTS[k][1], rest.filter(c => BOOSTS[k][0] === "any" || c[BOOSTS[k][0]]).length);
        if (this.boosted(card, t)) gain--;
        for (const tile of this.empty()) {
          const r = this.put(tile, card, t), v = this.judge(r.cells, t, caution, r.paw) + .8 * caution * gain +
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
