// Plugin loader of the core (D148, ADR 0021): finds plugin folders, checks plugin.json and the core range, calls
// register(core) and collects what the plugin adds. A plugin that does not fit, cannot be read or throws is left out
// as a whole (nothing it registered stays) and the core starts without it. Nothing is loaded from the network: only
// folders the owner put next to bridge.mjs (plugins/<id>/) or named in S3DBE_PLUGIN_DIRS.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ID = /^[a-z][a-z0-9-]{1,30}$/;
const parse = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); return m ? [+m[1], +m[2], +m[3]] : null; };
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** true if `version` fits every comparator of `range` (">=0.17.0 <0.18.0", "1.2.3", "<=1.2.3"); unreadable never fits */
export function satisfies(version, range) {
  const v = parse(version), parts = String(range || '').trim().split(/\s+/).filter(Boolean);
  if (!v || !parts.length) return false;
  for (const part of parts) {
    const m = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+)$/.exec(part); if (!m) return false;
    const c = cmp(v, parse(m[2])), op = m[1] || '=';
    if (!(op === '>=' ? c >= 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : op === '<' ? c < 0 : c === 0)) return false;
  }
  return true;
}

/** the plugin folders in load order: plugins/<id>/ next to the core (sorted), then S3DBE_PLUGIN_DIRS */
export function pluginDirs(root, env = process.env) {
  const out = [], has = (d) => { try { return fs.statSync(path.join(d, 'plugin.json')).isFile(); } catch { return false; } };
  const own = path.join(root, 'plugins');
  let names = []; try { names = fs.readdirSync(own, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(); } catch { /* no plugins folder */ }
  for (const n of names) if (has(path.join(own, n))) out.push(path.join(own, n));
  for (const d of String(env.S3DBE_PLUGIN_DIRS || '').split(path.delimiter).map((s) => s.trim()).filter(Boolean)) {
    const abs = path.resolve(d); if (has(abs) && !out.includes(abs)) out.push(abs);
  }
  return out;
}

const fail = (msg) => { throw new Error(msg); };

/** load every plugin; returns the plugins with ok/problem and the merged registrations */
export async function loadPlugins({ root, coreVersion, env = process.env, log = (l) => console.error(l), coreProviders = [] } = {}) {
  const R = { plugins: [], providers: [], signIns: {}, routes: [], localMode: null, ui: [], castTags: {} };
  globalThis.S3DBE_CORE_URL = pathToFileURL(root + path.sep).href;   // plugins import the core's own module instances from here (plugins/dev/core.mjs)
  const taken = new Set(coreProviders);
  for (const dir of pluginDirs(root, env)) {
    const rec = { id: path.basename(dir), name: path.basename(dir), version: null, dir, ok: false, problem: null };
    R.plugins.push(rec);
    try {
      let meta; try { meta = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8')); } catch (e) { fail('plugin.json cannot be read: ' + e.message); }
      if (!meta || meta.id !== path.basename(dir) || !ID.test(meta.id)) fail(`plugin.json names id "${meta && meta.id}", the folder is "${path.basename(dir)}"`);
      Object.assign(rec, { id: meta.id, name: String(meta.name || meta.id), version: String(meta.version || '?') });
      if (!satisfies(coreVersion, meta.coreRange)) fail(`${rec.name} ${rec.version} needs core ${meta.coreRange}, started without it`);
      const mod = await import(pathToFileURL(path.join(dir, 'plugin.mjs')).href);
      if (typeof mod.register !== 'function') fail('plugin.mjs exports no register(core)');
      const S = { providers: [], signIns: {}, routes: [], localMode: null, ui: [], castTags: {} }, mine = new Set();
      const own = (id) => mine.has(id);
      const core = {
        version: coreVersion, root,
        addProvider(a, { order = 100 } = {}) {
          if (!a || !ID.test(a.id || '')) fail(`addProvider: the id "${a && a.id}" is not a-z, 0-9, -`);
          if (taken.has(a.id) || mine.has(a.id)) fail(`addProvider: "${a.id}" is already taken`);
          if (!['api', 'export', 'local'].includes(a.mode)) fail(`addProvider: "${a.id}" has the mode "${a.mode}"`);
          // AK10 #7 (Codex 25.11.2026): everything the core calls later is checked here, so a gap shows at start and not in a send
          for (const f of ['auth', 'check', 'price', 'buildRequest', ...(a.mode === 'api' ? ['submit', 'poll'] : [])]) if (typeof a[f] !== 'function') fail(`addProvider: "${a.id}" has no ${f}()`);
          const secs = a.limits && a.limits.secs; if (!Array.isArray(secs) || secs.length !== 2 || !Number.isFinite(secs[0]) || !Number.isFinite(secs[1]) || secs[0] > secs[1]) fail(`addProvider: "${a.id}" has no limits.secs [min, max]`);
          if (!a.draft || typeof a.draft.resolution !== 'string' || !Array.isArray(a.finalizeTo)) fail(`addProvider: "${a.id}" has no draft.resolution or finalizeTo []`);
          if (a.finalizeTo.length && typeof a.finalize !== 'function') fail(`addProvider: "${a.id}" offers finalizeTo but has no finalize()`);
          if (!a.tags || ['video', 'image', 'audio'].some((k) => typeof a.tags[k] !== 'function')) fail(`addProvider: "${a.id}" has no tags { video, image, audio }`);
          mine.add(a.id); S.providers.push({ adapter: a, order: +order, plugin: meta.id });
        },
        addSignIn(id, m) {
          if (!own(id)) fail(`addSignIn: "${id}" is not a provider of this plugin`);
          for (const f of ['connectStart', 'connectFinish', 'disconnect']) if (typeof (m && m[f]) !== 'function') fail(`addSignIn: "${id}" has no ${f}()`);
          S.signIns[id] = m;
        },
        addRoute(method, p, handler, { origin = true } = {}) {
          const M = String(method || '').toUpperCase(), seg = String(p || '').split('/');
          if (!['GET', 'POST', 'PUT', 'DELETE', '*'].includes(M)) fail(`addRoute: method "${method}"`);   // '*': the handler sorts the methods itself
          if (typeof handler !== 'function') fail(`addRoute: ${M} ${p} has no handler`);
          if (seg.includes('..') || /[?#\\]/.test(p)) fail(`addRoute: "${p}"`);
          const ok = p.startsWith(`/api/p/${meta.id}/`) || (p.startsWith('/api/providers/') && own(seg[3]) && seg.length > 4) || (p === '/api/local-platforms' || p.startsWith('/api/local-platforms/'));
          if (!ok) fail(`addRoute: "${p}" is outside /api/p/${meta.id}/ and the plugin's own providers`);
          S.routes.push({ method: M, path: p, handler, origin: origin !== false, plugin: meta.id });
        },
        addLocalMode(m) {
          if (S.localMode) fail('addLocalMode: only one local mode');
          if (!m || !own(m.provider) || typeof m.send !== 'function' || typeof m.cancel !== 'function') fail('addLocalMode: needs { provider of this plugin, send, cancel }');
          S.localMode = { ...m, plugin: meta.id };
        },
        addUi(file) {
          const rel = String(file || '').replace(/\\/g, '/'), abs = path.resolve(dir, rel);
          if (!/^[\w./-]+\.(m?js|css)$/.test(rel) || rel.split('/').includes('..') || !abs.startsWith(dir + path.sep)) fail(`addUi: "${file}"`);
          if (!fs.existsSync(abs)) fail(`addUi: "${file}" is missing`);
          S.ui.push({ url: `/plugins/${meta.id}/${rel}`, file: abs, plugin: meta.id });
        },
        addCastTags(id, t) {
          if (!own(id)) fail(`addCastTags: "${id}" is not a provider of this plugin`);
          if (!t || typeof t.image !== 'string' || !t.image.includes('{n}') || typeof t.video !== 'string') fail(`addCastTags: "${id}" needs { video, image: 'text with {n}' }`);
          S.castTags[id] = t;
        },
      };
      await mod.register(core);
      // AK10 #7: the helper sends every local provider through the one local mode, so a local provider needs its plugin's local mode
      for (const { adapter: a } of S.providers) if (a.mode === 'local' && !(S.localMode && S.localMode.provider === a.id)) fail(`addProvider: "${a.id}" is a local provider without the plugin's local mode`);
      if (R.localMode && S.localMode) fail('a local mode is already registered by ' + R.localMode.plugin);
      R.providers.push(...S.providers); Object.assign(R.signIns, S.signIns); R.routes.push(...S.routes); R.ui.push(...S.ui); Object.assign(R.castTags, S.castTags);
      if (S.localMode) R.localMode = S.localMode;
      for (const id of mine) taken.add(id);
      rec.ok = true;
    } catch (e) {
      rec.problem = String((e && e.message) || e); log(`[plugins] ${rec.id}: ${rec.problem}`);
    }
  }
  return R;
}
