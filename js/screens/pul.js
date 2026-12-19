// "Pul": haftalik maqsad, kunlik bitta qadam, kechiktirish sabablari. Savdo signali yoki maslahat yo'q.

import { registerScreen, rerender } from '../router.js';
import { put } from '../db.js';
import { dayKey } from '../schedule.js';
import { goalOf, loadAll, stepDoneDays, stepOf } from '../store.js';
import { esc, header, toast, weekDays } from '../util.js';

const DELAYS = [
  { id: "Qo'rquv", tip: "Qo'rquv odatiy: biz ishdan emas, undan keladigan noqulay his-tuyg'udan qochamiz. Eng kichik boshlanish: faylni oching va 2 daqiqa qarab turing." },
  { id: 'Zerikish', tip: "Ishni 10 daqiqalik bo'lakka bo'ling va taymer qo'ying. Vaqt tugagach to'xtash mumkin, ko'pincha davom ettirgingiz keladi." },
  { id: 'Mukammallik', tip: "Birinchi variant yomon chiqishi mumkin va bu normal. Kichik bajarilgan ish ham hisobga olinadi." },
  { id: 'Charchoq', tip: "Bugun qadamni kichraytiring: 2 daqiqalik ish yoki dam. O'zingizni ayblash shart emas." },
  { id: "Nimadan boshlashni bilmayman", tip: "Faqat birinchi harakatni yozing: «Agar soat 16:30 bo'lsa, unda faylni ochaman.»" },
];

export function parseGoal(text) {
  const s = String(text ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n <= 1e12 ? n : null;
}

registerScreen('pul', async (root, { db, now }) => {
  const today = dayKey(now());
  const data = await loadAll(db);
  const goal = goalOf(data.money);
  const step = stepOf(data.money, today);
  const doneCount = stepDoneDays(data.money, weekDays(today));
  const delay = data.money.find((m) => m.kind === 'delay' && m.day === today) ?? null;
  const delayInfo = delay ? DELAYS.find((d) => d.id === delay.value) : null;

  root.innerHTML = `
    ${header('Pul', 'Intizom va odat')}
    <p class="lead">Bu bo'lim pul topish intizomi uchun. Psixolok savdo signali yoki investitsiya maslahati bermaydi.</p>

    <form class="card" id="goal" novalidate>
      <p class="eyebrow">HAFTALIK MAQSAD</p>
      <p class="body m">${goal === null ? "Maqsadni o'zingiz tanlaysiz: summa yoki daromadga olib boradigan ish soni." : `Joriy maqsad: <strong class="num" id="goalval">${esc(String(goal))}</strong>`}</p>
      <label class="f sm">Summa (faqat raqam)
        <input class="input" type="text" name="goal" inputmode="decimal" autocomplete="off" placeholder="Masalan: 500" value="${goal === null ? '' : esc(String(goal))}">
      </label>
      <p class="err" id="goalerr" role="alert"></p>
      <button type="submit" class="btn ghost">Maqsadni saqlash</button>
    </form>

    <section class="card" aria-label="Bugungi qadam">
      <p class="eyebrow teal">BUGUNGI QADAM</p>
      <p class="body m">Bitta kichik, o'lchanadigan ish. 30 daqiqadan oshmasin.</p>
      <label class="f sm">Qadam
        <input class="input" type="text" id="steptext" maxlength="200" autocomplete="off" placeholder="Masalan: mijozga bitta xabar yozish" value="${esc(step?.text ?? '')}">
      </label>
      <label class="checkrow"><input type="checkbox" id="stepdone" ${step?.value === true ? 'checked' : ''}> Bajarildi</label>
      <p class="num body" id="week">Shu hafta: ${doneCount} / 7 kun qadam bajarildi</p>
      <div class="bar" aria-hidden="true"><i style="width:${Math.round((doneCount / 7) * 100)}%"></i></div>
    </section>

    <section class="card" aria-label="Kechiktirish">
      <p class="eyebrow red">KECHIKTIRYAPSIZMI?</p>
      <p class="body m">Sababini ayblamasdan belgilang. Bu dangasalik emas, noqulay his-tuyg'udan qochish.</p>
      <div class="chips" role="group" aria-label="Kechiktirish sababi">
        ${DELAYS.map((d) => `<button type="button" class="chip" data-delay="${esc(d.id)}" aria-pressed="${delay?.value === d.id}">${esc(d.id)}</button>`).join('')}
      </div>
      <p class="body" id="tip" ${delayInfo ? '' : 'hidden'}>${esc(delayInfo?.tip ?? '')}</p>
    </section>`;

  // Maqsad
  const goalForm = root.querySelector('#goal');
  goalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = parseGoal(goalForm.elements.goal.value);
    const err = root.querySelector('#goalerr');
    if (value === null) {
      err.textContent = "Musbat raqam kiriting, masalan 500.";
      return;
    }
    err.textContent = '';
    await put(db, 'money', { ts: now().getTime(), day: dayKey(now()), kind: 'goal', value });
    toast('Maqsad saqlandi');
    rerender();
  });

  // Yozuvlar navbat bilan bajariladi: tez ketma-ket bosish ikki yozuv yaratmasin.
  let chain = Promise.resolve();
  const enqueue = (fn) => (chain = chain.then(fn, fn));

  // Bugungi qadam: kuniga bitta yozuv (id qayta ishlatiladi)
  function saveStep(patch) {
    return enqueue(async () => {
      const fresh = stepOf((await loadAll(db)).money, dayKey(now()));
      const rec = { ...(fresh ?? { kind: 'step', day: dayKey(now()), value: false, text: '' }), ts: now().getTime(), ...patch };
      await put(db, 'money', rec);
    });
  }
  const text = root.querySelector('#steptext');
  const check = root.querySelector('#stepdone');
  text.addEventListener('change', async () => {
    await saveStep({ text: text.value.trim() });
    toast('Qadam saqlandi');
  });
  check.addEventListener('change', async () => {
    await saveStep({ value: check.checked, text: text.value.trim() });
    toast(check.checked ? 'Qadam bajarildi' : 'Belgi olib tashlandi');
    rerender();
  });

  // Kechiktirish sababi: kuniga bitta yozuv
  for (const b of root.querySelectorAll('[data-delay]')) {
    b.addEventListener('click', async () => {
      await enqueue(async () => {
        const fresh = (await loadAll(db)).money.find((m) => m.kind === 'delay' && m.day === dayKey(now()));
        await put(db, 'money', { ...(fresh ?? { kind: 'delay', day: dayKey(now()) }), ts: now().getTime(), value: b.dataset.delay });
      });
      toast('Yozildi, ayb emas');
      rerender();
    });
  }
});
