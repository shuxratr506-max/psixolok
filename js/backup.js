// Zaxira nusxa: fayl nomi, qachon eslatish va fayldan tiklash. Tiklash hech qachon xato tashlamaydi.

import { importAll } from './db.js';

const WEEK_MS = 7 * 24 * 3600 * 1000;

const pad = (n) => String(n).padStart(2, '0');

export function backupFileName(now) {
  return `psixolok-zaxira-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

// Ma'lumot bo'lsa va oxirgi zaxiradan 7 kun o'tgan (yoki hali zaxira bo'lmagan) bo'lsa true.
export function backupDue(lastBackupTs, nowTs, hasData) {
  if (!hasData) return false;
  if (typeof lastBackupTs !== 'number' || !Number.isFinite(lastBackupTs)) return true;
  return nowTs - lastBackupTs >= WEEK_MS;
}

export async function restoreFromText(db, text) {
  if (typeof text !== 'string') return { ok: false, error: 'bad-json' };
  let dump;
  try {
    // Windows muharrirlari fayl boshiga BOM qo'yishi mumkin: JSON.parse uni qabul qilmaydi.
    dump = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'bad-json' };
  }
  try {
    await importAll(db, dump);
    return { ok: true };
  } catch {
    // importAll hamma narsani bitta tranzaksiyada qiladi, shuning uchun xatoda ma'lumot o'zgarmaydi.
    return { ok: false, error: 'bad-backup' };
  }
}
