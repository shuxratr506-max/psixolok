// "Ishonch jurnali": kuniga 3 tagacha g'alaba va barcha dalillar ro'yxati.

import { registerScreen, rerender } from '../router.js';
import { put } from '../db.js';
import { dayKey } from '../schedule.js';
import { evidenceList, loadAll, winsOfDay } from '../store.js';
import { dayLabel, esc, header, shortDate, toast } from '../util.js';

const MAX_WINS = 3;
const SHOW_MAX = 30;

registerScreen('ishonch', async (root, { db, now }) => {
  const today = dayKey(now());
  const data = await loadAll(db);
  const todays = winsOfDay(data.wins, today);
  const evidence = evidenceList(data);

  const inputs = Array.from({ length: MAX_WINS }, (_, i) => {
    const value = todays[i]?.text ?? '';
    return `<label class="f sm">${i + 1}-g'alaba
      <input class="input" type="text" name="win${i}" maxlength="200" autocomplete="off" placeholder="${i === 0 ? 'Masalan: 25 daqiqa telefonsiz ishladim' : 'Ixtiyoriy'}" value="${esc(value)}">
    </label>`;
  }).join('');

  const list = evidence.length
    ? evidence
        .slice(0, SHOW_MAX)
        .map((e) => `<div class="ev"><p>${esc(e.text)}</p><small>${esc(e.kind)} · ${esc(shortDate(e.day))}</small></div>`)
        .join('')
    : `<p class="body m">Hozircha dalil yo'q. Yuqoridagi maydonlarga bugungi kichik yutuqni yozing.</p>`;

  root.innerHTML = `
    ${header('Ishonch jurnali', dayLabel(today))}
    <p class="lead">Ishonch his-tuyg'udan emas, o'zingiz qilgan ishlardan o'sadi. Kuniga 3 tagacha g'alaba yozing.</p>
    <form class="card" id="wins" novalidate>
      <p class="eyebrow teal">BUGUNGI G'ALABALAR</p>
      ${inputs}
      <p class="err" id="err" role="alert"></p>
      <button type="submit" class="btn primary">Saqlash</button>
    </form>
    <section aria-label="Dalillar">
      <div class="listhead"><h2>Dalillar</h2><span class="hint num">${evidence.length} ta</span></div>
      <div class="card tight">${list}</div>
    </section>`;

  const form = root.querySelector('#wins');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const fresh = winsOfDay((await loadAll(db)).wins, dayKey(now()));
      const ts = now().getTime();
      for (let i = 0; i < MAX_WINS; i++) {
        const text = form.elements[`win${i}`].value.trim();
        const prev = fresh[i];
        if (prev) {
          if (prev.text !== text) await put(db, 'wins', { ...prev, text, ts });
        } else if (text) {
          await put(db, 'wins', { ts, day: dayKey(now()), text });
        }
      }
      toast('Saqlandi');
      await rerender();
    } catch (err) {
      console.error(err);
      btn.disabled = false;
      form.querySelector('#err').textContent = "Saqlab bo'lmadi. Qayta urinib ko'ring.";
    }
  });
});
