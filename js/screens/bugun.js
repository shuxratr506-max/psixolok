// "Bugun": keyingi sessiya, kun jadvali, topshiriq, oxirgi dalil va eslatma bannerlari.

import { registerScreen, rerender } from '../router.js';
import { getSetting } from '../db.js';
import { backupDue } from '../backup.js';
import { dayKey, nextSlot } from '../schedule.js';
import { evidenceList, getTimes, hasAnyData, loadAll, lowMoodRun, markTaskDone } from '../store.js';
import { SLOTS, SLOT_NAMES, dayLabel, esc, header, pad, slotInstant, slotTime, toast } from '../util.js';

const HOUR_MS = 3600 * 1000;

export const sessionHref = (slot, day) => `#/sessiya?slot=${slot}&amp;day=${day}`;

// Hozirdan keyingi, hali bajarilmagan sessiya.
function heroSlot(now, times, doneKeys) {
  let t = now;
  let first = null;
  for (let i = 0; i < 6; i++) {
    const nx = nextSlot(t, times);
    const day = dayKey(nx.at);
    const item = { slot: nx.slot, at: nx.at, day };
    first = first ?? item;
    if (!doneKeys.has(`${day}:${nx.slot}`)) return item;
    t = nx.at;
  }
  return first;
}

registerScreen('bugun', async (root, { db, now }) => {
  const n = now();
  const times = await getTimes(db);
  const data = await loadAll(db);
  const today = dayKey(n);
  const doneKeys = new Set(data.sessions.filter((s) => s.done).map((s) => s.key));
  const hero = heroSlot(n, times, doneKeys);
  const lastBackup = await getSetting(db, 'lastBackup', null);

  const rows = SLOTS.map((slot) => {
    const key = `${today}:${slot}`;
    const at = slotInstant(today, slot, times);
    const time = slotTime(slot, times);
    let label;
    let cls = '';
    if (doneKeys.has(key)) {
      label = 'Bajarildi';
      cls = 'ok';
    } else if (n - at > HOUR_MS) {
      label = "Vaqti o'tdi";
    } else if (hero.day === today && hero.slot === slot) {
      label = 'Keyingi';
      cls = 'next';
    } else if (n >= at) {
      label = 'Hozir';
      cls = 'next';
    } else {
      label = 'Kutilmoqda';
    }
    const inner = `<span class="tm">${time}</span><span class="nm">${esc(SLOT_NAMES[slot])}</span><span class="st ${cls}">${cls === 'ok' ? '✓ ' : ''}${label}</span>`;
    return doneKeys.has(key)
      ? `<div class="rowx">${inner}</div>`
      : `<a class="rowx" href="${sessionHref(slot, today)}" aria-label="${esc(SLOT_NAMES[slot])}, ${time}: ${label}. Boshlash">${inner}</a>`;
  }).join('');

  const heroTime = `${pad(hero.at.getHours())}:${pad(hero.at.getMinutes())}`;
  const heroCard = `
    <section class="card hi" aria-label="Keyingi sessiya">
      <p class="eyebrow">KEYINGI SESSIYA</p>
      <h2 class="t">${esc(SLOT_NAMES[hero.slot])} · ${heroTime}</h2>
      <p class="body m">3-5 daqiqa: holat, bitta mashq, bitta topshiriq.</p>
      <a class="btn primary" href="${sessionHref(hero.slot, hero.day)}">Boshlash</a>
    </section>`;

  // Oxirgi bajarilmagan topshiriq
  const openTask = [...data.sessions]
    .filter((s) => s.done && typeof s.task === 'string' && s.task.trim() && s.taskDone !== true)
    .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0))[0];
  const taskCard = openTask
    ? `<section class="card" aria-label="Topshiriq">
         <p class="eyebrow">TOPSHIRIQ</p>
         <p class="body">${esc(openTask.task)}</p>
         <button type="button" class="btn ghost" data-task="${esc(openTask.key)}">Bajardim</button>
       </section>`
    : '';

  const evidence = evidenceList(data);
  const evCard = evidence.length
    ? `<section class="card" aria-label="Oxirgi dalil">
         <p class="eyebrow teal">OXIRGI DALIL</p>
         <p class="body">${esc(evidence[0].text)}</p>
         <p class="small">${esc(evidence[0].kind)} · ${esc(dayLabel(evidence[0].day))}</p>
         <a class="btn ghost" href="#/ishonch">Ishonch jurnali</a>
       </section>`
    : `<section class="card" aria-label="Dalillar">
         <p class="eyebrow teal">ISHONCH JURNALI</p>
         <p class="body">Birinchi g'alabangizni yozing</p>
         <p class="small">Kichik bo'lsa ham: bugun nima uddaladingiz? Dalillar shu yerda yig'iladi.</p>
         <a class="btn ghost" href="#/ishonch">Yozish</a>
       </section>`;

  const lowBanner = lowMoodRun(data.checkins, today)
    ? `<div class="note warn" role="note"><strong>Oxirgi 3 kunda holatingiz past bo'ldi.</strong> Bu og'ir davr bo'lishi mumkin. Mutaxassis bilan gaplashishni o'ylab ko'ring. <a href="#/yordam">Yordam bo'limi</a></div>`
    : '';
  const backupBanner = backupDue(lastBackup, n.getTime(), hasAnyData(data))
    ? `<div class="note" role="note">Zaxira nusxa olinmaganiga 7 kundan oshdi. Ma'lumot faqat telefonda turadi. <a href="#/sozlamalar">Zaxira olish</a></div>`
    : '';

  root.innerHTML = `
    ${header('Bugun', dayLabel(today))}
    ${lowBanner}
    ${heroCard}
    <div class="rows" role="list" aria-label="Bugungi sessiyalar">${rows}</div>
    ${taskCard}
    ${evCard}
    ${backupBanner}
    <p class="small pad4">Psixolok murabbiy, terapevt emas: diagnoz qo'ymaydi va dori haqida maslahat bermaydi.</p>`;

  for (const r of root.querySelectorAll('.rows > *')) r.setAttribute('role', 'listitem');

  root.querySelector('[data-task]')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    await markTaskDone(db, e.currentTarget.dataset.task, now());
    toast('Dalil jurnalga yozildi');
    rerender();
  });
});
