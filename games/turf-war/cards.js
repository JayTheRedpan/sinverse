/* Draws cards. No rules in here. */
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const FACTION = { "SinCorp": ["sincorp", "#f0527a"], "The Pack": ["pack", "#a9b4ff"], "The Paws": ["paws", "#3fd0b4"], "The Resistance": ["resistance", "#ff9d4a"] };
const RARE = { Common: "#a89a8c", Uncommon: "#8fae7c", Cherished: "#e88fae", Rare: "#7fa3cf", Epic: "#a678d8", Legendary: "#ffc890" };
const RARITIES = ["Legendary", "Epic", "Rare", "Cherished", "Uncommon", "Common"];
const FINISH = { "": "Regular", foil: "Foil", holo: "Holo", giant: "Giant", gilded: "Gilded" };
/* a Toy doesn't grow: on a Toy the giant version is Micro, tiny under a huge paw */
const isMicro = (c, finish) => finish === "giant" && !!c?.toy, finishName = (c, finish) => isMicro(c, finish) ? "Micro" : FINISH[finish];
const pic = n => `url(img/${n}.webp)`, mask = n => `--m:${pic(n)}`;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
/* a card of two factions shows both backgrounds, split along the diagonal */
const second = (c, kind = "scene-") => { const f = !c.plainScene && c.factions.filter(x => FACTION[x])[1]; return f ? `<div class="scene2" style="background-image:${pic(kind + FACTION[f][0])}"></div>` : ""; };
const crest = c => c.plainScene ? undefined : c.factions.map(x => FACTION[x]).find(Boolean);        // plainScene: wears a faction's symbol but keeps its own picture
/* the stand-in figure for a card with no art. c.sil names another one (img/<name>-full.webp) */
const beast = c => c.sil || (/bunny|rabbit|hare/i.test(c.species) ? "bunny" : "bear");
const badges = c => c.factions.filter(f => FACTION[f]).map(f => `<u title="${esc(f)}" style="${mask(FACTION[f][0])};--fc:${FACTION[f][1]}"></u>`).join("");
/* Art appears when it has loaded; until then there's a silhouette.
   The art files are full-size drawings, and a phone or tablet can't hold a page of them in memory (an iPad reloads the page,
   then gives up). So: a picture is only fetched when its card comes near the screen, two at a time, and once it's in it is
   redrawn at the size the card shows it and the big one is let go.
   The small copies are kept (KEEP of them, the least recently used dropped first). The Climb redraws its screens all the
   time, the same cards again and again, and without this every redraw fetched and unpacked each full-size picture anew:
   the longer a run went, and the more cards on a screen (the shops), the further behind it fell. A picture asked for by a
   screen that has since gone is skipped. */
const waiting = [], SHARP = 1.3, KEEP = 160, BIG = 420 * 760, kept = new Map(), watched = new Set();
let busy = 0, sweeping = 0;
const near = "IntersectionObserver" in window && new IntersectionObserver(seen => { for (const s of seen) if (s.isIntersecting) { near.unobserve(s.target); watched.delete(s.target); waiting.push(s.target.fetchArt); next(); } }, { rootMargin: "500px" });
function next() {
  while (busy < 2 && waiting.length) { busy++; waiting.shift()().finally(() => { busy--; next(); }); }
}
/* how much smaller than the picture (wide w, high h) the box shows it */
function scale(box, el, w, h) {
  const r = box.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), fit = [(r.width || 300) * dpr / w, (r.height || 420) * dpr / h];
  return SHARP * (getComputedStyle(el).objectFit === "cover" ? Math.max(...fit) : Math.min(...fit));
}
/* A drawing surface nobody shows any more is handed back at once. A tablet only allows a page so much of these in total,
   and is slow to notice the ones that were thrown away: past the limit new pictures simply come out blank. */
