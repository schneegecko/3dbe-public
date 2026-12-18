// Prompt styles (spec docs/specs/spec-prompt-style.md, AK9 and AK13). Each style is one file prompt-styles/<id>.md: a small head
// between two "---" lines (id, label, info, order, family, refs, dialogue) and the instruction the prompt writer gets for that
// style. "s" (Sirio, 3DBE's own six blocks) is the default; an unknown id falls back to it. "family" names the video model's
// dialect; only "seedance" exists (Phase B adds others through this field, no new dialects here).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_STYLE = 's';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompt-styles');
const KEYS = ['id', 'label', 'info', 'order', 'family', 'refs', 'dialogue'];

/** What every style must keep, so tags, the length cap and the take window work the same for all of them (AK10). */
export const SHARED_RULES = '\nRULES FOR EVERY PROMPT STYLE: every timed block is its own line that starts with its window and a colon, exactly like "0 to 3.7 s:" (the helper cuts a take by these lines, so no other spelling). Use the reference tags exactly as refs.json lists them; @video1 is always the blockout. Never name a colour, stripe, dot or label of a placeholder, not even to forbid it. Keep the line "FIRST FRAME: ...".';

/** one style file -> { id, label, info, order, family, refs, dialogue, body } or null */
export function parseStyle(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(String(text || '')); if (!m) return null;
  const head = {}; for (const line of m[1].split(/\r?\n/)) { const k = /^([a-z]+):\s*(.*)$/.exec(line); if (k && KEYS.includes(k[1])) head[k[1]] = k[2].trim(); }
  if (!/^[a-z][a-z0-9-]{0,15}$/.test(head.id || '') || !head.label || !m[2].trim()) return null;
  return { id: head.id, label: head.label, info: head.info || '', order: +head.order || 99, family: head.family || 'seedance', refs: head.refs || '【Reference Asset Roles】', dialogue: head.dialogue || '【Dialogue, exact words】', body: m[2].trim() };
}

let cache = null;
function all() { if (cache) return cache; const out = [];
  let files = []; try { files = fs.readdirSync(DIR).filter((f) => /\.md$/.test(f)); } catch (e) {}
  for (const f of files) { let st = null; try { st = parseStyle(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) {} if (st && st.id === f.replace(/\.md$/, '')) out.push(st); }
  return (cache = out.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))); }

/** the styles for the page (without the instruction), of one family */
export function listStyles(family = 'seedance') { return all().filter((s) => family === '*' || s.family === family).map(({ id, label, info, order, family: fam }) => ({ id, label, info, order, family: fam })); }

/** the style with this id; unknown or missing -> the default */
export function styleOf(id) { const list = all(); return list.find((s) => s.id === String(id || '').toLowerCase()) || list.find((s) => s.id === DEFAULT_STYLE) || null; }

/** the style's instruction with the skill paths filled in, plus the shared rules */
export function styleText(st, vars = {}) { if (!st) return ''; return '\n\n' + st.body.replace(/\{(skill|blocks|rules|anatomy)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m)) + SHARED_RULES; }
