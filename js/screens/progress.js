// "Progress": haftalik grafik (dushanbadan yakshanbagacha), ketma-ket kunlar va haftalik xulosa. Faqat faktlar.

import { registerScreen, rerender } from '../router.js';
import { getSetting, setSetting } from '../db.js';
import { dayKey, parseTime } from '../schedule.js';
import { dayAverages, getTimes, loadAll, stepDoneDays, streak } from '../store.js';
import { avg, esc, fmtNum, header, pad, parseDay, toast, weekDays, weekdayShort } from '../util.js';

const BAR_PX_PER_POINT = 17;

registerScreen('progress', async (root, { db, now }) => {
  const n = now();
  const today = dayKey(n);
  const times = await getTimes(db);
  const data = await loadAll(db);
  const days = weekDays(today);
  const avgs = dayAverages(data.checkins);
  const weekAvgs = days.map((d) => avgs.get(d) ?? null);
  const weekScores = data.checkins.filter((c) => days.includes(c.day)).map((c) => c.score);
  const weekAvg = avg(weekScores);
  const weekSessions = data.sessions.filter((s) => s.done && days.includes(s.day));
  const weekWins = data.wins.filter((w) => days.includes(w.day) && String(w.text ?? '').trim());
  const tasks = weekSessions.filter((s) => typeof s.task === 'string' && s.task.trim());
  const tasksDone = tasks.filter((s) => s.taskDone === true);
  const stepDays = stepDoneDays(data.money, days);
  const run = streak(data.checkins, data.sessions, today);
  const empty = data.checkins.length === 0;

  const cols = days
    .map((d, i) => {
      const v = weekAvgs[i];
      const h = v === null ? 10 : v * BAR_PX_PER_POINT;
      const cls = v === null ? 'none' : d === today ? 'today' : v >= 7 ? 'hi' : '';
      const label = d === today ? `${weekdayShort(parseDay(d).getDay())} (bugun)` : weekdayShort(parseDay(d).getDay());
      return `<div class="col" data-day="${d}" aria-label="${label}: ${v === null ? "ma'lumot yo'q" : `o'rtacha ${fmtNum(v)}`}">
        <b class="num">${v === null ? '' : fmtNum(v)}</b>
        <i class="${cls}" style="height:${h}px" data-score="${v === null ? '' : v}"></i>
      </div>`;
    })
    .join('');
  const dayLabels = days.map((d) => `<span>${weekdayShort(parseDay(d).getDay())}</span>`).join('');

  // Haftalik xulosa: haftalik kun va vaqtdan boshlab (mantiqiy kun bo'yicha)
  const [wh, wm] = parseTime(times.haftalikVaqt, '18:00');
  const dueAt = new Date(parseDay(today).getFullYear(), parseDay(today).getMonth(), parseDay(today).getDate(), wh, wm);
  const isWeeklyDay = parseDay(today).getDay() === times.haftalikKun;
  const showSummary = isWeeklyDay && n >= dueAt;
  const weekStart = days[0];
  const savedChange = showSummary ? await getSetting(db, `weekChange:${weekStart}`, '') : '';

  const summary = showSummary
    ? `<section class="card hi" aria-label="Haftalik xulosa">
         <p class="eyebrow">HAFTALIK XULOSA</p>
         <ul class="facts">
           <li>Sessiyalar: ${weekSessions.length} ta</li>
           <li>O'rtacha ball: ${fmtNum(weekAvg)}</li>
           <li>G'alabalar: ${weekWins.length} ta</li>
           <li>Topshiriq: ${tasks.length} tadan ${tasksDone.length} tasi bajarildi</li>
           <li>Pul qadami: ${stepDays} / 7 kun</li>
         </ul>
         <form id="change" novalidate>
           <label class="f sm">Keyingi haftaga bitta o'zgarish
             <input class="input" type="text" name="change" maxlength="200" autocomplete="off" placeholder="Masalan: kunni 16:30 da boshlash" value="${esc(savedChange)}">
           </label>
           <button type="submit" class="btn ghost">Saqlash</button>
         </form>
       </section>`
    : '';

  root.innerHTML = `
    ${header('Progress', 'Faktlar, baho emas')}
    ${empty ? `<p class="lead">Hali ma'lumot yo'q. Birinchi sessiyadan keyin grafik shu yerda paydo bo'ladi.</p>` : ''}
    <div class="tiles">
      <div class="tile"><b class="num" id="streak">${run}</b><span>kun ketma-ket</span></div>
      <div class="tile"><b class="num">${fmtNum(weekAvg)}</b><span>o'rtacha ball (hafta)</span></div>
      <div class="tile"><b class="num">${weekWins.length}</b><span>g'alaba (hafta)</span></div>
    </div>
    <section class="card" aria-label="Haftalik holat grafigi">
      <p class="eyebrow teal">HOLAT BALI, HAFTA</p>
      <div class="chart" id="chart">${cols}</div>
      <div class="days" aria-hidden="true">${dayLabels}</div>
    </section>
    ${summary}
    <p class="small pad4">Raqamlar faqat o'zingiz yozgan ma'lumotdan hisoblanadi. Ular tashxis emas.</p>`;

  root.querySelector('#change')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await setSetting(db, `weekChange:${weekStart}`, e.currentTarget.elements.change.value.trim());
    toast('Saqlandi');
    rerender();
  });
});
