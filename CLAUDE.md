# Felipe Ashton personal website: instructions for Claude Code

## 1. The goal
A personal website whose home page is a **working God's Eye View globe**, built from the
God's Eye View code in this repo, presented exactly as described below.

## 2. How to work
- Read this whole file and open every image in `docs/design/` before planning.
- This file wins over the images, older instructions and existing styling.
- For large changes, plan first and wait for my approval.
- Add nothing I did not ask for. If something is unclear, impossible or conflicts, ask.
- Never say something works unless you ran it. Say what data you tested with and what
  you did not test.

## 3. Repos and stack
- Website repo (build here): https://github.com/fepi26/felipe-ashton-website, pushed to `main`.
  It replaced https://github.com/fepi26/Felipe-Ashton.
- Source copied into it: my copy of God's Eye View, https://github.com/fepi26/gods-eye-view1
  (commit 4c9cf33)
- Original project, for reference: https://github.com/bilawalsidhu/gods-eye-view
- The website is in `site/`, its Vercel Functions in `api/`. God's Eye View's own code is in
  `src/` and `server/`.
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
These are the **first** concept. My later screenshot replaced their look and the Home
layout; sections 6 and 7 describe it. They no longer show Writing.
Do not copy the drawn objects, sketch globe, book art or fonts. Red text says what goes in
a spot and is never shown.

![Home](docs/design/01-home.png)
![Menu open](docs/design/02-menu.png)
![Projects](docs/design/03-projects.png)
![Writing](docs/design/04-writing.png)

The last image is from the hosted God's Eye View app. Use it only as a reference for how
aircraft, satellite, camera and label markers look. Not its dark page style or layout.

![Marker reference](docs/design/05-gods-eye-markers.png)

## 6. Look and feel
Warm near-black woven cloth and off-white text. Links, tags and the menu are holographic blue.
The tab icon is my ringed planet with no background: `site/public/favicon.ico` (small sizes, with
a thin gray edge so the globe shows on light tabs) and `favicon.png`.
- **Themes:** dark by default. The sun button switches to a light version on warm paper.
- **Earth:** a quiet charcoal hologram in the colors of my screenshot: dark sea, slightly
  lighter land with faint dots, fine grey coastlines, faint far-side coastlines, thin grid,
  soft grey rim and one thin ring around it. Real
  geography from public-domain Natural Earth. Not a satellite photo, not a sketch.
- **City lights** are points that show only while the menu is open.
- **Color:** terracotta flights; yellow news; neutral fires; dim blue
  satellites, drawn with a cabin and two solar wings. Markers must be readable in both themes.
- **Type:** Manrope; JetBrains Mono for small labels. Load them properly.
- Data credits sit behind a small "i" button.

## 7. Pages and behavior

### Home (main page, `/`)
- Left: "Felipe Ashton", then my introduction with the small Harvard logo, "currently",
  "before", "Press C to copy my email" (not on phones), and email, GitHub and LinkedIn icons.
  - Email: felipeashton11@gmail.com
  - GitHub: https://github.com/fepi26
  - LinkedIn: https://www.linkedin.com/in/felipe-ashton-2b3759336/
  - X profile and edtech link: not given yet. Ask me; do not guess them.
  - Harvard logo: I have approval. Use the official file at
    `public/images/harvard-logo.png`. Its white background was removed at my
    request. Do not redraw, recolor, stretch or download a copy.
- The lines under "currently" and "before" grow when the mouse is over them.
- Right: the globe, large and cut off by the screen's edge, spinning by itself, right to
  left (deliberately the reverse of the real Earth). About 90 seconds a turn.
- Over the globe, bottom right: the card, with category tag, source, time, headline,
  a "Read story" link and a button that closes it. The headline and link
  open the source in a new tab. It shows the latest story by default.
- Top right: "i", theme and three-line menu buttons.
- Bottom left: copyright, and the number of flights shown with their real source. Say "in
  the air" only for a worldwide count (OpenSky), not for adsb.lol's regions.
- Phone order: my introduction, then the globe with the card over its lower part, then
  the bottom lines.

### Globe layers and clicking
- Layers: news, satellites, flights, weather, fires. No cameras (removed at my
  request) and no ships for now
  (AISStream ends December 31, 2026).
- Positions come from the source data; satellites are propagated from orbit data as
  God's Eye View does, and keep moving. Markers behind the Earth are
  hidden; satellites fade out and in at its edge.
- Clicking any marker shows it in the same card, reopening it if closed: name, type, key
  facts and source link. Clicking empty space returns to
  latest news.
- Weather is US rain radar in muted blue, green, amber and red. It must not overwhelm the
  globe.
- The globe can be turned by hand, with a mouse or a finger, while it keeps spinning. On
  phones, up and down still scrolls the page. Markers are larger and easier to tap there.
