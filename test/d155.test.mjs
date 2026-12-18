// D155 (06.12.2026): "Fix notes", "Fix sheet" and "Review sheet" ran without a shell on Windows. Their rights were fixed to
// Bash(...), but an isolated claude -p run on Windows has no Bash tool (it needs Git Bash, which the helper removes from the
// environment), so Claude ended with "I have no way to run commands". The helper runs now take the platform's shell, like
// "Build with Claude" (D130): PowerShell on Windows, Bash elsewhere, always with a command pattern, never a bare shell.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { BUILD_SHELL, HELPER_RUNS, helperArgs, helperFiles, helperProblems } from '../lucia/lucia.mjs';

const OTHER = BUILD_SHELL === 'PowerShell' ? 'Bash' : 'PowerShell';
const flag = (a, f) => { const i = a.indexOf(f); return i < 0 ? undefined : a[i + 1]; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd155-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('D155: the runs that call tools/ use the platform shell, with their patterns, and not the other shell', () => {
  const want = {
    reviewSheet: ['tools/previs/check-sheet.mjs', 'tools/previs/stills.mjs'],
    fixKeys: ['tools/camfix.mjs', 'tools/previs/stills.mjs'],
    fixSheet: ['tools/previs/build.mjs', 'tools/previs/check-sheet.mjs', 'tools/previs/stills.mjs'],
  };
  const files = helperFiles(dir);
  for (const [run, scripts] of Object.entries(want)) {
    const a = helperArgs(run, 'x', files), shells = HELPER_RUNS[run].allow.filter((x) => /^(Bash|PowerShell)\b/.test(x));
    assert.deepEqual(shells, scripts.map((s) => `${BUILD_SHELL}(node ${s}:*)`), run);
    assert.ok(flag(a, '--tools').split(',').includes(BUILD_SHELL), run);
    assert.ok(!a.some((x) => x === OTHER || x.startsWith(OTHER + '(') || flag(a, '--tools').split(',').includes(OTHER)), run + ' has no ' + OTHER);
    assert.deepEqual(helperProblems(a), [], run);
  }
  if (process.platform === 'win32') {
    const a = helperArgs('fixKeys', 'x', files);
    assert.ok(a.includes('PowerShell(node tools/camfix.mjs:*)'));
    assert.ok(!a.some((x) => /Bash/.test(x)), 'no Bash on Windows');
  }
});

test('D155: a bare shell or a shell that allows every command never starts, in either shell', () => {
  const ok = helperArgs('fixKeys', 'x', helperFiles(dir)), i = ok.indexOf('--allowedTools');
  const withTools = (t) => ok.map((x, k) => (k === ok.indexOf('--tools') + 1 ? 'Read,Edit,Write,' + t : x));
  for (const sh of ['PowerShell', 'Bash']) {
    const base = withTools(sh);
    for (const bad of [sh, `${sh}(*)`, `${sh}(:*)`, `${sh}( *)`, `${sh}()`]) {
      const a = [...base.slice(0, i + 1), bad, ...base.slice(i + 1)];
      assert.match(helperProblems(a).join(), /without a command pattern/, bad);
    }
    // a pattern for one command is fine in both shells
    const good = [...base.slice(0, i + 1), `${sh}(node tools/camfix.mjs:*)`, ...base.slice(i + 1)];
    assert.ok(!helperProblems(good).some((p) => /pattern|tool /.test(p)), sh);
  }
  // any other tool stays refused
  assert.match(helperProblems(withTools('WebFetch')).join(), /tool WebFetch/);
});
