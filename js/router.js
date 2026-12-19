// Ekranlar ro'yxati va hash marshrut (#/bugun, #/sessiya?slot=...). Aylanma import bo'lmasligi uchun
// ro'yxat shu faylda turadi; js/app.js uni qayta eksport qiladi.

const screens = new Map();
let ctx = null;
let root = null;
let token = 0;

export const MAIN_TABS = ['bugun', 'ishonch', 'pul', 'progress', 'sozlamalar'];
const NO_NAV = new Set(['sessiya']);

export function registerScreen(name, render) {
  if (typeof name !== 'string' || typeof render !== 'function') throw new Error('bad-screen');
  screens.set(name, render);
}

export function navigate(name) {
  location.hash = `#/${name}`;
}

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const name = screens.has(path) ? path : 'bugun';
  return { name, params: new URLSearchParams(query) };
}

export async function render() {
  const mine = ++token;
  const { name, params } = parseHash();
  const shell = document.querySelector('.shell');
  shell.classList.toggle('nonav', NO_NAV.has(name));
  for (const a of document.querySelectorAll('#tabs a')) {
    if (a.dataset.tab === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  root.dataset.screen = name;
  delete root.dataset.ready;
  try {
    root.innerHTML = '';
    await screens.get(name)(root, { ...ctx, params });
  } catch (err) {
    console.error(err);
    if (mine === token) {
      root.innerHTML = `<div class="head"><h1 tabindex="-1">Xatolik</h1></div><p class="lead">Ekranni ochib bo'lmadi. Ma'lumotlaringiz telefonda saqlanib turibdi. Sahifani qayta yuklang.</p>`;
    }
  }
  if (mine !== token) return;
  root.scrollTop = 0;
  root.dataset.ready = name;
  root.querySelector('h1')?.focus({ preventScroll: true });
}

// Ekranni qayta chizadi (masalan, ma'lumot o'zgargandan keyin).
export function rerender() {
  return render();
}

export function start(rootEl, context) {
  root = rootEl;
  ctx = context;
  window.addEventListener('hashchange', render);
  if (!location.hash) history.replaceState(null, '', '#/bugun');
  return render();
}
