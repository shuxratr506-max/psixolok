// Ekranlar uchun ma'lumot so'rovlari. Hamma narsa db.js orqali, faqat shu qurilmada.

import { all, getSetting, put, setSetting } from './db.js';
import { DEFAULT_TIMES, dayKey } from './schedule.js';
import { addDays, avg } from './util.js';

export async function getTimes(db) {
  const saved = await getSetting(db, 'times', null);
  return { ...DEFAULT_TIMES, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export async function loadAll(db) {
  const [checkins, sessions, wins, money] = await Promise.all([
    all(db, 'checkins'),
    all(db, 'sessions'),
    all(db, 'wins'),
    all(db, 'money'),
  ]);
  return { checkins, sessions, wins, money };
}

let exercisesCache = null;
export async function getExercises() {
  if (!exercisesCache) {
    const res = await fetch('./data/exercises.json');
    if (!res.ok) throw new Error('exercises-load');
    exercisesCache = await res.json();
  }
  return exercisesCache;
}

let sourcesCache = null;
export async function getSources() {
  if (!sourcesCache) {
    try {
      const res = await fetch('./data/manbalar.json');
      sourcesCache = res.ok ? await res.json() : [];
    } catch {
      sourcesCache = [];
    }
  }
  return sourcesCache;
}

// Kunlik o'rtacha ball: Map(day -> number)
export function dayAverages(checkins) {
  const byDay = new Map();
  for (const c of checkins) {
    if (!c || typeof c.score !== 'number' || !Number.isFinite(c.score)) continue;
    if (!byDay.has(c.day)) byDay.set(c.day, []);
    byDay.get(c.day).push(c.score);
  }
  const out = new Map();
  for (const [day, list] of byDay) out.set(day, avg(list));
  return out;
}

// Ketma-ket kunlar: kamida bitta sessiya (yoki holat yozuvi) bor kunlar. Bugun hali yo'q bo'lsa, kechadan sanaladi.
export function streak(checkins, sessions, today) {
  const days = new Set([...checkins.map((c) => c.day), ...sessions.filter((s) => s.done).map((s) => s.day)]);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n += 1;
    cursor = addDays(cursor, -1);
  }
  return n;
}

// Uchta ketma-ket kunda o'rtacha ball 3 va undan past (oxirgi kun bugun yoki kecha).
export function lowMoodRun(checkins, today) {
  const avgs = dayAverages(checkins);
  for (const end of [today, addDays(today, -1)]) {
    const days = [end, addDays(end, -1), addDays(end, -2)];
    if (days.every((d) => avgs.has(d) && avgs.get(d) <= 3)) return true;
  }
  return false;
}

export function latestBy(list, field = 'ts') {
  return [...list].sort((a, b) => (b[field] ?? 0) - (a[field] ?? 0))[0];
}

export function goalOf(money) {
  const goals = money.filter((m) => m.kind === 'goal' && typeof m.value === 'number' && Number.isFinite(m.value));
  const g = latestBy(goals);
  return g ? g.value : null;
}

export function stepOf(money, day) {
  return money.find((m) => m.kind === 'step' && m.day === day) ?? null;
}

export function stepDoneDays(money, days) {
  const set = new Set(days);
  const done = new Set(money.filter((m) => m.kind === 'step' && m.value === true && set.has(m.day)).map((m) => m.day));
  return done.size;
}

export function winsOfDay(wins, day) {
  return wins.filter((w) => w.day === day).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
}

// Dalillar: g'alabalar, sessiyadagi dalillar va bajarilgan topshiriqlar, yangisi birinchi.
export function evidenceList(data) {
  const out = [];
  for (const w of data.wins) {
    if (typeof w.text === 'string' && w.text.trim()) out.push({ ts: w.ts ?? 0, day: w.day, text: w.text.trim(), kind: "G'alaba" });
  }
  for (const s of data.sessions) {
    if (Array.isArray(s.evidence)) {
      for (const e of s.evidence) {
        if (typeof e === 'string' && e.trim()) out.push({ ts: s.ts ?? 0, day: s.day, text: e.trim(), kind: 'Sessiya dalili' });
      }
    }
    if (s.taskDone === true && typeof s.task === 'string' && s.task.trim()) {
      out.push({ ts: s.doneTs ?? s.ts ?? 0, day: s.day, text: s.task.trim(), kind: 'Topshiriq bajarildi' });
    }
  }
  return out.sort((a, b) => b.ts - a.ts);
}

export function hasAnyData(data) {
  return data.checkins.length + data.sessions.length + data.wins.length + data.money.length > 0;
}

// Topshiriqni bajarilgan deb belgilaydi. Ish o'rtasi topshirig'i shu kunning pul qadamini ham bajarilgan qiladi.
export async function markTaskDone(db, sessionKey, now) {
  const sessions = await all(db, 'sessions');
  const s = sessions.find((x) => x.key === sessionKey);
  if (!s || s.taskDone === true) return false;
  await put(db, 'sessions', { ...s, taskDone: true, doneTs: now.getTime() });
  if (s.slot === 'ish-ortasi') {
    const money = await all(db, 'money');
    const step = stepOf(money, s.day);
    await put(db, 'money', { ...(step ?? { kind: 'step', day: s.day, text: s.task ?? '' }), ts: now.getTime(), value: true });
  }
  return true;
}

export async function saveTimes(db, times) {
  await setSetting(db, 'times', times);
}

export { dayKey };
