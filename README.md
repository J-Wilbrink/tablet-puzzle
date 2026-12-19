# Puzzel voor Oma

A calm, ad-free jigsaw puzzle for the iPad. See `CLAUDE.md` for the full plan.

## Where it lives

The app runs from GitHub Pages: https://j-wilbrink.github.io/tablet-puzzle/

Whatever is on the `main` branch is what Oma sees.

## Status

**Steps 1 and 2 of the build order are done:** one fixed picture, cut into 12
classic jigsaw pieces. The loose pieces sit in a tray beside the board (iPad
sideways) or below it (iPad upright). Swipe along the tray to scroll it. Drag a
piece towards the board to pick it up. It clicks into place when it's close
enough.

For testing a bigger puzzle, add `?stukjes=48` (or another number up to 150) to
the web address.

## Pictures

The pictures and their sources are listed in `images/library.json`. To add new
pictures, see `images/UPLOADEN.md`. In short: upload them on GitHub into the
right folder, then let `tools/add_images.py` process them.

The tulip-field picture in `images/nederland/` is a placeholder drawn for this
project (see `tools/teken-tulpenveld.py`).

## Files

- `index.html`: the page
- `css/style.css`: how it looks
- `js/text.js`: every Dutch sentence the player sees, in one place
- `js/puzzle.js`: the puzzle itself
- `images/`: the pictures, plus `library.json` listing them
- `tools/add_images.py`: prepares new pictures and adds them to the list
