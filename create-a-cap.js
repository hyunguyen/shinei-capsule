// Create a cap — trial build.
// The cap is one SVG in a 160 × 160 box, built from the Figma "Cap" component:
// crown + crimp shading, then the top face (cap colour, inner ring, accents, curved text, icon)
// under the metal lighting layers. Colours come from the HUI DLS palette, and every detail
// colour must sit far enough from the cap colour in palette steps:
//   text and icon ≥ 50 steps (WCAG AA), inner ring and accents ≥ 40 steps (≥ 3:1).
(() => {
  "use strict";
  const D = window.CAP_DATA;
  const CFG = window.CONFIG;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ------------------------------------------------------------------
  // Palette and contrast rules
  // ------------------------------------------------------------------
  const HUE_NAMES = { gray: "Gray", indigo: "Indigo", blue: "Blue", purple: "Purple", red: "Red", orange: "Orange", yellow: "Yellow", lime: "Lime", green: "Green" };
  const SWATCH_HUES = ["white", ...D.hues, "black"];
  const MIN_GAP = { icon: 50, text: 50, ring: 40, accents: 40 };

  const stepOf = (c) => (c === "white" ? 0 : c === "black" ? 100 : +c.split("/")[1]);
  const hueOf = (c) => (c === "white" || c === "black" ? c : c.split("/")[0]);
  const hex = (c) => (c === "white" ? "#ffffff" : c === "black" ? "#000000" : D.palette[hueOf(c)][stepOf(c)]);
  const colourName = (c) => (c === "white" ? "White" : c === "black" ? "Black" : `${HUE_NAMES[hueOf(c)]} ${String(stepOf(c)).padStart(2, "0")}`);

  function lum(h) {
    const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function ratio(a, b) {
    const x = lum(hex(a)), y = lum(hex(b));
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  const allowed = (c, layer, cap = state.cap) => Math.abs(stepOf(c) - stepOf(cap)) >= MIN_GAP[layer];

  // The closest allowed colour to `c` for this layer: same hue first, otherwise white or black.
  function nearestAllowed(c, layer) {
    if (allowed(c, layer)) return c;
    const hue = hueOf(c);
    if (hue !== "white" && hue !== "black") {
      const ok = D.steps.filter((s) => allowed(`${hue}/${s}`, layer));
      if (ok.length) {
        const s = stepOf(c);
        ok.sort((a, b) => Math.abs(a - s) - Math.abs(b - s));
        return `${hue}/${ok[0]}`;
      }
    }
    const ends = ["white", "black"].filter((e) => allowed(e, layer));
    ends.sort((a, b) => ratio(b, state.cap) - ratio(a, state.cap));
    return ends[0] || "black";
  }

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  const FONTS = {
    Inter: { family: "Inter", weight: 700 },
    "Baloo 2": { family: "'Baloo 2'", weight: 700 },
    Lora: { family: "Lora", weight: 700 },
    Oswald: { family: "Oswald", weight: 600 },
    Pacifico: { family: "Pacifico", weight: 400 },
  };
  const ICONS = Object.keys(D.icons);
  const RINGS = ["None", ...Object.keys(D.rings)];
  const ACCENTS = ["None", ...Object.keys(D.accents)];
  const TEXT_TYPES = [["both", "Top & Bottom"], ["top", "Top"], ["bottom", "Bottom"]];
  const FONT_SIZE = { min: 9, max: 15, base: 12 };

  const state = {
    tab: "cap",
    cap: "gray/10",
    icon: { name: "sheep-2", style: "Fill", color: "blue/60" },
    text: { font: "Inter", size: FONT_SIZE.base, type: "both", top: "SHINEI", bottom: "CAPSULE", color: "blue/60" },
    ring: { type: "Double", color: "blue/60" },
    accents: { type: "Side stars", color: "blue/60" },
    iconQuery: "",
    adjusted: [],
  };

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
    const ic = D.icons[name][style];
    const k = box.size / 48;
    return `<g transform="translate(${box.x} ${box.y}) scale(${k})" fill="${fill}">` +
      ic.p.map((p) => `<path transform="translate(${p.x} ${p.y})" d="${p.d}"${p.ev ? ' fill-rule="evenodd"' : ""}/>`).join("") + "</g>";
  }
  // Curved text sits inside the r = 50 circle, as in Figma: the top line hangs from it
  // (cap height inward), the bottom line stands on it. Both are centred on their arc.
  const R_TEXT = 50;
  const ARC = Math.PI * R_TEXT;
  const arc = (r, sweep) => `M${80 - r} 80 A${r} ${r} 0 0 ${sweep} ${80 + r} 80`;
  function textShapes(t, fill, ids = "tp") {
    const f = FONTS[t.font];
    const ls = t.size * 0.41;
    const rTop = R_TEXT - t.size * 0.73;
    const attrs = `font-family="${f.family}" font-weight="${f.weight}" font-size="${t.size}" letter-spacing="${ls.toFixed(2)}" fill="${fill}"`;
    // letter-spacing adds space after the last glyph, so shift by half of it to stay centred
    const offTop = (Math.PI * rTop / 2 + ls / 2).toFixed(2), offBot = (ARC / 2 + ls / 2).toFixed(2);
    let s = `<path id="${ids}-top" d="${arc(rTop, 1)}" fill="none"/><path id="${ids}-bot" d="${arc(R_TEXT, 0)}" fill="none"/>`;
    if (t.type !== "bottom" && t.top) s += `<text class="cap-text" data-r="${rTop.toFixed(2)}" ${attrs}><textPath href="#${ids}-top" startOffset="${offTop}" text-anchor="middle">${esc(t.top)}</textPath></text>`;
    if (t.type !== "top" && t.bottom) s += `<text class="cap-text" ${attrs}><textPath href="#${ids}-bot" startOffset="${offBot}" text-anchor="middle">${esc(t.bottom)}</textPath></text>`;
    return s;
  }

  function capSVG() {
    const cap = hex(state.cap);
    const s = state;
    return `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">
<defs>
  <clipPath id="clip-crown"><path d="${D.crown}"/></clipPath>
  <clipPath id="clip-top"><circle cx="80" cy="80" r="72"/></clipPath>
  <radialGradient id="g-crown"><stop offset="0.897" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="g-rim"><stop offset="0.894" stop-opacity="0.7"/><stop offset="1" stop-opacity="0"/></radialGradient>
  <linearGradient id="g-shade" x2="0" y2="1"><stop offset="0" stop-opacity="0.2"/><stop offset="1"/></linearGradient>
  <radialGradient id="g-top-dark1"><stop offset="0.726" stop-opacity="0"/><stop offset="1" stop-opacity="0.1"/></radialGradient>
  <radialGradient id="g-top-dark2" cx="0.5" cy="0.41" r="0.59"><stop offset="0.841" stop-opacity="0"/><stop offset="1" stop-opacity="0.7"/></radialGradient>
  <radialGradient id="g-top-light1" cx="0.5" cy="0.545" r="0.545"><stop offset="0.841" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0.7"/></radialGradient>
  <radialGradient id="g-top-light2" cx="0.5" cy="0.545" r="0.545"><stop offset="0.93" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></radialGradient>
  <filter id="f-noise" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
</defs>
<g clip-path="url(#clip-crown)">
  <rect width="160" height="160" fill="${cap}"/>
  <path d="${D.pleats[0]}" fill-rule="evenodd" fill="url(#g-crown)" style="mix-blend-mode:overlay"/>
  <rect width="160" height="160" fill="url(#g-rim)" style="mix-blend-mode:overlay"/>
  <rect width="160" height="160" fill="url(#g-shade)" opacity="0.2"/>
</g>
<g clip-path="url(#clip-top)">
  <rect x="8" y="8" width="144" height="144" fill="${cap}"/>
  ${ringShapes(s.ring.type, hex(s.ring.color))}
  ${accentShapes(s.accents.type, hex(s.accents.color))}
  ${textShapes(s.text, hex(s.text.color))}
  ${iconShapes(s.icon.name, s.icon.style, hex(s.icon.color))}
  <rect x="8" y="8" width="144" height="144" fill="url(#g-top-dark1)" style="mix-blend-mode:overlay"/>
  <rect x="8" y="8" width="144" height="144" fill="url(#g-top-dark2)" style="mix-blend-mode:overlay"/>
  <rect x="8" y="8" width="144" height="144" fill="url(#g-top-light1)" style="mix-blend-mode:overlay"/>
  <rect x="8" y="8" width="144" height="144" fill="url(#g-top-light2)" style="mix-blend-mode:overlay"/>
  <foreignObject x="8" y="8" width="144" height="144" style="mix-blend-mode:overlay"><div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;border-radius:50%;background:conic-gradient(from 90deg, rgba(255,255,255,0) 4.8%, rgba(255,255,255,0.4) 15.4%, rgba(255,255,255,0) 24.9%, rgba(255,255,255,0) 54.7%, rgba(255,255,255,0.4) 64.8%, rgba(255,255,255,0) 74.8%)"></div></foreignObject>
</g>
<rect width="160" height="160" clip-path="url(#clip-crown)" filter="url(#f-noise)" opacity="0.18" style="mix-blend-mode:overlay"/>
</svg>`;
  }

  // Long text: shrink it until it fits on its arc (about 125° of the circle), clear of the side accents.
  function fitText(svg) {
    for (const t of svg.querySelectorAll(".cap-text")) {
      const max = Math.PI * (+t.dataset.r || R_TEXT) * 0.7;
      let size = state.text.size;
      for (let i = 0; i < 40 && t.getComputedTextLength() > max && size > 5; i++) {
        size -= 0.5;
        t.setAttribute("font-size", size);
        t.setAttribute("letter-spacing", (size * 0.41).toFixed(2));
      }
    }
  }

  const capEl = $("#cap");
  function renderCap() {
    capEl.innerHTML = capSVG();
    fitText(capEl.firstElementChild);
  }

  // ------------------------------------------------------------------
  // Drawer panels
  // ------------------------------------------------------------------
  const panel = $("#panel");
  const sec = (title, body, hint = "") => `<section class="msec"><h2 class="msec__title">${title}</h2>${hint ? `<p class="msec__hint">${hint}</p>` : ""}${body}</section>`;
  const opt = (attrs, pressed, art, label = "", disabled = false) =>
    `<button class="copt" type="button" ${attrs} aria-pressed="${pressed}"${disabled ? " disabled" : ""}>${art}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
  const INK = "#1b1b1b";

  // Colour section for the cap or a detail layer.
  function colourSection(layer) {
    const cur = layer === "cap" ? state.cap : state[layer].color;
    const curHue = hueOf(cur);
    const shownStep = curHue === "white" || curHue === "black" ? 50 : stepOf(cur);
    const isOk = (c) => layer === "cap" || allowed(c, layer);

    const hues = SWATCH_HUES.map((h) => {
      let c;
      if (h === "white" || h === "black") c = h;
      else {
        c = `${h}/${shownStep}`;
        if (!isOk(c)) c = layer === "cap" ? c : nearestAllowed(c, layer);
      }
      const label = h === "white" ? "White" : h === "black" ? "Black" : HUE_NAMES[h];
      const disabled = !isOk(c) || (h !== "white" && h !== "black" && hueOf(c) !== h);
      return opt(`data-colour="${c}" data-layer="${layer}" title="${label}" aria-label="${label}"`, h === curHue, `<i class="copt__swatch" style="background:${hex(c)}"></i>`, "", disabled);
    }).join("");

    let shades = "";
    if (curHue !== "white" && curHue !== "black") {
      shades = `<div class="shades" role="group" aria-label="Shade">` + D.steps.map((st) => {
        const c = `${curHue}/${st}`;
        return `<button class="shade" type="button" data-colour="${c}" data-layer="${layer}" aria-pressed="${c === cur}"${isOk(c) ? "" : " disabled"} title="${colourName(c)}"><i style="background:${hex(c)}"></i>${String(st).padStart(2, "0")}</button>`;
      }).join("") + `</div>`;
    }

    let info = "";
    if (layer !== "cap") {
      const r = ratio(cur, state.cap);
      const lvl = r >= 7 ? "AAA" : r >= 4.5 ? "AA" : r >= 3 ? "3:1" : "Below 3:1";
      info = `<div class="contrast">${colourName(cur)} on ${colourName(state.cap)}: <b>${r.toFixed(2)}:1</b><span class="badge${r < 3 ? " badge--warn" : ""}">${lvl}</span></div>`;
    } else {
      info = `<div class="contrast">Cap color: <b>${colourName(cur)}</b></div>`;
      if (state.adjusted.length) info += `<p class="note">To keep enough contrast, we changed: ${state.adjusted.map(esc).join(", ")}.</p>`;
    }
    const hint = layer === "cap" ? "Pick the cap first. The other colours only offer shades that stand out on it."
      : layer === "icon" || layer === "text" ? "Only shades at least 50 steps from the cap color (AA)."
      : "Only shades at least 40 steps from the cap color (3:1).";
    return sec("Color", `<div class="opts-grid">${hues}</div>${shades}${info}`, hint);
  }

  const ringArt = (type) => type === "None"
    ? `<svg viewBox="0 0 124 124"><circle cx="62" cy="62" r="58" fill="none" stroke="#c6c5c5" stroke-width="1.5" stroke-dasharray="4 6"/></svg>`
    : `<svg viewBox="18.5 18.5 123 123">${ringShapes(type, INK)}</svg>`;
  const accentArt = (type) => type === "None"
    ? `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#c6c5c5" stroke-width="1.5" stroke-dasharray="4 6"/></svg>`
    : `<svg viewBox="28 28 104 104">${accentShapes(type, INK)}</svg>`;
  const iconArt = (name, style) => `<svg viewBox="0 0 48 48">${iconShapes(name, style, INK, { x: 0, y: 0, size: 48 })}</svg>`;
  const textArt = (type) =>
    `<svg viewBox="24 24 112 112"><circle cx="80" cy="80" r="54" fill="none" stroke="#e2e2e1" stroke-width="1.5"/>${textShapes({ font: "Inter", size: 13, type, top: "Text", bottom: "Text" }, INK, `ta-${type}`)}</svg>`;

  function renderPanel() {
    const s = state;
    let html = "";
    if (s.tab === "cap") {
      html = colourSection("cap");
    } else if (s.tab === "icon") {
      const q = s.iconQuery.trim().toLowerCase();
      const list = ICONS.filter((n) => !q || n.includes(q));
      const grid = list.length
        ? list.map((n) => opt(`data-icon="${n}" title="${n}" aria-label="${n}"`, n === s.icon.name, `<span class="copt__art">${iconArt(n, s.icon.style)}</span>`)).join("")
        : `<p class="msec__hint">No icon matches “${esc(q)}”.</p>`;
      html = sec("Type", `<input class="input input--sm" id="icon-search" type="search" placeholder="Search" value="${esc(s.iconQuery)}" aria-label="Search icons"><div class="opts-grid">${grid}</div>`)
        + sec("Style", `<div class="opts-grid">${["Fill", "Outline"].map((st) => opt(`data-style="${st}" title="${st}" aria-label="${st}"`, st === s.icon.style, `<span class="copt__art">${iconArt(s.icon.name, st)}</span>`)).join("")}</div>`)
        + colourSection("icon");
    } else if (s.tab === "text") {
      html = sec("Font", `<select class="select" id="font">${Object.keys(FONTS).map((f) => `<option${f === s.text.font ? " selected" : ""}>${f}</option>`).join("")}</select>`)
        + sec("Font size", `<div class="stepper"><button class="sq-btn" type="button" data-size="-1" aria-label="Smaller"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 11h16v2H4z"/></svg></button><button class="sq-btn" type="button" data-size="1" aria-label="Bigger"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/></svg></button><button class="sq-btn" type="button" data-size="0" aria-label="Reset size"><svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5"/></svg></button><span class="stepper__value">${s.text.size}px</span></div>`)
        + sec("Type", `<div class="opts-grid opts-grid--wide">${TEXT_TYPES.map(([k, l]) => opt(`data-ttype="${k}"`, k === s.text.type, `<span class="copt__art">${textArt(k)}</span>`, l)).join("")}</div>`)
        + sec("Content", (s.text.type !== "bottom" ? `<label class="mfield"><span class="mfield__label">Top text content</span><input class="input" id="t-top" maxlength="24" value="${esc(s.text.top)}"></label>` : "")
          + (s.text.type !== "top" ? `<label class="mfield"><span class="mfield__label">Bottom text content</span><input class="input" id="t-bottom" maxlength="24" value="${esc(s.text.bottom)}"></label>` : ""))
        + colourSection("text");
    } else if (s.tab === "ring") {
      html = sec("Type", `<div class="opts-grid opts-grid--wide">${RINGS.map((r) => opt(`data-ring="${r}"`, r === s.ring.type, `<span class="copt__art">${ringArt(r)}</span>`, r)).join("")}</div>`)
        + (s.ring.type === "None" ? "" : colourSection("ring"));
    } else if (s.tab === "accents") {
      html = sec("Type", `<div class="opts-grid opts-grid--wide">${ACCENTS.map((a) => opt(`data-accent="${a}"`, a === s.accents.type, `<span class="copt__art">${accentArt(a)}</span>`, a)).join("")}</div>`)
        + (s.accents.type === "None" ? "" : colourSection("accents"));
    }
    const top = panel.scrollTop;
    panel.innerHTML = html;
    panel.scrollTop = top;
  }

  function renderTabs() {
    for (const b of document.querySelectorAll("[data-tab]")) {
      const on = b.dataset.tab === state.tab;
      b.setAttribute("aria-pressed", on);
      b.setAttribute("aria-selected", on);
      const svg = b.querySelector("svg");
      if (on && !svg) b.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M16.3 4.8a.9.9 0 0 1 0 1.3l-8 8a.9.9 0 0 1-1.3 0l-3.3-3.3a.9.9 0 1 1 1.3-1.3l2.6 2.7 7.4-7.4a.9.9 0 0 1 1.3 0Z"/></svg>`);
      if (!on && svg) svg.remove();
    }
  }

  function render() { renderTabs(); renderPanel(); renderCap(); }

  // A new cap colour can leave detail colours too close to it: move each to the nearest allowed shade.
  function setCap(c) {
    state.cap = c;
    state.adjusted = [];
    const names = { icon: "Icon", text: "Text", ring: "Inner ring", accents: "Accents" };
    for (const layer of ["icon", "text", "ring", "accents"]) {
      const was = state[layer].color;
      const now = nearestAllowed(was, layer);
      if (now !== was) {
        state[layer].color = now;
        state.adjusted.push(`${names[layer]} → ${colourName(now)}`);
      }
    }
  }

  // ------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------
  document.querySelector(".drawer__head").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    state.tab = b.dataset.tab;
    state.adjusted = [];
    panel.scrollTop = 0;
    render();
  });

  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.colour) {
      if (d.layer === "cap") setCap(d.colour);
      else state[d.layer].color = d.colour;
    } else if (d.icon) state.icon.name = d.icon;
    else if (d.style) state.icon.style = d.style;
    else if (d.ttype) state.text.type = d.ttype;
    else if (d.ring) state.ring.type = d.ring;
    else if (d.accent) state.accents.type = d.accent;
    else if (d.size !== undefined) {
      const n = +d.size;
      state.text.size = n === 0 ? FONT_SIZE.base : Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, state.text.size + n));
    } else return;
    render();
  });

  panel.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "t-top") state.text.top = t.value;
    else if (t.id === "t-bottom") state.text.bottom = t.value;
    else if (t.id === "icon-search") {
      state.iconQuery = t.value;
      renderPanel();
      const s = $("#icon-search");
      s.focus();
      s.setSelectionRange(s.value.length, s.value.length);
      return;
    } else return;
    renderCap();
  });
  panel.addEventListener("change", (e) => {
    if (e.target.id === "font") {
      state.text.font = e.target.value;
      document.fonts.load(`${FONTS[state.text.font].weight} 12px ${FONTS[state.text.font].family}`).finally(renderCap);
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

  render();
  // Re-fit the curved text once the web fonts arrive (widths change).
  if (document.fonts) document.fonts.ready.then(renderCap);
})();
