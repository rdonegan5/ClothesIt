# ClothesIt

A cozy closet in your pocket. Snap a photo of a piece of clothing, or just type its name, and tag it
by type, weather and mood. Then ClothesIt tells you what to wear today.

**Open it:** https://rdonegan5.github.io/ClothesIt/ (on iPhone: Share → Add to Home Screen).
(It used to be called ClothingBook. A closet saved there in the same browser opens here too; a Home Screen
app keeps its own storage, so move that one with Settings → Save a backup, then Restore in the new app.)

- **Add by photo**: kept as taken, crop any time later, and remove the background on the phone if you like.
  Colours are read from the photo. Nothing is uploaded.
- **Add by name**: "pink cardigan" gets a soft hand-drawn pink cardigan.
- **Tags**: type, weather/season, mood/style/occasion, and your own.
- **Today**: one outfit laid out like clothes on a bed, with a short "why". **Wear this** logs it; **Another**
  makes a new one; tap a piece to swap just that piece. Change vibe, 3 choices side by side, or start from one piece.
- **Outfits that make sense**: always one top and bottom (or a dress), shoes, and a layer when it's cold; dressy and
  lounge pieces kept apart. Then your own pairs (Goes with / Never with on a piece), your rules
  (Settings → Outfit rules), and what it learns from Wear this and Another. Uses today's weather
  ([Open-Meteo](https://open-meteo.com/), no key), colour matching and what you wore lately.
- **Three screens**: Today, Closet (with the Wishlist inside, and shopping gaps found from your closet),
  Looks (saved looks and a diary calendar of what you wore).
- **Laundry** toggle keeps a piece out of outfits; **backup** to one file and restore it.

Your data stays on your phone (IndexedDB). On iPhone, add it to the Home Screen (Share → Add to Home Screen):
Safari can clear a site's data if the site isn't opened for 7 days, but not a Home Screen app's.

## Run it

- On the PC: double-click `Start ClothesIt.bat` (needs Node.js). It opens at http://localhost:5183.
  `npm run shortcut` puts an icon on the desktop.
- Sample closet: add `?demo` to the address.
- Tests: `npm test`. A click-through of every screen in a headless browser: `npm run smoke`.
  Screenshots at iPhone and PC size: `npm run shots` (headless Edge or Chrome; set `PORT` if 5183 is busy).
- Before committing changes to `index.html`, `style.css` or `src/*.js`, run `npm run stamp`
  (cache-busting for GitHub Pages; a test checks it).

Plain JavaScript modules, no build step, no dependencies.

## Licence

GPL-3.0 (see LICENSE). Pictures found with "Find a picture" keep their own Creative Commons licences; the app stores each credit with the item.
