# Puzzel voor Oma — project brief

This file is the starting point for every Claude Code session in this repository. Read it fully before making changes.

## What we're building

A jigsaw puzzle web app for elderly people, used on an iPad. It's built first for one person (the owner's grandmother), and possibly shared more widely later.

The goal is calm, ad-free puzzling with as little friction as possible. She picks a picture, picks how many pieces, and puzzles. There are no accounts, ads, scores, timers, notifications or tracking.

The project owner is not a developer. She is an experienced product manager. Explain changes in plain language, ask product questions when something is unclear, and never assume she can debug code herself.

## Who uses it

- **Player:** an older adult on a recent iPad running a recent iOS version. Fingers may be less precise, eyesight may be weaker, and she should never need help from someone else to use the app.
- **Family (maintainers):** add new images to the library through this repository. They never need to touch anything on the iPad except opening the app.

## Design principles (in order of priority)

1. **Nothing can go wrong.** No accidental navigation, zooming, page refreshes, text selection or long-press menus. Progress is never lost by accident.
2. **Big and clear.** Buttons are at least 60×60 pt and always have a text label (icons alone are not enough). Body text is at least 20 pt. High contrast. No small grey text.
3. **Very few choices.** At most two decisions before puzzling: which picture, and how many pieces. No settings screen in v1.
4. **Calm.** No timers, scores, streaks, pop-ups or flashing. Feedback is gentle (a soft click when a piece fits, a quiet "Goed gedaan!" at the end).
5. **Forgiving.** Generous snapping, undo-able actions, and confirmation before anything destructive.

## Language

All user-facing text is **Dutch**. Keep sentences short and concrete. Form of address: **"je"** (decided by the owner). Keep all text in one file (`js/text.js`) so it can be changed in one place.

## V1 scope

### 1. Start screen
- If a puzzle is in progress: a large **"Verder puzzelen"** button showing a thumbnail of that puzzle, plus **"Nieuwe puzzel"**.
- Otherwise: go straight to choosing a picture.
- *Changed in step 5:* this is not a separate screen. "Verder puzzelen" sits at the top of the picture chooser (see Decisions).

### 2. Choose a picture
- Images are grouped in categories (e.g. Natuur, Dieren, Bloemen, Nederland). The categories come from the image library manifest (see below).
- Large thumbnails in a simple scrolling grid. Category tabs or large category buttons at the top.
- Tapping a thumbnail goes to step 3. A clear **"Terug"** button is always visible.

### 3. Choose number of pieces
- Show a few options as large buttons, each with the number and a small grid preview drawn over the chosen image.
- Options come from one configurable list, `PIECE_OPTIONS`. Use **[12, 24, 48, 100]** (confirmed by the owner for now).
  - The owner originally proposed 50/100/200/250. These were reduced because pieces become too small to handle on an iPad screen (at 250 pieces, each piece is under 1 cm). Revisit after testing on the real device.
- The grid adapts to the image's aspect ratio. Choose columns × rows so that pieces are as close to square as possible and the total is close to the chosen number. Never stretch or distort the image.

### 4. Puzzle screen
- **Board:** the puzzle area, as large as possible.
- **Tray:** a scrollable strip holding the loose pieces. It sits beside the board in landscape and below the board in portrait. Pieces start in the tray in random order, all oriented correctly (no rotation, ever).
- **Moving pieces:** both methods always work, and no setting is needed to switch between them:
  - **Drag** a piece from the tray (or the board) and drop it.
  - **Tap** a piece to select it (clearly highlighted), then tap the spot on the board where it should go.
