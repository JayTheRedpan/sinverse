/* A card on this page is a stack of layers, so there's no picture to copy or save. This
   paints the open card into one real image and lays it over the card, unseen. A right
   click or a long press then finds a normal picture.
   Every position is measured on the page itself, so it follows cards.css by itself. */
const CardPicture = (() => {
  const W = 750, H = 1050, loaded = new Map();
  const path = css => /url\("?([^")]+)"?\)/.exec(css || "")?.[1];
  function load(url) {
    if (!loaded.has(url)) loaded.set(url, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error("no " + url)); i.src = url; }));
    return loaded.get(url);
  }
  /* art comes from another server: it has to allow this, and an older copy in the browser may lack that */
  async function art(url) {
    const get = cache => fetch(url, { mode: "cors", credentials: "omit", cache }).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); });
    return createImageBitmap(await get("default").catch(() => get("reload")));
  }
  const sheet = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  function tinted(img, w, h, colour) {            // a shape filled with one colour
    const s = sheet(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), x = s.getContext("2d"), k = Math.min(w / img.width, h / img.height);
    x.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    x.globalCompositeOperation = "source-in"; x.fillStyle = colour; x.fillRect(0, 0, w, h);
    return s;
  }
  function foil(x) {                              // the same rainbow as .f-foil .shine
    const w = W * 2.2, a = 115 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), n = (w * dx + H * Math.abs(dy)) / 2;
    const g = x.createLinearGradient(w / 2 - dx * n, H / 2 - dy * n, w / 2 + dx * n, H / 2 + dy * n);
    for (const at of [0, .5]) for (const [p, c] of [[0, "255,90,140,0"], [.09, "255,90,140,0"], [.15, "255,90,140,.5"], [.2, "255,215,90,.5"], [.25, "90,255,170,.48"], [.3, "90,170,255,.55"], [.35, "210,110,255,.5"], [.42, "210,110,255,0"], [.499, "210,110,255,0"]]) g.addColorStop(at + p, `rgba(${c})`);
    return g;
  }

  async function make(c, sides, finish) {
    const host = document.createElement("div"), giant = finish === "giant", micro = isMicro(c, finish), gold = finish === "gilded";
    host.setAttribute("aria-hidden", "true"); host.style.cssText = `position:fixed;left:-4000px;top:0;--b:${W}px`;
    const card = bigEl(c, sides, finish); card.style.margin = 0; host.append(card); document.body.append(host);
    try {
      await document.fonts.ready;
      const pad = giant ? { x: 62, y: 152, b: 14 } : { x: 0, y: 0, b: 0 };
      const out = sheet(W + pad.x * 2, H + pad.y + pad.b), x = out.getContext("2d");
      x.translate(pad.x, pad.y); x.imageSmoothingQuality = "high";
      const zero = card.getBoundingClientRect(), css = (e, p) => getComputedStyle(e, p);
      const box = e => { const r = e.getBoundingClientRect(); return [r.left - zero.left, r.top - zero.top, r.width, r.height]; };
      const cover = (t, i) => { const k = Math.max(W / i.width, H / i.height); t.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k); };
      const bg = async e => load(path(css(e).backgroundImage));
      // a giant's background has a hole in the top
      const hole = giant ? await load(path(css(card.querySelector(".scene1")).webkitMaskImage || css(card.querySelector(".scene1")).maskImage)) : null;
      const layer = (paint) => { const s = sheet(W, H), t = s.getContext("2d"); paint(t); if (hole) { t.globalCompositeOperation = "destination-in"; t.globalAlpha = 1; t.drawImage(hole, 0, 0, W, H); round(t, 0, 0, W, H, W * .05); t.fillStyle = "#000"; t.fill(); } x.drawImage(s, 0, 0); };
      const round = (t, a, b, w, h, r) => { t.beginPath(); t.moveTo(a + r, b); t.arcTo(a + w, b, a + w, b + h, r); t.arcTo(a + w, b + h, a, b + h, r); t.arcTo(a, b + h, a, b, r); t.arcTo(a, b, a + w, b, r); t.closePath(); };
      if (!giant) { round(x, 0, 0, W, H, W * .05); x.clip(); const i = await bg(card); cover(x, i); }

      for (const e of card.children) {
        const k = e.classList, [l, t, w, h] = box(e);
        if (k.contains("scene1")) { const i = await bg(e); layer(q => cover(q, i)); }
        else if (k.contains("scene2")) { const i = await bg(e); layer(q => { q.beginPath(); [[W, .048 * H], [W, H], [0, H], [0, .762 * H]].forEach(p => q.lineTo(...p)); q.clip(); cover(q, i); }); }
        else if (k.contains("bands")) {
          const i = await bg(e);
          if (gold) { const s = sheet(W, H), q = s.getContext("2d"); q.drawImage(i, 0, 0, W, H); q.globalCompositeOperation = "source-atop"; q.fillStyle = "rgba(226,158,48,.7)"; q.fillRect(0, 0, W, H); x.globalAlpha = .5; x.drawImage(s, 0, 0); x.globalAlpha = 1; }
          else layer(q => q.drawImage(i, 0, 0, W, H));
        }
        else if (k.contains("shine")) {
          x.globalCompositeOperation = "screen";
          if (finish === "holo") x.drawImage(await bg(e), 0, 0, W, H); else { x.fillStyle = foil(x); x.fillRect(0, 0, W, H); }
          x.globalCompositeOperation = "source-over";
        }
        else if (k.contains("stand")) {
          const sym = k.contains("sym"), i = sym ? await load(path(css(e).webkitMaskImage || css(e).maskImage)) : c.full ? await art(c.full) : await load(path(css(e).backgroundImage));
          const z = Math.min(w / i.width, h / i.height), iw = i.width * z, ih = i.height * z, top = sym ? (h - ih) / 2 : giant && !micro ? W * parseFloat(css(e).getPropertyValue("--low") || 0) : k.contains("high") ? 0 : h - ih;
          const pic = sym ? tinted(i, iw, ih, "#f3e6d8") : i, free = giant && !micro && !sym && sheet(w, H + pad.y), y = free ? free.getContext("2d") : x, put = () => y.drawImage(pic, l + (w - iw) / 2, t + top, iw, ih);
          y.save(); if (free) y.translate(-l, pad.y);
          if (!sym) for (const [colour, blur, sx] of gold ? [["rgba(255,196,80,.9)", 26, 0], ["#ffe7a8", 7, 0]] : finish === "foil" || finish === "holo" ? [["rgba(255,110,170,.7)", 22, -12], ["rgba(100,200,255,.7)", 22, 12], ["rgba(255,255,255,.75)", 6, 0]] : micro ? [["#ffd27a", 14, 0], ["#fff1c4", 4, 0]] : giant ? [["rgba(10,6,5,.9)", 30, 0], [RARE[c.rarity], 9, 0]] : [["rgba(10,6,5,.8)", 20, 0]]) {
            y.shadowColor = colour; y.shadowBlur = blur; y.shadowOffsetX = sx; put();
          }
          y.shadowColor = "transparent"; put();
          if (!sym && c.full) ruler(card, c, { naturalWidth: i.width, naturalHeight: i.height });      // the page's copy may not have loaded its art yet
          if (free) {                    // free above the waist, tucked in below: the mask of .f-giant .stand
            const m = sheet(free.width, free.height), q = m.getContext("2d"), g = q.createLinearGradient(0, t + pad.y, 0, t + pad.y + h);
            g.addColorStop(.3, "#000"); g.addColorStop(.37, "transparent"); q.fillStyle = g; q.fillRect(0, 0, m.width, m.height);
            q.fillStyle = "#000"; q.fillRect(-l + 6, 0, W - 12, t + pad.y + h * .78);
            y.setTransform(1, 0, 0, 1, 0, 0); y.shadowColor = "transparent"; y.globalCompositeOperation = "destination-in"; y.drawImage(m, 0, 0);
          }
          y.restore(); if (free) x.drawImage(free, l, -pad.y);
        }
        else if (k.contains("shade")) {
          const g = x.createLinearGradient(0, t, 0, t + h); g.addColorStop(.44, "rgba(14,10,9,0)"); g.addColorStop(.63, "rgba(14,10,9,.97)");
          x.fillStyle = g; round(x, l, t, w, h, W * .05); x.fill();
        }
        else if (k.contains("rule")) {      // the height scale: its marks, then its numbers
          for (const m of e.querySelectorAll("i")) { const [a, b, mw] = box(m), thick = parseFloat(css(m).borderTopWidth); x.fillStyle = "rgba(0,0,0,.55)"; if (m.classList.contains("m")) x.fillRect(a, b + 2, mw, thick); x.fillStyle = css(m).borderTopColor; x.fillRect(a, b, mw, thick); }
          x.save(); x.shadowColor = "rgba(0,0,0,.8)"; x.shadowBlur = 4; await write(e); x.restore();
        }
        else if (k.contains("frame") && k.contains("under")) { const i = await bg(e); layer(q => q.drawImage(i, 0, 0, W, H)); }
        else if (k.contains("frame") && k.contains("low")) {
          const s = sheet(W, H), q = s.getContext("2d"), g = q.createLinearGradient(0, 0, 0, H);       // the same mask as in cards.css
          g.addColorStop(.42, "transparent"); g.addColorStop(.475, "#000");
          q.drawImage(await bg(e), 0, 0, W, H); q.globalCompositeOperation = "destination-in"; q.fillStyle = g; q.fillRect(0, 0, W, H); x.drawImage(s, 0, 0);
        }
        else if (k.contains("frame") || k.contains("trim") || k.contains("smash") || k.contains("paw") || k.contains("city")) x.drawImage(await bg(e), l, t, w, h);
        else if (k.contains("glint")) {
          const a = parseFloat(e.style.left) / 100 * W, b = parseFloat(e.style.top) / 100 * H, r = W * parseFloat(e.style.getPropertyValue("--s")) * .75;
          x.save(); x.shadowColor = "#ffd98a"; x.shadowBlur = r; x.fillStyle = "#fffdf0"; x.beginPath();
          for (let q = 0; q < 8; q++) { const v = q * Math.PI / 4, n = q % 2 ? r * .14 : r; x.lineTo(a + Math.sin(v) * n, b - Math.cos(v) * n); }
          x.fill(); x.restore();
        }
        else if (k.contains("plate")) { round(x, l, t, w, h, w * .22); x.fillStyle = "rgba(14,10,9,.93)"; x.fill(); x.lineWidth = gold ? 5 : 3; x.strokeStyle = gold ? "#f0b850" : "#7a6251"; x.stroke(); await write(e); }
        else if (k.contains("txt")) await write(e);
      }

      /* lines, boxes, symbols and words, each where the page has it */
      async function write(part) {
        const nm = part.querySelector(".nm"), ru = part.querySelector(".ru");
        if (nm) { const [l, t, w, h] = box(nm); x.fillStyle = css(nm).borderBottomColor; x.fillRect(l, t + h - 3, w, 3); }
        if (ru) { const [l, t, w, h] = box(ru); round(x, l, t, w, h, 14); x.fillStyle = "#231915"; x.fill(); x.lineWidth = gold ? 3 : 2; x.strokeStyle = css(ru).borderTopColor; x.stroke(); }
        for (const u of part.querySelectorAll("u")) {
          const [l, t, w, h] = box(u);
          if (u.classList.contains("k")) { round(x, l, t, w, h, 6); x.lineWidth = 2; x.strokeStyle = css(u).borderTopColor; x.stroke(); continue; }
          const own = path(css(u).webkitMaskImage || css(u).maskImage), s = own ? css(u) : css(u, "::before"), n = own ? 1 : .8, i = await load(own || path(s.webkitMaskImage || s.maskImage));
          x.drawImage(tinted(i, w * n * 2, h * n * 2, s.backgroundColor), l + w * (1 - n) / 2, t + h * (1 - n) / 2, w * n, h * n);
        }
        const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const node = walk.currentNode, s = css(node.parentElement);
          x.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          for (const word of node.data.matchAll(/\S+/g)) {
            const r = document.createRange(); r.setStart(node, word.index); r.setEnd(node, word.index + word[0].length);
            const q = r.getClientRects()[0]; if (!q) continue;
            const m = x.measureText(word[0]), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent, a = q.left - zero.left, b = q.top - zero.top + q.height * up / (up + down);
            if (gold && node.parentElement.closest(".nm")) {
              const g = x.createLinearGradient(0, b - m.actualBoundingBoxAscent, 0, b + m.actualBoundingBoxDescent);
              [[0, "#fffade"], [.42, "#ffd66e"], [.56, "#cd8a28"], [.62, "#ffe28a"], [1, "#f0b046"]].forEach(p => g.addColorStop(...p)); x.fillStyle = g;
            } else x.fillStyle = s.color;
            x.fillText(word[0], a, b, q.width + 2);
          }
        }
        const star = part.querySelector(".star");
        if (star) { const [l, t, w, h] = box(star); x.fillStyle = "#ffcf8a"; x.font = `${parseFloat(css(star).fontSize) * .62}px ${css(star).fontFamily}`; x.fillText("✱", l + w * .74, t + h * .3); }
      }
      return { blob: await new Promise(ok => out.toBlob(ok, "image/png")), pad };
    } finally { host.remove(); }
  }

  /* lay the finished picture over a card that's open */
  async function over(card, c, sides, finish, wait = 260) {
    try {
      await new Promise(ok => setTimeout(ok, wait));            // not while it's still flying in, or being changed
      if (!card.isConnected) return;
      const { blob, pad } = await make(c, sides, finish);
      if (!card.isConnected || !blob) return;
      const i = new Image(), url = URL.createObjectURL(blob);
      i.className = "flat"; i.alt = `${c.name}, ${finish ? finishName(c, finish) + " " : ""}${c.rarity}`;
      i.style.cssText = `left:${-pad.x / W * 100}%;top:${-pad.y / H * 100}%;width:${(W + pad.x * 2) / W * 100}%;height:${(H + pad.y + pad.b) / H * 100}%`;
      i.src = url; card.append(i);
      const watch = setInterval(() => { if (!card.isConnected) { clearInterval(watch); URL.revokeObjectURL(url); } }, 5000);
    } catch (e) { console.warn("This card can't be copied as one picture:", e.message); }     // the character itself still can
  }
  /* Many files in one .zip, stored as they are (a PNG is already packed). parts: [{ name, blob }] */
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  async function zip(parts) {
    const out = [], dir = [], text = new TextEncoder(), now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let at = 0;
    for (const { name, blob } of parts) {
      const bytes = new Uint8Array(await blob.arrayBuffer()), file = text.encode(name);
      let crc = 0xffffffff; for (const b of bytes) crc = CRC[(crc ^ b) & 255] ^ (crc >>> 8); crc = (crc ^ 0xffffffff) >>> 0;
      const head = (sig, extra) => {              // the fields a local header and a directory entry share
        const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0;
        const u16 = v => { h.setUint16(p, v, true); p += 2; }, u32 = v => { h.setUint32(p, v, true); p += 4; };
        u32(sig); if (extra) u16(20); u16(20); u16(0x0800); u16(0); u16(time); u16(date); u32(crc); u32(bytes.length); u32(bytes.length); u16(file.length); u16(0);
        if (extra) { u16(0); u16(0); u16(0); u32(0); u32(at); }
        return h;
      };
      out.push(head(0x04034b50, false), file, bytes); dir.push(head(0x02014b50, true), file);
      at += 30 + file.length + bytes.length;
    }
    const size = dir.reduce((n, d) => n + d.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, parts.length, true); end.setUint16(10, parts.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
    return new Blob([...out, ...dir, end], { type: "application/zip" });
  }
  return { make, over, zip };
})();
