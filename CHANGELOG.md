# Changelog

## 0.2.4

Security update (nothing changes in how Timewizer looks or works)
- The libraries that read and write Excel files are updated (calamine 0.41, rust_xlsxwriter 0.107, and through them zip 9.10). Importing a damaged or deliberately broken spreadsheet can no longer crash the app or use up memory.
- The school file library is updated (rusqlite 0.44 with a newer SQLite), fixing a reported SQLite flaw.
- Smaller fixes from routine updates: serde_json, url and cookie.
- The Flatpak build files now use the same fixed versions as the other installers (vite 8.4.4, DOMPurify 3.5.1).
- Old school files open as before; the file format does not change.

## 0.2.3

Unsaved changes
- Closing the window (the window's close button, Alt+F4 or quitting from the system) with unsaved changes now asks first: **Save**, **Don't save** or **Cancel**. Before, the window closed at once and the changes were lost.
- Closing the school and opening a backup ask the same question (before, they only offered OK or Cancel, with no way to save from there).
- **Save** closes only after the school was saved. If saving fails (for example, the file's folder is gone), nothing is closed, the changes stay on screen and the reason is shown.
- A school that has just been opened or saved never asks.
- Escape means Cancel.

## 0.2.2

Lessons page
- Search box and filters for subject, teacher, class and room above the lesson list. They combine (a lesson must match all of them), show "Showing N of M lessons", and **Clear filters** brings every lesson back.
- The filters stay in place while lessons are edited, added or deleted. The lesson being edited stays on screen even if it no longer matches, and says so.
- Search ignores capital letters and accents and works with any alphabet (for example Greek).
- Long lists (lessons, teachers, classes, rooms) draw their first 200 entries and a **Show more** button, so filtering a 1,800-lesson school takes a fraction of a second. The count always covers every matching lesson.

Longer blocks
- A session can now be up to 6 periods in a row (before: 3), or the number of periods in the longest school day of the class's shift if that is smaller. A short day (for example a 3-period Friday) does not lower the limit: a block is only placed on the days it fits, and Check before building names the days it skips. It is refused only when no day can hold it. A lab of 10 periods a week can be entered as "2 × 3 periods" and "1 × 4 periods"; the user guide has the steps.
- The lesson editor, the checks, building and import all use this one limit. Blocks keep the rules of double periods: one shift, periods next to each other, one room, never across a break that cannot be crossed.
- New plain-language messages: which days are too short for a block (Check before building and the Build page), a block longer than a teacher's "most periods in a row" or "most periods per day", and when a subject's sessions can only go on fewer days than they need.
- Fix: when one lesson of a subject could use only a few days (for example a 4-period block), the "one session of a subject a day" rule was loosened for all lessons of that subject in that class. Now the days any of its sessions can use are counted.
- School files do not change: old files open as they are, and files with long blocks stay in the same format.

PDF font for other alphabets
- Greek, Cyrillic and other non-Western names in PDFs (timetables and the substitutions cover sheet) now use Noto Sans (SIL Open Font License 1.1, see THIRD-PARTY-NOTICES.md) instead of the DejaVu fonts of 0.2.1. The font files are about 250 KB instead of 4 MB, and they load only when a PDF is made, so the app starts as quickly as before.
- Text in Western letters looks exactly as in 0.2.0, and PDFs with only Western names carry no extra font.
- Headings in those letters print without serifs, and italic notes print upright (0.2.1 had serif and italic styles).

## 0.2.1

PDF export
- Embedded Unicode TrueType fonts (DejaVu Sans and DejaVu Serif) in timetable and substitution cover-sheet PDF exports so Greek and other non-Latin characters render properly instead of appearing as `?`.

## 0.2.0

Backups
- New **Backups** page: choose a backup folder (a USB stick, a shared drive, or a folder a cloud service keeps in sync; Timewizer itself stays offline).
- **Back up now**, and an optional backup every time the school is saved.
- Keeps the newest 10 backups of each school (the number can be changed). Backups are named after the school file with the date and time.
- **Restore from backup** lists the backups and opens the chosen one as a new file; the open school is never replaced. Also on the welcome screen.
- Clear messages when the backup folder is missing or cannot be written to. A failed automatic backup never stops the school from being saved.

Start-up
- A short start-up animation (under two seconds). A click or any key skips it. It is not shown when the computer is set to reduce motion, or when a school file is opened by double-click.
- New **Preferences** page (School setup > Preferences) to switch the animation off.

Undo, redo and change history
- New **Change history** panel on the Timetable page: every timetable edit (move, place, swap, take off, lock, unlock, room change, improve, build) is listed in plain words with its time, newest first.
- The Undo and Redo buttons say what they will undo or redo. They are also on the Build timetable page, and Ctrl+Z / Ctrl+Y work there too.
- Building the timetable again is one step: one Undo brings back the whole previous timetable.

Locks and conflict colours
- When locked lessons stop others from being placed, the build page names them (with day and period, and how many sessions each is in the way of) and offers **Unlock these and build again**. Each unplaced session that is held up by locks says so, and names the locks.
- Two locked lessons that clash now name each other.
- Amber boxes while dragging now also cover the "nice to have" rules: a new free period in the middle of a teacher's or class's day, and two sessions of a lesson on days next to each other (when those rules are switched on in Rules & limits). Hovering a box says why.
- Clearer words on the Timetable page: green free, amber allowed but not ideal, red a clash; a locked lesson's tooltip says to unlock it to move it.

Substitutions (new)
- New **Day to day > Substitutions** page: mark a teacher absent for one day, a date range, or only some periods (part-day).
- For each lesson to cover, Timewizer suggests a teacher who is free (not teaching, not on time off, not away, not already covering), stays within their weekly maximum, teaches the same subject if possible, and has the fewest covers so far. Any other teacher can be chosen (with a warning that says which rule it breaks), or "No cover needed".
- Cover counts per teacher for the school year, with a total and a **Reset counts** button (with a confirmation).
- Cover sheet: one page per day as a print-ready PDF, or a CSV file.
- Substitutions are saved in the school file and never change the timetable. A school file with substitutions uses file format 2 (Timewizer 0.1.x will say it needs a newer version instead of losing them); files without substitutions stay in format 1.

Excel and CSV export
- **Save Excel** and **Save CSV** on the Print & export page now hold exactly the timetables ticked under "What to print" (classes, teachers, rooms, master).
- **Save CSV** writes the class, teacher, room and master timetables themselves (a block each, with the period times). The old one-line-per-session list is now **Save lesson list (CSV)**.
- Period times show each day's own bell times where they differ (for example an early Friday), in Excel and CSV; the Master sheet shows the times in its headers.
- Slightly wider columns in the Excel sheets.

## 0.1.3

Large schools
- Dragging, moving, swapping and "Improve quality" on a school with thousands of sessions took 20-40 seconds; they now take a fraction of a second.
- The Master view opens, zooms and scrolls about ten times faster, and the program no longer freezes while a command runs.
- If some sessions are left over after building, a repair step now tries again to place them (it only runs when something is left, and can be cancelled).

Packaging
- The snap now has its own icon (snap/gui/timewizer.png), and the AppStream file names the application icon.

Fixes
- A class could get two sessions of one subject on a day for a group that should have had only one, when another group of the same class had extra sessions of that subject.

## 0.1.2

- Snap and Flatpak packaging.

## 0.1.1

Fixes
- Importing lessons: teacher, class and room names that contain a comma (for example "Khan, Ayesha") are now found, so exporting to Excel and importing again no longer loses lessons.
- Timetable: taking one lesson of a "same time" pair off the timetable now takes its partner off too.
- Timetable: dropping a linked lesson on a free slot no longer opens an empty "Choose a room" window.
- Excel export: a class named "Grade 6" no longer shows the sessions of "Grade 6 A" on its sheet.
- The checker no longer reports a false clash when two sessions of a lesson share a day because no other day can hold them.
- "Improve quality" now always returns the best timetable it found, even when time ran out mid-search.
- Exporting a damaged file with a lesson at period 0 skips that row instead of crashing.

Safety
- School files are checked when they open. A file that is not a school, comes from a newer version, or is damaged gives a clear message instead of a crash. Opening a file never changes it.
- The app now has a strict content security policy and only the permissions it needs. File dialogs are opened by the program itself, and the program only reads or writes files you chose in a dialog (or opened by double-clicking).

## 0.1.0

First release: Linux and Windows installers, timetable builder, import and export.
