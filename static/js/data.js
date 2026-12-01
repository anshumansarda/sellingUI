/* Catalogue + small shared helpers. Everything hangs off window.CR. */
(function () {
  const CR = (window.CR = window.CR || {});
  const doc = window.__CATALOG__ || { products: [], rates: { USD: 1 } };

  CR.products = doc.products;
  CR.rates = doc.rates || { USD: 1 };
  CR.byId = Object.fromEntries(doc.products.map((p) => [p.id, p]));
  CR.byCat = (cat) => doc.products.filter((p) => p.category === cat);

  CR.CATS = [
    { key: "clothes", label: "Clothes" },
    { key: "bags", label: "Bags" },
    { key: "watches", label: "Watches" },
    { key: "accessories", label: "Accessories" },
  ];

  // Local static site: "" ; Streamlit sets window.__ASSET_BASE__ to its static route.
  const BASE = window.__ASSET_BASE__ || "";
  const VER = doc.version ? "?v=" + doc.version : "";
  CR.asset = (p) => (p && /^https?:/.test(p) ? p : BASE + p + VER);

  const SYM = { USD: "$", EUR: "€", GBP: "£", CAD: "CA$", AUD: "A$", DKK: "kr " };
  CR.money = (amount, cur = "USD") => {
    const sym = SYM[cur] || cur + " ";
    const whole = Math.abs(amount - Math.round(amount)) < 0.005;
    const n = amount.toLocaleString("en-US", {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    });
    return sym + n;
  };
  CR.price = (p) => CR.money(p.price, p.currency);

  CR.esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  CR.mod = (a, n) => ((a % n) + n) % n;
  CR.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  CR.lerp = (a, b, t) => a + (b - a) * t;
  CR.smooth = (t) => t * t * (3 - 2 * t);
  CR.isPhone = () => window.innerWidth < 720;
  CR.reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Tween numbers on an object. Uses GSAP when it loaded, otherwise a small rAF fallback.
     Eases follow the house curves: "ui", "enter" (entrances), "travel" (camera moves). */
  const EASES = {
    ui: [0.2, 0.8, 0.2, 1],
    enter: [0.22, 1, 0.36, 1],
    travel: [0.65, 0, 0.35, 1],
  };
  const GSAP_EASE = { ui: "power3.out", enter: "expo.out", travel: "power2.inOut" };
  function bezier([x1, y1, x2, y2]) {
    const a = (p1, p2) => 1 - 3 * p2 + 3 * p1, b = (p1, p2) => 3 * p2 - 6 * p1, c = (p1) => 3 * p1;
    const at = (t, p1, p2) => ((a(p1, p2) * t + b(p1, p2)) * t + c(p1)) * t;
    const slope = (t, p1, p2) => 3 * a(p1, p2) * t * t + 2 * b(p1, p2) * t + c(p1);
    return (x) => {
      let t = x;
      for (let i = 0; i < 6; i++) {
        const s = slope(t, x1, x2);
        if (!s) break;
        t -= (at(t, x1, x2) - x) / s;
      }
      return at(clampT(t), y1, y2);
    };
  }
  const clampT = (t) => Math.max(0, Math.min(1, t));
  CR.tween = (obj, to, { duration = 0.6, ease = "ui", onUpdate, onComplete } = {}) => {
    if (CR.reducedMotion) duration = Math.min(duration, 0.01);
    if (window.gsap) {
      window.gsap.killTweensOf(obj);
      return window.gsap.to(obj, { ...to, duration, ease: GSAP_EASE[ease] || ease, onUpdate, onComplete });
    }
    const from = {}, keys = Object.keys(to), fn = bezier(EASES[ease] || EASES.ui);
    keys.forEach((k) => (from[k] = obj[k]));
    const t0 = performance.now();
    obj.__tw = t0;
    const step = (now) => {
      if (obj.__tw !== t0) return;
      const p = clampT((now - t0) / (duration * 1000)), e = fn(p);
      keys.forEach((k) => (obj[k] = from[k] + (to[k] - from[k]) * e));
      onUpdate && onUpdate();
      if (p < 1) requestAnimationFrame(step);
      else onComplete && onComplete();
    };
    requestAnimationFrame(step);
  };

  // Category-friendly "type" line, e.g. "Outerwear", "Shoulder bag"
  CR.kind = (p) => {
    const t = (p.type || "").toLowerCase();
    if (p.category === "watches") return "Timepiece";
    if (p.category === "bags") return "Bag";
    if (/sun|eyewear/.test(t) || /sun\b/i.test(p.name)) return "Sunglasses";
    if (/hat|headwear/.test(t) || /hat|cap/i.test(p.name)) return "Cap";
    if (/wallet|leather|card/i.test(t + p.name)) return "Small leather goods";
    if (/chain|hoop|ring|neck|brace|stud|jewel/i.test(t + p.name)) return "Jewellery";
    if (p.category === "clothes") return t ? t.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/And Otw|& Otw/i, "& Outerwear") : "Clothing";
    return "Accessory";
  };
})();
