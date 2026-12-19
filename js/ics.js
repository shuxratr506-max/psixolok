// iPhone Kalendariga qo'shiladigan eslatmalar (.ics). Vaqtlar "suzuvchi": Z ham, TZID ham yo'q,
// shuning uchun telefon qaysi vaqt zonasida bo'lsa, eslatma shu mahalliy soatda chaladi.

import { DEFAULT_TIMES, parseTime } from './schedule.js';

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const encoder = new TextEncoder();

const pad = (n, w = 2) => String(n).padStart(w, '0');

// RFC 5545: matn qiymatida \ ; , va yangi qator qochiriladi.
function escapeText(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// Satr 75 baytdan oshmasin: davomi bo'sh joy bilan boshlanadi (u ham 75 ga kiradi).
// Buklash UTF-8 belgi chegarasida bo'ladi, belgi o'rtasida emas.
function fold(line) {
  if (encoder.encode(line).length <= 75) return line;
  const parts = [];
  let cur = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = encoder.encode(ch).length;
    if (bytes + b > limit) {
      parts.push(cur);
      cur = '';
      bytes = 0;
      limit = 74;
    }
    cur += ch;
    bytes += b;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

function floating(d) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

function utcStamp(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// Hozirdan keyingi birinchi voqea: mahalliy maydonlar bilan, kerak bo'lsa haftaning aniq kuni.
function firstStart(now, h, m, weekday) {
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (d > now && (weekday === undefined || d.getDay() === weekday)) return d;
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m);
}

export function buildIcs(times, appUrl, now = new Date()) {
  const t = { ...DEFAULT_TIMES, ...(times ?? {}) };
  const weekday = Number.isInteger(t.haftalikKun) && t.haftalikKun >= 0 && t.haftalikKun <= 6 ? t.haftalikKun : DEFAULT_TIMES.haftalikKun;
  const url = typeof appUrl === 'string' ? appUrl : '';
  const open = url ? ` Ilovani oching: ${url}` : '';

  const defs = [
    { id: 'kun-boshi', title: 'kun boshi', text: 'Kun boshi sessiyasi, 5 daqiqa.', time: ['kunBoshi'], rule: 'FREQ=DAILY' },
    { id: 'ish-ortasi', title: "ish o'rtasi", text: "Ish o'rtasida qisqa mashq, 1-3 daqiqa.", time: ['ishOrtasi'], rule: 'FREQ=DAILY' },
    { id: 'kun-yakuni', title: 'kun yakuni', text: 'Kun yakuni sessiyasi, tinchlantiruvchi mashq.', time: ['kunYakuni'], rule: 'FREQ=DAILY' },
    { id: 'haftalik', title: 'haftalik xulosa', text: 'Haftalik xulosa: nima ishladi, nimani o\'zgartiraman.', time: ['haftalikVaqt'], rule: `FREQ=WEEKLY;BYDAY=${BYDAY[weekday]}`, weekday },
  ];

  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Psixolok//Murabbiy//UZ', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Psixolok'];
  const stamp = utcStamp(now);

  for (const def of defs) {
    const [h, m] = parseTime(t[def.time[0]], DEFAULT_TIMES[def.time[0]]);
    const start = firstStart(now, h, m, def.weekday);
    const summary = `Psixolok: ${def.title}`;
    out.push(
      'BEGIN:VEVENT',
      `UID:psixolok-${def.id}@psixolok.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${floating(start)}`,
      'DURATION:PT15M',
      `RRULE:${def.rule}`,
      `SUMMARY:${escapeText(summary)}`,
      `DESCRIPTION:${escapeText(def.text + open)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(summary)}`,
      'TRIGGER:PT0S',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  out.push('END:VCALENDAR');
  return out.map(fold).join('\r\n') + '\r\n';
}
