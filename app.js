/* TaskFlow — Kanban board, vanilla JS + localStorage. */
"use strict";

const KEY = "taskflow-v1";
const $ = (id) => document.getElementById(id);

/* Card labels: fixed set of color tags a card can carry (any combination). */
const LABELS = {
  bug: { name: "bug" },
  feature: { name: "feature" },
  urgent: { name: "urgent" },
};
/*
 * Own keys only: LABELS["constructor"], LABELS["toString"] and
 * LABELS["__proto__"] are all truthy through the prototype chain,
 * so a plain LABELS[l] check let a hand-edited import or save
 * carry those as "labels" — they rendered as chips reading
 * "undefined" (LABELS[key].name does not exist on them) and
 * clicking one filtered the board by undefined. Unknown labels
 * are meant to be dropped, so test membership properly.
 */
function isLabel(l) {
  return Object.prototype.hasOwnProperty.call(LABELS, l);
}

let openLabelFor = null; // id of the card whose label menu is open, null = none
let openDueFor = null; // id of the card whose due-date editor is open, null = none
let searchQuery = ""; // live card filter text, "" = show every card
let overdueOnly = false; // show only cards past their due date (not in Done)

/*
 * Theme: a saved choice wins; otherwise follow the OS preference
 * (prefers-color-scheme); the default is the existing dark theme.
 * The choice is a `light` class on <body>, so every color comes from
 * the CSS variables and the whole board flips.
 */
const THEME_KEY = "taskflow-theme-v1";
const COLUMN_KEY = "taskflow-column-v1"; // add-form column choice, remembered across visits
const THEMES = ["dark", "light"];
let theme = loadTheme();
function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEMES.includes(saved)) return saved;
  } catch { /* fall through */ }
  try {
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  } catch { /* fall through */ }
  return "dark";
}
function applyTheme() {
  document.body.classList.toggle("light", theme === "light");
  const btn = $("themeBtn");
  btn.textContent = theme === "light" ? "🌙 Dark theme" : "☀️ Light theme";
  btn.setAttribute("aria-pressed", String(theme === "light"));
  btn.title = (theme === "light" ? "Switch to dark theme" : "Switch to light theme") + " — press T";
}
function toggleTheme() {
  theme = theme === "light" ? "dark" : "light";
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ }
  applyTheme();
}

const DEFAULT_COLUMNS = [
  { id: "todo", name: "To Do" },
  { id: "doing", name: "In Progress" },
  { id: "done", name: "Done" },
];

let board = load();

/* Tasks gained a `labels` array (subset of LABELS keys); older saves lack it. */
for (const c of board.columns)
  for (const t of board.tasks[c.id]) {
    t.labels = Array.isArray(t.labels) ? [...new Set(t.labels.filter(isLabel))] : [];
    /* Tasks also gained a `due` date ("YYYY-MM-DD" or null); older saves lack it. */
    t.due = parseDue(t.due) ? t.due : null;
  }

/* Due dates are plain "YYYY-MM-DD" strings, compared as local dates. */
function parseDue(due) {
  if (typeof due !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}
function dueStatus(due, now) {
  const d = parseDue(due);
  if (!d) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (d.getTime() < today.getTime()) return "overdue";
  if (d.getTime() === today.getTime()) return "today";
  return "future";
}
function formatDue(due) {
  const d = parseDue(due);
  return d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
}
/*
 * Relative due text: "due today", "tomorrow", "yesterday", "in 3 days",
 * "2 days overdue" — so a card's chip says how far away the date is,
 * not just the calendar date.
 */
function relativeDue(due, now) {
  const d = parseDue(due);
  if (!d) return "";
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (days === 0) return "due today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  if (days < 0) return (-days) + " days overdue";
  return "in " + days + " days";
}
/*
 * Quick-set due dates: "Today" / "Tomorrow" / "Next week" as YYYY-MM-DD
 * strings. sampleDue is the offset-from-today formatter (it also serves
 * the sample board); a function declaration, so calling it here is fine
 * even though it is defined further down the file.
 */
function dueInDays(days) { return sampleDue(days, new Date()); }

/*
 * Stats header: how much of the board is done, as a progress bar.
 * The "done" column is the column with id "done", or — for boards whose
 * columns were renamed — one named done / complete / completed / finished.
 * Overdue counts cards outside the done column whose due date has passed;
 * dueToday counts the same cards due today, and dueSoon counts those due
 * in the next seven days (tomorrow through a week out), so the header
 * says what needs attention now and what is coming up, not only what is
 * already late.
 */
const DONE_COLUMN_NAMES = ["done", "complete", "completed", "finished"];
function doneColumnId(b) {
  const byId = b.columns.find((c) => c.id === "done");
  if (byId) return byId.id;
  const byName = b.columns.find((c) => DONE_COLUMN_NAMES.includes(c.name.trim().toLowerCase()));
  return byName ? byName.id : null;
}
function computeStats(b, now) {
  let total = 0, done = 0, overdue = 0, dueToday = 0, dueSoon = 0;
  const doneId = doneColumnId(b);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const c of b.columns)
    for (const t of b.tasks[c.id] || []) {
      total++;
      if (c.id === doneId) { done++; continue; }
      const status = dueStatus(t.due, now);
      if (status === "overdue") overdue++;
      else if (status === "today") dueToday++;
      else if (status === "future") {
        const days = Math.round((parseDue(t.due).getTime() - today.getTime()) / 86400000);
        if (days <= 7) dueSoon++;
      }
    }
  return { total, done, active: total - done, overdue, dueToday, dueSoon, pct: total ? Math.round((done / total) * 100) : 0 };
}
function renderStats() {
  const s = computeStats(board, new Date());
  $("statsSummary").textContent = s.total
    ? s.done + " of " + s.total + " done · " + s.pct + "%"
    : "No cards yet — add your first task";
  $("statsDetail").textContent = s.total
    ? s.active + " active"
      + (s.dueToday ? " · " + s.dueToday + " due today" : "")
      + (s.dueSoon ? " · " + s.dueSoon + " due this week" : "")
      + (s.overdue ? " · " + s.overdue + " overdue" : "")
    : "";
  $("statsBar").style.width = s.pct + "%";
  $("statsBarWrap").setAttribute("aria-valuenow", String(s.pct));
  $("statsBarWrap").setAttribute("aria-valuetext", s.pct + "% done");
}
function setDue(id, due) {
  const f = findTask(id);
  if (!f) return;
  f.task.due = parseDue(due) ? due : null;
  save(); render();
}

