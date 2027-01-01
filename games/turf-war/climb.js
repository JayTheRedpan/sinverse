/* ==========================================================================
   The Climb: the RULES of a run.

   Nothing in this file draws anything (that is climb-ui.js), and nothing in it
   changes how a duel is played (that is engine.js, which Sini shares).

   HOW A RUN IS KEPT
   A run is one plain object. It is saved after every step. Its main parts:

     id        this run's own number. Its reward code is made from it.
     seed      the number all of this run's luck comes from (see THE DICE below)
     daily     the day number, if this is a Daily Climb. Otherwise not there.
     level     "easy", "normal" or "hard"
     sig       your own card: { name, species, cls, art, sides, kws, faction, bond }
     roster    the other cards you can bring: { key } for a real card,
               or { made: { name, sides } } for a rookie
     team      which four of the roster come to the next duel (positions in roster).
               Only one of them may be an Epic or a Legendary: see THE BUILD RULE
     nerve     your health. Every duel costs what the opponent scored. 0 ends the run
     coins     money for the shop
     district  0, 1 or 2: which city you are in (see PLACES)
     map       this city's stops and roads: { nodes: [{ id, row, lane, kind, to }] }
     at        the stop you are standing on (null before the first one)
     going     the stop you are trying to reach right now
     perks, quirks, wins, losses
     wait      what the screen is waiting for: null means the map. Otherwise
               { kind: "reward" | "shop" | "rest" | "over", ... }

   THE DICE
   Nothing here calls Math.random. Every roll comes from a "roller": a function
   that gives the next number in a fixed chain. A roller is started from a seed,
   and the same seed always gives the same chain.

   Each run has one seed. Each event in the run (this city's map, the enemy at
   this stop, the shop at this stop) gets its own roller, made from the run's
   seed plus a label such as "shop:1:7" (city 1, stop 7). So:
     - the same run always meets the same enemy and the same shop at a stop,
       however often the page is reloaded or copied to another tab;
     - two players with the same seed climb the same cities. That is the
       Daily Climb: its seed is made from the date.

   Every function that rolls also accepts a roller of your own as an argument.
   Tests use that to play thousands of runs.

   The numbers to tune are all at the top, in SETTINGS.
   ========================================================================== */
