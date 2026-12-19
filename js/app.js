// Ilovaning kirish nuqtasi: ma'lumot omborini ochadi, ekranlarni ro'yxatdan o'tkazadi, service worker'ni yoqadi.

import { openDb, requestPersist } from './db.js';
import { MAIN_TABS, navigate, registerScreen, start } from './router.js';
import './screens/bugun.js';
import './screens/sessiya.js';
import './screens/ishonch.js';
import './screens/pul.js';
import './screens/progress.js';
import './screens/sozlamalar.js';
import './screens/yordam.js';

export { registerScreen, navigate, MAIN_TABS };

async function boot() {
  const root = document.getElementById('view');
  try {
    const db = await openDb();
    // Brauzer ma'lumotni o'zi tozalab yubormasligi uchun doimiy saqlashni so'raymiz (ikkinchi marta so'ramaydi).
    requestPersist();
    await start(root, { db, now: () => new Date() });
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="head"><h1 tabindex="-1">Ma'lumot ombori ochilmadi</h1></div><p class="lead">Brauzer ma'lumotni saqlashga ruxsat bermayapti (masalan, shaxsiy rejim). Oddiy oynada oching.</p>`;
  }
  registerWorker();
}

function registerWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!(self.isSecureContext && /^https?:$/.test(location.protocol))) return;
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('sw', e));
}

boot();
