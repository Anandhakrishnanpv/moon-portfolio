# Site audit — 2026-12-01

What was tested (live build, http://192.168.1.13:5211): Lighthouse (desktop and mobile), a keyboard and
screen-reader pass, load timing on a throttled phone (Fast 4G, CPU ×4, 844×390 landscape), long tasks after
landing in both modes, the scrolling tour, the phone layout, and a visual review.

## Results

| Check | Result |
|---|---|
| Lighthouse accessibility / best practices / SEO | 100 / 100 / 91 (desktop and mobile). Failed: robots.txt (fixed), llms.txt |
| First paint · name · buttons (throttled phone) | 2.0 s · 2.1 s · 6.0 s |
| World ready · moon from orbit (throttled phone) | 13.7 s · 24.2 s |
| Freeze after landing | was 7–10 s → now ≤ 0.27 s (fixed today) |
| Tour scroll smoothness | ~11 fps, pauses up to 1.1 s (open) |
| Keyboard | visible focus, skip link, lang set; Tab reached 12 invisible links (fixed) |

## Fixed today
- 7–10 s freeze a few seconds after landing (late-loaded models compiling on first draw).
- Phone: tip box across the screen, the action button, no way to fly the rocket, cramped objective and HUD.
- 3D canvas hidden from screen readers; the text portfolio shows on keyboard focus; robots.txt.

## Open problems, by impact
1. **The "filter" look** — fixed the same day: banding and halftone off (`?x=toon` brings them back), ink on
   near objects only, no film grain over the game. The comic edition is a full-screen post-process: brightness flattened into 4 bands
   with halftone dots between them, applied to everything — ground, sky, Sun, UI-like signs — on top of film
   grain, vignette, bloom, lens flare and the start page's scan lines. The result reads as a photo filter, not as
   art direction: the ground turns blotchy, gradients dot over, the sky gets a screen-door pattern.
2. **Tour scrolling stutters** (~11 fps): the camera crosses the moon quickly and the ground for each new area is
   built on the fly; every station and beam is drawn throughout.
3. **Slow first load on phones**: 6 s to the buttons, 13.7 s to the world, 24 s to the moon from orbit; 3.6 MB of
   JavaScript and ~7 MB of models before landing.
4. **Word logos in body text and small labels hurt reading** ("Br🛑ke", "F💧el", "the sc★re"): fine in titles,
   noisy in sentences and 10 px labels — and recruiters skim.
5. **Small type**: many labels at 9–10.5 px (mono kickers, HUD terms, station list).
6. **Two `<h1>`s** on the page (the start title and the text portfolio's).
7. **No real domain** — only on the home Wi-Fi; the share image needs an absolute URL once online.
8. **Reduced motion is partial**: the dive, glides and signal field still move.
9. **llms.txt** missing (optional, for AI crawlers).

## Recommendations
- **Visual quality**: drop the full-screen banding and halftone. Keep the world photographic-but-graded (clean
  lunar light, true blacks), and put the comic style where it belongs: the UI, the lettering, ink outlines on the
  hero objects only (rover, rocket, stations — not terrain or sky), and toon-shaded materials on those objects if
  wanted. Lower the grain, keep the flare subtle, remove scan lines outside the start page.
- **Performance**: pre-build the ground along the tour's path before it's needed, throttle chunk builds per
  frame, draw only nearby stations in detail; split the game bundle further; compress textures (KTX2).
- **Typography**: word logos only in titles, buttons and big labels; body and ≤ 12 px text plain; nothing under
  11 px.
- **Accessibility**: a full reduced-motion path (cuts instead of flights), one `<h1>`, keyboard-reachable station
  list in the tour, contrast check of dim labels.

## Awwwards readiness
Design (40%): strong identity and a memorable concept; hurt by the filter look and text noise. Usability (30%):
good keyboard, menu, phone controls now; hurt by load time and tour stutter. Creativity (20%): high — a drivable
moon, rocket, docking, word logos. Content (10%): real résumé content, but thin per project (no images, links,
outcomes beyond bullets). Today it would likely land an honourable mention at best; fixing problems 1–4 and
going online is what moves it to Site of the Day range.

## Worth adding
- Project pages with screenshots or short videos, links to code/demos, and one-line outcomes.
- A résumé PDF download; a custom domain; privacy-friendly analytics.
- A guided "60-second tour" button for recruiters (auto-drives the stations with captions).
- A shareable photo-mode card; a day/Earthrise sky event; ambient sound design per station.
- Visitor guestbook or shared presence (needs a server).