const free = c => { if (c && !c.isConnected) c.width = c.height = 0; };
function remember(url, c, w, h, box) {
  const was = kept.get(url);
  if (was && was.c !== c) { if (was.c.width * was.c.height > c.width * c.height && c.width * c.height > 0) return; free(was.c); }        // never swap a sharper copy for a blurrier one
  kept.delete(url); kept.set(url, { c, w, h, box: box ?? was?.box });
  if (kept.size > KEEP) { const [old, gone] = kept.entries().next().value; kept.delete(old); free(gone.c); }
}
function small(box, i, url) {
  const k = scale(box, i, i.naturalWidth, i.naturalHeight);
  if (!(k < .8)) return;                    // already about the right size
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
  c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
  if (c.width * c.height <= BIG) remember(url, c, i.naturalWidth, i.naturalHeight, box);        // a card opened up to full size isn't worth holding on to
  i.replaceWith(c); i.onload = i.onerror = null; i.src = "";        // lets the browser drop the full-size picture
}
/* the kept copy, if it's sharp enough for this box: no fetching, no unpacking */
function again(box, url, then) {
  const hit = kept.get(url);
  if (!hit || !hit.c.width) return false;
  /* If the screen that last showed the kept copy is gone (the usual case: the same screen drawn again), this card takes
     that very copy: nothing new is made. Only a picture shown twice at once gets a second surface. */
  const spare = !hit.c.isConnected, c = spare ? hit.c : document.createElement("canvas");
  box.append(c);
  if (hit.c.width < hit.w * scale(box, c, hit.w, hit.h) * .8) { c.remove(); return false; }        // this box shows it bigger than the copy is
  if (spare) { const old = hit.box; hit.box = box; if (old && old !== box) { old.classList.remove("ok"); if (near && old.fetchArt) { near.observe(old); watched.add(old); } } }        // (its old card, if it's ever shown again, asks afresh)
  else { c.width = hit.c.width; c.height = hit.c.height; c.getContext("2d").drawImage(hit.c, 0, 0); }
  remember(url, hit.c, hit.w, hit.h);
  box.style.setProperty("--low", Math.max(0, 1.05 - 1.14 * hit.h / hit.w).toFixed(3));
  then?.({ naturalWidth: hit.w, naturalHeight: hit.h }); box.classList.add("ok");
  /* A box can still be growing when its card is made (a card opening up to full size). Look again once it has settled:
     if it shows the picture bigger than the copy is, fetch the real thing and swap it in */
  setTimeout(() => { try { if (box.isConnected && c.isConnected && c.width < hit.w * scale(box, c, hit.w, hit.h) * .8) { waiting.push(() => box.fetchArt(true)); next(); } } catch { /* the copy stays */ } }, 450);
  return true;
}
function photo(box, url, then) {
  if (!url) return;
  box.fetchArt = fresh => new Promise(done => {
    if (!box.isConnected) return done();        // the screen it was for has been redrawn
    try { if (fresh !== true && again(box, url, then)) return done(); } catch { /* fetch it, then */ }
    const i = new Image();
    i.alt = ""; i.draggable = false; i.decoding = "async";
    i.onload = () => {
      if (!box.isConnected) { i.src = ""; return done(); }
      // wide art on a giant card is short: it stands on the panel, not in mid-air
      box.style.setProperty("--low", Math.max(0, 1.05 - 1.14 * i.naturalHeight / i.naturalWidth).toFixed(3));
      for (const old of box.querySelectorAll(":scope > canvas, :scope > img")) { old.remove(); if (old.tagName === "CANVAS" && ![...kept.values()].some(k => k.c === old)) free(old); }        // a smaller copy shown meanwhile
      box.append(i); then?.(i);
      try { small(box, i, url); } catch { /* keep the picture as it came */ }
      box.classList.add("ok"); done();
    };
    i.onerror = () => done(); i.src = url;
  });
  if (!near) { waiting.push(box.fetchArt); return next(); }
  near.observe(box); watched.add(box);
  // a card whose picture is already kept shows it at once, as soon as it's on the page: no wait, no flicker of the silhouette
  if (kept.has(url)) queueMicrotask(() => { try { if (box.isConnected && watched.has(box) && again(box, url, then)) { near.unobserve(box); watched.delete(box); } } catch { /* the usual way, then */ } });
  if (watched.size > 400 && !sweeping) sweeping = setTimeout(() => { sweeping = 0; for (const b of watched) if (!b.isConnected) { near.unobserve(b); watched.delete(b); } }, 3000);        // screens that were redrawn before their cards were ever seen
}
/* "+3 on every side" as one symbol: a four-pointed star (one point per side) with the number in it */
const boost = n => `<span class="st" role="img" aria-label="${n} on every side"><u style="${mask("star")}"></u><b${n[0] === "+" ? "" : ' class="neg"'}>${n}</b></span>`;
/* the double-points space, as a small outlined tag like the one the board puts on a card that sits there */
const X2 = '<u class="x2" role="img" aria-label="the ×2 space"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg>2</u>';
function rich(t) {
  return t.replace(/([+−-]\d+) on every side/g, (_, n) => boost(n)).replace(/up to ([+−-]\d+)/g, (_, n) => "up to " + boost(n))
    .replace(/\[(.+?)\]/g, '<u class="k">$1</u>')
    .replace(/\{x2\}/g, X2)
    .replace(/\{(.+?)\}/g, (_, s) => `<u class="i" role="img" aria-label="${s}" style="${mask(s)};--fc:var(--${s})"></u>`)
    .replace(/<(Pack|Resistance|Paws|SinCorp)>/g, (_, f) => { const x = FACTION["The " + f] || FACTION[f]; return `<u class="i" role="img" aria-label="${f}" style="${mask(x[0])};--fc:${x[1]}"></u>`; });
}
const abilities = c => c.kws.map(k => Turf.ABILITIES[k][0]).join(", ");

