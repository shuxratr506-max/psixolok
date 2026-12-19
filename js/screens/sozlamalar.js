// "Sozlamalar": sessiya vaqtlari, kalendar eslatmalari, zaxira nusxa va tiklash, ma'lumotni o'chirish.

import { registerScreen, rerender } from '../router.js';
import { clearAll, exportAll, getSetting, setSetting } from '../db.js';
import { backupDue, backupFileName, restoreFromText } from '../backup.js';
import { buildIcs } from '../ics.js';
import { dayKey, nextSlot } from '../schedule.js';
import { getTimes, hasAnyData, loadAll, saveTimes } from '../store.js';
import { SLOT_NAMES, appUrl, download, esc, header, pad, toast, validateTimes } from '../util.js';

const normalize = (s) => String(s).replace(/[\u2018\u2019\u02BB\u02BC\u02B9`´]/g, "'").trim().toLowerCase();
const CONFIRM_WORD = "o'chirish";

registerScreen('sozlamalar', async (root, { db, now }) => {
  const n = now();
  const times = await getTimes(db);
  const data = await loadAll(db);
  const lastBackup = await getSetting(db, 'lastBackup', null);
  const due = backupDue(lastBackup, n.getTime(), hasAnyData(data));
  const nx = nextSlot(n, times);
  const persisted = await (navigator.storage?.persisted?.() ?? Promise.resolve(false)).catch(() => false);

  const timeInput = (name, label) => `<label class="f sm">${label}
      <input class="input" type="time" name="${name}" value="${esc(times[name])}" required>
    </label>`;

  root.innerHTML = `
    ${header('Sozlamalar', 'Vaqt, zaxira, maxfiylik')}
    ${due ? `<div class="note warn" role="note">${lastBackup ? 'Oxirgi zaxiradan 7 kundan oshdi.' : "Hali zaxira nusxa olinmagan."} Ma'lumot faqat telefonda turadi: zaxirani Fayllar'ga saqlang.</div>` : ''}

    <form class="card" id="times" novalidate>
      <p class="eyebrow">SESSIYA VAQTLARI</p>
      <p class="body m">Vaqtlar telefon soatida: Dubay yoki Toshkentda bo'lsangiz ham soat o'zgarmaydi. Kun soat 12:00 da almashadi.</p>
      ${timeInput('kunBoshi', 'Kun boshi')}
      ${timeInput('ishOrtasi', "Ish o'rtasi")}
      ${timeInput('kunYakuni', 'Kun yakuni (ertasi kuni ertalab)')}
      ${timeInput('haftalikVaqt', 'Haftalik xulosa (yakshanba)')}
      <p class="err" id="timeerr" role="alert"></p>
      <p class="hint" id="nextinfo">Keyingi sessiya: ${esc(SLOT_NAMES[nx.slot])} · ${pad(nx.at.getHours())}:${pad(nx.at.getMinutes())}</p>
      <button type="submit" class="btn primary">Vaqtlarni saqlash</button>
    </form>

    <section class="card" aria-label="Kalendar">
      <p class="eyebrow teal">KALENDAR ESLATMALARI</p>
      <p class="body m">Kalendar'ga takrorlanuvchi eslatmalar qo'shiladi. Eslatma ilovani o'zi ochmaydi: bildirishnomani bosib, ilovaga o'tasiz.</p>
      <button type="button" class="btn ghost" id="ics">Kalendar'ga eslatma qo'shish</button>
      <p class="small">Vaqtni o'zgartirsangiz, faylni qayta qo'shing va eski eslatmalarni Kalendar'dan o'chiring. Fayl ochilmasa, uni Fayllar ilovasidan toping va bosing.</p>
    </section>

    <section class="card" aria-label="Zaxira nusxa">
      <p class="eyebrow">ZAXIRA NUSXA</p>
      <p class="body m">Hamma ma'lumot faqat shu qurilmada. Zaxira fayli sizning telefoningizda qoladi, hech qayerga yuborilmaydi.</p>
      <div class="btns">
        <button type="button" class="btn ghost" id="backup">Zaxira nusxa</button>
        <button type="button" class="btn ghost" id="copy">Nusxalash</button>
      </div>
      <p class="small" id="lastb">${lastBackup ? `Oxirgi zaxira: ${new Date(lastBackup).toLocaleDateString('uz-UZ')}` : 'Hali zaxira olinmagan.'}</p>
    </section>

    <section class="card" aria-label="Tiklash">
      <p class="eyebrow">TIKLASH</p>
      <p class="body m">Tiklash hozirgi ma'lumotni zaxiradagisi bilan almashtiradi.</p>
      <label class="f sm">Zaxira fayli
        <input class="input" type="file" id="file" accept=".json,application/json">
      </label>
      <label class="f sm">yoki zaxira matnini shu yerga qo'ying
        <textarea class="input" id="dump" rows="4" spellcheck="false" autocapitalize="off"></textarea>
      </label>
      <p class="err" id="restoreerr" role="alert"></p>
      <button type="button" class="btn ghost" id="restore">Tiklash</button>
    </section>

    <section class="card" aria-label="Ma'lumotni o'chirish">
      <p class="eyebrow red">MA'LUMOTNI O'CHIRISH</p>
      <p class="body m">Hamma yozuv va sozlamalar shu telefondan o'chadi va qaytarib bo'lmaydi. Avval zaxira oling.</p>
      <label class="f sm">Tasdiqlash uchun «${CONFIRM_WORD}» deb yozing
        <input class="input" type="text" id="confirmtext" autocomplete="off" autocapitalize="off" spellcheck="false">
      </label>
      <p class="err" id="wipeerr" role="alert"></p>
      <button type="button" class="btn danger" id="wipe">Hamma ma'lumotni o'chirish</button>
    </section>

    <section class="card" aria-label="Ilova haqida">
      <p class="eyebrow">ILOVA HAQIDA</p>
      <p class="body m">Psixolok murabbiy, terapevt emas: diagnoz qo'ymaydi, dori haqida maslahat bermaydi, savdo signali yoki investitsiya maslahati bermaydi. Hech narsa tashqariga yuborilmaydi.</p>
      <p class="small">Saqlash: ${persisted ? 'doimiy (brauzer tozalamaydi)' : "oddiy (brauzer joy kerak bo'lsa tozalashi mumkin, shuning uchun zaxira oling)"}.</p>
    </section>`;

  // Vaqtlar
  const form = root.querySelector('#times');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = Object.fromEntries(['kunBoshi', 'ishOrtasi', 'kunYakuni', 'haftalikVaqt'].map((k) => [k, form.elements[k].value]));
    const result = validateTimes(raw);
    const err = root.querySelector('#timeerr');
    if (!result.ok) {
      err.textContent = result.error;
      form.elements[result.field]?.focus();
      return;
    }
    err.textContent = '';
    await saveTimes(db, result.times);
    toast('Vaqtlar saqlandi');
    await rerender();
  });

  // Kalendar
  root.querySelector('#ics').addEventListener('click', async () => {
    const t = await getTimes(db);
    download('psixolok-eslatmalar.ics', buildIcs(t, appUrl(), now()), 'text/calendar');
    toast("Eslatmalar fayli tayyor");
  });

  // Zaxira
  async function makeDump() {
    return JSON.stringify(await exportAll(db));
  }
  async function markBackup() {
    await setSetting(db, 'lastBackup', now().getTime());
    const el = root.querySelector('#lastb');
    if (el) el.textContent = `Oxirgi zaxira: ${now().toLocaleDateString('uz-UZ')}`;
  }
  root.querySelector('#backup').addEventListener('click', async () => {
    download(backupFileName(now()), await makeDump(), 'application/json');
    await markBackup();
    toast('Zaxira fayli tayyor');
  });
  root.querySelector('#copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(await makeDump());
      await markBackup();
      toast("Zaxira matni nusxalandi. Uni Eslatmalar yoki Fayllar'ga qo'ying");
    } catch {
      toast("Nusxalab bo'lmadi. Zaxira nusxa tugmasidan foydalaning");
    }
  });

  // Tiklash
  const dump = root.querySelector('#dump');
  root.querySelector('#file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    dump.value = await f.text();
  });
  root.querySelector('#restore').addEventListener('click', async () => {
    const err = root.querySelector('#restoreerr');
    if (!dump.value.trim()) {
      err.textContent = "Avval zaxira faylini tanlang yoki matnni qo'ying.";
      return;
    }
    const res = await restoreFromText(db, dump.value);
    if (!res.ok) {
      err.textContent = "Zaxira buzilgan yoki Psixolok zaxirasi emas. Mavjud ma'lumotingiz o'zgarmadi.";
      return;
    }
    toast("Ma'lumot tiklandi");
    await rerender();
  });

  // O'chirish: tasdiq matni to'g'ri bo'lmaguncha hech narsa o'chmaydi
  root.querySelector('#wipe').addEventListener('click', async () => {
    const err = root.querySelector('#wipeerr');
    if (normalize(root.querySelector('#confirmtext').value) !== CONFIRM_WORD) {
      err.textContent = `Tasdiqlash uchun «${CONFIRM_WORD}» so'zini yozing. Hech narsa o'chirilmadi.`;
      return;
    }
    await clearAll(db);
    toast("Hamma ma'lumot o'chirildi");
    await rerender();
  });
});
