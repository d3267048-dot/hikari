// Short words and gestures for two: a small panel, no typing. B on the keyboard, a button on the phone, the left stick on a gamepad.
import { dist2 } from './util.js';

// key, words on the button, what is said, gesture (seconds)
export const WORDS = [['here', 'Сюда!', 'Сюда! Быстрее!', 'wave', 1.8], ['help', 'Помоги!', 'Помоги! Их много!', 'wave', 1.8], ['wait', 'Жди здесь', 'Жди здесь.', 'stop', 1.4], ['gang', 'Банда, сюда!', 'Банда, ко мне!', 'point', 1.4], ['thx', 'Спасибо', 'Спасибо, брат.', 'bow', 1.8], ['cool', 'Круто!', 'Вот это было круто!', 'fist', 1.6], ['dance', 'Танец', '', 'dance', 7], ['hi', 'Помахать', 'Привет!', 'wave', 2.2], ['laugh', 'Смех', 'Ха-ха-ха!', 'laugh', 2], ['beast', 'Зверь, ко мне', '', 'whistle', 1.2]];
const ANSWER = { here: ['Бегу!', 'Уже тут.'], help: ['Держись!', 'Прикрываю!'], wait: ['Ладно, жду.', 'Только недолго.'], thx: ['Да не за что.', 'С тебя рамен.'], cool: ['А то!', 'Ещё бы!'], dance: ['Ты серьёзно?', 'Ну держись, сейчас покажу!'], hi: ['Мы же вместе идём…', 'Ага, привет.'], laugh: ['Что смешного?', 'Ха! Ладно, смешно.'] };
export class Emotes {
  constructor(X) {
    this.X = X; const e = this.el = X.EL('', ''); e.id = 'wheel'; e.hidden = true; e.setAttribute('role', 'toolbar'); e.setAttribute('aria-label', 'Фразы и жесты'); WORDS.forEach((w, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<kbd>${(i + 1) % 10}</kbd><span>${w[1]}</span>`; b.addEventListener('pointerdown', q => { q.preventDefault(); q.stopPropagation(); this.pick(i); }); b.onclick = q => { if (q.detail === 0) this.pick(i); }; e.append(b); }); document.body.append(e); this.cd = 0;
  }
  get open() { return !this.el.hidden; }
  toggle(v = this.el.hidden) { const { G, P } = this.X.who(); if (v && (!G.on || P.down)) return; this.el.hidden = !v; this.t = 5; if (v) this.X.sfx('ui'); }
  key(c) { if (c === 'KeyB' || c === 'KeyT' && !this.X.who().G.fight && document.body.classList.contains('pad')) { this.toggle(); return true; } if (!this.open) return false; const m = /^Digit(\d)$/.exec(c); if (m) { this.pick((+m[1] + 9) % 10); return true; } return false; }
  pick(i) {
    const { X } = this, { P, M, G } = X.who(), w = WORDS[i]; this.toggle(false); if (!w || this.cd > G.t || P.down) return; this.cd = G.t + 1; if (w[0] === 'beast') { X.more.mount.call(); } if (w[0] === 'gang') X.more.crew.summon(); this.show(P, i); X.more.tell({ f: 'em', i });
    if (M?.ai && !M.down && dist2(M.x, M.z, P.x, P.z) < 40) { if (w[0] === 'wait') M.stay = { x: M.x, z: M.z }; else if (w[0] === 'here' || w[0] === 'help') M.stay = null; if (w[0] === 'help' && !(this.aid > G.t) && P.hp < X.hp() * .7) { this.aid = G.t + 90; setTimeout(() => { P.hp = Math.min(X.hp(), P.hp + 35); X.pop(P.x, P.y + 2, P.z, '+35 здоровья', '#7ed957', 1); X.sfx('light'); }, 1300); } const L = ANSWER[w[0]]; if (L) setTimeout(() => { if (!G.on || M.down || !M.ai) return; const s = L[Math.random() * L.length | 0]; X.pop(M.x, M.y + 2.1, M.z, s, '#fff6ea', .85); X.speak?.(M.kind, s); if (w[0] === 'dance' && s !== L[0] || w[0] === 'laugh' && s !== L[0] || w[0] === 'hi') M.em = { k: w[3], t: G.t + w[4] }; }, 900); }
  }
  show(f, i) { const { X } = this, { G } = X.who(), w = WORDS[i]; if (!w || !f) return; f.em = { k: w[3], t: G.t + w[4] }; if (w[2]) { X.pop(f.x, f.y + 2.15, f.z, w[2], f.kind === 'demid' ? '#8fd8ff' : '#ff9a8a', 1); X.speak?.(f.kind, w[2]); } if (w[0] === 'beast') X.sfx('yip'); }
  net(m) { if (m.f !== 'em') return; this.show(this.X.who().M, m.i); return true; }
  update(dt) { if (this.open && (this.t -= dt) < 0) this.toggle(false); const { P, M, G } = this.X.who(); for (const f of [P, M]) if (f?.em && (f.em.t < G.t || f.spd > 1.2 || f.act || f.air || f.swim)) f.em = null; }
  reset() { this.toggle(false); }
}
// poses; t: seconds the body lives, S(bone, x, y, z), returns how low the hips are
export function gesture(k, tm, S) {
  const s = Math.sin, c = Math.cos; if (k === 'dance') { const b = tm * 7.2, h = Math.floor(tm / 1.75) % 4, w = s(b); if (h === 0) { S(5, -2.7 + w * .25, 0, -.35); S(6, -.5 - Math.max(0, w) * .5); S(3, -.35, 0, .5 + w * .2); S(4, -1.3); } else if (h === 1) { S(3, -1.45, .5 * w, .25); S(4, -1.35); S(5, -1.45, .5 * w, -.25); S(6, -1.35); } else if (h === 2) { S(3, -2.7 - w * .2, 0, .55); S(4, -.35); S(5, -2.7 + w * .2, 0, -.55); S(6, -.35); } else { S(3, -.5 + w * .7, 0, .35); S(4, -1.5); S(5, -.5 - w * .7, 0, -.35); S(6, -1.5); } S(0, .04, s(b * .5) * .35, w * .10); S(1, .10, -s(b * .5) * .30, -w * .12); S(2, -.05 + Math.abs(w) * .12, s(b * .5) * .3, w * .1); const l = Math.max(0, w), r = Math.max(0, -w); S(7, -.35 - l * .55, .1, .08); S(8, .55 + l * .7); S(9, -.2); S(10, -.35 - r * .55, -.1, -.08); S(11, .55 + r * .7); S(12, -.2); return -.06 - Math.abs(c(b)) * .05; }
  if (k === 'wave') { S(5, -2.75, 0, -.25 + s(tm * 9) * .28); S(6, -.35, 0, s(tm * 9) * .3); S(2, -.1, .1, .08); return 0; } if (k === 'stop') { S(5, -1.5, 0, -.05); S(6, -.12); S(2, -.05); return 0; } if (k === 'point') { S(5, -1.55, .15, -.1); S(6, -.05); S(1, .02, -.18); return 0; }
  if (k === 'bow') { const q = Math.min(1, Math.abs(s(tm * 1.7)) * 1.4); S(0, .12 * q); S(1, .85 * q); S(2, .25 * q); S(3, -.1, 0, .06); S(5, -.1, 0, -.06); S(4, -.1); S(6, -.1); return 0; } if (k === 'fist') { const q = s(tm * 8) * .2; S(5, -2.6 + q, 0, -.2); S(6, -1.0 - q); S(3, -.3, 0, .5); S(4, -1.6); return -.03; }
  if (k === 'astride') { S(0, -.02); S(1, .16 + s(tm * 2) * .015); S(2, -.12); S(7, -1.05, .1, .62); S(8, 1.05); S(9, .1); S(10, -1.05, -.1, -.62); S(11, 1.05); S(12, .1); S(3, -.85, 0, -.02); S(4, -.45); S(5, -.85, 0, .02); S(6, -.45); return -.86; }
  if (k === 'laugh') { const q = s(tm * 15) * .06; S(1, .30 + q); S(2, .10 - q * 2); S(3, -.75, 0, -.1); S(4, -1.5); S(5, -.75, 0, .1); S(6, -1.5); return -.03 + q * .3; } if (k === 'whistle') { S(5, -1.75, 0, .32); S(6, -2.0); S(2, -.12); return 0; } return 0;
}
