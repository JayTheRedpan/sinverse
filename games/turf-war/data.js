/* Puts the cards together: numbers, rarities and bonds from _data/cards.json (the file Sini
   reads too), and names, species, heights, factions and art from the character files. */
const CardData = (() => {
  const SITE = ["species", "height", "faction", "class", "role", "image", "profile_image", "artist", "height_correction", "headroom_pct"];
  const grab = async (url, need) => {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) { if (need) throw Error(`${url} (${r.status})`); return []; }
    return r.json();
  };
  const tall = h => h ? `${Math.floor(Math.round(h) / 12)}′${Math.round(h) % 12}″` : "";

  /* the forms of bond that aren't a side turning into a symbol. With the partner in your hand: */
  const BONDS = {
    boost: () => "+1 on every side.",
    rescue: n => `If the enemy holds ${n}, playing this card next to ${n} takes ${n} back, whatever the numbers.`,
    lead: n => `When you play this card, ${n} gets +2 on every side while still in your hand.`
  };
  function text(game, names) {
    const out = game.keyword && Turf.ABILITIES[game.keyword] ? [[...Turf.ABILITIES[game.keyword]]] : [], b = game.bond;
    if (b) {
      const a = Turf.ABILITIES[b.gains], n = names[b.with];
      out.push([`Bond (${n})`, BONDS[b.kind]?.(n) ?? (a ? `Gains ${a[0]}: ${a[1][0].toLowerCase()}${a[1].slice(1)}` : `* becomes {${b.gains}}`)]);
    }
    return out;
  }
  function make(entry, names) {
    const list = x => Array.isArray(x) ? x : x ? [x] : [];
    const game = { ...entry.game }, kind = list(entry.class), factions = list(entry.faction);
    if (game.bond && !names[game.bond.with]) delete game.bond;
    const plays = Turf.SIDES.every(s => Turf.symbol(game[s]) || Number.isInteger(game[s]));
    const species = list(entry.species).join(" / "), role = String(list(entry.role)[0] || "").replace(/^['"]|['"]$/g, "");
    return {
      key: entry.id, name: entry.name, rarity: entry.rarity, plays,
      sides: Turf.SIDES.map(s => game[s] ?? 0), kws: game.keyword && Turf.ABILITIES[game.keyword] ? [game.keyword] : [],
      bond: game.bond ? { ...game.bond, name: names[game.bond.with] } : null,
      toy: kind.includes("Toy"), sylph: kind.includes("Sylph"), big: kind.includes("Giantess") || kind.includes("Sylph"),
      pack: factions.includes("The Pack"), resistance: factions.includes("The Resistance"), factions, kind,
      species, role, cls: kind[0] || "", tall: tall(entry.height), text: plays ? text(game, names) : [],
      face: entry.profile_image || "", full: /:\/\//.test(entry.image || "") ? entry.image : "",
      wiki: /^(canon|fan):/.test(entry.id) ? entry.id.split(":")[1] : null,
      // for the height scale next to the art: how tall in inches, and the room the ears take
      inches: (+entry.height || 0) * (+entry.height_correction || 1), head: +entry.headroom_pct || 0,
      // who drew the picture: "artist": "Name" on the card in cards.json, or on the character in characters.json
      artist: typeof entry.artist === "string" ? entry.artist.replace(/\s+/g, " ").trim().slice(0, 40) : ""
    };
  }
  async function load(base = "../../_data/") {
    const [deck, canon, fan] = await Promise.all([grab(base + "cards.json", true), grab(base + "characters.json", true), grab(base + "fan-characters.json")]);
    const site = {};
    for (const [kind, group] of [["canon", canon], ["fan", fan]])
      for (const c of group) if (c.wiki) site[`${kind}:${c.wiki}`] = c;
    const good = deck.filter(c => c && c.id && c.name && c.enabled !== false), names = {};
    for (const c of good) names[c.id] = c.name;
    return good.map(c => {
      const facts = {};
      for (const f of SITE) if (site[c.id]?.[f] != null) facts[f] = site[c.id][f];
      return make({ ...facts, ...c }, names);
    });
  }
  /* How often Sini drops what: _data/drops.json, { rarity: { Common: 42, ... }, finish: { foil: 8, ... } }.
     Sini reads the same file. null if it isn't there. */
  async function drops(base = "../../_data/") {
    try { const d = await grab(base + "drops.json"); return d && d.rarity && typeof d.rarity === "object" ? { rarity: d.rarity, finish: d.finish || {} } : null; }
    catch { return null; }
  }
  return { load, make, text, drops };
})();
