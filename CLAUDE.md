# Felipe Ashton personal website: instructions for Claude Code

## 1. The goal
A personal website whose home page is a **working God's Eye View globe**, built from the
God's Eye View code in this repo, presented exactly as described below.

## 2. How to work
- Read this whole file and open every image in `docs/design/` before planning.
- This file wins over the images, older instructions and existing styling.
- Build one stage at a time (section 9). Plan first and wait for my approval.
- Add nothing I did not ask for. If something is unclear, impossible or conflicts, ask.
- Never say something works unless you ran it. Say what data you tested with and what
  you did not test.

## 3. Repos and stack
- Website repo (build here): https://github.com/fepi26/Felipe-Ashton
- Source to copy into it: my copy of God's Eye View, https://github.com/fepi26/gods-eye-view1
  (commit 4c9cf33)
- Original project, for reference: https://github.com/bilawalsidhu/gods-eye-view
- Vite, CesiumJS, Node 24. Hosting: Vercel (my account), on a vercel.app address at first.
- If this repo does not contain God's Eye View's `src/` and `server/` folders, stop and
  tell me. Do not recreate them from memory.

## 4. God's Eye View must be the real engine
- Use this repo's CesiumJS globe, layer sources, parsers (`src/sources/`,
  `src/layers/*/source.js`) and server providers (`server/providers/`).
- Do not replace them with another globe library, a video, an image, an iframe or
  hand-written sample data.
- "New code" means my pages, styling, layout and the adapters needed for Vercel. Change
  God's Eye View files only when necessary, and tell me which and why.
- Keep its LICENSE, copyright notice and data credits. "God's Eye View" is a trademark:
  credit it, but do not use it as my site's name.

## 5. Design images
They show **layout and behavior only**. Do not copy the drawn objects, sketch globe,
book art or fonts. Red text says what goes in a spot and is never shown.

![Home](docs/design/01-home.png)
![Menu open](docs/design/02-menu.png)
![Projects](docs/design/03-projects.png)
![Writing](docs/design/04-writing.png)

The last image is from the hosted God's Eye View app. Use it only as a reference for how
aircraft, satellite, camera and label markers look. Not its dark page style or layout.

![Marker reference](docs/design/05-gods-eye-markers.png)

## 6. Look and feel
White, black and ice blue. The Earth belongs to the page.
- **Earth:** translucent hologram. Fine dark coastlines and dot-pattern land on white,
  faint far-side coastlines, thin grid, soft ice-blue rim. Real geography. Not a
  satellite photo, not a sketch. Public-domain Natural Earth outlines are fine for this.
- **Earth at night:** the same hologram glowing pale blue on black, city lights as points.
- **Color:** dim x-ray blue satellites; yellow or red news; everything else (flights,
  fires, cameras, weather) neutral or ice blue. Markers must be readable on white and black.
- **Type:** Newsreader for headlines, Inter for everything else. Load them properly.
- **No** boxes or placeholders under my name. **Nothing** at the bottom of the screen.
  Data credits sit behind a small "i" button.

## 7. Pages and behavior

### Home (main page, `/`)
- Globe centered, spinning by itself, right to left (deliberately the reverse of the real
  Earth, so places cross from the day half into the night half). About 90 seconds a turn.
- Left: a modern news card with category tag, source, time, headline, thumbnail and a
  "Read story" link. Image, headline and link open the source in a new tab. It shows the
  latest story by default. No image available means a text-only card.
- Right: "FELIPE ASHTON". Under it: "I'm an incoming freshman at Harvard University" with
  a small Harvard logo beside it, then email and LinkedIn icons.
  - Email: felipeashton11@gmail.com
  - LinkedIn: ask me for the URL. Do not guess it.
  - Harvard logo: I have approval. Use the official file at
    `public/images/harvard-logo.svg` (or `.png`). Do not redraw, recolor, stretch or
    download a copy. If it is missing, ask me.
- Three-line menu icon, top left.
- Phone order: my name block, then the globe, then the news card.

### Globe layers and clicking
- Layers: news, satellites, flights, weather, fires, cameras. No ships for now
  (AISStream ends December 31, 2026).
- Positions come from the source data; satellites are propagated from orbit data as
  God's Eye View does, and keep moving. Markers behind the Earth are hidden.
- Clicking any marker shows it in the same left card: name, type, key facts, source
  link, and the camera picture for cameras. Clicking empty space returns to latest news.
- Weather is US rain radar; draw it in ice-blue tones.
- A source that fails shows nothing. Never show stale or invented data as live.
- The existing news feed (GDELT) covers **conflict events only**. Label it honestly. If I
  want wider international relations news, propose a source and ask before adding it.

### Menu open (on every page)
- Sidebar: 01 Start, 02 Projects, 03 Writing, and a close button. Escape also closes.
- Left half of the screen turns to night with stars and a comet.
- On Home, the left half of the Earth turns to night and city lights show as places
  rotate into it. The Earth keeps spinning.
- News markers, cards, my name block and all globe clicks are off.
- Closing restores everything. Opening and closing quickly must not break it.

### Projects
- Three cards: Codepreneur Network, Other Project, Other Project.
- Dark glass panels with a thin ice-blue edge; image, title, one line and a link each.

### Writing
- Three standing books: Research, Law, Award Winning. Ink black, graphite, deep navy.
- Clicking a book opens it with short text inside. Clicking that text opens a separate
  page showing the PDF.

Use clear placeholders for project and writing content until I provide it. Menu entries
for pages not built yet are disabled.

## 8. Vercel
- God's Eye View gets live data through its **local development server**, which Vercel
  does not run. Rebuild each route the site uses as a Vercel Function in `api/`, reusing
  the logic in `server/providers/`.
- Keys (for example FIRMS_MAP_KEY for fires) go in Vercel environment variables, never
  in the repo. Before wiring a source, tell me if it needs a key, limits use or may
  refuse requests from cloud servers.
- Do not deploy the development server.

## 9. Build order (each stage needs my approval on a Vercel preview)
1. Holographic globe using God's Eye View's Cesium setup, day and night. Main page.
2. News card and name block.
3. Live data layers, Vercel Functions and clicking.
4. Menu and night transition.
5. Projects page.
6. Writing page and PDF pages.
7. Phone layout, speed and final check.

## 10. A stage is done only when
- The production build succeeds and the Vercel preview loads with no console errors.
- You have screenshots at 1440x810 and 390x844 (menu closed and open, once it exists)
  and have listed every difference from this file.
- For live layers: each one shows real data on the preview, checked against its source,
  or you tell me plainly that it does not and why.
