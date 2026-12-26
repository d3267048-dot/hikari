// step log that survives a lost graphics context
(() => {
  const K = 'hk-diag', L = window.__D = []; const T0 = performance.now(), put = s => { L.push(((performance.now() - T0) / 1000).toFixed(2) + ' ' + s); try { localStorage.setItem(K, JSON.stringify(L.slice(-220))); } catch {} }; window.__put = put; window.__prev = localStorage.getItem(K);
  localStorage.setItem('hikari-lost', '9'); addEventListener('error', e => put('ERR ' + e.message));
  addEventListener('DOMContentLoaded', () => { const s = document.querySelector('#load span'); new MutationObserver(() => put('stage ' + s.textContent)).observe(s, { childList: true, characterData: true, subtree: true }); document.querySelector('#view').addEventListener('webglcontextlost', () => put('!!! LOST')); });
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(), name = new WeakMap(), seen = new WeakSet(); let cur = null; const px = new Uint8Array(4);
  const ss = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return ss.call(this, s, t); }; const at = P.attachShader; P.attachShader = function (p, s) { const t = src.get(s) || '', i = t.lastIndexOf('void main'); name.set(p, (name.get(p) || '') + '|' + t.length + ':' + t.slice(i + 11, i + 60).replace(/\s+/g, ' ')); return at.call(this, p, s); };
  const lk = P.linkProgram; P.linkProgram = function (p) { const t = performance.now(); lk.call(this, p); const d = performance.now() - t; if (d > 30) put('link ' + d.toFixed(0)); }; const gp = P.getProgramParameter; P.getProgramParameter = function (p, e) { const t = performance.now(), r = gp.call(this, p, e), d = performance.now() - t; if (d > 60) put('compile ' + d.toFixed(0) + ' ' + name.get(p)); return r; };
  const up = P.useProgram; P.useProgram = function (p) { cur = p; return up.call(this, p); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[k]; P[k] = function () { if (!cur || seen.has(cur) || !window.__probe) return o.apply(this, arguments); seen.add(cur); put('first ' + name.get(cur)); const t = performance.now(); o.apply(this, arguments); this.finish(); try { if (!this.getParameter(this.FRAMEBUFFER_BINDING)) this.readPixels(0, 0, 1, 1, this.RGBA, this.UNSIGNED_BYTE, px); } catch {} L[L.length - 1] += ' = ' + (performance.now() - t).toFixed(0) + 'ms'; }; }
  window.__probe = 1;
})();
