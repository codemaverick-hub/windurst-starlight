/* vanadiel.js: shared add-on for every Vana'diel Lofi studio (and the hub's clock).
   Canonical copy: Vanadiel-Lofi-Hub/shared/vanadiel.js. Each studio folder keeps an identical copy
   (make-site.py copies it into site/). Edit the canonical copy, then run sync-vanadiel.py.
   Added 2026-12-03:
   - Vana'diel clock: in-game time, elemental weekday and moon phase (pyogenes timer formulas).
   - Vana'diel light: the room's tint follows Vana'diel dawn, day, dusk and night (and the moon).
   - Ambience: generated in the browser (no files), per-city sound set, own volume.
   - Lock screen / media keys (Media Session): song, studio and art; play, pause, next, previous.
   - Keep screen awake (Wake Lock), Add-to-Home-Screen metadata, phone and tablet layout.
   Added 2026-12-04: Starlight Celebration (December), sleep and focus timers, elemental day effects,
   favorites, share links (?album=&song=), offline via sw.js.
   The studio sets window.VANA_CITY before loading this; the hub sets window.VANA_HUB = true. */
(() => {
  "use strict";
  // ---------- Vana'diel time (www.pyogenes.com/ffxi/timer, timer4.js) ----------
  // Vana'diel runs 25x real time. Basis 2002-06-23 15:00 UTC = 898-02-01 00:00. 360-day years, 30-day months.
  const DAY = 864e5, BASIS = Date.UTC(2002, 5, 23, 15, 0, 0), MOON_BASIS = Date.UTC(2004, 0, 25, 2, 31, 12), GAME_DAY = DAY / 25;
  const DAYS = ["Firesday", "Earthsday", "Watersday", "Windsday", "Iceday", "Lightningday", "Lightsday", "Darksday"];
  const DAY_COLOR = ["#ff7a66", "#e3cc5a", "#7fb2ff", "#6fd89a", "#b4e0ff", "#d79bff", "#f6f1e2", "#a99cc8"];   // light enough for dark art
  const PHASES = ["Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent", "New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous"];
  function vanaNow(now = Date.now()) {
    const v = (898 * 360 + 30) * DAY + (now - BASIS) * 25;
    const year = Math.floor(v / (360 * DAY)), month = Math.floor((v % (360 * DAY)) / (30 * DAY)) + 1, date = Math.floor((v % (30 * DAY)) / DAY) + 1;
    const hour = Math.floor((v % DAY) / 36e5), min = Math.floor((v % 36e5) / 6e4);
    const day = Math.floor((v % (8 * DAY)) / DAY);
    const moonDays = Math.floor((now - MOON_BASIS) / GAME_DAY) % 84;
    const pct = -Math.round((42 - moonDays) / 42 * 100);   // negative = waning
    const phase = pct <= -94 || pct >= 90 ? 0 : pct <= -62 ? 1 : pct <= -41 ? 2 : pct <= -11 ? 3 : pct <= 6 ? 4 : pct <= 36 ? 5 : pct <= 56 ? 6 : 7;
    return { year, month, date, hour, min, hf: hour + min / 60, day, dayName: DAYS[day], dayColor: DAY_COLOR[day], moon: Math.abs(pct), waning: pct < 0, phase: PHASES[phase] };
  }
  window.vanaNow = vanaNow;
  const pad = n => String(n).padStart(2, "0");
  const moonIcon = t => ["🌕", "🌖", "🌗", "🌘", "🌑", "🌒", "🌓", "🌔"][PHASES.indexOf(t.phase)];

  const $ = id => document.getElementById(id);
  const css = s => { const e = document.createElement("style"); e.textContent = s; document.head.appendChild(e); };
  const store = { get(k, d) { try { const v = localStorage.getItem("vana:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
                  set(k, v) { try { localStorage.setItem("vana:" + k, JSON.stringify(v)); } catch {} } };

  // ---------- hub: clock line + a moon that shows the Vana'diel phase ----------
  if (window.VANA_HUB) {
    css(`.vclock-hub { margin: 14px auto 0; font-size: 14px; color: var(--muted, #a9a6b8); letter-spacing: .04em; }
         .vclock-hub b { font-weight: 600; } .moon { transition: box-shadow 2s; }
         .moon .shade { position: absolute; inset: -1px; border-radius: 50%; background: #0b1022; transition: transform 2s, opacity 2s; }`);
    const header = document.querySelector("header"), moon = document.querySelector(".moon");
    const line = document.createElement("div"); line.className = "vclock-hub"; line.setAttribute("aria-live", "off");
    if (header) header.appendChild(line);
    let shade; if (moon) { moon.style.overflow = "hidden"; shade = document.createElement("div"); shade.className = "shade"; moon.appendChild(shade); }
    const tick = () => {
      const t = vanaNow();
      line.innerHTML = `In Vana'diel it is <b style="color:${t.dayColor}">${t.dayName}</b>, ${pad(t.hour)}:${pad(t.min)} · ${moonIcon(t)} ${t.phase} ${t.moon}%`;
      line.title = `Vana'diel date ${t.year}-${pad(t.month)}-${pad(t.date)} · 1 Vana'diel day = 57.6 real minutes`;
      if (shade) {   // slide a shadow across the moon: 100% lit = shadow off to the side
        const lit = t.moon / 100, off = (lit * 100).toFixed(1);
        shade.style.transform = `translateX(${t.waning ? "" : "-"}${off}%)`;   // waxing: lit on the right
        shade.style.opacity = lit > .97 ? 0 : .92;
      }
    };
    tick(); setInterval(tick, 2400);
    return;
  }

  const panel = document.querySelector(".panel");
  if (!panel) return;
  const CITY = window.VANA_CITY || "bastok";
  const TOUCH = matchMedia("(pointer: coarse)").matches;
  const isIOS = /iP(hone|ad|od)/.test(navigator.platform) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const small = () => matchMedia("(max-width: 760px), (max-height: 500px)").matches;

  // ---------- home screen + browser chrome ----------
  const meta = (n, c, attr = "name") => { if (document.head.querySelector(`meta[${attr}="${n}"]`)) return; const m = document.createElement("meta"); m.setAttribute(attr, n); m.content = c; document.head.appendChild(m); };
  meta("theme-color", "#0a0d1a"); meta("mobile-web-app-capable", "yes"); meta("apple-mobile-web-app-capable", "yes");
  meta("apple-mobile-web-app-status-bar-style", "black-translucent");
  meta("apple-mobile-web-app-title", (() => { const h = document.querySelector(".title h1"); return h ? h.innerHTML.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : document.title; })());
  const stillUrl = () => {
    const S = window.SKINS || {}, k = window.SKIN || "default";
    return window.SKIN_STILL || (S[k] && S[k].still) || (S.default && S.default.still) || window.STILL || "";
  };
  // The title's own words (its CSS shows them in capitals; <br> becomes a space).
  const studioName = () => { const h = document.querySelector(".title h1"); return h ? h.innerHTML.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : document.title; };
  const abs = u => u ? new URL(u, location.href).href : "";
  if (stillUrl() && !document.head.querySelector('link[rel="apple-touch-icon"]')) {
    const l = document.createElement("link"); l.rel = "apple-touch-icon"; l.href = stillUrl(); document.head.appendChild(l);
  }
  if (!document.head.querySelector('link[rel="manifest"]')) {   // make-site.py writes manifest.webmanifest
    const l = document.createElement("link"); l.rel = "manifest"; l.href = "manifest.webmanifest"; document.head.appendChild(l);
  }

  // ---------- styles: clock, light, ambience panel, tablet layout ----------
  css(`
  .vlight { position: fixed; inset: 0; pointer-events: none; mix-blend-mode: soft-light; opacity: 0; transition: opacity 3s, background 40s linear; }
  body.vlightOn .vlight { opacity: 1; }
  .title .vclock { margin-top: .5em; font-size: clamp(11px, .85vw, 16px); color: #d8cab2; letter-spacing: .06em; text-shadow: 0 1px 6px rgba(0,0,0,.7); }
  .title .vclock b { font-weight: 500; }
  #vAmb { margin-top: 10px; }
  #vAmb > h3 { cursor: pointer; user-select: none; -webkit-user-select: none; margin: 4px 0 6px; }
  #vAmb > h3::after { content: " ▾"; }
  #vAmb.shut > h3::after { content: " ▸"; }
  #vAmb.shut > .vbody { display: none; }
  #vAmb .vsounds { display: flex; flex-wrap: wrap; gap: 6px; }
  #vAmb .vsounds button { flex: 1 1 auto; }
  #vAmb .vrow { display: flex; gap: 8px; align-items: center; margin: 6px 0; flex-wrap: wrap; }
  #vAmb .vrow input[type=range] { flex: 1; }
  #vAmb .vnote { font-size: 11px; opacity: .75; line-height: 1.45; }
  @media (pointer: coarse) { #vAmb > h3 { padding: 10px 0; } #vAmb .vnote { font-size: 12px; } }
  /* Tablets (iPad / Android tablets), portrait: title to the top, a wider panel at the bottom right. */
  @media (min-width: 761px) and (max-width: 1100px) and (orientation: portrait) {
    .title { top: max(28px, env(safe-area-inset-top)); bottom: auto; left: max(32px, env(safe-area-inset-left)); max-width: calc(100% - 64px) !important; }
    .title h1 { font-size: clamp(44px, 7vw, 76px); }
    .title .now { white-space: normal; }
    .panel { width: 380px; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); max-height: 62vh; max-height: 62dvh; }
  }
  /* Tablets, landscape: a slightly wider panel and room kept for the title. */
  @media (min-height: 501px) and (max-height: 1100px) and (min-width: 1000px) and (pointer: coarse) and (orientation: landscape) {
    .panel { width: 360px; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); max-height: calc(100dvh - 32px); }
    .title { max-width: calc(100% - 430px); left: max(4vw, env(safe-area-inset-left)); }
  }
  /* Phones: the panel never covers the whole picture, and it scrolls smoothly. */
  @media (max-width: 760px) and (orientation: portrait) { .title .vclock { font-size: 11px; } }
  .panel { -webkit-overflow-scrolling: touch; scrollbar-width: thin; }
  @media (prefers-reduced-motion: reduce) { .vlight { transition: opacity 3s; } }
  `);

  // ---------- Vana'diel light ----------
  // Tint keyframes over the Vana'diel day [hour, top colour, bottom colour] for a soft-light overlay.
  // Night is cool blue, dawn rose, day warm and bright, dusk amber. A full moon lifts the night a little.
  const KEYS = [
    [0, [40, 60, 150, .55], [20, 24, 70, .55]], [4, [40, 60, 150, .5], [20, 24, 70, .5]],
    [5.5, [255, 150, 170, .45], [90, 60, 130, .4]], [7, [255, 200, 150, .4], [140, 110, 90, .25]],
    [12, [255, 240, 210, .35], [200, 180, 150, .2]], [16.5, [255, 210, 160, .35], [170, 130, 100, .25]],
    [18, [255, 140, 80, .5], [110, 50, 90, .45]], [20, [60, 70, 160, .5], [30, 28, 80, .5]], [24, [40, 60, 150, .55], [20, 24, 70, .55]],
  ];
  const lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
  function lightFor(t) {
    let i = 0; while (i < KEYS.length - 2 && t.hf >= KEYS[i + 1][0]) i++;
    const [h0, a0, b0] = KEYS[i], [h1, a1, b1] = KEYS[i + 1], k = Math.min(1, Math.max(0, (t.hf - h0) / (h1 - h0)));
    let top = lerp(a0, a1, k), bot = lerp(b0, b1, k);
    const night = t.hf < 5 || t.hf >= 19.5;
    if (night) { const m = t.moon / 100; top = lerp(top, [150, 170, 230, top[3]], m * .35); }
    const c = v => `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${v[3].toFixed(2)})`;
    return `linear-gradient(180deg, ${c(top)} 0%, ${c(bot)} 100%)`;
  }
  const light = document.createElement("div"); light.className = "vlight";
  (document.querySelector(".grain") || document.body.firstChild).before(light);

  // ---------- clock line under the title ----------
  const clock = document.createElement("div"); clock.className = "vclock";
  const titleEl = document.querySelector(".title"); if (titleEl) titleEl.appendChild(clock);
  function tick() {
    const t = vanaNow();
    clock.innerHTML = `<b style="color:${t.dayColor}">${t.dayName}</b> ${pad(t.hour)}:${pad(t.min)} · ${moonIcon(t)} ${t.phase} ${t.moon}%`;
    clock.title = `Vana'diel ${t.year}-${pad(t.month)}-${pad(t.date)}`;
    light.style.background = lightFor(t);
  }
  tick(); setInterval(tick, 2400);   // one Vana'diel minute = 2.4 real seconds

  // ---------- ambience (Web Audio, generated) ----------
  // Labels per city; each sound is one generator below.
  const CITIES = {
    bastok:     [["rumble", "⚙ Furnaces"], ["rain", "☔ Rain"], ["hearth", "🔥 Hearth"]],
    windurst:   [["crickets", "🦗 Crickets"], ["wind", "🍃 Breeze"], ["rain", "☔ Rain"]],
    sandoria:   [["hearth", "🔥 Hearth"], ["rain", "☔ Rain"], ["wind", "🌬 Wind"]],
    norg:       [["drips", "💧 Cave drips"], ["waves", "🌊 Waves"], ["hearth", "🔥 Brazier"]],
    jeuno:      [["rumble", "✈ Airship hum"], ["rain", "☔ Rain"], ["hearth", "🔥 Hearth"]],
    ahturhgan:  [["waves", "🌊 Harbor"], ["wind", "🏜 Desert wind"], ["hearth", "🔥 Lantern fire"]],
    adoulin:    [["crickets", "🦗 Forest night"], ["rain", "☔ Rain"], ["hearth", "🔥 Hearth"]],
    tavnazia:   [["waves", "🌊 Sea below"], ["wind", "🌬 Cliff wind"], ["hearth", "🔥 Candle hearth"]],
    kazham:     [["waves", "🌊 Lagoon"], ["crickets", "🦗 Jungle night"], ["rain", "☔ Rain"]],
    sky:        [["wind", "🌬 High wind"], ["chimes", "🔔 Chimes"]],
  };
  const SOUNDS = CITIES[CITY] || CITIES.bastok;
  let ctx = null, master = null, outEl = null, outStream = null, running = {};
  const on = store.get(CITY + ":amb", {}), vol = store.get("ambVol", .5);
  function audioCtx() {
    if (ctx) return ctx;
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}   // iOS 16.4+: play even with the silent switch on
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = vol * vol;
    // Android / desktop: send the ambience through an <audio> element so the phone treats it as media
    // (lock-screen controls, keeps playing with the screen off). iOS: straight to the speakers.
    if (!isIOS && ctx.createMediaStreamDestination) {
      try {
        outStream = ctx.createMediaStreamDestination(); master.connect(outStream);
        outEl = new Audio(); outEl.srcObject = outStream.stream; outEl.setAttribute("playsinline", "");
      } catch { outEl = null; master.connect(ctx.destination); }
    } else master.connect(ctx.destination);
    return ctx;
  }
  function noiseBuf(kind) {
    const len = ctx.sampleRate * 3, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0, p = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === "pink") {
        p[0] = .99886 * p[0] + w * .0555179; p[1] = .99332 * p[1] + w * .0750759; p[2] = .969 * p[2] + w * .153852;
        p[3] = .8665 * p[3] + w * .3104856; p[4] = .55 * p[4] + w * .5329522; p[5] = -.7616 * p[5] - w * .016898;
        d[i] = (p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + w * .5362) * .11; p[6] = w * .115926;
      } else d[i] = w;
    }
    return b;
  }
  const bufs = {};
  const loop = (kind) => { const s = ctx.createBufferSource(); s.buffer = bufs[kind] || (bufs[kind] = noiseBuf(kind)); s.loop = true; s.loopStart = Math.random(); return s; };
  const filt = (type, f, q = .7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const lfo = (hz, depth, target, offset) => { const o = ctx.createOscillator(); o.frequency.value = hz; const g = gain(depth); o.connect(g); g.connect(target); if (offset != null) target.value = offset; o.start(); return o; };
  const R = Math.random;
  // Each generator returns { out: node, stop() }; out is connected to that sound's own gain.
  const GEN = {
    rain() {
      const n = loop("pink"), hp = filt("highpass", 500), lp = filt("lowpass", 5200), g = gain(.55);
      n.connect(hp); hp.connect(lp); lp.connect(g); n.start();
      const l = lfo(.13, .12, g.gain, .5);
      const drops = setInterval(() => {   // a few heavier drops on the sill
        if (R() > .5) return; const t = ctx.currentTime + R() * .2, s = ctx.createBufferSource(); s.buffer = bufs.white || (bufs.white = noiseBuf("white"));
        const bp = filt("bandpass", 1800 + R() * 2600, 4), e = gain(0); s.connect(bp); bp.connect(e); e.connect(g);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.35 * R(), t + .004); e.gain.exponentialRampToValueAtTime(.001, t + .06);
        s.start(t, R() * 2, .08);
      }, 90);
      return { out: g, stop() { n.stop(); l.stop(); clearInterval(drops); } };
    },
    hearth() {
      const n = loop("brown"), lp = filt("lowpass", 420), g = gain(.6); n.connect(lp); lp.connect(g); n.start();
      const l = lfo(.3, .1, lp.frequency, 420);
      const pops = setInterval(() => {   // crackles: short bright clicks, sometimes in little bursts
        const k = R() < .08 ? 3 + (R() * 4 | 0) : R() < .35 ? 1 : 0;
        for (let i = 0; i < k; i++) {
          const t = ctx.currentTime + R() * .15 + i * .02, s = ctx.createBufferSource(); s.buffer = bufs.white || (bufs.white = noiseBuf("white"));
          const hp = filt("highpass", 1500 + R() * 3000), e = gain(0); s.connect(hp); hp.connect(e); e.connect(g);
          e.gain.setValueAtTime(.5 * R() + .1, t); e.gain.exponentialRampToValueAtTime(.001, t + .01 + R() * .03);
          s.start(t, R() * 2, .05);
        }
      }, 120);
      return { out: g, stop() { n.stop(); l.stop(); clearInterval(pops); } };
    },
    wind() {
      const n = loop("pink"), bp = filt("bandpass", 600, 1.1), g = gain(.8); n.connect(bp); bp.connect(g); n.start();
      const l1 = lfo(.05, 350, bp.frequency, 600), l2 = lfo(.083, .35, g.gain, .7);
      return { out: g, stop() { n.stop(); l1.stop(); l2.stop(); } };
    },
    waves() {
      const n = loop("brown"), lp = filt("lowpass", 700), g = gain(.5), hiss = loop("pink"), hp = filt("highpass", 2500), hg = gain(.06);
      n.connect(lp); lp.connect(g); hiss.connect(hp); hp.connect(hg); hg.connect(g); n.start(); hiss.start();
      const l1 = lfo(.09, .42, g.gain, .5), l2 = lfo(.09, 300, lp.frequency, 700);   // a swell about every 11 s
      return { out: g, stop() { n.stop(); hiss.stop(); l1.stop(); l2.stop(); } };
    },
    crickets() {
      const g = gain(.18), voices = [4100 + R() * 300, 4500 + R() * 300, 3900 + R() * 200];
      const iv = setInterval(() => {
        voices.forEach((f, vi) => {
          if (R() > .45) return; const t0 = ctx.currentTime + R() * .5, o = ctx.createOscillator(), e = gain(0);
          o.frequency.value = f; o.connect(e); e.connect(g);
          const pulses = 3 + (R() * 2 | 0); for (let p = 0; p < pulses; p++) { const t = t0 + p * .045; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.25 / (vi + 1), t + .008); e.gain.linearRampToValueAtTime(0, t + .03); }
          o.start(t0); o.stop(t0 + pulses * .045 + .05);
        });
      }, 700);
      const air = loop("pink"), lp = filt("lowpass", 300), ag = gain(.5); air.connect(lp); lp.connect(ag); ag.connect(g); air.start();   // warm night air under them
      return { out: g, stop() { clearInterval(iv); air.stop(); } };
    },
    drips() {
      const g = gain(.5), dl = ctx.createDelay(1), fb = gain(.38), wet = gain(.5);
      dl.delayTime.value = .27; dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(g);   // cave echo
      const room = loop("brown"), lp = filt("lowpass", 160), rg = gain(.35); room.connect(lp); lp.connect(rg); rg.connect(g); room.start();
      let next = 0;
      const iv = setInterval(() => {
        if (ctx.currentTime < next) return; next = ctx.currentTime + .5 + R() * 2.2;
        const t = ctx.currentTime + .02, o = ctx.createOscillator(), e = gain(0); o.type = "sine";
        o.frequency.setValueAtTime(1400 + R() * 900, t); o.frequency.exponentialRampToValueAtTime(500 + R() * 200, t + .07);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.35, t + .003); e.gain.exponentialRampToValueAtTime(.001, t + .12);
        o.connect(e); e.connect(g); e.connect(dl); o.start(t); o.stop(t + .15);
      }, 100);
      return { out: g, stop() { clearInterval(iv); room.stop(); } };
    },
    rumble() {
      const n = loop("brown"), lp = filt("lowpass", 140), g = gain(.9), o = ctx.createOscillator(), og = gain(.05);
      o.frequency.value = 52; o.connect(og); og.connect(g); n.connect(lp); lp.connect(g); n.start(); o.start();
      const l = lfo(.21, .18, g.gain, .85);
      return { out: g, stop() { n.stop(); o.stop(); l.stop(); } };
    },
    chimes() {
      const g = gain(.22), dl = ctx.createDelay(1.5), fb = gain(.45), wet = gain(.6);
      dl.delayTime.value = .6; dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(g);
      const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];   // C major pentatonic, two octaves
      let next = 0;
      const iv = setInterval(() => {
        if (ctx.currentTime < next) return; next = ctx.currentTime + 1.5 + R() * 4;
        const t = ctx.currentTime + .02, f = notes[R() * notes.length | 0];
        [[1, .3], [2.76, .08], [5.4, .03]].forEach(([m, a]) => {   // bell partials
          const o = ctx.createOscillator(), e = gain(0); o.frequency.value = f * m;
          e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + .005); e.gain.exponentialRampToValueAtTime(.0005, t + 3.2 / m);
          o.connect(e); e.connect(g); e.connect(dl); o.start(t); o.stop(t + 3.5);
        });
      }, 200);
      return { out: g, stop() { clearInterval(iv); } };
    },
  };
  function startSound(k) {
    if (running[k]) return; audioCtx(); if (ctx.state !== "running") ctx.resume();
    const gen = GEN[k](), fade = gain(0); gen.out.connect(fade); fade.connect(master);
    fade.gain.setTargetAtTime(1, ctx.currentTime, .8);
    running[k] = { gen, fade };
    if (outEl && outEl.paused) outEl.play().catch(() => {});
    mediaState();
  }
  function stopSound(k) {
    const r = running[k]; if (!r) return; delete running[k];
    r.fade.gain.setTargetAtTime(0, ctx.currentTime, .4);
    setTimeout(() => { r.gen.stop(); r.fade.disconnect(); }, 2500);
    if (!Object.keys(running).length && outEl) setTimeout(() => { if (!Object.keys(running).length) outEl.pause(); }, 2600);
    mediaState();
  }
  const anyAmb = () => Object.keys(running).length > 0;

  // ---------- panel section ----------
  const box = document.createElement("div"); box.id = "vAmb";
  box.innerHTML = `<h3>Ambience &amp; Vana'diel</h3><div class="vbody">
    <div class="vsounds">${SOUNDS.map(([k, label]) => `<button data-k="${k}" aria-pressed="false">${label}</button>`).join("")}</div>
    <div class="vrow"><span>Amb vol</span><input id="vAmbVol" type="range" min="0" max="1" step=".01" value="${vol}" aria-label="Ambience volume"></div>
    <div class="vrow"><label><input id="vLight" type="checkbox"> Vana'diel light</label><label id="vWakeL"><input id="vWake" type="checkbox"> Keep screen on</label></div>
    <div class="vnote">The light follows Vana'diel time (1 day = 57.6 min). Ambience is made live in your browser.</div>
  </div>`;
  ($("list") || panel.lastElementChild).after(box);
  const h = box.querySelector("h3");
  if (store.get("ambShut", small())) box.classList.add("shut");
  h.addEventListener("click", () => { box.classList.toggle("shut"); store.set("ambShut", box.classList.contains("shut")); });
  const buttons = [...box.querySelectorAll(".vsounds button")];
  const paint = () => buttons.forEach(b => { const o = !!running[b.dataset.k]; b.classList.toggle("on", o); b.setAttribute("aria-pressed", o); });
  buttons.forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.k; running[k] ? stopSound(k) : startSound(k);
    on[k] = !!running[k]; store.set(CITY + ":amb", on); paint();
  }));
  const volEl = $("vAmbVol");
  volEl.addEventListener("input", () => { store.set("ambVol", +volEl.value); if (master) master.gain.setTargetAtTime(volEl.value * volEl.value, ctx.currentTime, .05); });
  // Browsers only allow sound after a tap: remembered sounds come back on the first tap anywhere.
  if (Object.values(on).some(Boolean)) {
    const resume = () => { removeEventListener("pointerdown", resume, true); removeEventListener("keydown", resume, true);
      SOUNDS.forEach(([k]) => on[k] && startSound(k)); paint(); };
    addEventListener("pointerdown", resume, true); addEventListener("keydown", resume, true);
  }
  // Light toggle (on by default)
  const lightEl = $("vLight"); lightEl.checked = store.get("light", true);
  const setLight = () => { document.body.classList.toggle("vlightOn", lightEl.checked); store.set("light", lightEl.checked); };
  lightEl.addEventListener("change", setLight); setLight();
  // Keep screen on (Screen Wake Lock: Android Chrome, iPadOS/iOS 16.4+). Hidden where unsupported.
  const wakeEl = $("vWake"); let lock = null;
  if (!("wakeLock" in navigator)) $("vWakeL").style.display = "none";
  async function setWake() {
    store.set("wake", wakeEl.checked);
    if (wakeEl.checked && document.visibilityState === "visible") { try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } catch { lock = null; } }
    else if (!wakeEl.checked && lock) { lock.release(); lock = null; }
  }
  wakeEl.checked = store.get("wake", false); wakeEl.addEventListener("change", setWake);
  if (wakeEl.checked) addEventListener("pointerdown", function once() { removeEventListener("pointerdown", once, true); setWake(); }, true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (wakeEl.checked && !lock) setWake();
    if (ctx && anyAmb() && ctx.state !== "running") ctx.resume();
  });

  // ---------- lock screen / media keys (Media Session) ----------
  // Shows song, studio and art on the lock screen / notification / media keys while page audio plays:
  // local MP3s and the ambience. A song streaming in the Suno player is played by that frame, so the phone
  // may show Suno's own controls (or none) for it instead.
  const ms = navigator.mediaSession;
  const musicPlaying = () => $("play")?.classList.contains("playing");
  function mediaMeta() {
    if (!ms || !window.MediaMetadata) return;
    const song = $("now")?.querySelector("b")?.textContent || "";
    const art = abs(stillUrl());
    ms.metadata = new MediaMetadata({
      title: musicPlaying() && song ? song : anyAmb() ? "Ambience · " + studioName() : studioName(),
      artist: studioName() + " · Vana'diel Lofi",
      album: $("album")?.value || "",
      artwork: art ? [{ src: art, sizes: "512x512", type: /\.png$/i.test(art) ? "image/png" : "image/jpeg" }] : [],
    });
  }
  function mediaState() { if (ms) try { ms.playbackState = musicPlaying() || anyAmb() ? "playing" : "paused"; mediaMeta(); } catch {} }
  // For checking from the console: vanaAmbience() → audio state.
  window.vanaAmbience = () => ({ ctx: ctx && ctx.state, out: outEl ? (outEl.paused ? "paused" : "playing") : "direct", sounds: Object.keys(running) });
  if (ms) {
    const click = id => () => $(id)?.click();
    const set = (a, f) => { try { ms.setActionHandler(a, f); } catch {} };
    set("play", () => { if (!musicPlaying()) $("play")?.click(); else if (!anyAmb()) SOUNDS.forEach(([k]) => on[k] && startSound(k)); paint(); mediaState(); });
    set("pause", () => {
      if (musicPlaying()) $("play")?.click();
      else if (anyAmb()) { Object.keys(running).forEach(stopSound); paint(); }
      mediaState();
    });
    set("nexttrack", click("next")); set("previoustrack", click("prev"));
    const now = $("now"); if (now) new MutationObserver(() => { mediaMeta(); mediaState(); }).observe(now, { childList: true, subtree: true, characterData: true });
    const play = $("play"); if (play) new MutationObserver(mediaState).observe(play, { attributes: true, attributeFilter: ["class"] });
    mediaMeta();
  }

  // ---------- touch polish ----------
  // Double-tap on the art must not zoom the page on iOS; pinch stays allowed for accessibility.
  if (TOUCH) { const st = $("stage"); if (st) st.style.touchAction = "manipulation"; }
  // The clock is decorative for screen readers except on request.
  clock.setAttribute("aria-live", "off");
  // ======================= added 2026-12-04 =======================
  // Starlight Celebration season, sleep timer, focus timer, elemental day effects,
  // favorites, share links, offline (sw.js). All per studio; the hub is untouched.
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ":" + pad(s % 60); };
  css(`
  .vfx, .vday, .vflash { position: fixed; inset: 0; pointer-events: none; }
  .vday { transition: background 6s, box-shadow 6s, opacity 3s; opacity: 0; }
  body.vdayOn .vday { opacity: 1; }
  .vflash { background: rgba(225, 215, 255, .0); transition: background .08s; }
  .title .vtimers { margin-top: .3em; font-size: clamp(11px, .8vw, 15px); color: #e9dcc4; letter-spacing: .05em; text-shadow: 0 1px 6px rgba(0,0,0,.7); }
  .title .vtimers:empty { display: none; }
  .title .vstar { color: #ffe6a8; }
  #vTools { margin-top: 10px; }
  #vTools > h3 { cursor: pointer; user-select: none; -webkit-user-select: none; margin: 4px 0 6px; }
  #vTools > h3::after { content: " ▾"; } #vTools.shut > h3::after { content: " ▸"; } #vTools.shut > .vbody { display: none; }
  #vTools .vrow { display: flex; gap: 8px; align-items: center; margin: 6px 0; flex-wrap: wrap; }
  #vTools select { flex: 1; min-width: 0; }
  #vTools .vnote { font-size: 11px; opacity: .75; line-height: 1.45; }
  #vFavs { list-style: none; margin: 4px 0; padding: 0; max-height: 160px; overflow: auto; }
  #vFavs li { cursor: pointer; padding: 5px 4px; border-radius: 6px; font-size: 13px; }
  #vFavs li:hover { background: rgba(255,255,255,.07); } #vFavs li small { opacity: .6; }
  #vFavs:empty::before { content: "Tap ♡ next to a song to save it here."; font-size: 11px; opacity: .65; }
  #list li .vfav { float: right; padding: 0 6px; margin: -2px -4px -2px 6px; opacity: .55; cursor: pointer; font-size: 15px; line-height: 1.2; }
  #list li .vfav.on { opacity: 1; color: #ff9db0; }
  @media (pointer: coarse) { #list li .vfav { padding: 4px 10px; font-size: 18px; } #vTools > h3 { padding: 10px 0; } #vFavs li { padding: 9px 6px; font-size: 14px; } }
  .vtoast { position: fixed; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); transform: translateX(-50%); background: rgba(12,14,28,.92); color: #f1e6d0;
            padding: 9px 16px; border-radius: 20px; font-size: 14px; z-index: 99; pointer-events: none; opacity: 0; transition: opacity .3s; }
  .vtoast.show { opacity: 1; }
  `);
  const toast = (() => { const t = document.createElement("div"); t.className = "vtoast"; document.body.appendChild(t); let h;
    return s => { t.textContent = s; t.classList.add("show"); clearTimeout(h); h = setTimeout(() => t.classList.remove("show"), 2600); }; })();

  // ---------- Starlight Celebration (FFXI's December festival) ----------
  // In game it runs about Dec 16-31 in San d'Oria, Bastok and Windurst (BG-Wiki: Starlight Celebration Guide):
  // Smilebringers, presents, nation trees and wreaths, Dream Bells, snow motifs. Here: December only,
  // twinkling stars everywhere, soft snow in the three nations and Jeuno, a badge and a "Dream bells" sound.
  const today = new Date(), STARLIGHT = today.getMonth() === 11, STAR_FEST = STARLIGHT && today.getDate() >= 16;
  const STAR_SNOW = ["sandoria", "bastok", "windurst", "jeuno"].includes(CITY);

  // ---------- extra panel section ----------
  const tools = document.createElement("div"); tools.id = "vTools";
  tools.innerHTML = `<h3>Timers, favorites &amp; share</h3><div class="vbody">
    <div class="vrow"><select id="vSleep" aria-label="Sleep timer"><option value="0">🌙 Sleep timer: off</option>
      <option value="15">🌙 Fade out in 15 min</option><option value="30">🌙 Fade out in 30 min</option><option value="60">🌙 Fade out in 60 min</option><option value="90">🌙 Fade out in 90 min</option></select></div>
    <div class="vrow"><button id="vFocus" aria-pressed="false">⏳ Focus 25 / 5</button><button id="vShare">🔗 Share this song</button></div>
    <div class="vrow"><label><input id="vDayFx" type="checkbox"> Elemental day effects</label>${STARLIGHT ? `<label><input id="vStar" type="checkbox"> ✦ Starlight</label>` : ""}</div>
    <h3 style="margin:8px 0 2px;cursor:default">♥ Favorites</h3><ul id="vFavs"></ul>
    <div class="vnote">Focus: 25 min work, 5 min break, with a chime that changes with the Vana'diel day. The sleep timer fades the music and ambience, then stops them (a Suno stream stops without fading).</div>
  </div>`;
  box.after(tools);
  if (store.get("toolsShut", small())) tools.classList.add("shut");
  tools.querySelector("h3").addEventListener("click", () => { tools.classList.toggle("shut"); store.set("toolsShut", tools.classList.contains("shut")); });
  const timers = document.createElement("div"); timers.className = "vtimers"; if (titleEl) titleEl.appendChild(timers);

  // ---------- chimes (focus timer) ----------
  function bell(f, t, a) {
    [[1, a], [2.76, a * .25], [5.4, a * .1]].forEach(([m, aa]) => {
      const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = f * m;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(aa, t + .005); e.gain.exponentialRampToValueAtTime(.0005, t + 2.6 / m);
      o.connect(e); e.connect(ctx.destination); o.start(t); o.stop(t + 2.7);
    });
  }
  function chime(kind) {
    audioCtx(); if (ctx.state !== "running") ctx.resume();
    const base = [392, 349.2, 440, 493.9, 523.3, 587.3, 659.3, 329.6][vanaNow().day], t = ctx.currentTime + .05;   // each weekday has its own key note
    (kind === "break" ? [1, 1.25, 1.5] : [1.5, 1.25, 1]).forEach((m, i) => bell(base * m, t + i * .38, .22));
  }

  // ---------- focus timer ----------
  let focus = null;   // { phase: "focus" | "break", end }
  const focusBtn = $("vFocus");
  function setFocus(f) { focus = f; focusBtn.classList.toggle("on", !!f); focusBtn.setAttribute("aria-pressed", !!f); focusBtn.textContent = f ? "⏹ Stop focus" : "⏳ Focus 25 / 5"; tickTimers(); }
  focusBtn.addEventListener("click", () => { if (focus) return setFocus(null); chime("focus"); setFocus({ phase: "focus", end: Date.now() + 25 * 6e4 }); });

  // ---------- sleep timer ----------
  const sleepEl = $("vSleep"); let sleepEnd = 0, fading = false;
  sleepEl.addEventListener("change", () => { sleepEnd = +sleepEl.value ? Date.now() + sleepEl.value * 6e4 : 0; tickTimers(); if (sleepEnd) toast("Sleep timer: " + sleepEl.value + " min"); });
  function sleepNow() {
    if (fading) return; fading = true; sleepEnd = 0; sleepEl.value = "0";
    const a = $("audio"), v0 = a ? a.volume : 1, STEPS = 20; let k = 0;
    if (master) master.gain.setTargetAtTime(0, ctx.currentTime, 4);
    const iv = setInterval(() => {
      k++; if (a) a.volume = Math.max(0, v0 * (1 - k / STEPS));
      if (k < STEPS) return; clearInterval(iv);
      if (a && a.getAttribute("src") && !a.paused) a.pause();   // an MP3
      else if (musicPlaying()) $("play")?.click();             // a Suno stream: stop it
      Object.keys(running).forEach(stopSound); paint();   // remembered sounds stay remembered
      if (lock) { lock.release(); lock = null; } wakeEl.checked = false;   // let the screen sleep (saved setting unchanged)
      setTimeout(() => { if (a) a.volume = v0; if (master) master.gain.setTargetAtTime(volEl.value * volEl.value, ctx.currentTime, .05); fading = false; }, 3000);
      mediaState();
    }, 1000);
  }

  function tickTimers() {
    const now = Date.now(), parts = [];
    if (focus && now >= focus.end) {
      const brk = focus.phase === "focus"; chime(brk ? "break" : "focus");
      focus = { phase: brk ? "break" : "focus", end: now + (brk ? 5 : 25) * 6e4 };
      toast(brk ? "☕ Break: 5 minutes" : "⏳ Back to focus: 25 minutes");
    }
    if (focus) parts.push(focus.phase === "focus" ? `⏳ Focus ${mmss(focus.end - now)}` : `☕ Break ${mmss(focus.end - now)}`);
    if (sleepEnd && now >= sleepEnd) sleepNow();
    if (sleepEnd) parts.push(`🌙 Sleep ${mmss(sleepEnd - now)}`);
    if (STARLIGHT && starOn()) parts.push(`<span class="vstar">✦ ${STAR_FEST ? "Starlight Celebration" : "Starlight Celebration · from Dec 16"}</span>`);
    const html = parts.join(" · "); if (timers.innerHTML !== html) timers.innerHTML = html;
  }
  setInterval(tickTimers, 1000);

  // ---------- elemental day effects + Starlight decorations ----------
  // One soft effect per Vana'diel weekday (a day lasts 57.6 real minutes):
  // Fire embers, Earth dust, Water rain, Wind leaves, Ice frost, Lightning far flashes, Light glow, Dark motes.
  const dayFxEl = $("vDayFx"), starEl = $("vStar");
  const starOn = () => !!(starEl && starEl.checked);
  dayFxEl.checked = store.get("dayfx", true);
  if (starEl) starEl.checked = store.get("star" + today.getFullYear(), true);
  const dayLayer = document.createElement("div"); dayLayer.className = "vday";
  const flash = document.createElement("div"); flash.className = "vflash";
  const cv = document.createElement("canvas"); cv.className = "vfx"; const g2 = cv.getContext("2d");
  light.after(dayLayer); dayLayer.after(flash); flash.after(cv);
  const DAY_LOOK = [   // [layer background, inset glow]
    ["radial-gradient(ellipse at 50% 110%, rgba(255,120,50,.22), transparent 60%)", ""],
    ["radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(120,90,40,.22))", ""],
    ["linear-gradient(180deg, rgba(90,130,200,.10), rgba(40,60,120,.12))", ""],
    ["linear-gradient(90deg, rgba(120,200,150,.06), transparent 40%)", ""],
    ["radial-gradient(ellipse at 50% 50%, transparent 58%, rgba(200,230,255,.30))", "inset 0 0 90px rgba(220,240,255,.35)"],
    ["linear-gradient(180deg, rgba(150,110,220,.10), transparent 50%)", ""],
    ["radial-gradient(ellipse at 50% -10%, rgba(255,235,180,.28), transparent 60%)", ""],
    ["radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(20,10,40,.40))", ""],
  ];
  let pts = [], curDay = -1, W = 0, H = 0, DPR = 1, nextFlash = 0;
  function sizeCanvas() { DPR = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; g2.setTransform(DPR, 0, 0, DPR, 0, 0); }
  addEventListener("resize", sizeCanvas); sizeCanvas();
  const rnd = (a, b) => a + R() * (b - a);
  function spawn(kind) {
    const p = { kind, x: rnd(0, W), y: rnd(0, H), a: rnd(.3, 1), t: R() * 6.28 };
    if (kind === "ember") Object.assign(p, { y: rnd(H * .6, H + 20), vx: rnd(-.15, .15), vy: rnd(-.5, -.2), r: rnd(1, 2.2) });
    if (kind === "dust") Object.assign(p, { vx: rnd(-.08, .08), vy: rnd(-.05, .05), r: rnd(.8, 1.8) });
    if (kind === "rain") Object.assign(p, { y: rnd(-H, 0), vx: -1.2, vy: rnd(9, 13), r: rnd(10, 18) });
    if (kind === "leaf") Object.assign(p, { x: rnd(-W * .3, 0), vx: rnd(.6, 1.4), vy: rnd(.1, .4), r: rnd(3, 5) });
    if (kind === "mote") Object.assign(p, { vx: rnd(-.06, .06), vy: rnd(-.12, -.03), r: rnd(1, 2.4) });
    if (kind === "snow") Object.assign(p, { y: rnd(-H, 0), vx: rnd(-.2, .2), vy: rnd(.3, .8), r: rnd(1, 2.6) });
    if (kind === "star") Object.assign(p, { y: rnd(0, H * .55), r: rnd(1.5, 3.2), tw: rnd(.6, 1.6) });
    return p;
  }
  function plan() {   // which particles, how many (fewer on phones)
    const n = small() ? .5 : 1, want = [];
    if (dayFxEl.checked && !REDUCED) {
      const d = vanaNow().day;
      const dp = [["ember", 26], ["dust", 34], ["rain", 70], ["leaf", 9], ["mote", 14], null, ["mote", 22], ["mote", 18]][d]; if (dp) want.push(dp);
    }
    if (starOn() && !REDUCED) { want.push(["star", 26]); if (STAR_SNOW) want.push(["snow", 60]); }
    pts = []; want.forEach(([k, c]) => { for (let i = 0; i < Math.round(c * n); i++) pts.push(spawn(k)); });
  }
  const MOTE = ["", "", "", "", "rgba(225,240,255,", "", "rgba(255,240,200,", "rgba(190,160,255,"];
  function applyDay(force) {
    const d = vanaNow().day; if (d === curDay && !force) return; curDay = d;
    document.body.classList.toggle("vdayOn", dayFxEl.checked);
    dayLayer.style.background = DAY_LOOK[d][0]; dayLayer.style.boxShadow = DAY_LOOK[d][1];
    nextFlash = performance.now() + rnd(8e3, 25e3); plan();
  }
  let last = 0, skip = 0;
  function draw(now) {
    requestAnimationFrame(draw);
    if (document.hidden) return;
    if (TOUCH && (skip ^= 1)) return;   // 30 fps on phones and tablets
    const dt = Math.min(3, (now - last) / 16.7 || 1); last = now;
    if (dayFxEl.checked && !REDUCED && curDay === 5 && now > nextFlash) {   // Lightningday: a faint far flash, sometimes doubled
      flash.style.background = "rgba(225,215,255,.16)"; setTimeout(() => flash.style.background = "rgba(225,215,255,0)", 90);
      if (R() < .5) setTimeout(() => { flash.style.background = "rgba(225,215,255,.10)"; setTimeout(() => flash.style.background = "rgba(225,215,255,0)", 70); }, 220);
      nextFlash = now + rnd(25e3, 70e3);
    }
    g2.clearRect(0, 0, W, H); if (!pts.length) return;
    for (const p of pts) {
      p.t += .02 * dt; p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt;
      if (p.kind === "leaf") { p.y += Math.sin(p.t * 2) * .6; if (p.x > W + 20) Object.assign(p, spawn("leaf")); }
      else if (p.kind === "ember" && p.y < H * .25) Object.assign(p, spawn("ember"));
      else if ((p.kind === "rain" || p.kind === "snow") && p.y > H + 20) Object.assign(p, spawn(p.kind), { y: -20 });
      else if ((p.kind === "dust" || p.kind === "mote") && (p.y < -10 || p.x < -10 || p.x > W + 10)) Object.assign(p, spawn(p.kind), { y: H + 5 });
      if (p.kind === "rain") { g2.strokeStyle = "rgba(180,205,255,.22)"; g2.lineWidth = 1; g2.beginPath(); g2.moveTo(p.x, p.y); g2.lineTo(p.x + p.vx * 2, p.y - p.r); g2.stroke(); continue; }
      if (p.kind === "leaf") { g2.save(); g2.translate(p.x, p.y); g2.rotate(p.t * 1.5); g2.fillStyle = "rgba(120,190,110,.55)"; g2.beginPath(); g2.ellipse(0, 0, p.r, p.r * .45, 0, 0, 6.29); g2.fill(); g2.restore(); continue; }
      if (p.kind === "star") {   // four-point twinkle
        const k = .35 + .65 * Math.abs(Math.sin(p.t * p.tw)), r = p.r * (1 + k);
        g2.fillStyle = `rgba(255,236,180,${(.55 * k).toFixed(2)})`; g2.beginPath();
        g2.moveTo(p.x, p.y - r * 2); g2.lineTo(p.x + r * .35, p.y - r * .35); g2.lineTo(p.x + r * 2, p.y); g2.lineTo(p.x + r * .35, p.y + r * .35);
        g2.lineTo(p.x, p.y + r * 2); g2.lineTo(p.x - r * .35, p.y + r * .35); g2.lineTo(p.x - r * 2, p.y); g2.lineTo(p.x - r * .35, p.y - r * .35); g2.fill(); continue;
      }
      const flick = .6 + .4 * Math.sin(p.t * 3);
      g2.fillStyle = p.kind === "ember" ? `rgba(255,${150 + (flick * 60 | 0)},80,${(.7 * p.a * flick).toFixed(2)})`
        : p.kind === "dust" ? `rgba(230,200,140,${(.35 * p.a).toFixed(2)})`
        : p.kind === "snow" ? `rgba(245,248,255,${(.7 * p.a).toFixed(2)})`
        : `${MOTE[curDay] || "rgba(255,255,255,"}${(.5 * p.a * flick).toFixed(2)})`;
      g2.beginPath(); g2.arc(p.x, p.y, p.r, 0, 6.29); g2.fill();
    }
  }
  dayFxEl.addEventListener("change", () => { store.set("dayfx", dayFxEl.checked); applyDay(true); });
  if (starEl) starEl.addEventListener("change", () => { store.set("star" + today.getFullYear(), starEl.checked); plan(); tickTimers(); });
  applyDay(true); setInterval(applyDay, 5000); requestAnimationFrame(draw); tickTimers();

  // Starlight "Dream bells" ambience: a soft jingle shimmer and a slow bell melody (December only).
  if (STARLIGHT) {
    GEN.bells = () => {
      const g = gain(.2), notes = [659.3, 784, 880, 987.8, 1174.7, 1318.5]; let next = 0;
      const iv = setInterval(() => {
        const t = ctx.currentTime + .02;
        if (R() < .25) for (let i = 0; i < 4 + (R() * 5 | 0); i++) {   // jingle: tiny bright bursts
          const s = ctx.createBufferSource(); s.buffer = bufs.white || (bufs.white = noiseBuf("white"));
          const bp = filt("bandpass", 6000 + R() * 3000, 8), e = gain(0); s.connect(bp); bp.connect(e); e.connect(g);
          const tt = t + i * (.05 + R() * .04); e.gain.setValueAtTime(.5, tt); e.gain.exponentialRampToValueAtTime(.001, tt + .08); s.start(tt, R() * 2, .1);
        }
        if (ctx.currentTime < next) return; next = ctx.currentTime + 2.5 + R() * 4;
        const f = notes[R() * notes.length | 0];
        [[1, .22], [2.76, .06], [5.4, .02]].forEach(([m, a]) => { const o = ctx.createOscillator(), e = gain(0); o.frequency.value = f * m;
          e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(a, t + .005); e.gain.exponentialRampToValueAtTime(.0005, t + 3 / m); o.connect(e); e.connect(g); o.start(t); o.stop(t + 3.2); });
      }, 250);
      return { out: g, stop() { clearInterval(iv); } };
    };
    const b = document.createElement("button"); b.dataset.k = "bells"; b.setAttribute("aria-pressed", "false"); b.textContent = "🔔 Dream bells";
    box.querySelector(".vsounds").appendChild(b); buttons.push(b);
    b.addEventListener("click", () => { running.bells ? stopSound("bells") : startSound("bells"); on.bells = !!running.bells; store.set(CITY + ":amb", on); paint(); });
    SOUNDS.push(["bells", b.textContent]);   // so a remembered "bells" comes back on the first tap
  }

  // ---------- favorites ----------
  // Saved per studio: album + song number + name. ♡ on each song in the list; tap a favorite to play it.
  const albumEl = $("album"), listEl = $("list");
  const favKey = CITY + ":favs"; let favs = store.get(favKey, []);
  const isFav = (a, i) => favs.some(f => f.a === a && f.i === i);
  function playSong(album, i) {
    const go = () => { const li = listEl && listEl.children[i]; if (li) li.click(); };
    // A new album checks which songs have their MP3 on the server first; give that a moment.
    if (albumEl && albumEl.value !== album && [...albumEl.options].some(o => o.value === album)) { albumEl.value = album; albumEl.dispatchEvent(new Event("change")); setTimeout(go, 900); }
    else go();
  }
  function hearts() {
    if (!listEl || !albumEl) return;
    [...listEl.children].forEach((li, i) => {
      if (li.querySelector(".vfav")) return;
      const s = document.createElement("span"); s.className = "vfav"; s.setAttribute("role", "button");
      const set = () => { const o = isFav(albumEl.value, i); s.textContent = o ? "♥" : "♡"; s.classList.toggle("on", o); s.title = o ? "Remove from favorites" : "Add to favorites"; };
      set();
      s.addEventListener("click", e => {
        e.stopPropagation(); const a = albumEl.value;
        if (isFav(a, i)) favs = favs.filter(f => !(f.a === a && f.i === i));
        else favs.push({ a, i, n: li.firstChild ? li.firstChild.textContent : "Song " + (i + 1) });
        store.set(favKey, favs); set(); drawFavs();
      });
      li.appendChild(s);
    });
  }
  function drawFavs() {
    const ul = $("vFavs"); ul.innerHTML = "";
    favs.forEach(f => { const li = document.createElement("li"); const side = (f.a.match(/\(([^)]+)\)/) || [])[1];
      li.innerHTML = `♥ ${f.n.replace(/&/g, "&amp;").replace(/</g, "&lt;")} <small>· ${(side || f.a).replace(/</g, "&lt;")}</small>`;
      li.title = f.a; li.addEventListener("click", () => playSong(f.a, f.i)); ul.appendChild(li); });
  }
  if (listEl) new MutationObserver(hearts).observe(listEl, { childList: true });
  hearts(); drawFavs();

  // ---------- share links ----------
  // ?album=<album>&song=<n> (plus the resident's ?skin=). Opening one picks the album and puts the song on Play.
  const curIndex = () => listEl ? [...listEl.children].findIndex(li => li.classList.contains("on")) : -1;
  $("vShare").addEventListener("click", async () => {
    const p = new URLSearchParams(location.search), i = curIndex();
    if (albumEl) p.set("album", albumEl.value); if (i >= 0) p.set("song", i + 1); else p.delete("song");
    const url = location.origin + location.pathname + "?" + p.toString();
    const name = i >= 0 ? listEl.children[i].firstChild.textContent : (albumEl ? albumEl.value : studioName());
    try { if (navigator.share && TOUCH) { await navigator.share({ title: name + " · " + studioName(), url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch { prompt("Copy this link:", url); }
  });
  (() => {
    const p = new URLSearchParams(location.search), a = p.get("album"), n = parseInt(p.get("song"), 10);
    if (!a || !albumEl || ![...albumEl.options].some(o => o.value === a)) return;
    if (albumEl.value !== a) { albumEl.value = a; albumEl.dispatchEvent(new Event("change")); }
    const li = n > 0 && listEl && listEl.children[n - 1]; if (!li) return;
    const name = li.firstChild.textContent;
    const now = $("now"); if (now) now.innerHTML = `♪ shared song — <b>${name.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</b> — press ▶ Play`;
    // The first ▶ Play plays the shared song (a tap is needed before sound can start).
    const first = e => {
      if (!(e.target instanceof Element) || !e.target.closest("#play")) return;
      document.removeEventListener("click", first, true);
      if (curIndex() >= 0) return; e.stopImmediatePropagation(); e.preventDefault(); listEl.children[n - 1].click();
    };
    document.addEventListener("click", first, true);
  })();

  // ---------- offline: sw.js keeps the page, scripts and art for the next visit ----------
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost"))
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
})();
