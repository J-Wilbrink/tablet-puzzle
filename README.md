# Puzzel voor Oma

A calm, ad-free jigsaw puzzle for the iPad. See `CLAUDE.md` for the full plan.

## Where it lives

The app runs from GitHub Pages: https://j-wilbrink.github.io/tablet-puzzle/

Whatever is on the `main` branch is what Oma sees.

### Putting it on the iPad's home screen

1. Open the address above in **Safari** on the iPad, with internet.
2. Tap the **share button** (the square with an arrow pointing up).
3. Choose **"Zet op beginscherm"** and tap **"Voeg toe"**.
4. A green puzzle-piece icon called **"Puzzel"** appears on the home screen.
   From now on, open the app with that icon.

After that first visit, the app and all pictures are kept on the iPad, so it
also works without internet. Updates and new pictures arrive by themselves
whenever the iPad has internet; there is nothing to tap. A new version is
switched to on the picture list, never in the middle of a puzzle.

## Status

**Steps 1 to 7 of the build order are done.** Choose a picture (by category)
and how many pieces, then puzzle. The loose pieces sit in a tray beside the board
(iPad sideways) or below it (iPad upright). Swipe along the tray to scroll it,
and drag a piece towards the board to pick it up. Or tap a piece (it lights up)
and then tap the spot on the board where it should go. It clicks into place when
it's close enough.

The tray stays the same modest size however many pieces there are, so the
board stays big. Use "+ Groter" and "− Kleiner" (or pinch the board with two
fingers) to zoom in on the board. When zoomed in, drag an empty part of the
board with one finger to move around.

The buttons at the top also offer "Bekijk foto" (the whole picture), "Hint"
(one piece and its spot light up), and "Opnieuw beginnen" (all pieces back in
the tray, after a question).

Progress is saved after every piece. "Terug naar plaatjes" goes back to the
pictures, where "Verder puzzelen" continues the puzzle. Finished pictures get a
"Gedaan ✓" ribbon and move to the back of their category.

## Pictures

The pictures and their sources are listed in `images/library.json`. To add new
pictures, see `images/UPLOADEN.md`. In short: upload them on GitHub into the
right folder, then let `tools/add_images.py` process them.

## Files

- `index.html`: the page
- `css/style.css`: how it looks
- `js/text.js`: every Dutch sentence the player sees, in one place
- `js/app.js`: the screens (choosing a picture and number of pieces)
- `js/puzzle.js`: the puzzle itself
- `images/`: the pictures, plus `library.json` listing them
- `tools/add_images.py`: prepares new pictures and adds them to the list
- `manifest.webmanifest`, `icons/`: the app's name and icon on the home screen
- `sw.js`: keeps the app and pictures on the iPad so it works offline
- `tools/make_icons.js`: draws the icon files (only needed if the icon changes)
