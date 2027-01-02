# TaskFlow

**A lightweight Kanban board that runs entirely in your browser.** Add tasks, drag them across To Do → In Progress → Done, and everything persists automatically.

![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)
![Status](https://img.shields.io/badge/status-actively%20building-brightgreen?style=for-the-badge)

## Features

- 🌓 Dark/light theme toggle — switch the whole board between dark and light; your choice is remembered, otherwise it follows your OS setting. Press **T** anywhere (except while typing) to flip the theme without the mouse
- 🎲 Sample board — one click (or press **S** anywhere, except while typing) loads a small realistic board (labels, due dates, a card in each state) so first-time users can explore; an empty board loads straight away, a board with cards asks first since it replaces the board
- ⌨️ Keyboard shortcut — press **N** anywhere (except while typing) to jump to the new-task box; Esc leaves it again. Press **/** anywhere to jump to the search box. Press **T** anywhere to switch the theme. Press **O** anywhere to toggle Overdue only. Press **C** anywhere to clear both filters. Press **A** anywhere to jump to the new-column box; Esc leaves it again. Press **E** anywhere to export the board as JSON. Press **I** anywhere to import a board from JSON. Press **D** anywhere to clear the completed cards. Press **S** anywhere to load the sample board
- 📊 Card counter stats header — live count of done vs total cards with a progress bar, due-today count, due-this-week count (tomorrow through seven days out) and overdue count, updated on every change
- 🧹 Clear completed — one click (or press **D** anywhere, except while typing) empties the Done column (asks first, naming how many cards go); disabled while nothing is completed
- 📦 Export/import — press **E** anywhere (except while typing) or click to download the whole board as one JSON file, or press **I** anywhere (except while typing) or click to import one back (invalid files are rejected, unknown or repeated labels and bad dates are dropped (including inherited names like "constructor" or "__proto__", which used to slip past the label check through the prototype chain and render as chips reading "undefined"), cards missing an id or sharing one get fresh unique ids so delete/duplicate can't hit the wrong card, columns sharing an id get fresh unique ids too (the first keeps its cards, the duplicate starts empty), a blank or "__proto__" column id gets a fresh id and keeps its cards instead of losing them on the next save, a blank column name falls back to "Untitled column" instead of rendering an empty header, a numeric column id is stringified and a non-string column name falls back the same way instead of the column and its cards being dropped, import confirms before replacing the board)
- 🔎 Search/filter — live text search across card titles and label names, with a match count and Esc to clear both filters; while filtering, each column header shows how many of its cards match ("X of Y"); click a label chip on any card to filter by that label; tick **Overdue only** to see just the cards past their due date (cards already in Done are finished, not late); a ✕ Clear button appears in the search row only while filtering, clearing the search and the Overdue only filter in one click
- 🗂️ Custom columns — add, rename, delete, reorder and duplicate board columns (the ◀ ▶ buttons in a column header swap it with its neighbour, cards and all, disabled at the board's edges; the ⧉ button copies the column and its cards right after it as "<name> copy"), with live card counts
- 🏷️ Card labels — tag any card **bug** (red), **feature** (green) or **urgent** (amber) from the 🏷 button; labels persist with the board. Esc closes the open label menu or due-date editor, and clicking outside an open label menu closes it
- 📅 Due dates — pick one in the add form (or use its one-click Today / Tomorrow / Next week buttons, and its ✕ Clear button to remove a set date again) or with the 📅 button on any card; overdue cards turn red, due-today amber (cards in Done stay neutral, even if the column has been renamed), and the chip shows a relative day count ("in 2 days", "tomorrow", "3 days overdue"); click the date to change or clear it, or use the one-click Today / Tomorrow / Next week buttons in the date editor
- ⇅ Sort by due date — the ⇅ button in a column header sorts that column's cards by due date (earliest first, overdue at the top, undated cards last); the **A–Z** button beside it sorts by title instead (case-insensitive, "Task 2" before "Task 10")
- 🪧 Empty-column placeholder — a column with no cards says "No cards yet — drag one here" instead of sitting blank, so it reads as a drop target
- 🖱️ Drag & drop cards between columns (HTML5 drag events) — drop a card on another card to place it just before that card and reorder within a column (dragging text or a file in from outside the board moves nothing — the card id travels under a TaskFlow-only drag type), or use the ◀ ▶ buttons on a card to move it to the neighbouring column without dragging, and the ▲ ▼ buttons to swap it with the card above or below in its column (disabled at the column's ends); the ✓ button marks a card done in one click (disabled while it is already in Done)
- ✏️ Double-click any card to edit its title inline (Enter saves, Esc cancels)
- ⧉ Duplicate card — one click copies a card (title, labels, due date) right below the original, for recurring tasks
- ➕ Quick-add form that remembers its column choice across renders and visits (falling back to the first column if that column is gone), one-click delete (asks first — deleting a card cannot be undone)
- 💾 Auto-save to `localStorage` — refresh-proof; the saved board goes through the same normalisation as an import on load, so a save with duplicate card/column ids, unknown labels or bad dates is repaired instead of trusted as-is, and if storage is full or blocked the board keeps working in memory with a one-time warning to export a copy instead of the click silently doing nothing
- 🌑 Clean dark UI (light theme one click away), responsive grid

## Run it

Open `index.html` in any browser, or:

```bash
python3 -m http.server 8000   # http://localhost:8000
```

## Roadmap

Keyboard shortcut (N for new task) → sample board button → quick-set due dates. The roadmap is now complete — full plan: [ROADMAP.md](ROADMAP.md).

## License

MIT — see [LICENSE](LICENSE).
