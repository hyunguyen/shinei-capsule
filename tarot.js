(() => {
  "use strict";

  // ------------------------------------------------------------------
  // Yes / No Tarot Reading
  //
  // A cap is drawn at random from the collection; 30% of the time it comes
  // out reversed (cap upside down, "Reversed …" columns). Its tags come from
  // the sheet: product type, colours and symbols ("Visual tag"). The main
  // tag is the first symbol, else the first colour, else the product type.
  // In Yes/No mode every tag votes with its Answer (or Reversed answer) and
  // the most votes win; ties go to the higher-priority tag.
  // A cap with its own reading in the "Cap readings" tab uses that instead
  // (keyword, message, answer, Yes/No line); any blank cell there falls back
  // to the tag reading. Energy and Advice always come from the tags.
  // ------------------------------------------------------------------
  const CFG = window.CONFIG;
  const COL = CFG.columns;
  const PLACEHOLDER = "assets/cap-placeholder.png";
  const REVERSED_CHANCE = 0.3;
  const COLORS = ["blue", "red", "purple", "green", "yellow", "orange", "lime", "gray"];
  const artUrl = (color) => `assets/tarot/art-${color}.png?v=3`;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, attrs = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null) node.append(kid);
    return node;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (s) => String(s || "").trim().toLowerCase();

  // Sound effects and background music, synthesised with Web Audio (no
  // audio files). Browsers only allow sound after the visitor has interacted
  // with the page, so nothing plays until the first tap or key press; after
  // that every effect is scheduled on the audio clock to line up with its
  // animation. The speaker button turns all of it off (remembered per
  // browser).
  const SOUND_KEY = "popacap-sound";
  let soundOn = true;
  try { soundOn = localStorage.getItem(SOUND_KEY) !== "off"; } catch { /* storage blocked */ }

  const sfx = (() => {
    let ctx = null, master = null, out = null, noise = null;
    let musicOut = null, musicTimer = 0;
    const MUSIC_VOL = 0.2;
    const FADE_IN = 6;  // seconds
    let resuming = false;
    function create() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        ctx.onstatechange = () => api.onChange && api.onChange();
        master = ctx.createGain();
        master.gain.value = soundOn ? 1 : 0;
        master.connect(ctx.destination);
        out = ctx.createGain();
        out.gain.value = 0.55;
        out.connect(master);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        buildMusic();
      }
      return true;
    }
    // On a tap or key press: the browser now allows sound, so resume and play.
    function unlock() {
      if (!create() || !soundOn || document.hidden) return;
      if (ctx.state !== "running") {
        resuming = true;
        ctx.resume().then(() => { resuming = false; });
      }
      startMusic();
    }
    // On arrival: try to start straight away. Chrome allows it when the
    // visitor has already clicked something on this site (e.g. the "Pop a
    // cap" link); Safari and the first visit need a tap, which unlock() then
    // handles.
    function tryAutoplay() {
      if (!soundOn || document.hidden || !create()) return;
      if (ctx.state === "running") startMusic();
      else ctx.resume().then(() => { if (soundOn && !document.hidden) startMusic(); }).catch(() => {});
    }
    for (const type of ["pointerdown", "touchend", "click", "keydown"]) addEventListener(type, unlock, { passive: true });
    // Pause everything while the tab is in the background.
    document.addEventListener("visibilitychange", () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (soundOn) ctx.resume();
    });

    // ---- Background music: a warm, cosy lo-fi loop at 70 BPM in E minor.
    // Em9 → Cmaj7 → D6/9 → Bm7, one bar each: a soft boom-bap beat with
    // lazy swung hats, a round sub bass, mellow electric-piano chords and a
    // kalimba tune, all through a low-pass filter for that muffled, cosy
    // sound. The tune is made up fresh from the pentatonic scale (landing on
    // chord tones) and each one plays twice before a new one.
    const STEP = 60 / 70 / 4;  // a sixteenth note
    const SWING = STEP * 0.18;
    const CHORDS = [
      { root: 40, keys: [55, 59, 62, 66] },  // Em9
      { root: 36, keys: [52, 55, 59, 64] },  // Cmaj7
      { root: 38, keys: [54, 57, 59, 64] },  // D6/9
      { root: 35, keys: [54, 57, 62, 66] },  // Bm7
    ];
    const PENTA = [64, 67, 69, 71, 74, 76, 79];  // E minor pentatonic, E4–G5
    const RHYTHMS = [
      [0, 3, 6, 10], [2, 4, 8, 11, 14], [0, 6, 8, 12], [3, 6, 10, 13],
      [0, 4, 7, 10, 12], [0, 2, 6, 11], [4, 6, 8, 14],
    ];
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    let warm = null, echoIn = null, step = 0, nextStep = 0, tune = [], plays = 0;

    function buildMusic() {
      musicOut = ctx.createGain();
      musicOut.gain.value = 0.0001;
      musicOut.connect(master);
      // Everything but the hats goes through this low-pass: the lo-fi warmth.
      warm = ctx.createBiquadFilter();
      warm.type = "lowpass";
      warm.frequency.value = 2200;
      warm.Q.value = 0.5;
      warm.connect(musicOut);
      // A dotted-eighth echo for the kalimba.
      echoIn = ctx.createGain();
      const delay = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
      delay.delayTime.value = STEP * 3;
      fb.gain.value = 0.3;
      lp.type = "lowpass";
      lp.frequency.value = 1800;
      echoIn.connect(delay).connect(lp).connect(fb).connect(delay);
      lp.connect(warm);
    }
    // One note: oscillator, attack, exponential decay.
    function note(t, f, type, level, dur, { attack = 0.006, detune = 0, echo = false, dest = warm } = {}) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(dest);
      if (echo) g.connect(echoIn);
      o.start(t);
      o.stop(t + dur + 0.03);
    }
    // Electric-piano chord: two slightly detuned sines per note.
    function keys(t, notes, level, dur) {
      for (const m of notes) {
        note(t, hz(m), "sine", level, dur, { attack: 0.012, detune: -5 });
        note(t, hz(m), "sine", level * 0.6, dur * 0.8, { attack: 0.012, detune: 6 });
      }
    }
    function bass(t, m, dur) {
      note(t, hz(m), "sine", 0.17, dur, { attack: 0.015 });
      note(t, hz(m) * 2, "triangle", 0.035, dur * 0.7, { attack: 0.015 });  // so phones hear it
    }
    function kalimba(t, m) {
      note(t, hz(m), "sine", 0.1, 0.7, { echo: true });
      note(t, hz(m) * 3, "sine", 0.012, 0.12);
    }
    function kick(t) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.16);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.24, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(warm);
      o.start(t);
      o.stop(t + 0.3);
    }
    function noiseHit(t, freq, q, level, dur, dest = warm) {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise;
      bp.type = "bandpass";
      bp.frequency.value = freq;
      bp.Q.value = q;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp).connect(g).connect(dest);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
    }
    function snare(t) {
      noiseHit(t, 1500, 0.8, 0.09, 0.16);
      note(t, 190, "triangle", 0.04, 0.07);
    }
    // A 4-bar tune: per bar a sparse rhythm, starting on a chord tone, then
    // wandering by small steps through the pentatonic scale.
    function makeTune() {
      return CHORDS.map((ch, bar) => {
        const hits = bar === 3 ? [0, 6] : pick(RHYTHMS);
        const tones = PENTA.filter((m) => ch.keys.some((n) => (m - n) % 12 === 0));
        let i = PENTA.indexOf(tones.length ? pick(tones) : PENTA[2]);
        const line = new Array(16).fill(null);
        hits.forEach((k, j) => {
          if (j > 0) i = Math.max(0, Math.min(PENTA.length - 1, i + pick([-2, -1, -1, 1, 1, 2])));
          line[k] = PENTA[i];
        });
        return line;
      });
    }
    function playStep(t, n) {
      const bar = Math.floor(n / 16) % 4, s = n % 16, ch = CHORDS[bar];
      if (s % 2) t += SWING;  // lazy swing on the off sixteenths
      if (bar === 0 && s === 0) {
        if (!tune.length || plays >= 2) { tune = makeTune(); plays = 0; }
        plays++;
      }
      if (s === 0 || s === 7 || s === 10) kick(t);
      if (s === 4 || s === 12) snare(t);
      if (s % 2 === 0) noiseHit(t, 3800, 1, s % 4 ? 0.016 : 0.009, 0.05, musicOut);  // hats
      if (s === 0) keys(t, ch.keys, 0.038, STEP * 15);
      if (s === 11) keys(t, ch.keys.slice(1), 0.014, STEP * 4);
      if (s === 0) bass(t, ch.root, STEP * 9);
      if (s === 10) bass(t, ch.root + (bar % 2 ? 7 : 12), STEP * 5);
      const m = tune[bar] && tune[bar][s];
      if (m) kalimba(t, m);
    }
    function scheduleMusic() {
      const ahead = ctx.currentTime + 0.5;
      while (nextStep < ahead) {
        playStep(nextStep, step++);
        nextStep += STEP;
      }
    }
    function startMusic() {
      if (musicTimer) return;
      step = 0;
      plays = 2;
      nextStep = ctx.currentTime + 0.1;
      // Fade in gently along an ease-in-out curve, so the music creeps in
      // rather than startling anyone.
      const now = ctx.currentTime, g = musicOut.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(0, now);
      for (let i = 1; i <= 24; i++) {
        const x = i / 24;
        g.linearRampToValueAtTime(MUSIC_VOL * (0.5 - Math.cos(Math.PI * x) / 2) ** 1.5, now + FADE_IN * x);
      }
      scheduleMusic();
      musicTimer = setInterval(scheduleMusic, 120);
    }
    function stopMusic() {
      clearInterval(musicTimer);
      musicTimer = 0;
    }

    // A pitched blip: oscillator through a quick attack and exponential decay.
    function tone(at, f0, f1, dur, gain, type = "sine", attack = 0.012) {
      const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + Math.min(attack, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    // Filtered noise: swishes, shuffles and whooshes. The band sweeps f0 → f1.
    function hiss(at, dur, gain, f0, f1, q = 1.2, swell = 0.3) {
      const t = ctx.currentTime + at, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise;
      bp.type = "bandpass";
      bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t);
      bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + dur * swell);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp).connect(g).connect(out);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.02);
    }
    const ready = () => ctx && soundOn && (ctx.state === "running" || resuming);
    const api = {
      // Light click for buttons and tabs.
      tick(at = 0, soft = false) { tone(at, soft ? 1300 : 1700, soft ? 900 : 1100, 0.035, soft ? 0.06 : 0.12, "triangle"); },
      // Riffled cards while the old deck leaves.
      shuffle(at = 0) { for (let i = 0; i < 7; i++) hiss(at + i * 0.055, 0.07, 0.16, 2600, 1800, 1.5, 0.2); },
      // One card landing on the table.
      deal(at = 0) { hiss(at, 0.13, 0.2, 900, 3200, 1, 0.35); tone(at + 0.1, 220, 150, 0.05, 0.08); },
      // The sparkle bursts popping in / shrinking away.
      pop(at = 0) { tone(at, 280, 950, 0.09, 0.3); tone(at + 0.015, 1900, 2400, 0.04, 0.05, "triangle"); },
      unpop(at = 0) { tone(at, 820, 260, 0.13, 0.16); },
      // Air rushing past as the card flies or spins.
      whoosh(at = 0, dur = 0.6, gain = 0.22, up = true) { hiss(at, dur, gain, up ? 350 : 1800, up ? 1800 : 400, 0.9, 0.55); },
      // The card spinning: one continuous rush of air that starts slow and
      // speeds up. Its pulse (one per half turn, roughly) quickens from ~3 to
      // ~16 a second, its pitch rises and it swells, then it dies away just
      // as the card lands.
      spin(at = 0, dur = 1.15) {
        const t = ctx.currentTime + at, peak = t + dur * 0.72, end = t + dur;
        const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter();
        const pulse = ctx.createGain(), env = ctx.createGain();
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        src.buffer = noise;
        src.loop = true;
        bp.type = "bandpass";
        bp.Q.value = 1.1;
        bp.frequency.setValueAtTime(280, t);
        bp.frequency.exponentialRampToValueAtTime(1700, peak);
        bp.frequency.exponentialRampToValueAtTime(900, end);
        // Tremolo: the pulse gain wobbles around 0.6 by ±0.4.
        pulse.gain.value = 0.6;
        lfo.type = "sine";
        lfo.frequency.setValueAtTime(3, t);
        lfo.frequency.exponentialRampToValueAtTime(16, peak);
        depth.gain.value = 0.4;
        lfo.connect(depth).connect(pulse.gain);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.25);
        env.gain.exponentialRampToValueAtTime(0.26, peak);
        env.gain.exponentialRampToValueAtTime(0.0001, end);
        src.connect(bp).connect(pulse).connect(env).connect(out);
        // A faint hum underneath that rises with the speed.
        const hum = ctx.createOscillator(), hg = ctx.createGain();
        hum.type = "triangle";
        hum.frequency.setValueAtTime(110, t);
        hum.frequency.exponentialRampToValueAtTime(330, peak);
        hg.gain.setValueAtTime(0.0001, t);
        hg.gain.exponentialRampToValueAtTime(0.035, peak);
        hg.gain.exponentialRampToValueAtTime(0.0001, end);
        hum.connect(hg).connect(out);
        for (const n of [src, lfo, hum]) { n.start(t); n.stop(end + 0.05); }
      },
      // Bright arpeggio when the card lands face up.
      // Kept an octave low, in pure sine tones with a soft attack, so it
      // rings warm rather than sharp.
      chime(at = 0) {
        [523.25, 659.25, 784, 1046.5].forEach((f, i) => {
          tone(at + i * 0.08, f, f, 1.5, 0.16, "sine", 0.02);
          tone(at + i * 0.08, f * 2, f * 2, 0.6, 0.03, "sine", 0.02);
        });
      },
      // Tiny, soft glint for the twinkling star.
      twinkle(at = 0) { tone(at, 1568, 1568, 0.45, 0.05, "sine", 0.02); tone(at + 0.06, 2093, 2093, 0.4, 0.03, "sine", 0.02); },
    };
    // Every effect is a no-op until the audio is unlocked (or if reduced
    // motion makes the animations they accompany too short to match).
    for (const k of Object.keys(api)) {
      const fn = api[k];
      api[k] = (...a) => { if (ready()) try { fn(...a); } catch { /* audio is a nicety */ } };
    }
    // Lower the music while a card is being drawn, so the spin and the chime
    // stand out, and bring it back gently afterwards.
    api.duck = (down) => {
      if (!ctx || !musicTimer) return;
      const g = musicOut.gain, now = ctx.currentTime;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
      else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
      g.setTargetAtTime(down ? MUSIC_VOL * 0.15 : MUSIC_VOL, ctx.currentTime, down ? 0.15 : 0.9);
    };
    // Turn everything on or off from the speaker button.
    api.setOn = (on) => {
      soundOn = on;
      try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* storage blocked */ }
      if (!ctx) { if (on) unlock(); return; }
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(on ? 1 : 0, now, 0.08);
      if (on) unlock();
      else { stopMusic(); setTimeout(() => { if (!soundOn) ctx.suspend(); }, 500); }
    };
    // True while sound is on but the browser is still waiting for a tap.
    api.waiting = () => soundOn && !(ctx && ctx.state === "running");
    api.start = tryAutoplay;
    return api;
  })();

  // ------------------------------------------------------------------
  // Data
  // ------------------------------------------------------------------
  function imageUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const m = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
    return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w600` : s;
  }

  function loadCaps() {
    const snap = window.SNAPSHOT;
    if (!snap) return [];
    const header = snap.header.map((c) => c.trim());
    const idx = {};
    for (const [k, name] of Object.entries(COL)) idx[k] = header.indexOf(name);
    return snap.rows
      .map((r) => {
        const cap = {};
        for (const k of Object.keys(COL)) cap[k] = idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "";
        cap.image = imageUrl(cap.image);
        return cap;
      })
      .filter((c) => c.id || c.brand || c.product);
  }

  function loadMessages() {
    const src = window.CAP_MESSAGES;
    const map = {};
    if (!src) return map;
    const col = (name) => src.header.indexOf(name);
    const c = {
      group: col("Group"), tag: col("Tag"), keyword: col("Keyword"),
      message: col("Message"), rmessage: col("Reversed message"),
      answer: col("Answer"), ranswer: col("Reversed answer"),
      yn: col("Yes/No message"), ryn: col("Yes/No reversed message"), spread: col("Spread line"),
    };
    for (const r of src.rows) {
      const get = (k) => (c[k] >= 0 ? String(r[c[k]] ?? "").trim() : "");
      const g = key(get("group"));
      const m = { tag: get("tag") };
      for (const k of Object.keys(c)) if (k !== "group" && k !== "tag") m[k] = get(k);
      m.group = g.includes("product") ? "product" : /colou?r/.test(g) ? "colour" : "symbol";
      // reversed columns fall back to the upright ones if a cell is empty
      m.rmessage ||= m.message; m.ranswer ||= m.answer; m.ryn ||= m.yn;
      map[key(m.tag)] = m;
    }
    return map;
  }

  function loadReadings() {
    const src = window.CAP_READINGS;
    const map = {};
    if (!src) return map;
    const col = (name) => src.header.indexOf(name);
    const c = {
      keyword: col("Keyword"), message: col("Message"), rmessage: col("Reversed message"),
      answer: col("Answer"), ranswer: col("Reversed answer"),
      yn: col("Yes/No message"), ryn: col("Yes/No reversed message"),
    };
    for (const r of src.rows) {
      const id = String(r[col("ID")] ?? "").trim().toUpperCase();
      if (!id) continue;
      const m = {};
      for (const [k, i] of Object.entries(c)) m[k] = i >= 0 ? String(r[i] ?? "").trim() : "";
      map[id] = m;
    }
    return map;
  }

  const caps = loadCaps();
  const MSG = loadMessages();
  const OWN = loadReadings();

  // Card colour from the cap's colours: the first real hue wins, neutrals
  // only when there is no hue; green with yellow/gold gets the lime card.
  const HUE = { blue: "blue", red: "red", pink: "red", purple: "purple", green: "green", yellow: "yellow", gold: "yellow", orange: "orange", brown: "orange", bronze: "orange", beige: "orange" };
  const NEUTRAL = { black: "gray", gray: "gray", grey: "gray", silver: "gray", white: "blue" };
  function cardColor(colours) {
    const c = colours.map(key);
    if (c.includes("green") && (c.includes("yellow") || c.includes("gold"))) return "lime";
    const hue = c.find((x) => HUE[x]);
    if (hue) return HUE[hue];
    const n = c.find((x) => NEUTRAL[x]);
    return n ? NEUTRAL[n] : "blue";
  }

  function read(cap, reversed) {
    const tags = cap.visual.split(",").map((s) => s.trim()).filter(Boolean);
    const symbols = tags.filter((t) => MSG[key(t)]?.group === "symbol");
    const colours = tags.filter((t) => MSG[key(t)]?.group === "colour");
    const product = MSG[key(cap.product)]?.group === "product" ? cap.product : "Unknown";
    const order = [...symbols, ...colours, product].map((t) => MSG[key(t)]).filter(Boolean);
    const main = order[0] || {};
    const ans = (m) => (reversed ? m.ranswer : m.answer);

    const votes = new Map();
    for (const m of order) votes.set(ans(m), (votes.get(ans(m)) || 0) + 1);
    let answer = ans(main), best = 0;
    for (const m of order) if (votes.get(ans(m)) > best) { best = votes.get(ans(m)); answer = ans(m); }
    const voice = order.find((m) => ans(m) === answer) || main;

    // The cap's own reading, if it has one; like the tag messages, a blank
    // reversed cell falls back to the upright one.
    const own = OWN[String(cap.id).toUpperCase()] || {};
    const pickOwn = (up, rev) => (reversed ? own[rev] || own[up] : own[up]) || "";
    const ownAnswer = pickOwn("answer", "ranswer");
    const ownYesNo = pickOwn("yn", "ryn");

    return {
      reversed,
      own: Boolean(own.keyword || own.message || own.answer),
      answer: ownAnswer || answer || "Maybe",
      yesNo: ownYesNo || (ownAnswer ? "" : (reversed ? voice.ryn : voice.yn)) || "",
      keyword: own.keyword || main.keyword || "Mystery",
      message: pickOwn("message", "rmessage") || (reversed ? main.rmessage : main.message) || "",
      energy: colours.length ? MSG[key(colours[0])].spread : "",
      advice: MSG[key(product)]?.spread || "",
      color: cardColor(colours),
    };
  }

  const drawCap = () => caps[Math.floor(Math.random() * caps.length)];

  // ------------------------------------------------------------------
  // Card front (Figma "Capsule tarot card", front side)
  // ------------------------------------------------------------------
  function frontCard(cap, r) {
    const img = el("img", { class: "tfront__cap", src: cap.image || PLACEHOLDER, alt: "" });
    img.addEventListener("error", () => { if (!img.src.endsWith(PLACEHOLDER)) img.src = PLACEHOLDER; }, { once: true });
    const label = [cap.brand, cap.product, cap.country].filter(Boolean).join(", ");
    return el("div", {
      class: `tfront tfront--${r.color}`,
      role: "img",
      "aria-label": `Cap ${cap.id}${label ? ": " + label : ""}${r.reversed ? " (reversed)" : ""}`,
    },
      el("div", { class: "tfront__inner" },
        el("div", { class: "tfront__art", style: `background-image:url("${artUrl(r.color)}")` }, img),
        cap.id ? el("div", { class: "tfront__id", text: cap.id }) : null,
        el("div", { class: "tfront__info" },
          el("div", { class: "tfront__head" }, el("span", { text: cap.product || "Unknown" }), el("i")),
          el("div", { class: "tfront__rows" },
            el("div", { class: "tag-row" }, el("div", { class: "tag-row__k", text: "BRAND" }), el("div", { class: "tag-row__v", text: cap.brand || "—" })),
            el("div", { class: "tag-row" }, el("div", { class: "tag-row__k", text: "COUNTRY" }), el("div", { class: "tag-row__v", text: cap.country || "—" }))))));
  }

  // ------------------------------------------------------------------
  // Page
  // ------------------------------------------------------------------
  const pick = $("#pick");
  const intro = $("#intro");
  const track = $("#deck-track");
  const result = $("#result");
  const reading = $(".reading");
  const slot = $("#result-card");
  const titleEl = $("#result-title");
  const rowsEl = $("#result-rows");
  const againBtn = $("#again");
  const stage = $("#stage");
  const scene = $("#stage-scene");
  const isMobile = () => matchMedia("(max-width: 767px)").matches;

  const cards = Array.from({ length: 5 }, (_, i) =>
    el("button", { class: "tcard", type: "button", style: `--i:${i}`, "aria-label": `Pick card ${i + 1} of 5`, onclick: (e) => draw(e.currentTarget, mode) },
      el("img", { src: "assets/tarot/card-back.png", alt: "", width: 244, height: 364, draggable: "false" })));
  track.replaceChildren(...cards);

  function centreDeck() {
    if (!isMobile()) return;
    const c = cards[2];
    track.scrollLeft = c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2;
    centred = 2;
    tiltDeck();
  }
  // Two modes, picked with the tabs above the deck; the URL hash keeps the
  // choice, so pop-a-cap.html#message opens straight on the random message.
  const GUIDE = {
    yesno: ["Stuck on a decision?", "Think of a question that needs a yes or no. Pick a cap and see what it says."],
    random: ["Every cap is hiding a little note", "Pick a card, and let it tell you something you need to hear."],
  };
  const tabs = Array.from(document.querySelectorAll(".pop-tab"));
  let mode = location.hash === "#message" ? "random" : "yesno";
  function setMode(next, { push = false } = {}) {
    mode = next;
    for (const t of tabs) t.setAttribute("aria-selected", String(t.dataset.mode === mode));
    [$("#guide-title").textContent, $("#guide-text").textContent] = GUIDE[mode];
    if (push) history.replaceState(null, "", mode === "random" ? "#message" : location.pathname + location.search);
  }
  // Speaker button: turns the music and sound effects on or off.
  const soundBtn = $("#sound-toggle");
  const showSound = () => {
    soundBtn.classList.toggle("is-waiting", sfx.waiting());
    soundBtn.setAttribute("aria-pressed", String(soundOn));
    soundBtn.setAttribute("aria-label", soundOn ? "Turn sound off" : "Turn sound on");
    soundBtn.title = soundOn ? "Sound on" : "Sound off";
  };
  sfx.onChange = showSound;
  sfx.start();
  showSound();
  soundBtn.addEventListener("click", () => {
    sfx.setOn(!soundOn);
    showSound();
    sfx.tick();
  });

  // Switching tabs: the old cards fall away and the old guide text lifts
  // off, then the new text rises into place and a fresh deck is dealt in.
  const copy = $(".tarot-copy");
  const replay = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
  copy.addEventListener("animationend", (e) => { if (e.target === copy.lastElementChild) copy.classList.remove("is-swapping"); });
  for (const t of tabs) t.addEventListener("click", async () => {
    if (busy || t.dataset.mode === mode) return;
    busy = true;
    const next = t.dataset.mode;
    for (const x of tabs) x.setAttribute("aria-selected", String(x === t));
    sfx.tick();
    if (!reducedMotion.matches) {
      sfx.shuffle(0.04);
      sfx.unpop(0.05);
      copy.classList.remove("is-swapping");
      copy.classList.add("is-leaving");
      for (const c of cards) c.classList.remove("is-dealing"), c.classList.add("is-leaving");
      for (const b of bursts) b.classList.remove("is-popping"), b.classList.add("is-hiding");
      await wait(620);
    }
    setMode(next, { push: true });
    copy.classList.remove("is-leaving");
    replay(copy, "is-swapping");
    centreDeck();
    popBursts();
    dealSounds(0.11, 0.42);
    track.classList.add("is-reshuffling");
    for (const c of cards) {
      c.classList.remove("is-leaving");
      replay(c, "is-dealing");
      c.addEventListener("animationend", () => {
        c.classList.remove("is-dealing");
        if (!track.querySelector(".is-dealing")) track.classList.remove("is-reshuffling");
      }, { once: true });
    }
    busy = false;
  });
  setMode(mode);

  // On phones the card in the middle of the carousel stands upright and the
  // others lean away from it, more the further out they are (6° a card, up
  // to 12°), and sit a little lower, following the scroll as it moves.
  // On wider screens the fixed fan from the stylesheet applies.
  let tiltFrame = 0, centred = 2, swiped = false;
  function tiltDeck() {
    tiltFrame = 0;
    const fromSwipe = swiped;
    swiped = false;
    // Nothing to do while the deck is hidden (e.g. on the result screen,
    // where the phone's address bar resizing the page would otherwise fire).
    if (!track.offsetWidth) return;
    if (!isMobile()) {
      for (const c of cards) c.style.removeProperty("--r"), c.style.removeProperty("--y");
      return;
    }
    const mid = track.getBoundingClientRect().left + track.clientWidth / 2;
    cards.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const d = Math.max(-2, Math.min(2, (r.left + r.width / 2 - mid) / (c.offsetWidth + 24)));
      c.style.setProperty("--r", `${(d * 6).toFixed(2)}deg`);
      c.style.setProperty("--y", `${(d * d * 8).toFixed(1)}px`);
      // A soft click each time a new card swipes into the middle.
      if (Math.abs(d) < 0.5 && i !== centred) {
        centred = i;
        if (fromSwipe) sfx.tick(0, true);
      }
    });
  }
  const queueTilt = () => { if (!tiltFrame) tiltFrame = requestAnimationFrame(tiltDeck); };
  track.addEventListener("scroll", () => { swiped = true; queueTilt(); }, { passive: true });
  addEventListener("resize", queueTilt);

  function lockScroll() {
    if (document.body.classList.contains("is-locked")) return;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    if (gap > 0) document.body.style.paddingRight = gap + "px";
    document.body.classList.add("is-locked");
  }
  function unlockScroll() {
    if (document.querySelector(".overlay.is-open") || !stage.hidden) return;
    document.body.classList.remove("is-locked");
    document.body.style.paddingRight = "";
  }

  function preload(srcs) {
    const all = Promise.all(srcs.map((src) => new Promise((done) => {
      const i = new Image();
      i.onload = i.onerror = done;
      i.src = src;
    })));
    return Promise.race([all, wait(1500)]);
  }

  function fillResult(r, mode) {
    const row = (label, text) => text ? el("div", { class: "reading__row" }, [el("b", { text: label + ": " }), text]) : null;
    const fill = (lead, rows) => {
      const box = rows.filter(Boolean);
      rowsEl.replaceChildren(...[
        lead ? el("p", { class: "reading__lead", text: lead }) : null,
        box.length ? el("div", { class: "reading__box" }, box) : null,
      ].filter(Boolean));
    };
    const card = r.reversed ? `${r.keyword} (reversed)` : r.keyword;
    if (mode === "yesno") {
      titleEl.textContent = `✦ ${r.answer.toUpperCase()} ✦`;
      fill(r.yesNo, [row("Card", card), row("Energy", r.energy), row("Advice", r.advice)]);
      againBtn.textContent = "Ask another question";
    } else {
      titleEl.textContent = r.reversed ? `${r.keyword} card (reversed)` : `${r.keyword} card`;
      fill(r.message, [row("Energy", r.energy), row("Advice", r.advice)]);
      againBtn.textContent = "Go back";
    }
  }

  function showResultPage() {
    pick.hidden = true;
    result.hidden = false;
    window.scrollTo(0, 0);
  }

  // Four-point star for the glint on the revealed card.
  function glint() {
    const span = el("span", { class: "glint" });
    span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 0C12.9 7.6 16.4 11.1 24 12 16.4 12.9 12.9 16.4 12 24 11.1 16.4 7.6 12.9 0 12 7.6 11.1 11.1 7.6 12 0Z"/></svg>';
    return span;
  }

  let busy = false;

  async function draw(card, mode) {
    if (busy || !caps.length) return;
    busy = true;
    const cap = drawCap();
    const r = read(cap, Math.random() < REVERSED_CHANCE);
    const front = frontCard(cap, r);
    fillResult(r, mode);
    reading.classList.remove("is-in", "is-out");
    await preload([artUrl(r.color), cap.image || PLACEHOLDER]);

    if (reducedMotion.matches) {
      if (r.reversed) front.classList.add("is-reversed");
      slot.replaceChildren(front);
      showResultPage();
      requestAnimationFrame(() => reading.classList.add("is-in"));
      titleEl.focus({ preventScroll: true });
      busy = false;
      return;
    }

    // 1. The picked card leaves the deck for the centre of a dark stage.
    const rect = card.getBoundingClientRect();
    const angle = parseFloat(getComputedStyle(card).getPropertyValue("--r")) || 0;
    const vx = innerWidth / 2, vy = innerHeight / 2;
    const S = Math.min(1.25, (innerHeight * 0.6) / 360, (innerWidth * 0.62) / 240);
    const ring = el("div", { class: "fly__ring" });
    const flip = el("div", { class: "fly__flip" },
      el("div", { class: "fly__face fly__face--back" }, el("img", { src: "assets/tarot/card-back.png", alt: "" })),
      el("div", { class: "fly__face fly__face--front" }, front));
    const fly = el("div", { class: "fly" }, flip, el("div", { class: "fly__orbit" }, ring), el("div", { class: "fly__glints" }, glint()));
    scene.replaceChildren(fly);

    pick.classList.add("is-picking");
    for (const c of cards) c.classList.add(c === card ? "is-picked" : "is-dropping");
    stage.hidden = false;
    lockScroll();
    sfx.tick();
    sfx.duck(true);
    sfx.whoosh(0, 0.65, 0.22);
    requestAnimationFrame(() => stage.classList.add("is-dark"));

    const from = `translate(${rect.left + rect.width / 2 - vx}px, ${rect.top + rect.height / 2 - vy}px) rotate(${angle}deg) scale(1)`;
    const atCentre = `translate(0px, 0px) rotate(0deg) scale(${S})`;
    await fly.animate([
      { transform: from },
      { transform: `translate(0px, -14px) rotate(${-angle * 0.3}deg) scale(${S * 1.06})`, offset: 0.7 },
      { transform: atCentre },
    ], { duration: 650, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)", fill: "forwards" }).finished;

    // 2. It spins inside the glowing ring and lands face up over a sunburst.
    const spin = flip.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(540deg)" }],
      { duration: 1150, easing: "cubic-bezier(0.5, 0, 0.2, 1)", fill: "forwards" });
    ring.animate([
      { opacity: 0, transform: "rotate(0deg) scale(0.7)" },
      { opacity: 1, transform: "rotate(-200deg) scale(1)", offset: 0.2 },
      { opacity: 1, offset: 0.75 },
      { opacity: 0, transform: "rotate(-1000deg) scale(1.08)" },
    ], { duration: 1300, easing: "cubic-bezier(0.4, 0, 0.3, 1)", fill: "forwards" });
    fly.animate([
      { transform: atCentre },
      { transform: `translate(0px, -18px) rotate(0deg) scale(${S * 1.04})`, offset: 0.5 },
      { transform: atCentre },
    ], { duration: 1150, easing: "ease-in-out", fill: "forwards" });
    setTimeout(() => stage.classList.add("is-burst"), 650);
    sfx.spin(0, 1.15);
    await spin.finished;
    sfx.chime();
    [0.2, 0.85, 1.4].forEach((t) => sfx.twinkle(t + 0.05));

    front.classList.add("is-shining");
    fly.classList.add("is-glossy");
    if (r.reversed) setTimeout(() => front.classList.add("is-reversed"), 350);
    await wait(r.reversed ? 2100 : 1950);  // two gloss passes

    // 3. The card settles into its place in the result layout.
    showResultPage();
    slot.classList.add("is-waiting");
    const t = slot.getBoundingClientRect();
    const to = `translate(${t.left + t.width / 2 - vx}px, ${t.top + t.height / 2 - vy}px) rotate(0deg) scale(1)`;
    stage.classList.add("is-leaving");
    sfx.whoosh(0, 0.55, 0.12, false);
    sfx.duck(false);
    await fly.animate([{ transform: atCentre }, { transform: to }],
      { duration: 600, easing: "cubic-bezier(0.5, 0, 0.2, 1)", fill: "forwards" }).finished;

    front.classList.remove("is-shining");
    slot.replaceChildren(front);
    slot.classList.remove("is-waiting");
    stage.hidden = true;
    stage.classList.remove("is-dark", "is-burst", "is-leaving");
    scene.replaceChildren();
    unlockScroll();
    reading.classList.add("is-in");
    titleEl.focus({ preventScroll: true });
    busy = false;
  }

  // The intro floats in and the cards are dealt from below, one after
  // another: on arriving at the page and on coming back from a result.
  const bursts = Array.from(document.querySelectorAll(".deck__burst"));
  for (const b of bursts) b.addEventListener("animationend", () => b.classList.remove("is-popping"));
  function popBursts() {
    for (const b of bursts) {
      b.classList.remove("is-hiding", "is-popping");
      void b.offsetWidth;
      b.classList.add("is-popping");
    }
  }

  // Sounds for a deck being dealt: one per card on the deal's stagger, then
  // the two bursts popping.
  function dealSounds(step, popAt) {
    if (reducedMotion.matches) return;
    for (let i = 0; i < cards.length; i++) sfx.deal(i * step + 0.06);
    sfx.pop(popAt);
    sfx.pop(popAt + 0.1);
  }

  function dealIn() {
    dealSounds(0.07, 0.38);
    popBursts();
    intro.classList.add("is-entering");
    intro.addEventListener("animationend", () => intro.classList.remove("is-entering"), { once: true });
    for (const c of cards) {
      c.classList.remove("is-picked", "is-dropping");
      c.classList.add("is-dealing");
      c.addEventListener("animationend", () => c.classList.remove("is-dealing"), { once: true });
    }
  }

  async function backToDeck() {
    if (busy) return;
    busy = true;
    sfx.tick();
    reading.classList.add("is-out");
    await wait(reducedMotion.matches ? 0 : 200);
    result.hidden = true;
    reading.classList.remove("is-in", "is-out");
    pick.classList.remove("is-picking");
    pick.hidden = false;
    window.scrollTo(0, 0);
    centreDeck();
    dealIn();
    cards[2].focus({ preventScroll: true });
    busy = false;
  }

  againBtn.addEventListener("click", backToDeck);

  // ------------------------------------------------------------------
  // Nav, mobile menu, footer (same behaviour as the home page)
  // ------------------------------------------------------------------
  const CLOSE_MS = 220;
  const menu = $("#menu");
  let lastFocus = null;
  function openMenu() {
    lastFocus = document.activeElement;
    clearTimeout(menu._hideTimer);
    menu.classList.remove("is-closing");
    menu.hidden = false;
    menu.classList.add("is-open");
    lockScroll();
    menu.querySelector("[data-close]").focus({ preventScroll: true });
  }
  function closeMenu() {
    if (!menu.classList.contains("is-open")) return;
    menu.classList.remove("is-open");
    menu.classList.add("is-closing");
    menu._hideTimer = setTimeout(() => {
      menu.hidden = true;
      menu.classList.remove("is-closing");
      unlockScroll();
    }, reducedMotion.matches ? 0 : CLOSE_MS);
    lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
  }
  $("#menu-open").addEventListener("click", openMenu);
  menu.addEventListener("click", (e) => {
    if (e.target === menu || e.target.closest("[data-close]") || e.target.closest("a")) closeMenu();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

  for (const id of ["nav-analytics", "menu-analytics"]) $("#" + id).href = CFG.nav.analytics;
  for (const id of ["nav-story", "menu-story"]) $("#" + id).href = CFG.nav.myStory;
  for (const id of ["nav-contact", "menu-contact"]) $("#" + id).href = CFG.nav.contact;
  const email = $("#c-email");
  email.href = `mailto:${CFG.contact.email}`;
  email.textContent = CFG.contact.email;
  $("#c-linkedin").href = CFG.contact.linkedin;
  $("#c-behance").href = CFG.contact.behance;
  $("#footer-text").textContent = CFG.footerText;

  document.addEventListener("touchstart", () => {}, { passive: true });

  // Start screen: visitors choose a mode first, so both are clearly on offer.
  // A link straight to the random message (#message) skips it.
  const start = $("#start");
  function showDeck() {
    start.hidden = true;
    pick.hidden = false;
    centreDeck();
    dealIn();
  }
  if (location.hash === "#message") showDeck();
  else {
    pick.hidden = true;
    start.hidden = false;
    start.classList.add("is-entering");
    setTimeout(() => start.classList.remove("is-entering"), 1000);
  }
  for (const option of start.querySelectorAll(".pop-option")) {
    option.addEventListener("click", async () => {
      if (busy) return;
      busy = true;
      sfx.tick();
      sfx.pop(0.08);
      option.classList.add("is-chosen");
      option.parentElement.classList.add("has-choice");
      setMode(option.dataset.mode, { push: true });
      if (!reducedMotion.matches) {
        await wait(520);
        start.classList.remove("is-entering");
        start.classList.add("is-leaving");
        await wait(320);
      }
      start.classList.remove("is-leaving");
      option.classList.remove("is-chosen");
      option.parentElement.classList.remove("has-choice");
      window.scrollTo(0, 0);
      showDeck();
      busy = false;
    });
  }
  // Warm the cache so the reveal never waits on the card art.
  const warm = () => preload([...COLORS.map(artUrl), PLACEHOLDER]);
  "requestIdleCallback" in window ? requestIdleCallback(warm) : setTimeout(warm, 1000);

  // For testing in the console: tarotRead("BE0001") → the reading for that cap.
  window.tarotRead = (id, reversed = false) => {
    const cap = caps.find((c) => c.id === id);
    return cap && read(cap, reversed);
  };
})();
