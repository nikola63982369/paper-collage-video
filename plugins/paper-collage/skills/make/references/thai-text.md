# Thai text on screen

Problems with Thai text in a video are usually silent. There's no error, but a vowel is missing or a tone mark floats in the air. Always look at the rendered picture.

## What the template already takes care of

- The fonts have Thai, English and digits: Noto Sans Thai (condensed, weight 900) for the big words and Trirong italic for the small labels. The files are part of the project, so rendering needs no internet connection.
- Big words that move letter by letter are split into letter groups. Vowels above and below the line and tone marks always stay with their consonant.
- When the first line has a tone mark stacked on an upper vowel (as in เรื่อง, กี่ and น้ำ), the layout leaves more room between the word and the label above it.

## Choosing the big word

- Use 1–2 words, with no more than 8–9 characters per line. The shorter the word, the larger the letters. `คลิปกระดาษ` is close to the limit.
- Split anything longer into two lines with `\n`, between words and never inside one, and make room by using a lower subject.
- Choose a word that means something by itself. Someone who reads only the big word should be able to guess what the clip is about.
- Type `แ` as one character, not `เ` twice, and type sara am as the single character `ำ`, not `ํ` and `า`. They look the same, but the big word moves letter by letter, so a vowel typed in two parts comes apart. `npm test` catches this.

## Small labels and the bottom label

- Write the way people talk, short enough for one line. The bottom label holds about 20 characters.
- Put a space between phrases, not between all the words, and one space after ๆ.
- Write a range of numbers with `–`, as in `101–250 บาท`.
- The label for a stand-in picture is `ภาพประกอบ` in a Thai clip and `Illustration` in an English one.

## Changing the font

1. Use a font that really has Thai letters. Popular headline fonts such as Anton, Bebas Neue, Oswald, Playfair Display and Instrument Serif **have none**, and another font takes over without a warning. Kanit, Prompt, Sarabun and Mitr do have Thai (OFL license, free to use).
2. Put the `.woff2` file in `public/fonts/` and edit `src/config/fonts.ts` and `src/config/theme.ts`.
3. A new font for the big word has to be measured, or the words run off the screen or come out too small. Run `pip install fonttools brotli`, then `python scripts/measure_font.py public/fonts/font.woff2`
4. Run `npm run sheet` and zoom in on ุ ู ฎ ฏ ญ ฐ and on words with stacked tone marks.

## If you make the video with another tool

- In MoviePy, don't use `TextClip` for Thai. In our tests it cut about 28% off the vowels below the line and the tails of g, j, p, q and y, without a warning. Draw the text with Pillow on a transparent picture (with `layout_engine=ImageFont.Layout.RAQM` and extra space above and below) and lay that over the video.
- Don't bake Thai lettering into AI-generated pictures. It's often misspelled, and you can't correct it later.
