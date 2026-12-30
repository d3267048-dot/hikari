// Four neighbours with a trouble of their own. You help, they ask for advice, and the street keeps the answer.
import * as THREE from 'three';
import { bunch } from './more.js';
import { solid, groundAt, POI } from './world.js';
import { SITES } from './places.js';
import { NAME, COLOR, IDLE } from './story.js';
import { dist2 } from './util.js';

const D = 'demid', V = 'david', FROM = 4; // the first night is over
export const LOOKS = { tetsuo: 'ped9', ayaka: 'ped10', jiro: 'ped13', ryo: 'ped6' };
Object.assign(NAME, { tetsuo: 'Дед Тэцуо', ayaka: 'Аяка', jiro: 'Дзиро', ryo: 'Рё' }); Object.assign(COLOR, { tetsuo: '#5c7450', ayaka: '#8a5ac0', jiro: '#d9822b', ryo: '#c8442e' });
// at: where they stand and look; job: what they need first; pick: two answers; lines after each; new: what the heroes say when they see the result; gift: once a day
export const TALES = {
  tetsuo: { n: 'Участок деда Тэцуо', at: [-101, 239, -1.4], job: { k: 'bring', need: { water: 3, cloth: 2 }, t: 'Нужно: 3 воды и 2 ткани' },
    hi: [['tetsuo', 'Молодые люди. Вы копать умеете?'], [V, 'Мы умеем падать с крыш.'], ['tetsuo', 'Сойдёт. Этот клочок земли достался мне от жены. Миё всё хотела, чтобы тут что-то было. А я двадцать лет решаю что.', 'sad'], [D, 'Чем помочь?'], ['tetsuo', 'Принесите три воды и две ткани. Земля сухая, а ростки мёрзнут по ночам. А я пока подумаю. Ещё немного.']],
    wait: ['Три воды и две ткани. Я не тороплю. Я двадцать лет не тороплюсь.'],
    ask: [['tetsuo', 'Вода, ткань. Хорошо. Теперь скажите честно. Посадить сакуру, как она любила? Или отдать место детям? Они вечно играют у дороги.']],
    pick: [['Посади сакуру для Миё', 'Здесь вырастет большое дерево'], ['Отдай место детям', 'Здесь будет площадка']],
    a: [['tetsuo', 'Сакуру. Она вырастет быстро, я попрошу.'], [V, 'Так это не работает.'], ['tetsuo', 'Мальчик, тут по ночам тени ходят. И ты мне про «не работает»?']],
    b: [['tetsuo', 'Детям. Миё бы засмеялась. Она сама на качели залезала, в шестьдесят.', 'smile'], [D, 'Поможем, если надо.'], ['tetsuo', 'Приходите завтра. Плотник мне должен с прошлой осени.']],
    new: { a: [[V, 'Вчера здесь была пустая земля.', 'shock'], [D, 'А сегодня сакура. Не спрашивай.']], b: [[V, 'Смотри, качели! Можно мне?', 'happy'], [D, 'Там очередь. Из пятилетних.']] },
    idle: { a: ['Сядь рядом. Тут хорошо молчится.', 'Она бы сказала, что ветки кривые. И улыбнулась.'], b: ['Шумят. Третий день не могу поспать днём. Прекрасно.', 'Один назвал меня дедом. Я ему мяч починил.'] },
    gift: { a: ['Посидеть под сакурой', { heal: 1 }, 'Тишина. Здоровье и силы полные'], b: ['Взять угощение у детей', { food: 2 }, 'Дети поделились: два онигири'] } },
  ayaka: { n: 'Стена Аяки', at: [-29.2, -293.9, -2], job: { k: 'find', pts: [[-57, -316], [-10, -328], [-27, -256]], m: 'pailF', l: 'Взять краску', t: 'Найди три банки краски в квартале' },
    hi: [['ayaka', 'Тс-с! Вы меня не видели.'], [V, 'Поздно. Видели.'], ['ayaka', 'Тогда помогайте. Эта стена пустая уже десять лет. А у меня в голове целая картина!', 'happy'], [D, 'Хозяин стены знает?'], ['ayaka', 'Хозяин стены мой дедушка. Он сказал: ну попробуй. Но банки с краской укатились. Три штуки, где-то в квартале.']],
    wait: ['Три банки. Одна красная. Без красной ничего не выйдет!'],
    ask: [['ayaka', 'Все три! Даже красная. Осталось решить, что рисовать. Лису, которая бережёт город? Или вас двоих? Про вас уже весь рынок говорит.']],
    pick: [['Рисуй лису', 'Хранительница города на всю стену'], ['Рисуй нас', 'Демид и Давид на всю стену']],
    a: [['ayaka', 'Лиса. С девятью хвостами. На хвосты уйдёт вся ночь.', 'happy'], [V, 'А можно ей очки?'], ['ayaka', 'Нет.', 'angry']],
    b: [[V, 'Нас! Меня повыше.', 'happy'], [D, 'Давид.', 'doubt'], ['ayaka', 'Сделаю одинаковых. Чтобы не дрались.']],
    new: { a: [[D, 'Она и правда нарисовала девять хвостов.', 'smile'], [V, 'Я пересчитал. Девять.']], b: [[V, 'Это же мы! Во всю стену!', 'happy'], [D, 'Нос у меня не такой.', 'doubt'], [V, 'Такой.']] },
    idle: { a: ['Ночью она как будто смотрит на прохожих. Хорошо смотрит.', 'Дедушка сказал: сойдёт. Это у него высшая похвала.'], b: ['Туристы спрашивают, кто это. Я говорю: соседи.', 'Дедушка сказал: сойдёт. Это у него высшая похвала.'] },
    gift: { a: ['Коснуться лисы', { heal: 1, coins: 8 }, 'Краска тёплая. Здоровье полное, +8 монет'], b: ['Дать автограф', { coins: 20 }, 'Прохожие узнали вас: +20 монет'] } },
  jiro: { n: 'Мечта Дзиро', at: [0, -89, .5], job: { k: 'fight', t: 'Прогони якудза, которые пришли за Дзиро' },
    hi: [['jiro', 'Осторожно, тут сейчас будут бить. Меня.', 'shock'], [D, 'За что?'], ['jiro', 'Хотел открыть лавку с жареной лапшой. Занял у якудза на сковородку. Сковородка хорошая. Проценты плохие.', 'sad'], [V, 'Вон те ребята, да?'], ['jiro', 'Те самые. Отойдите, я попробую извиниться ещё раз.']],
    wait: ['Они ещё здесь! Берегите сковородку!'],
    ask: [['jiro', 'Вы их всех? Из-за сковородки?', 'shock'], [V, 'Сковородка же хорошая.'], ['jiro', 'Тогда спрошу ещё одно. Мама зовёт домой, в деревню. А я хочу остаться и жарить лапшу. Что бы вы сделали?']],
    pick: [['Открывай лавку', 'На площади будет лавка с лапшой'], ['Поезжай к маме', 'Дзиро уедет и пришлёт посылку']],
    a: [['jiro', 'Остаюсь! Вам порция каждый день, бесплатно. До конца жизни. Моей.', 'happy'], [V, 'Записываю.']],
    b: [['jiro', 'Да. Лапша подождёт, мама нет. Я пришлю вам посылку. Она печёт лучше, чем я жарю.', 'smile'], [D, 'Хорошей дороги.']],
    new: { a: [[V, 'Чувствуешь? Жареная лапша. Это наша лапша!', 'happy'], [D, 'И сковородка на месте.']], b: [[D, 'Посылка. От мамы Дзиро.', 'smile'], [V, 'Открывай быстрее.']] },
    idle: { a: ['Очередь с утра! Сковородка окупилась за три дня.', 'Мама приезжала. Сказала, что пересолил. И съела две порции.'], b: ['Лапша подождёт.'] },
    gift: { a: ['Съесть жареную лапшу', { eat: 1 }, 'Горячая! Сытость полная'], b: ['Открыть посылку', { food: 2, med: 1, water: 2 }, 'В посылке: 2 онигири, 2 воды, аптечка'] } },
  ryo: { n: 'Тайна Рё', at: [-237, 87, .7], job: { k: 'find', pts: [[-212, 53], [-265, 92], [-212, 107]], m: 'postR', l: 'Бросить кошелёк в ящик', t: 'Верни три кошелька: красные почтовые ящики рядом' },
    hi: [['ryo', 'Я ничего не брал!', 'shock'], [D, 'Мы ничего и не спросили.'], ['ryo', 'А. Ну… три кошелька. Я хотел брату на лекарство. А теперь не сплю.', 'sad'], [V, 'Верни.'], ['ryo', 'Страшно. Вдруг узнают. Может, вы? Просто бросьте в почтовые ящики хозяев. Адреса внутри.']],
    wait: ['Три ящика, красные. Только не говорите, от кого.'],
    ask: [['ryo', 'Вернули? И никто не кричал? Я думал, станет легче. Почти стало.'], [D, 'Остался один разговор. С полицейским.'], ['ryo', 'А можно без него? Я отработаю. Я умею чинить фонари, честно!']],
    pick: [['Отработай: почини фонари', 'Двор будет светиться по ночам'], ['Расскажи полиции сам', 'Здесь поставят полицейскую будку']],
    a: [['ryo', 'Всё починю! Тут по ночам темно, как в мешке. Больше не будет.', 'happy'], [V, 'Проверим. Ночью.']],
    b: [['ryo', 'Ладно. Пойдёте со мной? Хотя бы до угла.', 'sad'], [V, 'До самой двери.'], [D, 'И лекарство брату купим. По дороге.', 'smile']],
    new: { a: [[D, 'Весь двор в фонарях. Парень не соврал.', 'smile'], [V, 'Красиво. Давай постоим.']], b: [[V, 'Новая полицейская будка. И Рё с повязкой помощника.', 'shock'], [D, 'Гордый какой.', 'smile']] },
    idle: { a: ['Брат поправился. Говорит, хочет быть электриком.', 'Если какой-то погаснет, стукни по столбу. Но нежно.'], b: ['Я теперь помогаю офицеру. Он строгий, но пончики делит поровну.', 'Брат поправился. Спасибо вам.'] },
    gift: { a: ['Взять у Рё запасные детали', { scrap: 3, battery: 2 }, 'Рё отдал 3 детали и 2 батарейки'], b: ['Взять аптечку в будке', { med: 1, bomb: 1 }, 'В будке дали аптечку и световую бомбу'] } } };
