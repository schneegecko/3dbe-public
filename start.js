// Start screen (Tein branded) shown before the editor: index.html with no parameters.
//   1) Write your video (10, 15, 20 or 30 s, D141)  -> "Build my video" makes projects/<id>/ (idea.json + a starting page) through the bridge and shows the message to paste into the user's own Claude agent,
//      which follows BUILD-PROMPT.md. The page waits for the project to be marked built. With Claude Code on this computer it can
//      also ask the helper to start the build ("Build with Claude", ADR 0019); the page itself starts nothing.
//   2) Edit your three.js video    -> recent projects (projects/<id>/ through the bridge), open / upload a project, new project
// No live 3D here: the previews are short pre-rendered loops in assets/ (cut from render.mjs output). Nothing here calls Tein or spends anything.
import { mountTein } from './tein-ui.js';
import { teinMark, teinWord } from './brand/tein-logo.js';
import { mountBuild, buildStatus } from './build.js';
import { genRow } from './generations.js';
import { mountLibrary } from './library-ui.js';
import { mountAssets } from './characters-ui.js';   // fork (D132, D137): the asset library (characters, locations, props)
import { brandHTML, mountFoot } from './page-chrome.js';   // fork (D137): the brand and the foot every page shares
import { mountWelcome } from './welcome.js';
import { makeFloating } from './windows-ui.js';   // fork (D138): Settings is the editor's window here too
import { mountScenes } from './scenes-ui.js';   // fork (D126): the scene grid, shared with the editor
import { mountSwitcher } from './theme-ui.js';   // fork: themes (ADR 0003); the import waits for theme.css, so the screen draws in the chosen theme
const BR = (window.BRIDGE_URL || 'http://127.0.0.1:5812');
const api = async (path, method = 'GET', body) => { const r = await fetch(BR + path, { method, headers: body != null ? { 'content-type': 'application/json' } : undefined, body: body == null ? undefined : JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The local helper answered ' + r.status); return j; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MARK = teinMark;   // the logo lives in brand/ (outlines, no live text)
const ICO = { write: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square"><path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>', edit: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="miter"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>' };
const STYLES = ['Handheld POV', 'Cinematic', 'Documentary', 'Action', 'Calm', 'Night'];
const LENS = [10, 15, 20, 30];   // fork (D141): the take lengths offered; the helper accepts the same (bridge.mjs TAKE_LENS)
const when = (iso) => { const d = new Date(iso), s = (Date.now() - d) / 1000; return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
const VID = (name) => `<video class="thumb" src="assets/${name}.mp4" poster="assets/${name}.jpg" muted loop autoplay playsinline preload="metadata" disablepictureinpicture></video>`;

export function start() {
  if (!document.querySelector('#teinFonts')) { const l = document.createElement('link'); l.id = 'teinFonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap'; document.head.appendChild(l); }
  const css = document.createElement('style'); css.textContent = `
  #st .cmp{position:relative;width:100%;aspect-ratio:16/9;border-radius:10px;overflow:hidden;border:1px solid var(--line);background:#000;flex:none;cursor:ew-resize;user-select:none;touch-action:none}
  #st .cmp .thumb{position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:0}
  #st .cmpClip{position:absolute;inset:0;clip-path:inset(0 50% 0 0)}
  #st .cmpBar{position:absolute;top:0;bottom:0;left:50%;width:2px;margin-left:-1px;background:#f4f4f6;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
  #st .cmpKnob{position:absolute;top:50%;left:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:10px;background:#f4f4f6;color:#050606;display:grid;place-items:center;font:700 16px/1 'Space Grotesk',system-ui,sans-serif;letter-spacing:-1px;box-shadow:0 2px 10px rgba(0,0,0,.45)}
  #st .cmpTag{position:absolute;top:10px;padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.6);color:#f4f4f6;font:500 11px/1.2 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;pointer-events:none}
  #st .cmpTag.l{left:10px} #st .cmpTag.r{right:10px}
  #st .cmpPlay{position:absolute;right:10px;bottom:10px;width:36px;height:36px;padding:0;border-radius:10px;border:1px solid rgba(255,255,255,.28);background:rgba(0,0,0,.62);color:#f4f4f6;display:grid;place-items:center;cursor:pointer} #st .cmpPlay:hover{background:rgba(0,0,0,.85)} #st .cmpPlay:focus-visible{outline:2px solid #f4f4f6;outline-offset:2px} #st .cmpPlay svg{width:16px;height:16px;fill:currentColor}   /* fork (D134) */
  #st{position:fixed;inset:0;z-index:60;overflow:auto;background:#000;color:#f4f4f6;font:400 15px/1.45 'Hanken Grotesk',system-ui,sans-serif;--line:#26262c;--line2:#3a3a43;--muted:#9b9ca6;--panel:#0b0b0e}
  #st *{box-sizing:border-box} #st .wrap{max-width:1360px;margin:0 auto;padding:14px 24px 16px;display:flex;flex-direction:column;align-items:center;min-height:100%}
  #st .top{display:flex;justify-content:flex-end;gap:8px;min-height:34px;flex:none}
  #st .head{align-self:stretch;display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 14px} #st .head .hero{flex:1;min-width:220px}
  #st #stMake{align-self:stretch;margin:0 0 22px} #st #stMake .cards{align-items:stretch} #st #stEdit .cmp{flex:1 1 auto;aspect-ratio:auto;min-height:220px}
  #st .tabs{align-self:stretch;display:flex;gap:4px;border-bottom:1px solid var(--line);margin:0 0 16px}
  #st .tabs button{min-height:40px;padding:0 16px;border:0;border-radius:10px 10px 0 0;border-bottom:2px solid transparent;margin-bottom:-1px;color:var(--muted);font:600 14.5px 'Space Grotesk',sans-serif;transform:none}
  #st .tabs button[aria-selected="true"]{color:inherit;border-bottom-color:var(--st-acc,#f4f4f2)} #st .tabs button i{font-style:normal;font-weight:500;opacity:.7;margin-left:6px;font-variant-numeric:tabular-nums}
  #st .tabp{align-self:stretch;min-width:0} #st .tabp[hidden]{display:none} #st .tabp .rec{margin-top:0} #st #stTiles.scn{--sc-min:200px} #st .tabp .gnr>.kick{display:none}
  #st .libjump{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px} #st .libjump button{min-height:28px;padding:0 10px;font-weight:500;border-radius:999px}
  #st .kick{font:500 11.5px 'IBM Plex Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
  #st .hero{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:8px;margin:0} #st .brandrow{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
  #st .lock{display:flex;align-items:center;gap:16px} #st .wm{display:block;line-height:0;padding-bottom:8px}
  #st .tag{font-size:15px;color:#d9d9de;margin:0}
  #st .cards{display:grid;grid-template-columns:1fr 1fr;gap:16px;width:100%;align-items:start} @media (max-width:700px){#st .cards{grid-template-columns:1fr} #st .wm svg{height:56px;width:auto} #st .lock>svg{width:50px;height:50px}}
  #st .card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:24px;display:flex;flex-direction:column;gap:14px;min-width:0}
  #st .card h2{font:600 20px/1.2 'Space Grotesk',sans-serif;letter-spacing:-.01em;margin:0;display:flex;align-items:center;gap:12px} #st .card h2 i{flex:none;width:38px;height:38px;border:1px solid var(--line2);border-radius:10px;display:grid;place-items:center}
  #st .card p{margin:-6px 0 0;color:var(--muted)} #st .thumb{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;border:1px solid var(--line);background:#000;display:block;flex:none}
  #st textarea,#st input[type=text]{width:100%;background:#000;color:#f4f4f6;border:1px solid var(--line2);border-radius:10px;padding:10px 12px;font:inherit;outline:none} #st textarea{min-height:96px;resize:vertical;flex:none} #st textarea:focus,#st input[type=text]:focus{border-color:#7b7c88} #st ::placeholder{color:#6d6e78}
  #st button{min-height:38px;padding:0 16px;border:1px solid var(--line2);border-radius:10px;background:transparent;color:#f4f4f6;font:600 13.5px 'Space Grotesk',sans-serif;letter-spacing:-.01em;cursor:pointer;transition:background .16s,border-color .16s,transform .12s;white-space:nowrap}
  #st button:hover{background:#ffffff14;border-color:#5a5a66} #st button:active{transform:scale(.97)} #st button:disabled{opacity:.5;cursor:not-allowed;transform:none}
  #st button.pri{background:#f4f4f2;border-color:#f4f4f2;color:#050606;min-height:44px;font-size:15px;flex:none} #st button.pri:hover{background:#fff;border-color:#fff}
  #st button.quiet{border-color:transparent;color:#d9d9de} #st button.quiet:hover{border-color:var(--line2)}
  #st h2 .lens{display:inline-flex;gap:4px;margin-left:auto;padding-left:12px} #st h2 .lens button{min-height:28px;padding:0 10px;font:600 12.5px ui-monospace,'Cascadia Mono',Consolas,monospace;letter-spacing:.04em;color:var(--muted)} #st h2 .lens button.on{background:var(--fw-x,#ff8a3c);border-color:var(--fw-x,#ff8a3c);color:var(--fw-x-ink,#1a0d02)}
  #st .chips{display:flex;flex-wrap:wrap;gap:6px} #st .chips button{min-height:30px;padding:0 10px;font-weight:500;color:var(--muted)} #st .chips button.on{background:#f4f4f6;border-color:#f4f4f6;color:#050606}
  #st .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center} #st .row input{flex:1;min-width:120px;height:38px;padding:0 12px} #st .note{font-size:13px;color:var(--muted);min-height:19px;margin-top:-6px} #st .err{color:#ff8d8b} #st .spacer{flex:1} #st #stEditNote:empty{display:none}
  #st .rec{width:100%;margin-top:24px} #st .rec .kick{margin:0 0 10px} #st .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
  #st .tile{display:flex;align-items:center;gap:12px;height:auto;min-height:64px;padding:8px 14px 8px 8px;text-align:left;background:var(--panel)} #st .tile img{width:80px;height:46px;object-fit:cover;border-radius:6px;border:1px solid var(--line);background:#15151a;flex:none} #st .tile div{display:flex;flex-direction:column;min-width:0}
  #st .tile b{font:600 15px 'Space Grotesk',sans-serif;overflow:hidden;text-overflow:ellipsis} #st .tile span{font:400 12.5px 'Hanken Grotesk',sans-serif;color:var(--muted)}
  #st .face{display:flex;flex-direction:column;gap:14px;min-width:0;flex:1}
  #st .steps{display:flex;flex-direction:column;gap:14px;margin:2px 0 0} #st .step{display:grid;grid-template-columns:26px 1fr;gap:12px;align-items:start} #st .step>i{width:26px;height:26px;border:1px solid var(--line2);border-radius:8px;display:grid;place-items:center;font:500 12px 'IBM Plex Mono',monospace;font-style:normal;color:#d9d9de}
  #st .step b{font:600 14.5px 'Space Grotesk',sans-serif;display:block;line-height:26px} #st .step .in{display:flex;flex-direction:column;gap:8px;min-width:0}
  #st .copy{display:flex;gap:8px;align-items:stretch} #st .copy pre{flex:1;min-width:0;margin:0;max-height:120px;overflow:auto;background:#000;border:1px solid var(--line2);border-radius:10px;padding:9px 12px;font:400 12.5px/1.5 'IBM Plex Mono',monospace;color:#d9d9de;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text} #st .copy button{flex:none;align-self:flex-start}
  #st .stt{font-size:13.5px;color:#d9d9de;display:flex;align-items:center;gap:9px;min-height:22px} #st .spin{width:12px;height:12px;border:2px solid #3a3a43;border-top-color:#f4f4f6;border-radius:50%;animation:stspin .9s linear infinite;flex:none} #st .spin.ok{animation:none;border:0;border-radius:3px;background:#6fe09a} #st .spin.idle{animation:none;border-color:#6b6c76;border-style:dashed}
  #st .agent{display:flex;flex-direction:column;gap:8px;margin:0 0 14px;padding:14px 16px;border:1px solid var(--line);border-radius:12px} #st .agent .ag-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px} #st .agent .ag-m{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:13px} #st .agent select{min-height:32px;padding:0 8px;border-radius:8px;background:transparent;color:inherit;border:1px solid var(--line)} #st .agent .hint2{margin:0} #st .agent .stt{margin:0} #st .agent.bad #stAgentText{color:#f07574}   /* fork (D130) */ #st .spin.bad{animation:none;border:0;border-radius:3px;background:#f07574} @keyframes stspin{to{transform:rotate(360deg)}}
  #st button.pri#stOpenBuilt:disabled{background:transparent;border-color:var(--line2);color:#6d6e78;opacity:1}
  #st .gnr .mini{align-items:stretch;padding:0;min-height:0;height:auto;white-space:normal;font:inherit;letter-spacing:0;transition:border-color .16s} #st .gnr .mini:hover{background:var(--panel);border-color:#5a5a66} #st .gnr .mini:active{transform:none}
  #st .gn .card{padding:0;min-height:0;height:auto;white-space:normal;background:var(--panel);font:inherit;letter-spacing:0} #st .gn .card:hover{background:var(--panel)} #st .gn a.lnk{color:var(--muted)}
  #st .hint2{font-size:12.5px;color:var(--muted);margin:0} #st a.back{font-size:13px;color:var(--muted);cursor:pointer;text-decoration:underline;text-underline-offset:3px;align-self:flex-start} #st a.back:hover{color:#f4f4f6}
  #st .bst{display:inline-flex;align-items:center;gap:7px} #st .bst i{width:8px;height:8px;border-radius:2px;background:#6d6e78;flex:none} #st .bst.work i{background:#2b55f0;animation:stpulse 1.4s ease-in-out infinite} #st .bst.warn{color:#f4dca8} #st .bst.warn i{background:#f0b23c} @keyframes stpulse{50%{opacity:.35}}
  #st .tile .ph{width:80px;height:46px;border-radius:6px;border:1px solid var(--line);background:#15151a;flex:none;display:grid;place-items:center;font:600 17px 'Space Grotesk',sans-serif;color:#6d6e78}
  #st .foot{margin-top:auto;padding-top:26px;font-size:12px;color:#6d6e78}
  #st .lib{align-self:stretch;margin:0} #st .lib .libp{margin:6px 0 14px;color:var(--muted);max-width:720px;font-size:14.5px} #st .lib .libh{font:600 13px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#d9d9de;margin:16px 0 8px;display:flex;gap:10px;align-items:baseline} #st .lib .libh span{color:var(--muted);font-weight:500}
  #st .libg{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:10px} #st .libc{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;min-width:0}
  #st .libc b{font:600 14px 'Space Grotesk',sans-serif;display:flex;align-items:center;gap:9px} #st .libc b i{width:12px;height:12px;border-radius:3px;flex:none;border:1px solid rgba(255,255,255,.25)} #st .libc em{font-style:normal;font-size:12.5px;line-height:1.4;color:var(--muted)}
  #st .libf{margin:14px 0 0;font-size:13px;color:var(--muted)} #st .libf code{font:500 12px 'IBM Plex Mono',monospace;color:#d9d9de;background:#0b0b0e;border:1px solid var(--line);border-radius:6px;padding:1px 6px}`;
  document.head.appendChild(css);
  const cv = document.querySelector('canvas'); if (cv) cv.style.visibility = 'hidden';
  const root = document.createElement('div'); root.id = 'st';
  document.title = '3DBE · 3D Blockout Editor';   // fork: name in the tab and the heading below (D16)
  root.innerHTML = `<div class="wrap">
    <div class="head"><div class="hero"><div class="brandrow">${brandHTML('index.html', '3DBE, vio edition: the start screen')}<span class="kick">3D Blockout Editor</span></div><p class="tag">Direct your camera. Generate with Seedance 2.5.</p></div>
      <div class="top" id="stTop"></div></div>
    <div id="stMake"><div class="cards">
      <section class="card" id="stWrite"><h2><i>${ICO.write}</i>Write your video<span class="lens" id="stLens" role="radiogroup" aria-label="Video length">${LENS.map((n) => `<button type="button" role="radio" data-len="${n}" aria-checked="false">${n} s</button>`).join('')}</span></h2>
        <div class="face" id="stForm"><p>Describe it. Your Claude agent builds the 3D blockout for you to direct.</p>
          ${VID('start-write')}
          <textarea id="stIdea" placeholder="What happens in your video? For example: one take that follows an eagle from a waterfall into the city, low over a crosswalk, and ends underwater in the harbour."></textarea>
          <div class="chips" id="stChips">${STYLES.map((s) => `<button data-s="${esc(s)}" aria-pressed="false">${esc(s)}</button>`).join('')}</div>
          <button class="pri" id="stBuild">Build my video</button><div class="note" id="stWriteNote"></div></div>
        <div class="agent" id="stAgent" style="display:none" aria-live="polite"><div class="ag-row"><button class="pri" id="stAgentGo">Build with Claude</button><label class="ag-m">Model <select id="stAgentModel"><option value="fable">Fable</option><option value="opus">Opus</option><option value="sonnet">Sonnet</option><option value="haiku">Haiku</option><option value="">Account default</option></select></label><label class="ag-m">Effort <select id="stAgentEffort"><option value="low">low</option><option value="medium">medium</option><option value="high">high</option><option value="xhigh">xhigh</option><option value="max">max</option><option value="">CLI default</option></select></label><button id="stAgentStop" style="display:none">Stop</button></div>
          <div class="stt" id="stAgentStat" style="display:none"><span class="spin" id="stAgentSpin"></span><span id="stAgentText"></span></div>
          <p class="hint2" id="stAgentNote">3DBE starts Claude Code on this computer and shows what it does. It runs shut in: it can change only this project's folder and reaches no paid service. It uses your Claude plan and usually takes 10 to 20 minutes.</p></div>
        <div class="face" id="stHand" style="display:none"><p id="stHandName"></p>
          <div class="steps">
            <div class="step"><i>1</i><div class="in"><b>Copy this message</b><div class="copy"><pre id="stMsg"></pre><button id="stCopy">Copy</button></div></div></div>
            <div class="step"><i>2</i><div class="in"><b>Paste it into your Claude agent</b><p class="hint2">Claude Code or any coding agent, opened in this project's folder. It builds the scene by following BUILD-PROMPT.md.</p></div></div>
            <div class="step"><i>3</i><div class="in"><b>Open the editor when it's ready</b><div class="stt"><span class="spin" id="stSpin"></span><span id="stStat"></span></div><button class="pri" id="stOpenBuilt" disabled>Open in the editor</button></div></div>
          </div><div class="row"><a class="back" id="stBack">Back to the idea</a><a class="back" id="stFull">Open build view</a></div></div>
        <div class="face" id="stBuildV" style="display:none"><div id="stBV"></div><a class="back" id="stBack2">Back to the idea</a></div></section>
      <section class="card" id="stEdit"><h2><i>${ICO.edit}</i>Edit your three.js video</h2><p>Open a project and work on its camera, speed and scenes.</p>
        <div class="cmp" id="stCmp" title="Drag to compare the blockout with the Seedance result">
          <video class="thumb cmpA" src="assets/start-edit-after.mp4" poster="assets/start-edit-after.jpg" muted loop autoplay playsinline preload="auto" disablepictureinpicture></video>
          <div class="cmpClip"><video class="thumb cmpB" src="assets/start-edit-before.mp4" poster="assets/start-edit-before.jpg" muted loop autoplay playsinline preload="auto" disablepictureinpicture></video></div>
          <div class="cmpBar"><span class="cmpKnob">&#x2039;&#x203A;</span></div>
          <span class="cmpTag l">Blockout</span><span class="cmpTag r">Seedance 2.5</span>
          <button type="button" class="cmpPlay" id="stCmpPlay"></button>
        </div><button class="pri" id="stOpenMain">Open Street POV</button>
        <div class="row" id="stQuiet"><button class="quiet" id="stNew">New project</button><button class="quiet" id="stUp" title="Accepts editor-project.json, story.json, or a zip that holds them">Open a file…</button><input type="file" id="stFile" accept=".json,.zip,application/json,application/zip" multiple style="display:none"></div>
        <div class="row" id="stNewRow" style="display:none"><input type="text" id="stName" placeholder="Project name" maxlength="60"><button id="stCreate">Create</button><button class="quiet" id="stCancelNew">Cancel</button></div>
        <div class="note" id="stEditNote"></div></section>
    </div></div>
    <div class="tabs" id="stTabs" role="tablist" aria-label="Your work and the library"><button type="button" role="tab" data-tab="scenes" id="stTabScenes" aria-controls="stPScenes">My scenes<i id="stNScenes"></i></button><button type="button" role="tab" data-tab="gens" id="stTabGens" aria-controls="stPGens">Generations</button><button type="button" role="tab" data-tab="chars" id="stTabChars" aria-controls="stPChars">Assets<i id="stNChars"></i></button><button type="button" role="tab" data-tab="lib" id="stTabLib" aria-controls="stPLib">Template Library</button></div>
    <div class="tabp" id="stPScenes" role="tabpanel" aria-labelledby="stTabScenes"><div id="stTiles"></div></div>
    <div class="tabp" id="stPGens" role="tabpanel" aria-labelledby="stTabGens" hidden><div class="rec" id="stGens" style="display:none"></div><p class="hint2" id="stNoGens">Videos you generate show here. Open a scene and press Generate.</p></div>
    <div class="tabp" id="stPChars" role="tabpanel" aria-labelledby="stTabChars" hidden></div>
    <div class="tabp" id="stPLib" role="tabpanel" aria-labelledby="stTabLib" hidden><div class="lib" id="stLib" style="display:none"><p class="libp" id="stLibP"></p><div class="libjump" id="stLibJump"></div><div id="stLibBody"></div><p class="libf" id="stLibF"></p></div></div>
    <div class="foot" id="stFoot"></div></div>`;
  mountFoot(root.querySelector('#stFoot'));   // fork (D137): version left, docs, changelog and credit right
  document.body.appendChild(root);
  const $ = (q) => root.querySelector(q), note = (msg, bad) => { const n = $('#stEditNote'); n.textContent = msg || ''; n.classList.toggle('err', !!bad); };
  const pages = {};   // projects that have their own page (built by the user's agent): id -> projects/<id>/index.html
  const go = (id, name) => { try { localStorage.setItem('pov-last-project', JSON.stringify({ id, name })); } catch (e) {} location.href = (pages[id] || location.pathname) + '?editor=1&project=' + encodeURIComponent(id); };
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'wheel']) root.addEventListener(ev, (e) => e.stopPropagation());   // typing here must not reach the preview's shortcuts
  // fork (D126): the tabs under the two cards; the chosen one is kept in this browser
  const TAB = 's3dbe-start-tab', tab = (k) => { for (const b of $('#stTabs').children) { const on = b.dataset.tab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !on; } try { localStorage.setItem(TAB, k); } catch (e) {} };
  $('#stTabs').onclick = (e) => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); };
  $('#stTabs').addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const bs = [...$('#stTabs').children], i = bs.findIndex((b) => b.getAttribute('aria-selected') === 'true'), n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; tab(n.dataset.tab); n.focus(); });
  { let k = 'scenes'; try { k = localStorage.getItem(TAB) || k; } catch (e) {} tab(['scenes', 'gens', 'chars', 'lib'].includes(k) ? k : 'scenes'); }
  mountAssets($('#stPChars'), { BR, api, onCount: (n) => { $('#stNChars').textContent = n ? String(n) : ''; } });   // fork (D132)
  new MutationObserver(() => { $('#stNoGens').hidden = $('#stGens').style.display !== 'none' && !!$('#stGens').children.length; }).observe($('#stGens'), { attributes: true, childList: true });
  { const t = mountTein($('#stTop')); makeFloating(document.querySelector('#tnSetPanel'), 'tein-settings', { head: '#tnSetPanel .hd', fit: true, opener: '#tnGear', close: () => t.close() }); }   /* fork (D138): the same window as in the editor: it can be dragged and keeps its place */ mountSwitcher($('#stTop')); /* fork: theme button (D22) */ mountWelcome();   // first visit with no Tein key saved: a welcome screen that asks for the key

  // ---- 1 write: the idea and the chosen styles are remembered in this browser
  const LS = 'pov-start-idea'; let idea = { text: '', styles: [], seconds: 15 }; try { idea = { ...idea, ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch (e) {}
  const saveIdea = () => { try { localStorage.setItem(LS, JSON.stringify(idea)); } catch (e) {} }; $('#stIdea').value = idea.text; $('#stIdea').oninput = (e) => { idea.text = e.target.value; saveIdea(); };
  const chips = () => { for (const b of $('#stChips').children) { const on = idea.styles.includes(b.dataset.s); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }; chips();
  // fork (D141): the take length, 10, 15, 20 or 30 s (Seedance 2.5 makes 4 to 30 s in one piece); remembered with the idea
  if (!LENS.includes(+idea.seconds)) idea.seconds = 15;
  const lenNote = () => { const n = $('#stWriteNote'); if (n.classList.contains('err')) return; n.textContent = 'Your Claude agent builds it. A ' + idea.seconds + '-second video usually takes ' + (idea.seconds > 15 ? '10 to 20' : 'about 10') + ' minutes.'; };
  const lens = () => { for (const b of $('#stLens').children) { const on = +b.dataset.len === idea.seconds; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } lenNote(); }; lens();
  $('#stLens').onclick = (e) => { const n = +(e.target.dataset && e.target.dataset.len); if (!LENS.includes(n)) return; idea.seconds = n; saveIdea(); lens(); };
  $('#stChips').onclick = (e) => { const s = e.target.dataset && e.target.dataset.s; if (!s) return; idea.styles = idea.styles.includes(s) ? idea.styles.filter((x) => x !== s) : idea.styles.concat([s]); saveIdea(); chips(); };
  // Build my video: the bridge makes the project folder; the user's own Claude agent builds the scene (BUILD-PROMPT.md). This page shows the message to paste and waits.
  const PEND = 'pov-build-pending'; let pend = null, pendTimer = 0; try { pend = JSON.parse(localStorage.getItem(PEND) || 'null'); } catch (e) {}
  const msgOf = (p) => `Build my ${p.seconds || 30}-second blockout: read ${p.prompt} and follow it for ${p.folder} (my idea is in idea.json there).`;
  let bv = null; const face = (hand, building) => { $('#stForm').style.display = hand ? 'none' : 'flex'; if (!hand) $('#stAgent').style.display = 'none'; $('#stHand').style.display = hand && !building ? 'flex' : 'none'; $('#stBuildV').style.display = hand && building ? 'flex' : 'none';
    if (hand && building && !bv) bv = mountBuild($('#stBV'), { id: pend.id, name: pend.name, compact: true, onOpen: () => { const q = pend; pend = null; try { localStorage.removeItem(PEND); } catch (e) {} go(q.id, q.name); } }); if (!(hand && building) && bv) { bv.stop(); bv = null; } };
  // fork (D130, ADR 0019): "Build with Claude". The helper starts the build as a shut-in run; this block starts, shows and stops it.
  // fork (D145): model and effort are the 3DBE default of Settings > Claude (one place): read from the helper, a change here saves it there.
  // Never set: Opus · high is preselected, and saved with the first change or the first build.
  let agent = null; const cdPick = () => ({ model: $('#stAgentModel').value, effort: $('#stAgentEffort').value }), cdSave = () => api('/api/claude-default', 'POST', cdPick());
  api('/api/claude-default').then((j) => { $('#stAgentModel').value = j.set ? j.model : 'opus'; $('#stAgentEffort').value = j.set ? j.effort : 'high'; }, () => { $('#stAgentModel').value = 'opus'; $('#stAgentEffort').value = 'high'; });
  for (const id of ['#stAgentModel', '#stAgentEffort']) $(id).onchange = () => cdSave().catch((e) => { agentErr = e.message; agentShow(false); });
  const runOf = (a) => { const m = a.actual || ({ opus: 'Opus', fable: 'Fable', sonnet: 'Sonnet', haiku: 'Haiku' }[a.model] || 'account default model'); return m + ' · ' + (a.effort ? a.effort : 'CLI default effort'); };   // what really runs, once Claude Code named it
  const agentShow = (built) => { const box = $('#stAgent'), a = agent; if (!pend || !a || !a.can || built) { box.style.display = 'none'; return; } box.style.display = 'flex';
    const other = a.busy && a.busy !== pend.id, min = a.started ? Math.max(0, Math.round(((a.running ? a.now : a.ended) - a.started) / 60000)) : 0, failed = !a.running && ((!!a.ended && !a.ok) || !!agentErr);
    $('#stAgentGo').style.display = a.running ? 'none' : ''; $('#stAgentGo').textContent = failed ? 'Try again with Claude' : 'Build with Claude'; $('#stAgentGo').disabled = !!other; $('#stAgentGo').title = other ? 'Claude is building another scene. One build runs at a time.' : '';
    for (const id of ['#stAgentModel', '#stAgentEffort']) $(id).parentElement.style.display = a.running ? 'none' : ''; $('#stAgentStop').style.display = a.running ? '' : 'none'; box.classList.toggle('bad', failed);
    $('#stAgentStat').style.display = a.running || failed || other ? 'flex' : 'none'; $('#stAgentSpin').className = 'spin' + (a.running ? '' : failed ? ' bad' : ' idle');
    const quiet = a.running && a.beat ? Math.floor((a.now - a.beat) / 60000) : 0;   /* fork (D133): what Claude writes right now; a long silence is named, not hidden */
    $('#stAgentText').textContent = a.running ? 'Claude is building with ' + runOf(a) + ' · ' + min + ' min of at most ' + a.maxMinutes + (a.doing || a.last ? ' · ' + (a.doing || a.last) : '') + (quiet >= 2 ? ' · no sign for ' + quiet + ' min (a long step, or Claude is slow right now). Stop ends it.' : '') + (agentErr ? ' · ' + agentErr : '') : failed ? agentErr || a.error : other ? 'Claude is building another scene. One build runs at a time.' : ''; };
  let agentErr = ''; const agentPoll = async () => { if (!pend) return; const id = pend.id; try { const a = (await api('/api/projects/' + encodeURIComponent(id) + '/build')).agent || null; if (pend && pend.id === id) agent = a; } catch (e) {} };   // a poll that fails keeps the last state; an answer for another project is dropped
  const agentDo = async (what) => { const b = what === 'start' ? $('#stAgentGo') : $('#stAgentStop'); b.disabled = true; agentErr = ''; try { if (what === 'start') await cdSave(); agent = (await api('/api/projects/' + encodeURIComponent(pend.id) + '/build/' + what, 'POST', what === 'start' ? cdPick() : {})).agent; } catch (e) { agentErr = e.message; await agentPoll(); } b.disabled = false; agentShow(false); };
  $('#stAgentGo').onclick = () => agentDo('start'); $('#stAgentStop').onclick = () => agentDo('stop');
  const showPend = (list) => { if (!pend) { $('#stAgent').style.display = 'none'; return face(false); }
    if (list && !list.find((x) => x.id === pend.id)) { const gone = pend.name; pend = null; try { localStorage.removeItem(PEND); } catch (e) {} clearTimeout(pendTimer); face(false); $('#stWriteNote').textContent = `"${gone}" was deleted, so it was cleared. Write a new idea to start again.`; return; }   // a project removed from disk: forget it instead of showing "folder is gone"
    { const q = list && list.find((x) => x.id === pend.id); face(true, !!(q && (q.built || q.changed))); } $('#stMsg').textContent = msgOf(pend); $('#stHandName').textContent = 'Project "' + pend.name + '" is made. ' + (agent && agent.can ? 'Let Claude build it here (above), or hand it to your own agent:' : 'Hand it to your agent:'); agentShow(!!(list && (list.find((x) => x.id === pend.id) || {}).built));
    const p = list && list.find((x) => x.id === pend.id), ok = !!(p && p.built), btn = $('#stOpenBuilt'); $('#stSpin').className = 'spin' + (ok ? ' ok' : !list || !p ? ' bad' : p.changed ? '' : ' idle');
    $('#stStat').textContent = !list ? 'The local helper is not answering.' : !p ? 'This project folder is gone.' : ok ? 'Ready.' : p.changed ? 'Your agent is building\u2026 ' + p.changed + (p.changed === 1 ? ' file' : ' files') + ' changed' : 'Waiting for your agent: nothing runs until you paste the message into it (step 2).';   // fork (D129): a plain word and no spinner while nobody works
    btn.disabled = !ok; btn.onclick = () => { const q = pend; pend = null; try { localStorage.removeItem(PEND); } catch (e) {} go(q.id, p.name); }; };
  const poll = async () => { clearTimeout(pendTimer); if (!pend || !document.body.contains(root)) return; let list = null; try { list = await api('/api/projects'); tiles(list); } catch (e) {} await agentPoll(); showPend(list); pendTimer = setTimeout(poll, 3000); };
  $('#stCopy').onclick = async () => { const t = msgOf(pend), b = $('#stCopy'); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (er) {} ta.remove(); }
    b.textContent = ok ? 'Copied' : 'Select it'; setTimeout(() => { b.textContent = 'Copy'; }, 1800); };
  $('#stFull').onclick = () => { location.href = 'build.html?project=' + encodeURIComponent(pend.id); };
  $('#stBack2').onclick = () => $('#stBack').onclick();
  $('#stBack').onclick = () => { pend = null; try { localStorage.removeItem(PEND); } catch (e) {} clearTimeout(pendTimer); face(false); $('#stWriteNote').textContent = 'The project stays in My scenes.'; };
  $('#stBuild').onclick = async () => { const n = $('#stWriteNote'); if (!idea.text.trim()) { n.textContent = 'Type what happens in your video first.'; n.classList.add('err'); return $('#stIdea').focus(); } n.classList.remove('err'); n.textContent = ''; $('#stBuild').disabled = true;
    try { const p = await api('/api/projects', 'POST', { idea: idea.text.trim(), chips: idea.styles, seconds: idea.seconds }); pend = { id: p.id, name: p.name, folder: p.folder, prompt: p.prompt, seconds: idea.seconds }; try { localStorage.setItem(PEND, JSON.stringify(pend)); } catch (e) {} lenNote(); poll(); }
    catch (e) { n.textContent = /fetch/i.test(e.message) ? 'The local helper is not running. Start it with: node bridge.mjs' : e.message; n.classList.add('err'); } $('#stBuild').disabled = false; };

  // ---- 2 edit: projects through the bridge
  let last = null; try { last = JSON.parse(localStorage.getItem('pov-last-project') || 'null'); } catch (e) {}
  // before/after swipe: auto-sweeps until the user drags; the two clips are kept in sync
  { const box = $('#stCmp'), clip = box.querySelector('.cmpClip'), bar = box.querySelector('.cmpBar'), a = box.querySelector('.cmpA'), b = box.querySelector('.cmpB');
    let pos = 0.5, user = false, t0 = performance.now();
    const set = (p) => { pos = Math.min(1, Math.max(0, p)); clip.style.clipPath = `inset(0 ${(1 - pos) * 100}% 0 0)`; bar.style.left = pos * 100 + '%'; };
    const at = (e) => { const r = box.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
    // fork (D134): a button that stops the two videos and the moving bar; the choice is kept on this computer (Christian, 23.11.2026)
    const play = $('#stCmpPlay'), KEY = 's3dbe-start-video'; let paused = false; try { paused = localStorage.getItem(KEY) === 'paused'; } catch (e) {}
    const showPlay = () => { play.innerHTML = paused ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>' : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>'; play.title = paused ? 'Play the video' : 'Pause the video'; play.setAttribute('aria-label', play.title); play.setAttribute('aria-pressed', String(paused));
      for (const v of new Set([a, b, ...root.querySelectorAll('section.card video')])) { v.autoplay = !paused;   /* the looping video of the left card too */ if (paused) v.pause(); else { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } } if (!paused) { try { b.currentTime = a.currentTime; } catch (e) {} } };
    showPlay(); play.addEventListener('click', () => { paused = !paused; try { localStorage.setItem(KEY, paused ? 'paused' : 'playing'); } catch (e) {} showPlay(); });
    for (const ev of ['pointerdown', 'pointermove', 'mousemove']) play.addEventListener(ev, (e) => e.stopPropagation());   // the button is not part of the compare slider
    box.addEventListener('pointerdown', (e) => { user = true; box.setPointerCapture(e.pointerId); at(e); });
    box.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') { if (e.buttons) at(e); } });
    box.addEventListener('mouseenter', () => { user = true; }); box.addEventListener('mousemove', (e) => { if (!e.buttons) at(e); });
    box.addEventListener('mouseleave', () => { user = false; t0 = performance.now() - Math.asin(Math.max(-1, Math.min(1, (pos - 0.5) / 0.32))) / 0.0011; });
    (function loop() { if (!document.body.contains(box)) return; if (paused) t0 = performance.now() - Math.asin(Math.max(-1, Math.min(1, (pos - 0.5) / 0.32))) / 0.0011; else if (!user) set(0.5 + 0.32 * Math.sin((performance.now() - t0) * 0.0011));
      if (a.readyState > 1 && b.readyState > 1 && Math.abs(a.currentTime - b.currentTime) > 0.08) b.currentTime = a.currentTime; requestAnimationFrame(loop); })(); }
  // a project made with "Build my video" is not openable until its agent marks it built; until then its tile shows the build state and opens the building view
  const isBuilt = (p) => p.scene !== 'own' || p.built === true, bst = {};
  const main = (list) => { const ok = list.filter(isBuilt), p = (last && ok.find((x) => x.id === last.id)) || ok.sort((a, b) => b.modified.localeCompare(a.modified))[0] || { id: 'street-pov', name: 'Street POV' }; $('#stOpenMain').textContent = p.id === 'street-pov' ? 'Open Street POV' : 'Open ' + p.name; $('#stOpenMain').onclick = () => go(p.id, p.name); };
  const BST = { waiting: ['Waiting for your agent', ''], building: ['Building', 'work'], attention: ['Needs attention', 'warn'], gone: ['Folder missing', 'warn'] };
  const sub = (p) => { if (isBuilt(p)) return `<span>edited ${esc(when(p.modified))}</span>`;   /* only unbuilt scenes come here now: the grid writes the rest (D126) */ const s = bst[p.id], [lab, cls] = BST[s ? s.state : 'waiting'] || BST.waiting; return `<span class="bst ${cls}"><i></i>${lab}${s && s.state === 'building' ? ' · ' + s.pct + '%' : ''}</span>`; };
  const scenes = mountScenes($('#stTiles'), { sub: (p) => (isBuilt(p) ? null : sub(p)), open: (p) => { if (isBuilt(p)) go(p.id, p.name); else location.href = 'build.html?project=' + encodeURIComponent(p.id); }, onChange: (l) => { tiles.sig = null; $('#stNScenes').textContent = String(l.filter((q) => !q.archived).length); for (const q of l) if (q.page) pages[q.id] = q.page; main(l.slice()); } });   // fork (D126)
  const tiles = async (list) => { for (const p of list) if (p.page) pages[p.id] = p.page;
    await Promise.all(list.filter((p) => !isBuilt(p)).map(async (p) => { try { const r = await fetch(BR + '/api/projects/' + p.id + '/build'); if (r.ok) bst[p.id] = buildStatus(await r.json()); } catch (e) {} }));
    const sig = JSON.stringify(list.map((p) => [p.id, p.name, p.thumb, p.still, p.built, when(p.modified), p.scene, p.star, p.color, p.collection, p.archived, bst[p.id] && [bst[p.id].state, bst[p.id].pct]])); if (sig === tiles.sig) return; tiles.sig = sig;
    scenes.set(list); $('#stNScenes').textContent = String(list.filter((p) => !p.archived).length); main(list); };
  (function every() { if (!document.body.contains(root)) return; setTimeout(async () => { if (!pend && Object.keys(bst).length) { try { await tiles(await api('/api/projects')); } catch (e) {} } every(); }, 5000); })();   // keep the build states moving (poll() already does this while a handoff is open)
  const load = async () => { try { await tiles(await api('/api/projects')); note(''); } catch (e) { tiles([{ id: 'street-pov', name: 'Street POV', modified: new Date().toISOString() }]); for (const id of ['#stNew', '#stUp']) $(id).disabled = true; note('The local helper is not running, so only Street POV can be opened. Start it with: node bridge.mjs', true); } };
  load().then(() => { if (pend) poll(); }); genRow($('#stGens'));
  addEventListener('helper-up', () => { for (const id of ['#stNew', '#stUp']) $(id).disabled = false; load(); $('#stGens').style.display = ''; genRow($('#stGens')); });   // fork: the helper is back (state-ui.js, AK11)
  // the library: ready-made props, camera moves and stories (library/manifest.json). Hidden when the file is missing.
  // camera paths (library/moves/) + library/manifest.json, every card opens a detail modal: library-ui.js
  mountLibrary({ lib: $('#stLib'), intro: $('#stLibP'), body: $('#stLibBody'), foot: $('#stLibF') }).then(() => { const hs = [...$('#stLibBody').querySelectorAll('.libh')], j = $('#stLibJump');   // fork (D126): the library is a tab of its own, these jump to its parts
    j.innerHTML = hs.map((h, i) => `<button type="button" data-i="${i}">${esc(h.firstChild ? h.firstChild.textContent : h.textContent)}</button>`).join(''); j.onclick = (e) => { const b = e.target.closest('button'); if (b) hs[+b.dataset.i].scrollIntoView({ block: 'start', behavior: 'smooth' }); }; }).catch(() => {});
  const newRow = (on) => { $('#stNewRow').style.display = on ? 'flex' : 'none'; $('#stQuiet').style.display = on ? 'none' : 'flex'; if (on) $('#stName').focus(); else note(''); };
  $('#stNew').onclick = () => newRow(true); $('#stCancelNew').onclick = () => newRow(false);
  const create = async () => { const name = $('#stName').value.trim(); if (!name) { note('Type a project name first.', true); return $('#stName').focus(); } try { const p = await api('/api/projects', 'POST', { name }); go(p.id, p.name); } catch (e) { note(e.message, true); } };
  $('#stCreate').onclick = create; $('#stName').addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); if (e.key === 'Escape') newRow(false); });
  $('#stUp').onclick = () => $('#stFile').click();
  $('#stFile').onchange = async (e) => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; note('Reading…');
    try { const zip = fs.find((f) => /\.zip$/i.test(f.name)), body = {};
      if (zip) { if (zip.size > 8e6) throw new Error('That zip is larger than 8 MB. A project is only two small JSON files.'); const b = new Uint8Array(await zip.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); body.zip = btoa(s); body.name = zip.name.replace(/\.zip$/i, ''); }
      else { body.files = {}; for (const f of fs) { let j; try { j = JSON.parse(await f.text()); } catch (er) { throw new Error(f.name + ' is not valid JSON'); } const kind = /story/i.test(f.name) || (j && (j.scenes || j.story || j.actors)) ? 'story.json' : j && !Array.isArray(j) && (j.camera || j.base || j.speed || j.tracks || j.pace || j.layers) ? 'editor-project.json' : null; if (!kind) throw new Error(f.name + ' is not an editor-project.json or a story.json'); body.files[kind] = j; }
        body.name = fs[0].name.replace(/\.json$/i, '').replace(/^editor-project$/i, 'Imported project'); }
      const p = await api('/api/projects', 'POST', body); go(p.id, p.name); } catch (er) { note(er.message, true); } };
  window.START = { root, load };
}
