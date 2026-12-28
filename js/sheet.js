// One plain page for lists that have no page of their own: the furniture, the metro, the shift at the stove.
export class Sheet {
  constructor(X) { this.X = X; const e = this.el = X.EL('<header><h2></h2><span class="kind"></span><span class="till">Монет: <b></b></span><button type="button">Закрыть</button></header><div class="cols"></div>', 'sheet'); e.id = 'page'; e.hidden = true; document.body.append(e); e.querySelector('header button').onclick = () => this.close(); }
  get busy() { return !this.el.hidden; }
  open(t, sub, f) { const e = this.el; this.f = f; e.querySelector('h2').textContent = t; e.querySelector('.kind').textContent = sub; this.draw(); e.hidden = false; document.exitPointerLock?.(); this.X.sfx('ui'); }
  draw() { if (!this.f) return; const l = this.el.lastChild; l.innerHTML = ''; this.f(l); this.el.querySelector('.till b').textContent = this.X.who().G.coins; }
  close() { if (this.el.hidden) return; this.el.hidden = true; this.f = null; this.X.lock(); }
  reset() { this.el.hidden = true; this.f = null; }
}
