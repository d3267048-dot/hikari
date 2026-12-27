window.__bench=1; // Test copy: goes through the game step by step, writes every step down, never touches the player's save.
(() => {
  const gi = Storage.prototype.getItem, si = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (!String(k).startsWith('hikari')) si.call(this, k, v); }; Storage.prototype.getItem = function (k) { return k === 'hikari-lost' ? '9' : String(k).startsWith('hikari') ? null : gi.call(this, k); };
  const L = window.__D = [], T0 = performance.now(); let box, title; const show = () => { if (box) box.textContent = L.slice(-46).join('\n'); };
  const put = s => { L.push(((performance.now() - T0) / 1000).toFixed(1) + '  ' + s); show(); }; window.__put = put; window.__manual = 1; const Z = window.__R = { state: 'run' };
  const say = (s, c) => { title.textContent = s; title.style.color = c; };
  addEventListener('error', e => put('ERR ' + e.message)); let lost = 0;
  addEventListener('DOMContentLoaded', () => {
    const o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:9999;background:#000d;color:#9f9;padding:14px 18px;font:12px/1.35 monospace;white-space:pre;pointer-events:none;max-height:100vh;overflow:hidden'; title = document.createElement('div'); title.style.cssText = 'font:bold 22px sans-serif;margin-bottom:8px'; box = document.createElement('div'); o.append(title, box); document.body.append(o); say('Проверка видеокарты… не закрывай', '#ffd');
    const s = document.querySelector('#load span'); new MutationObserver(() => { put('stage ' + s.textContent); if (/Не получилось/.test(s.textContent)) { Z.state = 'nogl'; say('3D в этом браузере отключено', '#f88'); } }).observe(s, { childList: true, characterData: true, subtree: true });
    document.querySelector('#view').addEventListener('webglcontextlost', () => { lost = 1; put('!!! LOST'); Z.state = 'lost'; document.querySelector('#dead')?.remove(); say('Видеокарта упала. Сделай снимок этого экрана', '#f88'); }); run();
  });
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(), name = new WeakMap(), seen = new WeakSet(); let cur = null, last = ''; const px = new Uint8Array(4);
  const ss = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return ss.call(this, s, t); }; const at = P.attachShader; P.attachShader = function (p, s) { const t = src.get(s) || '', i = t.lastIndexOf('void main'); name.set(p, (name.get(p) || '') + '|' + t.length + ':' + t.slice(i + 12, i + 42).replace(/\s+/g, ' ')); return at.call(this, p, s); };
  const gp = P.getProgramParameter; P.getProgramParameter = function (p, e) { const t = performance.now(), r = gp.call(this, p, e), d = performance.now() - t; if (d > 40) put('compile ' + d.toFixed(0) + 'ms ' + name.get(p)); return r; };
  const up = P.useProgram; P.useProgram = function (p) { cur = p; return up.call(this, p); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[k]; P[k] = function () { if (!cur || seen.has(cur) || lost) return o.apply(this, arguments); seen.add(cur); put('draw ' + name.get(cur)); const t = performance.now(); o.apply(this, arguments); this.finish(); L[L.length - 1] += ' = ' + (performance.now() - t).toFixed(0) + 'ms'; }; }
  const W = ms => new Promise(r => setTimeout(r, ms));
  async function run() {
    while (document.querySelector('#main').hidden) { await W(150); if (Z.state !== 'run') return; }
    const g = __game, R = g.R(), gl = R.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); put('GPU ' + (e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL))); const fin = () => { R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, F = () => { if (!lost) g.tick(.016); };
    const QK = location.search === "?q"; const sub = async n => { if (QK) n = 1; let b = 1e9; for (let k = 0; k < 3; k++) { fin(); const t = performance.now(); for (let i = 0; i < n; i++) F(); fin(); b = Math.min(b, (performance.now() - t) / n); await W(40); } return b; };
    for (let i = 0; i < 4 && !lost; i++) { F(); fin(); await W(60); } put('menu ' + (await sub(4)).toFixed(1) + ' ms'); if (lost) return;
    document.querySelector('#bSolo').click(); await W(300); const PL = { station: [4, -146, 0, 15], ramen: [16, -157, -1.57, 20.6], neon: [0, 34, .8, 20], dusk: [284, -460, -1.57, 18.5], park: [-300, -160, .8, 10], forest: [-400, 30, 1.9, 12], canal: [20, 129, 1.4, 15], canalW: [-110, 129, -1.75, 15], lake: [-590, -334, 1.7, 12] };
    const go = (p, q) => { const [x, z, y, h] = p; g.P.x = x; g.P.z = z; g.P.y = g.floor(x, z) + .1; g.M.x = x + 1.5; g.M.z = z; g.M.y = g.P.y; g.G.hour = h; g.look(y, .1); g.setQ(q, 1); R.setPixelRatio(1); R.setSize(...(QK ? [320, 180] : [1920, 1080]), false); }; g.weather.force = 'clear';
    for (const q of ['low', 'med', 'high']) for (const n in PL) { if (q !== 'high' && n !== 'station' && n !== 'neon') continue; if (lost) return; put(q + ' ' + n); go(PL[n], q); for (let i = 0; i < 10 && !lost; i++) { F(); fin(); await W(10); } g.skipTalk(); const r = await sub(8); if (lost) return; L[L.length - 1] += ' = ' + r.toFixed(1) + ' ms'; Z[q + '_' + n] = +r.toFixed(1); show(); }
    put('storm'); go(PL.neon, 'high'); g.weather.force = 'storm'; window.__norender = 1; for (let i = 0; i < 300; i++) F(); window.__norender = 0; const r = await sub(8); if (lost) return; L[L.length - 1] += ' = ' + r.toFixed(1) + ' ms'; Z.storm = +r.toFixed(1); put('DONE gl ' + gl.getError()); Z.state = 'done'; say('ГОТОВО! Сделай снимок этого экрана и пришли мне', '#8f8');
  }
})();
