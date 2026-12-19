// Sessiya vaqtlari va mashq tanlash. Barcha hisob Date'ning MAHALLIY maydonlari bilan:
// telefon vaqt zonasini o'zgartirsa, vaqtlar qurilma vaqtida qoladi (UTC ishlatilmaydi).

/** @typedef {"kun-boshi"|"ish-ortasi"|"kun-yakuni"} Slot */
/** @typedef {{kunBoshi:string, ishOrtasi:string, kunYakuni:string, haftalikKun:number, haftalikVaqt:string}} Times */

export const DEFAULT_TIMES = Object.freeze({
  kunBoshi: '16:30',
  ishOrtasi: '23:00',
  kunYakuni: '07:30',
  haftalikKun: 0, // 0 = yakshanba
  haftalikVaqt: '18:00',
});

// Kun almashinuvi: kechasi ishlaydigan odam uchun soat 12:00 dan oldingi vaqt oldingi kunga tegishli.
const DAY_ROLLOVER_HOUR = 12;

const SLOT_FIELDS = [
  ['kun-boshi', 'kunBoshi'],
  ['ish-ortasi', 'ishOrtasi'],
  ['kun-yakuni', 'kunYakuni'],
];

const AREA_ORDER = ['holat', 'ishonch', 'pul'];

const pad = (n) => String(n).padStart(2, '0');

export function parseTime(value, fallback) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(typeof value === 'string' ? value.trim() : '');
  if (m) return [Number(m[1]), Number(m[2])];
  const f = /^(\d{1,2}):(\d{2})$/.exec(fallback);
  return [Number(f[1]), Number(f[2])];
}

export function dayKey(now) {
  const shift = now.getHours() < DAY_ROLLOVER_HOUR ? 1 : 0;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - shift);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Kecha, bugun va ertangi kunlar uchun barcha slot vaqtlari, vaqt bo'yicha tartiblangan.
function occurrences(now, times) {
  const t = { ...DEFAULT_TIMES, ...(times ?? {}) };
  const list = [];
  for (let offset = -2; offset <= 2; offset++) {
    for (const [slot, field] of SLOT_FIELDS) {
      const [h, m] = parseTime(t[field], DEFAULT_TIMES[field]);
      list.push({ slot, at: new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, h, m) });
    }
  }
  return list.sort((a, b) => a.at - b.at);
}

export function currentSlot(now, times) {
  const past = occurrences(now, times).filter((o) => o.at <= now);
  return past[past.length - 1].slot;
}

export function nextSlot(now, times) {
  const next = occurrences(now, times).find((o) => o.at > now);
  return { slot: next.slot, at: next.at };
}

function dayIndex(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return 0;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

// Sohalarni (holat, ishonch, pul) navbat bilan aralashtiradi: ketma-ket kunlarda soha almashadi.
function interleaved(list) {
  const groups = new Map();
  for (const e of [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (!groups.has(e.area)) groups.set(e.area, []);
    groups.get(e.area).push(e);
  }
  const names = [...groups.keys()].sort((a, b) => {
    const ia = AREA_ORDER.indexOf(a);
    const ib = AREA_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (a < b ? -1 : 1);
  });
  const out = [];
  for (let i = 0; out.length < list.length; i++) {
    for (const n of names) if (groups.get(n)[i]) out.push(groups.get(n)[i]);
  }
  return out;
}

export function pickExercise(exercises, slot, day) {
  if (!Array.isArray(exercises) || exercises.length === 0) throw new Error('no-exercises');
  const inSlot = exercises.filter((e) => e.slot === slot);
  const pool = interleaved(inSlot.length > 0 ? inSlot : exercises);
  const i = dayIndex(day);
  return pool[((i % pool.length) + pool.length) % pool.length];
}
