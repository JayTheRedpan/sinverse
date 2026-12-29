/* Card builder: make a card of your own. Everything on it costs points. The prices come
   from simulating hundreds of made-up cards, so if the rules change they need another look. */
const Builder = (() => {
  const BUDGET = { Common: 28, Uncommon: 30, Cherished: 32, Rare: 34, Epic: 40, Legendary: 50 };
  const ABOUT = {
    Common: "Simple and easy to fit in any build. Good for side characters and everyday faces.",
    Uncommon: "A step up from Common, usually with one thing it does really well.",
    Cherished: "For fan characters. Between an Uncommon and a Rare. Most characters of your own belong here.",
    Rare: "A strong card with a style of its own, for important characters in the story.",
    Epic: "A card you plan a whole build around. It shines with the right cards next to it.",
    Legendary: "A powerhouse that's strong all on its own. Only for the biggest names."
  };
  const SIDE = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 9, 8: 11, 9: 14, 10: 20, claw: 16, shield: 12 };
  const SHIELD_AGAIN = 10;               // every shield after the first costs this much more
  // the ones that belong to a single character aren't in here
  const ABILITY = { macro: 1, tiebreak: 2, loyal: 4, devoted: 4, huntress: 2, crush: 5, iron_grip: 5, unity: 5, pack_hunt: 8, underdog: 18, free_use: 23 };
  /* Belonging to a faction is worth something by itself: the card counts for its faction's abilities and captains (a Pack
     card feeds Pack Hunt, a SinCorp card closes an Iron Grip line...). In a build made for it that measured at three or
     four points of numbers, and nothing outside one, so it costs about half that. Each faction a card is in costs it. */
  const FACTION_COST = 2, PLAYED = ["SinCorp", "The Pack", "The Paws", "The Resistance"];        // the factions that do something in the game
  const factions = d => [d.faction].flat().filter(f => PLAYED.includes(f)).length;
  /* who may have what: a class's own abilities, and each faction's */
  const ONLY = { crush: { cls: "Giantess" }, macro: { cls: "Giantess" }, loyal: { cls: "Sylph" }, devoted: { cls: "Sylph" }, free_use: { cls: "Toy" }, underdog: { cls: "Toy" },
    pack_hunt: { faction: "The Pack" }, unity: { faction: "The Resistance" }, huntress: { faction: "The Paws" }, iron_grip: { faction: "SinCorp" } };
  const needs = k => { const r = ONLY[k]; return !r ? "" : r.cls && r.faction ? `${r.faction} ${r.cls} only` : `${r.cls ?? r.faction} only`; };
  const allowed = (k, d) => { const r = ONLY[k]; return !r || ((!r.cls || d.cls === r.cls) && (!r.faction || [d.faction].flat().includes(r.faction))); };
  const SIZES = { small: [4, "Small", "like Iron Grip"], medium: [12, "Medium", "like Pack Hunt"], big: [23, "Big", "like Free Use"] };
  const bondCost = g => Math.ceil((SIDE[g] ?? ABILITY[g] ?? 0) / 2);       // it only works with the right partner
  const CLASSES = ["Giantess", "Sylph", "Toy"], LABEL = ["Top", "Right", "Bottom", "Left"];
  const EMPTY = { name: "", species: "", role: "", feet: "", inches: "", cls: "", faction: [], rarity: "Common", sides: [0, 0, 0, 0], ability: "", finish: "",
    power: "", effect: "", size: "small", partner: "", gains: "", spot: 0 };
  const order = Object.keys(EMPTY);      // links hold the values in this order, so only add at the end
  const side = v => Object.hasOwn(SIDE, v) ? (Turf.symbol(v) ? v : +v) : 0;
  const bonded = d => !!(d.partner.trim() && d.gains);

  function cost(d) {
    return d.sides.reduce((n, v) => n + SIDE[v], 0) + Math.max(0, d.sides.filter(v => v === "shield").length - 1) * SHIELD_AGAIN +
      (d.ability === "custom" ? SIZES[d.size][0] : ABILITY[d.ability] || 0) + (bonded(d) ? bondCost(d.gains) : 0) + FACTION_COST * factions(d);
  }
  /* whatever comes in from a link or the browser's memory: only what makes sense stays */
  function clean(d) {
    const t = (k, n) => String(d[k] ?? "").replace(/\s+/g, " ").slice(0, n), num = (v, most) => v === "" || v == null || !(+v >= 0) ? "" : Math.min(most, Math.round(+v));
    const one = (k, from, or) => typeof d[k] === "string" && Object.hasOwn(from, d[k]) ? d[k] : or;
    if (!allowed(d.ability, d)) d = { ...d, ability: "" };        // a bond may lend any ability: that's the partner's
    return { name: t("name", 20), species: t("species", 24), role: t("role", 24), feet: num(d.feet, 9999), inches: num(d.inches, 11),
      cls: CLASSES.includes(d.cls) ? d.cls : "", faction: [...new Set([d.faction].flat())].filter(f => typeof f === "string" && Object.hasOwn(FACTION, f)).slice(0, 2),
      rarity: one("rarity", BUDGET, "Common"), sides: [0, 1, 2, 3].map(i => side(d.sides?.[i])), ability: d.ability === "custom" ? "custom" : one("ability", ABILITY, ""),
      finish: one("finish", FINISH, ""), power: t("power", 24), effect: t("effect", 140), size: one("size", SIZES, "small"),
      partner: t("partner", 20), gains: d.gains === "claw" || d.gains === "shield" ? d.gains : one("gains", ABILITY, ""), spot: [0, 1, 2, 3].includes(+d.spot) ? +d.spot : 0 };
  }
  function pack(d) {
    const bytes = new TextEncoder().encode(JSON.stringify(order.map(k => d[k])));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unpack(t) {
    try {
      const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
      return Array.isArray(a) ? clean({ ...EMPTY, ...Object.fromEntries(a.slice(0, order.length).map((v, i) => [order[i], v])) }) : null;
    } catch { return null; }
  }
  /* What someone typed -> the marks the cards use. Game words turn into their symbols by
     themselves. Brackets go out and the rest is escaped, so a shared link can't smuggle in code */
  function dress(t) {
    const big = w => w[0].toUpperCase() + w.slice(1).toLowerCase();
    return esc(t.replace(/[<>{}[\]]/g, "")).trim()
      .replace(/\b(toys?|giantess(?:es)?|sylphs?)\b/gi, w => `[${big(w)}]`)
      .replace(/\b(claw|shield)\b/gi, w => `{${w.toLowerCase()}}`)
      .replace(/\bthe (pack|paws|resistance)\b|\b(pack|paws|resistance)(?= cards?\b)|\bsincorp\b/gi, (w, a, b) => `<${a || b ? big(a || b) : "SinCorp"}>`);
  }
  /* the same shape as every other card on this page */
  function card(d, art, cards = [], key = "mine:card") {
    const mate = d.partner.trim(), real = cards.find(c => c.name.toLowerCase() === mate.toLowerCase()), id = real?.key || "mine:partner", names = { [id]: real?.name || mate };
    const c = CardData.make({ id: key, name: d.name.trim() || "Your card", rarity: d.rarity, class: d.cls ? [d.cls] : [], faction: d.faction, species: d.species.trim(), role: d.role.trim(),
      height: d.feet === "" && d.inches === "" ? 0 : (+d.feet || 0) * 12 + (+d.inches || 0), image: art?.url || "",
      game: { top: d.sides[0], right: d.sides[1], bottom: d.sides[2], left: d.sides[3], keyword: d.ability || null,
        ...(bonded(d) ? { bond: { with: id, gains: d.gains, ...(Turf.symbol(d.gains) ? { side: Turf.SIDES[d.spot] } : {}) } } : {}) } }, names);
    if (d.ability === "custom") c.text.unshift([d.power.trim() || "Custom", dress(d.effect) || "…"]);
    c.solid = !!art?.solid;
    return c;
  }

  /* ---- your own picture. It never leaves this device */
  async function picture(file) {
    const img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const s = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) }), x = s.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, s.width, s.height);
    const px = x.getImageData(0, 0, s.width, s.height).data;
    let l = s.width, t = s.height, r = -1, b = -1, clear = 0;
    for (let i = 3, p = 0; i < px.length; i += 4, p++) {
      if (px[i] < 250) clear++;
      if (px[i] > 12) { const X = p % s.width, Y = (p - X) / s.width; if (X < l) l = X; if (X > r) r = X; if (Y < t) t = Y; if (Y > b) b = Y; }
    }
    if (r < 0) throw Error("empty");
    const solid = clear < px.length / 4 * .02;
    // a cutout loses its empty edges; a full picture fills the top of the card
    let w = r - l + 1, h = b - t + 1;
    if (solid) { l = t = 0; w = s.width; h = s.height; const want = .98; if (h > w * want) h = w * want; else { l = (w - h / want) / 2; w = h / want; } }
    const out = Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
    out.getContext("2d").drawImage(s, l, t, w, h, 0, 0, out.width, out.height);
    const url = URL.createObjectURL(await new Promise(ok => out.toBlob(ok, "image/png"))), shown = new Image();
    shown.alt = ""; shown.draggable = false; shown.src = url; await shown.decode();
    return { url, solid, shown };
  }

  const KEEP = 40;                       // how many cards of your own this browser remembers
  function init({ cards, toast, copy, store, play, changed }) {
    const box = $("#builder-tab"), pool = cards.filter(c => c.plays);
    /* "My cards": the ones you saved, as { id, d }. cur = the saved card open in the editor.
       Other pages of the site see them through saved(), as cards like any other. */
    let mine = store.get("mine", []), cur = store.get("cur", null);
    mine = (Array.isArray(mine) ? mine : []).filter(x => x && /^mine:[a-z0-9]{4,12}$/.test(x.id) && x.d).slice(0, KEEP).map(x => ({ id: x.id, d: clean({ ...EMPTY, ...x.d }) }));
    if (!mine.some(x => x.id === cur)) cur = null;
    const called = x => x.d.name.trim() || "Your card";
    /* who a bond can name: every real card, then your other saved cards */
    const known = but => [...cards, ...mine.filter(x => x.id !== but).map(x => ({ key: x.id, name: called(x) }))];
    const saved = () => mine.map(x => Object.assign(card(x.d, null, known(x.id), x.id), { custom: true }));
    const keep = () => { store.set("mine", mine); store.set("cur", cur); };
    // these give their whole team extra numbers, which would change the card you just made
    const mates = pool.filter(c => !c.kws.some(k => ["failed", "blueprint", "worshippers"].includes(k)));
    let d = clean({ ...EMPTY, ...store.get("card", {}) }), art = null;
    const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`, pts = n => `${n} point${n === 1 ? "" : "s"}`, up = t => t[0].toUpperCase() + t.slice(1);
    const field = (id, label, more = "") => `<label class="fld"><span>${label}</span><input id="b-${id}" ${more} autocomplete="off" /></label>`;
    const icon = (n, colour, label) => `<u class="i" role="img" aria-label="${label}" style="${mask(n)};--fc:${colour}"></u>`;
    const WORDS = [["claw", icon("claw", "var(--claw)", "claw")], ["shield", icon("shield", "var(--shield)", "shield")], ...CLASSES.map(c => [c, `<u class="k">${c}</u>`]), ...Object.entries(FACTION).map(([f, [n, colour]]) => [f, icon(n, colour, f)])];
    box.innerHTML = `<div class="b-form">
      <p class="b-lead">Make a card for your own character. Numbers, symbols, abilities and factions cost points, and a rarer card has more to spend.</p>
      <h2>Character</h2><div class="b-facts">${field("name", "Name", 'maxlength="20" placeholder="Your card"')}${field("species", "Species", 'maxlength="24"')}${field("role", "Title", 'maxlength="24" placeholder="Security Guard"')}
        <div class="fld"><span>Height</span><div class="b-tall"><input id="b-feet" type="number" min="0" max="9999" inputmode="numeric" aria-label="Feet" /> ft <input id="b-inches" type="number" min="0" max="11" inputmode="numeric" aria-label="Inches" /> in</div></div>
        <label class="fld"><span>Class</span><select id="b-cls">${opt("", "")}${CLASSES.map(c => opt(c, c)).join("")}</select></label></div>
      <div class="fld b-gap"><span>Factions, up to two. ${FACTION_COST} points each</span><div class="b-pick" id="b-faction" role="group" aria-label="Factions, up to two"><button class="b" data-v="" style="--rc:var(--accent)">None</button>${Object.entries(FACTION).map(([f, [n, colour]]) => `<button class="b" data-v="${f}" style="--rc:${colour}">${icon(n, colour, "")} ${f}</button>`).join("")}</div></div>
      <h2>Picture</h2><div class="row b-art"><button class="b" id="b-choose">Choose a picture</button><button class="b" id="b-noart" hidden>Remove it</button><input type="file" id="b-file" accept="image/png,image/jpeg,image/webp" hidden /></div>
      <p class="hint">A character with a see-through background looks best. Your picture stays on your device and isn't uploaded.</p>
      <h2>Rarity</h2><div class="b-abilities" id="b-rarity" role="group" aria-label="Rarity">${Object.entries(BUDGET).map(([r, n]) => `<button data-v="${r}" style="--rc:${RARE[r]}"><b>${r}</b><span>${ABOUT[r]}</span><i>${n}</i></button>`).join("")}</div>
      <p class="hint">The number is how many points it has to spend. A hand can only have one Epic or Legendary.</p>
      <h2>Sides</h2><div class="b-sides">${LABEL.map((l, i) => `<label class="s${i}"><span>${l}</span><select data-side="${i}">${Object.entries(SIDE).map(([v, n]) => opt(v, `${up(v)} (${n})`)).join("")}</select></label>`).join("")}</div>
      <p class="hint">In brackets is what each one costs. High numbers cost extra, and a second shield costs ${pts(SHIELD_AGAIN)} more.</p>
      <h2>Ability</h2><div class="b-abilities" id="b-ability" role="group" aria-label="Ability"><button data-v=""><b>No ability</b><i>0</i></button>${Object.entries(ABILITY).map(([k, n]) => `<button data-v="${k}"><b>${Turf.ABILITIES[k][0]}</b><span>${rich(Turf.ABILITIES[k][1])}</span><i>${n}</i>${needs(k) ? `<small>${needs(k)}</small>` : ""}</button>`).join("")}<button data-v="custom"><b>Custom ability</b><span>Write your own</span><i>${SIZES.small[0]}-${SIZES.big[0]}</i></button></div>
      <div class="b-more" id="b-custom">
        ${field("power", "Name of the ability", 'maxlength="24" placeholder="Bottomless Appetite"')}
        <label class="fld"><span>What it does <em id="b-count"></em></span><textarea id="b-effect" maxlength="140" rows="3" placeholder="When you place this next to a toy, she gets +2 on every side."></textarea></label>
        <div class="b-words" role="group" aria-label="Add a symbol">${WORDS.map(([w, look]) => `<button class="b" data-w="${w}" title="${w}">${look}</button>`).join("")}</div>
        <p class="hint">Words like claw, toy or The Pack turn into their symbols by themselves. The buttons type them for you.</p>
        <div class="fld"><span>How strong is it? Be honest!</span><div class="b-pick" id="b-size" role="group" aria-label="How strong is it?">${Object.entries(SIZES).map(([k, [n, t, like]]) => `<button class="b" data-v="${k}" style="--rc:var(--gold)">${t}, ${like}<small>${n}</small></button>`).join("")}</div></div>
      </div>
      <h2>Bond</h2><p class="hint b-tight">Some characters go together. The bonus only counts when both cards are in your hand, so it's half price.</p>
      <div class="b-facts">${field("partner", "Bonded with", 'maxlength="20" list="b-names" placeholder="Any character"')}<datalist id="b-names">${[...cards].sort((a, b) => a.name.localeCompare(b.name)).map(c => opt(c.name, "")).join("")}</datalist>
        <label class="fld"><span>Gains</span><select id="b-gains">${opt("", "Nothing")}${["claw", "shield"].map(s => opt(s, `A ${s} (${bondCost(s)})`)).join("")}${Object.keys(ABILITY).map(k => opt(k, `${Turf.ABILITIES[k][0]} (${bondCost(k)})`)).join("")}</select></label>
        <label class="fld" id="b-where"><span>On which side ✱</span><select id="b-spot">${LABEL.map((l, i) => opt(i, l)).join("")}</select></label></div>
    </div>
    <aside class="b-side"><div class="b-card"></div>
      <div class="b-points" aria-live="polite"><div><b></b><span></span></div><div class="b-bar"><i></i></div></div>
      <div class="row"><button class="b" id="b-roll" title="Puts every point that's left into the four sides, at random. Claws, shields and numbers you've set stay.">Spend the rest at random</button></div>
      <div class="looks" role="group" aria-label="Version of the card">${Object.entries(FINISH).map(([k, t]) => `<button data-v="${k}">${t}</button>`).join("")}</div>
      <div class="row"><button class="b main" id="b-keep">Save to my cards</button><button class="b" id="b-play">Try it against Sini</button></div>
      <div class="row"><button class="b" id="b-save">Download picture</button><button class="b" id="b-link">Copy link</button><button class="b" id="b-new">New card</button></div>
      <div class="row"><button class="b" id="b-json" title="This card as an entry for the site's cards.json">Copy for cards.json</button></div>
      <p class="hint" id="b-note"></p>
      <div class="b-mine"><h2>My cards</h2><div class="b-list"></div><p class="hint">Saved cards show up in the Database with the real ones, so you can put them in builds and test them against Sini or a friend. They stay in this browser. Pictures aren't kept.</p></div></aside>`;
    const TEXTS = ["name", "species", "role", "feet", "inches", "cls", "power", "effect", "partner", "gains", "spot"], left = () => BUDGET[d.rarity] - cost(d);

    function fill() { for (const k of TEXTS) $("#b-" + k).value = d[k]; }
    function draw() {
      const c = card(d, art, known(cur)), rest = left(), have = BUDGET[d.rarity], custom = d.ability === "custom";
      if (d.finish === "giant" && c.solid) d.finish = "";
      const face = bigEl(c, c.sides, d.finish), stand = $(".stand", face);
      if (art) {                         // the same loaded picture every time, so nothing flashes
        stand.replaceChildren(art.shown); stand.classList.add("ok");
        stand.style.setProperty("--low", Math.max(0, 1.05 - 1.14 * art.shown.naturalHeight / art.shown.naturalWidth).toFixed(3));
      }
      $(".b-card").replaceChildren(face);
      if (rest >= 0) CardPicture.over(face, c, c.sides, d.finish, 500);      // for right click and long press
      const p = $(".b-points", box), said = rest < 0 ? `${pts(-rest)} too many` : rest ? `${pts(rest)} left` : "All points spent";
      p.classList.toggle("over", rest < 0);
      $("b", p).textContent = said; $("span", p).textContent = `${have - rest} of ${have}`;
      $("i", p).style.width = Math.min(100, (have - rest) / have * 100) + "%";
      const on = (q, v) => $$(q, box).forEach(b => b.setAttribute("aria-pressed", [v].flat().includes(b.dataset.v)));
      on("#b-rarity button", d.rarity); on("#b-faction button", d.faction.length ? d.faction : ""); on("#b-size button", d.size); on("#b-ability button", d.ability); on(".looks button", d.finish);
      for (const k of Object.keys(ONLY))
        $$(`#b-ability button[data-v=${k}]`, box).forEach(b => { b.disabled = !allowed(k, d); b.title = b.disabled ? `${Turf.ABILITIES[k][0]}: ${needs(k)}. Set the class or faction first.` : ""; });
      $$(".b-sides select", box).forEach((s, i) => { s.value = d.sides[i]; });
      $("#b-custom").hidden = !custom; $("#b-where").hidden = !Turf.symbol(d.gains); $("#b-count").textContent = `${d.effect.length} of 140`;
      $('.looks [data-v="giant"]', box).hidden = c.solid; $('.looks [data-v="giant"]', box).textContent = finishName(c, "giant"); $("#b-noart").hidden = !art;
      $("#b-note").textContent = custom ? "A custom ability is only words: in a match the card plays with its numbers, symbols and bond." : "";
      $("#b-note").hidden = !custom;
      for (const id of ["b-save", "b-play", "b-link", "b-keep", "b-json"]) $("#" + id).disabled = rest < 0;
      $("#b-roll").disabled = rest <= 0 || !d.sides.some(v => !Turf.symbol(v) && v < 10 && SIDE[v + 1] - SIDE[v] <= rest);
      $("#b-keep").textContent = cur ? "Save changes" : "Save to my cards";
      store.set("card", d);
    }
    function list() {
      $(".b-list", box).replaceChildren(...mine.map(x => {
        const chip = el("span", "b-chip"), open = el("button", "b", esc(called(x))), del = el("button", "b", "✕");
        open.style.setProperty("--rc", RARE[x.d.rarity]); open.setAttribute("aria-pressed", x.id === cur); open.title = "Open in the builder";
        open.onclick = () => edit(x.id);
        del.setAttribute("aria-label", `Delete ${called(x)}`); del.title = "Delete";
        del.onclick = () => {
          if (!confirm(`Delete ${called(x)}? It comes out of your builds too.`)) return;
          mine = mine.filter(y => y !== x); if (cur === x.id) cur = null;
          keep(); list(); draw(); changed?.(); toast(`${called(x)} deleted`);
        };
        chip.append(open, del); return chip;
      }));
      if (!mine.length) $(".b-list", box).innerHTML = '<p class="hint" style="margin:0">Nothing saved yet.</p>';
    }
    function edit(id) {
      const x = mine.find(y => y.id === id);
      if (!x) return;
      drop(); d = clean({ ...EMPTY, ...x.d }); cur = id; keep(); fill(); draw(); list();
    }
    const set = (k, v) => { d = clean({ ...d, [k]: v }); draw(); }, tap = (q, then) => $$(q, box).forEach(b => b.onclick = () => then(b.dataset.v));
    for (const k of TEXTS) $("#b-" + k).addEventListener("input", e => set(k, e.target.value));
    for (const k of ["feet", "inches"]) $("#b-" + k).addEventListener("change", fill);
    $$(".b-sides select", box).forEach((s, i) => s.onchange = () => set("sides", d.sides.map((v, j) => j === i ? s.value : v)));
    tap("#b-rarity button", v => set("rarity", v)); tap("#b-size button", v => set("size", v)); tap("#b-ability button", v => set("ability", v)); tap(".looks button", v => set("finish", v));
    tap("#b-faction button", v => {
      if (!v) return set("faction", []);
      if (d.faction.includes(v)) return set("faction", d.faction.filter(f => f !== v));
      d.faction.length < 2 ? set("faction", [...d.faction, v]) : toast("Two factions at most. Tap one to take it off");
    });
    $$(".b-words button", box).forEach(b => b.onclick = () => {      // type the word where the cursor is
      const t = $("#b-effect"), a = t.value.slice(0, t.selectionStart), z = t.value.slice(t.selectionEnd), w = (a && !/\s$/.test(a) ? " " : "") + b.dataset.w + (/^[\s.,!?]/.test(z) ? "" : " ");
      if ((a + w + z).trim().length > 140) return toast("There's no room for that");
      t.value = a + w + z; t.focus(); t.setSelectionRange((a + w).length, (a + w).length); set("effect", t.value);
    });
    const drop = () => { if (art) URL.revokeObjectURL(art.url); art = null; };
    async function take(file) {
      if (!file) return;
      try { const next = await picture(file); drop(); art = next; draw(); }
      catch { toast("I can't read that picture. Try a PNG, JPG or WebP"); }
    }
    $("#b-choose").onclick = () => $("#b-file").click();
    $("#b-file").onchange = e => { take(e.target.files[0]); e.target.value = ""; };
    $("#b-noart").onclick = () => { drop(); draw(); };
    box.addEventListener("dragover", e => e.preventDefault());
    box.addEventListener("drop", e => { e.preventDefault(); take(e.dataTransfer.files[0]); });
    $("#b-save").onclick = async e => {
      const b = e.currentTarget, c = card(d, art, cards); b.disabled = true; b.textContent = "Drawing…";
      try {
        const { blob } = await CardPicture.make(c, c.sides, d.finish), a = el("a"), url = URL.createObjectURL(blob);
        a.href = url; a.download = (d.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/ +/g, "-") || "my-card") + ".png"; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (x) { console.error(x); toast("That didn't work. Try again"); }
      b.textContent = "Save picture"; b.disabled = left() < 0;
    };
    /* your card, its bond partner if it has one, and cards that suit them */
    const hand = () => {
      const c = card(d, art, cards), mate = mates.find(x => x.key === c.bond?.with), start = mate && Turf.fits(mate, [c]) ? [c, mate] : [c];
      const mix = [...mates].sort(() => Math.random() - .5);
      return Turf.fill(Turf.fill(start, mix.slice(0, 12)), mates);
    };
    $("#b-play").onclick = () => play(hand());
    const newId = () => "mine:" + Array.from(crypto.getRandomValues(new Uint8Array(6)), n => "abcdefghijklmnopqrstuvwxyz0123456789"[n % 36]).join("");
    /* a card made somewhere else on the page (the Climb) goes into My cards. false = full */
    function add(values) {
      if (mine.length >= KEEP) return false;
      mine.push({ id: newId(), d: clean({ ...EMPTY, ...values }) }); keep(); list(); changed?.();
      return true;
    }
    $("#b-keep").onclick = () => {
      if (left() < 0) return;
      const was = mine.find(x => x.id === cur);
      if (was) was.d = clean(d);
      else {
        if (mine.length >= KEEP) return toast(`You can keep ${KEEP} cards. Delete one first`);
        cur = newId();
        mine.push({ id: cur, d: clean(d) });
      }
      keep(); list(); draw(); changed?.();
      toast(was ? `${d.name.trim() || "Your card"} updated` : `${d.name.trim() || "Your card"} saved. It's in the Database now, under Custom cards`, 4500);
    };
    $("#b-link").onclick = () => copy(`${location.origin}${location.pathname}?card=${pack(d)}`, art ? "Link copied. The picture isn't in it" : "Link copied");
    /* Every point that's left goes into the sides, one step at a time. Each side gets a
       pull of its own first, so the card comes out with strong and weak sides and not
       four middling ones. What's already there stays. */
    $("#b-roll").onclick = () => {
      const sides = [...d.sides], pull = sides.map(() => Math.random() ** 2 + .05);
      let rest = BUDGET[d.rarity] - cost(d);
      for (let guard = 0; guard < 200; guard++) {
        const can = [0, 1, 2, 3].filter(i => !Turf.symbol(sides[i]) && sides[i] < 10 && SIDE[sides[i] + 1] - SIDE[sides[i]] <= rest);
        if (!can.length) break;
        let roll = Math.random() * can.reduce((n, i) => n + pull[i], 0), i = can[0];
        for (const k of can) { roll -= pull[k]; if (roll <= 0) { i = k; break; } }
        rest -= SIDE[sides[i] + 1] - SIDE[sides[i]]; sides[i]++;
      }
      set("sides", sides);
    };
    /* the card as it goes in the site's cards.json. The id and the bond's partner are a
       guess from the names: check them against the wiki. */
    $("#b-json").onclick = () => {
      const slug = t => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "name";
      const game = { top: d.sides[0], right: d.sides[1], bottom: d.sides[2], left: d.sides[3], keyword: d.ability && d.ability !== "custom" ? d.ability : null };
      if (bonded(d)) game.bond = { with: (known(cur).find(c => c.name.toLowerCase() === d.partner.trim().toLowerCase())?.key ?? "canon:" + slug(d.partner)), gains: d.gains, ...(Turf.symbol(d.gains) ? { side: Turf.SIDES[d.spot] } : {}) };
      const text = `  {\n    "id": "canon:${slug(d.name)}",\n    "name": ${JSON.stringify(d.name.trim() || "Name")},\n    "rarity": "${d.rarity}",\n    "enabled": true,\n    "game": ${JSON.stringify(game).replace(/([{,])"/g, '$1"').replace(/":/g, '": ').replace(/,"/g, ', "')}\n  },`;
      copy(text, d.ability === "custom" ? "Copied. A custom ability can't go in cards.json, so it has none" : "Copied. Paste it into cards.json and check the id");
    };
    $("#b-new").onclick = () => { if (cur || confirm("Start a new, empty card? This one isn't saved to My cards.")) { drop(); d = clean(EMPTY); cur = null; keep(); fill(); draw(); list(); } };
    fill(); draw(); list();
    return { hand, saved, edit, add, get name() { return d.name.trim(); }, get made() { return !!d.name.trim() || d.sides.some(v => v !== 0); }, load(code) { const x = unpack(code); if (!x) return toast("That card link doesn't work"); drop(); d = x; cur = null; keep(); fill(); draw(); list(); toast(`Here's ${d.name.trim() || "the card"}. Change anything you like`); } };
  }
  return { init, cost, clean, pack, unpack, card, dress, BUDGET, ABILITY, FACTION_COST };
})();