/*
 * Search: a card matches when its title or any of its label names contains the query.
 * With "Overdue only" on, only cards past their due date match — cards already in
 * the done column are finished, not late, so they never match. `colId` is the
 * column the card sits in; the done column comes from doneColumnId().
 */
function matchesSearch(task, query, colId) {
  if (overdueOnly) {
    if (colId === doneColumnId(board) || dueStatus(task.due, new Date()) !== "overdue") return false;
  }
  if (!query) return true;
  const hay = [task.title]
    .concat((task.labels || []).map((l) => (isLabel(l) ? LABELS[l].name : l)))
    .join(" ").toLowerCase();
  return hay.includes(query);
}

/*
 * Board shape (v2): { columns: [{id, name}], tasks: { [colId]: [{id, title}] } }
 * Older saves were a plain { todo: [...], doing: [...], done: [...] } map;
 * load() migrates those to v2 so existing boards keep their cards.
 */
function load() {
  try {
    const b = JSON.parse(localStorage.getItem(KEY));
    /*
     * Run the saved board through the same normalisation as an import:
     * a save written by an older version (or edited by hand) can hold
     * duplicate card or column ids, unknown labels or bad dates, and
     * trusting it as-is would render the same card list twice or make
     * delete/move hit the first card sharing an id — the exact faults
     * import already repairs, now repaired on load too.
     */
    if (b && Array.isArray(b.columns) && b.tasks && typeof b.tasks === "object") {
      const next = validateBoardData(b);
      if (next) return next;
    }
    if (b && ["todo", "doing", "done"].every((c) => Array.isArray(b[c]))) {
      const tasks = {};
      for (const c of DEFAULT_COLUMNS) tasks[c.id] = b[c.id];
      const next = validateBoardData({ columns: DEFAULT_COLUMNS, tasks });
      if (next) return next;
    }
  } catch { /* fall through */ }
  const tasks = {};
  for (const c of DEFAULT_COLUMNS) tasks[c.id] = [];
  return { columns: DEFAULT_COLUMNS.map((c) => ({ ...c })), tasks };
}
let saveWarned = false; // storage-full/blocked warning, once per session
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(board));
  } catch {
    /*
     * Storage full or blocked (private mode). Every other localStorage
     * access here is guarded — load(), the theme, the column choice —
     * but save() was not, so setItem throwing crashed the handler
     * after the in-memory change and before render(): the click
     * looked like it did nothing, and the change was silently lost
     * on reload. Keep the board working in memory, warn once (not on
     * every keystroke-sized save), and point at export for a copy
     * that survives.
     */
    if (!saveWarned) {
      saveWarned = true;
      alert("TaskFlow couldn't save the board — browser storage is full or blocked. Changes will be lost on reload; export the board (press E) to keep a copy.");
    }
  }
}

/*
 * Export/import: the whole board travels as one JSON file so it can be
 * backed up, moved to another browser, or shared.
 * { app, version, exportedAt, board } — validateBoardData also accepts a
 * bare board object, and normalises it (drops unknown or repeated labels, bad dates,
 * over-long titles; missing or duplicate card ids and duplicate, blank
 * or "__proto__" column ids get fresh unique ones, a numeric column
 * id is stringified and a non-string column name falls back to
 * "Untitled column", so neither costs the column its cards) so a hand-edited file can't corrupt the board.
 */
function serializeBoard() {
  return JSON.stringify({ app: "taskflow", version: 1, exportedAt: new Date().toISOString(), board }, null, 2);
}
function validateBoardData(data) {
  const b = data && data.board ? data.board : data;
  if (!b || !Array.isArray(b.columns) || !b.tasks || typeof b.tasks !== "object") return null;
  /*
   * A column is kept while either half of it is recognisable: a
   * hand-edited import or save can carry a numeric id (123, where the
   * tasks object keys it as "123" anyway) or a non-string name, and
   * dropping the column for either threw its cards away too. The id
   * is stringified and the name falls back below, like a blank name
   * already does; a column with neither a usable id nor a name is
   * still dropped, so a garbage file is still rejected.
   */
  const valid = b.columns.filter((c) => c && (typeof c.id === "string"
    || (typeof c.id === "number" && Number.isFinite(c.id))
    || typeof c.name === "string"));
  if (!valid.length) return null;
  /*
   * Ids must be unique: findTask, delete, duplicate and move all act on
   * the first card with a matching id, so two cards sharing one would
   * make the wrong card move or vanish. A hand-edited file can repeat an
   * id, and a card with no numeric id used to get the same Date.now()
   * as every other id-less card imported in the same millisecond — so
   * missing and duplicate ids alike get a fresh, unused one here.
   */
  const usedIds = new Set();
  const freshId = () => { let id = Date.now(); while (usedIds.has(id)) id++; return id; };
  /*
   * Column ids must be unique too: tasks are keyed by column id, so two
   * columns sharing one would render the same card list twice, and
   * rename/delete/move on either would hit the first. The first column
   * keeps the id and its cards; a later duplicate gets a fresh unused
   * id and starts empty (the file holds only one card list for the
   * shared id, so there is nothing separate to give it).
   */
  const usedColIds = new Set();
  const columns = [];
  const tasks = {};
  for (const c of valid) {
    let colId = typeof c.id === "number" ? String(c.id)
      : typeof c.id === "string" ? c.id : "";
    const duplicate = usedColIds.has(colId);
    /*
     * A blank id, or "__proto__", cannot key the tasks object either:
     * tasks["__proto__"] = [...] sets the object's prototype instead of
     * storing the list, so the column's cards rendered once and then
     * vanished from the next save (JSON.stringify drops them). Such a
     * column gets a fresh id like a duplicate — but keeps its cards,
     * since the file does hold a separate list for it.
     */
    if (duplicate || !colId.trim() || colId === "__proto__") {
      const base = colId.trim() && colId !== "__proto__" ? colId : "column";
      let n = 2;
      colId = base;
      while (usedColIds.has(colId)) colId = base + "-" + n++;
    }
    usedColIds.add(colId);
    /* A blank or whitespace-only name (add/rename both refuse one, but
       a hand-edited import or save can carry it) would render an empty
       column header and a blank entry in the add-form picker, with no
       visible target to double-click and rename — fall back to a name
       instead of dropping the column and its cards. */
    columns.push({ id: colId, name: typeof c.name === "string" ? c.name.trim().slice(0, 30) || "Untitled column" : "Untitled column" });
    /* Only look cards up under a real id: a nameless-id column kept
       for its name must not pick up a stray "undefined" list. */
    const list = !duplicate && (typeof c.id === "string" || typeof c.id === "number")
      && Array.isArray(b.tasks[c.id]) ? b.tasks[c.id] : [];
    tasks[colId] = list
      .filter((t) => t && typeof t.title === "string" && t.title.trim())
      .map((t) => {
        let id = typeof t.id === "number" ? t.id : freshId();
        if (usedIds.has(id)) id = freshId();
        usedIds.add(id);
        return {
          id,
          title: t.title.trim().slice(0, 80),
          /* Collapse repeats too: a hand-edited import or save can list
             a label twice, which rendered two identical chips, and
             toggling it off in the label menu removed only one copy,
             leaving the label still ticked. */
          labels: Array.isArray(t.labels) ? [...new Set(t.labels.filter(isLabel))] : [],
          due: parseDue(t.due) ? t.due : null,
        };
      });
  }
  return { columns, tasks };
}
function exportBoard() {
  const blob = new Blob([serializeBoard()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "taskflow-board-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  URL.revokeObjectURL(a.href);
}
function importBoard(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); }
    catch { alert("That file is not valid JSON."); return; }
    const next = validateBoardData(data);
    if (!next) { alert("That file is not a TaskFlow board export."); return; }
    const cards = Object.values(next.tasks).reduce((n, l) => n + l.length, 0);
    if (!confirm(`Import this board? It replaces your current board (${next.columns.length} columns, ${cards} cards).`)) return;
    board = next;
    save(); render();
  };
  reader.readAsText(file);
}

