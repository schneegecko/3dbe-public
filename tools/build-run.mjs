// fork (D130, ADR 0019): the one command of a build that 3DBE started itself ("Build with Claude").
//   node tools/build-run.mjs <id> check                         -> node check.mjs projects/<id>/index.html
//   node tools/build-run.mjs <id> stills 0 3.2 7.5              -> stills of the project's page into projects/<id>/stills
//   node tools/build-run.mjs <id> stills-neutral 3.2 15         -> the flat grey look, into projects/<id>/stills-neutral
//   node tools/build-run.mjs <id> stills-sketch | stills-depth  -> the ink look (STYLE=sketch) and the depth look (SKETCH=1)
// BUILD-PROMPT.md writes these calls with an environment prefix (PAGE=... node render.mjs ...). A permission rule cannot pin
// such a line to one project; this file can: it takes the project id as its first argument and sets PAGE itself. It never
// renders a video and never writes outside projects/<id>/.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const LOOKS = { stills: {}, 'stills-neutral': { NEUTRAL: '1' }, 'stills-sketch': { STYLE: 'sketch' }, 'stills-depth': { SKETCH: '1' } };
/** A folder or file of the project that is a link (symlink or junction): its name, else ''. Screenshots must not follow one out of the project. */
export function linkIn(root, id, what) { const d = path.join(root, 'projects', id), out = path.join(d, String(what || ''));
  try { for (const [f, n] of [[path.join(root, 'projects'), 'projects/'], [d, 'projects/' + id + '/'], ...(what && what !== 'check' ? [[out, 'projects/' + id + '/' + what]] : [])]) { let st; try { st = fs.lstatSync(f); } catch (e) { continue; } if (st.isSymbolicLink() || fs.realpathSync(f) !== path.resolve(fs.realpathSync(root), path.relative(root, f))) return n; }
    if (what && what !== 'check' && fs.existsSync(out)) for (const f of fs.readdirSync(out)) if (fs.lstatSync(path.join(out, f)).isSymbolicLink()) return 'projects/' + id + '/' + what + '/' + f; } catch (e) { return 'projects/' + id + '/'; }
  return ''; }
/** The call a command line stands for, or { error }. Pure, so it can be tested without rendering. */
export function plan(argv, root = ROOT) { const [id, what, ...rest] = argv;
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(String(id || ''))) return { error: 'the first argument is the project id' };
  const page = `projects/${id}/index.html`; if (!fs.existsSync(path.join(root, 'projects', id, 'index.html'))) return { error: 'no page at ' + page };
  const linked = linkIn(root, id, what); if (linked) return { error: linked + ' is a link to another place; a build writes only into real folders of this project' };
  if (what === 'check') return rest.length ? { error: 'check takes no further argument' } : { args: ['check.mjs', page], env: {} };
  if (!Object.prototype.hasOwnProperty.call(LOOKS, String(what))) return { error: 'the second argument is check, ' + Object.keys(LOOKS).join(', ') };
  if (!rest.length || rest.length > 16 || rest.some((t) => !/^\d{1,2}(\.\d{1,2})?$/.test(t) || +t > 60)) return { error: 'after ' + what + ' come 1 to 16 seconds from 0 to 60 with at most two decimals, for example 0 3.2 7.5' };
  return { args: ['render.mjs', 'stills', `projects/${id}/${what}`, ...rest], env: { PAGE: page, ...LOOKS[what] } }; }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const p = plan(process.argv.slice(2));
  if (p.error) { console.error('build-run: ' + p.error + '. Usage: node tools/build-run.mjs <id> check | stills|stills-neutral|stills-sketch|stills-depth <seconds…>'); process.exit(2); }
  const env = { ...process.env }; for (const k of ['PAGE', 'PROJECT', 'NEUTRAL', 'SKETCH', 'STYLE']) delete env[k];
  const r = spawnSync(process.execPath, p.args, { cwd: ROOT, env: { ...env, ...p.env, BUILD_RUN: '1' /* the page reaches its preview server only (tools/page-guard.mjs) */ }, stdio: 'inherit' }); process.exit(r.status == null ? 1 : r.status); }