- **Snapping:** if a piece is dropped reasonably close to its correct spot (start with a tolerance of about 40% of the piece size, and tune it), it snaps into place with a soft sound and a short visual confirmation. Correctly placed pieces lock and can no longer be moved.
- A piece dropped in the wrong place stays where it was dropped on the board. It can be picked up again, or tapped and sent back to the tray.
- **Piece shapes:** classic jigsaw shapes with tabs and blanks, not plain squares. Edges are clearly visible, with a subtle outline or shadow.
- **Controls:** a small fixed set of large, labelled buttons:
  - **"Bekijk foto"**: shows the full image over the board. Tap again or tap "Sluiten" to return.
  - **"Hint"**: picks one unplaced piece, scrolls the tray to it, makes it glow, and pulses its target spot on the board for a few seconds.
  - **"Opnieuw beginnen"**: asks "Weet je zeker dat je opnieuw wilt beginnen?" with large "Ja" / "Nee" buttons. On yes, all pieces go back to the tray, shuffled.
  - **"Stoppen"**: returns to the start screen. Progress is kept automatically, so no confirmation is needed.
- ~~**Ghost image**~~: removed after testing; it made the puzzle far too easy (see Decisions).

### 5. Completion
- When the last piece is placed: a gentle "Goed gedaan!" with the finished image shown large, plus buttons for **"Nog een puzzel"** and **"Terug naar begin"**. No confetti explosions or loud sounds.

### Saving progress
- Save automatically after every placed piece: which image, which piece count, and the position of each piece. Use IndexedDB or localStorage.
- Only one puzzle in progress at a time. Starting a new puzzle while one is in progress asks for confirmation first.

### Install and offline
- The app must work when added to the iPad home screen ("Zet op beginscherm"). That means a web app manifest, an app name, icons and full-screen display.
- After the first visit, it must work fully offline. A service worker caches the app and the image library. Make sure that adding new images and deploying them updates the cache.

## Out of scope for v1

- Uploading her own photos from the iPad (privacy reasons; see below)
- Accounts, logins, syncing between devices
- Piece rotation
- Scores, timers, leaderboards, achievements
- Ads, analytics, tracking of any kind
- Multiple puzzles in progress at the same time
- A settings screen
- A native iOS app / App Store release (a possible later step, e.g. via Capacitor)

## Image library

- Images live in `images/<category>/`. A manifest file, `images/library.json`, lists every image:
  ```json
  {
    "categories": [
      { "id": "natuur", "name": "Natuur" }
    ],
    "images": [
      {
        "id": "zonsondergang-strand",
        "title": "Zonsondergang aan het strand",
        "category": "natuur",
        "file": "images/natuur/zonsondergang-strand.jpg",
        "thumb": "images/natuur/thumbs/zonsondergang-strand.jpg",
        "source": "Unsplash — photographer name",
        "license": "Unsplash License"
      }
    ]
  }
  ```