export const enroll = () => { for (const k in TALES) { const t = TALES[k], [x, z, f] = t.at; POI[k] = { x, y: 0, z, f }; IDLE[k] = t.wait; t.site = { n: t.n, x: 9e5, z: 9e5, ic: '話', c: COLOR[k], k: 'place' }; SITES.push(t.site); } }; // a mark that is not needed waits far outside the map

const WALL = { x: -27.9, y: 2.33, z: -299.2, w: 9.2, h: 3.6 };
export class Folk {
  constructor(scene, X) { this.X = X; this.scene = scene; this.out = {}; this.box = {}; this.m = {}; this.men = []; this.said = {}; }
  get d() { return this.X.who().G.more?.folk || {}; }
  of(k) { return this.d[k] || { s: 0 }; }
  set(k, v) { const { X } = this; X.more.d.folk = { ...this.d, [k]: { ...this.of(k), ...v } }; X.sync(); }
  // the answer shows once you have been away, or the next day
  seen(k) { const o = this.of(k); return o.s === 3 && (o.r || this.X.who().G.day > o.day) ? o.c : null; }
  open() { const { G } = this.X.who(); return G.q >= FROM && !G.fight; }
  // ---------- E ----------
  near(add) {
    const { X } = this, { P, G } = X.who(); if (!this.open()) return; for (const k in TALES) { const t = TALES[k], o = this.of(k), n = X.npcs()[k]; if (Math.abs(t.at[0] - P.x) > 70 || Math.abs(t.at[1] - P.z) > 70) continue;
      if (o.s === 1 && t.job.k === 'find') t.job.pts.forEach(([x, z], i) => { const d = dist2(x, z, P.x, P.z); if (!(o.p || [])[i] && d < 2.3) add(d - 2, t.job.l, () => X.act({ a: 'folk', k, i }), .6); });
      const c = this.seen(k); if (c && G.looted['folk_' + k] !== G.day) { const q = this.spot(k, c), d = dist2(q[0], q[1], P.x, P.z); if (d < 3) add(d - .4, t.gift[c][0], () => X.act({ a: 'folk', k, g: 1 }), .8); }
      if (n && dist2(n.x, n.z, P.x, P.z) < 2.8) add(dist2(n.x, n.z, P.x, P.z) - 1, `Поговорить: ${NAME[k]}`, () => this.talk(k)); }
  }
  spot(k, c) { return { tetsuoa: [-107, 236.4], tetsuob: [-105, 236], ayakaa: [-29.2, -299.5], ayakab: [-29.2, -299.5], jiroa: [.2, -87.6], jirob: [0, -89], ryoa: [-237, 87], ryob: [-241.2, 86.2] }[k + c]; }
  talk(k) {
    const { X } = this, { G } = X.who(), t = TALES[k], o = this.of(k); if (!X.$('#talk').hidden) return;
    if (!o.s) return X.say([...t.hi, ['do', () => X.act({ a: 'folk', k, s: 1 })]]);
    if (o.s === 1) { if (t.job.k === 'bring' && Object.entries(t.job.need).every(([i, n]) => (G.inv[i] || 0) >= n)) return X.act({ a: 'folk', k, s: 2 }), this.choose(k); return X.say([[k, t.wait[0]]]); }
    if (o.s === 2) return this.choose(k); const l = this.seen(k) ? t.idle[o.c] : [t[o.c].filter(q => q[0] === k).at(-1)[1]]; X.say([[k, l[Math.random() * l.length | 0]]]);
  }
  choose(k) { const { X } = this, t = TALES[k]; X.say([...t.ask, ['pick', t.pick, i => { const c = 'ab'[i]; X.act({ a: 'folk', k, c }); return [...t[c], ['do', () => X.toast('Совет принят. Загляни сюда позже: город его запомнит. +30 монет', 4600)]]; }]]); }
  // ---------- on the host ----------
  act(m, who, back) {
    if (m.a !== 'folk') return; const { X } = this, { G } = X.who(), t = TALES[m.k], o = this.of(m.k); if (!t) return true;
    if (m.g) { const c = this.seen(m.k), id = 'folk_' + m.k; if (!c || G.looted[id] === G.day) return true; G.looted[id] = G.day; const [, g, msg] = t.gift[c]; for (const i in g) if (i === 'coins') G.coins += g[i]; else if (i in G.inv) G.inv[i] += g[i]; back({ s: g.coins ? 'coin' : 'loot', msg, ...(g.heal ? { eat: 'heal' } : g.eat ? { eat: 'ramen' } : {}) }); return true; }
    if (m.c) { if (o.s !== 2) return true; this.set(m.k, { s: 3, c: m.c, day: G.day }); X.skill.count('folk', 1, 40); G.coins += 30; back({ s: 'coin' }); return true; }
    if (m.i !== undefined) { if (o.s !== 1) return true; const p = [...(o.p || [0, 0, 0])]; if (p[m.i]) return true; p[m.i] = 1; const n = p.filter(Boolean).length; this.set(m.k, { p, s: n > 2 ? 2 : 1 }); back({ s: 'loot', msg: n > 2 ? `Готово. Вернись: ${NAME[m.k]} ждёт` : `${n} из 3` }); return true; }
    if (m.s === 1 && !o.s) { this.set(m.k, { s: 1 }); back({ s: 'quest', msg: t.job.t }); } else if (m.s === 2 && o.s === 1) { for (const i in t.job.need) { if ((G.inv[i] || 0) < t.job.need[i]) return true; G.inv[i] -= t.job.need[i]; } this.set(m.k, { s: 2 }); } return true;
  }
  // ---------- every frame ----------
  update(dt, dyn) {
    const { X } = this, { P, M, G } = X.who(), N = X.npcs(); if (!P || !N.tetsuo) return; const day = G.hour > 6 && G.hour < 20.5, on = G.q >= FROM; let pin = null, pd = 95;
    if (on && !G.folkT && !X.busy() && !G.fight && G.hour > 7) { G.folkT = 1; if (!Object.keys(this.d).length) X.toast('Жителям нужен совет. Ищи на карте знак 話', 5200); }
    for (const k in TALES) {
      const t = TALES[k], o = this.of(k), c = this.seen(k), n = N[k], [x, z, f] = t.at, d = dist2(x, z, P.x, P.z), gone = k === 'jiro' && c === 'b', here = on && !gone && (day || t.job.k === 'fight' && o.s === 1 || c && k !== 'tetsuo'); t.site.x = on && (o.s < 3 || c) ? x : 9e5; t.site.z = on && (o.s < 3 || c) ? z : 9e5;
      const hk = here ? c || '-' : ''; if (n.on !== hk) { n.on = hk; const q = here ? this.stand(k, c, x, z, f) : [9e3, 9e3, 0]; const y = here ? groundAt(q[0], q[1], 1.5) : 0; Object.assign(POI[k], { x: q[0], z: q[1], y, f: q[2] }); Object.assign(n, { x: q[0], z: q[1], y, r: q[2], f: q[2], fly: null }); n.a.g.position.set(n.x, y, n.z); n.a.g.visible = false; }
      if (X.host() && o.s === 3 && !o.r && (!P.home && d > 60 && !(M && !M.ai && dist2(x, z, M.x, M.z) < 60))) this.set(k, { r: 1 });
      if (this.out[k]?.c !== (c || '')) this.build(k, c || ''); if (d < 100) this.live(k, c, dt, dyn);
      if (c && d < 24 && !this.said[k] && !X.busy() && !G.fight && P.car < 0 && !P.air) { this.said[k] = 1; const s = X.store.get(X.key('folkS')) || {}; if (!s[k + c]) { s[k + c] = 1; X.store.set(X.key('folkS'), s); X.say(t.new[c]); X.sfx('quest'); } }
      if (o.s === 1 && t.job.k === 'find') { this.cans(k, t, o, dyn); t.job.pts.forEach(([a, b], i) => { const e = dist2(a, b, P.x, P.z); if (!(o.p || [])[i] && e < pd) { pd = e; pin = [a, 1.4, b]; } }); } else if (this.m[k]) this.m[k].visible = false;
      if (o.s === 2 && d < pd) { pd = d; pin = [n.x, n.y + 2.2, n.z]; } if (o.s === 1 && t.job.k === 'fight' && X.host()) this.brawl(k, x, z, d);
    } this.pin(on && !G.fight && !X.gigs()?.busy ? pin : null, pd);
  }
  stand(k, c, x, z, f) { return c && k === 'tetsuo' ? [-104.2, 238.6, -2.3] : c === 'a' && k === 'jiro' ? [.2, -90.15, 0] : c === 'b' && k === 'ryo' ? [-238.6, 87.6, .6] : [x, z, f]; }
  brawl(k, x, z, d) { const { X } = this, { G, P } = X.who(); if (this.fg) { if (G.en.some(e => e.th && e.st !== 'die')) { if (d > 85) { for (const e of G.en) if (e.th) e.gone = 1; this.fg = 0; } return; } this.fg = 0; if (P.hp > 0 && !P.down) { this.set(k, { s: 2 }); X.sfx('gong', .4); X.toast(`${NAME[k]} в безопасности. Поговори с ним`, 4200); } return; }
    if (d > 16 || G.fight || X.busy() || X.more.crew.raid || P.home) return; this.fg = 1; ['thug', 'thugK', 'thug', 'thugB'].forEach((e, i) => { const a = 2.2 + i * .55, q = X.spawn(e, x + Math.sin(a) * 9, z + Math.cos(a) * 9); q.day = 1; q.th = 1; }); X.sfx('radio'); X.toast('Якудза пришли за долгом!', 3000); }
  cans(k, t, o, dyn) { const g = this.m[k] ??= (() => { const g = new THREE.Group(); t.job.pts.forEach(([x, z], i) => { const q = bunch([[t.job.m, x, groundAt(x, z, 1), z, i * 2, t.job.m === 'pailF' ? 1.3 : 1, k === 'ayaka' ? [[1.6, .3, .25], [1.5, 1.1, .3], [.4, .7, 1.5]][i] : [1, 1, 1]]]); g.add(q); }); this.scene.add(g); return g; })(); g.visible = true; t.job.pts.forEach(([x, z], i) => { const done = (o.p || [])[i]; g.children[i].visible = !(done && t.job.m === 'pailF'); if (!done) { const s = .5 + Math.sin(this.X.who().G.t * 3 + i) * .15; dyn.add(x, .9, z, .9, .62, .2, s * 1.5, 0); dyn.add(x, .19, z, .9, .62, .2, 2, 1); } }); }
  pin(p, d) { const { X } = this, e = this.el ??= (() => { const e = X.EL('<i></i><span></span>', 'pinm'); e.style.setProperty('--c', '#ffb82e'); e.hidden = true; X.$('#hud').append(e); return e; })(); if (!p || d < 3 || X.who().P.home) { e.hidden = true; return; } const q = X.project(...p), x = q.f ? q.x : innerWidth - q.x, y = q.f ? q.y : innerHeight * .8; e.hidden = false; e.style.transform = `translate(${Math.max(50, Math.min(innerWidth - 50, x)) | 0}px,${Math.max(X.touch ? 212 : 120, Math.min(innerHeight - 130, y)) | 0}px) translate(-50%,-100%)`; const t = `${Math.round(d)} м`; if (e.s !== t) e.lastChild.textContent = e.s = t; }
  // ---------- what the street keeps ----------
  build(k, c) {
    const old = this.out[k]; if (old?.g) { this.scene.remove(old.g); old.g.traverse(o => o.geometry && o.userData.own && o.geometry.dispose()); } for (const s of old?.box || []) { s.y0 = -9; s.y1 = -9; } this.men.forEach(q => { if (q.k === k) q.a.g.visible = false; }); const o = this.out[k] = { c, g: null, box: [] }, { X } = this, gy = groundAt(TALES[k].at[0], TALES[k].at[1], 1), y = () => gy, B = (x, z, w, d, h) => o.box.push(solid(x, z, w, d, h, y(x, z)));
    const tr = X.world().grove.list.find(q => q.id === 'folk'); if (k === 'tetsuo' && tr) { tr.dead = c === 'a' ? 0 : 1; for (const s of tr.hull || []) { s.y0 = tr.dead ? -10 : tr.y; s.y1 = tr.dead ? -9 : tr.y + 5; } } if (!c) return; let L = [];
    if (k + c === 'tetsuoa') { L = [['benchA', -107, 236.2, .1], ['andonA', -108.6, 236.2, 0], ['andonA', -105.4, 236.2, 0], ['ringA', 0, 0]].slice(0, 3); B(-107, 236.2, 1.8, .6, .5); }
    if (k + c === 'tetsuob') { L = [['slideA', -110, 235.4, .4], ['swingA', -109.6, 229, 0], ['sandA', -105.6, 232.4, 0], ['seesaw', -105.8, 228.6, .5], ['ballA', -108.4, 235, 0], ['benchA', -103.6, 234.6, -1.57]]; B(-103.6, 234.6, .6, 1.8, .5); B(-110, 235.4, 1, 1.8, 1.4); }
    if (k + c === 'jiroa') { L = [['kiosk', .2, -89.2, 0, 1.04], ['andonA', -1.9, -87.9, 0, 1.3], ['andonA', 2.3, -87.9, 0, 1.3], ['stoolA', -.8, -86.7, 0], ['stoolA', .2, -86.4, 0], ['stoolA', 1.2, -86.7, 0], ['sacksA', 2.6, -90, 1], ['beerCr', 2.2, -90.6, .4], ['umbR', 4.6, -86.6, 0], ['teaLow', 4.6, -86.2, 0], ['chimA', -1.9, -90.2, 0]]; B(.2, -89.2, 3, 1.4, 1.1); }
    if (k + c === 'jirob') L = [['boxesA', 0, -89.4, .3], ['basketV', .9, -89.1, 0]];
    if (k + c === 'ryoa') { o.l = []; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = -237 + Math.sin(a) * 8.5, z = 87 + Math.cos(a) * 7; if (Math.abs(groundAt(x, z, 1.2) - gy) < .2) { L.push(['andonA', x, z, a, 1.25]); o.l.push([x, z]); } } }
    if (k + c === 'ryob') { L = [['boothA', -241.2, 88, 0], ['coneA', -239.4, 89, 0], ['barrA', -238.6, 90, .4]]; B(-241.2, 88, 1.6, 1.6, 2.4); }
    const g = o.g = L.length ? bunch(L.map(([n, x, z, r = 0, s = 1]) => [n, x, y(x, z), z, r, s])) : new THREE.Group(); if (k === 'ayaka') { const m = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, WALL.h).rotateY(-Math.PI / 2), X.flat(mural(c), [1, 1, 1], { dry: 1, glow: .1 })); m.userData.own = 1; m.position.set(WALL.x, WALL.y, WALL.z); g.add(m); }
    this.scene.add(g);
  }
  man(i, k, kind, x, z, r, o, dt) { const b = this.men[i] ??= { a: new this.X.Actor(kind), k }; if (!b.a.g.parent) this.scene.add(b.a.g); b.a.g.visible = true; b.a.g.position.set(x, groundAt(x, z, 1.2), z); b.a.g.rotation.set(0, r, 0); b.a.detail(dist2(x, z, this.X.who().P.x, this.X.who().P.z)); b.a.animate(dt, o); }
  live(k, c, dt, dyn) {
    const { G } = this.X.who(), t = G.t, day = G.hour > 7 && G.hour < 20; if (!c) return; const o = this.out[k], dark = G.hour < 6 || G.hour > 18 ? 1 : .15;
    if (k + c === 'tetsuob') for (let i = 0; i < 3; i++) if (day) { const a = t * (.55 + i * .06) + i * 2.1, x = -108.6 + Math.sin(a) * 1.8, z = 232.4 + Math.cos(a) * 1.3; this.man(i, k, i === 1 ? 'ped11' : 'ped5', x, z, a + 1.57, { spd: 2.6 }, dt); } else if (this.men[i]) this.men[i].a.g.visible = false;
    if (k + c === 'ryob') this.man(3, k, 'ped0', -240, 85.6, .3 + Math.sin(t * .3) * .5, { spd: 0 }, dt);
    const L = k + c === 'jiroa' ? [[-1.9, -87.9], [2.3, -87.9]] : k + c === 'tetsuoa' ? [[-108.6, 236.2], [-105.4, 236.2]] : o.l || []; for (const [x, z] of L) { dyn.add(x, .75, z, 1.5 * dark, .75 * dark, .3 * dark, 1.1, 0); dyn.add(x, .19, z, 1 * dark, .5 * dark, .2 * dark, 4.6, 1); }
    if (k + c === 'jiroa') { for (let i = 0; i < 3; i++) { const q = (t * .6 + i / 3) % 1; dyn.add(.2 + Math.sin(i * 3 + t) * .12, 1.2 + q * 1.3, -89.1, .16 * (1 - q), .15 * (1 - q), .14 * (1 - q), .5 + q, 0); } dyn.add(.2, .19, -87.6, 1 * dark, .6 * dark, .25 * dark, 6, 1); }
    if (k + c === 'ryob') { const b = Math.sin(t * 3) > 0 ? 1 : .35; dyn.add(-241.2, 2.75, 88, 1.6 * b, .12 * b, .1 * b, .9, 0); }
  }
  reset() { this.fg = 0; this.said = {}; if (this.X.who().G) this.X.who().G.folkT = 0; }
}
// ---------- the painting on the wall ----------
function mural(c) {
  const e = document.createElement('canvas'), W = e.width = 1280, H = e.height = 504, g = e.getContext('2d'), ink = '#1c1430', R = (a => () => (a = a * 16807 % 2147483647) / 2147483647)(41), poly = (f, p, s) => { g.beginPath(); p.forEach((q, i) => q.length === 2 ? i ? g.lineTo(...q) : g.moveTo(...q) : g.bezierCurveTo(...q)); g.closePath(); g.fillStyle = f; g.fill(); if (s) { g.lineWidth = s; g.strokeStyle = ink; g.lineJoin = 'round'; g.stroke(); } };
  const s = g.createLinearGradient(0, 0, 0, H); if (c === 'a') { s.addColorStop(0, '#173a6e'); s.addColorStop(1, '#2f8f9a'); } else { s.addColorStop(0, '#f7c94e'); s.addColorStop(1, '#ee7a34'); } g.fillStyle = s; g.fillRect(0, 0, W, H);
  g.fillStyle = c === 'a' ? '#f6e7b4' : '#d8322a'; g.beginPath(); g.arc(640, c === 'a' ? 210 : 262, c === 'a' ? 176 : 214, 0, 7); g.fill();
  if (c === 'b') { g.save(); g.globalAlpha = .28; g.fillStyle = '#fff2b0'; for (let i = 0; i < 20; i += 2) { g.beginPath(); g.moveTo(640, 262); g.arc(640, 262, 900, i / 20 * 6.283, (i + 1) / 20 * 6.283); g.fill(); } g.restore(); g.fillStyle = '#d8322a'; g.beginPath(); g.arc(640, 262, 204, 0, 7); g.fill(); }
  for (let j = 0; j < 3; j++) for (let i = -1; i < 15; i++) { const x = i * 96 + (j % 2) * 48, y = 452 + j * 30; for (const [r, f] of [[60, ink], [55, c === 'a' ? '#1f5fa0' : '#7a1f3a'], [40, '#f4efe0'], [32, c === 'a' ? '#2f86c0' : '#b03040'], [17, '#f4efe0']]) { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fill(); } }
  if (c === 'a') { // nine tails, then the fox that sits in front of them
    for (let i = 0; i < 9; i++) { const a = -1.32 + i * .33, l = 262 + (i % 2) * 34, x = 640 + Math.sin(a) * l, y = 392 - Math.cos(a) * l * .98, u = Math.cos(a), v = Math.sin(a), T = (k, w, f, q) => { const X = 640 + (x - 640) * k, Y = 400 + (y - 400) * k; poly(f, [[640, 410], [640 + (X - 640) * .3 - u * w, 400 + (Y - 400) * .3 - v * w, X - u * w * 1.5, Y - v * w * 1.5 + 30, X, Y], [X + u * w * 1.5, Y + v * w * 1.5 + 30, 640 + (X - 640) * .3 + u * w, 400 + (Y - 400) * .3 + v * w, 640, 410]], q); }; T(1, 40, i % 2 ? '#e8662a' : '#f0812f', 7); g.save(); g.beginPath(); g.arc(x, y, 74, 0, 7); g.clip(); T(1, 39, '#fff4e2', 0); g.restore(); }
    poly('#f0812f', [[560, 440], [540, 350, 590, 270, 640, 262], [690, 270, 740, 350, 720, 440]], 8); poly('#fff4e2', [[612, 440], [600, 370, 620, 330, 640, 326], [660, 330, 680, 370, 668, 440]]);
    poly('#f0812f', [[640, 318], [600, 300, 572, 262, 566, 214], [548, 118], [606, 162], [640, 156], [674, 162], [732, 118], [714, 214], [708, 262, 680, 300, 640, 318]], 8); for (const m of [-1, 1]) { const x = q => 640 + q * m; poly('#5a1f2e', [[x(80), 140], [x(70), 186], [x(48), 172]]); poly('#fff4e2', [[x(4), 312], [x(34), 298, x(60), 262, x(66), 224], [x(40), 232, x(16), 252, x(4), 282]]); g.save(); g.lineWidth = 9; g.strokeStyle = ink; g.lineCap = 'round'; g.beginPath(); g.moveTo(x(20), 232); g.quadraticCurveTo(x(34), 214, x(56), 214); g.stroke(); g.restore(); poly('#d8322a', [[x(6), 170], [x(12), 196], [x(2), 206]]); } g.fillStyle = ink; g.beginPath(); g.ellipse(640, 300, 11, 8, 0, 0, 7); g.fill();
  } else for (const m of [-1, 1]) { // two friends back to back
    const x = q => 640 + q * m, coat = m < 0 ? '#23366a' : '#b02a30', trim = m < 0 ? '#f2efe6' : '#2a1c2c';
    poly(m < 0 ? '#8a6a42' : '#2c2a3a', [[x(14), 470], [x(20), 344], [x(108), 344], [x(150), 470], [x(98), 470], [x(74), 398], [x(64), 470]], 8); poly(coat, [[x(6), 356], [x(4), 250], [x(14), 214, x(50), 204, x(74), 208], [x(116), 214, x(124), 262, x(116), 356]], 8); poly(trim, [[x(6), 332], [x(116), 332], [x(116), 350], [x(6), 350]]);
    poly(coat, [[x(88), 224], [x(150), 236], [x(196), 200], [x(214), 222], [x(156), 276], [x(92), 268]], 8); poly('#f0bf98', [[x(196), 200], [x(206), 176, x(236), 180, x(236), 204], [x(236), 220, x(222), 228, x(212), 224]], 7);
    poly('#f0bf98', [[x(30), 206], [x(22), 172, x(26), 130, x(66), 126], [x(104), 126, x(112), 160, x(106), 184], [x(98), 206, x(70), 214, x(30), 206]], 8); poly('#1a1624', [[x(14), 196], [x(4), 168], [x(-6), 128], [x(22), 126], [x(18), 86], [x(52), 98], [x(74), 62], [x(88), 98], [x(124), 84], [x(114), 118], [x(136), 134], [x(106), 146], [x(98), 128], [x(84), 152], [x(70), 132], [x(52), 156], [x(42), 146], [x(34), 200]], 6);
    g.lineWidth = 8; g.strokeStyle = ink; g.lineCap = 'round'; g.beginPath(); g.moveTo(x(70), 164); g.lineTo(x(96), 160); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(x(78), 190); g.quadraticCurveTo(x(88), 194, x(96), 186); g.stroke();
  }
  for (let i = 0; i < 46; i++) { const x = R() * W, y = R() * H * .8, r = 5 + R() * 8, a = R() * 6; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = R() < .5 ? '#ffd0dc' : '#f59ab4'; g.beginPath(); g.ellipse(0, 0, r, r * .55, 0, 0, 7); g.fill(); g.restore(); }
  g.globalAlpha = .10; for (let i = 0; i < 900; i++) { g.fillStyle = R() < .5 ? '#fff' : '#3a2a20'; g.fillRect(R() * W, R() * H, 2 + R() * 9, 1 + R() * 3); } g.globalAlpha = 1; g.strokeStyle = '#f4efe0'; g.lineWidth = 12; g.strokeRect(6, 6, W - 12, H - 12);
  const t = new THREE.CanvasTexture(e); t.anisotropy = 4; return t;
}