- A news dot grows under the mouse. Clicked, it stays larger with a ring around it and the
  other news dots dim, until the card closes.
- Clicking news, on the globe or its link in the card, makes a soft ping. Clicking a
  satellite makes two faint beeps, a flight one soft seat-belt-sign chime. Both stay quieter
  than the ping.
- A source that fails shows nothing. Never show stale or invented data as live.
- The existing news feed (GDELT) covers **conflict events only**. Label it honestly. If I
  want wider international relations news, propose a source and ask before adding it.

### Menu open (on every page)
- Sidebar: 01 Start, 02 Projects, 03 Writing, and a close button. Escape also closes.
  Names turn italic under the mouse and make a short tap sound when pressed, with a buzz on
  phones that allow it.
- It covers the left half of the screen (all of it on phones, where the globe sits over its
  right side), in the page's own color and cloth. No stars or comet: I dropped the space idea.
- On Home a line runs from each name to a city on the globe. It follows the city, lets go just
  before the Earth's edge, pulls back and draws out to a new city farther right, with a small
  pulse. Only one line changes at a time, and never to a city out of sight. With none in view
  it rests as a short stub, as it always does on pages without a globe.
- Choosing a page closes the menu, its line slips into its city, the screen zooms gently into
  the Earth there, and the new page fades in: about 1.3 seconds in all. Pages without a globe
  only fade. Choosing the page one is on just closes the menu. With reduced motion pages
  open plainly. Keep all of this subtle.
- Under the mouse a line brightens and keeps following. With reduced motion the globe and the
  lines stay still.
- On Home, city lights and thin arcs between cities show on the Earth, which keeps spinning.
- News markers, cards, my name block and all globe clicks are off.
- Closing restores everything. Opening and closing quickly must not break it.

### Projects
My later instructions replaced the design image for this page.
- Follows the site's theme: deep night blue when dark, white and ice blue when light, with
  the same woven cloth as Home behind the cards. The images keep their own white or black behind them. Newsreader headings, Inter text.
- A sideways row of four cards, one centered at a time: Codepreneur Network, Connecting the
  Dots, Prompt Injection in Legal LLMs, BeamNG.drive. Their texts are mine: do not reword them.
- The heading crossfades to "Research" on card 3. Four dots fill as the row moves.
- Wheel, trackpad, drag, swipe, arrow keys and dots all move the row, one card at a time.
- The pointer is a weight on the card: the side under it sinks, up to 12 degrees. No tilt with
  reduced motion.
- Images are the files in `public/images/`: never redrawn, cropped, stretched or enlarged.

### Writing
- A plain list with a line between items: the title, and its faint date at the other end.
- Texts are Markdown files in `content/writing/`, shown word for word. Never reword or correct
  them; tell me if something looks wrong. `list.json` there sets the order, list titles and tags;
  a new file not named in it is added at the end. No date in a file means none is shown.
- `site/articles.js` turns each into a page at `/writing/<slug>/` during the build.
- A file with `draft: true` is left out of production completely. It shows, marked "Draft", on
  Vercel's previews and in development.
- Articles: one 680px column, Newsreader text, Inter for details and Works Cited, a thin
  ice-blue progress bar, and contents in the left margin on wide screens. Their page color
  and cloth are the same as on Writing, in both themes.

Use clear placeholders for project content until I provide it.

## 8. Vercel
- God's Eye View gets live data through its **local development server**, which Vercel
  does not run. Rebuild each route the site uses as a Vercel Function in `api/`, reusing
  the logic in `server/providers/`.
- Keys (for example FIRMS_MAP_KEY for fires) go in Vercel environment variables, never
  in the repo. Before wiring a source, tell me if it needs a key, limits use or may
  refuse requests from cloud servers.
- `FIRMS_MAP_KEY` is required for fires. `OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET`
  are optional; when OpenSky does not answer, flights come from adsb.lol for busy regions.
- Do not deploy the development server.

### Speed
- Home's text and buttons load first (`main.js`); the globe follows (`home.js`).
- The canvas covers only the part of the globe on the screen, and draws fewer pixels on
  computers that cannot keep up. It stops when scrolled out of sight.

## 9. Status
Every page, the menu, the live layers and the phone layout are built. Still to do:
1. Check the site on Vercel, on a real phone and in other browsers, and its speed.
2. Fires with a real key.
3. My project and writing content, X profile and edtech link.

## 10. A change is done only when
- The production build succeeds and the Vercel preview loads with no console errors.
- You have screenshots at 1440x810 and 390x844 (menu closed and open)
  and have listed every difference from this file.
- For live layers: each one shows real data on the preview, checked against its source,
  or you tell me plainly that it does not and why.