/* ---- the square picture on small cards */
function art(c) {
  const f = crest(c), a = el("div", "art");
  a.style.cssText = `--rare:${RARE[c.rarity]};--sil:${pic(beast(c))};--scene:${pic("scene-" + (f ? f[0] : "none"))}`;
  a.innerHTML = second(c);
  const p = el("div", "pic"); a.append(p);
  if (!c.face && !c.full && f) { p.classList.add("sym"); p.innerHTML = `<div class="crest" style="${mask(f[0])};color:#f3e6d8"></div>`; }
  else photo(p, c.face || c.full);
  return a;
}
function setSides(box, sides, base, count) {
  $$(".s", box).forEach((s, i) => {
    const v = sides[i], num = !Turf.symbol(v) && !Turf.symbol(base[i]), up = num && v > base[i], down = num && v < base[i], old = s.dataset.v;
    s.className = `s s${i}` + (Turf.symbol(v) ? " " + v : "") + (up ? " up" : down ? " down" : "");
    s.dataset.v = v;
    s.innerHTML = Turf.symbol(v) ? `<u role="img" aria-label="${v}" style="${mask(v)}"></u>` : v;
    if (count && old !== undefined && old !== String(v))
      s.animate([{ transform: "translate(-50%,-50%) scale(1)" }, { transform: "translate(-50%,-50%) scale(1.7)" }, { transform: "translate(-50%,-50%) scale(1)" }], 420);
  });
}
/* ---- a small card, as in the duel. t = 0 yours, 1 Sini's, "" neither */
function cardEl(c, t, sides = c.sides) {
  const e = el("div", `card t${t}`), ability = abilities(c);
  e.card = c;
  e.innerHTML = `<div class="inner"><div class="face front">${"<span class=s></span>".repeat(4)}<div class="cap"><b>${esc(c.name)}</b><i>${ability}</i></div>
    <div class="fac">${badges(c)}</div><div class="lock"></div></div><div class="face back"></div></div>`;
  $(".front", e).prepend(art(c));
  setSides(e, sides, c.base ?? c.sides);
  const len = Math.max(c.name.length / 11, ability.length / 17);      // long names shrink to fit
  if (len > 1) $(".cap", e).style.zoom = Math.max(.7, 1 / len);
  return e;
}
/* The height scale beside the art, to scale, like on the cards Sini draws: a mark every
   few feet, counted up from the character's feet. i = the loaded picture (for its shape).
   All in units of the card's width; the art's box is the one in cards.css (.big .stand). */
function ruler(e, c, i) {
  const r = $(".rule", e), stand = $(".stand", e);
  if (!r || !c.inches || !i?.naturalWidth || stand.classList.contains("solid") || stand.classList.contains("sym")) return;
  const high = stand.classList.contains("high"), [bw, bh, top] = high ? [1.12, .78 * 1.4, .118 * 1.4] : [.84, .62 * 1.4, .05 * 1.4];
  const tall = Math.min(bh, bw * i.naturalHeight / i.naturalWidth), feet = high ? top + tall : top + bh;
  const foot = tall / (c.inches * (1 + c.head / 100)) * 12, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find(s => s * foot >= .112) ?? 2000;
  // down to just above the name, wherever the text block starts on this card
  const nm = $(".nm", e), txt = $(".txt", e), to = e.offsetWidth ? (txt.offsetTop + nm.offsetTop) / e.offsetWidth - .02 : .76;
  const from = 140 / 750, at = y => `top:${(y / 1.4 * 100).toFixed(2)}%`;
  let out = "";
  for (let k = 0; feet - k * step * foot > from && k < 200; k++) for (let q = 0; q < 4; q++) {
    const y = feet - (k + q / 4) * step * foot;
    if (y > from && y < to) out += q ? `<i style="${at(y)}"></i>` : `<i class="m" style="${at(y)}"></i><b style="${at(y)}">${k * step}′</b>`;
  }
  r.innerHTML = out;
}
/* ---- the whole card, the way it looks in Discord */
/* what only Gilded cards have: corners, a light that sweeps over, and glints */
const GOLD = r => (r === "legendary" ? "" : `<div class="trim" style="background-image:${pic("gold-trim")}"></div>`) + '<div class="sweep"></div>' +
  [[17, 11.2, 30], [12.3, 31.4, 17], [31, 6.3, 13], [87.3, 28.6, 26], [79.7, 44.8, 15], [92, 37.9, 11], [18.7, 48, 21], [64.3, 6.9, 17]]
    .map(([x, y, s], i) => `<i class="glint" style="left:${x}%;top:${y}%;--s:${s / 330};--d:${-(i * 1.37 % 4).toFixed(2)}s"></i>`).join("");
