# Carrousel — a curated collection

A store you walk around in. You land in a white gallery room and turn to look at its four walls; each wall is a department with its own fixture and finish:

| Wall | Fixture |
|---|---|
| **Clothes** | A steel rail on a plaster wall, garments on wire hooks |
| **Bags** | Oak peg rails on limewash, bags hanging from brass pegs |
| **Watches** | A dark walnut-panelled wall with a lit vitrine of watches on suede cushions |
| **Accessories** | Matte black podiums under spotlights on a warm greige wall |

- **In the store:** drag, swipe or scroll to turn. Each scroll or swipe turns one wall (trackpad momentum is ignored, so it never overshoots); arrow keys do the same. Hover a fixture and it says "Step in"; click it and you walk up to it.
- **In a department:** the endless display for that department (curved clothes rail, bag wall, watch box, podium row). Scroll, drag or swipe to browse; click a piece to bring it forward, and again for a closer look with sizes and *Add to bag*.
- **Simple view** (top right, in any department): an editorial page. The chosen piece hangs in front with the rest receding along the rail; name, short description, specs, sizes and price sit beside it. Scroll, swipe or use the arrows to move through the pieces. The choice is remembered.
- **Product page:** photo gallery, the real description, sizes with sold-out ones crossed out, and a link to the product on the maker's site.
- **Bag:** a printed receipt that feeds out from under the bag icon: numbered lines, quantities, total, barcode. *Checkout* prints where to pay for each piece, since every house sells and ships its own.
- **Store** in the bottom bar (or Esc) walks you back out into the room.
- Phones get the same room (swipe to turn), a stacked simple view, and the receipt across the screen.

## Real data

63 products scraped from the brands' own public Shopify product feeds (`/products.json`): name, price and currency, sizes/options with live availability, description, photos, and the product URL.

- **Clothes (16):** Aimé Leon Dore, Stüssy, Fear of God, Represent, Colorful Standard
- **Bags (16):** Polène, Cuyana, Mansur Gavriel
- **Watches (16):** Audemars Piguet (via Analog:Shift), Vacheron Constantin, Patek Philippe, Omega, Cartier, A. Lange & Söhne, Jaeger-LeCoultre, Grand Seiko, Tudor, Casio G-Shock (via Watches of Switzerland)
- **Accessories (15):** Garrett Leight, Krewe, Mejuri, Missoma, Aimé Leon Dore, Polène, Cuyana

For each product the scraper picks the cleanest studio packshot (plain background, the whole piece in frame, and for clothes a flat garment rather than a model) and cuts it out to a transparent WebP for the displays. Prices are shown in each store's own currency. The bag subtotal is converted to USD at fixed reference rates (in `scraper/scrape.py`, `TO_USD`).

The snapshot is committed, so the site never scrapes at runtime and always shows the same pieces.

```
static/                  ← the whole website
  index.html
  css/style.css
  js/data.js             ← catalogue + helpers
  js/loop.js             ← infinite loop input (wheel, drag, flick, keys, snapping) + spring physics
  js/room.js             ← the walk-around store room (CSS 3D, camera, culling)
  js/scenes.js           ← Rack, Wall, Box, Vitrine department displays (DOM + CSS 3D)
  js/simple.js           ← the simple (editorial) view
  js/ui.js               ← room/department flow, quick look, product page, receipt, router
  data/catalog.json      ← scraped catalogue (catalog.js is the same data as a script)
  img/<id>/cut.webp      ← transparent cutout used on the displays
  img/<id>/1..4.webp     ← product-page photos
scraper/scrape.py        ← curated picks + scraper + cutout
streamlit_app.py         ← Streamlit host
```

## Run on Streamlit

```bash
pip install -r requirements.txt
streamlit run streamlit_app.py
```

To deploy on **Streamlit Community Cloud**: push this folder to a GitHub repo, then **New app → pick the repo → main file `streamlit_app.py`**. `.streamlit/config.toml` turns on `enableStaticServing`, which the app needs to serve the images.

The wrapper inlines the HTML, CSS, JS and catalogue into one full-screen component and points image URLs at Streamlit's static route (`/app/static/…`, or `/~/+/app/static/…` on Community Cloud).

## Run as a plain website

It's a static site. Serve the `static/` folder over http (not `file://`):

```bash
python3 -m http.server 8765 --directory static
```

Any static host works too (GitHub Pages, Netlify, Vercel, Cloudflare Pages): publish `static/` with no build step.

## Refresh or change the collection

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r scraper/requirements.txt
python scraper/scrape.py                 # all departments
python scraper/scrape.py --only watches  # one department
```

The picks live in `CURATION` at the top of `scraper/scrape.py`: `(store, product title, brand shown, image index)`. Leave the image index as `None` to auto-pick the packshot, or set a number to force a specific photo. Stores change stock, so a product can sell out or disappear; the scraper prefers in-stock matches and reports anything it can't find.

## Notes

- No build tooling and no 3D library: the room and displays are DOM elements placed with CSS 3D transforms, so images stay crisp and taps hit the real element. GSAP (from cdnjs) drives the camera moves; if it can't load, a built-in tween takes over.
- Type: Instrument Serif, Geist and Geist Mono (the receipt), from Google Fonts.
- Honors `prefers-reduced-motion` (no swinging or floating).
- The bag is stored in the browser (`localStorage`).
- Product names, prices and photos belong to their brands and retailers. This is a demo storefront UI; use licensed imagery or affiliate feeds before running it commercially.