function colName(id) {
  const c = board.columns.find((x) => x.id === id);
  return c ? c.name : id;
}

/*
 * Sample board: a small realistic board first-time users can load to
 * explore the app — columns, labels and due dates included. Due dates
 * are relative to today (one overdue, one due today, one in two days)
 * so the sample always shows the due-date states. Pure apart from the
 * ids, which just need to be unique within the board.
 */
function sampleDue(offsetDays, now) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function buildSampleBoard(now) {
  const base = now.getTime();
  return {
    columns: DEFAULT_COLUMNS.map((c) => ({ ...c })),
    tasks: {
      todo: [
        { id: base + 1, title: "Plan the sprint kickoff", labels: ["feature"], due: sampleDue(2, now) },
        { id: base + 2, title: "Fix login button on mobile", labels: ["bug", "urgent"], due: sampleDue(-1, now) },
        { id: base + 3, title: "Draft release notes", labels: [], due: null },
      ],
      doing: [
        { id: base + 4, title: "Add dark mode toggle", labels: ["feature"], due: sampleDue(0, now) },
        { id: base + 5, title: "Review pull request #42", labels: [], due: null },
      ],
      done: [
        { id: base + 6, title: "Set up the project repo", labels: [], due: null },
        { id: base + 7, title: "Write the README", labels: ["feature"], due: null },
      ],
    },
  };
}
function boardIsEmpty(b) {
  return b.columns.every((c) => !(b.tasks[c.id] || []).length);
}
/*
 * Load the sample board. An empty board loads straight away; a board
 * with cards asks first, since loading replaces the current board
 * (same guard as import).
 */
function loadSampleBoard() {
  if (!boardIsEmpty(board) && !confirm("Load the sample board? It replaces your current board.")) return;
  board = buildSampleBoard(new Date());
  save(); render();
}

function findTask(id) {
  for (const c of board.columns) {
    const i = board.tasks[c.id].findIndex((t) => t.id === id);
    if (i !== -1) return { col: c.id, i, task: board.tasks[c.id][i] };
  }
  return null;
}

/*
 * A fresh card id that no card on the board already uses. A bare
 * Date.now() can repeat an existing id — two cards added in the same
 * millisecond, or an imported card whose id is "now" — and then
 * delete/duplicate/move would hit the first card sharing it.
 * duplicateTask already walked past collisions; adding a card did not.
 */
function freshTaskId() {
  let id = Date.now();
  while (findTask(id)) id++;
  return id;
}

function toggleLabel(id, label) {
  const f = findTask(id);
  if (!f || !isLabel(label)) return;
  if (!Array.isArray(f.task.labels)) f.task.labels = [];
  const i = f.task.labels.indexOf(label);
  if (i === -1) f.task.labels.push(label);
  else f.task.labels.splice(i, 1);
  save(); render();
}

/*
 * Drop-position move: take the card out of its column and insert it in
 * `toCol` just before the card with id `beforeId` (or at the end when
 * `beforeId` is null or not in that column). Dropping a card onto itself
 * is a no-op — without the guard the remove-then-insert would send it
 * to the end of its column. moveTask() is the append-to-end case.
 */
function moveTaskTo(id, toCol, beforeId) {
  const found = findTask(id);
  if (!found || !board.tasks[toCol]) return;
  if (beforeId != null && beforeId === id) return;
  board.tasks[found.col].splice(found.i, 1);
  const list = board.tasks[toCol];
  const at = beforeId == null ? -1 : list.findIndex((t) => t.id === beforeId);
  if (at === -1) list.push(found.task);
  else list.splice(at, 0, found.task);
  save(); render();
}
function moveTask(id, toCol) {
  moveTaskTo(id, toCol, null);
}

/*
 * Which card a drop is carrying, or null when the drag did not start
 * on a card. The id travels under a TaskFlow-only drag type: reading
 * "text/plain" instead meant dragging text or a file in from outside
 * the board also dropped here — an empty payload became Number("") ===
 * 0 and moved a card with id 0, and dragged text that happened to be
 * a number moved the card with that id.
 */
const CARD_DRAG_TYPE = "application/x-taskflow-card";
function draggedCardId(event) {
  const raw = event && event.dataTransfer
    ? event.dataTransfer.getData(CARD_DRAG_TYPE) : "";
  if (!raw) return null;
  const id = Number(raw);
  return Number.isNaN(id) ? null : id;
}

/*
 * Duplicate a card: copy it (title, labels, due date) into the same
 * column, right after the original, with a fresh id. Recurring tasks
 * are the usual case — the copy keeps everything, the user edits the
 * title if it needs to differ.
 */
function duplicateTask(id) {
  const found = findTask(id);
  if (!found) return;
  let newId = Date.now();
  while (findTask(newId)) newId++;
  const copy = {
    id: newId,
    title: found.task.title,
    labels: Array.isArray(found.task.labels) ? found.task.labels.slice() : [],
    due: found.task.due || null,
  };
  board.tasks[found.col].splice(found.i + 1, 0, copy);
  save(); render();
}

/*
 * Drag-free move: the column next to `colId` in `dir` (+1 right, -1 left),
 * or null at the board's edge. The ◀ ▶ buttons on a card use this so a
 * card can change columns without dragging (touch, keyboard, mouse).
 */
