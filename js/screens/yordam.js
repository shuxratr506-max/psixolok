// "Yordam": rasmiy manbadan tekshirilgan raqamlar (data/yordam.json). Tekshirilmagan raqam yozilmaydi.

import { registerScreen } from '../router.js';
import { esc } from '../util.js';

const telHref = (number) => `tel:${String(number).replace(/[^\d+]/g, '')}`;

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

registerScreen('yordam', async (root) => {
  let list = [];
  let failed = false;
  try {
    const res = await fetch('./data/yordam.json');
    if (!res.ok) throw new Error('yordam-load');
    list = await res.json();
  } catch {
    failed = true;
  }

  const countries = [...new Set(list.map((e) => e.country))];
  const blocks = countries
    .map((country) => {
      const rows = list
        .filter((e) => e.country === country)
        .map(
          (e) => `<div class="hot">
            <a class="n" href="${telHref(e.number)}" aria-label="${esc(e.name)}: ${esc(e.number)} raqamiga qo'ng'iroq">${esc(e.number)}</a>
            <span>${esc(e.name)}<br><small class="hint">${esc(e.hours)}</small><br><small class="hint">Manba: <a href="${esc(e.sourceUrl)}" target="_blank" rel="noopener">${esc(hostOf(e.sourceUrl))}</a>, tekshirilgan ${esc(e.checkedOn)}</small></span>
          </div>`,
        )
        .join('');
      const extra =
        country === "O'zbekiston"
          ? `<p class="small">Ruhiy yordam uchun O'zbekiston liniyasining raqamini rasmiy manbadan tasdiqlay olmadim, shuning uchun yozmadim. Xavf bo'lsa 112 yoki 103 ga qo'ng'iroq qiling.</p>`
          : '';
      return `<section class="card tight" aria-label="${esc(country)}"><p class="eyebrow teal" style="padding-top:16px">${esc(country.toUpperCase())}</p>${rows}${extra ? `<div style="padding:4px 0 16px">${extra}</div>` : ''}</section>`;
    })
    .join('');

  root.innerHTML = `
    <div class="head"><div><p class="sub">Siz yolg'iz emassiz</p><h1 tabindex="-1">Yordam</h1></div><a class="btn pill" href="#/bugun">Bugun</a></div>
    <div class="warnbox" role="note"><strong>Hozir xavf ostida bo'lsangiz</strong> yoki o'zingizga zarar yetkazish haqida o'ylayotgan bo'lsangiz: turgan joyingizdagi shoshilinch raqamga qo'ng'iroq qiling va yaqin odamingizga hozir ayting.</div>
    <p class="lead">Psixolok murabbiy, terapevt emas. Og'ir holatda mutaxassis (psixolog yoki shifokor) bilan gaplashing.</p>
    ${failed ? `<p class="err">Raqamlar ro'yxatini yuklab bo'lmadi. Sahifani qayta yuklang. Shoshilinch vaziyatda mahalliy shoshilinch raqamga qo'ng'iroq qiling.</p>` : blocks}
    <p class="small pad4">Raqamlar rasmiy yoki davlat manbasidan olingan, har birining yonida manba va tekshirilgan sana bor. Qo'ng'iroqdan oldin manbada qayta tekshirishingiz mumkin.</p>`;
});
