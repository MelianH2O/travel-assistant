import * as db from './db.js';
import * as M from './model.js';
import { icon } from './icons.js';

export const APP_VERSION = '0.3.0';

const DEFAULT_CATEGORIE = ['Cibo', 'Trasporti', 'Ingressi', 'Alloggio', 'Acquisti', 'Altro'];
const DEFAULT_METODI = ['Contanti', 'Carta', 'App di pagamento'];

const S = { arch: null, meta: null, prevMeta: null, settings: {}, spese: [], pendingBackup: null, lastImport: null, deleteArmed: null };
const $view = document.getElementById('view');

// ---------- utilità ----------
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl = v => esc(v);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
const nowISO = () => new Date().toISOString();

function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}

async function saveSettings() { await db.kvSet('impostazioni', S.settings); }

function today() { return M.todayIn(S.arch.fuso_orario, S.settings.data_simulata); }
function manualRates() { return ((S.settings.cambi_manuali || {})[S.arch.id_viaggio]) || {}; }
function rates() { return M.rateMap(S.arch, manualRates()); }
const langAttr = v => (v && M.isValidLang(v)) ? ` lang="${esc(v)}"` : '';
function speseViaggio() { return S.spese.filter(s => s.id_viaggio === S.arch.id_viaggio); }
function isDemoRate(r) { return S.arch.dimostrativo || /dimostr|demo/i.test(`${r.fonte} ${r.stato}`); }

function fmtDateTime(iso) {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)); } catch { return iso; }
}

// ---------- avvio ----------
async function init() {
  document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
  try {
    S.settings = (await db.kvGet('impostazioni')) || {};
    if (!S.settings.device_id) { S.settings.device_id = uuid(); S.settings.dispositivo = S.settings.dispositivo || 'iPhone'; await saveSettings(); }
    S.arch = (await db.kvGet('archivio')) || null;
    S.meta = (await db.kvGet('archivio_meta')) || null;
    S.prevMeta = (await db.kvGet('archivio_precedente_meta')) || null;
    S.spese = await db.speseAll();
    S.frasiMie = (await db.kvGet('frasi_personali')) || [];
    if (!S.settings.migrazione_03) {
      // Nella 0.2.x "ultimo_backup" veniva scritto all'avvio dell'esportazione, senza conferma:
      // non è una prova che il file sia stato salvato. Lo declasso e chiedo un nuovo backup.
      if (S.settings.ultimo_backup) { S.settings.ultima_esportazione = S.settings.ultima_esportazione || S.settings.ultimo_backup; delete S.settings.ultimo_backup; }
      S.settings.migrazione_03 = true;
      await saveSettings();
    }
    if (S.settings.cambi_manuali && Object.keys(S.settings.cambi_manuali).some(k => /^[A-Z]{3}$/.test(k))) {
      // 0.2.x salvava i tassi manuali senza viaggio: li assegno al viaggio che era attivo allora
      S.settings.cambi_manuali = M.normalizeManualRates(S.settings.cambi_manuali, S.arch?.id_viaggio, []);
      await saveSettings();
    }
  } catch (e) {
    $view.innerHTML = `<div class="notice err"><b>Archivio locale non accessibile.</b><br>${esc(e.message || e)}</div>`;
    return;
  }
  window.addEventListener('hashchange', render);
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  registerSW();
  render();
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const showUpdate = w => {
      const b = document.getElementById('banner');
      b.innerHTML = `<span>Nuova versione dell'app pronta. I tuoi dati restano dove sono.</span><button data-act="sw-update">Aggiorna</button>`;
      b.hidden = false; S.waitingSW = w;
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w); });
    });
  }).catch(() => {});
  let reloaded = false;
  // si ricarica SOLO se l'utente ha chiesto l'aggiornamento (al primo avvio il SW prende il controllo senza ricaricare)
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (S.updateRequested && !reloaded) { reloaded = true; location.reload(); } });
}

