// The heroes speak with the real voices of Demid and David: every recording lies in one file, cut by the list of starts and lengths. A line nobody recorded stays text.
let list = null, bytes = null, on = true, cur = null, wait = 0; const memo = new Map();
export const load = async () => { try { const v = window.VER || ''; const [j, b] = await Promise.all([fetch('models/voice.json' + v).then(r => r.json()), fetch('models/voice.dat' + v).then(r => r.arrayBuffer())]); list = j; bytes = b; } catch { list = null; } };
export const setVoices = v => { on = v; if (!v) hush(); };
export function hush() { wait++; if (cur) { try { cur.stop(); } catch { /* it has ended */ } cur = null; } }
// says it; the length in seconds, or 0 when there is no such record
export function speak(ac, out, who, text) {
  hush(); const q = on && list?.[who + '|' + text]; if (!q || !ac) return 0; const n = wait, k = who + '|' + text; const go = b => { if (n !== wait) return; const s = ac.createBufferSource(); s.buffer = b; s.connect(out); s.start(); cur = s; s.onended = () => { if (cur === s) cur = null; }; };
  if (memo.has(k)) go(memo.get(k)); else { const cut = bytes.slice(q[0], q[0] + q[1]); ac.decodeAudioData(cut, b => { if (memo.size > 40) memo.delete(memo.keys().next().value); memo.set(k, b); go(b); }, () => {}); } return q[2];
}
// a short cry in a fight: one of the recorded takes, never the same twice in a row
const last = {}; export function cry(ac, out, who, k, v) {
  if (!on || !list || !ac) return; const l = (/\d$/.test(k) ? [''] : k === 'ult' ? [1] : [1, 2, 3, 4]).map(i => `${who}|@${k}${i}`).filter(q => list[q]); if (!l.length) return; const w = l.length > 1 ? l.filter(q => q !== last[who + k]) : l, id = last[who + k] = w[Math.random() * w.length | 0], q = list[id];
  const go = b => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = v * 1.1; s.connect(g); g.connect(out); s.start(); }; if (memo.has(id)) go(memo.get(id)); else ac.decodeAudioData(bytes.slice(q[0], q[0] + q[1]), b => { memo.set(id, b); go(b); }, () => {});
}
export const talking = () => !!cur;