function adjacentColumn(colId, dir) {
  const i = board.columns.findIndex((x) => x.id === colId);
  const next = board.columns[i + dir];
  return next ? next.id : null;
}

/*
 * Reorder within a column without dragging: swap the card with its
 * neighbour above (dir -1) or below (dir +1). Dragging a card onto
 * another card already reorders, but that needs a mouse drag — touch
 * and keyboard users had no way to change a card's position in its
 * column, even though the ◀ ▶ buttons already move it between columns.
 * A no-op at the column's ends, where the buttons are disabled anyway.
 */
function moveTaskWithin(id, dir) {
  const f = findTask(id);
  if (!f) return;
  const list = board.tasks[f.col];
  const j = f.i + dir;
  if (j < 0 || j >= list.length) return;
  const tmp = list[f.i];
  list[f.i] = list[j];
  list[j] = tmp;
  save(); render();
}

/*
 * Sort by due date: cards with a date come first, earliest first
 * (overdue at the top, where they need attention); cards with no date
 * keep their relative order at the bottom. Array.sort is stable, so
 * equal dates stay in their previous order.
 */
function sortColumnByDue(colId) {
  const list = board.tasks[colId];
  if (!list || list.length < 2) return;
  list.sort((a, b) => {
    const da = parseDue(a.due), db = parseDue(b.due);
    if (da && db) return da.getTime() - db.getTime();
    if (da) return -1;
    if (db) return 1;
    return 0;
  });
  save(); render();
}

/*
 * Sort by title: A-Z, case-insensitive, with numbers compared as
 * numbers ("Task 2" before "Task 10") — the alphabetical counterpart
 * of the due-date sort, for columns that are really a list to scan.
 * Array.sort is stable, so equal titles keep their previous order.
 */
function compareTitles(a, b) {
  return String(a || "").localeCompare(String(b || ""), undefined, { sensitivity: "base", numeric: true });
}
function sortColumnByTitle(colId) {
  const list = board.tasks[colId];
  if (!list || list.length < 2) return;
  list.sort((a, b) => compareTitles(a.title, b.title));
  save(); render();
}

function addColumn(name) {
  const clean = name.trim().slice(0, 30);
  if (!clean) return;
  /* Unique, like duplicateColumn's copy: a repeated id (two columns
     added in the same millisecond, or an imported column already
     holding this one) would make board.tasks[id] = [] below wipe
     that column's cards and render the new list twice. */
  let id = "c" + Date.now().toString(36);
  while (board.columns.some((c) => c.id === id)) id += "x";
  board.columns.push({ id, name: clean });
  board.tasks[id] = [];
  save(); render();
}

/*
 * Reorder columns: the ◀ ▶ buttons in a column header swap it with
 * its neighbour, so a custom column added at the end can be moved into
 * place without deleting and recreating it (and its cards). Cards stay
 * with their column; only the column order changes, and the add-form
 * picker follows it on the next render.
 */
function moveColumn(id, dir) {
  const i = board.columns.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= board.columns.length) return;
  const tmp = board.columns[i];
  board.columns[i] = board.columns[j];
  board.columns[j] = tmp;
  save(); render();
}

/*
 * Duplicate a column: copy it (and every card in it) right after the
 * original, named "<name> copy", so a stage that repeats — a second
 * Review pass, next week's To Do — never has to be rebuilt card by
 * card. The copy and its cards get fresh unique ids, so move/delete/
 * duplicate on a copied card can never hit the original.
 */
function duplicateColumn(id) {
  const i = board.columns.findIndex((x) => x.id === id);
  if (i < 0) return;
  let newColId = "c" + Date.now().toString(36);
  while (board.columns.some((c) => c.id === newColId)) newColId += "x";
  const usedIds = new Set();
  let nextId = Date.now();
  const freshCardId = () => {
    while (usedIds.has(nextId) || findTask(nextId)) nextId++;
    usedIds.add(nextId);
    return nextId++;
  };
  const name = board.columns[i].name.slice(0, 25).trimEnd() + " copy";
  /* Build the copies before inserting the column: freshCardId() walks
     every column's task list via findTask(), which expects a list to
     exist for each column already on the board. */
  const copies = board.tasks[id].map((t) => ({
    id: freshCardId(),
    title: t.title,
    labels: Array.isArray(t.labels) ? t.labels.slice() : [],
    due: t.due || null,
  }));
  board.columns.splice(i + 1, 0, { id: newColId, name });
  board.tasks[newColId] = copies;
  save(); render();
}

function renameColumn(id, name) {
  const clean = name.trim().slice(0, 30);
  const c = board.columns.find((x) => x.id === id);
  if (!c || !clean) return;
  c.name = clean;
  save(); render();
}

function deleteColumn(id) {
  if (board.columns.length <= 1) return;
  const c = board.columns.find((x) => x.id === id);
  if (!c) return;
  const cards = board.tasks[id].length;
  const note = cards ? ` and its ${cards} card${cards === 1 ? "" : "s"}` : "";
  if (!confirm(`Delete column "${c.name}"${note}? This cannot be undone.`)) return;
  board.columns = board.columns.filter((x) => x.id !== id);
  delete board.tasks[id];
  save(); render();
}

/*
 * Clear completed: remove every card in the done column at once, after
 * a confirm naming how many cards go. Nothing happens when the done
 * column is empty, and every other column is untouched.
 */
function clearDoneCards() {
  const doneId = doneColumnId(board);
  if (!doneId) return;
  const cards = board.tasks[doneId].length;
  if (!cards) return;
  if (!confirm(`Delete ${cards} completed card${cards === 1 ? "" : "s"}? This cannot be undone.`)) return;
  board.tasks[doneId] = [];
  save(); render();
}

/*
 * Add-form column picker: the chosen column is remembered across
 * renders and visits, so adding several cards to (say) In Progress
 * never means re-picking it after every render reset the picker to
 * the first column. A remembered column that no longer exists (it
 * was deleted, or an imported board replaced the columns) falls
 * back to the first column.
 */
function columnPickerValue(saved, columns) {
  const found = columns.find((c) => c.id === saved);
  return found ? found.id : (columns.length ? columns[0].id : "");
}
function savedColumnChoice() {
  try { return localStorage.getItem(COLUMN_KEY); } catch { return null; }
}
function rememberColumnChoice(id) {
  try { localStorage.setItem(COLUMN_KEY, id); } catch { /* private mode */ }
}

