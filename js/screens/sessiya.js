// "Sessiya": 3 qadam (holat, mashq, topshiriq). Saqlash bir kalitga (`kun:slot`) yozadi, shuning uchun dublikat bo'lmaydi.

import { registerScreen, navigate } from '../router.js';
import { all, put } from '../db.js';
import { dayKey, nextSlot, pickExercise } from '../schedule.js';
import { getExercises, getSources, getTimes, stepOf } from '../store.js';
import { SLOTS, SLOT_NAMES, esc, slotTime, toast } from '../util.js';

const WORDS = ['Tinch', 'Charchagan', 'Tashvishli', 'Ishonchli', 'Bezovta', 'Quvnoq'];

const TASK_COPY = {
  'kun-boshi': {
    eyebrow: 'KICHIK TOPSHIRIQ',
    title: 'Bugun uchun bitta aniq ish',
    text: "Keyingi sessiyagacha qiladigan bitta ishni tanlang. 10 daqiqadan oshmasin.",
    placeholder: 'Masalan: videoning birinchi 3 qatorini yozish',
  },
  'ish-ortasi': {
    eyebrow: 'KICHIK TOPSHIRIQ',
    title: 'Bitta ishni 25 daqiqa, telefonsiz',
    text: "Pul keltirishga yaqinlashtiradigan bitta ishni tanlang. Faqat shuni qiling.",
    placeholder: 'Masalan: video rejasini yozish',
  },
  'kun-yakuni': {
    eyebrow: 'TINCH TOPSHIRIQ',
    title: 'Uyqudan oldin ekrandan uzilish',
    text: "Yangi qiyin ish yo'q. Uxlashga tayyorlanish uchun bitta kichik, tinch ish tanlang.",
    placeholder: 'Masalan: telefonni zaryadga qo\'yib, yotoqqa o\'tish',
  },
};


