# UI tests

Playwright drives the real React front end in Chromium. The tests run with "reduce motion" switched on, so the start-up animation stays away (except in `splash.spec.ts`). The Tauri desktop shell is replaced by
`tauri-shim.js`, which sends every command to a small local server (`src-tauri/src/bridge.rs`,
built with `--features uitest`). That server runs the **real Rust code** (import, check, solver,
editing), so a test that builds a timetable runs the real solver. File dialogs are answered by the
tests (`setDialog`).

```
npm run test:ui          # build the front end, then run everything
npm run test:ui:only     # run without rebuilding the front end
UPDATE_SHOTS=1 npx playwright test screenshots   # refresh docs/screenshots (light and dark)
```

Needs Chromium (`/opt/pw-browsers/chromium`, or set `CHROMIUM_PATH`) and the usual Rust/Tauri
build libraries, because the bridge links the app's Rust code. A few tests read the PDFs they make with
`pdftotext` and `pdffonts` (Ubuntu: `sudo apt install poppler-utils`).

| File | Covers |
| --- | --- |
| `import-check-build.spec.ts` | import (and importing twice), the check page, building, saving, stopping |
| `timetable.spec.ts` | class/teacher/room/master views, drag and drop, red slots, swap, lock, undo/redo, room picker, improve |
| `copy-and-links.spec.ts` | copy lessons to other classes, same-time links |
| `rules-and-setup.spec.ts` | Rules & limits, relaxation, save/close/open, time-off grid, theme |
| `print-export.spec.ts` | school logo, print page (what to print, paper, colour/B&W, preview), PDF, PNG, Excel, timetables CSV and the lesson list, following what is ticked |
| `backups.spec.ts` | backup folder, back up now, keep N, automatic backup on save, restore as a new file, missing folder |
| `splash.spec.ts` | start-up animation: length, skip by click or key, reduced motion, switch off, double-clicked file |
| `history.spec.ts` | change history: plain-language entries with times, undo/redo with buttons and keys, a rebuild as one step, empty after opening |
| `locks.spec.ts` | locks that make a build impossible are named and can be unlocked, amber/red reasons while dragging, locks saved in the file |
| `substitutions.spec.ts` | absences (whole day, part-day), accept / choose / no cover, rule warnings, counts and reset, cover sheet PDF and CSV, saved, timetable untouched |
| `lessons-filter.spec.ts` | Lessons page: search box, subject/teacher/class/room filters, "Showing N of M", filters kept while editing, adding and deleting, Greek search |
| `long-blocks.spec.ts` | sessions of up to 6 periods: the editor's limit and hint, check messages, a 3 + 3 + 4 lab built on three days, shown in class/teacher/room views, PDF, CSV and Excel |
| `greek-pdf.spec.ts` | Greek and Cyrillic names in the timetable PDF and the cover sheet PDF; English-only PDFs unchanged |
| `unsaved.spec.ts` | unsaved changes: closing the window (simulated close request), closing the school and opening a backup ask Save / Don't save / Cancel; no question after opening or saving; a failed save closes nothing |
| `screenshots.spec.ts` | a tour of every page in light and dark mode |
