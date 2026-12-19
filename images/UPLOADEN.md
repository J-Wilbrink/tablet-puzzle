# Adding pictures

You don't need to install anything. Everything happens on the GitHub website.

## 1. Pick the right pictures

- **Get them from Pixabay** (pixabay.com). Everything there is free to use.
  Download the largest size offered (1920 px is fine).
- **Keep the file name Pixabay gives you**, for example
  `suju-foto-dog-10361846_1920.jpg`. It contains the maker's name and the
  Pixabay number, and that's how we record where the picture came from.
  Pictures from somewhere else? Then say in the pull request where they came
  from and under which licence.
- **Never personal or family photos.** This repository and the website are public.
- Cheerful and colourful, with clearly different areas. Avoid big plain or dark
  areas (an empty sky, fog, a dark forest), because they're very hard to puzzle.

## 2. Upload them

1. On GitHub, open the `images` folder and then the right category:
   - `natuur`: Natuur
   - `dieren`: Dieren
   - `dingen`: Alledaagse dingen
2. Click **Add file → Upload files** and drag your pictures in.
3. At the bottom, choose **"Create a new branch … and start a pull request"**,
   click **Propose changes**, and then **Create pull request**.

## 3. Let them be added to the app

Ask Claude to "add the new pictures". Claude then runs the script
`tools/add_images.py`, which makes the puzzle-sized pictures and small previews,
and adds them to the list the app reads (`images/library.json`). After that pull
request is merged, the pictures show up on the iPad.

(Anyone comfortable with a terminal can run `python3 tools/add_images.py`
themselves. It needs Python 3 and Pillow.)
