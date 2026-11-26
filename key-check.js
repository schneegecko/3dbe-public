// Saving a Tein key, the same way everywhere in the editor (the Welcome screen, Settings): the shape first, then ONE call to the
// local helper (bridge.mjs, POST /key). fork.8 review (M3): the helper checks THIS key with Tein (free: it only lists jobs) before it
// saves it, one save at a time; a key Tein refuses is not saved and a key saved before stays. Earlier the page saved first, tested
// the saved key and deleted it on a refusal, which could erase a working key. When the check cannot run (the helper's network is
// off, or Tein does not answer) the key is saved with a note. When TEIN_API_KEY is set in the environment, that key stays the one in
// use and the answer says so (envOverride).

export const KEY_RE = /^sk_(live|test)_[0-9a-f]{64}$/;
export const KEY_SHAPE_WORDS = 'A Tein key is sk_live_ or sk_test_ followed by 64 characters 0–9 and a–f.';

/**
 * Saves `value` as the Tein key if Tein accepts it. `api(path, method, body)` is the page's helper call.
 * Returns { ok: true, status, unchecked, envOverride } (status as GET /key/status; unchecked = why it could not be checked)
 * or { ok: false, error } with the words to show. Never throws.
 */
export async function saveCheckedKey(api, value) {
  const v = String(value || '').trim();
  if (!v) return { ok: false, error: 'Paste your key first.' };
  if (!KEY_RE.test(v)) return { ok: false, error: KEY_SHAPE_WORDS };
  let r;
  try { r = await api('/key', 'POST', { key: v }); /* fork (M3) */ } catch (e) { return { ok: false, refused: true, error: e.message || 'Could not save the key.' }; }
  return { ok: true, status: r, unchecked: r.checked ? null : r.unchecked || 'no answer', envOverride: !!r.envOverride };
}

/** The words for a saved key's state, for the notes under the key field. */
export const savedWords = (r) => (r.envOverride ? 'Saved. TEIN_API_KEY in the environment is the key in use; the saved key is used once that variable is gone.' : r.unchecked ? 'Saved, but it could not be checked with Tein just now (' + r.unchecked + ').' : 'Saved. Tein accepted the key.');

/** Shows `text` in a message element as an error: red, announced to screen readers, flashed again on a retry. */
export function showKeyError(m, input, text) {
  if (!m) return;
  m.textContent = '';
  m.setAttribute('role', 'alert');
  m.style.color = '#ff8d8b';
  m.style.fontWeight = '600';
  requestAnimationFrame(() => { m.textContent = '⚠ ' + text; });
  if (input) { input.setAttribute('aria-invalid', 'true'); input.style.borderColor = '#f07574'; if (m.id) input.setAttribute('aria-describedby', m.id); }
}

/** Puts a message element back to a plain line (and the key box back to normal). */
export function showKeyNote(m, input, text) {
  if (!m) return;
  m.removeAttribute('role');
  m.style.color = '';
  m.style.fontWeight = '';
  m.textContent = text;
  if (input) { input.removeAttribute('aria-invalid'); input.style.borderColor = ''; }
}