function bigEl(c, sides = c.sides, finish = "") {
  const gold = finish === "gilded", f = crest(c), micro = isMicro(c, finish), e = el("div", `big r-${c.rarity.toLowerCase()}` + (finish ? " f-" + finish : "") + (micro ? " f-micro" : "")), r = c.rarity.toLowerCase(), sym = !c.full && !!f;
  e.style.cssText = `--rare:${RARE[c.rarity]};--scene:${pic((gold ? "gold-scene-" : "scene-") + (f ? f[0] : "none"))}`;
  const giant = finish === "giant", frame = `style="background-image:${pic((gold ? "gold-frame-" : "frame-") + r)}"`;
  const stand = `<div class="stand${sym ? " sym" : c.solid ? " solid" : c.rarity === "Legendary" && !micro ? " high" : ""}" style="--sil:${pic(beast(c) + "-full")};${sym ? mask(f[0]) : ""}"></div>`;
  // Micro: its own lit scene, a paw through the broken top, and the character small on the ground (in front of the shade)
  e.innerHTML = `${giant ? '<div class="scene1"></div>' : ""}${micro ? "" : second(c, gold ? "gold-scene-" : "scene-") + `<div class="bands" style="background-image:${pic("bands-" + r)}"></div>`}${finish === "foil" || finish === "holo" ? '<div class="shine"></div>' : ""}${giant ? `<div class="frame under" ${frame}></div><div class="smash" style="background-image:${pic("giant-" + r)}"></div>` : ""}${micro ? `<div class="paw" style="background-image:${pic("micro-" + r)}"></div>` : stand}
    ${giant && !micro ? '<div class="city"></div>' : ""}<div class="shade"></div>${micro ? stand : ""}${giant ? "" : '<div class="rule"></div>'}<div class="frame${giant ? " low" : ""}" ${frame}></div>${gold ? GOLD(r) : ""}${c.plays ? `<div class="plate">${"<span class=s></span>".repeat(4)}</div>` : ""}
    <div class="txt"><div class="nm"><b>${esc(c.name)}</b><span>${c.tall}</span></div><div class="sp"><span>${esc([c.species, c.role].filter(Boolean).join(", "))}</span><span class="fac">${badges(c)}</span></div>
    <div class="ru">${c.text.map(([h, t]) => `<div><em>${esc(h)}:</em> ${rich(t.replace(/^\* /, "✱ ")).replace("✱", "<em>✱</em>")}</div>`).join("") || `<div class="none">${c.plays ? "—" : "Not in Turf War yet"}</div>`}</div><div class="ft"><span>${esc(c.cls)}${c.key?.startsWith("custom:") ? `${c.cls ? " · " : ""}<i class="crew" title="You may bring two of this card">Crew</i>` : ""}</span><b>${c.from ? esc(c.from) + " " : ""}${finish ? finishName(c, finish) + " " : ""}${c.rarity}</b></div>${c.artist ? `<div class="by"><u style="${mask("brush")}"></u>${esc(c.artist)}</div>` : ""}</div>`;
  if (c.plays) {
    setSides($(".plate", e), sides, c.base ?? c.sides);
    if (c.bond?.side && !c.bonded) $$(".plate .s", e)[Turf.SIDES.indexOf(c.bond.side)].classList.add("star");
  }
  if (c.name.length > 8) $(".nm b", e).style.fontSize = 2.5 * 8 / c.name.length + "em";
  const long = c.text.flat().join("").length;                         // a lot to say: smaller letters
  if (long > 135) $(".ru", e).style.fontSize = Math.max(.76, 1.08 * Math.sqrt(135 / long)) + "em";
  if (!sym) photo($(".stand", e), c.full, i => ruler(e, c, i));
  return e;
}
/* ---- a card over everything. more = what to show under it */
let closeZoom = null;
function zoom(c, sides, more = null, finish = "") {
  closeZoom?.();
  const z = $("#zoom"), was = document.activeElement, opened = performance.now();
  z.replaceChildren(bigEl(c, sides, finish), ...(more ? [more] : []));
  z.setAttribute("aria-label", c.name); z.hidden = false; z.focus({ preventScroll: true });
  $(".big", z).animate([{ transform: "scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 230, easing: "cubic-bezier(.2,1.2,.4,1)" });
  // the tap that opens a card also "clicks" what appears under the finger: ignore that one
  z.onclick = e => { if (performance.now() - opened > 350 && !e.target.closest("a,button")) closeZoom?.(); };
  CardPicture.over($(".big", z), c, sides, finish);
  closeZoom = () => { z.hidden = true; closeZoom = null; was?.focus?.({ preventScroll: true }); };
}
addEventListener("keydown", e => { if (e.key === "Escape") closeZoom?.(); });
