# TaskFlow — Build Roadmap

Each item lands as one complete, tested change.

- [x] Core board: 3 columns, add/delete cards, drag & drop, localStorage
- [x] Edit a card's title inline
- [x] Custom columns (add/rename/delete boards columns)
- [x] Card labels (color tags: bug, feature, urgent)
- [x] Due dates with overdue highlighting
- [x] Search/filter cards by text
- [x] Export/import board as JSON
- [x] Card counter stats header (done % progress bar)
- [x] Keyboard shortcut: N for new task — press N anywhere (except while typing) to jump to the new-task box; Esc leaves it again
- [x] Sample board button for first-time users
- [x] Polish: / focuses the search box — same anywhere-but-typing rule as the N shortcut, so filtering the board never needs the mouse
- [x] Polish: click a label chip on a card to filter the board by that label — it fills the search box with the label name, so the existing search does the filtering
- [x] Polish: ◀ ▶ move buttons on each card shift it to the neighbouring column without dragging — for touch and keyboard users, disabled at the board's edges
- [x] Polish: clear completed — one button empties the Done column (with a confirm naming how many cards go), disabled while there is nothing completed
- [x] Polish: deleting a card asks first — it was the only destructive action without a confirm, so it now names the card and says it cannot be undone
- [x] Polish: due-date chips show a relative day count — "in 2 days", "tomorrow", "due today", "yesterday", "3 days overdue" — so a card says how far away its date is, not just the calendar date (cards in Done stay neutral, as before)
- [x] Polish: Esc closes an open label menu or due-date editor, and clicking outside an open label menu closes it — the menu previously only closed by toggling the same card's 🏷 button again
- [x] Polish: drag a card onto another card to drop it just before that card — reorder within a column, or place it at a position in another column, instead of always landing at the end
- [x] Polish: column header counts show "X of Y" while searching — so each column says how many of its cards match the filter, not just its total
- [x] Polish: empty columns show a "No cards yet — drag one here" placeholder — a blank column looked broken and hid that it is a drop target for cards dragged from elsewhere
- [x] Polish: dark/light theme toggle — the whole board flips to a light theme (same CSS variables, light values); the choice is remembered in localStorage, otherwise it follows the OS setting, like NoteVault already does
- [x] Polish: quick-set due dates — the due-date editor offers Today / Tomorrow / Next week buttons that set the date in one click, next to the picker and the Clear button, so the common dates never need the calendar picker
- [x] Polish: overdue-only filter — an "Overdue only" checkbox next to search shows just the cards past their due date (cards already in Done are finished, not late, so they never match); it combines with the text search, and column counts and the status line follow the filter
- [x] Polish: sort a column's cards by due date — a ⇅ button in the column header puts the earliest dates first (overdue at the top, where they need attention) and undated cards last, keeping their relative order; disabled while the column holds fewer than two cards
- [x] Polish: clear-filter button — a ✕ Clear button appears in the search row only while filtering (search text or Overdue only), clearing both in one click; the label-chip filter fills the search box, so it clears too, and the overdue checkbox finally has a reset
- [x] Polish: duplicate card — a ⧉ button on each card copies it (title, labels, due date) right below the original, so a recurring task never has to be retyped
- [x] Polish: due-date chips stay neutral in a renamed Done column — the chip used a hard-coded `done` id while stats and search already used the renamed-column detection, so a renamed Done column wrongly showed red overdue chips; it now uses the same detection everywhere
- [x] Polish: T toggles the theme — press T anywhere (except while typing) to flip between dark and light, the same anywhere-but-typing rule as the N and / shortcuts, so switching themes never needs the mouse; the theme button's tooltip names the shortcut
- [x] Polish: ✓ mark-done button on each card moves it to the Done column in one click — the most common move, so it shouldn't need a drag or two ◀ ▶ clicks; disabled while the card is already in Done, and it follows a renamed Done column like the stats and search do
- [x] Polish: quick-set due dates in the add form — Today / Tomorrow / Next week buttons by the date box fill it in one click, like the quick-set buttons in a card's date editor, so the common dates never need the calendar picker
- [x] Polish: imported boards get unique card ids — a card with no numeric id, or one sharing an id with another card, gets a fresh unused id on import, so delete/duplicate/move can no longer hit the wrong card (they all act on the first card with a matching id)
- [x] Polish: reorder columns — ◀ ▶ buttons in a column header swap it with its neighbour (cards stay with their column, the add-form picker follows the new order), disabled at the board's edges, so a custom column added at the end can be moved into place without deleting and recreating it
- [x] Polish: the add form remembers its column — the picker used to reset to the first column on every render, so adding several cards to In Progress meant re-picking it each time; the choice now survives renders and visits (localStorage), falling back to the first column if the remembered one was deleted or an imported board replaced the columns
- [x] Polish: O toggles Overdue only — press O anywhere (except while typing) to flip the overdue filter, the same anywhere-but-typing rule as the N, / and T shortcuts, so checking the late cards never needs the mouse; the checkbox stays in sync and its tooltip names the shortcut
- [x] Polish: sort a column's cards by title — an A–Z button in the column header beside the due-date sort orders cards alphabetically (case-insensitive, numbers compared as numbers so "Task 2" comes before "Task 10"); disabled while the column holds fewer than two cards
- [x] Polish: duplicate column — a ⧉ button in a column header copies the column and every card in it right after the original, named "<name> copy" with fresh unique ids for the column and its cards, so a repeating stage never has to be rebuilt card by card
