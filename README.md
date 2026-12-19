# Puzzel voor Oma

A calm, ad-free jigsaw puzzle for the iPad. See `CLAUDE.md` for the full plan.

## Where it lives

The app runs from GitHub Pages: https://j-wilbrink.github.io/tablet-puzzle/

Whatever is on the `main` branch is what Oma sees.

## Status

**Step 1 of the build order is done:** one fixed picture, 12 square pieces,
drag a piece onto the board and it clicks into place when it's close enough.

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
