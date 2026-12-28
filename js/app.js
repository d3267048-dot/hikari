// The game as an app: put on the phone's screen, stored whole, played without the internet.
const host = location.hostname, own = /^(localhost|127\.)/.test(host) && !/[?&]sw=1/.test(location.search); // a downloaded copy is on the disk already
export const canStore = 'serviceWorker' in navigator && window.isSecureContext && !own && !host.includes('claude') && !host.includes('anthropic');
export const isApp = () => matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
export const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || /mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1;
export async function store(tell) { // after the game has loaded once: keep everything it has used
  if (!canStore) return; try { await navigator.serviceWorker.register('sw.js'); const reg = await navigator.serviceWorker.ready; navigator.serviceWorker.addEventListener('message', e => { if (e.data?.t === 'kept') tell(e.data.ok); }); navigator.storage?.persist?.().catch(() => {}); const l = [...new Set(performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(location.origin) && !u.endsWith('/sw.js')))]; for (const q of document.querySelectorAll('link[rel=manifest],link[rel=apple-touch-icon]')) l.push(q.href); reg.active.postMessage({ t: 'keep', l }); } catch { tell(false); }
}
// true: the phone showed its own question; otherwise the steps to read
export async function install() { if (ask) { const e = ask; ask = null; e.prompt(); await e.userChoice; return null; } return iOS ? ['Открой эту страницу в Safari', 'Нажми «Поделиться»: квадрат со стрелкой вверх', 'Выбери «На экран „Домой“», потом «Добавить»', 'Открой Хикари с экрана и один раз дождись конца загрузки'] : ['Открой эту страницу в Chrome', 'Нажми три точки справа вверху', 'Выбери «Установить приложение» или «Добавить на главный экран»', 'Открой Хикари с экрана и один раз дождись конца загрузки']; }
