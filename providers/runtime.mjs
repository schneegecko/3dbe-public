// Switches shared by the helper and every provider adapter (fork addition, 2026-11-19).
//
//   TEIN_NETWORK=0   no call to any provider at all, except the public Tein price list (TEIN_PRICING=0 stops that too)
//   TEIN_SEND=0      paid sending is locked off for this run; the switch in the editor cannot turn it on (tests)
//
// Paid sending is OFF when the helper starts. It is turned on with the switch in the editor (POST /api/sending) and
// goes back to off when the helper stops. Nothing is remembered on disk, so a restart never leaves sending on.
export const NET = process.env.TEIN_NETWORK !== '0';
export const SEND_LOCKED = !NET || process.env.TEIN_SEND === '0';
let sendOn = false;
export const sending = () => !SEND_LOCKED && sendOn;
export function setSending(on) { if (SEND_LOCKED) return false; sendOn = !!on; return sendOn; }
export const needNet = () => { if (!NET) throw new Error('network is switched off'); };

// Tests may point an adapter at a local stand-in server. Honoured only with S3DBE_TEST=1 so a stray variable
// can never redirect a real key to another host.
export const testBase = (name, real) => (process.env.S3DBE_TEST === '1' && process.env[name]) || real;

// ---- fork.8 review (M1): secrets never leave the helper inside a text. Every secret the helper reads, saves or is handed is
// noted here; redact() takes them out of anything that leaves (answers to the page, error.txt, send-log.txt), together with
// anything that looks like a bearer token or a Tein key. upstream() is for a provider's own error text: redacted and capped.
const SECRETS = new Set();
export function noteSecret(v) { if (typeof v === 'string' && v.length >= 6) SECRETS.add(v); }
export function redact(text, cap = 0) {
  let s = String(text == null ? '' : text);
  for (const v of SECRETS) if (s.includes(v)) s = s.split(v).join('…REDACTED');
  s = s.replace(/\bBearer\s+(?!(?:sk_)?…REDACTED)[^\s"',;)]+/gi, 'Bearer …REDACTED').replace(/\bsk_(live|test)_[0-9A-Za-z]{6,}/g, 'sk_$1_…REDACTED');
  return cap && s.length > cap ? s.slice(0, cap - 1) + '…' : s;
}
export const upstream = (text) => redact(text, 300);

// fork (D136, ADR 0020): THE VIDEOS OF A JOB, in the order they go up: the blockout first, then the reference videos of the draft. Every adapter
// builds its list of videos with this one function, so a reference video is never the first video of a request (and never goes without a blockout).
export const videosOf = (job) => (job.video ? [job.video, ...(job.refVideos || [])] : []);