function render() {
  renderStats();

  /* Clear-completed button: only enabled while the done column holds cards. */
  const doneId = doneColumnId(board);
  const doneCount = doneId ? board.tasks[doneId].length : 0;
  const clearBtn = $("clearDoneBtn");
  clearBtn.disabled = !doneCount;
  clearBtn.title = doneCount
    ? "Delete " + doneCount + " completed card" + (doneCount === 1 ? "" : "s") + " — press D"
    : "No completed cards to clear";

  /* Rebuild the column picker from the current columns, keeping the
     remembered choice instead of resetting to the first column. */
  const picker = $("taskCol");
  picker.innerHTML = "";
  for (const c of board.columns) {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.name;
    picker.appendChild(opt);
  }
  picker.value = columnPickerValue(savedColumnChoice(), board.columns);

  const main = $("board");
  main.innerHTML = "";

  /* Live search: count matches first so the status line is exact. */
  const q = searchQuery.trim().toLowerCase();
  const filtering = q || overdueOnly;
  let total = 0, shown = 0;
  for (const c of board.columns)
    for (const t of board.tasks[c.id]) {
      total++;
      if (matchesSearch(t, q, c.id)) shown++;
    }
  $("searchCount").textContent = filtering
    ? (shown ? shown + " of " + total + " card" + (total === 1 ? "" : "s") + (overdueOnly ? " overdue" : "")
             : overdueOnly
               ? "No overdue cards" + (q ? " matching \"" + searchQuery.trim() + "\"" : "")
               : "No cards match \"" + searchQuery.trim() + "\"")
    : "";

  /* Clear-filter button: only shown while a filter is active. */
  $("clearFilterBtn").hidden = !filtering;

  for (let colIdx = 0; colIdx < board.columns.length; colIdx++) {
    const c = board.columns[colIdx];
    const section = document.createElement("section");
    section.className = "col";
    section.dataset.col = c.id;

    const h2 = document.createElement("h2");
    /* While searching, the count shows how many of the column's cards match. */
    const visibleInCol = board.tasks[c.id].filter((t) => matchesSearch(t, q, c.id)).length;
    const totalInCol = board.tasks[c.id].length;
    const title = document.createElement("span");
    title.className = "col-title";
    title.textContent = c.name;
    title.title = "Double-click to rename";
    title.addEventListener("dblclick", () => {
      const input = document.createElement("input");
      input.className = "col-rename";
      input.value = c.name;
      input.maxLength = 30;
      input.setAttribute("aria-label", "Rename column");
      title.replaceWith(input);
      input.focus(); input.select();
      let done = false;
      const commit = (saveIt) => {
        if (done) return; done = true;
        if (saveIt) renameColumn(c.id, input.value);
        else render();
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") commit(true);
        else if (e.key === "Escape") commit(false);
      });
      input.addEventListener("blur", () => commit(true));
    });

    const actions = document.createElement("span");
    actions.className = "col-actions";
    const count = document.createElement("span");
    count.className = "count";
    count.textContent = filtering ? visibleInCol + " of " + totalInCol : totalInCol;
    count.title = filtering
      ? visibleInCol + " of " + totalInCol + " cards match the filter"
      : totalInCol + " card" + (totalInCol === 1 ? "" : "s");
    /* Reorder: swap this column with its neighbour; disabled at the edges. */
    const moveBtns = [-1, 1].map((dir) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "iconbtn";
      b.textContent = dir < 0 ? "◀" : "▶";
      const atEdge = colIdx + dir < 0 || colIdx + dir >= board.columns.length;
      b.disabled = atEdge;
      b.title = atEdge ? "Already at the edge" : "Move column " + (dir < 0 ? "left" : "right");
      b.setAttribute("aria-label", "Move column " + c.name + " " + (dir < 0 ? "left" : "right"));
      b.addEventListener("click", () => moveColumn(c.id, dir));
      return b;
    });
    const renameBtn = document.createElement("button");
    renameBtn.type = "button";
    renameBtn.className = "iconbtn";
    renameBtn.textContent = "✎";
    renameBtn.title = "Rename column";
    renameBtn.setAttribute("aria-label", "Rename column " + c.name);
    renameBtn.addEventListener("click", () => title.dispatchEvent(new Event("dblclick")));
    /* Sort by due date: earliest first, undated cards last. */
    const sortBtn = document.createElement("button");
    sortBtn.type = "button";
    sortBtn.className = "iconbtn";
    sortBtn.textContent = "⇅";
    sortBtn.title = totalInCol < 2 ? "Nothing to sort" : "Sort cards by due date (earliest first, undated last)";
    sortBtn.setAttribute("aria-label", "Sort " + c.name + " cards by due date");
    sortBtn.disabled = totalInCol < 2;
    sortBtn.addEventListener("click", () => sortColumnByDue(c.id));
    /* Sort by title: A-Z next to the due-date sort. */
    const sortTitleBtn = document.createElement("button");
    sortTitleBtn.type = "button";
    sortTitleBtn.className = "iconbtn";
    sortTitleBtn.textContent = "A–Z";
    sortTitleBtn.title = totalInCol < 2 ? "Nothing to sort" : "Sort cards by title (A–Z)";
    sortTitleBtn.setAttribute("aria-label", "Sort " + c.name + " cards by title");
    sortTitleBtn.disabled = totalInCol < 2;
    sortTitleBtn.addEventListener("click", () => sortColumnByTitle(c.id));
    /* Duplicate: copy this column and its cards right after it. */
    const dupColBtn = document.createElement("button");
    dupColBtn.type = "button";
    dupColBtn.className = "iconbtn";
    dupColBtn.textContent = "⧉";
    dupColBtn.title = "Duplicate column (with its cards)";
    dupColBtn.setAttribute("aria-label", "Duplicate column " + c.name);
    dupColBtn.addEventListener("click", () => duplicateColumn(c.id));
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "iconbtn danger";
    delBtn.textContent = "✕";
    delBtn.title = board.columns.length <= 1 ? "Cannot delete the last column" : "Delete column";
    delBtn.disabled = board.columns.length <= 1;
    delBtn.setAttribute("aria-label", "Delete column " + c.name);
    delBtn.addEventListener("click", () => deleteColumn(c.id));
    actions.append(count, ...moveBtns, sortBtn, sortTitleBtn, dupColBtn, renameBtn, delBtn);
    h2.append(title, actions);

    const wrap = document.createElement("div");
    wrap.className = "cards";
    let shownInCol = 0;
    for (const t of board.tasks[c.id]) {
      if (!matchesSearch(t, q, c.id)) continue;
      shownInCol++;
      const el = document.createElement("div");
      el.className = "card";
      el.draggable = true;
      el.dataset.id = t.id;

      if (t.labels && t.labels.length) {
        const row = document.createElement("div");
        row.className = "labels";
        for (const key of t.labels) {
          /* A label chip is also a filter: click it to show only cards with that label. */
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "label label-" + key;
          chip.textContent = LABELS[key].name;
          chip.title = "Filter by the " + LABELS[key].name + " label";
          chip.setAttribute("aria-label", "Filter by the " + LABELS[key].name + " label");
          chip.addEventListener("click", (e) => {
            e.stopPropagation();
            searchQuery = LABELS[key].name;
            $("search").value = LABELS[key].name;
            render();
          });
          row.appendChild(chip);
        }
        el.appendChild(row);
      }

      const main = document.createElement("div");
      main.className = "card-main";
      const span = document.createElement("span");
      span.textContent = t.title;
      span.title = "Double-click to edit";
      span.addEventListener("dblclick", () => {
        el.draggable = false;
        const input = document.createElement("input");
        input.className = "edit";
        input.value = t.title;
        input.maxLength = 80;
        input.setAttribute("aria-label", "Edit task title");
        span.replaceWith(input);
        input.focus(); input.select();
        let done = false;
        const commit = (saveIt) => {
          if (done) return; done = true;
          const f = findTask(t.id);
          if (saveIt && f) {
            const next = input.value.trim();
            if (next) { f.task.title = next; save(); }
          }
          render();
        };
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") commit(true);
          else if (e.key === "Escape") commit(false);
        });
        input.addEventListener("blur", () => commit(true));
      });
      /* Move buttons: shift the card to the neighbouring column without dragging. */
      const prevCol = adjacentColumn(c.id, -1);
      const nextCol = adjacentColumn(c.id, 1);
      const moveBtn = (col, glyph, label) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "labelbtn"; b.textContent = glyph;
        b.title = col ? "Move to " + colName(col) : "No column " + label;
        b.setAttribute("aria-label", "Move " + t.title + " to " + (col ? colName(col) : "no " + label + " column"));
        b.disabled = !col;
        b.addEventListener("click", (e) => { e.stopPropagation(); if (col) moveTask(t.id, col); });
        return b;
      };
      const prevBtn = moveBtn(prevCol, "◀", "previous");
      const nextBtn = moveBtn(nextCol, "▶", "next");
      /* Reorder buttons: swap with the card above/below in this column,
         the drag-free counterpart of dropping a card onto another card. */
      const posInCol = board.tasks[c.id].indexOf(t);
      const reorderBtn = (dir, glyph, label) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "labelbtn"; b.textContent = glyph;
        const atEnd = dir < 0 ? posInCol <= 0 : posInCol >= board.tasks[c.id].length - 1;
        b.title = atEnd ? "Already at the " + (dir < 0 ? "top" : "bottom") + " of " + c.name
                        : "Move " + label + " in " + c.name;
        b.setAttribute("aria-label", "Move " + t.title + " " + label + " in " + c.name);
        b.disabled = atEnd;
        b.addEventListener("click", (e) => { e.stopPropagation(); moveTaskWithin(t.id, dir); });
        return b;
      };
      const upBtn = reorderBtn(-1, "▲", "up");
      const downBtn = reorderBtn(1, "▼", "down");
      /*
       * Mark done: one click moves the card to the Done column — the most
       * common move, so it shouldn't need a drag or two ◀ ▶ clicks. The
       * Done column may have been renamed, so this uses the same
       * doneColumnId() detection as the stats and search, not the id;
       * disabled while the card is already there, or while there is no
       * Done-like column at all.
       */
      const doneBtn = document.createElement("button");
      doneBtn.type = "button";
      doneBtn.className = "labelbtn"; doneBtn.textContent = "✓";
      doneBtn.title = doneId
        ? (c.id === doneId ? "Already in " + colName(doneId) : "Mark done — move to " + colName(doneId))
        : "No done column";
      doneBtn.setAttribute("aria-label", "Mark " + t.title + " done");
      doneBtn.disabled = !doneId || c.id === doneId;
      doneBtn.addEventListener("click", (e) => { e.stopPropagation(); if (doneId) moveTask(t.id, doneId); });

      const tagBtn = document.createElement("button");      tagBtn.type = "button";
      tagBtn.className = "labelbtn"; tagBtn.textContent = "🏷"; tagBtn.title = "Card labels";
      tagBtn.setAttribute("aria-label", "Card labels for " + t.title);
      tagBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openLabelFor = openLabelFor === t.id ? null : t.id;
        render();
      });
      const dueBtn = document.createElement("button");
      dueBtn.type = "button";
      dueBtn.className = "labelbtn"; dueBtn.textContent = "📅"; dueBtn.title = t.due ? "Due " + formatDue(t.due) + " — click to change" : "Set due date";
      dueBtn.setAttribute("aria-label", "Set due date for " + t.title);
      dueBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDueFor = openDueFor === t.id ? null : t.id;
        render();
      });
      const dupBtn = document.createElement("button");
      dupBtn.type = "button";
      dupBtn.className = "labelbtn"; dupBtn.textContent = "⧉"; dupBtn.title = "Duplicate card";
      dupBtn.setAttribute("aria-label", "Duplicate card " + t.title);
      dupBtn.addEventListener("click", (e) => { e.stopPropagation(); duplicateTask(t.id); });
      const del = document.createElement("button");
      del.className = "del"; del.textContent = "✕"; del.title = "Delete";
      del.addEventListener("click", () => {
        /* Deleting a card is permanent and has no undo, so it asks first —
           like deleting a column or clearing completed cards already do. */
        if (!confirm(`Delete "${t.title}"? This cannot be undone.`)) return;
        const f = findTask(t.id);
        if (f) { board.tasks[f.col].splice(f.i, 1); save(); render(); }
      });
      main.append(span, prevBtn, nextBtn, upBtn, downBtn, doneBtn, tagBtn, dueBtn, dupBtn, del);
      el.appendChild(main);

      /* Due date: a chip (red when overdue, amber when due today), or a date picker. */
      if (openDueFor === t.id) {
        const row = document.createElement("div");
        row.className = "due-edit";
        const input = document.createElement("input");
        input.type = "date";
        input.className = "due-input";
        input.value = t.due || "";
        input.setAttribute("aria-label", "Due date for " + t.title);
        input.addEventListener("change", () => { openDueFor = null; setDue(t.id, input.value); });
        input.addEventListener("keydown", (e) => {
          if (e.key === "Escape") { openDueFor = null; render(); }
        });
        input.addEventListener("blur", () => { openDueFor = null; render(); });
        row.appendChild(input);
        if (t.due) {
          const clear = document.createElement("button");
          clear.type = "button";
          clear.className = "due-clear";
          clear.textContent = "Clear";
          clear.addEventListener("mousedown", (e) => { e.preventDefault(); openDueFor = null; setDue(t.id, ""); });
          row.appendChild(clear);
        }
        /*
         * Quick-set: one click for the common dates, no picker needed.
         * mousedown (not click), like Clear above: the date input's blur
         * handler would re-render first and swallow the click.
         */
        const quick = document.createElement("div");
        quick.className = "due-quick";
        for (const [label, days] of [["Today", 0], ["Tomorrow", 1], ["Next week", 7]]) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "due-quick-btn";
          b.textContent = label;
          b.title = "Set due date to " + label.toLowerCase();
          b.addEventListener("mousedown", (e) => { e.preventDefault(); openDueFor = null; setDue(t.id, dueInDays(days)); });
          quick.appendChild(b);
        }
        row.appendChild(quick);
        el.appendChild(row);
        input.focus();
      } else if (t.due) {
        const status = dueStatus(t.due, new Date());
        const chip = document.createElement("button");
        chip.type = "button";
        /* Cards already in Done stay neutral — the work is finished, not late.
           The done column may have been renamed, so this uses the same
           doneColumnId() detection as the stats and search, not the id. */
        chip.className = "due" + (c.id === doneId ? " due-done" : status ? " due-" + status : "");
        chip.textContent = "📅 " + formatDue(t.due) + (c.id !== doneId ? " · " + relativeDue(t.due, new Date()) : "");
        chip.title = "Click to change the due date";
        chip.addEventListener("click", () => { openDueFor = t.id; render(); });
        el.appendChild(chip);
      }

      if (openLabelFor === t.id) {
        const menu = document.createElement("div");
        menu.className = "label-menu";
        for (const key of Object.keys(LABELS)) {
          const on = t.labels.includes(key);
          const b = document.createElement("button");
          b.type = "button";
          b.className = "label-opt" + (on ? " on" : "");
          const dot = document.createElement("span");
          dot.className = "dot label-" + key;
          const txt = document.createElement("span");
          txt.textContent = LABELS[key].name;
          const tick = document.createElement("span");
          tick.className = "tick";
          tick.textContent = on ? "✓" : "";
          b.append(dot, txt, tick);
          b.addEventListener("click", () => toggleLabel(t.id, key));
          menu.appendChild(b);
        }
        el.appendChild(menu);
      }
      el.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData(CARD_DRAG_TYPE, String(t.id));
        e.dataTransfer.setData("text/plain", String(t.id));
        el.classList.add("dragging");
      });
      el.addEventListener("dragend", () => el.classList.remove("dragging"));
      /*
       * Drop onto a card to land just before it — the column drop below
       * only ever appends to the end, so without this there is no way
       * to order cards. The accent line shows where the card will land.
       */
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.classList.add("drop-before");
      });
      el.addEventListener("dragleave", (e) => {
        if (!el.contains(e.relatedTarget)) el.classList.remove("drop-before");
      });
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove("drop-before");
        const draggedId = draggedCardId(e);
        if (draggedId !== null) moveTaskTo(draggedId, c.id, t.id);
      });
      wrap.appendChild(el);
    }

    /* While filtering, say so in columns where nothing matches. */
    if (filtering && shownInCol === 0) {
      const empty = document.createElement("p");
      empty.className = "no-match";
      empty.textContent = "No matching cards";
      wrap.appendChild(empty);
    }

    /*
     * An empty column says so — a blank column looks broken and hides
     * that it is a drop target for cards dragged from elsewhere.
     */
    if (!filtering && totalInCol === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-col";
      empty.textContent = "No cards yet — drag one here";
      wrap.appendChild(empty);
    }

    section.addEventListener("dragover", (e) => { e.preventDefault(); section.classList.add("dragover"); });
    section.addEventListener("dragleave", () => section.classList.remove("dragover"));
    section.addEventListener("drop", (e) => {
      e.preventDefault(); section.classList.remove("dragover");
      const draggedId = draggedCardId(e);
      if (draggedId !== null) moveTask(draggedId, c.id);
    });

    section.append(h2, wrap);
    main.appendChild(section);
  }
}

