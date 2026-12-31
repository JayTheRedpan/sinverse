/* ===============================================
   Sinverse -- Reward codes
   games/claim.js

   The site can't talk to Sini, so when a player earns something here, we show them a
   code and they give it to her in Discord with /credits (its "redeem" box). Any game or page can use this:

       const code = await Claim.make("climb", 2);        // "7K2Q-M9XD-R4TB-W8PA-…"

   make(activity, result, credits): activity is an id from ACTIVITIES below, result is a
   number from 0 to 255 that means whatever that activity says it means, and credits is
   what the code is worth (in fives, up to 1275). The site sets the value and Sini pays
   it, up to her own ceiling (CLAIM_MAX in her config.py, 400 unless changed).

   A code holds 9 bytes (activity, result, extra, day, 4 random) and a 6-byte signature,
   and the 9 are scrambled with the signature so nothing in it can be read. Sini's half is
   services/claims.py in her repo, and the two must agree.

   This is a speed bump, not a lock: the key below is on a public site. What keeps it
   honest is on Sini's side. A code works once, for a week, never pays more than her
   ceiling, and the mods can see who redeemed what.

   A new activity: add it here and to ACTIVITIES in services/claims.py with the same
   number, and say there what each result means.
   =============================================== */
'use strict';

const Claim = (() => {
  const ACTIVITIES = { climb: 2, sini: 3 };        // 1 was The Climb before codes carried their value. sini = a winning streak
                                                   // against Sini: result is the number of wins (see STREAK in turf-war/app.js)
  const STEP = 5;                         // the credits are stored in steps of this
  const EPOCH = Date.UTC(2026, 0, 1), ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  // the key, in two halves that only make sense together
  const A = "9c04f1d2663b08e75a1dc3907ef2416b20d9b7135fa86ce4d37014a9bb52e68f", B = "c21bfd481d064cc1f2dc2365e3d92d1c332d3d18b97120c154d1a764b53d749b";
  const hex = s => Uint8Array.from(s.match(/../g), h => parseInt(h, 16));
  const key = () => hex(A).map((v, i) => v ^ hex(B)[i]);
  const enc = new TextEncoder();
  async function mac(label, data, size) {
    const k = await crypto.subtle.importKey("raw", key(), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const msg = new Uint8Array([...enc.encode(label), ...data]);
    return new Uint8Array(await crypto.subtle.sign("HMAC", k, msg)).slice(0, size);
  }
  function b32(bytes) {
    let n = 0n, out = "";
    for (const b of bytes) n = n << 8n | BigInt(b);
    for (let i = 0; i < bytes.length * 8 / 5; i++) { out = ALPHABET[Number(n & 31n)] + out; n >>= 5n; }
    return out;
  }
  const today = () => Math.floor((Date.now() - EPOCH) / 864e5);
  /* A code for something earned. Throws if the browser can't sign (very old ones, or a
     page not on https), so show the reward code only when this resolves. */
  /* The number of one run (or one streak): picked once when it starts and kept with its save, so every copy of that run
     makes the same code and Sini pays it once. See "one run, one code" in services/claims.py. */
  const newRun = () => crypto.getRandomValues(new Uint32Array(1))[0];
  async function make(activity, result, credits = 0, run) {
    const number = ACTIVITIES[activity], day = today(), extra = Math.max(0, Math.min(255, Math.round(credits / STEP)));
    if (!number) throw Error("no such activity: " + activity);
    const plain = new Uint8Array(9);
    plain.set([number, result & 255, extra & 255, day >> 8 & 255, day & 255]);
    if (Number.isInteger(run)) plain.set([run >>> 24 & 255, run >>> 16 & 255, run >>> 8 & 255, run & 255], 5);
    else crypto.getRandomValues(plain.subarray(5));
    const tag = await mac("sv-claim-1", plain, 6), mask = await mac("sv-mask-1", tag, 9);
    const code = b32(new Uint8Array([...plain.map((v, i) => v ^ mask[i]), ...tag]));
    return code.match(/.{4}/g).join("-");
  }
  return { make, newRun, ACTIVITIES, DAYS: 7 };
})();
