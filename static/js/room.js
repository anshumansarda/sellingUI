/* The store: a square gallery room built with CSS 3D. You stand in it and turn;
   each wall holds one department's fixture. Clicking a fixture walks you up to it.

   Coordinates: x right, y down (CSS), z toward the viewer. y = 0 is eye height,
   the floor is at y = E. Facing yaw ψ means looking along f = (sin ψ, 0, -cos ψ). */
(function () {
  const CR = window.CR;
  const { clamp } = CR;
  const R2D = 180 / Math.PI;
  const rad = (d) => (d * Math.PI) / 180;

  const WALLS = [
    { cat: "clothes", yaw: 0, finish: "plaster", label: "Clothes" },
    { cat: "bags", yaw: 90, finish: "limewash", label: "Bags" },
    { cat: "watches", yaw: 180, finish: "walnut", label: "Watches" },
    { cat: "accessories", yaw: 270, finish: "greige", label: "Accessories" },
  ];
  CR.WALL_YAW = Object.fromEntries(WALLS.map((w) => [w.cat, w.yaw]));

  const W = 1600; // room is W × W

  class Room {
    constructor(root) {
      this.root = root;
      this.el = document.createElement("section");
      this.el.className = "room";
      this.el.setAttribute("aria-label", "The store");
      this.el.innerHTML = `<div class="room-stage"><div class="room-world"></div></div>`;
      root.appendChild(this.el);
      this.stage = this.el.firstElementChild;
      this.world = this.stage.firstElementChild;
      this.cam = { yaw: 0, r: 0, y: 0, pitch: 0 };
      this.yawTarget = 0;
      this.yawV = 0;
      this.cull = [];
      this.zones = {};
      this.locked = false; // while flying in/out
      this.active = true;
      this._bind();
      this.build();
    }

    /* ---------------------------------------------------------- geometry */
    metrics() {
      const vw = innerWidth, vh = innerHeight, phone = vw < 720;
      const P = phone ? vw * 1.28 : vw * 0.74;
      const r0 = W * (phone ? 0.3 : 0.45); // stand back far enough to see the corners
      const d0 = W / 2 + r0;
      const E = (0.27 * vh * d0) / P; // floor sits ~27% of the screen below eye level
      const H = E + (0.66 * vh * d0) / P; // walls run past the top of the screen
      return { vw, vh, phone, P, r0, d0, E, H };
    }

    // world position of wall-local (u across, v down from eye, d out from the wall)
    at(wall, u, v, d) {
      const s = Math.sin(rad(wall.yaw)), c = Math.cos(rad(wall.yaw));
      const fx = s, fz = -c; // facing direction
      const rx = c, rz = s; // wall's "right" as you face it
      return { x: fx * (W / 2 - d) + rx * u, y: v, z: fz * (W / 2 - d) + rz * u };
    }

    // place a centred element on a wall; flat = lies horizontally (floor, podium tops)
    put(el, wall, u, v, d, w, h, flat) {
      const p = this.at(wall, u, v, d);
      el.style.width = w + "px";
      el.style.height = h + "px";
      el.style.left = -w / 2 + "px";
      el.style.top = -h / 2 + "px";
      el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,${p.z.toFixed(1)}px) rotateY(${-wall.yaw}deg)${flat ? " rotateX(90deg)" : ""}`;
      el._edge = [this.at(wall, u - w / 2, v, d), this.at(wall, u + w / 2, v, d)];
      this.world.appendChild(el);
      return p;
    }

    node(cls, html) {
      const el = document.createElement("div");
      el.className = cls;
      if (html) el.innerHTML = html;
      return el;
    }

    // register an element for culling by the points that bound it
    cullable(el, pts) {
      // invisible click zones can go early; anything you can see stays until it's right at the lens
      this.cull.push({ el, pts: pts.concat(el._edge || []), vis: true, near: el.classList.contains("zone") ? 150 : 50 });
    }

    build() {
      const m = (this.m = this.metrics());
      this.world.innerHTML = "";
      this.cull = [];
      this.zones = {};
      this.stage.style.perspective = m.P + "px";
      const { E, H } = m;

      // walls, in strips so the parts beside/behind you can be hidden cleanly
      const N = 12, sw = W / N;
      for (const wall of WALLS) {
        for (let k = 0; k < N; k++) {
          const el = this.node(`wall-strip wall--${wall.finish}`);
          el.style.backgroundSize = `${W}px ${H}px`;
          el.style.backgroundPosition = `${-k * sw + 1.5}px 0`;
          const u = -W / 2 + (k + 0.5) * sw;
          this.put(el, wall, u, E - H / 2, 0, sw + 3, H); // slight overlap hides seams
          this.cullable(el, [this.at(wall, u - sw / 2, 0, 0), this.at(wall, u + sw / 2, 0, 0)]);
        }
      }
      // floor tiles
      const T = 10, ts = W / T;
      for (let i = 0; i < T; i++) {
        for (let j = 0; j < T; j++) {
          const el = this.node("floor-tile");
          el.style.backgroundSize = `${W}px ${W}px`;
          el.style.backgroundPosition = `${-i * ts}px ${-j * ts}px`;
          const x = -W / 2 + (i + 0.5) * ts, z = -W / 2 + (j + 0.5) * ts;
          el.style.width = el.style.height = ts + 1 + "px";
          el.style.left = el.style.top = -(ts + 1) / 2 + "px";
          el.style.transform = `translate3d(${x}px,${E}px,${z}px) rotateX(90deg)`;
          this.world.appendChild(el);
          this.cullable(el, [
            { x: x - ts / 2, y: E, z: z - ts / 2 }, { x: x + ts / 2, y: E, z: z - ts / 2 },
            { x: x - ts / 2, y: E, z: z + ts / 2 }, { x: x + ts / 2, y: E, z: z + ts / 2 },
          ]);
          this.cull[this.cull.length - 1].floor = true; // also hidden when wholly below the screen
        }
      }

      this.fixtureClothes(WALLS[0]);
      this.fixtureBags(WALLS[1]);
      this.fixtureWatches(WALLS[2]);
      this.fixtureAccessories(WALLS[3]);

      if (!this.cam.r) this.cam.r = m.r0;
      this.render();
    }

    sign(wall, v, cat, count, dark) {
      const el = this.node(`sign${dark ? " sign--dark" : ""}`, `<b>${wall.label}</b><span>${count} pieces</span><em>Step in →</em>`);
      el.dataset.cat = cat;
      const p = this.put(el, wall, 0, v, 2, 520, 120);
      this.cullable(el, [p]);
    }

    zone(wall, cat, u, v, d, w, h) {
      const el = this.node("zone");
      el.dataset.zone = cat;
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", `Step up to ${wall.label.toLowerCase()}`);
      const p = this.put(el, wall, u, v, d, w, h);
      this.cullable(el, [p]);
      this.zones[cat] = { u, v, w, h, wall };
    }

    // a product cut-out on a wall, with a soft wall shadow behind it
    piece(wall, p, u, top, d, w, cls, shadow = true) {
      const a = p.cutAspect || 1, h = w / a;
      if (shadow) {
        const s = this.node(`piece-shadow ${cls || ""}`);
        const sp = this.put(s, wall, u + 14, top + h / 2 + 22, 1, w * 1.02, h * 0.98);
        this.cullable(s, [sp]);
      }
      const el = this.node(`piece ${cls || ""}`, `<img src="${CR.asset(p.cut)}" alt="" draggable="false">`);
      const pp = this.put(el, wall, u, top + h / 2, d, w, h);
      this.cullable(el, [pp]);
      return h;
    }

    fixtureClothes(wall) {
      const items = CR.byCat("clothes");
      const n = this.m.phone ? 5 : 9;
      const F = this.m.phone ? 780 : 1160;
      const railV = -190, d = 70;
      const pool = this.node("spot-pool");
      const pp0 = this.put(pool, wall, 0, railV + 40, 1, F + 300, 560);
      this.cullable(pool, [pp0]);
      this.sign(wall, railV - 150, "clothes", items.length);
      // rail + wall brackets
      const rail = this.node("rail3d");
      let rp = this.put(rail, wall, 0, railV, d, F + 60, 6);
      this.cullable(rail, [this.at(wall, -F / 2, railV, d), this.at(wall, F / 2, railV, d)]);
      for (const s of [-1, 1]) {
        const arm = this.node("rail-arm");
        rp = this.put(arm, wall, s * (F / 2 + 10), railV - 3, d / 2, 4, 6);
        arm.style.transform += " rotateY(90deg)";
        arm.style.width = d + "px";
        arm.style.left = -d / 2 + "px";
        this.cullable(arm, [rp]);
        const plate = this.node("rail-plate");
        rp = this.put(plate, wall, s * (F / 2 + 10), railV - 3, 1, 18, 34);
        this.cullable(plate, [rp]);
      }
      const gap = F / n, gw = gap * 0.98;
      items.slice(0, n).forEach((p, i) => {
        const u = -F / 2 + gap * (i + 0.5);
        const hook = this.node("hook3d");
        const hp = this.put(hook, wall, u, railV + 9, d, 3, 18);
        this.cullable(hook, [hp]);
        this.piece(wall, p, u, railV + 16, d, Math.min(gw, 230 * (p.cutAspect || 1)), "piece--hang");
      });
      this.zone(wall, "clothes", 0, railV + 170, d + 4, F + 80, 430);
    }

    fixtureBags(wall) {
      const items = CR.byCat("bags");
      const cols = this.m.phone ? 2 : 3, rows = 3;
      const F = this.m.phone ? 520 : 820, rowH = 215, top = -330, d = 34;
      const pool = this.node("spot-pool");
      const pp0 = this.put(pool, wall, 0, top + rowH, 1, F + 400, rows * rowH + 300);
      this.cullable(pool, [pp0]);
      this.sign(wall, top - 120, "bags", items.length);
      let k = 0;
      for (let r = 0; r < rows; r++) {
        const v = top + r * rowH;
        const rail = this.node("pegrail3d");
        const rp = this.put(rail, wall, 0, v, d / 2, F + 80, 16);
        this.cullable(rail, [this.at(wall, -F / 2, v, d), this.at(wall, F / 2, v, d)]);
        for (let c = 0; c < cols; c++) {
          const p = items[k++ % items.length];
          const u = (c - (cols - 1) / 2) * (F / cols) + (r % 2 ? 26 : -26);
          const peg = this.node("peg3d");
          const pp = this.put(peg, wall, u, v + 2, d, 12, 12);
          this.cullable(peg, [pp]);
          const a = p.cutAspect || 1;
          const w = Math.min(150, 128 * Math.sqrt(a));
          this.piece(wall, p, u, v + 6, d - 4, Math.min(w, (rowH - 40) * a), "piece--bag");
        }
      }
      this.zone(wall, "bags", 0, top + (rows * rowH) / 2 - 30, d + 4, F + 120, rows * rowH + 40);
    }

    fixtureWatches(wall) {
      const items = CR.byCat("watches");
      const cols = this.m.phone ? 3 : 5, rows = 2;
      const F = this.m.phone ? 520 : 880, cellH = 190, Fh = rows * cellH + 70, cy = -60;
      this.sign(wall, cy - Fh / 2 - 90, "watches", items.length, true);
      const cab = this.node("vitrine", `<i class="vitrine-light"></i>`);
      let p = this.put(cab, wall, 0, cy, 4, F, Fh);
      this.cullable(cab, [p]);
      const cw = (F - 60) / cols;
      let k = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const it = items[k++ % items.length];
          const u = -F / 2 + 30 + cw * (c + 0.5);
          const v = cy - Fh / 2 + 35 + cellH * (r + 0.5);
          const cush = this.node("cushion3d");
          p = this.put(cush, wall, u, v + 8, 10, cw * 0.62, cellH * 0.62);
          this.cullable(cush, [p]);
          const a = it.cutAspect || 0.5;
          const h = cellH * 0.86, w = Math.min(h * a, cw * 0.78);
          const el = this.node("piece piece--watch", `<img src="${CR.asset(it.cut)}" alt="" draggable="false">`);
          p = this.put(el, wall, u, v, 14, w, w / a);
          this.cullable(el, [p]);
        }
      }
      const glass = this.node("vitrine-glass");
      p = this.put(glass, wall, 0, cy, 30, F - 24, Fh - 24);
      this.cullable(glass, [p]);
      this.zone(wall, "watches", 0, cy, 34, F + 40, Fh + 40);
    }

    fixtureAccessories(wall) {
      const items = CR.byCat("accessories");
      const n = this.m.phone ? 3 : 5;
      const F = this.m.phone ? 560 : 880;
      const E = this.m.E, gap = F / n, pw = Math.min(140, gap * 0.62), front = 150, back = 40;
      const tops = [40, -10, 60, 0, 50];
      this.sign(wall, -330, "accessories", items.length);
      for (let i = 0; i < n; i++) {
        const it = items[i];
        const u = -F / 2 + gap * (i + 0.5);
        const vTop = tops[i % tops.length];
        const ph = E - vTop;
        // light pool on the wall, the podium's shadow on the wall, then the podium
        const pool = this.node("spot-pool");
        let p = this.put(pool, wall, u, vTop - 160, 1, 300, 380);
        this.cullable(pool, [p]);
        const ws = this.node("podium-wallshadow");
        p = this.put(ws, wall, u + 34, vTop + ph / 2 - 30, 1, pw * 1.1, ph + 40);
        this.cullable(ws, [p]);
        const face = this.node("podium-face");
        p = this.put(face, wall, u, vTop + ph / 2, front, pw, ph);
        this.cullable(face, [p, this.at(wall, u, E, front)]);
        const topFace = this.node("podium-top");
        p = this.put(topFace, wall, u, vTop, (front + back) / 2, pw, front - back, true);
        this.cullable(topFace, [p]);
        const a = it.cutAspect || 1;
        let w = pw * 0.95 * Math.sqrt(a), h = w / a;
        if (h > pw * 0.9) { h = pw * 0.9; w = h * a; }
        const el = this.node("piece piece--acc", `<img src="${CR.asset(it.cut)}" alt="" draggable="false">`);
        p = this.put(el, wall, u, vTop - 14 - h / 2, (front + back) / 2, w, h);
        this.cullable(el, [p]);
      }
      this.zone(wall, "accessories", 0, (E - 200) / 2, front + 6, F + 60, E + 240);
    }

    /* ---------------------------------------------------------- camera */
    camPos() {
      const s = Math.sin(rad(this.cam.yaw)), c = Math.cos(rad(this.cam.yaw));
      return { x: -s * this.cam.r, y: this.cam.y, z: c * this.cam.r };
    }

    render() {
      const { P } = this.m;
      const c = this.camPos();
      this.world.style.transform = `translateZ(${P}px) rotateX(${this.cam.pitch}deg) rotateY(${this.cam.yaw}deg) translate3d(${-c.x}px,${-c.y}px,${-c.z}px)`;
      // hide anything at or behind the camera plane, or wholly off one side of the screen.
      // Off-screen pieces close to the camera project to huge layers, which the browser
      // can't keep rasterised while turning — that's what flickered.
      const s = Math.sin(rad(this.cam.yaw)), co = Math.cos(rad(this.cam.yaw));
      const tf = ((this.m.vw / 2) / P) * 1.12, tv = ((this.m.vh / 2) / P) * 1.12;
      for (const it of this.cull) {
        let vis = true, left = 0, right = 0, below = 0;
        for (const q of it.pts) {
          const x = q.x - c.x, z = q.z - c.z;
          const depth = x * s - z * co; // distance in front of the camera
          if (depth < it.near) { vis = false; break; } // too close: projects to a huge, unstable layer
          const xc = x * co + z * s; // across the screen
          if (xc < -depth * tf) left++;
          else if (xc > depth * tf) right++;
          if (q.y - c.y > depth * tv) below++;
        }
        const n = it.pts.length;
        if (vis && (left === n || right === n || (it.floor && below === n))) vis = false;
        if (vis !== it.vis) {
          it.vis = vis;
          it.el.style.visibility = vis ? "" : "hidden";
        }
      }
    }

    facing() {
      const y = CR.mod(Math.round(this.cam.yaw / 90) * 90, 360);
      return WALLS.find((w) => w.yaw === y).cat;
    }

    // nearest equivalent yaw for a wall, so turning takes the short way
    near(yaw) {
      const cur = this.cam.yaw;
      return cur + (CR.mod(yaw - cur + 180, 360) - 180);
    }

    // camera values that frame a department's fixture
    framing(cat) {
      const z = this.zones[cat], m = this.m;
      const d = Math.max((z.w * m.P) / (m.vw * 0.94), (z.h * m.P) / (m.vh * 0.8));
      return { yaw: this.near(CR.WALL_YAW[cat]), r: d - W / 2, y: z.v * 0.6, pitch: 0 };
    }

    // walk up to a fixture
    flyIn(cat, done) {
      this.locked = true;
      const to = this.framing(cat);
      this.yawTarget = to.yaw;
      CR.tween(this.cam, to, {
        duration: 1.05, ease: "travel",
        onUpdate: () => this.render(),
        onComplete: () => { this.locked = false; done && done(); },
      });
    }

    // start framed on a fixture, then step back into the room
    flyOut(cat, done) {
      this.locked = true;
      Object.assign(this.cam, this.framing(cat));
      this.render();
      const to = { r: this.m.r0, y: 0, pitch: 0 };
      this.yawTarget = this.cam.yaw;
      CR.tween(this.cam, to, {
        duration: 1.0, ease: "travel",
        onUpdate: () => this.render(),
        onComplete: () => { this.locked = false; done && done(); },
      });
    }

    // be framed on a fixture with no animation (deep links into a department)
    snapTo(cat) {
      Object.assign(this.cam, this.framing(cat));
      this.yawTarget = this.cam.yaw;
      this.render();
    }

    turnTo(cat) {
      this.yawTarget = this.near(CR.WALL_YAW[cat]);
    }

    resize() {
      const keep = { ...this.cam };
      this.build();
      if (Math.abs(keep.r - this.m.r0) < 1) this.cam.r = this.m.r0;
      this.render();
    }

    /* ---------------------------------------------------------- input */
    _bind() {
      const el = this.el;
      let drag = null, wheelT = 0, acc = 0, base = 0, spent = 0, last = 0, lastAbs = 0;
      const snap = () => (this.yawTarget = Math.round(this.yawTarget / 90) * 90);
      const touched = () => {
        if (!this.touched) {
          this.touched = true;
          document.body.classList.add("room-touched");
        }
      };
      el.addEventListener("wheel", (e) => {
        if (this.locked || !this.active) return;
        e.preventDefault();
        touched();
        // One scroll gesture turns one wall. Trackpad momentum keeps firing for a second
        // after the fingers lift; it is ignored, so the room never snaps back and forth.
        let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (e.deltaMode === 1) d *= 32;
        const now = performance.now(), mag = Math.abs(d);
        const fresh = now - last > 200 || (spent && now - spent > 520 && mag >= 30 && mag >= lastAbs);
        last = now;
        lastAbs = mag;
        if (fresh) { acc = 0; spent = 0; base = Math.round(this.yawTarget / 90) * 90; }
        if (spent) return;
        acc += d;
        clearTimeout(wheelT);
        if (Math.abs(acc) >= 60) {
          spent = now;
          this.yawTarget = base + Math.sign(acc) * 90;
        } else {
          this.yawTarget = base + acc * 0.12; // lean toward the next wall
          wheelT = setTimeout(() => { if (!spent) this.yawTarget = base; }, 240);
        }
      }, { passive: false });
      el.addEventListener("pointerdown", (e) => {
        if (this.locked || e.button > 0) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw0: this.yawTarget, moved: 0, t: performance.now(), target: e.target, last: e.clientX, lt: performance.now(), v: 0 };
      });
      window.addEventListener("pointermove", (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x;
        drag.moved = Math.max(drag.moved, Math.hypot(dx, e.clientY - drag.y));
        if (drag.moved > 6) {
          if (!drag.cap) {
            drag.cap = true;
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
            el.classList.add("is-dragging");
            touched();
          }
          const sens = (this.m.phone ? 150 : 110) / this.m.vw; // degrees per px
          this.yawTarget = drag.yaw0 - dx * sens;
          const now = performance.now();
          drag.v = ((e.clientX - drag.last) / Math.max(8, now - drag.lt)) * sens;
          drag.last = e.clientX;
          drag.lt = now;
        }
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag;
        drag = null;
        el.classList.remove("is-dragging");
        if (d.moved <= 6) {
          const z = d.target.closest && d.target.closest("[data-zone]");
          if (z) CR.ui.go(z.dataset.zone);
          return;
        }
        // a flick carries you to the next wall, but one swipe never skips past it
        this.yawTarget -= clamp(d.v * 180, -60, 60);
        snap();
        const from = Math.round(d.yaw0 / 90) * 90;
        this.yawTarget = clamp(this.yawTarget, from - 90, from + 90);
      };
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      el.addEventListener("pointerover", (e) => {
        const z = e.target.closest && e.target.closest("[data-zone]");
        document.body.dataset.hot = z ? z.dataset.zone : "";
      });
      el.addEventListener("pointerleave", () => (document.body.dataset.hot = ""));
    }

    key(dir) {
      this.yawTarget = Math.round(this.yawTarget / 90) * 90 + dir * 90;
      document.body.classList.add("room-touched");
    }

    frame(dt) {
      if (this.locked) return;
      const k = 60, c = 2 * Math.sqrt(k) * 1.05;
      const a = k * (this.yawTarget - this.cam.yaw) - c * this.yawV;
      this.yawV += a * dt;
      const before = this.cam.yaw;
      this.cam.yaw += this.yawV * dt;
      if (Math.abs(this.yawTarget - this.cam.yaw) < 0.01 && Math.abs(this.yawV) < 0.01) {
        this.cam.yaw = this.yawTarget;
        this.yawV = 0;
      }
      if (this.cam.yaw !== before) {
        this.render();
        const f = this.facing();
        if (f !== this._facing) {
          this._facing = f;
          document.body.dataset.facing = f;
        }
      }
    }
  }

  CR.Room = Room;
})();