/*
 * Quick-set due dates in the add form: Today / Tomorrow / Next week fill
 * the date box in one click, like the quick-set buttons in a card's date
 * editor — the common dates never need the calendar picker. The buttons
 * are type="button", so they never submit the form.
 */
function syncAddDueClear() {
  $("clearAddDueBtn").disabled = !$("taskDue").value;
}
document.querySelectorAll(".add-quick button[data-days]").forEach((b) => {
  b.addEventListener("click", () => { $("taskDue").value = dueInDays(Number(b.dataset.days)); syncAddDueClear(); });
});
/*
 * Clear the add form's due date: the quick-set buttons and the calendar
 * picker could set a date, but nothing removed it short of clearing the
 * date box by hand — so a task meant to have no date could be added with
 * one. The button stays disabled while the box is empty, and follows
 * dates picked in the calendar too.
 */
$("clearAddDueBtn").addEventListener("click", () => { $("taskDue").value = ""; syncAddDueClear(); });
$("taskDue").addEventListener("change", syncAddDueClear);
$("taskDue").addEventListener("input", syncAddDueClear);
syncAddDueClear();

$("taskCol").addEventListener("change", () => rememberColumnChoice($("taskCol").value));
$("addForm").addEventListener("submit", (e) => {  e.preventDefault();
  const title = $("taskTitle").value.trim();
  if (!title) return;
  const col = $("taskCol").value;
  if (!board.tasks[col]) return;
  const due = $("taskDue").value;
  rememberColumnChoice(col);
  board.tasks[col].push({ id: freshTaskId(), title, labels: [], due: parseDue(due) ? due : null });
  save(); render();
  $("taskTitle").value = "";
  $("taskDue").value = "";
  syncAddDueClear();
});

