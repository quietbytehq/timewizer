# Third-party notices

Timewizer is licensed under the Apache License 2.0 (see `LICENSE`). It includes the following
third-party material, under its own licence.

## Noto Sans (font)

- Files: `src/assets/fonts/NotoSans-Regular-subset.ttf`, `src/assets/fonts/NotoSans-Bold-subset.ttf`
- What: Noto Sans version 2.015, cut down (subset) to Latin, Greek and Cyrillic letters, punctuation and
  a few symbols. Used only inside PDF files that Timewizer makes, for names with letters the built-in
  PDF fonts do not have.
- From: The Noto Project Authors, <https://github.com/notofonts/latin-greek-cyrillic>
  (files from <https://github.com/notofonts/notofonts.github.io>, commit
  `28b15b4b43b7bed62b5cf6e6b0b5ff5846270535`). Made by `scripts/make-pdf-font.sh`, which checks the
  SHA-256 of every downloaded file.
- Copyright 2022 The Noto Project Authors.
- Licence: SIL Open Font License, Version 1.1. The full text is in `src/assets/fonts/OFL.txt`.
  The subset files are a "Modified Version" under that licence and keep the font's name and licence
  information inside the files. The font is not sold on its own.

Other libraries that Timewizer uses are listed, with their licences, in `package.json`,
`package-lock.json`, `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`.
