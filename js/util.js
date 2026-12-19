// Ekranlar uchun umumiy yordamchilar. Hamma sana hisobi MAHALLIY maydonlar bilan.

import { DEFAULT_TIMES, dayKey, parseTime } from './schedule.js';

export const pad = (n) => String(n).padStart(2, '0');

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const WEEKDAYS_SHORT = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

export const SLOTS = ['kun-boshi', 'ish-ortasi', 'kun-yakuni'];
export const SLOT_NAMES = { 'kun-boshi': 'Kun boshi', 'ish-ortasi': "Ish o'rtasi", 'kun-yakuni': 'Kun yakuni' };
const SLOT_FIELD = { 'kun-boshi': 'kunBoshi', 'ish-ortasi': 'ishOrtasi', 'kun-yakuni': 'kunYakuni' };
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  if (!m) return new Date(NaN);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function addDays(day, n) {
  const d = parseDay(day);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 18, 0));
}

// "Juma, 18-dekabr" (mantiqiy kun bo'yicha)
export function dayLabel(day) {
  const d = parseDay(day);
  if (Number.isNaN(d.getTime())) return '';
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()}-${MONTHS[d.getMonth()]}`;
}

export function shortDate(day) {
  const d = parseDay(day);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()}-${MONTHS[d.getMonth()]}`;
}

export function weekdayShort(i) {
  return WEEKDAYS_SHORT[i];
}

export function slotTime(slot, times) {
  const t = { ...DEFAULT_TIMES, ...(times ?? {}) };
  const f = SLOT_FIELD[slot];
  const [h, m] = parseTime(t[f], DEFAULT_TIMES[f]);
  return `${pad(h)}:${pad(m)}`;
}

// Mantiqiy kun 12:00 da boshlanadi: 12:00 dan oldingi soat keyingi kalendar kunga o'tadi.
function logicalMinutes(hhmm) {
  const [h, m] = parseTime(hhmm, '12:00');
  const mins = h * 60 + m;
  return mins < 12 * 60 ? mins + 24 * 60 : mins;
}

// Mantiqiy kun `day` dagi slotning aniq vaqti.
export function slotInstant(day, slot, times) {
  const d = parseDay(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, logicalMinutes(slotTime(slot, times)));
}

// Sozlamalardagi vaqtlarni tekshiradi: format va tartib (boshi < o'rtasi < yakuni, mantiqiy kunda).
// Natija: { ok: true, times } yoki { ok: false, error, field? }
export function validateTimes(input) {
  const fields = ['kunBoshi', 'ishOrtasi', 'kunYakuni', 'haftalikVaqt'];
  const out = { haftalikKun: DEFAULT_TIMES.haftalikKun };
  for (const f of fields) {
    const v = typeof input?.[f] === 'string' ? input[f].trim() : '';
    if (!TIME_RE.test(v)) return { ok: false, field: f, error: "Vaqtni SS:DD ko'rinishida kiriting, masalan 16:30." };
    out[f] = v;
  }
  const a = logicalMinutes(out.kunBoshi);
  const b = logicalMinutes(out.ishOrtasi);
  const c = logicalMinutes(out.kunYakuni);
  if (!(a < b && b < c)) {
    return { ok: false, field: 'ishOrtasi', error: "Tartib: kun boshi, keyin ish o'rtasi, keyin kun yakuni bo'lishi kerak (soat 12:00 dan keyingi kun boshlanadi)." };
  }
  return { ok: true, times: out };
}

// Hafta dushanbadan yakshanbagacha: `day` kiradigan haftaning 7 mantiqiy kuni.
export function weekDays(day) {
  const d = parseDay(day);
  const offset = (d.getDay() + 6) % 7; // dushanba = 0
  const monday = addDays(day, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function avg(list) {
  const nums = list.filter((n) => typeof n === 'number' && Number.isFinite(n));
  if (nums.length === 0) return null;
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

export function fmtNum(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '–';
  return String(Math.round(n * 10) / 10);
}

let toastTimer = 0;
export function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// Har ekranning sarlavhasi: sarlavha, kichik matn va doim ko'rinadigan "Yordam" tugmasi.
export function header(title, sub) {
  return `<div class="head"><div>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}<h1 tabindex="-1">${esc(title)}</h1></div><a class="btn pill help" href="#/yordam" aria-label="Yordam">Yordam</a></div>`;
}

export function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Ilovaning o'z manzili (hash va so'rovsiz): kalendar eslatmasi shu manzilni ko'rsatadi.
export function appUrl() {
  const { origin, pathname, protocol } = globalThis.location ?? {};
  if (!/^https?:$/.test(protocol ?? '')) return '';
  const base = pathname.replace(/[^/]*$/, '');
  return `${origin}${base}`;
}
