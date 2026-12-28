// A gamepad speaks the language of the keyboard: every button presses a key the game already knows. In menus the sticks move the focus.
const DEAD = .22, MAP = { 0: 'Space', 1: 'KeyC', 3: 'KeyE', 4: 'KeyZ', 5: 'KeyV', 6: 'KeyX', 7: 'ShiftLeft', 8: 'KeyM', 9: 'Escape', 10: 'KeyT', 12: 'Digit1', 13: 'KeyQ', 14: 'Digit2', 15: 'Digit3' }; // 2 strikes, 11 opens the backpack
export class Pad {
  constructor(X) { this.X = X; this.was = []; this.on = false; this.nav = 0; this.i = -1; this.look = [0, 0]; addEventListener('gamepadconnected', e => { this.i = e.gamepad.index; X.toast('Геймпад подключён. Кнопки смотри в «Управлении»', 4200); }); addEventListener('gamepaddisconnected', () => { this.i = -1; this.free(); }); }
  key(c, d) { dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })); }
  free() { if (this.on) { const s = this.X.stick; if (s.id === null) { s.on = false; s.x = s.y = 0; } this.on = false; } this.was.forEach((v, i) => { if (v && MAP[i]) this.key(MAP[i], 0); }); this.was = []; }
  rumble(s = .5, t = 120) { try { this.p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: t, strongMagnitude: s, weakMagnitude: s * .7 }); } catch { /* no motor */ } }
  // what can be pressed on the sheet that lies on top
  list() { const o = [...document.querySelectorAll('#menu.on, .sheet, #map')].filter(e => !e.hidden && e.getClientRects().length).pop(); return o ? [...o.querySelectorAll('button, input')].filter(b => !b.disabled && b.offsetParent !== null && !(o.id === 'menu' && b.closest('.sheet'))) : []; }
  move(dx, dy) { const L = this.list(); if (!L.length) return; const c = document.activeElement, q = L.includes(c) ? c.getBoundingClientRect() : null; if (!q) return this.focus(L.find(b => b.classList.contains('go')) || L[0]); const cx = q.left + q.width / 2, cy = q.top + q.height / 2; if (c.type === 'range' && dx) { c.value = +c.value + dx * (+c.step || 1); c.dispatchEvent(new Event('input', { bubbles: true })); return; } let b = null, bd = 1e9; for (const e of L) { if (e === c) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy, f = x * dx + y * dy, s = Math.abs(x * dy - y * dx); if (f < 4) continue; const d = f + s * 2.4; if (d < bd) { bd = d; b = e; } } if (b) this.focus(b); }
  focus(b) { b.focus({ focusVisible: true }); b.scrollIntoView({ block: 'nearest' }); this.X.sfx('ui', .4); }
  update(dt) {
    if (this.i < 0) return; const p = this.p = navigator.getGamepads?.()[this.i]; if (!p) return; const { X } = this, ax = i => { const v = p.axes[i] || 0; return Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD); }, dn = i => { const b = p.buttons[i]; return b ? b.pressed || b.value > .4 : false; }, hit = i => dn(i) && !this.was[i], menu = X.menu(), lx = ax(0), ly = ax(1);
    if (!this.on && (lx || ly || ax(2) || ax(3) || p.buttons.some(b => b.pressed))) { this.on = true; document.body.classList.add('pad'); X.audio(); }
    if (menu) { if (X.stick.id === null) { X.stick.on = false; X.stick.x = X.stick.y = 0; } const x = (dn(15) ? 1 : 0) - (dn(14) ? 1 : 0) || (Math.abs(lx) > .6 ? Math.sign(lx) : 0), y = (dn(13) ? 1 : 0) - (dn(12) ? 1 : 0) || (Math.abs(ly) > .6 ? Math.sign(ly) : 0); this.nav -= dt; if (!x && !y) this.nav = 0; else if (this.nav <= 0) { this.nav = .2; this.move(y ? 0 : x, y); } if (hit(0)) { const c = document.activeElement; if (c && c.click && this.list().includes(c)) c.click(); else this.move(0, 1); } if (hit(1) || hit(9)) X.back(); if (hit(8) && X.playing()) this.key('KeyM', 1), this.key('KeyM', 0); if (hit(11) && X.playing()) X.back(); }
    else {
      if (X.stick.id === null) { const l = Math.hypot(lx, ly); if (l > .02) { X.stick.on = true; X.stick.x = lx; X.stick.y = ly; this.st = 1; } else if (this.st) { this.st = 0; X.stick.on = false; X.stick.x = X.stick.y = 0; } } const rx = ax(2), ry = ax(3); if (rx || ry) X.look(rx * Math.abs(rx) * 1500 * dt, ry * Math.abs(ry) * 900 * dt);
      for (const i in MAP) { const d = dn(+i); if (d !== !!this.was[i]) { this.key(MAP[i], d); if (+i === 6 && X.car()) this.key('Space', d); } } if (hit(2)) X.hit(1); else if (!dn(2) && this.was[2]) X.hit(0); if (hit(11)) { this.key('Tab', 1); this.key('Tab', 0); }
    }
    if (menu && !this.wm) for (const i in MAP) if (this.was[i]) this.key(MAP[i], 0); this.wm = menu; this.was = p.buttons.map((b, i) => dn(i));
  }
}
