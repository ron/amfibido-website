# Adding a translation

Each language has rules at `/rules/xx/`, a card reference at `/rules/xx/reference/`, a PDF manual, and a flag in the language switcher. Examples below use `xx` for the lowercase language code (`it`) and `XX` for the uppercase folder code (`IT`). The Italian translation is the most recent complete example. To see every file it touched, run `git log --stat -- rules/it.njk`.

## What you need

1. **The manual PDF.** The export from the design tool is usually 30+ MB.
2. **A zip of the card images.** It has one PNG per card, 119 cards in total, with the same set as `images/EN/`.

Put both files in `_incoming/`, which is git-ignored. Claude Code can't read `~/Downloads` because macOS blocks it.

## 1. Card images

```bash
mkdir -p images/XX && unzip -j _incoming/cards.zip '*.png' -d images/XX
```

Every filename must match `{level}_{type}_{sub}_{Name}.png`:

| Part | Values |
|---|---|
| level | `1`–`5`, or `S` for sensei (then `S_____Name.png`) |
| type | `F` fighter, `A` action, `E` equipment, `_` sensei |
| sub (fighter) | `F` frog, `T` **toad**, `U` **turtle**, `L` lizard, `C` crocodile, `S` salamander, `N` snake, `P` spawn |
| sub (action) | `C` combo, `_` normal |
| Name | Translated name with `_` for spaces. Use ASCII only (`Schildkroete`, not `Schildkröte`). |

Turtles **must** use `U`. If they use `T`, they show up as toads in the filter.

Each `{level}_{type}_{sub}` group must hold the same number of cards as in `images/EN/`. Rule notes from `context/cards.md` are attached to translated cards by matching the artwork against the English card in the same group (`_data/cardReference.mjs`), so file names don't matter for that. If a group count differs, the build prints a `[cardReference]` warning and that group gets no notes. Compare the counts:

```bash
for d in EN XX; do ls images/$d/*.png | xargs -n1 basename | cut -c1-5 | sort | uniq -c > /tmp/$d.txt; done; diff /tmp/EN.txt /tmp/XX.txt && echo "groups match"
```

## 2. Thumbnails

```bash
npm run generate:card-thumbs
```

This finds every two-letter folder in `images/` and writes 150×210 thumbs to `images/XX/thumbs/`. Commit the thumbs (the build regenerates them too).

## 3. Manual PDF

All manuals are flattened to one 1800×1400 JPEG per page at 150 dpi, which keeps them at roughly 4–6 MB. Ghostscript's `/ebook` setting alone isn't enough: on the layered design export it only got 31 MB down to 14 MB. Flatten the pages like this:

```bash
W=$(mktemp -d)
gs -q -dNOPAUSE -dBATCH -sDEVICE=png16m -r150 -dTextAlphaBits=4 -dGraphicsAlphaBits=4 \
   -sOutputFile=$W/p%02d.png _incoming/manual.pdf
magick $W/p*.png -quality 80 -units PixelsPerInch -density 150 -compress jpeg \
   "documents/Amfibido Game Manual <Language>.pdf"
```

Open the result and zoom in on the small print. If it's soft, use `-quality 85`, which adds about 0.8 MB. The text won't be selectable, the same as the other manuals.

## 4. Code checklist

- [ ] `i18n/xx.json`: copy `i18n/en.json` and translate it. Point `rules.manualPdf` and `cardReference.pdfUrl` to the new PDF. Use the manual's terms for the card types in `cardReference.types`.
- [ ] Add `"xx": "<language name>"` to the `lang` block of **every** `i18n/*.json`.
- [ ] `_data/i18n.mjs`: add `xx: load("xx")`.
- [ ] `rules/xx.njk`: copy another language's file and replace the code.
- [ ] `_data/cardReference.mjs`: update the `commentsByName` maps, add a `COMMENTS_XX` line in `parseCardsMdComments`, add the code to the `for (const slug of [...])` loop, and add it to `uiLanguages`.
- [ ] `context/cards.md`: add a translated `COMMENTS_XX:` block under every `COMMENTS:` block. Use the card names from the translated cards and the terms from the translated manual (for Italian: *allievo* = fighter, *Scambio* = Switcheroo, *potere di base* = base power, *zona di recupero* = cooldown zone). Missing blocks fall back to English.
- [ ] `_includes/lang-switcher.njk`: add a flag button.
- [ ] `_includes/base.njk`: add the code to the hreflang list.
- [ ] `js/i18n.js`: update `SUPPORTED`, the `translations` map, the path regex, and the `fetch` and `loaded[n]` lists.
- [ ] `rules.njk`: add a noscript link, update `go()`, add the stored-language check, and add country codes to the geo redirect.
- [ ] `index.njk`: add a floating "rules in your language" link, and update the stored-language and geo logic.
- [ ] `scripts/check-seo.js`: add the code to all language arrays.
- [ ] `docs/seo.md`: update the number of rules language URLs.

## 5. Verify

```bash
npm run build:prod && npm run check:seo
```

Then run `npm start` and check:

- `/rules/xx/` is translated, and the PDF downloads.
- `/rules/xx/reference/` shows 119 cards with thumbs, the level and type filters work (toads vs turtles too), and cards with notes show them in the new language.
- The switcher works between all languages on both the rules page and the reference page.
- On `/rules/`, with `localStorage.amfibido_lang = "xx"`, the page redirects to `/rules/xx/`.

Finally, delete `_incoming/`.
