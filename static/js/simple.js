/* Simple view: an editorial page per department. The chosen piece hangs in front,
   the rest recede along the rail behind it; details sit to the right. */
(function () {
  const CR = window.CR;
  const { clamp } = CR;
  const BACK = 5; // pieces visible behind the front one

  const ANCHOR = { clothes: "hang", bags: "peg", watches: "ledge", accessories: "ledge" };

  // "Gaia Shoulder Bag - Olive Plush Velvet" -> ["Gaia Shoulder Bag", "in Olive Plush Velvet"]
  function splitName(p) {
    const parts = p.name.split(/\s+[-–|]\s+/);
    if (parts.length > 1 && parts[1].length < 34) return [parts[0], "in " + parts.slice(1).join(" ")];
    return [p.name, "by " + p.brand];
  }

  class Simple {
    constructor(root) {
      this.el = document.createElement("section");
      this.el.className = "simple";
      this.el.setAttribute("aria-hidden", "true");
      this.el.innerHTML = `
        <div class="sv-stage" aria-label="Pieces"><div class="sv-world"><i class="sv-rail"></i></div></div>
        <div class="sv-info" aria-live="polite"></div>
        <ol class="sv-index" aria-label="Jump to a piece"></ol>`;
      root.appendChild(this.el);
      this.stage = this.el.querySelector(".sv-stage");
      this.world = this.el.querySelector(".sv-world");
      this.rail = this.el.querySelector(".sv-rail");
      this.info = this.el.querySelector(".sv-info");
      this.index = this.el.querySelector(".sv-index");
      this.cat = null;
      this.i = 0;
      this._bind();
    }

    open(cat, i = 0) {
      if (cat !== this.cat) this.load(cat);
      this.go(i, true);
      this.el.setAttribute("aria-hidden", "false");
    }

    load(cat) {
      this.cat = cat;
      this.items = CR.byCat(cat);
      this.n = this.items.length;
      this.el.dataset.anchor = ANCHOR[cat];
      this.el.dataset.cat = cat;
      this.world.querySelectorAll(".sv-item").forEach((x) => x.remove());
      this.nodes = this.items.map((p, k) => {
        const el = document.createElement("button");
        el.className = "sv-item";
        el.dataset.k = k;
        el.setAttribute("aria-label", `${p.brand} ${p.name}`);
        el.innerHTML = `<i class="sv-hook"></i><img src="${CR.asset(p.cut)}" alt="" draggable="false">`;
        this.world.appendChild(el);
        return el;
      });
      this.index.innerHTML = this.items.map((p, k) => `<li><button data-k="${k}" aria-label="${CR.esc(p.name)}"></button></li>`).join("");
      this.layout();
    }

    layout() {
      if (!this.items) return;
      const r = this.stage.getBoundingClientRect();
      const phone = innerWidth < 720;
      const scale = { clothes: 1, bags: 0.86, watches: 0.66, accessories: 0.6 }[this.cat] || 1;
      const H = r.height * (phone ? 0.62 : 0.6) * scale;
      this.s = { w: r.width, h: r.height, H, gapX: r.width * (phone ? 0.1 : 0.085), gapZ: phone ? 260 : 300, phone };
      this.stage.style.perspective = (phone ? 900 : 1300) + "px";
      // vanishing point near the rail, so the rail reads as a gentle diagonal
      const anchorY = this.cat && ANCHOR[this.cat] === "ledge" ? (phone ? 0.84 : 0.68) : 0.24;
      this.stage.style.perspectiveOrigin = `62% ${(anchorY * 100 - (ANCHOR[this.cat] === "ledge" ? 20 : -6)).toFixed(0)}%`;
      this.nodes.forEach((el, k) => {
        const a = this.items[k].cutAspect || 1;
        let h = H, w = h * a;
        const maxW = r.width * (phone ? 0.6 : 0.36);
        if (w > maxW) { w = maxW; h = w / a; }
        // watches and small pieces shouldn't tower over the frame
        if (this.cat === "accessories") { w = Math.min(w, r.width * 0.3); h = w / a; }
        el.style.width = w + "px";
        el.style.height = h + "px";
        el._w = w; el._h = h;
      });
      // the rail runs from the front piece back through the others
      const { gapX, gapZ } = this.s;
      const len = Math.hypot(gapX, gapZ) * (this.t(BACK) + 1.2);
      const ang = Math.atan2(gapZ, gapX) * (180 / Math.PI);
      this.rail.style.width = len + "px";
      this.rail.style.transform = `translate3d(${-gapX * 0.7}px,0,${gapZ * 0.7}px) rotateY(${ang}deg)`;
      this.place(true);
    }

    // where a piece sits for offset k (0 = front, 1..BACK = behind, -1 = just left)
    // distance along the rail: the front piece hangs apart, the rest are bunched behind it
    t(k) {
      const step = ANCHOR[this.cat] === "ledge" ? 0.95 : 0.6; // small pieces need room to read
      return k <= 0 ? 0 : 1.9 + (k - 1) * step;
    }

    pose(k) {
      const { gapX, gapZ } = this.s;
      if (k < 0) return { x: -this.s.w * 0.3, z: 120, o: 0, b: 14 };
      const kk = Math.min(k, BACK + 1), t = this.t(kk);
      return { x: gapX * t, z: -gapZ * t, o: k > BACK ? 0 : 1 - Math.max(0, kk - 1) * 0.07, b: 0 };
    }

    place(instant) {
      const anchor = ANCHOR[this.cat];
      this.nodes.forEach((el, k) => {
        let d = CR.mod(k - this.i + 1, this.n) - 1; // -1, 0, 1, 2 …
        const p = this.pose(d);
        const y = anchor === "ledge" ? -el._h : 0;
        el.classList.toggle("front", d === 0);
        el.tabIndex = d >= 0 && d <= BACK ? 0 : -1;
        if (instant || el._d === undefined || Math.abs(d - el._d) > 2) el.style.transition = "none";
        else el.style.transition = "";
        el.style.transform = `translate3d(${(p.x - el._w / 2).toFixed(1)}px,${y.toFixed(1)}px,${p.z}px)`;
        el.style.opacity = p.o;
        el.style.setProperty("--blur", p.b + "px");
        el.style.zIndex = 50 - d;
        el._d = d;
        if (el.style.transition === "none") void el.offsetWidth;
      });
      [...this.index.children].forEach((li, k) => li.classList.toggle("on", k === this.i));
    }

    go(i, instant) {
      const prev = this.i;
      this.i = CR.mod(i, this.n);
      this.place(instant);
      this.text(instant ? 0 : Math.sign(i - prev) || 1);
      document.dispatchEvent(new CustomEvent("simple:index", { detail: { cat: this.cat, i: this.i } }));
    }

    text(dir) {
      const p = this.items[this.i];
      const [a, b] = splitName(p);
      const d = p.description || {};
      // first line that reads like a sentence (skip size charts, codes, shouty boilerplate)
      const prose = (t) => {
        const letters = t.replace(/[^A-Za-z]/g, "");
        const upper = t.replace(/[^A-Z]/g, "").length / Math.max(1, letters.length);
        const digits = t.replace(/[^0-9]/g, "").length / Math.max(1, t.length);
        return t.length > 30 && upper < 0.4 && digits < 0.12;
      };
      const blurb = (d.paragraphs || []).find(prose) || (d.bullets || []).filter(prose).slice(0, 2).join(". ");
      const sizes = p.options && p.options.values.length ? p.options.values.filter((v) => v.available).map((v) => v.label).join(", ") : "One size";
      const soldOut = p.options && p.options.values.length > 0 && p.options.values.every((v) => !v.available);
      const html = `
        <p class="sv-count">${String(this.i + 1).padStart(2, "0")} <span>/ ${String(this.n).padStart(2, "0")}</span></p>
        <h1 class="sv-name">${CR.esc(a)}<em>${CR.esc(b)}</em></h1>
        ${blurb ? `<p class="sv-blurb">${CR.esc(blurb)}</p>` : ""}
        <dl class="sv-specs">
          <div><dt>Maker</dt><dd>${CR.esc(p.brand)}</dd></div>
          <div><dt>Type</dt><dd>${CR.esc(CR.kind(p))}</dd></div>
          <div><dt>${CR.esc((p.options && p.options.label) || "Sizes")}</dt><dd>${CR.esc(sizes)}</dd></div>
          <div><dt>Sold by</dt><dd>${CR.esc(p.store)}</dd></div>
        </dl>
        ${CR.ui.optionsHTML(p, "s")}
        <div class="sv-buy">
          <span class="sv-price">${CR.price(p)}</span>
          <button class="btn-primary sv-add" ${soldOut ? "disabled" : ""}>${soldOut ? "Sold out" : "Add to bag"}</button>
        </div>
        <a class="sv-more" href="#/p/${p.id}">View details →</a>`;
      const swap = () => {
        this.info.innerHTML = html;
        CR.ui.bindOptions(this.info);
        this.info.querySelector(".sv-add").addEventListener("click", (e) => CR.ui.addFrom(this.info, p, e.currentTarget));
      };
      if (!dir || CR.reducedMotion || !this.info.animate) return swap();
      const out = this.info.animate(
        [{ opacity: 1, filter: "blur(0)", transform: "none" }, { opacity: 0, filter: "blur(6px)", transform: `translateY(${-8 * dir}px)` }],
        { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }
      );
      out.onfinish = () => {
        swap();
        out.cancel();
        this.info.animate(
          [{ opacity: 0, filter: "blur(6px)", transform: `translateY(${10 * dir}px)` }, { opacity: 1, filter: "blur(0)", transform: "none" }],
          { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" }
        );
      };
    }

    _bind() {
      let acc = 0, lock = 0;
      this.el.addEventListener("wheel", (e) => {
        if (this.el.getAttribute("aria-hidden") === "true") return;
        if (e.target.closest(".sv-info") && this.s && this.s.phone) return;
        e.preventDefault();
        const now = performance.now();
        acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (now < lock) return;
        if (Math.abs(acc) > 40) {
          this.go(this.i + Math.sign(acc));
          acc = 0;
          lock = now + 520;
        }
      }, { passive: false });
      let sx = null, sy = 0;
      this.stage.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
      this.stage.addEventListener("pointerup", (e) => {
        if (sx === null) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        sx = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) return this.go(this.i + (dx < 0 ? 1 : -1));
        const it = e.target.closest(".sv-item");
        if (it) this.activate(+it.dataset.k);
      });
      this.index.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-k]");
        if (b) this.go(+b.dataset.k);
      });
      this.stage.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          const it = e.target.closest(".sv-item");
          if (it) { e.preventDefault(); this.activate(+it.dataset.k); }
        }
      });
    }

    // the front piece opens its page; any other piece comes to the front
    activate(k) {
      if (k === this.i) location.hash = "#/p/" + this.items[k].id;
      else this.go(k);
    }

    key(dir) {
      this.go(this.i + dir);
    }

    current() {
      return this.items && this.items[this.i];
    }
  }

  CR.Simple = Simple;
})();
