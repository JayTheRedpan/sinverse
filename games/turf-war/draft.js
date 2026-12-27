/* Draft: instead of bringing a build, each player gets five packs of three cards and
   takes one card from each. Nobody sees what the other took until the match. The building
   rules don't apply, so a lucky draft can hold several Epics or Legendaries.
     Draft.packs(cards)   five fresh packs, as arrays of cards. Call it once per player
     Draft.sini(packs)    the hand Sini takes from hers
     Draft.run({ packs, note, done(hand), leave() })   the picking screen
     Draft.close()        put the screen away, when the other player left */
const Draft = (() => {
  const PACKS = 5, SIZE = 3;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /* fifteen different cards, any rarity anywhere */
  function packs(cards) {
    const pool = shuffle(cards.filter(c => c.plays));
    return Array.from({ length: PACKS }, (_, i) => pool.slice(i * SIZE, i * SIZE + SIZE));
  }
  /* is this a real set of packs? For packs that arrive from another player */
  const sound = list => Array.isArray(list) && list.length === PACKS && new Set(list.flat()).size === PACKS * SIZE &&
    list.every(p => Array.isArray(p) && p.length === SIZE && p.every(c => c && c.plays));
  /* was this hand taken from these packs, one card from each, in order? */
  const from = (hand, list) => hand.length === PACKS && hand.every((c, i) => list[i].some(x => x.key === c.key));
  /* Sini takes whatever helps her hand most */
  const sini = list => list.reduce((h, p) => [...h, p.reduce((best, c) => Turf.worth([...h, c]) > Turf.worth([...h, best]) ? c : best)], []);

  let token = 0;
  function close() { token++; $("#draft").hidden = true; }
  /* One click takes a card. Hovering lifts it and says what it does; "Look closer" under
     each card opens it full size, which is how you read it on a phone. */
  function run({ packs: list, note = "", done, leave }) {
    const mine = [], me = ++token, box = $("#draft .panel");
    let since = 0;                           // a double tap mustn't take a card from the next pack too
    const draw = () => {
      const pack = list[mine.length];
      box.innerHTML = `<p class="step">Pack ${mine.length + 1} of ${PACKS}</p><h2>Take one</h2>
        <div class="pack"></div><div class="about" aria-live="polite"></div>
        <div class="kept"><span>Your hand</span><div class="got"></div></div>
        ${note ? `<p class="vs-status">${esc(note)}</p>` : ""}<button class="go alt" data-do="leave">Leave</button>`;
      $(".pack", box).append(...pack.map(c => {
        const slot = el("div", "choice"), b = el("button", "opt"), see = el("button", "see", "Look closer"), what = abilities(c);
        const say = () => { $(".about", box).innerHTML = `<b>${esc(c.name)}</b> ${what || (c.bond ? "" : "No ability")}${c.bond ? ` · Bond with ${esc(c.bond.name)}` : ""}`; };
        b.append(bigEl(c)); b.setAttribute("aria-label", `Take ${c.name}, ${c.rarity}`);
        b.onmouseenter = b.onfocus = say;
        b.onclick = () => {
          if (me !== token || Date.now() - since < 350) return;
          since = Date.now(); mine.push(c);
          if (mine.length < PACKS) return draw();
          $("#draft").hidden = true; done(mine);
        };
        see.onclick = () => zoom(c);
        slot.append(b, see); return slot;
      }));
      $(".got", box).append(...mine.map(c => bigEl(c)), ...Array.from({ length: PACKS - mine.length }, () => el("span", "gap")));
      $("[data-do=leave]", box).onclick = () => { if (me === token) { close(); leave?.(); } };
    };
    draw(); $("#draft").hidden = false; $("#draft").scrollTop = 0;
  }
  return { packs, sini, run, close, sound, from, PACKS, SIZE };
})();
