/* UI: store room → department → product, the simple view toggle, quick look,
   product page, the receipt (bag + checkout), and the router. */
(function () {
  const CR = window.CR;
  const $ = (s, r = document) => r.querySelector(s);
  const ui = (CR.ui = {});
  const body = document.body;

  /* ================================================================ BAG */
  const KEY = "carrousel.bag.v1";
  const bag = {
    items: [],
    load() {
      try { this.items = JSON.parse(localStorage.getItem(KEY) || "[]").filter((x) => CR.byId[x.id]); }
      catch (_) { this.items = []; }
    },
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(this.items)); } catch (_) {}
      ui.renderBag();
    },
    add(id, option) {
      const hit = this.items.find((x) => x.id === id && x.option === option);
      if (hit) hit.qty = Math.min(9, hit.qty + 1);
      else this.items.push({ id, option, qty: 1 });
      this.save();
      ui.bump();
    },
    setQty(k, q) {
      if (q <= 0) this.items.splice(k, 1);
      else this.items[k].qty = Math.min(9, q);
      this.save();
    },
    count() { return this.items.reduce((a, x) => a + x.qty, 0); },
    totalUSD() { return this.items.reduce((a, x) => a + CR.byId[x.id].priceUSD * x.qty, 0); },
  };
  CR.bag = bag;

  ui.bump = () => {
    const b = $("#bagBtn");
    b.classList.remove("bump");
    void b.offsetWidth;
    b.classList.add("bump");
  };

  /* ============================================================ RECEIPT */
  // one receipt number per visit
  const receiptNo = (() => {
    try {
      let n = sessionStorage.getItem("carrousel.rno");
      if (!n) sessionStorage.setItem("carrousel.rno", (n = String(100000 + Math.floor(Math.random() * 899999))));
      return n;
    } catch (_) { return "104213"; }
  })();

  function barcode(seed) {
    let x = 0;
    for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((x = (x * 1103515245 + 12345) >>> 0) / 4294967296);
    let pos = 0, bars = "";
    while (pos < 236) {
      const w = 1 + Math.floor(rnd() * 3.2), gap = 1 + Math.floor(rnd() * 2.4);
      bars += `<rect x="${pos}" y="0" width="${w}" height="44"/>`;
      pos += w + gap;
    }
    return `<svg class="rc-barcode" viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
  }

  const stamp = () => {
    const d = new Date();
    const date = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    return `${date} · ${time}`;
  };

  ui.renderBag = () => {
    const n = bag.count();
    const badge = $("#bagCount");
    badge.textContent = n;
    badge.hidden = n === 0;
    $("#bagBtn").setAttribute("aria-label", `Bag, ${n} item${n === 1 ? "" : "s"}`);
    const rc = $("#receipt");
    const head = `
      <header class="rc-head">
        <b class="rc-shop">Carrousel</b>
        <span>A curated collection</span>
        <span>Receipt ${receiptNo} · ${stamp()}</span>
      </header>`;
    if (!bag.items.length) {
      rc.innerHTML = `${head}<hr>
        <p class="rc-empty">Nothing on this receipt yet.</p>
        <button class="rc-link" data-close-bag>Keep looking</button>
        <hr>${barcode(receiptNo)}<p class="rc-foot">Thank you for stopping by.</p>`;
      return;
    }
    const cur = new Set(bag.items.map((x) => CR.byId[x.id].currency));
    const mixed = cur.size > 1;
    const lines = bag.items
      .map((x, k) => {
        const p = CR.byId[x.id];
        return `<li>
          <span class="rc-n">${String(k + 1).padStart(2, "0")}</span>
          <div class="rc-item">
            <a href="#/p/${p.id}">${CR.esc(p.name)}</a>
            <small>${CR.esc(p.brand)}${x.option ? " · " + CR.esc(x.option) : ""}</small>
            <span class="rc-qty" data-k="${k}">
              <button data-q="-1" aria-label="One fewer">−</button><span>${x.qty}</span><button data-q="1" aria-label="One more">+</button>
              <button class="rc-rm" data-rm="${k}">Remove</button>
            </span>
          </div>
          <span class="rc-amt">${CR.money(p.price * x.qty, p.currency)}</span>
        </li>`;
      })
      .join("");
    const total = (mixed ? "≈ " : "") + CR.money(Math.round(bag.totalUSD() * 100) / 100, "USD");
    rc.innerHTML = `${head}<hr>
      <ol class="rc-lines">${lines}</ol>
      <hr>
      <dl class="rc-sums">
        <div><dt>Items</dt><dd>${n}</dd></div>
        <div><dt>Shipping</dt><dd>Set by each house</dd></div>
        ${mixed ? `<div><dt>Note</dt><dd>Converted to USD</dd></div>` : ""}
      </dl>
      <div class="rc-total"><span>Total</span><b>${total}</b></div>
      <button class="rc-pay" id="checkoutBtn">Checkout <span aria-hidden="true">→</span></button>
      ${barcode(receiptNo + n)}
      <p class="rc-foot">Thank you for stopping by.</p>`;
  };

  ui.openBag = () => {
    ui.closeQuick();
    ui.renderBag();
    body.classList.add("bag-open");
    $("#bagPanel").setAttribute("aria-hidden", "false");
  };
  ui.closeBag = () => {
    body.classList.remove("bag-open");
    $("#bagPanel").setAttribute("aria-hidden", "true");
  };

  // Carrousel curates; each house sells its own pieces, so checkout lists where to pay.
  ui.checkout = () => {
    const groups = {};
    bag.items.forEach((x) => {
      const p = CR.byId[x.id];
      (groups[p.store] = groups[p.store] || []).push({ p, x });
    });
    const rc = $("#receipt");
    rc.querySelector(".rc-lines").outerHTML = `<div class="rc-pay-list">
      <p class="rc-note">Each house ships its own pieces. Finish each one on the maker's site.</p>
      ${Object.entries(groups)
        .map(([store, rows]) => `<section><h4>${CR.esc(store)}</h4>${rows
          .map(({ p, x }) => `<a href="${p.url}" target="_blank" rel="noopener">
            <span>${CR.esc(p.name)}<small>${x.option ? CR.esc(x.option) + " · " : ""}Qty ${x.qty}</small></span>
            <em>Pay ↗</em></a>`)
          .join("")}</section>`)
        .join("")}
      <button class="rc-link" data-receipt-back>← Back to receipt</button>
    </div>`;
    const btn = rc.querySelector("#checkoutBtn");
    if (btn) btn.remove();
  };

  /* ========================================================= OPTIONS */
  function optionsHTML(p, prefix) {
    const o = p.options;
    if (!o || !o.values || !o.values.length) return "";
    const one = o.values.length === 1;
    return `<div class="opts" data-prefix="${prefix}">
      <div class="opts-head"><span>${CR.esc(one ? o.label || "Option" : "Choose " + (o.label || "option").toLowerCase())}</span><em class="opts-msg"></em></div>
      <div class="chips">${o.values
        .map((v) => `<button class="chip${v.available ? "" : " out"}${one && v.available ? " on" : ""}" ${v.available ? "" : "disabled"} data-v="${CR.esc(v.label)}">${CR.esc(v.label)}</button>`)
        .join("")}</div></div>`;
  }
  function bindOptions(root) {
    root.querySelectorAll(".chips").forEach((c) =>
      c.addEventListener("click", (e) => {
        const b = e.target.closest(".chip");
        if (!b || b.disabled) return;
        c.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === b));
        const o = root.querySelector(".opts");
        o.classList.remove("need");
        o.querySelector(".opts-msg").textContent = "";
      })
    );
  }
  function addFrom(root, p, btn) {
    const opts = root.querySelector(".opts");
    let option = null;
    if (opts) {
      const on = opts.querySelector(".chip.on");
      if (!on) {
        opts.classList.remove("need");
        void opts.offsetWidth;
        opts.classList.add("need");
        opts.querySelector(".opts-msg").textContent = "Pick one first";
        return false;
      }
      option = on.dataset.v;
    }
    bag.add(p.id, option);
    btn.classList.add("added");
    btn.innerHTML = `Added <span class="tick">✓</span>`;
    clearTimeout(btn._t);
    btn._t = setTimeout(() => {
      btn.classList.remove("added");
      btn.textContent = "Add to bag";
    }, 2000);
    return true;
  }
  const allSoldOut = (p) => p.options && p.options.values.length > 0 && p.options.values.every((v) => !v.available);
  Object.assign(ui, { optionsHTML, bindOptions, addFrom });

  /* ========================================================= QUICK LOOK */
  let quickState = null;
  ui.quick = (p, fromImg, scene) => {
    const q = $("#quick");
    quickState = { p, scene, ret: document.activeElement };
    q.className = `quick cat-${p.category}`;
    $("#quickHero").innerHTML = `<div class="qh-wrap"><img src="${CR.asset(p.cut)}" alt="${CR.esc(p.brand + " " + p.name)}"></div>`;
    $("#quickCard").innerHTML = `
      <span class="q-kind">${CR.esc(CR.kind(p))} · ${CR.esc(p.brand)}</span>
      <h2 class="q-name">${CR.esc(p.name)}</h2>
      <div class="q-price">${CR.price(p)}${p.mrp ? ` <s>${CR.money(p.mrp, p.currency)}</s>` : ""}</div>
      ${optionsHTML(p, "q")}
      <button class="btn-primary q-add" ${allSoldOut(p) ? "disabled" : ""}>${allSoldOut(p) ? "Sold out" : "Add to bag"}</button>
      <div class="q-links">
        <a href="#/p/${p.id}" class="q-more">View details →</a>
        <button class="q-viewbag" data-open-bag>See receipt</button>
      </div>`;
    const card = $("#quickCard");
    card.classList.remove("did-add");
    bindOptions(card);
    card.querySelector(".q-add").addEventListener("click", (e) => {
      if (addFrom(card, p, e.currentTarget)) card.classList.add("did-add");
    });
    const hero = $("#quickHero img");
    body.classList.add("quick-open");
    q.setAttribute("aria-hidden", "false");
    if (fromImg && !CR.reducedMotion) {
      const a = fromImg.getBoundingClientRect();
      requestAnimationFrame(() => {
        const b = hero.getBoundingClientRect();
        if (!b.width || !a.width) return;
        hero.animate(
          [
            { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`, transformOrigin: "0 0" },
            { transform: "none", transformOrigin: "0 0" },
          ],
          { duration: 640, easing: "cubic-bezier(.22,1,.36,1)" }
        );
      });
    }
    card.setAttribute("tabindex", "-1");
    setTimeout(() => card.focus({ preventScroll: true }), 80);
  };
  ui.closeQuick = () => {
    if (!body.classList.contains("quick-open")) return;
    body.classList.remove("quick-open");
    $("#quick").setAttribute("aria-hidden", "true");
    if (quickState && quickState.ret && quickState.ret.focus) quickState.ret.focus({ preventScroll: true });
    quickState = null;
  };
  ui.quickStep = (dir) => {
    if (!quickState) return;
    const { p, scene } = quickState;
    const list = scene.items;
    const next = list[CR.mod(list.indexOf(p) + dir, list.length)];
    if (scene.loop && scene.cat !== "bags") scene.loop.goTo(list.indexOf(next));
    const hero = $("#quickHero");
    hero.classList.remove("slide-l", "slide-r");
    void hero.offsetWidth;
    hero.classList.add(dir > 0 ? "slide-r" : "slide-l");
    ui.quick(next, null, scene);
  };

  /* ======================================================== PRODUCT PAGE */
  ui.showProduct = (p) => {
    const page = $("#pdp");
    const d = p.description || {};
    const gal = p.images.map((src, k) => `<figure class="g-slide"><img src="${CR.asset(src)}" alt="${CR.esc(p.name)}, photo ${k + 1}" ${k ? 'loading="lazy"' : ""}></figure>`).join("");
    const thumbs = p.images.map((src, k) => `<button class="g-thumb${k ? "" : " on"}" data-k="${k}" aria-label="Photo ${k + 1}"><img src="${CR.asset(src)}" alt=""></button>`).join("");
    const soldOut = allSoldOut(p);
    const related = CR.byCat(p.category).filter((x) => x.id !== p.id);
    const start = CR.mod(related.findIndex((x) => x.brand !== p.brand), related.length);
    const recs = [...related.slice(start), ...related.slice(0, start)].slice(0, 4);
    const label = CR.CATS.find((c) => c.key === p.category).label;
    page.innerHTML = `
      <div class="pdp-top"><button class="pdp-back" data-back><span aria-hidden="true">←</span> ${CR.esc(label)}</button></div>
      <div class="pdp-grid">
        <div class="gallery">
          <div class="g-track" tabindex="0" aria-label="Photos">${gal}</div>
          <div class="g-thumbs">${thumbs}</div>
          <div class="g-dots">${p.images.map((_, k) => `<i class="${k ? "" : "on"}"></i>`).join("")}</div>
        </div>
        <div class="pdp-info">
          <span class="q-kind">${CR.esc(CR.kind(p))} · ${CR.esc(p.brand)}</span>
          <h1 class="pdp-name">${CR.esc(p.name)}</h1>
          <div class="pdp-price">${CR.price(p)}${p.mrp ? ` <s>${CR.money(p.mrp, p.currency)}</s>` : ""}
            ${p.currency !== "USD" ? `<small>≈ ${CR.money(Math.round(p.priceUSD), "USD")}</small>` : ""}</div>
          ${optionsHTML(p, "p")}
          <div class="pdp-buy">
            <button class="btn-primary pdp-add" ${soldOut ? "disabled" : ""}>${soldOut ? "Sold out" : "Add to bag"}</button>
            <a class="btn-ghost pdp-store" href="${p.url}" target="_blank" rel="noopener">View at ${CR.esc(p.store)} ↗</a>
          </div>
          <div class="pdp-desc">
            ${(d.paragraphs || []).map((t) => `<p>${CR.esc(t)}</p>`).join("")}
            ${d.bullets && d.bullets.length ? `<ul>${d.bullets.map((t) => `<li>${CR.esc(t)}</li>`).join("")}</ul>` : ""}
          </div>
          <dl class="pdp-meta">
            <div><dt>Sold by</dt><dd><a href="${p.url}" target="_blank" rel="noopener">${CR.esc(p.store)}</a></dd></div>
            <div><dt>Listed price</dt><dd>${CR.price(p)} (${p.currency})</dd></div>
            ${p.options && p.options.values.length ? `<div><dt>${CR.esc(p.options.label || "Options")}</dt><dd>${p.options.values.filter((v) => v.available).length} of ${p.options.values.length} available</dd></div>` : ""}
          </dl>
        </div>
      </div>
      <section class="recs">
        <h3>More ${CR.esc(label.toLowerCase())}</h3>
        <div class="rec-row">${recs
          .map((r) => `<a class="rec" href="#/p/${r.id}"><span class="rec-img"><img src="${CR.asset(r.cut)}" alt="" loading="lazy"></span><span class="rec-brand">${CR.esc(r.brand)}</span><span>${CR.esc(r.name)}</span><em>${CR.price(r)}</em></a>`)
          .join("")}</div>
      </section>
      <div class="buybar">
        <div><b>${CR.esc(p.name)}</b><span>${CR.price(p)}</span></div>
        <button class="btn-primary bb-add" ${soldOut ? "disabled" : ""}>${soldOut ? "Sold out" : "Add to bag"}</button>
      </div>`;
    const info = page.querySelector(".pdp-info");
    bindOptions(info);
    const add = (btn) => {
      if (!addFrom(info, p, btn)) info.querySelector(".opts").scrollIntoView({ behavior: "smooth", block: "center" });
    };
    info.querySelector(".pdp-add").addEventListener("click", (e) => add(e.currentTarget));
    page.querySelector(".bb-add").addEventListener("click", (e) => add(e.currentTarget));

    const track = page.querySelector(".g-track");
    const thumbsEl = page.querySelectorAll(".g-thumb"), dots = page.querySelectorAll(".g-dots i");
    const mark = (k) => {
      thumbsEl.forEach((t, j) => t.classList.toggle("on", j === k));
      dots.forEach((t, j) => t.classList.toggle("on", j === k));
    };
    track.addEventListener("scroll", () => mark(Math.round(track.scrollLeft / track.clientWidth)), { passive: true });
    thumbsEl.forEach((t) => t.addEventListener("click", () => track.scrollTo({ left: +t.dataset.k * track.clientWidth, behavior: "smooth" })));
    track.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.stopPropagation();
        track.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * track.clientWidth, behavior: "smooth" });
      }
    });
    const bar = page.querySelector(".buybar");
    new IntersectionObserver(([en]) => bar.classList.toggle("show", !en.isIntersecting && en.boundingClientRect.top < 0), { root: page })
      .observe(info.querySelector(".pdp-add"));

    page.scrollTop = 0;
    body.classList.add("pdp-open");
    page.setAttribute("aria-hidden", "false");
    document.title = `${p.brand} ${p.name} — Carrousel`;
    setTimeout(() => page.querySelector(".pdp-back").focus({ preventScroll: true }), 60);
  };
  ui.hideProduct = () => {
    if (!body.classList.contains("pdp-open")) return;
    body.classList.remove("pdp-open");
    $("#pdp").setAttribute("aria-hidden", "true");
    document.title = "Carrousel — a curated collection";
  };

  /* =========================================================== VIEWS
     view = "room" (the store) or "dept" (inside a department)
     mode = "display" (the 3D display) or "simple" (the editorial page)       */
  const scenes = {};
  let room = null, simple = null, current = null, view = null, cat = null;
  let mode = "display";
  try { mode = localStorage.getItem("carrousel.mode") || "display"; } catch (_) {}
  const lastIndex = {}; // remembered piece per department, shared by both modes
  ui.scenes = scenes;

  function sceneFor(c) {
    const s = (scenes[c] = scenes[c] || new CR.Scenes[c]($("#scenes"), c));
    s.ensure();
    return s;
  }

  // show the display or the simple page for department c (no camera work)
  function reveal(c, instant) {
    const prev = current;
    cat = c;
    body.dataset.cat = c;
    body.dataset.view = "dept";
    body.dataset.mode = mode;
    view = "dept";
    room.active = false;
    if (mode === "simple") {
      if (prev) hideScene(prev);
      current = null;
      simple.open(c, lastIndex[c] || 0);
      body.classList.add("simple-open");
    } else {
      body.classList.remove("simple-open");
      simple.el.setAttribute("aria-hidden", "true");
      const s = sceneFor(c);
      if (lastIndex[c] !== undefined && s.loop && c !== "bags") s.loop.goTo(lastIndex[c], true);
      if (prev && prev !== s) hideScene(prev);
      current = s;
      s.active = true;
      s.el.classList.add("active");
      if (!instant) {
        s.el.classList.add("enter");
        requestAnimationFrame(() => requestAnimationFrame(() => s.el.classList.remove("enter")));
      }
    }
    markPill();
    syncModeBtn();
  }

  function hideScene(s) {
    s.el.classList.remove("active");
    s.el.classList.add("leave");
    setTimeout(() => {
      s.el.classList.remove("leave");
      if (current !== s) s.active = false;
    }, 700);
  }

  function rememberIndex() {
    if (!cat) return;
    if (mode === "simple" && simple.items) lastIndex[cat] = simple.i;
    else if (current && current.loop && cat !== "bags") lastIndex[cat] = current.loop.center;
  }

  function enterDept(c, instant) {
    ui.closeQuick();
    if (view === "dept" && cat === c) return;
    rememberIndex();
    if (instant || !view) {
      room.snapTo(c);
      reveal(c, true);
      return;
    }
    if (view === "dept") { // department to department
      room.snapTo(c);
      reveal(c);
      return;
    }
    // from the store: walk up to the fixture, then hand over to the department
    body.dataset.view = "flying";
    markPill(c);
    room.flyIn(c, () => reveal(c));
  }

  function enterRoom(instant) {
    ui.closeQuick();
    rememberIndex();
    const from = cat;
    body.dataset.view = "room";
    body.classList.remove("simple-open");
    simple.el.setAttribute("aria-hidden", "true");
    if (current) hideScene(current);
    current = null;
    view = "room";
    room.active = true;
    markPill("store");
    syncModeBtn();
    if (from && !instant) room.flyOut(from);
    else if (!from) room.render();
    cat = null;
    body.dataset.cat = "store";
  }

  ui.setMode = (m) => {
    if (m === mode) return;
    rememberIndex();
    mode = m;
    try { localStorage.setItem("carrousel.mode", m); } catch (_) {}
    if (view === "dept") {
      const c = cat;
      if (m === "simple" && current) { hideScene(current); current = null; }
      cat = null;
      reveal(c);
    }
    syncModeBtn();
  };

  function syncModeBtn() {
    const b = $("#modeBtn");
    b.textContent = mode === "simple" ? "3D view" : "Simple view";
    b.setAttribute("aria-label", mode === "simple" ? "Switch to the 3D display" : "Switch to the simple view");
  }

  function markPill(key) {
    const k = key || cat || "store";
    document.querySelectorAll(".seg button").forEach((b) => {
      const on = b.dataset.cat === k;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on);
    });
    moveIndicator();
  }
  function moveIndicator() {
    const on = $(".seg button.on"), ind = $(".seg-ind");
    if (!on || !ind) return;
    ind.style.width = on.offsetWidth + "px";
    ind.style.transform = `translateX(${on.offsetLeft}px)`;
  }

  ui.go = (c) => (location.hash = "#/" + c);
  ui.current = () => current;

  /* =========================================================== ROUTER */
  ui.route = () => {
    const h = location.hash.replace(/^#\/?/, "");
    const [a, b] = h.split("/");
    if (a === "p" && CR.byId[b]) {
      const p = CR.byId[b];
      const q = $("#quick");
      q.classList.add("snap");
      ui.closeQuick();
      setTimeout(() => q.classList.remove("snap"), 60);
      ui.closeBag();
      if (cat !== p.category) enterDept(p.category, true);
      ui.showProduct(p);
      return;
    }
    ui.hideProduct();
    if (CR.Scenes[a]) enterDept(a, !view);
    else enterRoom(!view);
  };
  ui.back = () => {
    const p = location.hash.match(/^#\/p\/(.+)$/);
    const c = p && CR.byId[p[1]] ? CR.byId[p[1]].category : cat;
    location.hash = c ? "#/" + c : "#/";
  };

  /* =========================================================== BOOT */
  ui.init = () => {
    bag.load();
    ui.renderBag();

    room = new CR.Room($("#scenes"));
    simple = new CR.Simple($("#scenes"));
    document.addEventListener("simple:index", (e) => (lastIndex[e.detail.cat] = e.detail.i));

    $(".seg").innerHTML =
      `<i class="seg-ind" aria-hidden="true"></i>` +
      [{ key: "store", label: "Store" }, ...CR.CATS].map((c) => `<button role="tab" data-cat="${c.key}" aria-selected="false">${c.label}</button>`).join("");
    $(".seg").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-cat]");
      if (!b) return;
      location.hash = b.dataset.cat === "store" ? "#/" : "#/" + b.dataset.cat;
    });
    $("#modeBtn").addEventListener("click", () => ui.setMode(mode === "simple" ? "display" : "simple"));

    document.addEventListener("click", (e) => {
      // In-app links are hash routes. Inside Streamlit's srcdoc iframe a plain "#/…" href
      // resolves against the parent page and would reload the app, so route them here.
      const link = e.target.closest('a[href^="#/"]');
      if (link && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (link.closest("#receipt, .rec, .quick-card")) ui.closeBag();
        location.hash = link.getAttribute("href");
        return;
      }
      if (e.target.closest("#bagBtn") || e.target.closest("[data-open-bag]")) {
        return body.classList.contains("bag-open") ? ui.closeBag() : ui.openBag();
      }
      if (e.target.closest("[data-close-bag]") || e.target.closest(".bag-scrim")) return ui.closeBag();
      if (e.target.closest("[data-back]")) return ui.back();
      if (e.target.closest("[data-close-quick]")) return ui.closeQuick();
      if (e.target.closest("[data-quick-prev]")) return ui.quickStep(-1);
      if (e.target.closest("[data-quick-next]")) return ui.quickStep(1);
      if (e.target.closest("#checkoutBtn")) return ui.checkout();
      if (e.target.closest("[data-receipt-back]")) return ui.renderBag();
      const rm = e.target.closest("[data-rm]");
      if (rm) return bag.setQty(+rm.dataset.rm, 0);
      const qb = e.target.closest(".rc-qty button[data-q]");
      if (qb) {
        const k = +qb.parentElement.dataset.k;
        return bag.setQty(k, bag.items[k].qty + +qb.dataset.q);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (body.classList.contains("bag-open")) return ui.closeBag();
        if (body.classList.contains("quick-open")) return ui.closeQuick();
        if (body.classList.contains("pdp-open")) return ui.back();
        if (view === "dept") return (location.hash = "#/");
      }
      const busy = body.classList.contains("pdp-open") || body.classList.contains("bag-open");
      if (busy || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (body.classList.contains("quick-open")) {
        if (e.key === "ArrowRight") ui.quickStep(1);
        if (e.key === "ArrowLeft") ui.quickStep(-1);
        return;
      }
      const fwd = ["ArrowRight", "ArrowDown"].includes(e.key), back = ["ArrowLeft", "ArrowUp"].includes(e.key);
      if (view === "room") {
        if (fwd || back) { e.preventDefault(); room.key(fwd ? 1 : -1); }
        else if (e.key === "Enter" && !e.target.closest("button, a")) ui.go(room.facing());
        return;
      }
      if (view !== "dept") return;
      if (mode === "simple") {
        if (fwd || back) { e.preventDefault(); simple.key(fwd ? 1 : -1); }
        return;
      }
      const s = current;
      if (!s) return;
      if (fwd || back) { e.preventDefault(); s.loop.key(fwd ? 1 : -1); }
      else if (e.key === "Enter" && s.cat !== "bags" && !e.target.closest("button, a")) {
        const i = s.loop.center, node = s.nodes && s.nodes[i];
        s.open(i, node && (node.el || node.up));
      }
    });

    document.addEventListener("loop:touched", () => body.classList.add("touched"), { once: true });

    window.addEventListener("hashchange", ui.route);
    let rz;
    window.addEventListener("resize", () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        room.resize();
        if (view === "dept" && cat) room.snapTo(cat);
        Object.values(scenes).forEach((s) => s.built && s.resize());
        simple.layout();
        moveIndicator();
      }, 120);
    });

    ui.route();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveIndicator);
    if (window.ResizeObserver) new ResizeObserver(moveIndicator).observe($(".seg"));

    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (room.active) room.frame(dt);
      for (const s of Object.values(scenes)) if (s.active && s.built) s.frame(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    requestAnimationFrame(() => body.classList.add("ready"));
  };
})();
