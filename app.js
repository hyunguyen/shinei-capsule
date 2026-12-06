(() => {
  "use strict";

  const CFG = window.CONFIG;
  const COL = CFG.columns;
  const PLACEHOLDER = "assets/cap-placeholder.png";
  const LIST_LIMIT = 7;      // list filter: show all if <= 7 options
  const LIST_COLLAPSED = 5;  // ...otherwise show the first 5
  const CHIP_LIMIT = 12;     // chip filter: show the first 12
  const SEARCH_DELAY = 300;  // ms

  const FILTERS = [
    { key: "product", title: "Product type", label: "Product", kind: "chips" },
    { key: "brand", title: "Brand", label: "Brand", kind: "list", placeholder: "Input brand name" },
    { key: "country", title: "Country", label: "Country", kind: "list", placeholder: "Input country name", flags: true },
  ];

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
  const icon = (id, size = 24) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + id);
    svg.append(use);
    return svg;
  };

  // Lowercase + strip diacritics so "dao" matches "Đào", "danh" matches "Đảnh".
  const fold = (s) => String(s || "").toLowerCase().normalize("NFD")
    .replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
  const byAlpha = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

  // ------------------------------------------------------------------
  // Data
  // ------------------------------------------------------------------
  const state = {
    caps: [],
    countryCodes: {},
    q: "",
    filters: { product: "", brand: "", country: "" },
    shown: CFG.pageSize,
  };

  function parseCSV(text) {
    const rows = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function sheetUrl(sheet) {
    return `https://docs.google.com/spreadsheets/d/${CFG.sheetId}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(sheet)}`;
  }

  // Turn a Drive share link into a direct image URL; leave other URLs alone.
  function imageUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const m = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
    return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w600` : s;
  }

  function rowsToCaps(rows) {
    const headerIdx = rows.findIndex((r) => r.some((c) => c.trim() === COL.id));
    if (headerIdx < 0) throw new Error(`Header "${COL.id}" not found`);
    const header = rows[headerIdx].map((c) => c.trim());
    const idx = {};
    for (const [key, name] of Object.entries(COL)) idx[key] = header.indexOf(name);
    const get = (r, key) => (idx[key] >= 0 ? String(r[idx[key]] ?? "").trim() : "");

    const caps = rows.slice(headerIdx + 1)
      .map((r) => {
        const cap = {};
        for (const key of Object.keys(COL)) cap[key] = get(r, key);
        return cap;
      })
      .filter((c) => c.id || c.brand || c.product)
      .map((c) => ({
        ...c,
        image: imageUrl(c.image),
        _search: fold([c.id, c.product, c.brand, c.country, c.visual, c.text, c.note].join(" ")),
      }));
    return CFG.order === "id"
      ? caps.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
      : shuffle(caps);
  }

  // Fisher–Yates; runs once per page load, so "Show more", search and filters
  // all page through the same shuffled order.
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function rowsToCountryCodes(rows) {
    const map = {};
    for (const r of rows) {
      for (let i = 1; i < r.length; i++) {
        const code = r[i].trim(), name = r[i - 1].trim();
        if (/^[A-Z]{2}$/.test(code) && name) { map[name] = code; break; }
      }
    }
    return map;
  }

  async function fetchCSV(sheet) {
    const res = await fetch(sheetUrl(sheet));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseCSV(await res.text());
  }

  async function loadData() {
    if (!CFG.sheetId) {  // private sheet: data is synced into data/snapshot.js
      const snap = window.SNAPSHOT;
      if (!snap) throw new Error("data/snapshot.js is missing");
      state.caps = rowsToCaps([snap.header, ...snap.rows]);
      state.countryCodes = { ...snap.countryCodes };
      return;
    }
    try {
      const [capRows, countryRows] = await Promise.all([
        fetchCSV(CFG.capSheet),
        fetchCSV(CFG.countrySheet).catch(() => []),
      ]);
      state.caps = rowsToCaps(capRows);
      state.countryCodes = rowsToCountryCodes(countryRows);
    } catch (err) {
      console.warn("Could not load Google Sheet, using snapshot instead.", err);
      const snap = window.SNAPSHOT;
      if (!snap) throw err;
      state.caps = rowsToCaps([snap.header, ...snap.rows]);
      state.countryCodes = { ...snap.countryCodes };
    }
    if (window.SNAPSHOT) {
      for (const [k, v] of Object.entries(window.SNAPSHOT.countryCodes)) state.countryCodes[k] ??= v;
    }
  }

  // ------------------------------------------------------------------
  // Filtering
  // ------------------------------------------------------------------
  function matches(cap, q, filters) {
    for (const f of FILTERS) {
      if (filters[f.key] && cap[f.key] !== filters[f.key]) return false;
    }
    if (!q) return true;
    return fold(q).split(/\s+/).filter(Boolean).every((w) => cap._search.includes(w));
  }
  const results = (q = state.q, filters = state.filters) => state.caps.filter((c) => matches(c, q, filters));
  const hasFilter = (filters) => FILTERS.some((f) => filters[f.key]);

  // Options for one filter, sorted by number of caps then alphabet.
  function optionsFor(key) {
    const counts = new Map();
    for (const c of state.caps) if (c[key]) counts.set(c[key], (counts.get(c[key]) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || byAlpha(a[0], b[0])).map(([v]) => v);
  }

  // ------------------------------------------------------------------
  // URL state (so a filtered view can be shared)
  // ------------------------------------------------------------------
  function readURL() {
    const p = new URLSearchParams(location.search);
    state.q = p.get("q") || "";
    for (const f of FILTERS) state.filters[f.key] = p.get(f.key) || "";
  }
  function writeURL() {
    const p = new URLSearchParams();
    if (state.q) p.set("q", state.q);
    for (const f of FILTERS) if (state.filters[f.key]) p.set(f.key, state.filters[f.key]);
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  }

  // ------------------------------------------------------------------
  // Rendering — listing
  // ------------------------------------------------------------------
  const grid = $("#results");
  const moreBtn = $("#more");
  const endNote = $("#end-note");

  function tagInfo(cap) {
    return el("div", { class: "cap__info" },
      el("div", { class: "tag-head" },
        el("div", { class: "tag-head__label", text: cap.product || "Unknown" }),
        el("div", { class: "tag-head__edge" })),
      el("div", { class: "tag-body" },
        el("div", { class: "tag-row" },
          el("div", { class: "tag-row__k", text: "BRAND" }),
          el("div", { class: "tag-row__v", text: cap.brand || "—" })),
        el("div", { class: "tag-row" },
          el("div", { class: "tag-row__k", text: "COUNTRY" }),
          el("div", { class: "tag-row__v", text: cap.country || "—" }))));
  }

  function capImg(cap, alt) {
    const img = el("img", { src: cap.image || PLACEHOLDER, alt, loading: "lazy", decoding: "async" });
    img.addEventListener("error", () => { if (!img.src.endsWith(PLACEHOLDER)) img.src = PLACEHOLDER; }, { once: true });
    return img;
  }

  function capCard(cap) {
    const label = [cap.brand, cap.product, cap.country].filter(Boolean).join(", ");
    return el("button", { class: "cap", type: "button", "data-id": cap.id, "aria-label": `Cap ${cap.id}: ${label}`, onclick: (e) => openDetail(cap, e.currentTarget) },
      el("div", { class: "cap__img" }, capImg(cap, "")),
      tagInfo(cap));
  }

  function skeleton(n) {
    grid.classList.remove("is-empty");
    grid.replaceChildren(el("div", { class: "results__grid" }, Array.from({ length: n }, () =>
      el("div", { class: "cap cap--loading", "aria-hidden": "true" },
        el("div", { class: "cap__img" }, el("div")),
        el("div", { class: "cap__info" },
          el("div", { class: "tag-head" }, el("div", { class: "tag-head__label" }), el("div", { class: "tag-head__edge" })),
          el("div", { class: "tag-body" }, el("div", { class: "skeleton-line" }), el("div", { class: "skeleton-line" })))))));
  }

  function renderList() {
    const list = results();
    const visible = list.slice(0, state.shown);

    if (!list.length) {
      grid.classList.add("is-empty");
      grid.replaceChildren(el("div", { class: "empty" },
        el("img", { src: "assets/cap-not-found.png", alt: "" }),
        el("p", { class: "empty__title", text: "No cap found" }),
        el("p", { class: "empty__text", text: "Try different keyword or remove some of your filter selection (if any)" })));
    } else {
      grid.classList.remove("is-empty");
      grid.replaceChildren(el("div", { class: "results__grid" }, visible.map(capCard)));
    }
    moreBtn.hidden = visible.length >= list.length;
    endNote.hidden = !list.length || visible.length < list.length || list.length <= CFG.pageSize;
  }

  function renderApplied() {
    const box = $("#applied");
    const chips = FILTERS.filter((f) => state.filters[f.key]).map((f) =>
      el("button", {
        class: "input-chip", type: "button", "aria-label": `Remove ${f.label} filter`,
        onclick: () => { state.filters[f.key] = ""; update(); },
      }, el("span", { text: `${f.label}: ${state.filters[f.key]}` }), icon("i-x", 20)));
    box.replaceChildren(...chips);
    box.hidden = !chips.length;
    $("#filter-open").classList.toggle("is-active", chips.length > 0);
  }

  function update({ resetPage = true } = {}) {
    if (resetPage) state.shown = CFG.pageSize;
    renderApplied();
    renderList();
    writeURL();
  }

  function renderStats() {
    const fmt = (n) => n.toLocaleString("de-DE");
    const since = new Date(CFG.collectingSince);
    const days = Math.max(0, Math.floor((Date.now() - since.getTime()) / 86400000));
    const countries = new Set(state.caps.map((c) => c.country).filter((c) => c && !/^multiple/i.test(c)));
    $("#stat-days").textContent = isNaN(days) ? "–" : fmt(days);
    $("#stat-caps").textContent = fmt(state.caps.length);
    $("#stat-countries").textContent = fmt(countries.size);
  }

  // ------------------------------------------------------------------
  // Modals
  // ------------------------------------------------------------------
  // Overlays animate in via .is-open and out via .is-closing, staying rendered
  // until the exit animation has finished; keep CLOSE_MS in sync with styles.css.
  const CLOSE_MS = 220;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let lastFocus = null;

  // Locking scroll removes a classic scrollbar; pad the body by its width so
  // the page behind the overlay doesn't jump sideways.
  function lockScroll() {
    if (document.body.classList.contains("is-locked")) return;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    if (gap > 0) document.body.style.paddingRight = gap + "px";
    document.body.classList.add("is-locked");
  }
  function unlockScroll() {
    if (document.querySelector(".overlay.is-open")) return;
    document.body.classList.remove("is-locked");
    document.body.style.paddingRight = "";
  }

  function openModal(id) {
    lastFocus = document.activeElement;
    const m = $("#" + id);
    clearTimeout(m._hideTimer);
    m.classList.remove("is-closing");
    m.hidden = false;
    m.classList.add("is-open");
    lockScroll();
    const focusable = m.querySelector("[data-close], button, input");
    focusable && focusable.focus({ preventScroll: true });
  }
  function closeModal(id) {
    const m = $("#" + id);
    if (!m.classList.contains("is-open")) return;
    // a modal may prepare its own exit (and duration) while its open styles still apply
    const exitMs = m._beforeClose ? m._beforeClose() : CLOSE_MS;
    m.classList.remove("is-open");
    m.classList.add("is-closing");
    m._hideTimer = setTimeout(() => {
      m.hidden = true;
      m.classList.remove("is-closing");
      unlockScroll();  // after the exit, so the scrollbar doesn't pop back mid-animation
    }, reducedMotion.matches ? 0 : exitMs);
    lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
  }
  document.querySelectorAll(".overlay").forEach((ov) => {
    ov.addEventListener("click", (e) => {
      if (e.target === ov || e.target.closest("[data-close]")) closeModal(ov.id);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = [...document.querySelectorAll(".overlay.is-open")].pop();
    if (open) closeModal(open.id);
  });

  // Cap detail
  //
  // The card grows out of the cap's cell and shrinks back into it: a uniform
  // scale (so the text never stretches) from the cell's centre, passed to the
  // CSS keyframes as --from-x/--from-y/--from-s. If the cell isn't on screen,
  // or motion is reduced, the card pops from the centre like the other modals.
  const FROM_CELL_EXIT_MS = 280;
  const onScreen = (r) => r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;

  // Offset and scale that put the card, centred and shrunk to fit, over the cell.
  function setCardOrigin(card, cell) {
    const c = cell.getBoundingClientRect();
    if (!onScreen(c)) return false;
    const r = card.getBoundingClientRect();  // scaling around the centre keeps the centre put
    const scale = Math.min(c.width / card.offsetWidth, c.height / card.offsetHeight);
    card.style.setProperty("--from-x", `${c.left + c.width / 2 - (r.left + r.width / 2)}px`);
    card.style.setProperty("--from-y", `${c.top + c.height / 2 - (r.top + r.height / 2)}px`);
    card.style.setProperty("--from-s", scale.toFixed(4));
    return true;
  }

  function renderDetail(cap) {
    const rows = [["ID", cap.id], ["PRODUCT", cap.product], ["BRAND", cap.brand], ["COUNTRY", cap.country],
      ["TEXT", cap.text], ["NOTE", cap.note]];  // visual tags are searchable but not shown
    $("#detail-card").replaceChildren(el("div", { class: "dtable" },
      el("div", { class: "dtable__head" },
        el("h2", { class: "dtable__title", id: "detail-title", text: "Cap detail" }),
        el("div", { class: "dtable__logo" }, el("img", { src: "assets/logo.png", alt: "" }))),
      el("div", { class: "dtable__body" },
        el("div", { class: "dtable__img" }, capImg(cap, `Cap ${cap.id}`)),
        el("div", { class: "dtable__rows" }, rows.map(([k, v]) =>
          el("div", { class: "drow" },
            el("div", { class: "drow__k", text: k }),
            el("div", { class: "drow__v", text: v || "—" })))))));
  }

  // The caps the detail card steps through (the current results, in grid order)
  // and which one is showing.
  const nav = { list: [], index: -1 };
  const cellFor = (cap) => grid.querySelector(`.cap[data-id="${CSS.escape(cap.id)}"]`);

  function openDetail(cap, cell) {
    nav.list = results();
    nav.index = nav.list.indexOf(cap);
    renderDetail(cap);
    const detail = $("#detail");
    const card = $("#detail .detail");
    // lay the card out (still invisible) so it can be measured before animating:
    // stop any exit still running and lock scroll first (hiding a classic
    // scrollbar re-centres the overlay)
    clearTimeout(detail._hideTimer);
    detail.classList.remove("is-closing");
    lockScroll();
    detail.hidden = false;
    card.scrollTop = 0;
    const fromCell = !!cell && !reducedMotion.matches && setCardOrigin(card, cell);
    detail.classList.toggle("from-cell", fromCell);
    detail._beforeClose = () => {
      // shrink back into the cell of the cap now showing (it may have been swiped to)
      const current = nav.list[nav.index];
      const target = current && cellFor(current);
      const back = !reducedMotion.matches && !!target && setCardOrigin(card, target);
      detail.classList.toggle("from-cell", back);
      return back ? FROM_CELL_EXIT_MS : CLOSE_MS;
    };
    openModal("detail");
  }

  // ------------------------------------------------------------------
  // Cap detail: swipe (or ←/→) to the previous / next cap
  // ------------------------------------------------------------------
  const SWIPE_DISTANCE = 70;   // px, or a quick flick:
  const SWIPE_VELOCITY = 0.4;  // px/ms
  let swapping = false;

  // Make sure a cap's cell exists in the grid (open more pages behind the
  // overlay if needed) so the card can shrink back into it on close.
  function revealInGrid(index) {
    if (index < state.shown) return;
    state.shown = Math.ceil((index + 1) / CFG.pageSize) * CFG.pageSize;
    renderList();
  }

  async function showSibling(dir, fromOffset = 0) {
    const card = $("#detail .detail");
    const next = nav.index + dir;
    if (swapping) return;
    if (next < 0 || next >= nav.list.length) {  // nothing that way: nudge and settle back
      const frames = fromOffset
        ? [{ translate: `${fromOffset}px 0` }, { translate: "0 0" }]                                  // released mid-drag: settle back
        : [{ translate: "0 0" }, { translate: `${-dir * 24}px 0`, offset: 0.4 }, { translate: "0 0" }]; // arrow key: small nudge
      await card.animate(frames, { duration: reducedMotion.matches ? 0 : 260, easing: "ease-out" }).finished.catch(() => {});
      card.style.translate = "";
      return;
    }
    swapping = true;
    const width = card.offsetWidth;
    if (!reducedMotion.matches) {
      await card.animate([{ translate: `${fromOffset}px 0`, opacity: 1 }, { translate: `${-dir * width * 0.6}px 0`, opacity: 0 }],
        { duration: 160, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
    }
    nav.index = next;
    revealInGrid(next);
    renderDetail(nav.list[next]);
    card.scrollTop = 0;
    card.style.translate = "";
    card.getAnimations().forEach((a) => { if (!a.animationName) a.cancel(); });  // drop the slide-out, keep the CSS open animation
    if (!reducedMotion.matches) {
      await card.animate([{ translate: `${dir * width * 0.6}px 0`, opacity: 0 }, { translate: "0 0", opacity: 1 }],
        { duration: 280, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" }).finished.catch(() => {});
    }
    swapping = false;
  }

  (function swipeDetail() {
    const card = $("#detail .detail");
    let start = null;  // { x, y, t, axis }
    card.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" || swapping) return;
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null, dx: 0 };
    });
    card.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.axis && Math.hypot(dx, dy) > 8) {
        start.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (start.axis === "x") card.setPointerCapture(e.pointerId);  // keep following outside the card
      }
      if (start.axis !== "x") return;
      const atEnd = (dx > 0 && nav.index <= 0) || (dx < 0 && nav.index >= nav.list.length - 1);
      start.dx = atEnd ? dx * 0.25 : dx;  // resist past the first / last cap
      card.style.translate = `${start.dx}px 0`;
    });
    const end = (e) => {
      if (!start) return;
      const { axis, dx, t } = start;
      start = null;
      if (axis !== "x") return;
      const fast = Math.abs(dx) / Math.max(1, e.timeStamp - t) > SWIPE_VELOCITY;
      if (e.type !== "pointercancel" && (Math.abs(dx) > SWIPE_DISTANCE || (fast && Math.abs(dx) > 20))) {
        showSibling(dx < 0 ? 1 : -1, dx);  // dx < 0: swiped left → next cap
      } else {
        card.animate([{ translate: `${dx}px 0` }, { translate: "0 0" }], { duration: 200, easing: "ease-out" });
        card.style.translate = "";
      }
    };
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
    // Once a drag is horizontal, keep the browser from treating it as a scroll:
    // otherwise a quick swipe leaves a "fling" that swallows the next tap.
    card.addEventListener("touchmove", (e) => { if (start && start.axis === "x") e.preventDefault(); }, { passive: false });
  })();

  document.addEventListener("keydown", (e) => {
    if (!$("#detail").classList.contains("is-open") || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") { e.preventDefault(); showSibling(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); showSibling(-1); }
  });

  // ------------------------------------------------------------------
  // Filter sheet
  // ------------------------------------------------------------------
  const sheet = {
    draft: {},
    expanded: {},
    query: {},
  };

  function flagStyle(country) {
    if (/^multiple countries$/i.test(country)) return 'background-image:url("assets/flag-multiple.svg")';
    const code = state.countryCodes[country];
    return code ? `background-image:url("https://flagcdn.com/w80/${code.toLowerCase()}.png")` : null;
  }

  function moreLink(key, open) {
    return el("button", {
      class: "more-link" + (open ? " is-open" : ""), type: "button", "aria-expanded": String(open),
      onclick: () => { sheet.expanded[key] = !open; renderSection(key); },
    }, el("span", { text: open ? "View less" : "View more" }), icon("i-chevron", 20));
  }

  function toggleDraft(key, value) {
    sheet.draft[key] = sheet.draft[key] === value ? "" : value;  // single selection; tap again to unselect
    for (const f of FILTERS) renderSection(f.key);  // every section's counts depend on the other selections
    renderApplyButton();
  }

  // How many caps each option of `key` would give, with the search and the
  // other sections' selections applied — the number "View N results" would show.
  function optionCounts(key) {
    const counts = new Map();
    for (const c of results(state.q, { ...sheet.draft, [key]: "" })) counts.set(c[key], (counts.get(c[key]) || 0) + 1);
    return counts;
  }

  function sectionContent(f) {
    const counts = optionCounts(f.key);
    const count = (v) => counts.get(v) || 0;
    // most caps first *given the other selections*, so after picking a country its
    // brands come first; overall size then alphabet break ties (optionsFor's order)
    const all = optionsFor(f.key).map((v, i) => [v, i]).sort((a, b) => count(b[0]) - count(a[0]) || a[1] - b[1]).map(([v]) => v);
    const selected = sheet.draft[f.key];
    const open = !!sheet.expanded[f.key];
    const label = (v) => el("span", {}, v, el("span", { class: "opt-count", text: ` (${count(v).toLocaleString("de-DE")})` }));
    // an option that would leave nothing is shown muted and can't be picked (unless it is the current pick)
    const dead = (v) => count(v) === 0 && v !== selected;

    if (f.kind === "chips") {
      const items = all.length > CHIP_LIMIT && !open ? all.slice(0, CHIP_LIMIT) : all;
      const chips = el("div", { class: "chips" }, items.map((v) =>
        el("button", { class: "chip", type: "button", "aria-pressed": String(v === selected), disabled: dead(v), onclick: () => toggleDraft(f.key, v) },
          v === selected ? icon("i-check", 20) : null, label(v))));
      return [chips, all.length > CHIP_LIMIT ? moreLink(f.key, open) : null];
    }

    const q = sheet.query[f.key] || "";
    let items, showMore = false;
    if (q) {
      const fq = fold(q);
      items = all.filter((v) => fold(v).includes(fq)).sort(byAlpha);
    } else if (all.length > LIST_LIMIT) {
      items = open ? all : all.slice(0, LIST_COLLAPSED);
      showMore = true;
    } else items = all;
    // keep the selected option visible even when collapsed
    if (selected && !q && !items.includes(selected)) items = [selected, ...items];

    const opts = el("div", { class: "opts", role: "radiogroup", "aria-label": f.title },
      items.length ? items.map((v) =>
        el("button", { class: "opt", type: "button", role: "radio", "aria-checked": String(v === selected), disabled: dead(v), onclick: () => toggleDraft(f.key, v) },
          f.flags ? el("span", { class: "opt__flag", style: flagStyle(v), "aria-hidden": "true" }) : null,
          el("span", { class: "opt__label" }, label(v)),
          el("span", { class: "radio", "aria-hidden": "true" })))
        : el("div", { class: "opt__empty", text: "No option found" }));
    return [opts, showMore ? moreLink(f.key, open) : null];
  }

  function searchField(f) {
    const input = el("input", { type: "search", placeholder: f.placeholder, autocomplete: "off", "aria-label": f.placeholder, value: sheet.query[f.key] || "" });
    const clear = el("button", { class: "field__clear", type: "button", "aria-label": "Clear", hidden: !sheet.query[f.key] }, icon("i-x", 20));
    let timer;
    const apply = () => { sheet.query[f.key] = input.value.trim(); renderSection(f.key); clear.hidden = !input.value; };
    input.addEventListener("input", () => { clear.hidden = !input.value; clearTimeout(timer); timer = setTimeout(apply, SEARCH_DELAY); });
    // Leaving the input returns the initial list (per spec). Delay so a click on a result still lands.
    input.addEventListener("blur", () => setTimeout(() => {
      if (document.activeElement === input) return;
      clearTimeout(timer);
      if (sheet.query[f.key] || input.value) { input.value = ""; sheet.query[f.key] = ""; clear.hidden = true; renderSection(f.key); }
    }, 200));
    clear.addEventListener("mousedown", (e) => e.preventDefault());
    clear.addEventListener("click", () => { input.value = ""; apply(); input.focus(); });
    return el("label", { class: "field" }, (() => { const s = icon("i-search", 20); s.classList.add("field__icon"); return s; })(), input, clear);
  }

  function renderSection(key) {
    const f = FILTERS.find((x) => x.key === key);
    const content = $(`#fsec-${key} .fsec__content`);
    // Keep the search field node in place: detaching it would blur the input.
    for (const child of [...content.children]) if (!child.classList.contains("field")) child.remove();
    content.append(...sectionContent(f).filter(Boolean));
  }

  function renderSheet() {
    $("#filter-body").replaceChildren(...FILTERS.map((f) =>
      el("section", { class: "fsec", id: `fsec-${f.key}` },
        el("h3", { class: "fsec__title", text: f.title }),
        el("div", { class: "fsec__content" }, f.kind === "list" ? searchField(f) : null, sectionContent(f)))));
    renderApplyButton();
  }

  function renderApplyButton() {
    const btn = $("#filter-apply");
    if (!hasFilter(sheet.draft)) { btn.textContent = "View result"; btn.disabled = false; return; }
    const n = results(state.q, sheet.draft).length;
    btn.textContent = n ? `View ${n.toLocaleString("de-DE")} result${n > 1 ? "s" : ""}` : "No result";
    btn.disabled = n === 0;
  }

  $("#filter-open").addEventListener("click", () => {
    sheet.draft = { ...state.filters };
    sheet.expanded = {};
    sheet.query = {};
    renderSheet();
    openModal("filter");
    $("#filter-body").scrollTop = 0;
  });
  $("#filter-reset").addEventListener("click", () => {
    for (const f of FILTERS) sheet.draft[f.key] = "";
    sheet.query = {};
    renderSheet();
  });
  $("#filter-apply").addEventListener("click", () => {
    state.filters = { ...sheet.draft };
    closeModal("filter");
    update();
  });

  // ------------------------------------------------------------------
  // Search bar, nav, footer
  // ------------------------------------------------------------------
  const qInput = $("#q");
  const qClear = $("#q-clear");
  let qTimer;
  qInput.addEventListener("input", () => {
    qClear.hidden = !qInput.value;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { state.q = qInput.value.trim(); update(); }, SEARCH_DELAY);
  });
  qInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { clearTimeout(qTimer); state.q = qInput.value.trim(); update(); qInput.blur(); }
  });
  qClear.addEventListener("click", () => {
    qInput.value = ""; qClear.hidden = true; state.q = ""; update(); qInput.focus();
  });

  moreBtn.addEventListener("click", () => {
    state.shown += CFG.pageSize;
    renderList();
  });

  $("#menu-open").addEventListener("click", () => openModal("menu"));
  $("#menu").addEventListener("click", (e) => { if (e.target.closest("a")) closeModal("menu"); });

  for (const id of ["nav-analytics", "menu-analytics"]) $("#" + id).href = CFG.nav.analytics;
  for (const id of ["nav-story", "menu-story"]) $("#" + id).href = CFG.nav.myStory;
  for (const id of ["nav-contact", "menu-contact"]) $("#" + id).href = CFG.nav.contact;
  const email = $("#c-email");
  email.href = `mailto:${CFG.contact.email}`;
  email.textContent = CFG.contact.email;
  $("#c-linkedin").href = CFG.contact.linkedin;
  $("#c-behance").href = CFG.contact.behance;
  $("#footer-text").textContent = CFG.footerText;

  // ------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------
  // iOS Safari only applies :active while touching if a touch listener exists.
  document.addEventListener("touchstart", () => {}, { passive: true });


  readURL();
  qInput.value = state.q;
  qClear.hidden = !state.q;
  skeleton(CFG.pageSize);
  loadData()
    .then(() => {
      // drop filter values from the URL that no longer exist in the data
      for (const f of FILTERS) if (state.filters[f.key] && !state.caps.some((c) => c[f.key] === state.filters[f.key])) state.filters[f.key] = "";
      renderStats();
      update();
    })
    .catch((err) => {
      console.error(err);
      grid.classList.add("is-empty");
      grid.replaceChildren(el("div", { class: "empty" },
        el("img", { src: "assets/cap-not-found.png", alt: "" }),
        el("p", { class: "empty__title", text: "Could not load the collection" }),
        el("p", { class: "empty__text", text: "Please refresh the page in a moment." })));
    });
})();
