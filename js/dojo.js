// Master Kenji's three lessons: each one ends with a new technique of hand seals.
import { SITES } from './places.js';
import { POI } from './world.js';
import { dist2 } from './util.js';

const D = 'demid', V = 'david', K = 'kenji', FROM = 7; // his lighthouse burns, he has time for pupils
export const LESSONS = [
  { k: 'jump', n: 3, t: 'Разбегись и прыгни на энергии 3 раза', gift: 'water', gn: 'Живая вода',
    hi: [[K, 'Быстрые, говорите? Быстрые падают первыми.'], [V, 'Мы приземляемся. Иногда на ноги.'], [K, 'Энергия живёт в пятках. Разбегись и оттолкнись ею от земли. Три раза. Чай потом.']],
    wait: 'Разбег, толчок, полёт. Не наоборот.',
    end: [[K, 'Неплохо. Крыши целы, ноги тоже.', 'smile'], [K, 'Теперь печати. Обезьяна, Обезьяна, Кролик. Живая вода: лечит тебя и того, кто рядом.'], [V, 'То есть меня.', 'happy']] },
  { k: 'fast', n: 2, t: 'Сложи любую технику быстрее 3 секунд, 2 раза', gift: 'earth', gn: 'Каменная стена',
    hi: [[K, 'Печати складывают не пальцами. Головой.'], [D, 'А пальцы?'], [K, 'Пальцы просто успевают за ней. Сложи любую технику быстрее трёх секунд. Два раза. Я посчитаю.']],
    wait: 'Не думай о пальцах. Уже думаешь? Ещё раз.',
    end: [[K, 'Вот теперь похоже на мастера. На очень молодого.', 'smile'], [K, 'Кролик, Бык, Обезьяна. Каменная стена: враг упрётся, а ты подумаешь.'], [V, 'Пусть он думает. А я пока поем.']] },
  { k: 'win', n: 4, t: 'Победи якудза у дома Кэндзи', gift: 'lightning', gn: 'Цепная молния',
    hi: [[K, 'Последний урок сам идёт сюда. Слышите?'], [V, 'Это же якудза. Четверо!', 'shock'], [K, 'Вот и экзамен. Фонарь мой не разбейте.']],
    wait: 'Экзамен ещё идёт. Я смотрю.',
    end: [[K, 'Фонарь цел. Вы тоже. Значит, научил.', 'smile'], [K, 'Обезьяна, Кролик, Обезьяна. Цепная молния. Она прыгает с врага на врага. Мне её показал учитель, когда я был младше вас.'], [D, 'Спасибо, мастер.', 'smile'], [K, 'Теперь чай.']] }];
const SITE = { n: 'Уроки Кэндзи', x: 9e5, z: 9e5, ic: '🥋', c: '#3a6a94', k: 'place' };
export class Dojo {
  constructor(X) { this.X = X; this.fg = 0; if (!SITES.includes(SITE)) SITES.push(SITE); }
  get o() { return this.X.who().G.more?.dojo || { i: 0, s: 0, c: 0 }; }
  set(v) { const { X } = this; X.more.d.dojo = { ...this.o, ...v }; X.sync(); }
  get open() { const { G } = this.X.who(); return G.q >= FROM && !!LESSONS[this.o.i]; }
  near(add) {
    const { X } = this, { P, G } = X.who(), n = X.npcs()[K]; if (!n || !this.open || G.fight || X.step().k === 'talk' && X.step().at === K) return; const d = dist2(n.x, n.z, P.x, P.z); if (d > 2.8) return; const o = this.o, L = LESSONS[o.i];
    add(d - 3, o.s === 2 ? 'Показать результат: Мастер Кэндзи' : o.s ? 'Спросить про урок' : `Урок ${o.i + 1} из 3: Мастер Кэндзи`, () => { if (!X.$('#talk').hidden) return; if (o.s === 1) { X.say([[K, L.wait]]); return X.toast(L.t, 3600); } X.say(o.s ? [...L.end, ['do', () => X.act({ a: 'dojo', e: o.i })]] : [...L.hi, ['do', () => X.act({ a: 'dojo', b: o.i })]]); });
  }
  did(k) { const o = this.o; if (o.s === 1 && LESSONS[o.i]?.k === k) this.X.act({ a: 'dojo', d: k }); }
  act(m, who, back) {
    if (m.a !== 'dojo') return; const { X } = this, { G } = X.who(), o = this.o, L = LESSONS[o.i]; if (!L) return true;
    if (m.b === o.i && !o.s) { this.set({ s: 1, c: 0 }); X.more.both({ f: 'dojo', t: L.t }); }
    else if (m.d === L.k && o.s === 1) { const c = o.c + 1, end = c >= L.n; this.set({ c, s: end ? 2 : 1 }); X.more.both({ f: 'dojo', t: end ? 'Урок выполнен. Вернись к Кэндзи' : `${c} из ${L.n}`, e: end }); }
    else if (m.e === o.i && o.s === 2) { const d = X.more.d; d.jt = { ...d.jt, [L.gift]: 1 }; G.coins += 25; this.set({ i: o.i + 1, s: 0, c: 0 }); X.skill.count('master', 1, 60); X.more.both({ f: 'dojo', g: L.gn }); }
    return true;
  }
  net(m) { if (m.f !== 'dojo') return; const { X } = this; if (m.g) { X.chapter(`Новая техника: ${m.g}`); X.sfx('quest'); } else { X.toast(m.t, m.e ? 4200 : 3400); X.sfx(m.e ? 'quest' : 'light', .7); } return true; }
  update() {
    const { X } = this, { P, G } = X.who(); if (!P) return; const on = this.open, o = this.o; SITE.x = on ? POI[K].x : 9e5; SITE.z = on ? POI[K].z : 9e5; if (!X.host() || !on || o.s !== 1 || LESSONS[o.i].k !== 'win') { this.fg = 0; return; }
    const d = dist2(POI[K].x, POI[K].z, P.x, P.z), L = G.en.filter(e => e.th && e.st !== 'die');
    if (this.fg) { if (!L.length) { this.fg = 0; if (P.hp > 0 && !P.down) { this.set({ c: 3 }); this.did('win'); } } else if (d > 85) { for (const e of L) e.gone = 1; this.fg = 0; } return; }
    if (d > 18 || G.fight || X.busy() || X.more.crew.raid || P.home || P.down) return; this.fg = 1; ['thug', 'thugK', 'thug', 'thugB'].forEach((k, i) => { const a = 2.4 + i * .5, e = X.spawn(k, POI[K].x + Math.sin(a) * 9, POI[K].z + Math.cos(a) * 9); e.day = 1; e.th = 1; }); X.sfx('radio');
  }
  reset() { this.fg = 0; }
}