- **Image rules:**
  - Only images we are allowed to use, such as Unsplash, Pexels or Pixabay licenses, public domain, or the family's own *non-personal* photos. Always fill in `source` and `license`.
  - **Never** add personal or family photos. This repository and the GitHub Pages site are public.
  - **Style:** photos and illustrations are both fine (owner's choice).
  - **The family supplies the images.** Claude does not draw or generate them.
  - Prefer cheerful, clear, colourful images with distinct areas. Large areas of plain sky or water are very hard to puzzle.
  - Main image: longest side about 2400 px, JPEG, about 80% quality. Thumbnail: longest side about 400 px.
- Provide a simple, documented way to add images, e.g. a script that generates the thumbnails and updates `library.json`. Explain how to use it in `README.md` in plain language.

## Technical approach

- **Plain HTML, CSS and JavaScript. No framework and no build step.** The repository is served as-is by GitHub Pages. This keeps it simple to deploy and maintain.
- Draw pieces with `<canvas>` or SVG, clipped from the source image using jigsaw-shaped paths.
- Use Pointer Events for drag and tap.
- **Block unwanted iPad behaviour:**
  - viewport `user-scalable=no`
  - `touch-action: none` on the board and pieces
  - `overscroll-behavior: none`
  - `user-select: none` and `-webkit-touch-callout: none`
  - prevent gesture events (pinch zoom)
  - make sure a swipe from the edge cannot navigate away
- Make the layout work in both landscape and portrait, and adapt to different iPad sizes.
- Keep it smooth with 100 pieces on a recent iPad.
- Hosting: GitHub Pages from the `main` branch.

## How to work in this repo

- **`main` is what grandma sees.** Every change goes through a pull request with a short, plain-language description: what changed and how to test it on the iPad.
- Work in small steps that can each be tested on its own. Don't combine unrelated changes.
- After each change, tell the owner exactly what to try and what she should see.
- If a request conflicts with the design principles above, say so and suggest an alternative before building.
- Keep this file up to date when decisions change.
- Whenever a `.css` or `.js` file changes, raise the `?v=` number on the four file links in `index.html`. Without it, Safari can combine a new page with old saved program files (this caused blank buttons after step 4).

## Build order

1. **Basic puzzle:** one fixed image, 12 square pieces, drag and snap, working on an iPad in Safari. Deployed to GitHub Pages.
2. **Real puzzle feel:** jigsaw-shaped pieces and the scrollable tray, in landscape and portrait.
3. **Choosing:** image library with categories, picture chooser, piece-count chooser with aspect-ratio-aware grids.
4. **Help and controls:** Bekijk foto, Hint, Opnieuw beginnen, completion screen.
5. **Safety:** auto-save and resume, blocking of accidental gestures.
6. **App feel:** home-screen install, icons, offline support.
7. **Tap to place** as an alternative to dragging.
8. **Test with grandma:** hand it over without explanation, observe, and turn the findings into GitHub Issues.

## Open questions

- None at the moment.

## Decisions

- Form of address: **"je"**.
- Piece counts: **12, 24, 48, 100** for now; revisit after testing on the real iPad.
- Categories: **Natuur** (`natuur`), **Dieren** (`dieren`), **Tekeningen** (`tekeningen`; was "Alledaagse dingen"). Photos and illustrations are both fine. About **10 images per category** for launch. The owner uploads the images; see `images/UPLOADEN.md`.
- Sound: a soft click when a piece fits is **on**; nothing else.
- **No separate start screen** (decided in step 5). The picture chooser is the first screen. When a puzzle is in progress, a large green **"Verder puzzelen"** button with a thumbnail sits at the top of it. Choosing a picture there is "Nieuwe puzzel". This saves a screen and a decision.
- **"Stoppen" became "Terug naar plaatjes"**: it saves (progress is saved anyway) and goes back to the picture chooser, with no question. There is no separate "go back" button, to keep the number of buttons down.
- The completion screen shows only **"Nog een puzzel"**. Without a start screen, "Terug naar begin" would do the same thing.
- **No ghost image** on the board, for any piece count: it made the puzzle far too easy. "Bekijk foto" is the way to look at the picture.
- The completion message is **"Goed gedaan!"** with the body text **"Tobi is trots op u"**. This is a personal message, so it uses "u" on purpose; the rest of the app keeps "je".
- **App icon:** a green jigsaw piece on cream (option A; drawn by `tools/make_icons.js`). The name under the icon is **"Puzzel"**, because "Puzzel voor Oma" gets cut off; the app's title stays "Puzzel voor Oma".
- **Updates are automatic; no "Vernieuwen" button.** The page is fetched fresh whenever there is internet, and the service worker keeps everything for offline use. When the app comes back from the background, it checks for a new version and switches to it on the picture list, never mid-puzzle. New pictures in `library.json` are saved for offline use automatically.
- **Tap to place** (step 7): tap a loose piece to select it (white-and-blue outline), tap again to let go. With a piece selected, tapping the board glides it there; a tap inside its own spot (widened by 15% of a piece) puts it in place. With a board piece selected, tapping the tray puts it back. Tapping another loose piece selects that one. A press that doesn't move counts as a tap, even a slow one.
- **Finished pictures** get a green **"Gedaan ✓"** ribbon and move to the back of their category, the most recently finished last. They can still be chosen again.
- Progress and the list of finished pictures are kept in the iPad's browser storage (`localStorage`). Clearing Safari's website data erases them.
- "Hint" prefers a piece that fits next to an already placed piece, then an edge piece. Tapping "Hint" again while that piece is still loose shows the same piece. When zoomed in, the board glides so the spot is in view.