// ---------- routing ----------
function render() {
  const [route, arg, arg2] = location.hash.slice(1).split('/').map(decodeURIComponent);
  const tabbar = document.querySelector('.tabbar');
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (!S.arch) { tabbar.hidden = true; $view.innerHTML = viewWelcome(); return; }
  tabbar.hidden = false;
  const r = route || 'oggi';
  const tabOf = { oggi: 'oggi', programma: 'programma', hotel: 'hotel', soldi: 'soldi', spesa: 'soldi', altro: 'altro', frasi: 'altro', strumenti: 'altro', emergenze: 'altro', archivio: 'altro', impostazioni: 'altro' };
  document.querySelectorAll('.tabbar a').forEach(a => {
    if (a.dataset.tab === tabOf[r]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const views = {
    oggi: viewOggi, programma: () => viewProgramma(arg), hotel: () => arg ? viewHotel(arg) : viewHotelList(),
    soldi: () => viewSoldi(arg || 'converti'), spesa: () => viewSpesaForm(arg), altro: viewAltro, frasi: viewFrasi,
    strumenti: viewStrumenti, emergenze: viewEmergenze, archivio: viewArchivio, impostazioni: viewImpostazioni,
  };
  $view.innerHTML = (views[r] || viewOggi)();
  if (!arg2) window.scrollTo(0, 0);
  const strip = document.querySelector('.daystrip [aria-current="true"]');
  if (strip) strip.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (r === 'soldi' && (arg || 'converti') === 'converti') updateConverter();
  if (r === 'spesa') updateSpesaPreview();
  if (r === 'archivio') fillStorageInfo();
}

// ---------- viste ----------
function viewWelcome() {
  return `
  <h1>Travel Assistant</h1>
  <p class="muted">Nessun archivio di viaggio su questo telefono. Per il collaudo carica i dati dimostrativi: sono fittizi e sono inclusi nell'app, quindi funzionano anche offline.</p>
  <div class="stack" style="margin-top:22px">
    <button class="btn primary" data-act="load-demo">${icon('database')} Carica dati dimostrativi</button>
    <button class="btn" data-act="import-archive">${icon('upload')} Importa archivio JSON</button>
    <button class="btn" data-act="restore-backup">${icon('upload')} Ripristina da backup</button>
  </div>
  <p class="muted small" style="margin-top:10px">Telefono nuovo o app reinstallata? "Ripristina da backup" recupera archivio, spese e frasi da un backup esportato in precedenza.</p>
  ${importResultHTML()}
  ${backupPanelHTML()}
  <p class="muted small" style="margin-top:28px">Versione app ${APP_VERSION}</p>`;
}

function hotelCard(h, label, tone = 'blue') {
  if (!h) return '';
  return `<a class="row" href="#hotel/${encodeURIComponent(h.hotel_id)}">
    <span class="badge-ico bg-${tone}">${icon('bed')}</span>
    <span class="grow"><span class="sub">${esc(label)}</span><br><b>${esc(h.nome)}</b>${h.nome_cinese ? `<br><span class="zh">${esc(h.nome_cinese)}</span>` : ''}</span>
    <span class="chev">${icon('right')}</span></a>`;
}

function viewOggi() {
  const a = S.arch, t = today();
  const ctx = M.dayContext(a, t);
  const g = ctx.giorno;
  const { partenza, destinazione, trasferimento } = M.hotelsForDay(a, g);
  const domani = a.giorni[ctx.index + 1];
  let eyebrow;
  if (ctx.fase === 'prima') eyebrow = `Il viaggio inizia tra ${ctx.giorniAllInizio} giorn${ctx.giorniAllInizio === 1 ? 'o' : 'i'} · anteprima del giorno 1`;
  else if (ctx.fase === 'dopo') eyebrow = 'Viaggio concluso · ultimo giorno';
  else eyebrow = `Giorno ${ctx.index + 1} di ${ctx.totale} · ${M.formatDateLong(g.data)}`;

  const taxiTarget = destinazione || partenza;
  const unsaved = speseViaggio().filter(s => !S.settings.ultimo_backup || (s.modificata_il || '') > S.settings.ultimo_backup).length;

  return `
  ${a.dimostrativo ? `<div class="notice warn"><b>Dati dimostrativi.</b> Luoghi, hotel, indirizzi e cambi sono inventati per il collaudo.</div>` : ''}
  ${S.settings.data_simulata ? `<div class="notice warn">Data simulata attiva: ${esc(M.formatDateLong(S.settings.data_simulata))}. <a href="#impostazioni">Cambia</a></div>` : ''}
  <div class="eyebrow">${esc(eyebrow)}</div>
  <h1>${esc(g.zona_destinazione || a.viaggio)}</h1>
  ${ctx.fase !== 'durante' ? `<p class="muted small">${esc(M.formatDateLong(g.data))}</p>` : ''}

  ${(partenza || destinazione) ? `<div class="card tight" style="margin-top:14px">
    ${trasferimento ? hotelCard(partenza, 'Check-out', 'grey') + hotelCard(destinazione, 'Stanotte · check-in') : hotelCard(destinazione || partenza, destinazione ? 'Stanotte' : 'Check-out oggi')}
  </div>` : ''}
  ${taxiTarget ? `<button class="btn primary" data-act="taxi" data-id="${esc(taxiTarget.hotel_id)}">${icon('car')} Mostra al tassista</button>` : ''}

  <h2>Programma</h2>
  <a class="card accent-blue" href="#programma/${g.data}" style="display:block;color:inherit;text-decoration:none">
    ${g.programma ? `<p class="pre">${nl(g.programma)}</p>` : '<p class="muted">Nessun programma inserito.</p>'}
    ${g.spostamenti ? `<p class="small muted pre" style="margin-top:8px">${icon('arrow')} ${nl(g.spostamenti)}</p>` : ''}
  </a>
  ${domani ? `<a class="card" href="#programma/${domani.data}" style="display:block;color:inherit;text-decoration:none">
    <div class="sub muted small">Domani · ${esc(M.formatDateShort(domani.data))} · ${esc(domani.zona_destinazione)}</div>
    <div class="pre" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${nl(domani.programma || '—')}</div></a>` : ''}

  <h2>Accesso rapido</h2>
  <div class="quick">
    <a href="#soldi/converti"><span class="badge-ico bg-green">${icon('swap')}</span>Converti</a>
    <a href="#spesa/nuova"><span class="badge-ico bg-green">${icon('plus')}</span>Nuova spesa</a>
    <a href="#frasi"><span class="badge-ico bg-violet">${icon('speech')}</span>Frasario</a>
    <a href="#strumenti"><span class="badge-ico bg-violet">${icon('shortcut')}</span>Strumenti</a>
    <a class="wide" href="#emergenze"><span class="badge-ico bg-red">${icon('lifebuoy')}</span><span>Assistenza ed emergenze</span></a>
  </div>
  ${unsaved ? `<div class="notice warn" style="margin-top:14px">${unsaved} spes${unsaved === 1 ? 'a' : 'e'} non ancora in un backup. <a href="#archivio">Esporta backup</a></div>` : ''}
  <p class="muted small" style="margin-top:18px">Archivio: ${esc(a.viaggio)} · aggiornato ${esc(a.aggiornato_il ? fmtDateTime(a.aggiornato_il) : 'data non indicata')}</p>`;
}

function viewProgramma(sel) {
  const a = S.arch, t = today();
  const ctx = M.dayContext(a, t);
  const g = a.giorni.find(x => x.data === sel) || ctx.giorno;
  const i = a.giorni.indexOf(g);
  const prev = a.giorni[i - 1], next = a.giorni[i + 1];
  const { partenza, destinazione, trasferimento } = M.hotelsForDay(a, g);
  const docs = (a.documenti || []).filter(d => d.data === g.data);
  return `
  <div class="eyebrow">Programma · giorno ${i + 1} di ${a.giorni.length}</div>
  <h1 style="margin-bottom:14px">${esc(M.formatDateLong(g.data))}</h1>
  <div class="daystrip">
    ${a.giorni.map(d => {
      const [, , dd] = d.data.split('-');
      return `<a href="#programma/${d.data}/k" class="${d.data === t ? 'today' : ''}" aria-current="${d.data === g.data}">${esc(M.formatDateShort(d.data).split(' ')[0])}<b>${+dd}</b></a>`;
    }).join('')}
  </div>
  <div class="daynav">
    ${prev ? `<a class="btn" href="#programma/${prev.data}/k" aria-label="Giorno precedente">${icon('left')}</a>` : '<span class="btn" style="visibility:hidden"></span>'}
    <div class="title"><b>${esc(g.zona_destinazione)}</b>${g.data === t ? ' <span class="pill info">Oggi</span>' : ''}</div>
    ${next ? `<a class="btn" href="#programma/${next.data}/k" aria-label="Giorno successivo">${icon('right')}</a>` : '<span class="btn" style="visibility:hidden"></span>'}
  </div>
  <div class="card accent-blue"><h3>Programma</h3><p class="pre">${g.programma ? nl(g.programma) : '<span class="muted">—</span>'}</p></div>
  ${g.spostamenti ? `<div class="card"><h3>Spostamenti</h3><p class="pre">${nl(g.spostamenti)}</p></div>` : ''}
  ${g.note ? `<div class="card"><h3>Note</h3><p class="pre small">${nl(g.note)}</p></div>` : ''}
  ${(partenza || destinazione) ? `<h2>Hotel</h2><div class="card tight">${trasferimento ? hotelCard(partenza, 'Check-out', 'grey') + hotelCard(destinazione, 'Check-in') : hotelCard(destinazione || partenza, destinazione ? 'Notte' : 'Check-out')}</div>` : ''}
  ${docs.length ? `<h2>Documenti del giorno</h2><div class="card tight">${docs.map(docRow).join('')}</div>` : ''}
  <p class="muted small">Valuta del giorno: ${esc(g.valuta_predefinita || '—')}</p>`;
}

function docRow(d) {
  return `<div class="row"><span class="badge-ico bg-blue">${icon('file')}</span>
    <span class="grow"><b>${esc(d.titolo || d.documento_id)}</b><br><span class="sub">${esc([d.tipo, d.stato_file_locale].filter(Boolean).join(' · '))}</span></span></div>`;
}

function viewHotelList() {
  const a = S.arch, t = today();
  const { destinazione } = M.hotelsForDay(a, M.dayContext(a, t).giorno);
  return `
  <div class="eyebrow">${a.hotel.length} soggiorni</div><h1>Hotel</h1>
  <div class="card tight" style="margin-top:14px">
  ${a.hotel.map(h => `<a class="row" href="#hotel/${encodeURIComponent(h.hotel_id)}">
    <span class="badge-ico bg-blue">${icon('bed')}</span>
    <span class="grow"><b>${esc(h.nome)}</b>${destinazione && destinazione.hotel_id === h.hotel_id ? ' <span class="pill info">Stanotte</span>' : ''}<br>
      <span class="sub">${esc(h.citta)} · ${esc(h.check_in_data ? M.formatDateShort(h.check_in_data) : '?')} → ${esc(h.check_out_data ? M.formatDateShort(h.check_out_data) : '?')}</span></span>
    <span class="chev">${icon('right')}</span></a>`).join('')}
  </div>`;
}

function viewHotel(id) {
  const h = M.hotelById(S.arch, id);
  if (!h) return `<div class="empty">Hotel non trovato.</div>`;
  const notti = h.check_in_data && h.check_out_data ? M.daysBetween(h.check_in_data, h.check_out_data) : null;
  const statoOk = M.addressVerified(h);
  return `
  <a href="#hotel" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Hotel</a>
  <div class="eyebrow">${esc(h.citta)}</div>
  <h1>${esc(h.nome)}</h1>
  ${h.nome_cinese ? `<p class="zh-big" lang="zh-Hans">${esc(h.nome_cinese)}</p>` : ''}
  <button class="btn primary" data-act="taxi" data-id="${esc(h.hotel_id)}" style="margin:12px 0">${icon('car')} Mostra al tassista</button>
  <div class="card">
    <div class="sub muted small">Indirizzo in lingua locale ${h.stato_indirizzo ? `<span class="pill ${statoOk ? 'ok' : 'warn'}">${esc(h.stato_indirizzo)}</span>` : ''}</div>
    ${h.indirizzo_cinese ? `<p class="zh-big" lang="zh-Hans" style="font-size:22px;margin-top:6px">${esc(h.indirizzo_cinese)}</p>
      <button class="btn" data-act="copy" data-text="${esc(h.indirizzo_cinese)}" style="margin-top:6px">${icon('copy')} Copia indirizzo</button>` : '<p class="muted">Non inserito.</p>'}
    ${h.indirizzo_originale ? `<hr class="sep"><div class="sub muted small">Indirizzo traslitterato / originale</div><p>${esc(h.indirizzo_originale)}</p>` : ''}
  </div>
  <div class="card"><dl class="kv">
    <dt>Check-in</dt><dd>${esc(h.check_in_data ? M.formatDateLong(h.check_in_data) : '—')}</dd>
    <dt>Check-out</dt><dd>${esc(h.check_out_data ? M.formatDateLong(h.check_out_data) : '—')}</dd>
    ${notti !== null ? `<dt>Notti</dt><dd>${notti}</dd>` : ''}
    <dt>Telefono</dt><dd>${h.telefono ? `<a href="tel:${esc(h.telefono.replace(/[^\d+]/g, ''))}">${esc(h.telefono)}</a>` : '—'}</dd>
  </dl></div>
  ${h.dettagli_prenotazione ? `<h2>Prenotazione</h2><div class="card"><p class="pre small">${nl(h.dettagli_prenotazione)}</p></div>` : ''}`;
}

function openTaxi(id) {
  const h = M.hotelById(S.arch, id);
  if (!h) return;
  const o = document.getElementById('overlay');
  o.className = 'overlay';
  o.innerHTML = `
    <button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button>
    ${h.indirizzo_cinese ? (M.addressVerified(h) ? '' : `<p class="taxi-warn">Indirizzo NON verificato${h.stato_indirizzo ? ' (' + esc(h.stato_indirizzo) + ')' : ''}: confrontalo con la prenotazione.</p>`) : '<p class="taxi-warn">Indirizzo in lingua locale non disponibile: mostro quello originale.</p>'}
    <div class="taxi-name zh" lang="zh-Hans">${esc(h.nome_cinese || h.nome)}</div>
    <div class="taxi-addr zh" lang="zh-Hans">${esc(h.indirizzo_cinese || h.indirizzo_originale || '—')}</div>
    ${h.telefono ? `<div class="taxi-tel">${esc(h.telefono)}</div>` : ''}
    <div class="taxi-latin">${esc(h.nome)}${h.indirizzo_originale && h.indirizzo_cinese ? '<br>' + esc(h.indirizzo_originale) : ''}</div>
    <div class="tools">${h.telefono ? `<button data-act="tel" data-tel="${esc(h.telefono)}">Chiama hotel</button>` : ''}<button data-act="close-overlay">Chiudi</button></div>`;
  o.hidden = false;
  requestWakeLock();
}

async function requestWakeLock() {
  try { if ('wakeLock' in navigator) S.wakeLock = await navigator.wakeLock.request('screen'); } catch { /* non supportato: nessun problema */ }
}
function closeOverlay() {
  const o = document.getElementById('overlay'); o.hidden = true; o.innerHTML = '';
  try { S.wakeLock && S.wakeLock.release(); } catch {} S.wakeLock = null;
  try { speechSynthesis.cancel(); } catch {}
}

// ---------- soldi ----------
function seg(cur) {
  const items = [['converti', 'Converti'], ['spese', 'Spese'], ['riepilogo', 'Riepilogo']];
  return `<nav class="seg">${items.map(([k, l]) => `<a href="#soldi/${k}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}

function viewSoldi(sub) {
  const head = `<div class="eyebrow c-green">Denaro</div><h1 style="margin-bottom:14px">${sub === 'converti' ? 'Convertitore' : sub === 'spese' ? 'Spese' : 'Riepilogo'}</h1>${seg(sub)}`;
  if (sub === 'spese') return head + viewSpeseList();
  if (sub === 'riepilogo') return head + viewRiepilogo();
  return head + viewConverti();
}

function localCurrency() {
  const g = M.dayContext(S.arch, today()).giorno;
  const r = rates();
  if (g.valuta_predefinita && r[g.valuta_predefinita]) return g.valuta_predefinita;
  return Object.keys(r).find(k => k !== 'EUR') || 'EUR';
}

function viewConverti() {
  const r = rates();
  const from = S.convFrom && r[S.convFrom] ? S.convFrom : localCurrency();
  S.convFrom = from;
  return `
  <label class="field"><span>Importo</span><input id="conv-amt" class="amount-input" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(S.convAmt || '')}"></label>
  <div class="chips" style="margin-bottom:16px">${Object.keys(r).map(k => `<button class="chip green" data-act="conv-from" data-cur="${k}" aria-pressed="${k === from}">${k}</button>`).join('')}</div>
  <div class="card tight" id="conv-out"></div>
  <div class="notice warn small">Cambio <b>indicativo</b>. Il costo effettivo dipende da carta, app di pagamento, commissioni e cambio applicato al momento dell'addebito.</div>
  <h2>Tassi in uso</h2>
  <div class="card tight">${Object.values(r).filter(c => c.valuta !== 'EUR').map(c => `
    <div class="row"><span class="grow"><b>1 EUR = ${c.unita_per_1_eur ? esc(String(c.unita_per_1_eur).replace('.', ',')) : '—'} ${esc(c.valuta)}</b>
      ${c.unita_per_1_eur && isDemoRate(c) ? ' <span class="pill danger">DIMOSTRATIVO</span>' : ''}${!c.unita_per_1_eur ? ' <span class="pill warn">mancante</span>' : ''}
      ${c.manuale ? ' <span class="pill info">manuale</span>' : ''}
      <br><span class="sub">${esc([c.fonte, c.data_aggiornamento && 'agg. ' + c.data_aggiornamento, c.stato].filter(Boolean).join(' · ') || 'fonte non indicata')}</span>
      ${c.manualeSuperato ? '<br><span class="sub">Il tuo tasso manuale è più vecchio di quello dell\'archivio: uso l\'archivio.</span>' : ''}</span>
      <button class="chip" data-act="rate-edit" data-cur="${esc(c.valuta)}">Modifica</button></div>`).join('')}
  </div>
  <div id="rate-form"></div>
  <p class="muted small">Un tasso inserito a mano vale solo per questo viaggio e finché l'archivio non porta un tasso con data più recente.</p>`;
}

function updateConverter() {
  const out = document.getElementById('conv-out');
  if (!out) return;
  const r = rates(), amt = M.parseAmount(S.convAmt || '');
  const from = S.convFrom;
  out.innerHTML = Object.keys(r).filter(k => k !== from).map(k => {
    const v = isFinite(amt) ? M.convert(amt, from, k, r) : null;
    return `<div class="row"><span class="grow muted">${k}</span><span class="spesa-amt" style="font-size:24px">${isFinite(amt) ? M.fmtMoney(v) : '—'}</span></div>`;
  }).join('') || '<div class="row muted">Nessuna altra valuta.</div>';
}

function viewSpeseList() {
  const list = speseViaggio().filter(s => !s.eliminata).sort((a, b) => (b.data_locale + b.ora_locale).localeCompare(a.data_locale + a.ora_locale));
  const byDay = new Map();
  list.forEach(s => { if (!byDay.has(s.data_locale)) byDay.set(s.data_locale, []); byDay.get(s.data_locale).push(s); });
  return `
  <a class="btn green" href="#spesa/nuova">${icon('plus')} Nuova spesa</a>
  ${list.length ? [...byDay.entries()].map(([d, arr]) => `<h2>${esc(M.formatDateLong(d))}</h2><div class="card tight">${arr.map(spesaRow).join('')}</div>`).join('')
    : '<div class="empty">Ancora nessuna spesa registrata.</div>'}`;
}

function spesaRow(s) {
  return `<a class="row" href="#spesa/${encodeURIComponent(s.id)}">
    <span class="grow"><b>${esc(s.descrizione || s.categoria)}</b>${s.tipo_spesa === 'prenotazione' ? ' <span class="pill neutral">Prenotazione</span>' : ''}<br>
    <span class="sub">${esc([s.ora_locale, s.categoria, s.metodo_pagamento, s.dispositivo].filter(Boolean).join(' · '))}</span></span>
    <span class="spesa-amt">${M.fmtMoney(s.importo_originale, s.valuta)}<br><span class="sub">${s.valuta === 'EUR' ? '' : '≈ ' + M.fmtMoney(s.importo_eur_stimato, 'EUR')}</span></span></a>`;
}

function viewRiepilogo() {
  const sm = M.summarize(speseViaggio());
  if (!sm.n) return '<div class="empty">Nessuna spesa da riepilogare.</div>';
  const max = Math.max(...sm.perCategoria.map(x => x[1]), 1);
  const block = (title, arr, bars) => `<h2>${title}</h2><div class="card tight">${arr.map(([k, v]) => `<div class="row"><span class="grow">${esc(k)}${bars ? `<div class="bar" style="width:${Math.max(4, v / max * 100)}%"></div>` : ''}</span><span class="spesa-amt">${M.fmtMoney(v, 'EUR')}</span></div>`).join('')}</div>`;
  return `
  <div class="card accent-green">
    <div class="muted small">Totale stimato in euro · ${sm.n} registrazion${sm.n === 1 ? 'e' : 'i'}</div>
    <div class="total">${M.fmtMoney(sm.totale, 'EUR')}</div>
    <dl class="kv" style="margin-top:8px"><dt>Durante il viaggio</dt><dd>${M.fmtMoney(sm.totaleViaggio, 'EUR')}</dd><dt>Prenotazioni già pagate</dt><dd>${M.fmtMoney(sm.totalePrenotazioni, 'EUR')}</dd></dl>
  </div>
  ${sm.senzaCambio ? `<div class="notice warn">${sm.senzaCambio} spese senza tasso di cambio: escluse dai totali in euro.</div>` : ''}
  <p class="muted small">Gli importi in euro sono stimati con il tasso registrato al momento della spesa, non con l'addebito reale.</p>
  ${block('Per categoria', sm.perCategoria, true)}
  ${block('Per giorno (durante il viaggio)', sm.perGiorno.map(([d, v]) => [M.formatDateShort(d), v]))}
  ${block('Per metodo di pagamento', sm.perMetodo)}`;
}

function viewSpesaForm(id) {
  const a = S.arch;
  const existing = id && id !== 'nuova' ? S.spese.find(s => s.id === id) : null;
  const r = rates();
  const cats = a.categorie_spesa || DEFAULT_CATEGORIE;
  const mets = a.metodi_pagamento || DEFAULT_METODI;
  const g = M.dayContext(a, today()).giorno;
  const f = S.form = existing ? { ...existing } : {
    id: null, _draftId: uuid(), valuta: localCurrency(), categoria: cats[0], metodo_pagamento: mets[0], tipo_spesa: 'viaggio',
    data_locale: today(), ora_locale: M.nowTimeIn(a.fuso_orario), localita: g.zona_destinazione || '', descrizione: '', importo_originale: '', riferimento_prenotazione: '', note: '',
  };
  S.formDirty = false; S.saving = false;
  const chips = (field, arr) => `<div class="chips">${arr.map(v => `<button class="chip green" data-act="form-chip" data-field="${field}" data-val="${esc(v)}" aria-pressed="${f[field] === v}">${esc(v)}</button>`).join('')}</div>`;
  return `
  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
    <a href="#soldi/spese" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Spese</a>
    ${existing ? `<button class="btn" data-act="delete-spesa" style="width:auto;min-height:40px;color:var(--red)">Elimina</button>` : ''}
  </div>
  <h1 style="margin-bottom:16px">${existing ? 'Modifica spesa' : 'Nuova spesa'}</h1>
  <label class="field"><span>Importo</span><input id="f-importo" data-field="importo_originale" class="amount-input" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(existing ? Number(f.importo_originale).toFixed(2).replace('.', ',') : '')}"></label>
  <div class="field"><span class="muted small" style="margin:0 4px 6px;display:block">Valuta</span>${chips('valuta', Object.keys(r))}</div>
  <p class="muted small" id="f-preview" style="margin:-4px 4px 14px"></p>
  <div class="field"><span class="muted small" style="margin:0 4px 6px;display:block">Categoria</span>${chips('categoria', cats)}</div>
  <label class="field"><span>Descrizione</span><input data-field="descrizione" value="${esc(f.descrizione)}" placeholder="Facoltativa" autocomplete="off"></label>
  <div class="field"><span class="muted small" style="margin:0 4px 6px;display:block">Pagato con</span>${chips('metodo_pagamento', mets)}</div>
  <div class="field"><span class="muted small" style="margin:0 4px 6px;display:block">Tipo</span>
    <div class="chips"><button class="chip green" data-act="form-chip" data-field="tipo_spesa" data-val="viaggio" aria-pressed="${f.tipo_spesa !== 'prenotazione'}">Durante il viaggio</button>
    <button class="chip green" data-act="form-chip" data-field="tipo_spesa" data-val="prenotazione" aria-pressed="${f.tipo_spesa === 'prenotazione'}">Prenotazione già pagata</button></div></div>
  <div class="grid2">
    <label class="field"><span>Data</span><input type="date" data-field="data_locale" value="${esc(f.data_locale)}"></label>
    <label class="field"><span>Ora</span><input type="time" data-field="ora_locale" value="${esc(f.ora_locale)}"></label>
  </div>
  <label class="field"><span>Località</span><input data-field="localita" value="${esc(f.localita)}" autocomplete="off"></label>
  <details class="more" ${f.riferimento_prenotazione || f.note ? 'open' : ''}><summary>Riferimento e note</summary>
  <label class="field"><span>Riferimento prenotazione</span><input data-field="riferimento_prenotazione" value="${esc(f.riferimento_prenotazione || '')}" placeholder="Facoltativo" autocomplete="off"></label>
  <label class="field"><span>Note</span><textarea data-field="note">${esc(f.note || '')}</textarea></label></details>
  <div id="f-error"></div>
  <button class="btn green" data-act="save-spesa">${icon('check')} Salva spesa</button>
  ${existing ? `<p class="muted small" style="margin-top:12px">Registrata il ${esc(fmtDateTime(existing.creata_il))} su ${esc(existing.dispositivo || '—')}. Tasso salvato: ${existing.unita_per_1_eur ?? '—'} ${esc(existing.valuta)} per 1 EUR.</p>` : ''}`;
}

function updateSpesaPreview() {
  const p = document.getElementById('f-preview');
  if (!p || !S.form) return;
  const f = S.form, amt = M.parseAmount(f.importo_originale);
  const r = rates();
  const rate = f.id && S.spese.find(s => s.id === f.id)?.valuta === f.valuta ? f.unita_per_1_eur : r[f.valuta]?.unita_per_1_eur;
  if (f.valuta === 'EUR') { p.textContent = ''; return; }
  if (!rate) { p.innerHTML = '<span class="pill warn">Tasso mancante</span> la spesa verrà salvata senza stima in euro.'; return; }
  p.innerHTML = `≈ ${M.fmtMoney(isFinite(amt) ? amt / rate : null, 'EUR')} · tasso ${esc(String(rate).replace('.', ','))} ${esc(f.valuta)}/EUR${isDemoRate(r[f.valuta] || {}) ? ' <span class="pill danger">DIMOSTRATIVO</span>' : ''}`;
}

async function saveSpesa(btn) {
  if (S.saving) return; // tocchi ravvicinati: un solo salvataggio
  const f = S.form, amt = M.parseAmount(f.importo_originale);
  const err = document.getElementById('f-error');
  if (!isFinite(amt) || amt <= 0) { err.innerHTML = '<div class="notice err">Inserisci un importo valido (es. 35 oppure 35,50).</div>'; document.getElementById('f-importo').focus(); return; }
  const existing = f.id ? S.spese.find(s => s.id === f.id) : null;
  const r = rates();
  const keepRate = existing && existing.valuta === f.valuta && existing.unita_per_1_eur;
  const rate = f.valuta === 'EUR' ? 1 : (keepRate ? existing.unita_per_1_eur : (r[f.valuta]?.unita_per_1_eur || null));
  const now = nowISO();
  const s = {
    ...(existing || {}), ...f,
    id: existing ? existing.id : f._draftId, id_viaggio: existing ? existing.id_viaggio : S.arch.id_viaggio,
    importo_originale: Math.round(amt * 100) / 100, unita_per_1_eur: rate,
    importo_eur_stimato: rate ? Math.round(amt / rate * 100) / 100 : null,
    fonte_cambio: rate ? (keepRate ? existing.fonte_cambio : (r[f.valuta]?.fonte || '')) : '',
    ricevuta_file: existing?.ricevuta_file || '',
    dispositivo: existing ? existing.dispositivo : (S.settings.dispositivo || 'iPhone'), device_id: existing ? existing.device_id : S.settings.device_id,
    creata_il: existing ? existing.creata_il : now, modificata_il: now, eliminata: false,
  };
  delete s._draftId;
  S.saving = true; if (btn) btn.disabled = true;
  try {
    await db.spesaPut(s); // stesso id a ogni tentativo: un secondo salvataggio sovrascrive, non duplica
  } catch (e) { S.saving = false; if (btn) btn.disabled = false; err.innerHTML = `<div class="notice err">Salvataggio non riuscito: ${esc(e.message || e)}</div>`; return; }
  S.formDirty = false;
  const i = S.spese.findIndex(x => x.id === s.id);
  if (i >= 0) S.spese[i] = s; else S.spese.push(s);
  toast(existing ? 'Spesa aggiornata' : 'Spesa salvata sul telefono');
  requestPersistence();
  location.hash = '#soldi/spese';
}

async function deleteSpesa(btn) {
  if (S.deleteArmed !== S.form.id) { S.deleteArmed = S.form.id; btn.textContent = 'Conferma eliminazione'; btn.className = 'btn red'; btn.style.color = '#fff'; return; }
  const s = { ...S.spese.find(x => x.id === S.form.id), eliminata: true, modificata_il: nowISO() };
  await db.spesaPut(s); // eliminazione "soft": resta traccia per la futura sincronizzazione
  S.spese[S.spese.findIndex(x => x.id === s.id)] = s;
  S.deleteArmed = null;
  toast('Spesa eliminata');
  location.hash = '#soldi/spese';
}

// ---------- altro ----------
function viewAltro() {
  const row = (href, ic, tone, title, sub) => `<a class="row" href="${href}"><span class="badge-ico bg-${tone}">${icon(ic)}</span><span class="grow"><b>${title}</b>${sub ? `<br><span class="sub">${sub}</span>` : ''}</span><span class="chev">${icon('right')}</span></a>`;
  return `
  <h1 style="margin-bottom:14px">Altro</h1>
  <div class="card tight">${row('#emergenze', 'lifebuoy', 'red', 'Assistenza ed emergenze', 'Numeri, consolato, assicurazione, hotel')}</div>
  <h2>Strumenti</h2>
  <div class="card tight">
    ${row('#frasi', 'speech', 'violet', 'Frasario', `${(S.arch.frasi || []).length} frasi`)}
    ${row('#strumenti', 'shortcut', 'violet', 'Comandi Rapidi e app', 'Controllo IP e collegamenti')}
  </div>
  <h2>Dati</h2>
  <div class="card tight">
    ${row('#archivio', 'database', 'grey', 'Archivio e backup', 'Importa, esporta, ripristina')}
    ${row('#impostazioni', 'gear', 'grey', 'Impostazioni', 'Nome dispositivo, data simulata')}
  </div>
  <p class="muted small">Versione app ${APP_VERSION} · ${navigator.onLine ? 'online' : 'offline'}</p>`;
}

function lingue() {
  const a = S.arch;
  if (Array.isArray(a.lingue) && a.lingue.length) return a.lingue;
  // compatibilità con le colonne della scheda APP_FRASI
  return [{ campo: 'cinese_semplificato', etichetta: 'Semplificato', bcp47: 'zh-CN', html: 'zh-Hans' }, { campo: 'cinese_tradizionale', etichetta: 'Tradizionale', bcp47: 'zh-HK', html: 'zh-Hant' }];
}

function viewFrasi() {
  const fr = S.arch.frasi || [];
  const L = lingue();
  const cats = [...new Set(fr.map(f => f.categoria || 'Varie'))];
  return `
  <a href="#altro" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Altro</a>
  <div class="eyebrow c-violet">Strumenti</div><h1 style="margin-bottom:6px">Frasario</h1>
  ${viewTraduttore()}
  ${S.frasiMie.length ? `<h2>Le mie frasi</h2><div class="card tight">${S.frasiMie.map(f => `
    <button class="row" data-act="my-phrase" data-id="${esc(f.id)}"><span class="grow"><b>${esc(f.italiano)}</b><br><span class="zh" style="font-size:20px">${esc(f.traduzione)}</span></span><span class="chev">${icon('right')}</span></button>`).join('')}</div>` : ''}
  <p class="muted small" style="margin-top:14px">Tocca una frase per mostrarla a schermo intero.</p>
  ${cats.map(c => `<h2>${esc(c)}</h2><div class="card tight">${fr.filter(f => (f.categoria || 'Varie') === c).map(f => `
    <button class="row" data-act="phrase" data-id="${esc(f.frase_id)}"><span class="grow"><b>${esc(f.italiano)}</b><br><span class="zh"${langAttr(L[0].html)} style="font-size:20px">${esc(f[L[0].campo] || '')}</span></span><span class="chev">${icon('right')}</span></button>`).join('')}</div>`).join('') || '<div class="empty">Nessuna frase nell\'archivio.</div>'}`;
}

function openPhrase(id) {
  const f = (S.arch.frasi || []).find(x => String(x.frase_id) === id);
  if (!f) return;
  const L = lingue();
  const main = f[L[0].campo] || '', alt = L[1] ? f[L[1].campo] || '' : '';
  const o = document.getElementById('overlay');
  o.className = 'overlay';
  o.innerHTML = `
    <button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button>
    <div class="phrase-main zh"${langAttr(L[0].html)}>${esc(main)}</div>
    ${alt && alt !== main ? `<div class="phrase-alt"${langAttr(L[1].html)}>${esc(alt)} <span style="font-size:15px;color:#777">${esc(L[1].etichetta)}</span></div>` : ''}
    <div class="phrase-it">${esc(f.italiano)}</div>
    <div class="tools">
      <button data-act="copy" data-text="${esc(main)}">Copia</button>
      <button data-act="speak" data-text="${esc(main)}" data-lang="${esc(M.isValidLang(L[0].bcp47) ? L[0].bcp47 : '')}">Pronuncia</button>
      ${alt && L[1].bcp47 ? `<button data-act="speak" data-text="${esc(alt)}" data-lang="${esc(M.isValidLang(L[1].bcp47) ? L[1].bcp47 : '')}">${esc(L[1].etichetta)}</button>` : ''}
    </div>
    <p id="speak-msg" style="font-size:14px;color:#666;margin-top:10px"></p>`;
  o.hidden = false;
  requestWakeLock();
}

function speak(text, lang) {
  const msg = document.getElementById('speak-msg');
  if (!('speechSynthesis' in window)) { msg.textContent = 'Sintesi vocale non disponibile su questo dispositivo.'; return; }
  const voices = speechSynthesis.getVoices();
  const base = lang.split('-')[0];
  const v = voices.find(x => x.lang.replace('_', '-') === lang) || voices.find(x => x.lang.startsWith(base));
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = 0.85; if (v) u.voice = v;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
  msg.textContent = v ? `Voce: ${v.name} (${v.lang})${v.localService ? ' · locale' : ''}` : `Nessuna voce ${lang} trovata: se non senti nulla, scarica una voce cinese in Impostazioni › Accessibilità › Contenuto letto.`;
}

function traduttoreCfg() {
  const t = S.arch.traduttore;
  return t && t.comando ? t : null;
}

function viewTraduttore() {
  const t = traduttoreCfg();
  if (!t) return `<div class="card"><h3>Traduttore</h3><p class="muted small">Non configurato: l'archivio non indica il nome del Comando Rapido da usare ("traduttore").</p></div>`;
  return `<div class="card">
    <h3>Traduci una frase</h3>
    <label class="field" style="margin:8px 0 10px"><span>${esc(t.etichetta_origine || 'Testo da tradurre')}</span>
      <textarea id="tr-text" placeholder="Scrivi qui…" style="min-height:70px">${esc(S.settings.tr_ultimo || '')}</textarea></label>
    <div class="btn-row" style="margin-top:0">
      <button class="btn violet" data-act="tr-run">${icon('speech')} Traduci</button>
      <button class="btn" data-act="tr-paste">${icon('copy')} Incolla traduzione</button>
    </div>
    <p class="muted small" style="margin-top:10px">"Traduci" apre il comando "${esc(t.comando)}", che copia la traduzione. Tornata qui, tocca "Incolla traduzione" per vederla grande e salvarla.</p>
  </div>`;
}

async function runTranslate() {
  const t = traduttoreCfg();
  const text = (document.getElementById('tr-text').value || '').trim();
  if (!text) return toast('Scrivi prima una frase');
  S.settings.tr_ultimo = text; await saveSettings();
  location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(t.comando) + '&input=text&text=' + encodeURIComponent(text);
}

async function pasteTranslation() {
  let tr = '';
  try { tr = (await navigator.clipboard.readText() || '').trim(); } catch { return toast('Non riesco a leggere gli appunti: consenti "Incolla" quando iOS lo chiede'); }
  if (!tr) return toast('Gli appunti sono vuoti');
  const it = (document.getElementById('tr-text')?.value || S.settings.tr_ultimo || '').trim();
  if (tr === it) return toast('Negli appunti c\'è ancora il testo originale: il comando non ha copiato la traduzione');
  showTranslation({ id: null, italiano: it, traduzione: tr });
}

function showTranslation(f) {
  const t = traduttoreCfg() || {};
  const o = document.getElementById('overlay');
  o.className = 'overlay';
  o.innerHTML = `
    <button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button>
    <div class="phrase-main zh">${esc(f.traduzione)}</div>
    <div class="phrase-it">${esc(f.italiano)}</div>
    <p style="font-size:14px;color:#777;margin-top:10px">Traduzione automatica: verificala per cose importanti (allergie, indirizzi, salute).</p>
    <div class="tools">
      <button data-act="copy" data-text="${esc(f.traduzione)}">Copia</button>
      <button data-act="speak" data-text="${esc(f.traduzione)}" data-lang="${esc(M.isValidLang(t.bcp47) ? t.bcp47 : 'zh-CN')}">Pronuncia</button>
      ${f.id ? `<button data-act="my-phrase-del" data-id="${esc(f.id)}">Elimina</button>` : `<button data-act="my-phrase-save">Salva</button>`}
    </div>
    <p id="speak-msg" style="font-size:14px;color:#666;margin-top:10px"></p>`;
  S.pendingPhrase = f;
  o.hidden = false;
  requestWakeLock();
}

async function savePhrase() {
  const f = S.pendingPhrase; if (!f) return;
  const rec = { id: uuid(), italiano: f.italiano, traduzione: f.traduzione, creata_il: nowISO(), id_viaggio: S.arch.id_viaggio };
  S.frasiMie = [rec, ...S.frasiMie];
  await db.kvSet('frasi_personali', S.frasiMie);
  closeOverlay(); toast('Salvata in "Le mie frasi"'); render();
}

async function deletePhrase(id) {
  S.frasiMie = S.frasiMie.filter(f => f.id !== id);
  await db.kvSet('frasi_personali', S.frasiMie);
  closeOverlay(); toast('Frase eliminata'); render();
}

function viewStrumenti() {
  const links = S.arch.collegamenti || [];
  return `
  <a href="#altro" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Altro</a>
  <div class="eyebrow c-violet">Strumenti</div><h1 style="margin-bottom:14px">Comandi Rapidi e app</h1>
  ${links.length ? `<div class="card tight">${links.map(l => { const u = M.safeUrl(l.url); return u ? `<a class="row" href="${esc(u)}"><span class="badge-ico bg-violet">${icon(u.startsWith('shortcuts:') ? 'shortcut' : 'link')}</span><span class="grow"><b>${esc(l.titolo)}</b>${l.descrizione ? `<br><span class="sub">${esc(l.descrizione)}</span>` : ''}</span><span class="chev">${icon('right')}</span></a>` : `<div class="row muted">${esc(l.titolo)}: collegamento non consentito</div>`; }).join('')}</div>`
    : '<div class="empty">Nessun collegamento nell\'archivio.</div>'}
  <p class="muted small">I collegamenti "shortcuts://" aprono l'app Comandi Rapidi ed eseguono il comando con quel nome esatto. Alla fine resti in Comandi Rapidi: per tornare qui usa lo scorrimento tra le app.</p>`;
}

function viewEmergenze() {
  const a = S.arch, g = M.dayContext(a, today()).giorno;
  const cont = a.contatti || [];
  const zone = [...new Set(cont.map(c => c.zona || 'Generale'))].sort((x, y) => (y === g.zona_destinazione) - (x === g.zona_destinazione));
  const telLink = t => `<a href="tel:${esc(String(t).replace(/[^\d+]/g, ''))}" class="btn red" style="width:auto;min-height:44px;padding:0 14px">${icon('phone')} ${esc(t)}</a>`;
  return `
  <a href="#altro" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Altro</a>
  <div class="eyebrow c-red">Assistenza</div><h1 style="margin-bottom:14px">Emergenze</h1>
  ${zone.map(z => `<h2>${esc(z)}${z === g.zona_destinazione ? ' · dove sei oggi' : ''}</h2><div class="card tight">${cont.filter(c => (c.zona || 'Generale') === z).map(c => `
    <div class="row" style="flex-wrap:wrap"><span class="grow"><span class="sub">${esc(c.tipo)}</span><br><b>${esc(c.nome)}</b>
      ${c.stato_verifica ? ` <span class="pill ${/^verificat/i.test(c.stato_verifica) ? 'ok' : 'warn'}">${esc(c.stato_verifica)}</span>` : ''}
      ${c.note ? `<br><span class="sub">${esc(c.note)}</span>` : ''}</span>
      ${c.telefono ? telLink(c.telefono) : ''}</div>`).join('')}</div>`).join('') || '<div class="empty">Nessun contatto nell\'archivio.</div>'}
  <h2>Hotel</h2>
  <div class="card tight">${a.hotel.map(h => `<div class="row"><span class="grow"><b>${esc(h.nome)}</b><br><span class="sub">${esc(h.citta)}</span></span>${h.telefono ? telLink(h.telefono) : '<span class="muted small">tel. mancante</span>'}</div>`).join('')}</div>`;
}

function importResultHTML() {
  const r = S.lastImport;
  if (!r) return '';
  if (!r.ok) return `<div class="notice err" style="margin-top:16px"><b>File non importato.</b> I dati già presenti non sono stati toccati.<ul>${r.errori.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>`;
  return `<div class="notice ok" style="margin-top:16px"><b>${esc(r.msg)}</b>${r.avvisi?.length ? `<ul>${r.avvisi.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}</div>`;
}

function backupPanelHTML() {
  const pb = S.pendingBackup;
  if (!pb) return '';
  const nuovo = !S.arch;
  return `<div class="notice warn" style="margin-top:12px"><b>Backup letto:</b> ${pb.spese.length} spese, ${pb.frasi.length} frasi personali, creato ${esc(fmtDateTime(pb.creato_il))} su ${esc(pb.dispositivo || '—')}${pb.archivio ? `, archivio "${esc(pb.archivio.viaggio)}"` : ', senza archivio'}.
    Le spese vengono <b>unite</b> a quelle presenti, senza duplicati.
    <div class="stack" style="margin-top:10px">
      ${nuovo ? `<button class="btn green" data-act="restore-confirm" data-arch="1">Ripristina tutto</button>`
        : `<button class="btn green" data-act="restore-confirm" data-arch="0">Unisci le spese</button>
           ${pb.archivio ? '<button class="btn" data-act="restore-confirm" data-arch="1">Unisci le spese e ripristina anche l\'archivio</button>' : ''}`}
      <button class="btn ghost" data-act="restore-cancel">Annulla</button></div></div>`;
}

function viewArchivio() {
  const a = S.arch, m = S.meta || {};
  const nSpese = S.spese.filter(s => !s.eliminata).length;
  const pb = S.pendingBackup;
  return `
  <a href="#altro" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Altro</a>
  <h1 style="margin-bottom:14px">Archivio e backup</h1>
  ${importResultHTML()}
  <h2>Archivio del viaggio</h2>
  <div class="card"><dl class="kv">
    <dt>Viaggio</dt><dd>${esc(a.viaggio)}${a.dimostrativo ? ' <span class="pill danger">DEMO</span>' : ''}</dd>
    <dt>Generato</dt><dd>${esc(a.aggiornato_il ? fmtDateTime(a.aggiornato_il) : '—')}</dd>
    <dt>Importato</dt><dd>${esc(fmtDateTime(m.importato_il))}</dd>
    <dt>Origine</dt><dd>${esc(m.origine || '—')}</dd>
    <dt>Contenuto</dt><dd>${a.giorni.length} giorni · ${a.hotel.length} hotel · ${(a.frasi || []).length} frasi · ${(a.contatti || []).length} contatti</dd>
  </dl>
  <div class="stack" style="margin-top:14px">
    <button class="btn primary" data-act="import-archive">${icon('upload')} Importa archivio aggiornato</button>
    ${a.dimostrativo ? `<button class="btn" data-act="load-demo">Ricarica i dati dimostrativi dell'app</button>` : ''}
    ${S.prevMeta ? `<button class="btn" data-act="restore-prev">Torna all'archivio precedente</button><p class="muted small">Precedente: ${esc(S.prevMeta.nome || '')} importato ${esc(fmtDateTime(S.prevMeta.importato_il))}</p>` : ''}
  </div></div>
  <p class="muted small">L'import sostituisce solo itinerario, hotel, frasi, contatti e cambi. Le spese registrate restano sempre.</p>

  <h2>Backup completo</h2>
  <div class="card">
    <p>${nSpese} spese su questo telefono. Ultimo backup confermato: <b>${esc(S.settings.ultimo_backup ? fmtDateTime(S.settings.ultimo_backup) : 'mai')}</b>
    ${S.settings.ultima_esportazione && S.settings.ultima_esportazione !== S.settings.ultimo_backup ? `<br><span class="muted small">Ultima esportazione avviata ma non confermata: ${esc(fmtDateTime(S.settings.ultima_esportazione))}</span>` : ''}</p>
    ${S.backupDaConfermare ? `<div class="notice warn"><b>Hai salvato il file del backup?</b> Conferma solo se lo vedi in File o se l'hai inviato.
      <div class="btn-row"><button class="btn green" data-act="backup-saved">Sì, salvato</button><button class="btn" data-act="backup-not-saved">No</button></div></div>` : ''}
    <div class="stack" style="margin-top:10px">
      <button class="btn green" data-act="export-backup">${icon('download')} Esporta backup (JSON)</button>
      <button class="btn" data-act="export-csv">${icon('download')} Esporta spese (CSV per Fogli)</button>
      <button class="btn" data-act="restore-backup">${icon('upload')} Ripristina da backup</button>
    </div>
    ${backupPanelHTML()}
  </div>
  <p class="muted small">Salva il backup nell'app File (Su iPhone) o inviatelo tra voi. È il paracadute se iOS cancella i dati del sito o se l'icona viene rimossa.</p>

  <h2>Spazio locale</h2>
  <div class="card" id="storage-info"><p class="muted">Verifica in corso…</p></div>`;
}

async function fillStorageInfo() {
  const el = document.getElementById('storage-info');
  if (!el) return;
  let persisted = null, est = null;
  try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch {}
  try { est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch {}
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  el.innerHTML = `<dl class="kv">
    <dt>Aperta da</dt><dd>${standalone ? 'Schermata Home (app)' : 'Browser <span class="pill warn">i dati qui sono separati da quelli dell\'icona</span>'}</dd>
    <dt>Pronta offline</dt><dd>${navigator.serviceWorker?.controller ? '<span class="pill ok">sì</span>' : '<span class="pill warn">no: riapri l\'app con la rete</span>'}</dd>
    <dt>Persistente</dt><dd>${persisted === null ? 'non verificabile' : persisted ? '<span class="pill ok">sì</span>' : '<span class="pill warn">no</span>'}</dd>
    <dt>Usato</dt><dd>${est ? (est.usage / 1024).toFixed(0) + ' kB' : '—'}</dd>
  </dl>
  ${persisted === false ? '<button class="btn" data-act="persist" style="margin-top:12px">Richiedi archiviazione persistente</button>' : ''}`;
}

async function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {}
}

function viewImpostazioni() {
  return `
  <a href="#altro" class="btn ghost" style="width:auto;padding:0;min-height:36px">${icon('left')} Altro</a>
  <h1 style="margin-bottom:14px">Impostazioni</h1>
  <label class="field"><span>Nome di questo telefono (compare sulle spese)</span><input id="set-device" value="${esc(S.settings.dispositivo || '')}" placeholder="es. Telefono 1" autocomplete="off"></label>
  <label class="field"><span>Data simulata (solo per collaudo)</span><input id="set-date" type="date" value="${esc(S.settings.data_simulata || '')}"></label>
  <div class="btn-row"><button class="btn primary" data-act="save-settings">Salva</button><button class="btn" data-act="clear-date">Usa la data reale</button></div>
  <h2>Informazioni</h2>
  <div class="card"><dl class="kv">
    <dt>Versione</dt><dd>${APP_VERSION}</dd>
    <dt>Fuso del viaggio</dt><dd>${esc(S.arch.fuso_orario)}</dd>
    <dt>Data nel fuso</dt><dd>${esc(M.todayIn(S.arch.fuso_orario))} ${esc(M.nowTimeIn(S.arch.fuso_orario))}</dd>
    <dt>ID dispositivo</dt><dd class="small">${esc(S.settings.device_id)}</dd>
  </dl></div>`;
}

// ---------- import / export ----------
function pickFile(accept) {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
    inp.addEventListener('change', () => { resolve(inp.files[0] || null); inp.remove(); }, { once: true });
    document.body.appendChild(inp); inp.click();
  });
}

async function readJSONFile(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('File troppo grande (oltre 20 MB).');
  const text = await file.text();
  try { return JSON.parse(text.replace(/^﻿/, '')); } catch (e) { throw new Error('Il file non è JSON valido: ' + e.message); }
}

async function importArchive(raw, origine, nome) {
  const v = M.validateArchive(raw);
  if (!v.ok) { S.lastImport = { ok: false, errori: v.errori }; return false; }
  const meta = { importato_il: nowISO(), origine, nome: nome || v.archivio.viaggio };
  await db.replaceArchive(v.archivio, meta);
  const changedTrip = S.arch && S.arch.id_viaggio !== v.archivio.id_viaggio;
  S.prevMeta = S.arch ? S.meta : S.prevMeta;
  S.arch = v.archivio; S.meta = meta;
  const avvisi = [...v.avvisi];
  if (changedTrip) avvisi.unshift('Viaggio diverso dal precedente: le spese del viaggio precedente restano salvate e nei backup, ma non compaiono qui.');
  S.lastImport = { ok: true, msg: `Archivio importato: ${v.archivio.giorni.length} giorni, ${v.archivio.hotel.length} hotel.`, avvisi };
  requestPersistence();
  return true;
}

async function onImportArchive() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  let raw;
  try { raw = await readJSONFile(file); } catch (e) { S.lastImport = { ok: false, errori: [e.message] }; render(); return; }
  try { await importArchive(raw, 'File: ' + file.name, file.name); }
  catch (e) { S.lastImport = { ok: false, errori: ['Scrittura non riuscita: ' + (e.message || e)] }; }
  if (location.hash !== '#archivio' && S.arch) location.hash = '#archivio'; else render();
}

async function loadDemo() {
  try {
    const res = await fetch('./demo/viaggio-demo.json', { cache: 'no-cache' }).catch(() => fetch('./demo/viaggio-demo.json'));
    const raw = await res.json();
    await importArchive(raw, 'Dati dimostrativi inclusi nell\'app', 'Demo');
    S.lastImport = null;
    location.hash = '#oggi'; render();
  } catch (e) { S.lastImport = { ok: false, errori: ['Dati dimostrativi non disponibili: ' + (e.message || e)] }; render(); }
}

async function shareOrDownload(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const file = new File([blob], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if (e && e.name === 'AbortError') return false; /* altrimenti prova il download */ }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
  return true;
}

function stamp() { return new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-'); }

async function exportBackup() {
  const backup = {
    tipo: 'backup', app: 'travel-assistant', versione_backup: 1, versione_app: APP_VERSION, creato_il: nowISO(),
    dispositivo: S.settings.dispositivo, device_id: S.settings.device_id,
    archivio: S.arch, archivio_meta: S.meta, spese: S.spese, frasi_personali: S.frasiMie,
    impostazioni: { cambi_manuali: S.settings.cambi_manuali || {} },
  };
  const ok = await shareOrDownload(`backup-${S.arch.id_viaggio}-${(S.settings.dispositivo || 'iphone').toLowerCase().replace(/\W+/g, '')}-${stamp()}.json`, JSON.stringify(backup, null, 1), 'application/json');
  if (ok) {
    // esportazione AVVIATA: non sappiamo se il file è stato davvero salvato finché non lo conferma l'utente
    S.settings.ultima_esportazione = backup.creato_il; await saveSettings();
    S.backupDaConfermare = { creato_il: backup.creato_il };
    render();
  }
}

async function confirmBackupSaved(saved) {
  const b = S.backupDaConfermare; S.backupDaConfermare = null;
  if (saved && b) { S.settings.ultimo_backup = b.creato_il; await saveSettings(); toast('Backup confermato'); }
  render();
}

async function exportCSV() {
  const ok = await shareOrDownload(`spese-${S.arch.id_viaggio}-${stamp()}.csv`, M.speseToCSV(speseViaggio().filter(s => !s.eliminata)), 'text/csv');
  if (ok) toast('CSV esportato');
}

async function onRestoreBackup() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  try {
    const raw = await readJSONFile(file);
    const v = M.validateBackup(raw);
    if (!v.ok) { S.lastImport = { ok: false, errori: v.errori }; S.pendingBackup = null; }
    else { S.pendingBackup = v; S.lastImport = null; }
  } catch (e) { S.lastImport = { ok: false, errori: [e.message] }; S.pendingBackup = null; }
  render();
}

async function confirmRestore(withArch) {
  const pb = S.pendingBackup; if (!pb) return;
  const useArch = !!pb.archivio && (withArch || !S.arch);
  if (!S.arch && !pb.archivio) { S.lastImport = { ok: false, errori: ['Il backup non contiene un archivio di viaggio: importa prima un archivio.'] }; S.pendingBackup = null; return render(); }
  try {
    const meta = useArch ? { importato_il: nowISO(), origine: 'Ripristino backup', nome: 'Backup ' + fmtDateTime(pb.creato_il) } : null;
    const r = await db.restoreAll({ spese: pb.spese, frasi: pb.frasi, cambi_manuali: pb.cambi_manuali, archivio: useArch ? pb.archivio : null, archivio_meta: meta, impostazioniBase: S.settings });
    // ricarico tutto dallo stato salvato: è la verità
    S.settings = (await db.kvGet('impostazioni')) || S.settings;
    S.frasiMie = (await db.kvGet('frasi_personali')) || [];
    S.spese = await db.speseAll();
    if (useArch) { S.prevMeta = S.arch ? S.meta : S.prevMeta; S.arch = await db.kvGet('archivio'); S.meta = await db.kvGet('archivio_meta'); }
    S.lastImport = { ok: true, msg: `Backup ripristinato: ${r.added} spese aggiunte, ${r.updated} aggiornate, ${r.kept} già presenti, ${r.frasiAggiunte} frasi personali.${useArch ? ' Archivio ripristinato.' : ''}`, avvisi: [] };
    requestPersistence();
  } catch (e) { S.lastImport = { ok: false, errori: ['Ripristino non riuscito, nessun dato modificato: ' + (e.message || e)] }; }
  S.pendingBackup = null;
  if (S.arch && location.hash !== '#archivio') location.hash = '#archivio'; else render();
}

// ---------- eventi ----------
async function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  switch (act) {
    case 'load-demo': return loadDemo();
    case 'import-archive': return onImportArchive();
    case 'taxi': return openTaxi(el.dataset.id);
    case 'phrase': return openPhrase(el.dataset.id);
    case 'close-overlay': return closeOverlay();
    case 'tel': location.href = 'tel:' + el.dataset.tel.replace(/[^\d+]/g, ''); return;
    case 'copy':
      try { await navigator.clipboard.writeText(el.dataset.text); toast('Copiato'); } catch { toast('Copia non riuscita'); }
      return;
    case 'speak': return speak(el.dataset.text, M.isValidLang(el.dataset.lang) ? el.dataset.lang : 'zh-CN');
    case 'conv-from': {
      S.convFrom = el.dataset.cur;
      document.querySelectorAll('[data-act="conv-from"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cur === S.convFrom));
      return updateConverter();
    }
    case 'rate-edit': {
      const cur = el.dataset.cur, r = rates()[cur];
      if (cur === 'EUR') return;
      document.getElementById('rate-form').innerHTML = `<div class="card"><h3>Tasso ${esc(cur)} a mano</h3>
        <label class="field"><span>Quanti ${esc(cur)} per 1 EUR</span><input id="rate-val" inputmode="decimal" value="${r.unita_per_1_eur ? String(r.unita_per_1_eur).replace('.', ',') : ''}"></label>
        <div class="btn-row"><button class="btn green" data-act="rate-save" data-cur="${esc(cur)}">Salva</button>${manualRates()[cur] ? `<button class="btn" data-act="rate-reset" data-cur="${esc(cur)}">Usa quello dell'archivio</button>` : ''}</div></div>`;
      document.getElementById('rate-val').focus();
      return;
    }
    case 'rate-save': {
      const v = M.parseAmount(document.getElementById('rate-val').value);
      if (!(v > 0)) return toast('Valore non valido');
      if (!Number.isFinite(v) || v > 1e6) return toast('Valore non valido');
      const trip = S.arch.id_viaggio, all = { ...(S.settings.cambi_manuali || {}) };
      all[trip] = { ...(all[trip] || {}), [el.dataset.cur]: { unita_per_1_eur: v, data: M.todayIn(S.arch.fuso_orario) } };
      S.settings.cambi_manuali = all;
      await saveSettings(); toast('Tasso salvato su questo telefono'); return render();
    }
    case 'rate-reset': {
      const trip = S.arch.id_viaggio;
      if (S.settings.cambi_manuali?.[trip]) delete S.settings.cambi_manuali[trip][el.dataset.cur];
      await saveSettings(); return render();
    }
    case 'form-chip': {
      S.formDirty = true;
      S.form[el.dataset.field] = el.dataset.val;
      document.querySelectorAll(`[data-act="form-chip"][data-field="${el.dataset.field}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.val === el.dataset.val));
      return updateSpesaPreview();
    }
    case 'tr-run': return runTranslate();
    case 'tr-paste': return pasteTranslation();
    case 'my-phrase-save': return savePhrase();
    case 'my-phrase-del': return deletePhrase(el.dataset.id);
    case 'my-phrase': return showTranslation(S.frasiMie.find(f => f.id === el.dataset.id));
    case 'save-spesa': return saveSpesa(el);
    case 'delete-spesa': return deleteSpesa(el);
    case 'export-backup': return exportBackup();
    case 'backup-saved': return confirmBackupSaved(true);
    case 'backup-not-saved': return confirmBackupSaved(false);
    case 'export-csv': return exportCSV();
    case 'restore-backup': return onRestoreBackup();
    case 'restore-confirm': return confirmRestore(el.dataset.arch === '1');
    case 'restore-cancel': S.pendingBackup = null; return render();
    case 'restore-prev': {
      await db.swapWithPrevious();
      S.arch = await db.kvGet('archivio'); S.meta = await db.kvGet('archivio_meta'); S.prevMeta = await db.kvGet('archivio_precedente_meta');
      S.lastImport = { ok: true, msg: 'Ripristinato l\'archivio precedente.', avvisi: [] }; return render();
    }
    case 'persist': {
      const ok = navigator.storage?.persist ? await navigator.storage.persist() : false;
      toast(ok ? 'Archiviazione persistente concessa' : 'Il sistema non l\'ha concessa'); return fillStorageInfo();
    }
    case 'save-settings': {
      S.settings.dispositivo = document.getElementById('set-device').value.trim() || 'iPhone';
      S.settings.data_simulata = document.getElementById('set-date').value || '';
      await saveSettings(); toast('Impostazioni salvate'); return render();
    }
    case 'clear-date': S.settings.data_simulata = ''; await saveSettings(); toast('Data reale'); return render();
    case 'sw-update':
      if (location.hash.startsWith('#spesa') && S.formDirty) return toast('Salva o annulla la spesa prima di aggiornare l\'app');
      S.updateRequested = true; S.waitingSW && S.waitingSW.postMessage('skipWaiting'); return;
  }
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'conv-amt') { S.convAmt = t.value; return updateConverter(); }
  if (t.dataset.field && S.form) { S.formDirty = true; S.form[t.dataset.field] = t.value; if (t.dataset.field === 'importo_originale') updateSpesaPreview(); }
}
function onChange(e) { onInput(e); }

init();
