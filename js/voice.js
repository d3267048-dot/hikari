// The heroes speak: every line of the story is recorded beforehand and lies in one file, cut by the list of starts and lengths.
let list = null, bytes = null, on = true, cur = null, wait = 0; const memo = new Map();
export const load = async () => { try { const v = window.VER || ''; const [j, b] = await Promise.all([fetch('models/voice.json' + v).then(r => r.json()), fetch('models/voice.dat' + v).then(r => r.arrayBuffer())]); list = j; bytes = b; } catch { list = null; } };
export const setVoices = v => { on = v; if (!v) hush(); };
export function hush() { wait++; if (cur) { try { cur.stop(); } catch { /* it has ended */ } cur = null; } }
// says it; the length in seconds, or 0 when there is no such record
export function speak(ac, out, who, text) {
  hush(); const q = on && list?.[who + '|' + text]; if (!q || !ac) return 0; const n = wait, k = who + '|' + text; const go = b => { if (n !== wait) return; const s = ac.createBufferSource(); s.buffer = b; s.connect(out); s.start(); cur = s; s.onended = () => { if (cur === s) cur = null; }; };
  if (memo.has(k)) go(memo.get(k)); else { const cut = bytes.slice(q[0], q[0] + q[1]); ac.decodeAudioData(cut, b => { if (memo.size > 40) memo.delete(memo.keys().next().value); memo.set(k, b); go(b); }, () => {}); } return q[2];
}
export const talking = () => !!cur;