const Climb = (() => {

  /* ====================================================================
     SETTINGS
     ==================================================================== */

  const NERVE = 30;              // not used by the rules any more (each level sets its own). Kept for older pages
  const ROSTER = 12;             // the most cards you can hold besides your own
  const DISTRICTS = 3;           // how many cities
  const ROWS = 6;                // rows of stops in a city, before the boss
  const LANES = 3;               // stops side by side in a row
  const QUIT_COST = 7;           // Nerve lost for walking out of a duel

  // Coins for winning each kind of duel.
  const COINS = { duel: 5, hard: 9, boss: 15 };

  // Shop prices. "more" is added to a lesson's price each time you buy one.
  const PRICE = { recruit: 14, better: 20, legend: 34, nerve: 10, train: 12, more: 6, perk: 26 };

  const REST = 8;                // Nerve from a rest stop
  const BOSS_HEAL = 10;          // Nerve back for beating a boss
  const SHOP_HEAL = 7;           // Nerve from the shop's breather

  // The four sides of the cards you start with: [top, right, bottom, left].
  const START = { you: [2, 2, 2, 2], rookie: [3, 2, 2, 3] };

  /* How carelessly each city's opponents play. Lower is sharper. One list per
     city; inside a list there is one number per row, and the last is the boss.
     These are for Normal: a level multiplies them (see "sloppy" below). */
  const PLAY = [
    [14, 13, 12, 9, 8, 7.5, 6.5],
    [5, 4.5, 4, 3.5, 3.2, 3, 2.4],
    [3, 2.7, 2.4, 2.1, 1.9, 1.7, 1.5]
  ];

  /* Difficulty. Picked when a run starts and kept for all of it.
       nerve   what you start with, and the most you can have
       sloppy  multiplies how carelessly everyone plays (lower is sharper)
       look    true = opponents think two turns ahead
       thugs   added to the strength of the first city's street crews
       pays    credits a reward code is worth for reaching one, two, three cities.
               The code carries this number and Sini pays it (up to her own
               ceiling), so this table is the only place rewards are set. */
  const LEVELS = [
    { id: "easy", name: "Easy", nerve: 45, sloppy: 3, thugs: -2, pays: [25, 60, 100],
      say: "More Nerve, and opponents who make more mistakes. Half the credits." },
    { id: "normal", name: "Normal", nerve: 35, sloppy: 2.5, look: true, thugs: -1, pays: [50, 120, 200],
      say: "Opponents think ahead. A fair fight if you plan your moves." },
    { id: "hard", name: "Hard", nerve: 25, sloppy: 1.6, look: true, thugs: 0, pays: [100, 240, 400],
      say: "Less Nerve, and opponents who rarely slip. For experts. Double the credits." }
  ];

  const SYMBOL_AT = 6;           // a side must be this high before it can become a claw or a shield
  const CAP = 8;                 // the most a side can ever be trained to
  const GROWTH = { duel: 0, hard: 2 };   // what a win adds to one side of your card

  /* Faction duels. Some stops belong to a faction. Their crew comes from that
     faction, and the cards offered afterwards are theirs too. */
  const FACTIONS = ["SinCorp", "The Pack", "The Paws", "The Resistance"];
  const FACTION_SHARE = 0.35;    // the chance a duel stop belongs to a faction
  const FAVOUR = 0.3;            // the chance a recruit is from your own card's faction

  /* The first city is fought against street cards made up on the spot.
       total  the four sides of a thug add up to this on the first row
       grow   added per row
       hard   added for a hard duel
       real   from this row on, some of the five are real Common cards
       ease   the first rows' thugs are weaker by this much, so the opening
              duels teach instead of punish */
  const STREET = { total: 9, grow: 1.3, hard: 3, real: 3, ease: [3.5, 3, 1.5] };

  /* Which rarities the later cities' crews are drawn from. TIER[1] is the second
     city and TIER[2] the third. (The first city uses STREET.) */
  const TIER = [
    null,
    { duel: ["Common"], late: ["Common", "Uncommon"], hard: ["Uncommon", "Cherished"], crew: ["Uncommon", "Cherished", "Rare"] },
    { duel: ["Uncommon", "Cherished"], late: ["Cherished", "Rare"], hard: ["Rare"], crew: ["Rare", "Epic"] }
  ];

  // The chance a better recruit is a Legendary, by city.
  const LEGEND = [0, 0.06, 0.15];

  // What you can recruit in each city: [after a duel, after a hard duel or boss].
  const RECRUITS = [
    [["Common"], ["Common", "Uncommon"]],
    [["Uncommon", "Cherished"], ["Cherished", "Rare"]],
    [["Cherished", "Rare"], ["Rare", "Epic"]]
  ];

  /* The three cities, bottom to top, and who waits at the top of each.
     Angora is Sin's, and nobody topples Sin: there you face the ones she sends.
     Each boss has two hands built to work together; one is picked by the dice.
     The first card leads. A card missing from the card file is filled in. */
  const PLACES = [
    { id: "marisol", name: "Marisol", say: "The island of endless summer.",
      boss: "canon:hannah", title: "Matriarch of Marisol",
      teams: [
        // four of SinCorp: a line of three is an Enforcer's Iron Grip
        ["canon:hannah", "custom:enforcer", "custom:enforcer", "custom:r-labs-caretaker", "custom:r-labs-caretaker"],
        // a bonded pair of hunters and two of the Pack
        ["canon:hannah", "custom:tracker", "custom:trapper", "custom:runner", "custom:bruiser"]
      ] },
    { id: "alea", name: "Alea Panthera", say: "Neon, gold and loaded dice.",
      boss: "canon:meg", title: "Matriarch of Alea Panthera",
      teams: [
        // Candy gives Meg a shield, the shield feeds three Iron Grips
        ["canon:meg", "fan:candy", "canon:marian", "fan:dierdra", "custom:enforcer"],
        // two Toys whose Free Use feeds Meg and Brandy
        ["canon:meg", "fan:candy", "canon:brandy", "fan:koko", "fan:defect"]
      ] },
    { id: "angora", name: "Angora", say: "The first city. Cold, ordered, hers.",
      boss: null, crowd: "Sin’s chosen", title: "Sent by the First Matriarch",
      teams: [
        // Blueprint and three Loyal Sylphs: hard to keep once taken
        ["canon:ardian", "canon:eve", "custom:r-labs-caretaker", "custom:r-labs-caretaker", "canon:hydey"],
        // the bonded enforcers: Leona's Company Line, three Iron Grips and a shield
        ["canon:leona", "canon:marian", "fan:dierdra", "custom:enforcer", "canon:contra"]
      ] }
  ];

  // The faction symbols your card can come to wear, and what each one does.
  const SYMBOLS = [
    { id: "The Pack", say: "Your card wears the <Pack> symbol, and Pack Hunt counts it. Pack cards turn up more often, and your card can learn Pack Hunt later." },
    { id: "The Resistance", say: "Your card wears the <Resistance> symbol, and Unity counts it. Resistance cards turn up more often, and your card can learn Unity later." },
    { id: "SinCorp", say: "Your card wears the <SinCorp> symbol, and counts in a line for Iron Grip. SinCorp cards turn up more often, and your card can learn Iron Grip later." },
    { id: "The Paws", say: "Your card wears the <Paws> symbol, and Flank cards can pin an enemy against it. Paws cards turn up more often, and your card can learn Flank later." }
  ];

  // What your card is, for the whole run.
  const CLASSES = [
    { id: "Giantess", say: "Towering and sure of herself. Plenty of cards in the city look after their Giantesses." },
    { id: "Sylph", say: "Grown in a lab, tall and rare. Fewer friends, but the ones she has give a lot." },
    { id: "Toy", say: "Small, and at the bottom of the order. The right company keeps a Toy safe, and makes it bite." }
  ];

  // The kinds of stop, and the name shown for each.
  const STOPS = { duel: "Duel", hard: "Hard duel", shop: "Shop", rest: "Rest", event: "Event", boss: "Boss" };

  /* Which kinds of stop can show up on each row of a city, and how likely each is.
     A bigger number is more likely. Row 0 is the single first stop. */
  const ROWS_OF = [
    { duel: 1 },
    { duel: 1 },
    { duel: 3, hard: 1, shop: 1 },
    { duel: 2, hard: 2, shop: 1, rest: 1 },
    { duel: 2, hard: 2, shop: 1 },
    { rest: 2, shop: 1, duel: 1 }
  ];

  /* The abilities your card can learn.
       kw       the ability's id in engine.js
       faction  only a card that has joined this faction can learn it
       cls      only this class can learn it
       any      every class can learn it
       cost     how many points it takes off your sides
       tier     "rare" or "epic" ones are offered less often (see RARE)
     Jay's and Sin's own abilities are theirs alone and are not here. */
  const PATHS = [
    { id: "pack", kw: "pack_hunt", faction: "The Pack", cost: 2 },
    { id: "resistance", kw: "unity", faction: "The Resistance", cost: 2 },
    { id: "spark", kw: "spark", faction: "The Resistance", cost: 3, tier: "rare" },
    { id: "grip", kw: "iron_grip", faction: "SinCorp", cost: 2 },
    { id: "huntress", kw: "huntress", faction: "The Paws", cost: 2 },
    { id: "tiebreak", kw: "tiebreak", any: true, cost: 2 },
    { id: "crush", kw: "crush", cls: "Giantess", cost: 2 },
    { id: "macro", kw: "macro", cls: "Giantess", cost: 1 },
    { id: "island_time", kw: "island_time", cls: "Giantess", cost: 2, tier: "rare" },
    { id: "growing", kw: "growing", cls: "Giantess", cost: 4, tier: "epic" },
    { id: "free_use", kw: "free_use", cls: "Toy", cost: 3 },
    { id: "underdog", kw: "underdog", cls: "Toy", cost: 3 },
    { id: "failed", kw: "failed", cls: "Toy", cost: 4, tier: "epic" },
    { id: "loyal", kw: "loyal", cls: "Sylph", cost: 1 },
    { id: "devoted", kw: "devoted", cls: "Sylph", cost: 1 },
    { id: "blueprint", kw: "blueprint", cls: "Sylph", cost: 3, tier: "rare" }
  ];
  for (const ability of PATHS) {
    ability.name = "Learn " + Turf.ABILITIES[ability.kw][0];
  }

  const RARE = { rare: 0.5, epic: 0.2 };   // how often a rarer ability is offered, next to an ordinary one (1)
  const ABILITIES = 2;                     // the most abilities your card can know
  const SECOND = 1;                        // a second ability costs this much more

  /* Dig deep: Nerve for giving up one point of a side. The first dig of a run
     gives the first number, the second gives the second, and the last number
     holds from then on. */
  const BURN = [3, 2, 1];

  // Quirks: a gain with a cost. add = [top, right, bottom, left].
  const QUIRKS = [
    { id: "topheavy", name: "Top-heavy", say: "+3 top, −2 bottom.", add: [3, 0, -2, 0] },
    { id: "lowblow", name: "Low blow", say: "+3 bottom, −2 top.", add: [-2, 0, 3, 0] },
    { id: "lefty", name: "Lefty", say: "+3 left, −2 right.", add: [0, -2, 0, 3] },
    { id: "righty", name: "Righty", say: "+3 right, −2 left.", add: [0, 3, 0, -2] },
    { id: "reckless", name: "Reckless", say: "+1 on every side, but you lose 8 Nerve now.", add: [1, 1, 1, 1], nerve: -8 },
    { id: "careful", name: "Careful", say: "−1 on every side, but you get 12 Nerve back.", add: [-1, -1, -1, -1], nerve: 12 }
  ];

  // Perks last the whole run.
  const PERKS = [
    { id: "first", name: "Opening move", say: "Before every duel, you choose who plays first." },
    { id: "pockets", name: "Deep pockets", say: "+50% more coins from wins." },
    { id: "wind", name: "Second wind", say: "Every win gives 1 Nerve back." }
  ];

  /* How your card starts. You share POINTS between its four sides. HEAD_START of
     them can buy a head start instead: one of your class's simpler abilities
     (HEAD), or a faction to belong to from the first duel. One or the other. */
  const POINTS = 8;
  const HEAD_START = 4;
  const HEAD = {
    Giantess: ["crush", "tiebreak"],
    Toy: ["underdog", "free_use", "tiebreak"],
    Sylph: ["loyal", "devoted", "tiebreak"]
  };

  // Day 0 of the Daily Climb's calendar: the 1st of January 2026, in UTC.
  const DAY_ZERO = Date.UTC(2026, 0, 1);
  const MILLISECONDS_IN_A_DAY = 86400000;


  /* ====================================================================
     THE DICE
     ==================================================================== */

  /* Turn any text into a whole number from 0 to about 4 billion. The same text
     always gives the same number. (A well-known recipe called FNV-1a.) */
  function textToNumber(text) {
    let number = 2166136261;
    for (let i = 0; i < text.length; i++) {
      number = number ^ text.charCodeAt(i);
      number = Math.imul(number, 16777619);
    }
    return number >>> 0;
  }

  /* A roller that starts from a seed. Each call gives the next number in the
     chain, from 0 up to (but never reaching) 1, like Math.random does.
     Same seed in, same numbers out, on every device. (A recipe called Mulberry32.) */
  function seeded(seed) {
    let current = seed >>> 0;
    return function roll() {
      current = (current + 0x6D2B79F5) | 0;
      let scrambled = Math.imul(current ^ (current >>> 15), 1 | current);
      scrambled = (scrambled + Math.imul(scrambled ^ (scrambled >>> 7), 61 | scrambled)) ^ scrambled;
      return ((scrambled ^ (scrambled >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A seed nobody can predict, for an ordinary run.
  function freshSeed() {
    if (globalThis.crypto?.getRandomValues) {
      return crypto.getRandomValues(new Uint32Array(1))[0];
    }
    return Math.floor(Math.random() * 2 ** 32);
  }

  /* The roller for one event of one run. The label says which event, for
     example "foe:0:4" = the enemy in city 0 at stop 4. A run saved before runs
     had seeds is given one the first time it needs it. */
  function diceFor(run, label) {
    if (!Number.isInteger(run.seed)) {
      run.seed = freshSeed();
    }
    return seeded(textToNumber(run.seed + "|" + label));
  }

  // Which day it is for the Daily Climb. The day changes at midnight UTC for everyone.
  function dayNumber(now = Date.now()) {
    return Math.floor((now - DAY_ZERO) / MILLISECONDS_IN_A_DAY);
  }

  // When the next Daily Climb starts, as a time in milliseconds.
  function nextDayAt(now = Date.now()) {
    return DAY_ZERO + (dayNumber(now) + 1) * MILLISECONDS_IN_A_DAY;
  }

  // The seed everyone's Daily Climb uses on a given day.
  function dailySeed(day) {
    return textToNumber("daily climb|" + day);
  }

  // One item from a list.
  function pick(roll, list) {
    return list[Math.floor(roll() * list.length)];
  }

  // A shuffled copy of a list.
  function mix(roll, list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(roll() * (i + 1));
      const held = copy[i];
      copy[i] = copy[j];
      copy[j] = held;
    }
    return copy;
  }

  /* Pick a name from odds like { duel: 3, shop: 1 }. A bigger number is more
     likely: here "duel" comes up three times in four. */
  function weighed(roll, odds) {
    const entries = Object.entries(odds);
    let total = 0;
    for (const [, weight] of entries) {
      total += weight;
    }
    let left = roll() * total;
    for (const [name, weight] of entries) {
      left -= weight;
      if (left < 0) {
        return name;
      }
    }
    return entries[0][0];
  }


  /* ====================================================================
     SMALL HELPERS
     ==================================================================== */

  // A side is either a number, or the word "claw" or "shield".
  function isNumber(value) {
    return Number.isInteger(value);
  }

  // Keep a side between 0 and 10.
  function clamp(value) {
    return Math.max(0, Math.min(10, value));
  }

  // The level a run is played at. A run with no level, or an unknown one, is Normal.
  function level(run) {
    return LEVELS.find(l => l.id === run.level) ?? LEVELS[1];
  }

  // The most Nerve this run can have.
  function nerve(run) {
    return level(run).nerve;
  }

  // "The Pack" -> "Pack crew"
  function crewName(faction) {
    return faction.replace(/^The /, "") + " crew";
  }

  /* The abilities your card knows. Runs saved before a card could know two kept
     a single one, under "kw". */
  function knows(run) {
    if (run.sig.kws) {
      return run.sig.kws;
    }
    return run.sig.kw ? [run.sig.kw] : [];
  }

  function has(run, perkId) {
    return run.perks.includes(perkId);
  }

  // A card made up here (your own card, a rookie, a thug), in the shape the duel wants.
  function plainCard(key, name, sides, extra = {}) {
    return {
      key, name, rarity: "Common", plays: true, sides, kws: [], bond: null,
      toy: false, sylph: false, big: false, pack: false, resistance: false,
      factions: [], kind: [], cls: "", species: "", role: "", tall: "", text: [],
      face: "", full: "", wiki: null, custom: true,
      ...extra
    };
  }


  /* ====================================================================
     THE CARDS
     ==================================================================== */

  // How strong a card's sides are in total. A claw or a shield counts as 8.
  function power(sides) {
    let total = 0;
    for (const side of sides) {
      total += isNumber(side) ? side : 8;
    }
    return total;
  }

  /* Your card has no rarity of its own. Its frame follows how strong it has
     become, so it looks the part. Nothing in the rules reads it. */
  function look(sides) {
    const strength = power(sides);
    if (strength < 14) return "Common";
    if (strength < 20) return "Uncommon";
    if (strength < 26) return "Rare";
    if (strength < 32) return "Epic";
    return "Legendary";
  }

  // The lines of text shown on your card: its abilities, then its bond.
  function sigText(run, bond) {
    if (typeof CardData === "undefined") {
      return [];                                   // no card drawing here (a test)
    }
    const abilities = knows(run);
    const laterAbilities = abilities.slice(1).map(kw => [...Turf.ABILITIES[kw]]);
    const partnerNames = bond ? { [bond.with]: bond.name } : {};
    const firstAbilityAndBond = CardData.text({ keyword: abilities[0], bond }, partnerNames);
    const lines = [...laterAbilities, ...firstAbilityAndBond];
    // lines that start with "Bond" go last
    lines.sort((a, b) => a[0].startsWith("Bond") - b[0].startsWith("Bond"));
    return lines;
  }

  // Your own card, as the duel and the card drawing want it. by = every real card, by key.
  function sigCard(run, by = new Map()) {
    const sig = run.sig;
    const partner = sig.bond && by.get(sig.bond.with);
    const bond = partner ? { ...sig.bond, name: partner.name } : null;
    return plainCard("run:me", sig.name, [...sig.sides], {
      from: "Climb", sil: "hero", plainScene: true,
      face: sig.art || "", full: sig.art || "", solid: !!sig.solid,
      rarity: look(sig.sides),
      kws: [...knows(run)],
      bond,
      toy: sig.cls === "Toy",
      sylph: sig.cls === "Sylph",
      big: sig.cls === "Giantess" || sig.cls === "Sylph",
      pack: sig.faction === "The Pack",
      resistance: sig.faction === "The Resistance",
      factions: sig.faction ? [sig.faction] : [],
      kind: sig.cls ? [sig.cls] : [],
      cls: sig.cls,
      species: sig.species,
      text: sigText(run, bond)
    });
  }

  // One card of your roster: a real card looked up by key, or a rookie made here.
  function rosterCard(entry, position, by) {
    if (entry.key) {
      return by.get(entry.key);
    }
    return plainCard(`run:r${position}`, entry.made.name, [...entry.made.sides], { sil: "rookie" });
  }

  function roster(run, by) {
    return run.roster.map((entry, position) => rosterCard(entry, position, by));
  }

  // The five you bring to a duel: your own card, then the four picked.
  function hand(run, by) {
    const cards = [sigCard(run, by)];
    for (const position of run.team) {
      if (position != null && run.roster[position]) {
        const card = rosterCard(run.roster[position], position, by);
        if (card) {
          cards.push(card);
        }
      }
    }
    return cards;
  }

  /* Let a card go, to make room. Never below four, so you can always field a
     hand. Returns false if it can't be done. */
  function dismiss(run, position, by = null) {
    if (run.roster.length <= 4 || !run.roster[position]) {
      return false;
    }
    if (by) {
      const without = run.roster.filter((entry, i) => i !== position);
      if (countFieldable(without, by) < 4) {
        return false;                              // the cards left couldn't make a legal hand of four
      }
    }
    if (run.sig.bond?.with === run.roster[position].key) {
      run.sig.bond = null;                         // a bond needs its partner
    }
    run.roster.splice(position, 1);
    // Everyone after them moves up one. Their own place in your hand stays empty.
    run.team = run.team.map(slot => {
      if (slot == null || slot === position) return null;
      return slot > position ? slot - 1 : slot;
    });
    return true;
  }


  /* ====================================================================
     THE BUILD RULE
     A hand may hold only ONE Epic or Legendary. It is the same rule every
     Turf War hand follows (Turf.fits in engine.js).

     It counts the four cards you bring. Your own card never counts, even
     when its frame looks Epic or Legendary: that frame is only for show.

     Every way a card can get into your hand goes through here:
       - moving a card on the team screen      place()
       - a new recruit joining                 applyRecruit()
       - a run saved before this rule existed  tidyHand()
     ==================================================================== */

  const TOP_RARITIES = ["Epic", "Legendary"];
  const BUILD_RULE = "Only one Epic or Legendary can be in your hand.";

  // Is this roster entry an Epic or a Legendary? by = every real card, by key.
  function isTop(entry, by) {
    if (!entry || !entry.key || !by) {
      return false;                                // a Rookie, an empty place, or no card list to check
    }
    const card = by.get(entry.key);
    return !!card && TOP_RARITIES.includes(card.rarity);
  }

  // How many Epics and Legendaries a hand holds. team = positions in the roster.
  function countTops(run, team, by) {
    let count = 0;
    for (const position of team) {
      if (position != null && isTop(run.roster[position], by)) {
        count++;
      }
    }
    return count;
  }

  // How many of these roster cards could be in one legal hand together.
  function countFieldable(rosterEntries, by) {
    let tops = 0;
    let others = 0;
    for (const entry of rosterEntries) {
      if (isTop(entry, by)) tops++;
      else others++;
    }
    return others + Math.min(1, tops);
  }

  /* Put roster card `position` into place `slot` of your hand (0 to 3). Whoever
     was in that place swaps with it, or goes back to the bench.
     Returns false, and changes nothing, if the hand would break the build rule. */
  function place(run, position, slot, by) {
    const team = [...run.team];
    const cameFrom = team.indexOf(position);
    const wasThere = team[slot];
    if (cameFrom >= 0) {
      team[cameFrom] = wasThere ?? null;
    }
    team[slot] = position;
    if (countTops(run, team, by) > 1) {
      return false;
    }
    run.team = team;
    return true;
  }

  // What is wrong with the hand as it stands, in words for the player. null = nothing.
  function handProblem(run, by) {
    return countTops(run, run.team, by) > 1 ? BUILD_RULE : null;
  }

  /* Make a saved run obey the build rule. A second Epic or Legendary in the
     hand goes back to the bench. If that leaves too few cards to fill a hand,
     Rookies join to make up the number. Returns true if anything changed. */
  function tidyHand(run, by) {
    let changed = false;
    let seenTop = false;
    for (let slot = 0; slot < run.team.length; slot++) {
      const position = run.team[slot];
      if (position == null || !isTop(run.roster[position], by)) {
        continue;
      }
      if (seenTop) {
        run.team[slot] = null;                     // back to the bench
        changed = true;
      }
      seenTop = true;
    }
    while (countFieldable(run.roster, by) < 4 && run.roster.length < ROSTER) {
      run.roster.push({ made: { name: "Rookie", sides: [...START.rookie] } });
      changed = true;
    }
    return changed;
  }


  /* ====================================================================
     THE MAP
     ==================================================================== */

  /* One city: a single first stop, ROWS rows of stops in LANES lanes with roads
     that split and join again, then the boss. A road only goes straight up or
     one lane over, and roads never cross. */
  function chart(roll) {
    const nodes = [];
    const nodeAt = {};                             // "row:lane" -> the stop there
    const middle = Math.floor(LANES / 2);
    const roads = [];                              // roads[row] = [[from lane, to lane], ...]

    // The stop at a place, made the first time it is asked for.
    function node(row, lane) {
      const place = `${row}:${lane}`;
      if (!nodeAt[place]) {
        nodeAt[place] = { id: nodes.length, row, lane, kind: "duel", to: [] };
        nodes.push(nodeAt[place]);
      }
      return nodeAt[place];
    }

    node(0, middle);

    /* A few "walkers" each walk from the first stop to the top row. Every step
       one of them takes becomes a road. */
    for (let walker = 0; walker < LANES + 1; walker++) {
      let lane = middle;
      for (let row = 1; row < ROWS; row++) {
        if (!roads[row]) {
          roads[row] = [];
        }
        const taken = roads[row];
        const from = lane;

        // A step is fine if it stays on the map and crosses no road already there.
        const fine = to => {
          if (to < 0 || to >= LANES) return false;
          const crosses = taken.some(([a, b]) => (a < from && b > to) || (a > from && b < to));
          return !crosses;
        };

        /* The first walkers spread out on the first row, so a city always has a
           left, a middle and a right way through. After that, each step tries
           left, straight and right in a shuffled order. */
        let wanted;
        if (row === 1 && walker < LANES) {
          wanted = [walker];
        } else {
          wanted = mix(roll, [from - 1, from, from + 1]);
        }
        lane = wanted.find(fine) ?? from;

        const alreadyThere = taken.some(([a, b]) => a === from && b === lane);
        if (!alreadyThere) {
          taken.push([from, lane]);
        }
        const below = node(row - 1, from);
        const above = node(row, lane);
        if (!below.to.includes(above.id)) {
          below.to.push(above.id);
        }
      }
    }

    /* Decide what each stop is, row by row from the bottom. A shop is never
       right after a shop on the same road, and a row has one at most. Left to
       chance alone, a road could be shop after shop. */
    const bottomToTop = [...nodes].sort((a, b) => a.row - b.row);
    for (const stop of bottomToTop) {
      const odds = ROWS_OF[stop.row];
      const oddsWithoutShop = { ...odds };
      delete oddsWithoutShop.shop;
      const shopNearby = nodes.some(other => {
        if (other.kind !== "shop") return false;
        const leadsHere = other.to.includes(stop.id);
        const sameRow = other.row === stop.row && other !== stop;
        return leadsHere || sameRow;
      });
      stop.kind = weighed(roll, shopNearby ? oddsWithoutShop : odds);
    }

    // Tidy each stop's roads left to right, and hand some duels to a faction.
    for (const stop of nodes) {
      stop.to.sort((a, b) => nodes[a].lane - nodes[b].lane);
      const isDuel = stop.kind === "duel" || stop.kind === "hard";
      if (stop.row > 0 && isDuel && roll() < FACTION_SHARE) {
        stop.faction = pick(roll, FACTIONS);
      }
    }

    // The boss sits above the top row, and every stop on that row leads to it.
    const boss = { id: nodes.length, row: ROWS, lane: middle, kind: "boss", to: [] };
    for (const stop of nodes) {
      if (stop.row === ROWS - 1) {
        stop.to.push(boss.id);
      }
    }
    nodes.push(boss);
    return { nodes };
  }

  // The stops you can go to from where you stand.
  function choices(run) {
    if (run.at == null) {
      return [run.map.nodes[0]];
    }
    return run.map.nodes[run.at].to.map(id => run.map.nodes[id]);
  }

  // The row you are on, or heading for.
  function row(run) {
    if (run.going != null) return run.map.nodes[run.going].row;
    if (run.at == null) return 0;
    return run.map.nodes[run.at].row + 1;
  }


  /* ====================================================================
     STARTING A RUN
     ==================================================================== */

  /* Check how a player wants their card to start, and correct anything that
     doesn't add up. Returns { sides, kw, faction, budget }. */
  function opening({ cls = "", sides, kw = null, faction = null } = {}) {
    // A head-start ability must be one their class offers.
    if (!HEAD[cls]?.includes(kw)) {
      kw = null;
    }
    // A faction only if they didn't take an ability, and it's a real one.
    if (kw || !FACTIONS.includes(faction)) {
      faction = null;
    }
    const budget = POINTS - (kw || faction ? HEAD_START : 0);

    const isFine = Array.isArray(sides)
      && sides.length === 4
      && sides.every(v => Number.isInteger(v) && v >= 0 && v <= CAP)
      && sides.reduce((a, b) => a + b, 0) === budget;

    if (isFine) {
      return { sides: [...sides], kw, faction, budget };
    }
    // Otherwise share the points out evenly, the leftovers going to the first sides.
    const even = [0, 1, 2, 3].map(i => Math.floor(budget / 4) + (i < budget % 4 ? 1 : 0));
    return { sides: even, kw, faction, budget };
  }

  /* A new run.
       daily  a day number (see dayNumber) makes this that day's Daily Climb:
              its seed comes from the date, so everyone climbs the same cities.
       roll   tests can pass a roller of their own for the first map. */
  function start({ name, species = "", cls = "", art = "", solid = false, level: levelId = "normal", sides, kw, faction, daily = null }, roll = null) {
    const chosenLevel = LEVELS.find(l => l.id === levelId) ?? LEVELS[1];
    const chosenClass = CLASSES.some(c => c.id === cls) ? cls : "";
    const first = opening({ cls: chosenClass, sides, kw, faction });
    const isDaily = Number.isInteger(daily);

    const run = {
      v: 2,
      /* id: this run's own number. Its reward code is made from it, so a copy of
         the run (a second tab, an edited save) makes the same code, and Sini
         pays a run once. It is never the same as the seed: two players on the
         same Daily Climb still get different codes. */
      id: freshSeed(),
      seed: isDaily ? dailySeed(daily) : freshSeed(),
      born: Date.now(),
      step: 0,
      level: chosenLevel.id,
      sig: {
        name: String(name || "You").slice(0, 24),
        species: String(species).slice(0, 30),
        cls: chosenClass,
        art,
        solid,
        sides: first.sides,
        kws: first.kw ? [first.kw] : [],
        faction: first.faction,
        bond: null
      },
      roster: [0, 1, 2, 3].map(() => ({ made: { name: "Rookie", sides: [...START.rookie] } })),
      team: [0, 1, 2, 3],
      nerve: chosenLevel.nerve,
      coins: 0,
      district: 0,
      map: null,
      at: null,
      going: null,
      perks: [],
      quirks: [],
      wins: 0,
      losses: 0,
      wait: null,
      over: null
    };
    if (isDaily) {
      run.daily = daily;
    }
    run.map = chart(roll ?? diceFor(run, "map:0"));
    return run;
  }


  /* ====================================================================
     WHO YOU FIGHT
     ==================================================================== */

  // A hand of five from a pool: the best team out of a dozen shuffled cards.
  function shuffledHand(roll, pool) {
    const shuffled = mix(roll, pool);
    const firstDozen = shuffled.slice(0, 12);
    return Turf.fill(Turf.fill([], firstDozen), shuffled);
  }

  // The boss of a city.
  function bossFoe(run, cards, roll, base) {
    const city = run.district;
    const place = PLACES[city];
    const playable = cards.filter(c => c.plays);

    const teamKeys = pick(roll, place.teams);
    const team = teamKeys.map(key => playable.find(c => c.key === key)).filter(Boolean);

    // Spare cards, in case one of the team is missing from the card file.
    const spareRarities = city === 0 ? ["Common"] : TIER[city].crew;
    const spares = mix(roll, playable.filter(c => spareRarities.includes(c.rarity)))
      .filter(c => !team.includes(c));
    const five = team.length === 5 ? team : Turf.fill(team, spares);

    return { name: place.crowd ?? five[0].name, title: place.title, ...base, hand: five };
  }

  // A street crew of the first city: made-up thugs, and later a few real Commons.
  function streetFoe(run, kind, cards, roll, faction, base) {
    const currentRow = row(run);
    const isHard = kind === "hard";
    const playable = cards.filter(c => c.plays);

    const total = STREET.total
      + STREET.grow * currentRow
      + (isHard ? STREET.hard : 0)
      - (STREET.ease[currentRow] ?? 0)
      + level(run).thugs;

    const crew = [];
    for (let i = 0; i < 5; i++) {
      const sides = [0, 0, 0, 0];
      // About `total` points, give or take one, dropped onto the four sides one at a time.
      let points = Math.round(total + roll() * 2 - 1);
      while (points > 0) {
        sides[Math.floor(roll() * 4)]++;
        points--;
      }
      crew.push(plainCard(`foe:${i}`, "Thug", sides.map(clamp), { sil: "tough" }));
    }

    /* How many real cards join the thugs. They show up from row STREET.real on.
       A faction sends its own from the start. */
    const late = currentRow >= STREET.real;
    let realCount;
    if (faction) {
      realCount = (late ? 2 : 1) + (isHard ? 1 : 0);
    } else if (late) {
      realCount = isHard ? 2 : 1;
    } else {
      realCount = 0;
    }
    if (realCount > 0) {
      const commons = playable.filter(c => c.rarity === "Common");
      const allowed = commons.filter(c => !faction || c.factions.includes(faction));
      // A faction may not have that many Commons: the crew is never left short.
      const sent = mix(roll, allowed).slice(0, realCount);
      crew.splice(0, sent.length, ...sent);
    }

    let name = "A street crew";
    if (faction) name = crewName(faction);
    else if (isHard) name = "A rough crew";
    return { name, title: faction ? "A faction duel" : "", ...base, hand: crew, faction };
  }

  // A crew of real cards, in the second and third cities.
  function cityFoe(run, kind, cards, roll, faction, base) {
    const currentRow = row(run);
    const isHard = kind === "hard";
    const playable = cards.filter(c => c.plays);
    const tier = TIER[run.district];

    let rarities;
    if (isHard) rarities = [...tier.late, ...tier.hard];
    else if (currentRow >= 3) rarities = tier.late;
    else rarities = tier.duel;

    const pool = playable.filter(c => rarities.includes(c.rarity));
    const wide = pool.length >= 8 ? pool : playable;     // too few to choose from: use everyone

    if (faction) {
      // Their own cards first, then whoever helps that hand most.
      const theirOwn = mix(roll, wide.filter(c => c.factions.includes(faction)));
      const everyone = mix(roll, wide);
      const five = Turf.fill(Turf.fill([], theirOwn), everyone);
      return { name: crewName(faction), title: "A faction duel", ...base, hand: five, faction };
    }
    return { name: isHard ? "A hardened crew" : "A rival crew", title: "", ...base, hand: shuffledHand(roll, wide) };
  }

  /* Who you fight at the stop you are heading for:
     { name, title, kind, play, look, hand, faction }.
     The same run always meets the same opponent at the same stop. */
  function foe(run, kind, cards, roll = null, faction = null) {
    roll ??= diceFor(run, `foe:${run.district}:${run.going ?? "start"}`);
    const city = run.district;
    const currentRow = row(run);

    // How carelessly they play (lower is sharper). A hard duel is a little sharper.
    const play = PLAY[city][Math.min(currentRow, ROWS)] * level(run).sloppy * (kind === "hard" ? 0.85 : 1);
    const base = { kind, play, look: !!level(run).look };

    if (kind === "boss") return bossFoe(run, cards, roll, base);
    if (city === 0) return streetFoe(run, kind, cards, roll, faction, base);
    return cityFoe(run, kind, cards, roll, faction, base);
  }


  /* ====================================================================
     REWARDS
     Each reward is { kind, name, say, ... }. Some need a choice from the player
     before they can be applied:
       needs: "side"   pick one side        needs: "sides2"  pick two sides
       needs: "sides"  pick r.n sides       needs: "form"    pick a kind of bond
     ==================================================================== */

  // The sides of your card that can still be trained (a number, and under the cap).
  function open(run) {
    return [0, 1, 2, 3].filter(i => isNumber(run.sig.sides[i]) && run.sig.sides[i] < CAP);
  }

  /* A side after training by some amount. Training up stops at the cap, and a
     side already over the cap keeps what it has. Training down stops at 0. */
  function trained(value, by) {
    if (by <= 0) return clamp(value + by);
    if (value >= CAP) return clamp(value);
    return Math.min(CAP, value + by);
  }

  // How many of your card's sides are a claw or a shield.
  function symbols(run) {
    return run.sig.sides.filter(side => !isNumber(side)).length;
  }

  // The sides high enough to become a claw or a shield.
  function ripe(run) {
    return [0, 1, 2, 3].filter(i => isNumber(run.sig.sides[i]) && run.sig.sides[i] >= SYMBOL_AT);
  }

  function isBoss(card) {
    return PLACES.some(place => place.boss === card.key);
  }

  /* A card to recruit.
       better   true after a hard duel or a boss, and for the shop's best shelf
       faction  after a faction duel, that faction's cards if there are any */
  function recruit(run, cards, roll, better, faction = null) {
    const mine = new Set(run.roster.map(entry => entry.key));
    const rarities = RECRUITS[run.district][better ? 1 : 0];
    const all = cards.filter(c => c.plays && !mine.has(c.key) && !isBoss(c) && rarities.includes(c.rarity));

    // Your own card's faction turns up a little more often.
    if (faction == null) {
      faction = run.sig.faction && roll() < FAVOUR ? run.sig.faction : null;
    }

    // A Legendary can turn up among the better recruits of the later cities.
    const legendChance = LEGEND[run.district];
    if (better && legendChance) {
      const legends = cards.filter(c => c.plays && c.rarity === "Legendary" && !mine.has(c.key) && !isBoss(c));
      if (legends.length && roll() < legendChance) {
        const card = pick(roll, legends);
        return { kind: "recruit", name: `Recruit ${card.name}`, say: "", key: card.key, legend: true };
      }
    }

    const theirOwn = faction ? all.filter(c => c.factions.includes(faction)) : [];
    const pool = theirOwn.length ? theirOwn : all;
    if (!pool.length) {
      return null;
    }
    const card = pick(roll, pool);
    return { kind: "recruit", name: `Recruit ${card.name}`, say: "", key: card.key };
  }

  // Two points for your card. false if no side can take any.
  function train(run) {
    if (!open(run).length) return false;
    return { kind: "train", name: "Training", say: "2 points for your card's numbers, on any sides.", needs: "sides2" };
  }

  // One point for your card. false if no side can take any.
  function lesson(run) {
    if (!open(run).length) return false;
    return { kind: "train", name: "A lesson", say: "1 point for one of your card's numbers.", needs: "side" };
  }

  /* A claw or a shield for one side. A big jump for a weak side, so only a side
     that has reached SYMBOL_AT can become one, and a card has two at most. */
  function symbol(run, roll) {
    if (symbols(run) >= 2 || !ripe(run).length) {
      return false;
    }
    const which = pick(roll, ["claw", "shield"]);
    const what = which === "claw"
      ? "One side becomes a claw for good: it always takes the card next to it, but defends as 0."
      : "One side becomes a shield for good: it can't be taken from there, but can't take either.";
    return {
      kind: "symbol",
      name: which === "claw" ? "Claws" : "A shield",
      symbol: which,
      needs: "side",
      say: what + ` Only a side that is ${SYMBOL_AT} or more can.`
    };
  }

  // What an ability costs this run, in points off your sides. Never more than 4.
  function price(run, ability) {
    const extra = knows(run).length ? SECOND : 0;
    return Math.min(4, ability.cost + extra);
  }

  /* An ability to learn. A faction's ability is only taught to its own, and
     your class teaches the rest. Rarer ones are offered less often. */
  function path(run, roll = null) {
    if (knows(run).length >= ABILITIES) {
      return null;
    }
    roll ??= diceFor(run, `path:${run.district}:${run.going ?? "start"}`);

    const canLearn = PATHS.filter(ability => {
      if (knows(run).includes(ability.kw)) return false;
      // Macro stamps where a claw points: no use without one.
      if (ability.kw === "macro" && !run.sig.sides.includes("claw")) return false;
      if (ability.any) return true;
      if (ability.cls) return ability.cls === run.sig.cls;
      return ability.faction === run.sig.faction;
    });

    const chanceOf = ability => RARE[ability.tier] ?? 1;
    let total = 0;
    for (const ability of canLearn) {
      total += chanceOf(ability);
    }
    let left = roll() * total;
    let chosen = canLearn[canLearn.length - 1];
    for (const ability of canLearn) {
      left -= chanceOf(ability);
      if (left < 0) {
        chosen = ability;
        break;
      }
    }
    if (!chosen) {
      return null;
    }
    return {
      kind: "path",
      name: chosen.name,
      tier: chosen.tier ?? "",
      say: Turf.ABILITIES[chosen.kw][1],
      ability: Turf.ABILITIES[chosen.kw][0],
      path: chosen.id,
      needs: "sides",
      n: price(run, chosen),
      cost: 1
    };
  }

  /* A bond with someone on your team. It comes in four forms, and you are shown
     two of them to choose from. All of them need the partner in your hand.
       boost   +1 on every side
       symbol  one side becomes a claw or a shield
       rescue  your card takes the partner back
       lead    playing your card makes the partner stronger */
  function mentor(run, cards, roll) {
    const by = new Map(cards.map(c => [c.key, c]));
    const realOnTeam = run.roster.filter(entry => entry.key && by.has(entry.key));
    if (!realOnTeam.length) {
      return null;
    }
    const numberSides = [0, 1, 2, 3].filter(i => isNumber(run.sig.sides[i]));

    const partner = by.get(pick(roll, realOnTeam).key);
    const side = pick(roll, numberSides);
    const gains = pick(roll, ["claw", "shield"]);
    const n = partner.name;

    const forms = [];
    forms.push({ kind: "boost", name: "Side by side", say: `While ${n} is in your hand, your card has +1 on every side.` });
    if (numberSides.length) {
      forms.push({
        kind: "symbol",
        name: gains === "claw" ? "Sharpened" : "Shielded",
        say: `While ${n} is in your hand, your ${Turf.SIDES[side]} side becomes a ${gains}.`,
        side: Turf.SIDES[side],
        gains
      });
    }
    forms.push({ kind: "rescue", name: "Rescue", say: `If the enemy holds ${n}, playing your card next to ${n} takes ${n} back, whatever the numbers.` });
    forms.push({ kind: "lead", name: "Lead the way", say: `When you play your card, ${n} gets +2 on every side while still in your hand.` });

    return {
      kind: "mentor",
      name: `A bond with ${n}`,
      say: `${n} is already on your team. Choose one of two ways to be bonded.${run.sig.bond ? " Replaces the bond you have." : ""}`,
      key: partner.key,
      needs: "form",
      forms: mix(roll, forms).slice(0, 2)
    };
  }

  // How many cards of each faction you have gathered: { "SinCorp": 2, ... }.
  function gathered(run, cards) {
    const by = new Map(cards.map(c => [c.key, c]));
    const count = {};
    for (const entry of run.roster) {
      const factions = by.get(entry.key)?.factions ?? [];
      for (const faction of factions) {
        count[faction] = (count[faction] || 0) + 1;
      }
    }
    return count;
  }

  /* An offer to join a faction. The more of a faction's cards you have, the
     likelier it is the one that asks. One card changes nothing: it takes two
     to be noticed. */
  function colours(run, roll, cards = []) {
    if (run.sig.faction) {
      return null;
    }
    const count = gathered(run, cards);
    const weights = SYMBOLS.map(faction => {
      const have = count[faction.id] || 0;
      return 1 + (have >= 2 ? 3 * have ** 2 : 0);
    });
    let total = 0;
    for (const weight of weights) {
      total += weight;
    }
    let left = roll() * total;
    let chosen = SYMBOLS[0];
    for (let i = 0; i < SYMBOLS.length; i++) {
      left -= weights[i];
      if (left < 0) {
        chosen = SYMBOLS[i];
        break;
      }
    }
    return { kind: "faction", name: `Join ${chosen.id}`, say: chosen.say, faction: chosen.id };
  }

  // A perk you don't have yet. null if you have them all.
  function perk(run, roll) {
    const notYet = PERKS.filter(p => !has(run, p.id));
    if (!notYet.length) {
      return null;
    }
    const chosen = pick(roll, notYet);
    return { kind: "perk", name: chosen.name, say: chosen.say, perk: chosen.id };
  }

  // Nerve back.
  function rest(amount = REST) {
    return { kind: "nerve", name: "Catch your breath", say: `Get ${amount} Nerve back.`, nerve: amount };
  }

  /* After a hard win your card grows on one side, which you pick out of two.
     The two are drawn by the dice, so no two runs build the same card.
     Returns { sides: [two side numbers], by } or null. */
  function growth(run, kind, roll) {
    const sides = mix(roll, open(run)).slice(0, 2).sort();
    if (!sides.length || !GROWTH[kind]) {
      return null;
    }
    return { sides, by: GROWTH[kind] };
  }

  // What the next dig gives.
  function burns(run) {
    const digsSoFar = run.digs ?? 0;
    return BURN[Math.min(digsSoFar, BURN.length - 1)];
  }

  /* Dig deep: give up a point of a side for Nerve, whenever you are between
     stops. Returns false if it can't be done. */
  function burn(run, side) {
    const value = run.sig.sides[side];
    if (run.over || !isNumber(value) || value < 1 || run.nerve >= nerve(run)) {
      return false;
    }
    const before = run.nerve;
    run.sig.sides[side]--;
    run.nerve = Math.min(nerve(run), run.nerve + burns(run));
    run.digs = (run.digs ?? 0) + 1;
    tally(run).dugNerve += run.nerve - before;
    return true;
  }

  // Train one side of your card by some amount. A claw or a shield is left alone.
  function grow(run, side, by) {
    if (isNumber(run.sig.sides[side])) {
      run.sig.sides[side] = trained(run.sig.sides[side], by);
    }
  }

  /* Three things to choose from after a win: two cards, so every win is a team
     decision, and one thing that isn't a card. */
  function rewards(run, kind, cards, roll = null) {
    roll ??= diceFor(run, `rewards:${run.district}:${run.going ?? "start"}`);
    const better = kind !== "duel";
    const offers = [];
    const kindsOffered = new Set();
    const keysOffered = new Set();
    const faction = run.map.nodes[run.going]?.faction ?? null;

    // Two different cards. After a faction duel the first tries are for that faction.
    for (let tries = 0; tries < 12 && offers.length < 2; tries++) {
      const card = recruit(run, cards, roll, better, tries < 8 ? faction : null);
      if (card && !keysOffered.has(card.key)) {
        keysOffered.add(card.key);
        offers.push(card);
      }
    }
    kindsOffered.add("recruit");

    /* Everything else that could be the third offer, in a shuffled order. Each
       entry is a function, so the dice are only rolled for the ones looked at.
       Training is here because an ordinary win doesn't grow your card by itself. */
    const makers = [
      () => mentor(run, cards, roll),
      () => perk(run, roll),
      () => colours(run, roll, cards),
      () => path(run, roll),
      () => (better ? lesson(run) : train(run))
    ];
    if (better) {
      makers.push(() => symbol(run, roll));
      makers.push(() => symbol(run, roll));
    }
    if (run.nerve <= nerve(run) * 0.4) {
      makers.push(() => rest());                   // low on Nerve: a breather can turn up
    }
    const menu = mix(roll, makers);

    /* With two or more cards of one faction and no faction of your own, the
       offer to join comes first more often. Each time you are offered a faction
       and take something else, that extra chance halves. */
    const mostOfOneFaction = Math.max(0, ...Object.values(gathered(run, cards)));
    if (!run.sig.faction && mostOfOneFaction >= 2) {
      const chance = Math.min(0.8, 0.2 * mostOfOneFaction) * 0.5 ** (run.passed || 0);
      if (roll() < chance) {
        menu.unshift(() => colours(run, roll, cards));
      }
    }

    // Take the first one that works and isn't a kind already on offer.
    for (const make of menu) {
      const offer = make();
      if (offer && !kindsOffered.has(offer.kind)) {
        kindsOffered.add(offer.kind);
        offers.push(offer);
      }
      if (offers.length === 3) {
        break;
      }
    }
    return offers;
  }

  /* A new card joins. It takes a Rookie's place if you still have one (the one
     in your hand first) and goes straight into your hand. With no Rookies left
     it joins the bench.

     The build rule comes first: if the new card is an Epic or a Legendary and
     your hand already holds one, it goes to the bench instead, and run.benched
     is set so the screen can say why.

     Returns false if there is no room at all. */
  function applyRecruit(run, reward, by = null) {
    const newEntry = { key: reward.key };
    const newIsTop = isTop(newEntry, by);
    const handHasTop = countTops(run, run.team, by) > 0;
    const mustWait = newIsTop && handHasTop;
    const inHand = position => run.team.includes(position);

    const rookieInHand = run.team.find(slot => slot != null && run.roster[slot]?.made);
    const rookieOnBench = run.roster.findIndex((entry, position) => entry.made && !inHand(position));
    const anyRookie = rookieInHand ?? run.roster.findIndex(entry => entry.made);
    run.benched = false;

    if (mustWait) {
      run.benched = true;
      if (rookieOnBench >= 0) {
        run.roster[rookieOnBench] = newEntry;      // takes a benched Rookie's place
        run.swapped = true;
      } else if (run.roster.length < ROSTER) {
        run.roster.push(newEntry);                 // joins the bench, and the Rookie in your hand stays
        run.swapped = false;
      } else {
        // No room on the bench: it takes the place of the Rookie in your hand, and sits out.
        run.roster[rookieInHand] = newEntry;
        run.team = run.team.map(slot => (slot === rookieInHand ? null : slot));
        run.swapped = true;
      }
      return true;
    }

    let position = anyRookie;
    if (anyRookie >= 0) {
      run.roster[anyRookie] = newEntry;
    } else {
      if (run.roster.length >= ROSTER) {
        return false;
      }
      position = run.roster.push(newEntry) - 1;
    }

    if (!inHand(position)) {
      const gap = run.team.indexOf(null);
      if (gap >= 0) run.team[gap] = position;
      else if (run.team.length < 4) run.team.push(position);
    }
    run.swapped = anyRookie >= 0;
    return true;
  }

  // Your card learns an ability, paid for with points off the sides chosen.
  function applyPath(run, reward, choice) {
    const sig = run.sig;
    const ability = PATHS.find(p => p.id === reward.path);
    if (!ability || knows(run).includes(ability.kw) || knows(run).length >= ABILITIES) {
      return;
    }
    const pointsToPay = reward.n ?? 2;
    sig.kws = [...knows(run), ability.kw];
    delete sig.kw;
    if (ability.faction) {
      sig.faction ??= ability.faction;
    }
    // The same side may pay more than once.
    for (const side of choice.slice(0, pointsToPay)) {
      grow(run, side, -1);
    }
  }

  // Your card bonds with a partner, in the form chosen.
  function applyMentor(run, reward, choice) {
    let form;
    if (reward.forms) {
      form = reward.forms[choice[0]] ?? reward.forms[0];
    } else {
      // an offer saved before bonds had forms
      form = { kind: "symbol", gains: reward.gains, side: Turf.SIDES[reward.side] };
    }
    if (form.kind === "symbol") {
      run.sig.bond = { with: reward.key, gains: form.gains, side: form.side };
    } else {
      run.sig.bond = { with: reward.key, kind: form.kind };
    }
  }

  function applyQuirk(run, reward) {
    const quirk = QUIRKS.find(q => q.id === reward.quirk);
    run.sig.sides = run.sig.sides.map((value, i) => (isNumber(value) ? trained(value, quirk.add[i]) : value));
    run.nerve = Math.min(nerve(run), run.nerve + (quirk.nerve || 0));
    run.quirks.push(quirk.id);
  }

  /* Put a chosen reward into the run. choice = the sides (or the form) picked,
     for the rewards that ask. Returns false if it couldn't be taken (a recruit
     with a full roster). by = every real card, by key: with it, a recruit obeys
     the build rule. */
  function apply(run, reward, choice = [], by = null) {
    const sig = run.sig;

    // Offered a faction and took something else: remember, so it's pushed less next time.
    const wasOfferedFaction = run.wait?.kind === "reward" && run.wait.options?.some(o => o.kind === "faction");
    if (reward.kind !== "faction" && wasOfferedFaction) {
      run.passed = (run.passed || 0) + 1;
    }

    if (reward.kind === "recruit") {
      if (!applyRecruit(run, reward, by)) {
        return false;
      }
    } else if (reward.kind === "train") {
      const howMany = reward.needs === "side" ? 1 : 2;
      for (const side of choice.slice(0, howMany)) {
        grow(run, side, 1);
      }
    } else if (reward.kind === "symbol") {
      const side = choice[0];
      if (ripe(run).includes(side)) {
        sig.sides[side] = reward.symbol;
        // a bond that changed this same side has nothing left to change
        if (sig.bond?.side === Turf.SIDES[side]) {
          sig.bond = null;
        }
      }
    } else if (reward.kind === "path") {
      applyPath(run, reward, choice);
    } else if (reward.kind === "faction") {
      if (SYMBOLS.some(f => f.id === reward.faction)) {
        sig.faction = reward.faction;
      }
    } else if (reward.kind === "mentor") {
      applyMentor(run, reward, choice);
    } else if (reward.kind === "perk") {
      if (!has(run, reward.perk)) {
        run.perks.push(reward.perk);
      }
    } else if (reward.kind === "quirk") {
      applyQuirk(run, reward);
    } else if (reward.kind === "nerve") {
      run.nerve = Math.min(nerve(run), run.nerve + reward.nerve);
    }

    if (run.nerve <= 0) {
      run.nerve = 0;
      run.over = "lost";
    }
    return true;
  }


  /* ====================================================================
     MOVING ON
     ==================================================================== */

  /* What happened over the whole run, for the summary at the end. A run begun
     before this was kept starts from nothing. */
  function tally(run) {
    if (!run.stats) {
      run.stats = {
        taken: 0, lost: 0, nerveLost: 0, nerveBack: 0, dugNerve: 0,
        coins: 0, spent: 0, quits: 0, clean: 0, tries: {}, stops: {}
      };
    }
    return run.stats;
  }

  // Count one more try at the stop you are heading for.
  function countTry(run) {
    const tries = tally(run).tries;
    const kind = run.map.nodes[run.going]?.kind ?? "duel";
    const key = `${run.district}:${run.going}:${kind}`;
    tries[key] = (tries[key] ?? 0) + 1;
  }

  /* Set off for a stop. A fight is settled later by fought(); a shop or a rest
     opens its screen now. Returns the stop, or null if you can't go there. */
  function enter(run, id, cards, roll = null) {
    const stop = run.map.nodes[id];
    if (!stop || !choices(run).includes(stop)) {
      return null;
    }
    run.going = id;

    const isFight = ["duel", "hard", "boss"].includes(stop.kind);
    if (!isFight) {
      const visits = tally(run).stops;
      visits[stop.kind] = (visits[stop.kind] ?? 0) + 1;
    }

    if (stop.kind === "rest") {
      run.wait = { kind: "rest", options: [rest(), train(run)].filter(Boolean) };
    } else if (stop.kind === "shop") {
      roll ??= diceFor(run, `shop:${run.district}:${id}`);
      run.wait = { kind: "shop", options: stock(run, cards, roll) };
    }
    return stop;
  }

  /* A duel ended.
       won     did you win?
       theirs  the points the opponent scored. That is what it costs you in
               Nerve, win or lose.
       takes   [cards you captured, cards they captured] in that duel
     A loss gets you nothing and leaves you where you were. */
  function fought(run, won, theirs, cards, roll = null, takes = [0, 0]) {
    roll ??= diceFor(run, `win:${run.district}:${run.going}`);
    const kind = run.map.nodes[run.going].kind;
    const cost = Math.max(0, theirs);
    const stats = tally(run);
    const nerveBefore = run.nerve;
    const coinsBefore = run.coins;

    stats.taken += takes[0];
    stats.lost += takes[1];
    stats.nerveLost += Math.min(cost, run.nerve);
    countTry(run);
    if (won && cost === 0) {
      stats.clean++;
    }

    try {
      return settle(run, won, kind, cost, cards, roll);
    } finally {
      // whatever happened in there, note the coins and Nerve it gave
      stats.coins += Math.max(0, run.coins - coinsBefore);
      stats.nerveBack += Math.max(0, run.nerve - (nerveBefore - cost));
    }
  }

  // The result of a duel, put into the run.
  function settle(run, won, kind, cost, cards, roll) {
    run.nerve -= cost;
    run.last = { won, cost };
    if (!won) {
      run.losses++;
    }
    if (run.nerve <= 0) {
      run.nerve = 0;
      run.over = "lost";
      run.wait = { kind: "over" };
      return;
    }
    if (!won) {
      run.going = null;                            // back to the map, to try again or go elsewhere
      return;
    }

    run.wins++;
    run.coins += Math.round(COINS[kind] * (has(run, "pockets") ? 1.5 : 1));
    if (has(run, "wind")) {
      run.nerve = Math.min(nerve(run), run.nerve + 1);
    }

    if (kind === "boss") {
      // A boss beaten: your card grows all round, and you get your breath back.
      const sidesBefore = [...run.sig.sides];
      run.sig.sides = run.sig.sides.map(value => (isNumber(value) ? trained(value, 1) : value));
      run.nerve = Math.min(nerve(run), run.nerve + BOSS_HEAL);
      if (run.district === DISTRICTS - 1) {
        run.over = "won";
        run.wait = { kind: "over" };
        return;
      }
      run.wait = {
        kind: "reward",
        from: kind,
        boss: { before: sidesBefore, heal: BOSS_HEAL },
        options: rewards(run, kind, cards, roll)
      };
      return;
    }

    const growthOffer = growth(run, kind, roll);
    run.wait = { kind: "reward", from: kind, grow: growthOffer, options: rewards(run, kind, cards, roll) };
  }

  // Leaving a duel half-way counts as losing it, and costs QUIT_COST Nerve.
  function quit(run) {
    const stats = tally(run);
    stats.quits++;
    stats.nerveLost += Math.min(QUIT_COST, run.nerve);
    countTry(run);
    run.losses++;
    run.going = null;
    run.nerve -= QUIT_COST;
    if (run.nerve <= 0) {
      run.nerve = 0;
      run.over = "lost";
      run.wait = { kind: "over" };
    }
  }

  /* Done with this stop: you are standing on it now. After a boss, you move to
     the next city and its map is drawn. */
  function onward(run, roll = null) {
    run.wait = null;
    if (run.over) {
      run.wait = { kind: "over" };
      return;
    }
    const stop = run.map.nodes[run.going];
    run.going = null;
    if (!stop) {
      return;
    }
    if (stop.kind !== "boss") {
      run.at = stop.id;
      if (!run.path) {
        run.path = [];
      }
      run.path.push(stop.id);
      return;
    }
    run.district++;
    run.at = null;
    run.path = [];
    run.map = chart(roll ?? diceFor(run, `map:${run.district}`));
  }

  /* What a shop has: three cards on the top shelf (the third one better, and
     one of the three at half price), and under them a perk, a lesson for your
     card (dearer every time you buy one in a run) and a breather. Each can be
     bought once. */
  function stock(run, cards, roll) {
    const keysOnShelf = new Set();
    const shelf = [];
    for (const better of [false, false, true]) {
      for (let tries = 0; tries < 8; tries++) {
        const card = recruit(run, cards, roll, better);
        if (card && !keysOnShelf.has(card.key)) {
          keysOnShelf.add(card.key);
          let cost = PRICE.recruit;
          if (card.legend) cost = PRICE.legend;
          else if (better) cost = PRICE.better;
          shelf.push({ ...card, cost, shelf: "card" });
          break;
        }
      }
    }
    if (shelf.length) {
      const onSale = pick(roll, shelf);
      onSale.was = onSale.cost;
      onSale.cost = Math.ceil(onSale.cost / 2);
    }

    const counter = [
      [perk(run, roll), PRICE.perk],
      [lesson(run), PRICE.train + PRICE.more * (run.lessons || 0)],
      [rest(SHOP_HEAL), PRICE.nerve]
    ];
    const items = [...shelf];
    for (const [offer, cost] of counter) {
      if (offer) {
        items.push({ ...offer, cost, shelf: "counter" });
      }
    }
    return items;
  }

  /* Pay for something in the shop. Returns true if it went through (the caller
     then applies it with apply). */
  function buy(run, item) {
    if (run.coins < item.cost) {
      return false;
    }
    tally(run).spent += item.cost;
    run.coins -= item.cost;
    if (item.kind === "train") {
      run.lessons = (run.lessons || 0) + 1;
    }
    return true;
  }

  // Does this hand hold a card with House Edge (Meg's ability)?
  function hasHouseEdge(cardsInHand) {
    return (cardsInHand || []).some(card => card && [card.keyword, ...(card.kws || [])].includes("house_edge"));
  }

  /* Do you get to choose who plays first? Always with the "Opening move" perk.
     Also if you brought House Edge and they didn't. */
  function calls(run, mine, theirs) {
    return has(run, "first") || (hasHouseEdge(mine) && !hasHouseEdge(theirs));
  }

  /* How the duel is set up. {} means a coin decides who goes first.
     If only they have House Edge, they choose to play second. */
  function setup(run, mine, theirs) {
    if (calls(run, mine, theirs)) {
      return { first: run.second ? 1 : 0 };
    }
    if (hasHouseEdge(theirs) && !hasHouseEdge(mine)) {
      return { first: 0, why: "House Edge: they chose to play second" };
    }
    return {};
  }


  /* ====================================================================
     WHAT OTHER FILES CAN USE
     ==================================================================== */
  return {
    // settings
    NERVE, COINS, PRICE, LEVELS, SYMBOL_AT, CAP, GROWTH, POINTS, HEAD_START, HEAD, ABILITIES, BURN,
    ROSTER, DISTRICTS, ROWS, LANES, STOPS, PERKS, QUIRKS, PATHS, PLACES, CLASSES, SYMBOLS, FACTIONS, QUIT_COST,
    // the dice
    seeded, diceFor, dayNumber, nextDayAt, dailySeed,
    // a run
    level, nerve, opening, start, chart, choices, row, enter, foe, fought, quit, onward,
    // rewards and the shop
    rewards, growth, grow, apply, path, buy, burn, burns, tally,
    // cards
    knows, sigCard, roster, hand, dismiss, has, look, power,
    // the build rule
    BUILD_RULE, place, handProblem, tidyHand,
    // who goes first
    setup, calls
  };
})();
if (typeof module !== "undefined") module.exports = Climb;
