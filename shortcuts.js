// Shortcuts (fork file, AK10): every key the editor reacts to; the help table and the tooltips come from it, and a test
// checks it against editor.js's key map. Editor only.
//   codes: KeyboardEvent.code, with Ctrl+ / Shift+ in front for combos (Ctrl means Ctrl or Cmd)
//   ids:   buttons whose tooltip must name the key (keys[0] at least)
export const SHORTCUTS = [
  { group: 'Views', keys: ['1'], codes: ['Digit1'], what: '3D view as the main view', ids: ['bL3d'] },
  { group: 'Views', keys: ['2'], codes: ['Digit2'], what: 'Plan view as the main view', ids: ['bLplan'] },
  { group: 'Views', keys: ['3'], codes: ['Digit3'], what: 'Camera view as the main view', ids: ['bLcam'] },
  { group: 'Views', keys: ['Tab'], codes: ['Tab'], what: 'Next main view: 3D, Plan, Camera' },
  { group: 'Views', keys: ['F'], codes: ['KeyF'], what: 'Frame the camera in the 3D view', ids: ['bFrame'] },
  { group: 'Views', keys: ['Home'], codes: ['Home'], what: '3D view shows the whole route' },
  { group: 'Views', keys: ['7'], codes: ['Digit7'], what: '3D view from the top' },
  { group: 'Views', keys: ['I'], codes: ['KeyI'], what: 'Show or hide the right-hand panel', ids: ['bInsp'] },
  { group: 'Views', keys: ['S'], codes: ['KeyS'], what: 'Show or hide the scene panel (your projects)', ids: ['shFold', 'bScenes'] },
  { group: 'Views', keys: ['Shift+S'], codes: ['Shift+KeyS'], what: 'All scenes as a grid: search, favourites, collections, archive' },
  { group: 'Camera', keys: ['E', 'R'], codes: ['KeyE', 'KeyR'], what: 'Rotate globe on the camera (pan, tilt, roll)', ids: ['bRot'] },
  { group: 'Camera', keys: ['W', 'G'], codes: ['KeyW', 'KeyG'], what: 'Move arrows on the camera', ids: ['bMove'] },
  { group: 'Camera', keys: ['A'], codes: ['KeyA'], what: 'Auto-key on or off', ids: ['bAuto'] },
  { group: 'Camera', keys: ['K'], codes: ['KeyK'], what: 'Set a camera key at the playhead', ids: ['bKey'] },
  { group: 'Camera', keys: ['Delete', 'Backspace'], codes: ['Delete', 'Backspace'], what: 'Delete the selected key, block, cut or tracking', ids: ['bDelK'] },
  { group: 'Camera', keys: ['L'], codes: ['KeyL'], what: 'Look at the subject', ids: ['iLook'] },
  { group: 'Camera', keys: ['0'], codes: ['Digit0'], what: 'Reset to the original camera here', ids: ['iReset'] },
  { group: 'Camera', keys: ['T'], codes: ['KeyT'], what: 'Track a subject: then click it in any view', ids: ['bTrack'] },
  { group: 'Camera', keys: ['M'], codes: ['KeyM'], what: 'Camera moves: save and apply', ids: ['bMoves'] },
  { group: 'Timeline', keys: ['Space'], codes: ['Space'], what: 'Play or pause', ids: ['bPlay'] },
  { group: 'Timeline', keys: ['←'], codes: ['ArrowLeft'], what: 'One frame back', ids: ['bB1'] },
  { group: 'Timeline', keys: ['→'], codes: ['ArrowRight'], what: 'One frame forward', ids: ['bF1'] },
  { group: 'Timeline', keys: ['Shift+←', 'Shift+→'], codes: ['Shift+ArrowLeft', 'Shift+ArrowRight'], what: 'One second back or forward' },
  { group: 'Timeline', keys: ['['], codes: ['BracketLeft'], what: 'Previous key', ids: ['bPrevK'] },
  { group: 'Timeline', keys: [']'], codes: ['BracketRight'], what: 'Next key', ids: ['bNextK'] },
  { group: 'Timeline', keys: ['C'], codes: ['KeyC'], what: 'Add a cut at the playhead', ids: ['bCut'] },
  { group: 'Timeline', keys: ['N'], codes: ['KeyN'], what: 'Add a note at the playhead', ids: ['bNote'] },
  { group: 'General', keys: ['Ctrl+Z'], codes: ['Ctrl+KeyZ'], what: 'Undo (Cmd on a Mac)', ids: ['bUndo'] },
  { group: 'General', keys: ['Ctrl+Shift+Z', 'Ctrl+Y'], codes: ['Ctrl+Shift+KeyZ', 'Ctrl+KeyY'], what: 'Redo (Cmd on a Mac)', ids: ['bRedo'] },
  { group: 'General', keys: ['?', 'H'], codes: ['KeyH', 'Slash'], what: 'Show or hide this help', ids: ['bHelp'] },
  { group: 'General', keys: ['Esc'], codes: ['Escape'], what: 'Close menus and help, stop picking, drop the edit' },
  { group: 'General', keys: ['Shift+D'], codes: ['Shift+KeyD'], what: 'Next theme' },
];
// Tooltip text where upstream's own title only named the key, not what the button does: always rewritten.
const TITLE = { bUndo: 'Undo', bRedo: 'Redo', bPlay: 'Play or pause', bL3d: '3D view as the main view', bLplan: 'Plan view as the main view', bLcam: 'Camera view as the main view' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The table for the help overlay, one row per entry, grouped. */
export function helpTable(list = SHORTCUTS) {
  let html = '<div class="sc-tab">', g = '';
  for (const s of list) {
    if (s.group !== g) { g = s.group; html += `<div class="sc-g">${esc(g)}</div>`; }
    html += `<div class="sc-row"><span class="sc-k">${s.keys.map((k) => `<kbd>${esc(k)}</kbd>`).join(' ')}</span><span class="sc-what">${esc(s.what)}</span></div>`;
  }
  return html + '</div>';
}

/** A filter field above the help table (UX round 2): typing hides the rows that do not match. Its keys never reach the
 * editor's shortcuts; Esc clears it and closes the help through `close`. */
export function mountHelpFilter(help, close) {
  const tab = help && help.querySelector('.sc-tab'); if (!tab || help.querySelector('.sc-filter')) return null;
  const box = document.createElement('div'); box.className = 'sc-find';
  box.innerHTML = '<input class="sc-filter" type="search" placeholder="Filter shortcuts: a key or a word" aria-label="Filter shortcuts" spellcheck="false" autocomplete="off">';
  const inp = box.firstChild;
  const run = () => {
    const q = inp.value.trim().toLowerCase(); let head = null, seen = false;
    const flush = () => { if (head) head.hidden = !seen; };
    for (const el of tab.children) {
      if (el.classList.contains('sc-g')) { flush(); head = el; seen = false; continue; }
      const hit = !q || el.textContent.toLowerCase().includes(q); el.hidden = !hit; if (hit) seen = true;
    }
    flush();
  };
  inp.addEventListener('input', run);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();   // the editor map and Shift+D listen on window; typing here is text, not a command
    if (e.key === 'Escape') { e.preventDefault(); inp.value = ''; run(); inp.blur(); if (close) close(); }
  });
  for (const ev of ['keyup', 'keypress']) inp.addEventListener(ev, (e) => e.stopPropagation());
  tab.before(box);
  return inp;
}

/** Makes every button with a shortcut name it in its tooltip. Safe to call again (buttons built later). */
export function tipShortcuts(doc = document) {
  for (const s of SHORTCUTS) for (const id of s.ids || []) {
    const el = doc.getElementById(id); if (!el) continue;
    const keys = s.keys.join(' or '), want = TITLE[id] ? `${TITLE[id]} (${keys})` : null;
    if (want) { el.title = want; continue; }
    if (!(el.title || '').includes(s.keys[0])) el.title = `${(el.title || '').trim() || s.what} (${keys})`;
  }
}