registerScreen('sessiya', async (root, { db, now, params }) => {
  const n = now();
  const times = await getTimes(db);
  let slot = params.get('slot');
  if (!SLOTS.includes(slot)) slot = nextSlot(n, times).slot;
  let day = params.get('day');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) day = dayKey(n);
  const key = `${day}:${slot}`;

  const existing = (await all(db, 'sessions')).find((s) => s.key === key);
  if (existing && existing.done) {
    root.innerHTML = `
      <div class="topbar"><a class="iconbtn" href="#/bugun" aria-label="Bugunga qaytish">${closeIcon()}</a><span class="lbl">${esc(SLOT_NAMES[slot])}</span><a class="btn pill help" href="#/yordam">Yordam</a></div>
      <h1 class="q" tabindex="-1">Bu sessiya allaqachon saqlangan</h1>
      <p class="lead">${esc(SLOT_NAMES[slot])} sessiyasi bajarilgan. Keyingisini vaqti kelganda qilamiz.</p>
      <div class="spacer"></div>
      <div class="foot"><a class="btn primary" href="#/bugun">Bugunga qaytish</a></div>`;
    return;
  }

  const [exercises, sources] = await Promise.all([getExercises(), getSources()]);
  const exercise = pickExercise(exercises, slot, day);
  const st = { step: 1, score: null, word: '', evidence: ['', ''], task: '', saving: false };
  const taskCopy = TASK_COPY[slot];

  function closeIcon() {
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  }

  function chrome(body, footer) {
    return `
      <div class="topbar">
        <a class="iconbtn" href="#/bugun" aria-label="Sessiyadan chiqish">${closeIcon()}</a>
        <span class="lbl">${esc(SLOT_NAMES[slot])} · ${slotTime(slot, times)} · ${st.step} / 3</span>
        <a class="btn pill help" href="#/yordam">Yordam</a>
      </div>
      <div class="segs" aria-hidden="true"><i class="on"></i><i class="${st.step >= 2 ? 'on' : ''}"></i><i class="${st.step >= 3 ? 'on' : ''}"></i></div>
      ${body}
      <div class="spacer"></div>
      <div class="foot">${footer}</div>`;
  }

  function draw() {
    if (st.step === 1) drawStep1();
    else if (st.step === 2) drawStep2();
    else drawStep3();
    root.querySelector('h1')?.focus({ preventScroll: true });
  }

  function drawStep1() {
    const body = `
      <h1 class="q" tabindex="-1">Hozir o'zingizni qanday his qilyapsiz?</h1>
      <p class="hint">1 = juda og'ir, 10 = juda yaxshi</p>
      <div class="scores" role="group" aria-label="Holat bali">
        ${Array.from({ length: 10 }, (_, i) => `<button type="button" class="score" data-score="${i + 1}" aria-pressed="${st.score === i + 1}">${i + 1}</button>`).join('')}
      </div>
      <div class="note warn" id="low" ${st.score !== null && st.score <= 3 ? '' : 'hidden'}>Bugun og'ir ekan. Mashq qisqa bo'ladi. O'zingizga zarar yetkazish fikri bo'lsa, avval <a href="#/yordam">Yordam</a> bo'limiga o'ting.</div>
      <h2>Bitta so'z bilan <span class="hint">(ixtiyoriy)</span></h2>
      <div class="chips" role="group" aria-label="Holat so'zi">
        ${WORDS.map((w) => `<button type="button" class="chip" data-word="${w}" aria-pressed="${st.word === w}">${w}</button>`).join('')}
      </div>
      <p class="small">Raqamga baho bermayman, faqat yozib olaman. Men murabbiyman, terapevt emas.</p>`;
    root.innerHTML = chrome(body, `<button type="button" class="btn primary" id="next" ${st.score === null ? 'disabled' : ''}>Davom etish</button>`);
    const next = root.querySelector('#next');
    for (const b of root.querySelectorAll('[data-score]')) {
      b.addEventListener('click', () => {
        st.score = Number(b.dataset.score);
        for (const o of root.querySelectorAll('[data-score]')) o.setAttribute('aria-pressed', String(o === b));
        root.querySelector('#low').hidden = st.score > 3;
        next.disabled = false;
      });
    }
    for (const b of root.querySelectorAll('[data-word]')) {
      b.addEventListener('click', () => {
        st.word = st.word === b.dataset.word ? '' : b.dataset.word;
        for (const o of root.querySelectorAll('[data-word]')) o.setAttribute('aria-pressed', String(o.dataset.word === st.word));
      });
    }
    next.addEventListener('click', () => {
      if (st.score === null) return;
      st.step = 2;
      draw();
    });
  }

  function drawStep2() {
    const src = sources.find((s) => s.id === exercise.source);
    const srcHtml = src
      ? `Manba: <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.id)}</a>, ${esc(src.name.split(':')[0])} (${esc(src.license)}).`
      : `Manba: ${esc(exercise.source)}.`;
    const body = `
      <p class="eyebrow teal">MASHQ · ${Number(exercise.minutes) || 3} DAQIQA</p>
      <h1 class="q" tabindex="-1">${esc(exercise.title)}</h1>
      <p class="lead">${esc(exercise.why)}</p>
      <ol class="steps">${exercise.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <div class="card">
        <p class="eyebrow">DALIL YOZING (IXTIYORIY)</p>
        <p class="small">Bugun uddalagan yoki yaxshi o'tgan ikkita narsa. Ishonch jurnaliga dalil bo'lib yoziladi.</p>
        <label class="f sm">1-dalil
          <input class="input" type="text" id="ev0" placeholder="Qachon uddaladingiz?" maxlength="200" autocomplete="off" value="${esc(st.evidence[0])}">
        </label>
        <label class="f sm">2-dalil
          <input class="input" type="text" id="ev1" placeholder="Yana bitta voqea" maxlength="200" autocomplete="off" value="${esc(st.evidence[1])}">
        </label>
      </div>
      <p class="small">${srcHtml} Mashq yordam berishi mumkin, kafolat emas va davolash o'rnini bosmaydi.</p>`;
    root.innerHTML = chrome(body, `<div class="btns"><button type="button" class="btn ghost" id="back">Orqaga</button><button type="button" class="btn primary" id="next">Davom etish</button></div>`);
    for (const i of [0, 1]) root.querySelector(`#ev${i}`).addEventListener('input', (e) => (st.evidence[i] = e.target.value));
    root.querySelector('#back').addEventListener('click', () => ((st.step = 1), draw()));
    root.querySelector('#next').addEventListener('click', () => ((st.step = 3), draw()));
  }

  function drawStep3() {
    const body = `
      <p class="eyebrow">${taskCopy.eyebrow}</p>
      <h1 class="q" tabindex="-1">${taskCopy.title}</h1>
      <p class="lead">${taskCopy.text}</p>
      <label class="f">Qaysi ish?
        <input class="input" type="text" id="task" placeholder="${esc(taskCopy.placeholder)}" maxlength="200" autocomplete="off" value="${esc(st.task)}">
      </label>
      <div class="note">Bajarsangiz, bu ishonch jurnalingizga yangi dalil bo'lib yoziladi. Bajarmasangiz ham ayb emas: keyingisini qilamiz.</div>
      <p class="err" id="err" role="alert"></p>`;
    root.innerHTML = chrome(body, `<div class="btns"><button type="button" class="btn ghost" id="back">Orqaga</button><button type="button" class="btn primary" id="save">Saqlash va tugatish</button></div>`);
    root.querySelector('#task').addEventListener('input', (e) => (st.task = e.target.value));
    root.querySelector('#back').addEventListener('click', () => ((st.step = 2), draw()));
    root.querySelector('#save').addEventListener('click', (e) => save(e.currentTarget));
  }

  async function save(btn) {
    if (st.saving) return;
    st.saving = true;
    btn.disabled = true;
    try {
      const ts = now().getTime();
      const task = st.task.trim();
      const evidence = st.evidence.map((s) => s.trim()).filter(Boolean);
      const prev = (await all(db, 'sessions')).find((s) => s.key === key);
      await put(db, 'checkins', { key, ts, day, slot, score: st.score, word: st.word });
      await put(db, 'sessions', {
        key, ts, day, slot,
        exerciseId: exercise.id,
        task,
        done: true,
        taskDone: prev?.taskDone === true,
        evidence,
      });
      if (slot === 'ish-ortasi' && task) {
        const step = stepOf(await all(db, 'money'), day);
        await put(db, 'money', { ...(step ?? { kind: 'step', day, value: false }), ts, text: task });
      }
      toast('Sessiya saqlandi');
      navigate('bugun');
    } catch (err) {
      console.error(err);
      st.saving = false;
      btn.disabled = false;
      const e = root.querySelector('#err');
      if (e) e.textContent = "Saqlab bo'lmadi. Qayta urinib ko'ring.";
    }
  }

  draw();
});
