# Adding pictures

You don't need to install anything. Everything happens on the GitHub website.

## 1. Pick the right pictures

- **Illustrated / cartoon style**, cheerful and colourful, with clearly different areas.
  Avoid big plain areas (an empty sky or sea), because they're very hard to puzzle.
- **Only pictures we're allowed to use**, such as free licences from
  Unsplash, Pexels or Pixabay, or public domain. Write down where each one came from.
- **Never personal or family photos.** This repository and the website are public.
- JPEG or PNG, as large as you can get it (at least 1600 px on the longest side).
  You don't need to resize anything. That's done for you later.
- Give each file a simple name: lowercase, no spaces, hyphens between words.
  For example `kat-in-de-tuin.jpg`.

## 2. Upload them

1. On GitHub, open the `images` folder and then the right category:
   - `natuur`: Natuur
   - `dieren`: Dieren
   - `dingen`: Alledaagse dingen
2. Click **Add file → Upload files** and drag your pictures in.
3. At the bottom, choose **"Create a new branch … and start a pull request"**,
   then click **Propose changes**. Nothing reaches the iPad until it's merged.

## 3. Write down the source

In the same pull request (or a new one), open `images/bronnen.txt`, click the
pencil icon and add one line per picture:

```
dieren/kat-in-de-tuin.jpg | Kat in de tuin | Pixabay — artist name | Pixabay License
```

That's: file | title (Dutch) | where it came from | licence.

## What happens next

Once the pictures are in, Claude adds them to the app's picture library and makes
the small preview images (build step 3). After that there'll be a script for it,
explained in the README.
