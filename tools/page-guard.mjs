// fork (D130, ADR 0019, review 22.11.2026): a page that a shut-in build wrote runs in headless Chrome when it is checked or
// rendered. Its script must not reach anything but the files of this one preview server: not the net, not the local helper.
// tools/build-run.mjs sets BUILD_RUN=1; render.mjs and check.mjs then call shutIn() before the page loads.
export const shutInWanted = () => process.env.BUILD_RUN === '1';
/** May a page on the preview server at `port` ask for this address? */
export const mayAsk = (url, port) => { const u = String(url); return u.startsWith(`http://127.0.0.1:${port}/`) || /^(data|blob|about):/i.test(u); };
export async function shutIn(page, port) { if (!shutInWanted()) return false; await page.setRequestInterception(true);
  page.on('request', (r) => { (mayAsk(r.url(), port) ? r.continue() : r.abort('blockedbyclient')).catch(() => {}); }); return true; }
