/* How the site and Sini swap builds and collections. The same as cogs/cards/codes.py in Sini:
   build       the cards' wiki names with dots between: becka.bella.jay.popo.vex
   collection  three letters per card you own, worked out from its id */
const Codes = (() => {
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const tail = k => k.slice(k.indexOf(":") + 1);
  const slug = (key, keys) => keys.filter(k => tail(k) === tail(key)).length < 2 ? tail(key) : key.replace(":", "~");
  const build = (hand, keys) => hand.map(k => slug(k, keys)).join(".");

  /* A shared build takes its name along: "Paws and toys = jay.popo.vex", or &name= in a link */
  const PLAIN = ["", "my build", "shared build"];
  const clean = n => [...n.replace(/[=`<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim()].slice(0, 30).join("").trim();
  const share = (name, hand, keys) => (PLAIN.includes(clean(name).toLowerCase()) ? "" : clean(name) + " = ") + build(hand, keys);
  const nameInLink = name => PLAIN.includes(clean(name).toLowerCase()) ? "" : "&name=" + encodeURIComponent(clean(name)).replace(/[()'*!]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  function readName(text) {
    text = text.trim().replace(/^[<`]+|[>`]+$/g, "");
    if (/[?&]build=/.test(text)) {
      const m = text.match(/[?&]name=([^&#\s]*)/);
      try { return m ? clean(decodeURIComponent(m[1].replace(/\+/g, " "))) : ""; } catch { return ""; }
    }
    return text.includes("=") && !text.startsWith("own=") ? clean(text.slice(0, text.lastIndexOf("="))) : "";
  }

  function readBuild(text, keys) {
    text = text.trim().replace(/^[<`]+|[>`]+$/g, "");
    const link = text.match(/[?&]build=([^&#]*)/);
    if (link) text = decodeURIComponent(link[1].replace(/\+/g, " "));
    else text = text.slice(text.lastIndexOf("=") + 1);
    const known = new Map(keys.flatMap(k => [[slug(k, keys).toLowerCase(), k], [k.toLowerCase(), k]]));
    const words = text.toLowerCase().split(/[.,;+\s]+/).filter(Boolean).slice(0, 20);
    return { hand: words.filter(w => known.has(w)).map(w => known.get(w)), lost: words.filter(w => !known.has(w)) };
  }
  function three(key) {
    let h = 0x811C9DC5;
    for (const b of new TextEncoder().encode(key)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    h = (h ^ (h >>> 18)) >>> 0;
    return LETTERS[h >>> 12 & 63] + LETTERS[h >>> 6 & 63] + LETTERS[h & 63];
  }
  /* what comes after the # of a link from Sini -> { own: {card id: copies}, builds: [{name, hand}] } */
  function readLink(hash, keys) {
    const parts = hash.replace(/^#/, "").split("&"), first = parts.find(p => p.startsWith("own="));
    if (first === undefined) return null;
    const byCode = new Map(keys.map(k => [three(k), k])), own = {}, builds = [];
    for (const c of first.slice(4).match(/.{3}/g) || []) {
      const k = byCode.get(c);
      if (k) own[k] = (own[k] || 0) + 1;
    }
    for (const p of parts) if (p.startsWith("b=")) {
      const cut = p.indexOf("~");
      try { builds.push({ name: decodeURIComponent(p.slice(2, cut)).slice(0, 30), hand: readBuild(p.slice(cut + 1), keys).hand }); } catch { /* a cut-off link */ }
    }
    return { own, builds };
  }
  /* the same, pasted: only the code, or the whole link */
  function readMine(text, keys) {
    const code = text.match(/own=[^\s`<>)]*/);
    return code && readLink(code[0], keys);
  }
  return { build, share, nameInLink, readName, readBuild, readLink, readMine, three };
})();
if (typeof module !== "undefined") module.exports = Codes;