$("addColForm").addEventListener("submit", (e) => {
  e.preventDefault();
  addColumn($("colName").value);
  $("colName").value = "";
});

/* Live search: filter as you type; Escape clears both filters. */
$("search").addEventListener("input", () => { searchQuery = $("search").value; render(); });
$("search").addEventListener("keydown", (e) => {
  if (e.key === "Escape") clearFilters();
});

/* Overdue-only filter: show just the cards past their due date. */
$("overdueOnly").addEventListener("change", () => { overdueOnly = $("overdueOnly").checked; render(); });

/*
 * Clear filters: one click empties the search box and unticks Overdue
 * only — the label-chip filter fills the search box, so it clears too.
 * Esc in the search box does the same, so the keyboard reset matches
 * the ✕ Clear button instead of leaving Overdue only ticked.
 */
function clearFilters() {
  searchQuery = "";
  overdueOnly = false;
  $("search").value = "";
  $("overdueOnly").checked = false;
  render();
}
$("clearFilterBtn").addEventListener("click", clearFilters);

/*
 * Keyboard shortcut: press N anywhere except while typing in a field to
 * jump straight to the new-task box, so adding a task never needs the
 * mouse. Ctrl/Cmd/Alt+N are left alone for the browser, and Esc in the
 * box leaves it again.
 */
