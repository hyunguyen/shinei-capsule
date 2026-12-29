// Create a cap.
// The cap is one SVG in a 160 × 160 box, built from the Figma "Cap" component:
// crown + crimp shading, then the top face (cap colour, inner ring, accents, curved text, icon)
// under the metal lighting layers. Colours come from the HUI DLS palette.
// Cap colours are a fixed list (as in Figma). Detail colours (inner ring, icon, text, accents) come
// from the whole palette, steps 05–90, and must sit at least 20 palette steps away from the cap colour.
(() => {
  "use strict";
  const D = window.CAP_DATA;
  const CFG = window.CONFIG;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ------------------------------------------------------------------
  // Palette
  // ------------------------------------------------------------------
  const HUES = ["gray", "indigo", "blue", "purple", "green", "lime", "yellow", "orange", "red"];
  const HUE_NAMES = { gray: "Gray", indigo: "Indigo", blue: "Blue", purple: "Purple", red: "Red", orange: "Orange", yellow: "Yellow", lime: "Lime", green: "Green" };
  const CAP_COLOURS = HUES.flatMap((h) => (h === "gray" ? [5, 10, 20, 30, 50] : [10, 20, 30, 40, 50]).map((st) => `${h}/${st}`));
  const DETAIL_STEPS = D.steps.filter((st) => st >= 5);
  const DETAIL_COLOURS = HUES.flatMap((h) => DETAIL_STEPS.map((st) => `${h}/${st}`));
  const MIN_GAP = 20;

  const stepOf = (c) => +c.split("/")[1];
  const hueOf = (c) => c.split("/")[0];
  const hex = (c) => D.palette[hueOf(c)][stepOf(c)];
  const colourName = (c) => `${HUE_NAMES[hueOf(c)]} ${String(stepOf(c)).padStart(2, "0")}`;
  const allowed = (c, cap = state.cap) => Math.abs(stepOf(c) - stepOf(cap)) >= MIN_GAP;
  // The closest allowed colour: the nearest shade of the same hue first, then of any hue.
  function nearestAllowed(c) {
    if (allowed(c)) return c;
    const score = (o) => (hueOf(o) === hueOf(c) ? 0 : 1000) + Math.abs(stepOf(o) - stepOf(c));
    return DETAIL_COLOURS.filter((o) => allowed(o)).sort((a, b) => score(a) - score(b))[0];
  }

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  const FONTS = {
    Inter: { family: "Inter", weight: 700, css: "Inter:wght@700" },
    "Baloo 2": { family: "'Baloo 2'", weight: 700, css: "Baloo+2:wght@700" },
    Lora: { family: "Lora", weight: 700, css: "Lora:wght@700" },
    Oswald: { family: "Oswald", weight: 600, css: "Oswald:wght@600" },
    Pacifico: { family: "Pacifico", weight: 400, css: "Pacifico" },
  };
  const ICON_DATA = window.CAP_ICONS;
  const ICONS = Object.keys(ICON_DATA);
  const ICONS_SHOWN = 10;
  const RINGS = ["None", "Single", "Double", "Dotted", "Zigzag", "Band"];
  const ACCENTS = ["None", "Side stars", "Side dots", "Year"];
  const TEXT_TYPES = [["none", "None"], ["both", "Top & Bottom"], ["top", "Top"], ["bottom", "Bottom"]];
  const FONT_SIZE = { min: 9, max: 15, base: 12 };
  // Icon size, in % of the default 50-unit icon. With text or side accents around it the icon
  // stops at 120% (clear of both); with neither it can grow to 160%, just inside the inner ring.
  const ICON_SIZE = { min: 70, base: 100, step: 10, max: 120, maxFree: 160 };
  const iconMax = () => (state.text.type === "none" && state.accents.type === "None" ? ICON_SIZE.maxFree : ICON_SIZE.max);
  const LAYERS = [["ring", "Inner ring color"], ["icon", "Icon color"], ["text", "Text color"], ["accents", "Accents color"]];

  const state = {
    tab: "color",
    cap: "gray/10",
    shared: true,
    sharedColor: "gray/60",
    icon: { name: "face-kiss", style: "Fill", color: "gray/90", size: ICON_SIZE.base },
    text: { font: "Inter", size: FONT_SIZE.base, type: "both", top: "SHINEI", bottom: "CAPSULE", color: "gray/60" },
    ring: { type: "Double", color: "gray/60" },
    accents: { type: "Side stars", color: "gray/60" },
    iconQuery: "",
    iconsOpen: false,
  };
  const colourOf = (layer) => (state.shared ? state.sharedColor : state[layer].color);

  // ------------------------------------------------------------------
  // Cap SVG
  // ------------------------------------------------------------------
  const C = 80;
  function ringShapes(type, fill) {
    if (type === "None") return "";
    if (type === "Dotted") {
      const n = D.rings.Dotted.dots, out = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        out.push(`<circle cx="${(C + 60.5 * Math.cos(a)).toFixed(2)}" cy="${(C + 60.5 * Math.sin(a)).toFixed(2)}" r="1"/>`);
      }
      return `<g fill="${fill}">${out.join("")}</g>`;
    }
    const r = D.rings[type];
    return `<path transform="translate(18.5 18.5)" d="${r.d}" fill="${fill}"${r.ev ? ' fill-rule="evenodd"' : ""}/>`;
  }
  function accentShapes(type, fill) {
    if (type === "None") return "";
    const a = D.accents[type];
    if (a.texts) {
      return `<g transform="translate(30 30)" fill="${fill}" font-family="Inter" font-weight="700">` +
        a.texts.map((t) => `<text x="${t.x + t.w / 2}" y="${t.y + t.h * 0.78}" font-size="${t.size}" letter-spacing="0.5" text-anchor="middle">${esc(t.c)}</text>`).join("") + "</g>";
    }
    return `<path transform="translate(${30 + a.x} ${30 + a.y})" d="${a.d}" fill="${fill}"${a.ev ? ' fill-rule="evenodd"' : ""}/>`;
  }
  function iconShapes(name, style, fill, box = { x: 55, y: 55, size: 50 }) {
    const paths = ICON_DATA[name][style === "Outline" ? "O" : "F"];
    const k = box.size / 48;
    return `<g transform="translate(${box.x} ${box.y}) scale(${k})" fill="${fill}">` +
      paths.map(([d, ev]) => `<path d="${d}"${ev ? ' fill-rule="evenodd"' : ""}/>`).join("") + "</g>";
  }
  // Curved text sits inside the r = 50 circle, as in Figma: the top line hangs from it
  // (cap height inward), the bottom line stands on it. Both are centred on their arc.
  const R_TEXT = 50;
  const arc = (r, sweep) => `M${80 - r} 80 A${r} ${r} 0 0 ${sweep} ${80 + r} 80`;
  // Each line runs on a whole circle, centred at the top (top line) or the bottom (bottom line).
  // With both lines, each one only shows on its half of the cap: the rest is clipped away like
  // overflow: hidden. A single line shows round the whole circle, its ends meeting opposite.
  const ringPath = (top, r) => top
    ? `M80 ${80 + r} A${r} ${r} 0 0 1 80 ${80 - r} A${r} ${r} 0 0 1 80 ${80 + r}`
    : `M80 ${80 - r} A${r} ${r} 0 0 0 80 ${80 + r} A${r} ${r} 0 0 0 80 ${80 - r}`;
  function textShapes(t, fill, ids = "tp") {
    if (t.type === "none") return "";
    const f = FONTS[t.font];
    const ls = t.size * 0.41;
    const attrs = `font-family="${f.family}" font-weight="${f.weight}" font-size="${t.size}" letter-spacing="${ls.toFixed(2)}" fill="${fill}"`;
    const line = (top, txt, half) => {
      if (!txt) return "";
      const r = top ? R_TEXT - t.size * 0.73 : R_TEXT; // the top line hangs from the circle, the bottom one stands on it
      const id = `${ids}-${top ? "top" : "bot"}`;
      // letter-spacing adds space after the last glyph, so shift by half of it to stay centred
      const text = `<text class="cap-text" data-max="${(2 * Math.PI * r * 0.97).toFixed(2)}" ${attrs}><textPath href="#${id}" startOffset="${(Math.PI * r + ls / 2).toFixed(2)}" text-anchor="middle">${esc(txt)}</textPath></text>`;
      const clip = half ? `<clipPath id="${id}-half"><rect x="0" y="${top ? 0 : 80}" width="160" height="80"/></clipPath>` : "";
      return `<path id="${id}" d="${ringPath(top, r)}" fill="none"/>${clip}${half ? `<g clip-path="url(#${id}-half)">${text}</g>` : text}`;
    };
    if (t.type === "top") return line(true, t.top, false);
    if (t.type === "bottom") return line(false, t.bottom, false);
    return line(true, t.top, true) + line(false, t.bottom, true);
  }

  // "Metal shading": Figma's angular gradient, drawn as thin wedges. It starts at the bottom
  // of the cap and runs clockwise, with two soft white highlights.
  const METAL_STOPS = [[0, 0], [0.0484, 0], [0.1538, 0.4], [0.2491, 0], [0.5474, 0], [0.6478, 0.4], [0.7482, 0], [1, 0]];
  // Smooth version: the same angular gradient painted once on a canvas (conic gradient), used as an
  // image. The wedges below are only the fallback for browsers without createConicGradient.
  const METAL_IMG = (() => {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 576;
      const g = c.getContext("2d");
      if (!g.createConicGradient) return "";
      const grad = g.createConicGradient(Math.PI / 2, 288, 288); // starts at the bottom, runs clockwise
      for (const [t, a] of METAL_STOPS) grad.addColorStop(t, `rgba(255,255,255,${a})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 576, 576);
      return c.toDataURL("image/png");
    } catch (_) { return ""; }
  })();
  const METAL = (() => {
    const n = 240, out = [];
    const alphaAt = (t) => {
      for (let i = 1; i < METAL_STOPS.length; i++) {
        const [t0, a0] = METAL_STOPS[i - 1], [t1, a1] = METAL_STOPS[i];
        if (t <= t1) return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0 || 1);
      }
      return 0;
    };
    const pt = (t) => { const a = Math.PI / 2 + t * Math.PI * 2; return `${(80 + 110 * Math.cos(a)).toFixed(2)} ${(80 + 110 * Math.sin(a)).toFixed(2)}`; };
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1.25) / n, a = alphaAt((i + 0.5) / n);
      if (a > 0.002) out.push(`<path d="M80 80L${pt(t0)}L${pt(t1)}Z" fill-opacity="${a.toFixed(3)}"/>`);
    }
    return out.join("");
  })();

  // Without an inner ring (Figma "Cap content / Has inner ring=False") the accents, text and icon
  // grow from their 100-unit box to 124 units, and the text goes from 12 to 14 at that scale.
  const NO_RING = { scale: 1.24, text: 14 / 12 };
  const textSize = () => (state.ring.type === "None" ? (state.text.size * NO_RING.text) / NO_RING.scale : state.text.size);

  function capSVG() {
    const cap = hex(state.cap);
    const s = state;
    return `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
<defs>
  <clipPath id="clip-crown"><path d="${D.crown}"/></clipPath>
  <clipPath id="clip-top"><circle cx="80" cy="80" r="72"/></clipPath>
  <radialGradient id="g-crown" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="80"><stop offset="0.8969" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="g-rim" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="80"><stop offset="0.8938" stop-opacity="0.7"/><stop offset="1" stop-opacity="0"/></radialGradient>
  <linearGradient id="g-shade" gradientUnits="userSpaceOnUse" x1="80" y1="0" x2="80" y2="160"><stop offset="0" stop-opacity="0.2"/><stop offset="1"/></linearGradient>
  <radialGradient id="g-top-dark1" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="72"><stop offset="0.7257" stop-opacity="0"/><stop offset="1" stop-opacity="0.1"/></radialGradient>
  <radialGradient id="g-top-dark2" gradientUnits="userSpaceOnUse" cx="80" cy="67" r="85"><stop offset="0.8412" stop-opacity="0"/><stop offset="1" stop-opacity="0.7"/></radialGradient>
  <radialGradient id="g-top-light1" gradientUnits="userSpaceOnUse" cx="80" cy="86.5" r="78.5"><stop offset="0.8412" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0.7"/></radialGradient>
  <radialGradient id="g-top-light2" gradientUnits="userSpaceOnUse" cx="80" cy="86.5" r="78.5"><stop offset="0.9299" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></radialGradient>
  <pattern id="p-noise" patternUnits="userSpaceOnUse" width="44" height="44"><image href="assets/cap-noise.png?v=2" width="44" height="44"/></pattern>
</defs>
<g clip-path="url(#clip-crown)">
  <rect width="160" height="160" fill="${cap}"/>
  <path d="${D.pleats[0]}" fill-rule="evenodd" fill="url(#g-crown)" style="mix-blend-mode:overlay"/>
  <rect width="160" height="160" fill="url(#g-rim)" style="mix-blend-mode:overlay"/>
  <rect width="160" height="160" fill="url(#g-shade)" opacity="0.2"/>
</g>
<g clip-path="url(#clip-top)">
  <rect x="8" y="8" width="144" height="144" fill="${cap}"/>
  ${ringShapes(s.ring.type, hex(colourOf("ring")))}
  <g${s.ring.type === "None" ? ` transform="translate(80 80) scale(${NO_RING.scale}) translate(-80 -80)"` : ""}>
  ${accentShapes(s.accents.type, hex(colourOf("accents")))}
  ${textShapes(s.ring.type === "None" ? { ...s.text, size: textSize() } : s.text, hex(colourOf("text")))}
  ${(() => { const w = 50 * s.icon.size / 100; return iconShapes(s.icon.name, s.icon.style, hex(colourOf("icon")), { x: 80 - w / 2, y: 80 - w / 2, size: w }); })()}
  </g>
  <g style="mix-blend-mode:overlay"><rect x="8" y="8" width="144" height="144" fill="url(#g-top-dark1)"/><rect x="8" y="8" width="144" height="144" fill="url(#g-top-dark2)"/></g>
  <g style="mix-blend-mode:overlay"><rect x="8" y="8" width="144" height="144" fill="url(#g-top-light1)"/><rect x="8" y="8" width="144" height="144" fill="url(#g-top-light2)"/></g>
  ${METAL_IMG ? `<image href="${METAL_IMG}" x="8" y="8" width="144" height="144" style="mix-blend-mode:overlay"/>` : `<g style="mix-blend-mode:overlay" fill="#fff">${METAL}</g>`}
</g>
<rect width="160" height="160" clip-path="url(#clip-crown)" fill="url(#p-noise)" style="mix-blend-mode:overlay"/>
</svg>`;
  }

  // Text keeps its size. A line longer than its whole circle loses letters at both ends (it is
  // centred), so it never wraps onto itself; with two lines the half-cap clip hides the rest.
  function clipText(svg) {
    for (const t of svg.querySelectorAll(".cap-text")) {
      const max = +t.dataset.max;
      const tp = t.firstElementChild;
      let str = tp.textContent;
      for (let i = 0; str.length > 1 && t.getComputedTextLength() > max && i < 200; i++) {
        str = i % 2 ? str.slice(1) : str.slice(0, -1);
        tp.textContent = str;
      }
    }
  }

  const capEl = $("#cap");
  function renderCap() {
    capEl.innerHTML = capSVG();
    clipText(capEl.firstElementChild);
    document.dispatchEvent(new Event("cap-change"));
  }

  // ------------------------------------------------------------------
  // Drawer: tabs
  // ------------------------------------------------------------------
  const svg20 = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  const svg24 = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  const ICON = {
    check: "M16.3 4.8a.9.9 0 0 1 0 1.3l-8 8a.9.9 0 0 1-1.3 0l-3.3-3.3a.9.9 0 1 1 1.3-1.3l2.6 2.7 7.4-7.4a.9.9 0 0 1 1.3 0Z",
    color: "M10 .83c4.92 0 9.13 3.63 9.16 8.2v.28c-.15 2.88-2.55 5.18-5.46 5.18h-1.68a.54.54 0 0 0-.54.54v.02c0 .19.05.28.12.35l.04.04c.33.37.57.9.57 1.49 0 1.22-.95 2.24-2.21 2.24A9.18 9.18 0 0 1 .83 10 9.18 9.18 0 0 1 10 .83Zm0 1.67A7.52 7.52 0 0 0 2.5 10c0 4.12 3.38 7.5 7.5 7.5.29 0 .54-.23.54-.57a.6.6 0 0 0-.15-.39 1.9 1.9 0 0 1-.58-1.49 2.2 2.2 0 0 1 2.22-2.22h1.66c2.08 0 3.8-1.71 3.8-3.79l-.01-.32C17.27 5.37 14.05 2.5 10 2.5ZM5.42 9.17a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm9.16-1.67a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM7.08 5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4.17-.83a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Z",
    ring: "M10 .83a9.17 9.17 0 1 1 0 18.34A9.17 9.17 0 0 1 10 .83Zm0 1.67a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z",
    text: "M16.67 2.5c.46 0 .83.37.83.83v2.5a.83.83 0 0 1-1.67 0V4.17h-5v11.66h1.67a.83.83 0 0 1 0 1.67h-5a.83.83 0 0 1 0-1.67h1.67V4.17h-5v1.66a.83.83 0 0 1-1.67 0v-2.5l.01-.08A.83.83 0 0 1 3.33 2.5h13.34Z",
    icon: "M10 .83c.32 0 .61.18.75.47l2.38 4.82 5.32.78a.83.83 0 0 1 .46 1.42l-3.85 3.75.91 5.3.01.12a.83.83 0 0 1-1.21.76L10 15.75l-4.76 2.5a.83.83 0 0 1-1.21-.88l.91-5.3L1.09 8.32a.83.83 0 0 1 .46-1.42l5.32-.78L9.25 1.3l.06-.1A.83.83 0 0 1 10 .83Zm-1.83 6.42a.83.83 0 0 1-.63.46l-4.08.6 2.96 2.88c.2.19.29.47.24.74l-.7 4.07 3.66-1.93.09-.04a.83.83 0 0 1 .68.04l3.66 1.93-.7-4.07a.83.83 0 0 1 .24-.74l2.96-2.88-4.09-.6a.83.83 0 0 1-.63-.46L10 3.55 8.17 7.25Z",
    accents: "M10.1.84c.2.01.4.08.57.19l.08.06.08.06c.15.14.27.31.34.5l.03.1 1.32 5.12c.04.14.11.27.22.38.1.1.24.18.38.22l5.11 1.32.1.03c.19.07.36.19.5.34l.06.08.06.08a1.25 1.25 0 0 1-.72 1.88l-5.11 1.32a.83.83 0 0 0-.6.6l-1.32 5.12A1.25 1.25 0 0 1 10 19.17a1.25 1.25 0 0 1-1.2-.92L7.47 13.12a.83.83 0 0 0-.6-.6L1.76 11.2l-.02-.01-.1-.03a1.25 1.25 0 0 1-.8-1.07L.83 10l.01-.1c.02-.24.1-.46.25-.65l.06-.08c.16-.18.37-.3.6-.37l5.13-1.33.1-.03a.83.83 0 0 0 .5-.57l1.32-5.11A1.25 1.25 0 0 1 10 .83l.1.01ZM3.33 13.33c.43 0 .79.33.83.75v.09h.09c.42.04.74.4.74.83 0 .46-.37.83-.83.83a.83.83 0 1 1-1.67 0 .83.83 0 0 1 0-1.66c0-.46.38-.84.84-.84Zm5.76-6.04a2.6 2.6 0 0 1-1.8 1.8L3.75 10l3.54.91a2.6 2.6 0 0 1 1.8 1.8L10 16.25l.91-3.54a2.6 2.6 0 0 1 1.8-1.8L16.25 10l-3.54-.91a2.6 2.6 0 0 1-1.8-1.8L10 3.75l-.91 3.54Zm7.58-5.62c.46 0 .83.37.83.83v.83h.83a.83.83 0 0 1 0 1.67h-.83v.83a.83.83 0 0 1-1.67 0V5h-.83a.83.83 0 0 1 0-1.67h.83V2.5c0-.46.38-.83.84-.83Z",
    chevron: "M17.29 8.29a1 1 0 0 1 1.42 1.42l-6 6a1 1 0 0 1-1.42 0l-6-6a1 1 0 0 1 1.42-1.42L12 13.59l5.29-5.3Z",
    chevron20: "M14.41 6.91a.83.83 0 0 1 1.18 1.18l-5 5a.83.83 0 0 1-1.18 0l-5-5a.83.83 0 0 1 1.18-1.18L10 11.32l4.41-4.41Z",
    search: "M9.17 1.67a7.5 7.5 0 0 1 5.86 12.18l3.06 3.06a.83.83 0 0 1-1.18 1.18l-3.06-3.06A7.5 7.5 0 1 1 9.17 1.67Zm0 1.66a5.83 5.83 0 1 0 0 11.67 5.83 5.83 0 0 0 0-11.67Z",
    remove: "M17.29 5.29a1 1 0 0 1 1.42 1.42L13.41 12l5.3 5.29a1 1 0 0 1-1.42 1.42L12 13.41l-5.29 5.3a1 1 0 0 1-1.42-1.42L10.59 12l-5.3-5.29a1 1 0 0 1 1.42-1.42L12 10.59l5.29-5.3Z",
    minus: "M19 10a1 1 0 1 1 0 2H5a1 1 0 1 1 0-2h14Z",
    plus: "M12 4a1 1 0 0 1 1 1v6h6a1 1 0 1 1 0 2h-6v6a1 1 0 1 1-2 0v-6H5a1 1 0 1 1 0-2h6V5a1 1 0 0 1 1-1Z",
    reset: "M12 2a10 10 0 1 1-10 10 1 1 0 1 1 2 0 8 8 0 1 0 8-8 8.4 8.4 0 0 0-6.05 2.46L5.41 7H8a1 1 0 0 1 0 2H3a1 1 0 0 1-1-1V3a1 1 0 0 1 2 0v2.59l.55-.56.4-.36A10 10 0 0 1 12 2Z",
  };
  const TABS = [["color", "Color"], ["ring", "Inner ring"], ["text", "Text"], ["icon", "Icon"], ["accents", "Accents"]];
  const tabsEl = $("#tabs");
  function renderTabs() {
    tabsEl.innerHTML = TABS.map(([k, label]) => {
      const on = k === state.tab;
      return `<button class="chip" type="button" role="tab" data-tab="${k}" aria-pressed="${on}" aria-selected="${on}">${svg20(on ? ICON.check : ICON[k])}<span>${label}</span></button>`;
    }).join("");
  }

  // ------------------------------------------------------------------
  // Drawer: panels
  // ------------------------------------------------------------------
  const panel = $("#panel");
  const INK = "#1b1b1b";
  const sec = (title, body) => `<section class="msec">${title ? `<h2 class="msec__title">${title}</h2>` : ""}${body}</section>`;
  const opt = (attrs, pressed, inner) => `<button class="copt" type="button" ${attrs} aria-pressed="${pressed}">${inner}</button>`;
  const bigOpt = (attrs, pressed, art, label) => opt(attrs, pressed, `<span class="copt__img"><span>${art}</span></span><span class="copt__label">${esc(label)}</span>`);

  const ringArt = (type) => type === "None" ? `<svg viewBox="0 0 58 58"></svg>` : `<svg viewBox="18 18 124 124">${ringShapes(type, INK)}</svg>`;
  const accentArt = (type) => type === "None" ? `<svg viewBox="0 0 58 58"></svg>` : `<svg viewBox="30 30 100 100">${accentShapes(type, INK)}</svg>`;
  const textArt = (type) => type === "none" ? `<svg viewBox="0 0 58 58"></svg>` : `<svg viewBox="30 30 100 100">${textShapes({ font: "Inter", size: 20, type, top: "Text", bottom: "Text" }, INK, `ta-${type}`)}</svg>`;
  const iconArt = (name, style) => `<svg viewBox="0 0 48 48">${iconShapes(name, style, INK, { x: 0, y: 0, size: 48 })}</svg>`;

  // A colour grid: 5 per row, 52 × 30 items with a 44 × 22 swatch
  function colourGrid(target, list, cur) {
    if (!list.length) return `<p class="msec__empty">No colour fits this cap.</p>`;
    return `<div class="ogrid ogrid--5">${list.map((c) => opt(`data-colour="${c}" data-target="${target}" title="${colourName(c)}" aria-label="${colourName(c)}"`, c === cur, `<span class="copt__color" style="--c:${hex(c)}"></span>`)).join("")}</div>`;
  }

  // Parts set to None have no colour to pick
  const inUse = (layer) => (layer === "ring" ? state.ring.type !== "None" : layer === "accents" ? state.accents.type !== "None" : layer === "text" ? state.text.type !== "none" : true);
  function colorPanel() {
    const details = DETAIL_COLOURS.filter((c) => allowed(c));
    let html = sec("Cap color", colourGrid("cap", CAP_COLOURS, state.cap));
    const toggle = `<div class="share"><span id="share-label">Inner ring, icon, text and accents share the same color</span><button class="switch" type="button" role="switch" id="share" aria-checked="${state.shared}" aria-labelledby="share-label"></button></div>`;
    if (state.shared) return html + sec("", toggle + colourGrid("shared", details, state.sharedColor));
    html += sec("", toggle);
    for (const [layer, title] of LAYERS) if (inUse(layer)) html += sec(title, colourGrid(layer, details, state[layer].color));
    return html;
  }

  const isizeBtn = (n, d, label, dis) => `<button class="sq-btn" type="button" data-isize="${n}" aria-label="${label}"${dis ? " disabled" : ""}>${svg24(d)}</button>`;
  function iconPanel() {
    const s = state;
    const q = s.iconQuery.trim().toLowerCase();
    const words = q.split(/[\s-]+/).filter(Boolean);
    const matches = ICONS.filter((n) => words.every((w) => n.includes(w) || (w.length > 2 && (ICON_DATA[n].c === "E" ? "emoji face" : "animal nature").includes(w))));
    const list = q || s.iconsOpen ? matches : matches.slice(0, ICONS_SHOWN);
    const search = `<label class="inbox inbox--sm">${svg20(ICON.search).replace('fill="currentColor"', 'fill="#5d5d5c"')}<input id="icon-search" type="search" placeholder="Search" value="${esc(s.iconQuery)}" aria-label="Search icons" autocomplete="off"></label>`;
    const grid = list.length
      ? `<div class="ogrid ogrid--5">${list.map((n) => opt(`data-icon="${n}" title="${n}" aria-label="${n}"`, n === s.icon.name, `<span class="copt__icon">${iconArt(n, s.icon.style)}</span>`)).join("")}</div>`
      : `<p class="msec__empty">No icon matches “${esc(q)}”.</p>`;
    const more = !q && matches.length > ICONS_SHOWN
      ? `<button class="more-btn" type="button" id="icons-more" aria-expanded="${s.iconsOpen}">${s.iconsOpen ? "View less" : "View more"}${svg20(ICON.chevron20)}</button>` : "";
    return sec("Type", search + grid + more)
      + sec("Style", `<div class="ogrid ogrid--5">${["Fill", "Outline"].map((st) => opt(`data-style="${st}" title="${st}" aria-label="${st}"`, st === s.icon.style, `<span class="copt__icon">${iconArt(s.icon.name, st)}</span>`)).join("")}</div>`)
      + sec("Icon size", `<div class="stepper">${isizeBtn(-1, ICON.minus, "Smaller icon", s.icon.size <= ICON_SIZE.min)}<span class="stepper__value stepper__value--pct" aria-live="polite">${s.icon.size}%</span>${isizeBtn(1, ICON.plus, "Bigger icon", s.icon.size >= iconMax())}${isizeBtn(0, ICON.reset, "Reset icon size", false)}</div>`);
  }

  const field = (id, label, value) =>
    `<div class="mfield"><label class="mfield__label" for="${id}">${label}</label><div class="inbox"><input id="${id}" maxlength="24" placeholder="Input text content" value="${esc(value)}" autocomplete="off"><button class="clear-btn" type="button" data-clear="${id}" aria-label="Clear ${label.toLowerCase()}"${value ? "" : " hidden"}>${svg24(ICON.remove)}</button></div></div>`;
  const singleField = (id, label, value) =>
    `<div class="inbox"><input id="${id}" maxlength="24" placeholder="Input text content" aria-label="${label}" value="${esc(value)}" autocomplete="off"><button class="clear-btn" type="button" data-clear="${id}" aria-label="Clear ${label.toLowerCase()}"${value ? "" : " hidden"}>${svg24(ICON.remove)}</button></div>`;
  function textPanel() {
    const t = state.text;
    const sizeBtn = (n, d, label, dis) => `<button class="sq-btn" type="button" data-size="${n}" aria-label="${label}"${dis ? " disabled" : ""}>${svg24(d)}</button>`;
    const types = sec("Type", `<div class="ogrid ogrid--3">${TEXT_TYPES.map(([k, l]) => bigOpt(`data-ttype="${k}"`, k === t.type, textArt(k), l)).join("")}</div>`);
    if (t.type === "none") return types;
    // Figma order: Type, Font, Font size, Content. One line of text gets one field (medium, 44px) with no label.
    const one = t.type === "top" ? ["t-top", "Top text content", t.top] : ["t-bottom", "Bottom text content", t.bottom];
    const content = t.type === "both"
      ? `<div class="mfields">${field("t-top", "Top text content", t.top)}${field("t-bottom", "Bottom text content", t.bottom)}</div>`
      : singleField(...one);
    return types + sec("Font", `<div class="inbox inbox--select"><select id="font" aria-label="Font">${Object.keys(FONTS).map((f) => `<option${f === t.font ? " selected" : ""}>${f}</option>`).join("")}</select>${svg24(ICON.chevron)}</div>`)
      + sec("Font size", `<div class="stepper">${sizeBtn(-1, ICON.minus, "Smaller", t.size <= FONT_SIZE.min)}<span class="stepper__value" aria-live="polite">${t.size}</span>${sizeBtn(1, ICON.plus, "Bigger", t.size >= FONT_SIZE.max)}${sizeBtn(0, ICON.reset, "Reset size", false)}</div>`)
      + sec("Content", content);
  }

  function renderPanel() {
    const s = state;
    let html = "";
    if (s.tab === "color") html = colorPanel();
    else if (s.tab === "ring") html = sec("Type", `<div class="ogrid ogrid--3">${RINGS.map((r) => bigOpt(`data-ring="${r}"`, r === s.ring.type, ringArt(r), r)).join("")}</div>`);
    else if (s.tab === "text") html = textPanel();
    else if (s.tab === "icon") html = iconPanel();
    else if (s.tab === "accents") html = sec("Type", `<div class="ogrid ogrid--3">${ACCENTS.map((a) => bigOpt(`data-accent="${a}"`, a === s.accents.type, accentArt(a), a)).join("")}</div>`);
    const top = panel.scrollTop;
    panel.innerHTML = html;
    panel.scrollTop = top;
  }

  function render() { renderTabs(); renderPanel(); renderCap(); }

  // A new cap colour can leave detail colours too close to it: move each to the nearest allowed shade.
  function setCap(c) {
    state.cap = c;
    state.sharedColor = nearestAllowed(state.sharedColor);
    for (const [layer] of LAYERS) state[layer].color = nearestAllowed(state[layer].color);
  }

  // ------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------
  tabsEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b || b.dataset.tab === state.tab) return;
    state.tab = b.dataset.tab;
    panel.scrollTop = 0;
    renderTabs();
    renderPanel();
  });

  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (b.id === "share") {
      state.shared = !state.shared;
      // Turning sharing off starts every part from the shared colour
      if (!state.shared) for (const [layer] of LAYERS) state[layer].color = state.sharedColor;
    } else if (b.id === "icons-more") {
      state.iconsOpen = !state.iconsOpen;
      renderPanel();
      return;
    } else if (d.clear) {
      state.text[d.clear === "t-top" ? "top" : "bottom"] = "";
      renderPanel();
      renderCap();
      $("#" + d.clear).focus();
      return;
    } else if (d.colour) {
      if (d.target === "cap") setCap(d.colour);
      else if (d.target === "shared") state.sharedColor = d.colour;
      else state[d.target].color = d.colour;
    } else if (d.icon) state.icon.name = d.icon;
    else if (d.style) state.icon.style = d.style;
    else if (d.ttype) state.text.type = d.ttype;
    else if (d.ring) state.ring.type = d.ring;
    else if (d.accent) state.accents.type = d.accent;
    else if (d.size !== undefined) {
      const n = +d.size;
      state.text.size = n === 0 ? FONT_SIZE.base : Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, state.text.size + n));
    } else if (d.isize !== undefined) {
      const n = +d.isize;
      state.icon.size = n === 0 ? ICON_SIZE.base : Math.max(ICON_SIZE.min, state.icon.size + n * ICON_SIZE.step);
    } else return;
    state.icon.size = Math.min(state.icon.size, iconMax()); // adding text or accents shrinks a big icon back
    renderPanel();
    renderCap();
  });

  panel.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "t-top" || t.id === "t-bottom") {
      state.text[t.id === "t-top" ? "top" : "bottom"] = t.value;
      const clear = panel.querySelector(`[data-clear="${t.id}"]`);
      if (clear) clear.hidden = !t.value;
      renderCap();
    } else if (t.id === "icon-search") {
      state.iconQuery = t.value;
      renderPanel();
      const s = $("#icon-search");
      s.focus();
      s.setSelectionRange(s.value.length, s.value.length);
    }
  });
  panel.addEventListener("change", (e) => {
    if (e.target.id === "font") {
      state.text.font = e.target.value;
      const f = FONTS[state.text.font];
      document.fonts.load(`${f.weight} 12px ${f.family}`).finally(renderCap);
    }
  });

  // ------------------------------------------------------------------
  // Crafting board grid: 25.64px cells, a heavier line every 4 cells, a frame around it.
  // The grid is snapped to whole cells and centred, with at least one cell of margin.
  // ------------------------------------------------------------------
  const CELL = 25.643, MAJOR = CELL * 4, LINE = "#e2e2e1";
  const board = $("#board"), grid = $("#board-grid");
  const cells = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) cells.push(`<rect x="${(x * CELL + 0.32).toFixed(3)}" y="${(y * CELL + 0.32).toFixed(3)}" width="${(CELL - 0.641).toFixed(3)}" height="${(CELL - 0.641).toFixed(3)}"/>`);
  function drawGrid() {
    const w = board.clientWidth, h = board.clientHeight;
    const cols = Math.max(1, Math.floor((w - 2 * CELL) / CELL)), rows = Math.max(1, Math.floor((h - 2 * CELL) / CELL));
    const gw = cols * CELL, gh = rows * CELL;
    grid.setAttribute("width", gw);
    grid.setAttribute("height", gh);
    grid.setAttribute("viewBox", `0 0 ${gw} ${gh}`);
    grid.style.left = `${(w - gw) / 2}px`;
    grid.style.top = `${(h - gh) / 2}px`;
    grid.innerHTML = `<defs><pattern id="grid-tile" patternUnits="userSpaceOnUse" width="${MAJOR}" height="${MAJOR}"><g fill="none" stroke="${LINE}"><g stroke-width="0.641">${cells.join("")}</g><rect x="0.641" y="0.641" width="${MAJOR - 1.282}" height="${MAJOR - 1.282}" stroke-width="1.282"/></g></pattern></defs>
<rect width="${gw}" height="${gh}" fill="url(#grid-tile)"/><rect x="1.282" y="1.282" width="${gw - 2.564}" height="${gh - 2.564}" fill="none" stroke="${LINE}" stroke-width="2.564"/>`;
  }
  new ResizeObserver(drawGrid).observe(board);

  // ------------------------------------------------------------------
  // Page height and the mobile bottom sheet
  const maker = $(".maker"), drawer = $(".drawer"), head = $(".drawer__head");
  const header = document.querySelector("header"), footer = document.querySelector("footer");
  const mobile = window.matchMedia("(max-width: 767px)");
  function measureChrome() {
    const root = document.documentElement.style;
    root.setProperty("--head", `${header.offsetHeight}px`);
    root.setProperty("--chrome", `${header.offsetHeight + footer.offsetHeight}px`);
  }
  // Mobile: fit the cap and the save button into the board above the sheet.
  // Figma: the cap sits 22px below the board's top and ~14px above the sheet (the save button is in the corner)
  const LOGO_SPACE = 22, GAP = 12;
  function layoutStage() {
    if (!mobile.matches) { board.style.removeProperty("--cap-size"); return; }
    const b = board.getBoundingClientRect(), d = drawer.getBoundingClientRect();
    const room = Math.min(b.bottom, d.top) - b.top - LOGO_SPACE - GAP; // visible board height for the cap
    const size = Math.round(Math.max(96, Math.min(320, b.width - 32, room)));
    board.style.setProperty("--cap-size", `${size}px`);
    board.style.setProperty("--cap-top", `${LOGO_SPACE + Math.max(0, (room - size) / 2)}px`);
  }
  // Drag the sheet's head to resize it. On release it settles on the nearest of three stops:
  // low (just the chips), middle (50%) and high (85%); a quick flick goes one stop that way.
  // A tap on the grab bar toggles low and middle. A drag that moved swallows its click.
  const STOPS = { high: 0.85, mid: 0.5 };
  let stop = "mid";
  const sheetLimits = () => ({ min: head.offsetHeight, max: maker.clientHeight - 24 });
  const stopHeight = (name) => {
    const { min, max } = sheetLimits();
    return name === "low" ? min : Math.round(Math.min(max, Math.max(min, STOPS[name] * maker.clientHeight)));
  };
  function applySheet() {
    if (!mobile.matches) { drawer.style.height = ""; return; }
    drawer.style.height = `${stopHeight(stop)}px`;
  }
  function settle(name) {
    stop = name;
    drawer.classList.add("is-snapping");
    applySheet();
    clearTimeout(settle.t);
    settle.t = setTimeout(() => drawer.classList.remove("is-snapping"), 380);
  }
  let drag = null;
  head.addEventListener("pointerdown", (e) => {
    if (!mobile.matches || e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, h: drawer.offsetHeight, moved: false, v: 0, t: e.timeStamp, ly: e.clientY };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(e.clientX - drag.x) > Math.abs(dy) + 4) { drag = null; return; } // sideways: the chips scroll
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; head.setPointerCapture(e.pointerId); drawer.classList.remove("is-snapping"); drawer.classList.add("is-dragging"); }
    const dt = e.timeStamp - drag.t;
    if (dt > 0) drag.v = 0.7 * ((e.clientY - drag.ly) / dt) + 0.3 * drag.v; // px/ms, + = downward
    drag.t = e.timeStamp; drag.ly = e.clientY;
    const { min, max } = sheetLimits();
    drawer.style.height = `${Math.min(max, Math.max(min, drag.h - dy))}px`;
    layoutStage();
  });
  const ORDER = ["low", "mid", "high"];
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    drawer.classList.remove("is-dragging");
    if (!d.moved) return;
    dragEnded = Date.now();
    const h = drawer.offsetHeight;
    let name;
    if (Math.abs(d.v) > 0.5 && e.timeStamp - d.t < 100) {
      // flick: the next stop past the current height in the flick's direction
      const up = d.v < 0;
      const list = up ? ORDER : [...ORDER].reverse();
      name = list.find((s) => (up ? stopHeight(s) > h + 4 : stopHeight(s) < h - 4)) || list[list.length - 1];
    } else {
      name = ORDER.reduce((a, s) => (Math.abs(stopHeight(s) - h) < Math.abs(stopHeight(a) - h) ? s : a));
    }
    settle(name);
  };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  let dragEnded = 0;
  head.addEventListener("click", (c) => {
    if (Date.now() - dragEnded < 350) { c.stopPropagation(); c.preventDefault(); return; }
    if (mobile.matches && c.target.closest(".sheet-grab")) settle(stop === "low" ? "mid" : "low");
  }, true);

  const relayout = () => { measureChrome(); applySheet(); layoutStage(); };
  new ResizeObserver(relayout).observe(document.body);
  new ResizeObserver(layoutStage).observe(drawer);
  mobile.addEventListener("change", relayout);
  relayout();

  // ------------------------------------------------------------------
  // Save as PNG: the cap SVG with its web font and noise image inlined, drawn on a 1024px canvas
  // ------------------------------------------------------------------
  const toDataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  async function fontFaceCSS() {
    const f = FONTS[state.text.font];
    const chars = new Set([...(state.text.top + state.text.bottom)]);
    if (!chars.size) return "";
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${f.css}&text=${encodeURIComponent([...chars].join(""))}`)).text();
    let out = "";
    for (const block of css.match(/@font-face\s*{[^}]*}/g) || []) {
      const url = (block.match(/url\(([^)]+)\)/) || [])[1];
      if (!url) continue;
      const data = await toDataURL(await (await fetch(url)).blob());
      out += block.replace(url, data);
    }
    return out;
  }
  async function accentFontCSS() {
    if (state.accents.type !== "Year") return "";
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Inter:wght@700&text=0123456789`)).text();
    let out = "";
    for (const block of css.match(/@font-face\s*{[^}]*}/g) || []) {
      const url = (block.match(/url\(([^)]+)\)/) || [])[1];
      if (url) out += block.replace(url, await toDataURL(await (await fetch(url)).blob()));
    }
    return out;
  }
  async function makePNG() {
    const svg = capEl.firstElementChild.cloneNode(true);
    svg.setAttribute("width", "1024");
    svg.setAttribute("height", "1024");
    const noise = await toDataURL(await (await fetch("assets/cap-noise.png?v=2")).blob());
    svg.querySelector("#p-noise image").setAttribute("href", noise);
    let css = "";
    try { css = (await fontFaceCSS()) + (await accentFontCSS()); } catch (_) { /* offline: the browser's fallback font */ }
    if (css) {
      const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
      style.textContent = css;
      svg.querySelector("defs").prepend(style);
    }
    const src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    canvas.getContext("2d").drawImage(img, 0, 0, 1024, 1024);
    return new Promise((res) => canvas.toBlob(res, "image/png"));
  }
  function download(blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = FILE_NAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // Phones: open the share sheet instead (Save Image / Save to Photos are one tap there).
  // The share has to start right after the tap, so the PNG is made ahead, a moment after
  // each change, and the tap only hands it over.
  const FILE_NAME = "my-crown-cap.png";
  const phone = window.matchMedia("(max-width: 767px)");
  const canShareFiles = () => {
    try { return !!navigator.canShare && navigator.canShare({ files: [new File([""], FILE_NAME, { type: "image/png" })] }); } catch (_) { return false; }
  };
  const ready = { key: "", blob: null };
  let prepTimer = 0;
  function prepare() {
    clearTimeout(prepTimer);
    if (!phone.matches || !canShareFiles()) return;
    prepTimer = setTimeout(async () => {
      const key = capEl.innerHTML;
      try { const blob = await makePNG(); if (capEl.innerHTML === key) Object.assign(ready, { key, blob }); } catch (_) { /* made on tap instead */ }
    }, 600);
  }
  document.addEventListener("cap-change", prepare);
  phone.addEventListener("change", prepare);
  prepare();

  const saveBtn = $("#save");
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    try {
      const share = phone.matches && canShareFiles();
      const blob = share && ready.key === capEl.innerHTML ? ready.blob : await makePNG();
      if (!share) return download(blob);
      try {
        await navigator.share({ files: [new File([blob], FILE_NAME, { type: "image/png" })], title: "My crown cap" });
      } catch (err) {
        if (err.name !== "AbortError") download(blob); // closed by the user: nothing to do; refused: download instead
      }
    } catch (err) {
      console.error(err);
    } finally {
      saveBtn.disabled = false;
    }
  });

  // ------------------------------------------------------------------
  // Shell: menu and footer, as on the other pages
  // ------------------------------------------------------------------
  const menu = $("#menu");
  $("#menu-open").addEventListener("click", () => { menu.hidden = false; menu.classList.add("is-open"); });
  menu.addEventListener("click", (e) => {
    if (e.target === menu || e.target.closest("[data-close]") || e.target.closest("a")) { menu.classList.remove("is-open"); menu.hidden = true; }
  });
  if (CFG) {
    for (const id of ["nav-analytics", "menu-analytics"]) $("#" + id).href = CFG.nav.analytics;
    for (const id of ["nav-story", "menu-story"]) $("#" + id).href = CFG.nav.myStory;
    for (const id of ["nav-contact", "menu-contact"]) $("#" + id).href = CFG.nav.contact;
    const email = $("#c-email");
    email.href = `mailto:${CFG.contact.email}`;
    email.textContent = CFG.contact.email;
    $("#c-linkedin").href = CFG.contact.linkedin;
    $("#c-behance").href = CFG.contact.behance;
    $("#footer-text").textContent = CFG.footerText;
  }

  setCap(state.cap);
  render();
  // Re-fit the curved text once the web fonts arrive (widths change).
  if (document.fonts) document.fonts.ready.then(renderCap);
})();
