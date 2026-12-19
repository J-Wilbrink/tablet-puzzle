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

## The picture

The current picture (`images/nederland/tulpenveld-molen.jpg`, a tulip field with
a windmill) is a placeholder drawn for this project, so there are no licence
issues. The script that drew it is `tools/teken-tulpenveld.py`. Real photos and a
way to add them come in step 3.

## Files

- `index.html`: the page
- `css/style.css`: how it looks
- `js/text.js`: every Dutch sentence the player sees, in one place
- `js/puzzle.js`: the puzzle itself
- `images/`: the pictures
