// What the hero himself learns: experience, three branches of skills, a count of deeds and the titles they earn.
export const BRANCH = [
  ['Ярость', '#e2483a', [['combo', 'Серия', 'Удары подряд всё сильнее: до +25% к урону'], ['kick', 'Тяжёлая нога', 'Последний удар серии на 30% сильнее'], ['finish', 'Второе дыхание', 'Каждая побеждённая тень возвращает 6 здоровья'], ['crit', 'Слабое место', 'Каждый шестой удар наносит двойной урон']]],
  ['Тень', '#7a5ae0', [['energy', 'Поток Рэйко', 'Энергия копится на 30% быстрее'], ['air', 'Лёгкие ноги', 'Прыжок заметно выше'], ['quiet', 'Тихий шаг', 'Полиция теряет твой след вдвое быстрее'], ['dodge', 'Уклонение', 'После кувырка полсекунды тебя не ранить']]],
  ['Город', '#2f8a7a', [['drive', 'Гонщик', 'Твоя машина мнётся почти вдвое меньше'], ['thief', 'Глаз вора', 'За банду дают вдвое больше монет'], ['fine', 'Связи', 'Штраф полиции вдвое меньше'], ['heal', 'Закалка', 'Вне боя здоровье медленно возвращается само']]]];
// title, what for, count, how much
export const TITLES = [['Гроза теней', 'Победи 100 теней', 'kill', 100], ['Охотник на боссов', 'Победи 5 боссов', 'boss', 5], ['Хозяин дворов', 'Разгони 7 банд', 'gang', 7], ['Неуловимый', 'Уйди от полиции 5 раз', 'flee', 5], ['Старый знакомый', 'Попади в участок 3 раза', 'jail', 3], ['Кладоискатель', 'Открой 30 сундуков', 'chest', 30], ['Рыбак', 'Поймай 20 рыб', 'fish', 20], ['Гонщик Хикари', 'Проедь 40 км', 'drive', 40], ['Странник', 'Пройди пешком 20 км', 'walk', 20], ['Друг зверей', 'Погладь 10 животных', 'pet', 10], ['Покоритель башни', 'Пройди 30 этажей башни', 'tower', 30], ['Босс района', 'Отбей 3 нападения', 'raid', 3], ['Трудяга', 'Отработай 10 смен', 'work', 10], ['Мастер добиваний', 'Добей приёмом 25 врагов', 'fin', 25], ['Хранитель свитков', 'Найди 50 свитков', 'scroll', 50], ['Дуэлянт', 'Выиграй 5 дуэлей', 'duel', 5]];
const NAMES = { kill: 'Побеждено теней', boss: 'Побеждено боссов', gang: 'Разбито банд', flee: 'Побегов от полиции', jail: 'Ночей в участке', chest: 'Открыто сундуков', fish: 'Поймано рыбы', pet: 'Поглажено животных', combo: 'Лучшая серия ударов', fin: 'Добиваний', duel: 'Выиграно дуэлей', tower: 'Пройдено этажей башни', raid: 'Отбито нападений', work: 'Отработано смен', drive: 'Проехал, км', walk: 'Прошёл, км', time: 'Время в игре' };
const need = l => 60 + l * 35;
export class Skills {
  constructor(o) { Object.assign(this, o); this.reset(); }
  reset(d) { this.d = { xp: 0, lv: 0, pt: 0, sk: {}, n: {}, t: [], on: '', ...(d || {}) }; this.cs = this.ct = this.hits = 0; }
  has(k) { return !!this.d.sk[k]; }
  xp(n) { const d = this.d; d.xp += n; while (d.xp >= need(d.lv)) { d.xp -= need(d.lv); d.lv++; d.pt++; this.toast(`Уровень ${d.lv + 1}! Очко навыков ждёт в рюкзаке`); this.snd.sfx('quest'); } }
  count(k, n = 1, xp = 0) { const d = this.d; d.n[k] = (d.n[k] || 0) + n; if (xp) this.xp(xp); for (const [t, , c, m] of TITLES) if (c === k && d.n[k] >= m && !d.t.includes(t)) { d.t.push(t); d.pt++; if (!d.on) d.on = t; setTimeout(() => { this.toast(`Титул «${t}» и очко навыков`); this.snd.sfx('quest'); this.named(); }, 1200); } }
  // how much harder this blow lands
  blow(last, t) { this.cs = t - this.ct < 2.2 ? this.cs + 1 : 0; this.ct = t; this.hits++; return (this.has('combo') ? 1 + Math.min(5, this.cs) * .05 : 1) * (last && this.has('kick') ? 1.3 : 1) * (this.has('crit') && this.hits % 6 === 0 ? 2 : 1); }
  draw(l, EL) {
    const d = this.d; l.innerHTML = ''; l.append(EL(`<b>${d.lv + 1}</b><span>Уровень<small>До следующего ${need(d.lv) - Math.floor(d.xp)} опыта. Свободных очков: ${d.pt}</small><i class="xp"><i style="width:${d.xp / need(d.lv) * 100}%"></i></i></span>`, 'it wide'));
    for (const [n, c, L] of BRANCH) { const g = EL(`<h3 style="color:${c}">${n}</h3>`, 'branch'); L.forEach(([k, a, b], i) => { const have = this.has(k), can = !have && (!i || this.has(L[i - 1][0])), e = EL(`<b style="color:${c}">${have ? '✓' : i + 1}</b><span>${a}<small>${b}</small></span>`, 'it' + (have || can ? '' : ' lock')); if (can) { const q = document.createElement('button'); q.textContent = 'Изучить'; q.disabled = d.pt < 1; q.onclick = () => { if (d.pt < 1) return; d.pt--; d.sk[k] = 1; this.snd.sfx('light'); this.keep(); this.draw(l, EL); }; e.append(q); } g.append(e); }); l.append(g); }
  }
  drawDeeds(l, EL) {
    const d = this.d; l.innerHTML = ''; const a = EL('<h3>Счёт</h3>', 'branch'); for (const k in NAMES) { const v = d.n[k] || 0; a.append(EL(`<span>${NAMES[k]}</span><b>${k === 'time' ? `${Math.floor(v / 60)} ч ${Math.floor(v % 60)} мин` : k === 'drive' || k === 'walk' ? v.toFixed(1).replace('.', ',') : v}</b>`, 'st')); } l.append(a);
    const t = EL('<h3>Титулы</h3>', 'branch'); for (const [n, w, k, m] of TITLES) { const have = d.t.includes(n), e = EL(`<b>${have ? '★' : '☆'}</b><span>${n}<small>${w}. ${Math.min(m, Math.floor(d.n[k] || 0))} из ${m}</small></span>`, 'it' + (have ? '' : ' lock')); if (have) { const q = document.createElement('button'); q.textContent = d.on === n ? 'Выбран' : 'Носить'; q.disabled = d.on === n; q.onclick = () => { d.on = n; this.named(); this.keep(); this.redraw(); }; e.append(q); } t.append(e); } l.append(t);
  }
}