function isTypingTarget(el) {
  if (!el) return false;
  const tag = (el.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable === true;
}
function newTaskShortcut(event) {
  if (!event || (event.key !== "n" && event.key !== "N")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for search: press / anywhere except while typing to jump to
 * the search box, so filtering the board never needs the mouse either.
 * Ctrl/Cmd/Alt+/ are left alone for the browser.
 */
function searchShortcut(event) {
  if (!event || event.key !== "/") return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for the theme: press T anywhere except while typing to flip
 * the board between dark and light, so switching themes never needs the
 * mouse either. Ctrl/Cmd/Alt+T are left alone for the browser (reopen
 * closed tab).
 */
function themeShortcut(event) {
  if (!event || (event.key !== "t" && event.key !== "T")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for the overdue filter: press O anywhere except while typing
 * to toggle Overdue only, so checking the late cards never needs the
 * mouse either. Ctrl/Cmd/Alt+O are left alone for the browser.
 */
function overdueShortcut(event) {
  if (!event || (event.key !== "o" && event.key !== "O")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for clearing the filters: press C anywhere except while
 * typing to clear the search text and Overdue only in one go, like the
 * ✕ Clear button, so resetting the board never needs the mouse either.
 * Ctrl/Cmd/Alt+C are left alone for the browser (copy).
 */
/*
 * Same idea for adding a column: press A anywhere except while typing
 * to jump to the new-column box, so shaping the board never needs the
 * mouse either. Ctrl/Cmd/Alt+A are left alone for the browser
 * (select all).
 */
function addColumnShortcut(event) {
  if (!event || (event.key !== "a" && event.key !== "A")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
function clearShortcut(event) {
  if (!event || (event.key !== "c" && event.key !== "C")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for exporting: press E anywhere except while typing to
 * download the board as JSON, so backing it up never needs the mouse
 * either. Ctrl/Cmd/Alt+E are left alone for the browser.
 */
function exportShortcut(event) {
  if (!event || (event.key !== "e" && event.key !== "E")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for importing: press I anywhere except while typing to
 * open the board file picker, so restoring a backup never needs the
 * mouse either — the pair to E for export. Ctrl/Cmd/Alt+I are left
 * alone for the browser.
 */
function importShortcut(event) {
  if (!event || (event.key !== "i" && event.key !== "I")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for clearing completed cards: press D anywhere except
 * while typing to empty the Done column, like the Clear completed
 * button, so tidying finished work never needs the mouse either.
 * Ctrl/Cmd/Alt+D are left alone for the browser (bookmark), and the
 * confirm in clearDoneCards still guards the deletion.
 */
function clearDoneShortcut(event) {
  if (!event || (event.key !== "d" && event.key !== "D")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
/*
 * Same idea for the sample board: press S anywhere except while typing
 * to load it, like the Load sample board button — the last toolbar
 * button without a shortcut — so exploring the board never needs the
 * mouse either. Ctrl/Cmd/Alt+S are left alone for the browser (save
 * page), and the confirm in loadSampleBoard still guards replacing a
 * board that already holds cards.
 */
function sampleShortcut(event) {
  if (!event || (event.key !== "s" && event.key !== "S")) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return !isTypingTarget(event.target);
}
document.addEventListener("keydown", (e) => {
  /*
   * Esc closes an open label menu or due-date editor. The label menu
   * has no input to catch the key, so the document listener does it;
   * the due input's own Esc handler runs first and clears openDueFor,
   * so this is a no-op while the picker is focused.
   */
  if (e.key === "Escape" && (openLabelFor !== null || openDueFor !== null)) {
    openLabelFor = null; openDueFor = null; render(); return;
  }
  if (newTaskShortcut(e)) {
    e.preventDefault();
    const title = $("taskTitle");
    title.scrollIntoView({ block: "nearest" });
    title.focus();
    return;
  }
  if (searchShortcut(e)) {
    e.preventDefault();
    const search = $("search");
    search.scrollIntoView({ block: "nearest" });
    search.focus();
    return;
  }
  if (themeShortcut(e)) {
    e.preventDefault();
    toggleTheme();
    return;
  }
  if (overdueShortcut(e)) {
    e.preventDefault();
    overdueOnly = !overdueOnly;
    $("overdueOnly").checked = overdueOnly;
    render();
    return;
  }
  if (addColumnShortcut(e)) {
    e.preventDefault();
    const colName = $("colName");
    colName.scrollIntoView({ block: "nearest" });
    colName.focus();
    return;
  }
  /* Only while filtering, so C stays free the rest of the time. */
  if (clearShortcut(e) && (searchQuery || overdueOnly)) {
    e.preventDefault();
    clearFilters();
    return;
  }
  if (exportShortcut(e)) {
    e.preventDefault();
    exportBoard();
    return;
  }
  if (importShortcut(e)) {
    e.preventDefault();
    $("importFile").click();
    return;
  }
  /* Only while Done holds cards, so D stays free the rest of the time. */
  const doneId = doneColumnId(board);
  if (clearDoneShortcut(e) && doneId && board.tasks[doneId].length) {
    e.preventDefault();
    clearDoneCards();
    return;
  }
  if (sampleShortcut(e)) {
    e.preventDefault();
    loadSampleBoard();
  }
});
$("taskTitle").addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("taskTitle").blur();
});
$("colName").addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("colName").blur();
});

/*
 * Click outside an open label menu or due-date editor closes it — the
 * menu has no blur event, so without this it could only be closed by
 * toggling the same card's 🏷 button again. Clicks inside the menu,
 * the editor, or on the buttons that open them are left alone.
 */
document.addEventListener("click", (e) => {
  if (openLabelFor === null && openDueFor === null) return;
  if (e.target.closest(".label-menu, .due-edit, .labelbtn, .due")) return;
  openLabelFor = null; openDueFor = null; render();
});

/* Export/import: download the board as JSON, or load one back in. */
$("themeBtn").addEventListener("click", toggleTheme);
$("exportBtn").addEventListener("click", exportBoard);
$("clearDoneBtn").addEventListener("click", clearDoneCards);
$("sampleBtn").addEventListener("click", loadSampleBoard);
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (file) importBoard(file);
  e.target.value = "";
});

applyTheme();
render();
