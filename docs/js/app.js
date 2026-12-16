import * as db from './db.js';
import * as M from './model.js';
import { icon } from './icons.js';
import * as Y from './sync.js';
import * as G from './media.js';

export const APP_VERSION = '0.13.2';

const DEFAULT_CATEGORIE = ['Cibo', 'Trasporti', 'Ingressi', 'Alloggio', 'Acquisti', 'Altro'];
const DEFAULT_METODI = ['Contanti', 'Carta', 'App di pagamento'];

const S = { mediaIdx: {}, mediaEsito: null, mediaArmed: false, progScroll: null, cal: {}, calAsk: '', bagVista: 'persona', sync: {}, syncBusy: false, syncEsito: null, prep: {}, famiglia: {}, famPack: null, famEsito: null, famArch: false, arch: null, meta: null, prevMeta: null, settings: {}, spese: [], pendingBackup: null, lastImport: null, deleteArmed: null };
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
function rates() { return M.rateMap(S.arch, manualRates(), S.cambiOnline); }
const langAttr = v => (v && M.isValidLang(v)) ? ` lang="${esc(v)}"` : '';
function speseViaggio() { return S.spese.filter(s => s.id_viaggio === S.arch.id_viaggio); }
function isDemoRate(r) { if (r.online) return false; return S.arch.dimostrativo || /dimostr|demo/i.test(`${r.fonte} ${r.stato}`); }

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
    S.prep = (await db.kvGet('preparazione_utente')) || {};
    S.cambiOnline = M.normalizeOnlineRates(await db.kvGet('cambi_online'));
    S.famiglia = M.normalizeFamilyState(await db.kvGet('famiglia'));
    S.sync = (await db.kvGet('sincronizzazione')) || {};
    S.cal = (await db.kvGet('calendario')) || {};
    await loadMediaIndex();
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
  // Un avvio completo riparte dalla Home viaggio; un ricaricamento nella stessa sessione resta dov'era.
  // Sull'app installata iOS apre sempre start_url (#oggi); se iOS chiude l'app in background, il ritorno è un avvio nuovo.
  let nuovaSessione = true;
  try { nuovaSessione = !sessionStorage.getItem('ta-sessione'); sessionStorage.setItem('ta-sessione', '1'); } catch {}
  if (nuovaSessione && location.hash.startsWith('#preparazione')) history.replaceState(null, '', '#oggi');
  window.addEventListener('hashchange', render);
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('toggle', e => { const g = e.target.dataset?.group; if (g) S.gruppiAperti = { ...(S.gruppiAperti || {}), [g]: e.target.open }; }, true);
  initSwipe();
  registerSW();
  render();
  // La Home segue l'orologio: si aggiorna al cambio di minuto e al ritorno in primo piano, anche offline.
  setInterval(refreshHome, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refreshHome(true); refreshRates(); } });
  window.addEventListener('online', () => refreshRates());
  refreshRates();
  window.addEventListener('pageshow', () => refreshHome(true));
}

function refreshHome(force = false) {
  if (!S.arch || document.visibilityState === 'hidden') return;
  const r = location.hash.slice(1).split('/')[0] || 'oggi';
  if (r === 'preparazione' && force && !prepAllowed(location.hash.slice(1).split('/')[1])) return render(); // il viaggio è iniziato mentre l'app era in background
  if (r !== 'oggi') return;
  if (!force && M.nowTimeIn(S.arch.fuso_orario) === S.homeMinute) return;
  const y = $view.scrollTop;
  render();
  $view.scrollTop = y;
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
  const [route, arg, arg2, arg3] = location.hash.slice(1).split('/').map(decodeURIComponent);
  const tabbar = document.querySelector('.tabbar');
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (!S.arch) { tabbar.hidden = true; $view.innerHTML = viewWelcome(); return; }
  tabbar.hidden = false;
  let r = route || 'oggi';
  if (r === 'preparazione' && !prepAllowed(arg)) { history.replaceState(null, '', '#oggi'); r = 'oggi'; }
  if (r === 'spesa' && S.lastRoute !== 'spesa') S.formBack = ['oggi', 'programma'].includes(S.lastRoute) ? S.lastHash : '#soldi/spese';
  // 0.10.0: andando dal Programma a una guida ricordo giorno e posizione, per ritrovarli al ritorno
  if (S.lastRoute === 'programma' && r === 'guida') S.progScroll = { hash: S.lastHash, y: $view.scrollTop };
  const tornoAlProgramma = r === 'programma' && S.lastRoute === 'guida' && S.progScroll && S.progScroll.hash === (location.hash || '#oggi');
  S.lastRoute = r; S.lastHash = location.hash || '#oggi';
  const tabOf = { oggi: 'oggi', preparazione: 'oggi', programma: 'programma', hotel: 'hotel', soldi: 'soldi', spesa: 'soldi', altro: 'altro', frasi: 'altro', strumenti: 'altro', emergenze: 'altro', archivio: 'altro', impostazioni: 'altro', famiglia: 'altro', guida: 'programma', checklist: 'programma' };
  document.querySelectorAll('.tabbar a').forEach(a => {
    if (a.dataset.tab === tabOf[r]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const views = {
    oggi: viewOggi, preparazione: () => viewPreparazione(arg, arg2), programma: () => viewProgramma(arg), hotel: () => arg ? viewHotel(arg) : viewHotelList(),
    soldi: () => viewSoldi(arg || 'converti'), spesa: () => viewSpesaForm(arg, arg2), altro: viewAltro, frasi: viewFrasi,
    strumenti: viewStrumenti, emergenze: viewEmergenze, archivio: viewArchivio, impostazioni: viewImpostazioni, famiglia: viewFamiglia,
    guida: () => viewGuida(arg, arg2, arg3 || ''), checklist: () => viewChecklist(arg),
  };
  $view.className = 'view' + (!views[r] || r === 'oggi' ? ' home' : '');
  // 0.6.1: su ogni pagina tranne la Home, una X in alto a destra riporta alla Home.
  const homeX = views[r] && r !== 'oggi' ? `<a class="home-x" href="#oggi" aria-label="Chiudi e torna alla Home">${icon('x')}</a>` : '';
  const corpo = (views[r] || viewOggi)();
  const conTestata = corpo.includes('class="subhead"');
  $view.classList.toggle('con-testata', conTestata);
  $view.innerHTML = (conTestata ? '' : homeX) + corpo;
  if (tornoAlProgramma) $view.scrollTop = S.progScroll.y;
  else if (!arg2 || r === 'spesa' || r === 'guida') $view.scrollTop = 0;
  hydrateMedia();
  const strip = document.querySelector('.daystrip [aria-current="true"]');
  if (strip) strip.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (tornoAlProgramma) $view.scrollTop = S.progScroll.y;   // la striscia dei giorni non deve spostare la posizione ritrovata
  if (r === 'guida' && arg3 && !arg3.startsWith('d')) { const z = document.getElementById('sez-' + arg3); if (z) z.scrollIntoView({ block: 'start' }); }
  if (r === 'soldi' && (arg || 'converti') === 'converti') updateConverter();
  if (r === 'spesa') updateSpesaPreview();
  if (r === 'archivio') fillStorageInfo();
}

// ---------- viste ----------
function viewWelcome() {
  return `
  <h1>Altrove</h1>
  <p class="tagline">Il tuo compagno di viaggio.</p>
  <p class="muted">Nessun archivio di viaggio su questo telefono. Per il collaudo carica i dati dimostrativi: sono fittizi e sono inclusi nell'app, quindi funzionano anche offline.</p>
  <div class="stack" style="margin-top:22px">
    <button class="btn primary" data-act="load-demo">${icon('database')} Carica dati dimostrativi</button>
    <button class="btn" data-act="import-archive">${icon('upload')} Importa archivio JSON</button>
    <button class="btn" data-act="restore-backup">${icon('upload')} Ripristina da backup</button>
    <button class="btn" data-act="fam-receive">${icon('download')} Ricevi dalla famiglia</button>
  </div>
  <p class="muted small" style="margin-top:10px">Telefono nuovo o app reinstallata? "Ripristina da backup" recupera archivio, spese e frasi da un backup esportato in precedenza. "Ricevi dalla famiglia" apre un pacchetto condiviso da un altro partecipante: porta viaggio, spese e preparativi, non le impostazioni personali.</p>
  ${importResultHTML()}
  ${backupPanelHTML()}
  ${famEsitoHTML()}
  ${famPanelHTML()}
  <p class="muted small" style="margin-top:28px">Versione app ${APP_VERSION}</p>`;
}

function hotelCard(h, label, tone = 'blue') {
  if (!h) return '';
  return `<a class="row" href="#hotel/${encodeURIComponent(h.hotel_id)}">
    <span class="badge-ico bg-${tone}">${icon('bed')}</span>
    <span class="grow"><span class="sub">${esc(label)}</span><br><b>${esc(h.nome)}</b>${h.nome_cinese ? `<br><span class="zh">${esc(h.nome_cinese)}</span>` : ''}</span>
    <span class="chev">${icon('right')}</span></a>`;
}

// ---------- attività ----------
const ICONA_TIPO = { volo: 'plane', treno: 'train', traghetto: 'arrow', trasferimento: 'car', hotel: 'bed' };
function linkButton(l, cls = '') {
  const u = M.safeUrl(l.url);
  if (!u) return '';
  const ic = l.tipo === 'mappa' ? 'map' : ['biglietto', 'voucher', 'checkin', 'prenotazione'].includes(l.tipo) ? 'ticket' : u.startsWith('shortcuts:') ? 'shortcut' : u.startsWith('tel:') ? 'phone' : 'link';
  return `<a class="mini ${cls}" href="${esc(u)}"${u.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${icon(ic)}<span>${esc(l.etichetta)}</span>${l.richiede_rete ? `<span class="net" title="Serve la rete">online</span>` : ''}</a>`;
}
// 0.12.0: "non necessario" non si mostra più (resta nei dati); "da prenotare" è un'azione aperta, in evidenza operativa.
function statoPill(stato) {
  if (!stato || stato === 'non necessario') return '';
  const tone = ['confermato', 'pagato'].includes(stato) ? 'ok' : stato === 'da prenotare' ? 'danger' : stato === 'da confermare' ? 'warn' : 'neutral';
  return ` <span class="pill ${tone}">${esc(stato)}</span>`;
}
function activityTools(a, { withExpense = false } = {}) {
  const links = M.linksFor(S.arch, 'attivita', a.attivita_id);
  const docs = (a.documenti || []).map(id => (S.arch.documenti || []).find(d => d.documento_id === id)).filter(Boolean);
  return `${docs.filter(docLink).sort((x, y) => (y.validita === 'titolo') - (x.validita === 'titolo')).map(docAction).join('')}
    ${a.indirizzo_locale ? `<button class="mini" data-act="taxi-att" data-id="${esc(a.attivita_id)}">${icon('car')}<span>Tassista</span></button>` : ''}
    ${[...links].sort((x, y) => DOC_TIPI.includes(y.tipo) - DOC_TIPI.includes(x.tipo)).map(l => linkButton(l, DOC_TIPI.includes(l.tipo) ? 'doc' : '')).join('')}
    ${withExpense ? `<a class="mini" href="#spesa/nuova/${encodeURIComponent(a.attivita_id)}">${icon('plus')}<span>Spesa</span></a>` : ''}
    ${docs.filter(d => !docLink(d)).map(docAction).join('')}`;
}
const DOC_TIPI = ['biglietto', 'voucher', 'checkin'];
// 0.12.0: un documento con pagine si apre senza rete nel visore; con un collegamento si apre online; altrimenti è solo un'indicazione.
function docLink(d) { const x = M.documentAccess(S.arch, d); return x.offline || x.online ? x : null; }
// Pagine del documento già importate su questo telefono (almeno una).
const pagineImportate = d => (d.pagine || []).some(id => S.mediaIdx[id]);
function docAction(d) {
  const x = M.documentAccess(S.arch, d);
  if (x.offline && !pagineImportate(d)) return `<button class="mini doc ghost" data-act="doc-open" data-id="${esc(d.documento_id)}">${icon('ticket')}<span>${esc(d.titolo || d.documento_id)} <em class="warn-t">· da importare</em></span></button>`;
  if (x.offline) return `<button class="mini doc" data-act="doc-open" data-id="${esc(d.documento_id)}">${icon('ticket')}<span>${esc(d.titolo || d.documento_id)}</span></button>`;
  if (x.online) return linkButton({ ...x.online, etichetta: d.titolo || x.online.etichetta, tipo: ['biglietto', 'voucher', 'checkin', 'prenotazione'].includes(x.online.tipo) ? x.online.tipo : 'biglietto' }, 'doc');
  return `<span class="docs-note">Documento: ${esc(d.titolo || d.documento_id)} <span class="muted">(copia offline non presente)</span></span>`;
}
function windowLabel(a, w) {
  if (a.ora_inizio) return a.ora_fine ? `${a.ora_inizio} – ${a.ora_fine}` : a.ora_inizio;
  return a.fascia ? M.ETICHETTA_FASCIA[a.fascia] : '';
}

function nextCardHTML(n) {
  const a = n.attivita;
  const progOggi = `<a class="btn org prog-btn" href="#programma">Programma di oggi</a>`;
  if (n.stato === 'concluso') return `<section class="next card"><div class="next-k">Viaggio concluso</div><h3>Bentornati</h3>
    <p class="muted small">Le spese e i backup restano in Soldi e in Altro › Archivio e backup.</p>
    <a class="more-link" href="#programma">Rivedi il programma ${icon('right')}</a></section>`;
  if (n.stato === 'testo') {
    const righe = (n.giorno.programma || '').split('\n').filter(Boolean);
    return `<section class="next card"><div class="next-k">Programma previsto oggi</div>
      ${righe.length ? `<p class="clamp3">${righe.slice(0, 3).map(esc).join('<br>')}</p>` : '<p class="muted">Nessun programma inserito.</p>'}
      ${progOggi}</section>`;
  }
  if (n.stato === 'anteprima') {
    const gg = M.daysToDeparture(S.arch, S.settings.data_simulata); // stesso conteggio della Preparazione: giorni nel fuso della partenza
    return `<section class="next card"><div class="next-k"><span class="pill info">Anteprima</span> Partenza tra ${gg} giorn${gg === 1 ? 'o' : 'i'}</div>
      ${a ? `<div class="next-time">${esc(M.formatDateShort(a.data))}${M.timeLabel(a) ? ' · ' + esc(M.timeLabel(a)) : ''}</div><h3>${esc(a.titolo)}</h3>
      ${a.localita ? `<p class="muted small">${esc(a.localita)}</p>` : ''}` : '<p class="muted">Nessuna attività inserita.</p>'}
      <a class="btn org prog-btn" href="#programma/${esc(S.arch.giorni[0].data)}">Anteprima del programma</a></section>`;
  }
  if (n.stato === 'libera') return `<section class="next card"><div class="next-k">Oggi</div><h3>Giornata libera</h3>
    <p class="muted small">Nessuna attività in programma.</p>${progOggi}</section>`;
  if (n.stato === 'elenco') return `<section class="next card"><div class="next-k">Previsto oggi</div>
    <p class="small muted" style="margin-bottom:6px">Senza orari: l'ordine è indicativo.</p>
    <ul class="plain">${n.attivita.slice(0, 4).map(x => `<li>${esc(x.titolo)}</li>`).join('')}</ul>${progOggi}</section>`;
  if (n.stato === 'senza-orario') return `<section class="next card"><div class="next-k">Ancora previsto oggi, senza orario</div>
    <ul class="plain">${n.attivita.slice(0, 4).map(x => `<li>${esc(x.titolo)}</li>`).join('')}</ul>${progOggi}</section>`;
  if (n.stato === 'nessun-altro') return `<section class="next card"><div class="next-k">Oggi</div><h3>Nessun altro impegno previsto</h3>
    <p class="muted small">Il programma della giornata resta consultabile.</p>${progOggi}</section>`;
  const etichetta = { adesso: 'In programma adesso', prossima: 'Prossima attività', ultimo: 'Ultimo impegno previsto' }[n.stato];
  const s = n.seguente;
  return `<section class="next card${n.stato === 'adesso' ? ' now' : ''}">
    <div class="next-k">${etichetta}</div>
    ${windowLabel(a) ? `<div class="next-time">${icon(ICONA_TIPO[a.tipo] || 'clock')} ${n.stato === 'ultimo' ? 'dalle ' : ''}${esc(windowLabel(a))}</div>` : ''}
    <h3>${esc(a.titolo)}${statoPill(a.stato_prenotazione)}</h3>
    ${a.localita || a.descrizione ? `<p class="muted small clamp1">${esc([a.localita, a.descrizione].filter(Boolean).join(' · '))}</p>` : ''}
    <div class="tools-row">${activityTools(a)}${a.indirizzo_locale && !M.addressVerified(a) ? `<span class="pill warn">${icon('alert')} indirizzo da verificare</span>` : ''}</div>
    <div class="then">
      ${s ? `<span class="grow"><span class="muted small">A seguire${s.ora_inizio ? ' · ' + esc(s.ora_inizio) : s.fascia ? ' · ' + esc(M.ETICHETTA_FASCIA[s.fascia].toLowerCase()) : ''}</span><br><b>${esc(s.titolo)}</b></span>` : '<span class="grow muted small">Ultimo impegno della giornata</span>'}
      <a class="prog-link" href="#programma">Programma di oggi ${icon('right')}</a>
    </div>
  </section>`;
}

function hotelBlock(partenza, destinazione, trasferimento, giorno) {
  const warn = h => M.addressVerified(h) ? '' : `<p class="addr-warn">${icon('alert')} Indirizzo ${h.stato_indirizzo ? esc(h.stato_indirizzo) : 'non verificato'}</p>`;
  const map = h => M.linksFor(S.arch, 'hotel', h.hotel_id).find(l => l.tipo === 'mappa');
  if (trasferimento) {
    // Giorno di cambio hotel: non so a quale vuoi andare, quindi offro entrambi.
    const row = (h, label) => `<div class="hc-row">
      <span class="grow"><span class="sub">${esc(label)}</span><br><b>${esc(h.nome)}</b>${M.addressVerified(h) ? '' : ` <span class="pill warn">da verificare</span>`}</span>
      <button class="mini strong" data-act="taxi" data-id="${esc(h.hotel_id)}" aria-label="Tassista: ${esc(h.nome)}">${icon('car')}<span>Tassista</span></button>
      <a class="mini" href="#hotel/${encodeURIComponent(h.hotel_id)}" aria-label="Dettagli ${esc(h.nome)}">${icon('right')}</a></div>`;
    return `<section class="card hotel-c"><div class="next-k">Oggi cambi hotel</div>${row(partenza, 'Da lasciare')}${row(destinazione, 'Stanotte')}</section>`;
  }
  const h = destinazione || partenza;
  if (!h) return '';
  const label = destinazione ? 'Hotel di stanotte' : 'Check-out oggi';
  const m = map(h);
  return `<section class="card hotel-c"><div class="next-k">${label}</div>
    <h3>${esc(h.nome)}</h3>${h.nome_cinese ? `<p class="zh small muted" lang="zh-Hans" style="margin:0">${esc(h.nome_cinese)}${M.addressVerified(h) ? '' : ` <span class="pill warn">${icon('alert')} indirizzo ${esc(h.stato_indirizzo || 'non verificato')}</span>`}</p>` : warn(h)}
    <div class="hc-actions">
      <button class="btn org" data-act="taxi" data-id="${esc(h.hotel_id)}">${icon('car')} Tassista</button>
      ${m ? linkButton(m, 'big') : ''}
      <a class="btn" href="#hotel/${encodeURIComponent(h.hotel_id)}">Dettagli</a>
    </div></section>`;
}

function statusLine() {
  const ready = !!navigator.serviceWorker?.controller;
  const unsaved = speseViaggio().filter(s => !S.settings.ultimo_backup || M.istante(s.modificata_il) > M.istante(S.settings.ultimo_backup)).length;
  const parts = [
    `<span>${icon(ready ? 'shield' : 'cloudoff')} ${ready ? 'Archivio disponibile offline' : 'Non ancora pronta offline'}</span>`,
    unsaved ? `<span class="c-amber">${unsaved} spes${unsaved === 1 ? 'a' : 'e'} da salvare nel backup</span>` : '',
  ].filter(Boolean);
  return `<a class="status-line" href="#archivio">${parts.join('<span class="dot">·</span>')}</a>`;
}

function headerPlace(a, g, ctx, partenza, destinazione, trasferimento) {
  if (ctx.fase !== 'durante') return a.viaggio;
  if (trasferimento && partenza.citta && destinazione.citta && partenza.citta !== destinazione.citta) return `${partenza.citta} → ${destinazione.citta}`;
  return g.zona_destinazione || a.viaggio;
}

function viewOggi() {
  const a = S.arch, t = today();
  const ora = M.nowTimeIn(a.fuso_orario);
  const n = M.nextActivity(a, t, ora);
  const ctx = n.ctx, g = ctx.giorno;
  const { partenza, destinazione, trasferimento } = M.hotelsForDay(a, g);
  let eyebrow = M.formatDateLong(t);
  if (ctx.fase === 'prima') eyebrow += ' · prima della partenza';
  else if (ctx.fase === 'dopo') eyebrow += ' · viaggio concluso';
  else eyebrow += ` · Giorno ${ctx.index + 1} di ${ctx.totale}`;
  S.homeMinute = ora;
  const q = (href, ic, label, extra = '') => `<a href="${esc(href)}"${extra}>${icon(ic)}<span>${label}</span></a>`;
  const ip = M.ipCheckLink(a);
  return `
  <header class="home-head">
    <div class="grow"><div class="eyebrow">${esc(eyebrow)}</div>${(() => { const pl = headerPlace(a, g, ctx, partenza, destinazione, trasferimento); return `<h1${pl.length > 15 ? ' class="long"' : ''}>${esc(pl)}</h1>`; })()}
      <div class="clock">${icon('clock')} <span id="home-clock">${esc(ora)}</span> · ora locale${a.dimostrativo ? ' <span class="pill danger">demo</span>' : ''}${S.settings.data_simulata ? ' <a class="pill warn" href="#impostazioni">data simulata</a>' : ''}</div></div>
    <a class="sos" href="#emergenze" aria-label="Assistenza ed emergenze">SOS</a>
  </header>
  ${nextCardHTML(n)}
  ${prepCardHTML()}
  <nav class="quick4" aria-label="Azioni rapide">
    ${q('#soldi/converti', 'swap', 'Converti')}
    ${q('#spesa/nuova', 'plus', 'Spesa')}
    ${q('#frasi', 'translate', 'Traduci')}
    ${syncTrip() ? `<a href="#oggi" data-act="sync-now" class="q-sync${S.syncBusy ? ' busy' : ''}" role="button" aria-label="Aggiorna: invia e riceve i dati della famiglia, serve la rete">${icon('sync')}<span>${S.syncBusy ? 'Aggiorno…' : 'Aggiorna'}</span></a>`
      : ip ? q(M.safeUrl(ip.url), 'globe', 'IP', ' class="q-ip" aria-label="Controllo IP: apre il Comando Rapido, serve la rete"') : q('#strumenti', 'grid', 'App')}
  </nav>
  ${syncHomeHTML()}
  ${ctx.fase === 'durante' ? hotelBlock(partenza, destinazione, trasferimento, g) : ''}
  ${statusLine()}`;
}

// ---------- preparazione (schema 1.2) ----------
// Visibile solo prima dell'inizio reale del viaggio (data, ora e fuso della partenza). Dopo, esce dalla navigazione ma i dati restano.
// A viaggio iniziato la Preparazione sparisce, ma le scadenze restano consultabili da sole.
function scadVisible() { return !!S.arch && (S.arch.scadenze || []).length > 0 && M.tripStarted(S.arch, S.settings.data_simulata); }
function prepAllowed(sub) { return prepVisible() || (sub === 'scadenze' && scadVisible()); }
function prepVisible() { return !!S.arch && M.hasPreparation(S.arch) && !M.tripStarted(S.arch, S.settings.data_simulata); }
function prepTrip() { const t = S.prep[S.arch.id_viaggio] || {}; return { bagagli: t.bagagli || {}, compiti: t.compiti || {} }; }
async function setPrep(sez, id, v) {
  const trip = S.arch.id_viaggio;
  const all = { ...S.prep, [trip]: { bagagli: {}, compiti: {}, ...(S.prep[trip] || {}) } };
  all[trip][sez] = { ...all[trip][sez], [id]: { v, il: nowISO(), ...(me() ? { da: me() } : {}) } };
  await db.kvSet('preparazione_utente', all);
  S.prep = all;
  await famTouch();
}
function personName(id) { if (!id || id === 'COMUNE') return 'Comune'; return (S.arch.partecipanti || []).find(p => p.partecipante_id === id)?.nome || id; }
function luggageTotal() { return M.luggageTotals(S.arch, prepTrip().bagagli); }
function tasksOpen() { const st = prepTrip().compiti; return (S.arch.preparazione || []).filter(c => M.taskState(c, st) === 'da fare'); }
function deadlinesSorted() { return [...(S.arch.scadenze || [])].sort((x, y) => M.deadlineMs(x) - M.deadlineMs(y)); }
function nextDeadline() { const now = M.nowMs(S.arch, S.settings.data_simulata); return deadlinesSorted().find(x => M.deadlineMs(x) >= now) || null; }
// Tempo che manca: ore se è oggi, altrimenti giorni di calendario nel fuso indicato.
function relTime(ms, tz) {
  const now = M.nowMs(S.arch, S.settings.data_simulata), d = ms - now;
  if (d < 0) return 'scaduta';
  const g = M.daysBetween(M.dateAt(now, tz), M.dateAt(ms, tz));
  if (g <= 0) { const h = Math.round(d / 3600000); return h < 1 ? `tra ${Math.max(1, Math.round(d / 60000))} min` : `oggi, tra ${h} or${h === 1 ? 'a' : 'e'}`; }
  return g === 1 ? 'domani' : `tra ${g} giorni`;
}
const relDeadline = x => relTime(M.deadlineMs(x), x.fuso);
function deadlineWhen(x) { return `${M.formatDateShort(x.data)}${x.ora ? ', ' + x.ora : ''} · ${M.tzLabel(x.fuso)}`; }
// "verificata" riguarda la DATA della scadenza, controllata sulla fonte: non dice che la cosa da fare collegata sia stata fatta.
function verifPill(x) { return x.stato_verifica === 'verificata' ? '<span class="pill ok">data verificata</span>' : '<span class="pill warn">data da verificare</span>'; }
function naturaPill(x) { return x.natura === 'interno' ? '<span class="pill neutral">promemoria interno</span>' : x.natura === 'ufficiale' ? '<span class="pill info">scadenza del fornitore</span>' : ''; }
// Header compatto che resta visibile durante lo scorrimento: indietro, titolo, X per la Home.
// 0.13.2: con `chiudi` la X va dove va la freccia (le guide tornano al Programma, non alla Home).
function subHead(titolo, back, chiudi = null) {
  const x = chiudi || { href: '#oggi', label: 'Home' };
  return `<header class="subhead">${back ? `<a class="sh-back" href="${esc(back.href)}" aria-label="Indietro: ${esc(back.label)}">${icon('left')}</a>` : '<span class="sh-pad"></span>'}<span class="sh-title">${esc(titolo)}</span><a class="home-x" href="${esc(x.href)}" aria-label="Chiudi e torna a ${esc(x.label)}">${icon('x')}</a></header>`;
}
// Sezione a tendina con contatore sempre visibile. Ricorda se è aperta o chiusa finché l'app resta aperta.
function fold(key, titolo, conta, html, { aperta = false, tono = '', sotto = '' } = {}) {
  const open = S.gruppiAperti?.[key] ?? aperta;
  return `<details class="fold${tono ? ' ' + tono : ''}" data-group="${esc(key)}"${open ? ' open' : ''}><summary><span class="grow"><b>${esc(titolo)}</b>${sotto ? `<br><span class="sub">${sotto}</span>` : ''}</span><span class="cnt">${conta}</span>${icon('right')}</summary><div class="card tight">${html}</div></details>`;
}
const foldTools = () => '<div class="fold-tools"><button class="mini" data-act="fold-all" data-open="1">Apri tutto</button><button class="mini" data-act="fold-all" data-open="0">Chiudi tutto</button></div>';
const progBar = (f, t) => `<span class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${t}" aria-valuenow="${f}"><span style="width:${t ? Math.round(f / t * 100) : 0}%"></span></span>`;

function prepCardHTML() {
  if (!prepVisible()) {
    const prossima = scadVisible() ? nextDeadline() : null;
    if (!prossima) return '';
    return `<section class="card scad-c" aria-label="Scadenze"><a class="prow" href="#preparazione/scadenze"><span class="badge-ico bg-blue">${icon('calendar')}</span><span class="grow"><b>Scadenze</b><br><span class="sub">${esc(`${relDeadline(prossima)} · ${prossima.titolo}`)}</span></span></a></section>`;
  }
  const lt = luggageTotal(), open = tasksOpen(), nd = nextDeadline();
  const nomi = M.participantsWithCommon(S.arch).map(p => p.nome).join(', ');
  const cats = [...new Set(open.map(c => c.categoria).filter(Boolean))].slice(0, 3).join(', ');
  const row = (href, ic, title, sub, right) => `<a class="prow" href="${href}"><span class="badge-ico bg-blue">${icon(ic)}</span><span class="grow"><b>${title}</b><br><span class="sub">${esc(sub)}</span></span>${right ? `<span class="pcount">${right}</span>` : ''}</a>`;
  return `<section class="card prep-c" aria-label="Preparazione">
    <div class="next-k">Preparazione</div>
    ${(S.arch.bagagli || []).length ? row('#preparazione/bagagli', 'luggage', 'Bagagli', nomi, `${lt.fatti}/${lt.totale}`) : ''}
    ${(S.arch.preparazione || []).length ? row('#preparazione/cose', 'check', 'Cose da fare', open.length ? cats || 'Ancora da fare' : 'Tutto fatto', open.length ? `${open.length} da fare` : '') : ''}
    ${(S.arch.scadenze || []).length ? row('#preparazione/scadenze', 'calendar', 'Scadenze', nd ? `${relDeadline(nd)} · ${nd.titolo}` : 'Nessuna scadenza imminente', '') : ''}
    <a class="btn org prog-btn" href="#preparazione">Apri preparazione</a>
  </section>`;
}

function viewPreparazione(sub, arg) {
  if (sub === 'bagagli') return viewBagagli(arg);
  if (sub === 'cose') return viewCose();
  if (sub === 'scadenze') return viewScadenze();
  const a = S.arch, st = M.tripStart(a), gg = M.daysToDeparture(a, S.settings.data_simulata);
  const tr = (a.attivita || []).filter(x => ['volo', 'treno', 'traghetto'].includes(x.tipo)).sort((x, y) => (x.data + (x.ora_inizio || '99')).localeCompare(y.data + (y.ora_inizio || '99')))[0];
  const lt = luggageTotal(), open = tasksOpen(), nd = nextDeadline();
  const row = (href, ic, title, sub2, right) => `<a class="row" href="${href}"><span class="badge-ico bg-blue">${icon(ic)}</span><span class="grow"><b>${title}</b><br><span class="sub">${esc(sub2)}</span></span>${right ? `<span class="pcount">${right}</span>` : ''}<span class="chev">${icon('right')}</span></a>`;
  return `
  ${subHead('Preparazione', { href: '#oggi', label: 'Oggi' })}
  <section class="card countdown">
    <div class="cd-num"><b>${gg <= 0 ? 'Oggi' : gg}</b>${gg > 0 ? `<span>giorn${gg === 1 ? 'o' : 'i'} alla partenza</span>` : '<span>si parte</span>'}</div>
    <h3>${esc(a.viaggio)}</h3>
    <p class="muted small" style="margin:0">Partenza ${esc(M.formatDateLong(st.data))}${st.ora ? ', ' + esc(st.ora) + ' · ' + esc(M.tzLabel(st.fuso)) : ''}${st.luogo ? ' · ' + esc(st.luogo) : ''}</p>
    ${st.fonte === 'primo-giorno' ? '<p class="small"><span class="pill warn">orario di partenza non indicato</span> uso la mezzanotte del primo giorno.</p>' : ''}
    ${tr ? `<div class="cd-trip"><span class="sub">${icon(ICONA_TIPO[tr.tipo] || 'plane')} ${esc(M.formatDateShort(tr.data))}${tr.ora_inizio ? ' · ' + esc(tr.ora_inizio) : ''}</span><br><b>${esc(tr.titolo)}</b>${statoPill(tr.stato_prenotazione)}
      <div class="tools-row">${activityTools(tr)}</div></div>` : ''}
  </section>
  <div class="card tight">
    ${(a.bagagli || []).length ? row('#preparazione/bagagli', 'luggage', 'Bagagli', M.participantsWithCommon(a).map(p => p.nome).join(', '), `${lt.fatti}/${lt.totale}`) : ''}
    ${(a.preparazione || []).length ? row('#preparazione/cose', 'check', 'Cose da fare', open.length ? `${open.length} ancora da fare` : 'Tutto fatto', '') : ''}
    ${(a.scadenze || []).length ? row('#preparazione/scadenze', 'calendar', 'Scadenze', nd ? `Prossima ${relDeadline(nd)}: ${nd.titolo}` : 'Nessuna scadenza imminente', '') : ''}
  </div>
  <p class="muted small">Le spunte restano su questo telefono e vengono salvate nel backup. Non si sincronizzano da sole con gli altri telefoni.</p>`;
}

function viewBagagli(chi) {
  const a = S.arch, sp = prepTrip().bagagli;
  const indietro = { href: '#preparazione', label: 'Preparazione' };
  const pp = M.participantsWithCommon(a).filter(p => (a.bagagli || []).some(b => b.partecipante_id === p.id));
  if (!pp.length) return `${subHead('Bagagli', indietro)}<div class="empty">Nessuna voce nell'archivio.</div>`;
  const conBagagli = M.hasContainers(a);
  const vista = conBagagli && S.bagVista === 'bagaglio' ? 'bagaglio' : 'persona';
  const tot = M.luggageTotals(a, sp);
  const ordina = l => l.map((b, i) => ({ b, i })).sort((x, y) => (x.b.ordine ?? Infinity) - (y.b.ordine ?? Infinity) || x.i - y.i).map(x => x.b);
  const nomeCont = id => (a.contenitori || []).find(c => c.contenitore_id === id)?.nome || id;
  const testa = `${subHead('Bagagli', indietro)}
  ${conBagagli ? `<div class="seg2" role="group" aria-label="Vista"><button data-act="bag-vista" data-v="persona" aria-pressed="${vista === 'persona'}">Per persona</button><button data-act="bag-vista" data-v="bagaglio" aria-pressed="${vista === 'bagaglio'}">Per bagaglio</button></div>` : ''}
  <div class="pline"><b>${tot.fatti} di ${tot.totale} pronti</b><span class="muted small">${tot.parziali ? `${tot.parziali} in parte` : ''}</span></div>
  ${progBar(tot.fatti, tot.totale)}`;

  if (vista === 'persona') {
    const sel = pp.find(p => p.id === chi) || pp.find(p => p.id === S.prepChi) || pp[0];
    S.prepChi = sel.id;
    const voci = ordina((a.bagagli || []).filter(b => b.partecipante_id === sel.id));
    const cats = [...new Set(voci.map(b => b.categoria || 'Varie'))];
    const riga = b => {
      const st = M.voceState(a, b, sp), righe = M.rowsOf(a, b.voce_id);
      const dove = righe.map(r => `${nomeCont(r.contenitore_id)}${(b.quantita || 1) > 1 ? ' × ' + (r.quantita || 1) : ''}`);
      if (conBagagli && st.daAssegnare > 0) dove.push(righe.length ? `${st.daAssegnare} da assegnare` : 'da assegnare a un bagaglio');
      return `<button class="row check-row${st.stato === 'parziale' ? ' half' : ''}" data-act="bag-toggle" data-id="${esc(b.voce_id)}" aria-pressed="${st.stato === 'pronta'}"><span class="tick">${st.stato === 'pronta' ? icon('check') : ''}</span>
      <span class="grow"><b>${esc(b.voce)}</b>${b.quantita ? ` <span class="muted">× ${esc(b.quantita)}</span>` : ''}${st.stato === 'parziale' ? ` <span class="pill warn">${st.pezziPronti} di ${st.pezzi} pronti</span>` : ''}${b.note ? `<br><span class="sub">${esc(b.note)}</span>` : ''}${dove.length ? `<br><span class="sub dove">${esc(dove.join(' · '))}</span>` : ''}</span></button>`;
    };
    const pr = M.luggageProgress(a, sel.id, sp);
    return `${testa}
  <div class="chips pchips" role="group" aria-label="Di chi">${pp.map(p => { const q = M.luggageProgress(a, p.id, sp); return `<a class="chip" href="#preparazione/bagagli/${encodeURIComponent(p.id)}" aria-pressed="${p.id === sel.id}">${esc(p.nome)} <span class="cnt">${q.fatti}/${q.totale}</span></a>`; }).join('')}</div>
  <div class="pline"><b>${esc(sel.nome)}</b><span class="muted small">${pr.fatti} di ${pr.totale} pronti</span></div>
  ${foldTools()}
  ${cats.map((c, n) => { const l = voci.filter(b => (b.categoria || 'Varie') === c), ok = l.filter(b => M.voceState(a, b, sp).stato === 'pronta').length;
      return fold(`bag:${sel.id}:${c}`, c, `${ok}/${l.length}`, l.map(riga).join(''), { aperta: n === 0, tono: ok === l.length ? 'tutto' : '' }); }).join('')}`;
  }

  // vista per bagaglio: ogni riga è "quella voce in quel contenitore", con il proprietario accanto
  const voceDi = id => (a.bagagli || []).find(b => b.voce_id === id);
  const conts = ordina(a.contenitori || []);
  const chiOrd = b => { const n = pp.findIndex(q => q.id === b.partecipante_id); return n < 0 ? 99 : n; }; // persone nell'ordine dell'archivio, Comune in fondo
  const rigaCont = r => { const b = voceDi(r.voce_id); if (!b) return ''; const on = M.rowReady(sp, r);
    return `<button class="row check-row" data-act="bag-riga" data-id="${esc(r.riga_id)}" aria-pressed="${on}"><span class="tick">${on ? icon('check') : ''}</span>
      <span class="grow"><b>${esc(b.voce)}</b>${(r.quantita || 1) > 1 || (b.quantita || 1) > 1 ? ` <span class="muted">× ${esc(r.quantita || 1)}${(b.quantita || 1) > (r.quantita || 1) ? ' di ' + esc(b.quantita) : ''}</span>` : ''}<br><span class="sub">${esc([personName(b.partecipante_id), b.categoria, r.note].filter(Boolean).join(' · '))}</span></span></button>`; };
  const daAss = ordina((a.bagagli || []).filter(b => M.voceState(a, b, sp).daAssegnare > 0));
  const rigaAss = b => { const st = M.voceState(a, b, sp);
    return st.righe ? `<div class="row"><span class="tick ghost"></span><span class="grow"><b>${esc(b.voce)}</b> <span class="muted">× ${st.daAssegnare} di ${esc(b.quantita || 1)}</span><br><span class="sub">${esc(personName(b.partecipante_id))} · il resto è già in un bagaglio</span></span></div>`
      : `<button class="row check-row" data-act="bag-toggle" data-id="${esc(b.voce_id)}" aria-pressed="${st.stato === 'pronta'}"><span class="tick">${st.stato === 'pronta' ? icon('check') : ''}</span><span class="grow"><b>${esc(b.voce)}</b>${b.quantita ? ` <span class="muted">× ${esc(b.quantita)}</span>` : ''}<br><span class="sub">${esc([personName(b.partecipante_id), b.categoria].filter(Boolean).join(' · '))}</span></span></button>`; };
  return `${testa}
  ${foldTools()}
  ${conts.map(c => { const l = (a.bagagli_ripartizione || []).filter(r => r.contenitore_id === c.contenitore_id).map(r => ({ r, b: voceDi(r.voce_id) })).filter(x => x.b)
        .sort((x, y) => chiOrd(x.b) - chiOrd(y.b) || (x.b.ordine ?? Infinity) - (y.b.ordine ?? Infinity)).map(x => x.r);
      const q = M.containerProgress(a, c.contenitore_id, sp);
      const sotto = esc([c.partecipante_id && c.partecipante_id !== 'COMUNE' ? personName(c.partecipante_id) : '', c.trasporto === 'stiva' ? 'in stiva' : c.trasporto === 'cabina' ? 'in cabina' : '', c.riservato_acquisti ? 'riservata agli acquisti' : ''].filter(Boolean).join(' · '));
      const nota = c.note ? `<div class="row cont-nota"><span class="grow muted small">${esc(c.note)}</span></div>` : '';
      return fold(`cont:${c.contenitore_id}`, c.nome, l.length ? `${q.fatti}/${q.totale}` : (c.riservato_acquisti ? 'vuota' : '0'), nota + (l.length ? l.map(rigaCont).join('') : `<div class="row"><span class="grow muted small">${c.riservato_acquisti ? 'Parte vuota: è riservata agli acquisti.' : 'Nessun oggetto assegnato.'}</span></div>`), { sotto, tono: l.length && q.fatti === q.totale ? 'tutto' : '' }); }).join('')}
  ${daAss.length ? fold('cont:_da_assegnare', 'Da assegnare a un bagaglio', String(daAss.length), daAss.map(rigaAss).join(''), { tono: 'avviso' }) : ''}`;
}

// Voci completate: gruppo separato e richiudibile. Resta aperto o chiuso come lo hai lasciato, finché l'app è aperta.
function doneGroup(key, label, n, html, aperta = false) {
  if (!n) return '';
  return `<details class="done-group" data-group="${key}"${(S.gruppiAperti?.[key] ?? aperta) ? ' open' : ''}><summary>${label} <span class="cnt">${n}</span>${icon('right')}</summary><div class="card tight">${html}</div></details>`;
}

function taskCard(c, st, urgenza = '') {
  const s = M.taskState(c, st);
  const sc = c.scadenza_id ? (S.arch.scadenze || []).find(x => x.scadenza_id === c.scadenza_id) : null;
  const links = M.linksFor(S.arch, 'preparazione', c.compito_id);
  return `<div class="task${s !== 'da fare' ? ' done' : ''}${urgenza ? ' ' + urgenza : ''}">
    <button class="tick-btn" data-act="task-toggle" data-id="${esc(c.compito_id)}" aria-pressed="${s !== 'da fare'}" aria-label="${s !== 'da fare' ? 'Rimetti tra le cose da fare' : 'Segna come fatto'}: ${esc(c.titolo)}"><span class="tick">${s !== 'da fare' ? icon(s === 'fatto' ? 'check' : 'x') : ''}</span></button>
    <div class="grow">
      <b>${esc(c.titolo)}</b>${s === 'non necessario' ? ' <span class="pill neutral">non necessario</span>' : ''}
      ${c.descrizione ? `<div class="small">${esc(c.descrizione)}</div>` : ''}
      <div class="sub">${esc([personName(c.partecipante_id), c.categoria, s !== 'da fare' && st[c.compito_id]?.da ? 'segnato da ' + personName(st[c.compito_id].da) : ''].filter(Boolean).join(' · '))}</div>
      ${sc ? `<a class="sc-link" href="#preparazione/scadenze">${icon('calendar')} ${esc(deadlineWhen(sc))} · ${esc(relDeadline(sc))}</a>${urgenza === 'late' ? ' <span class="pill danger">scaduta</span>' : urgenza === 'soon' ? ' <span class="pill warn">imminente</span>' : ''}` : ''}
      ${links.length ? `<div class="tools-row">${links.map(l => linkButton(l)).join('')}</div>` : ''}
      ${sc && s === 'da fare' && urgenza !== 'late' ? calRow(sc) : ''}
    </div></div>`;
}

// ---------- calendario di iOS: un file .ics per scadenza, con identificativo stabile ----------
function calTrip() { return (S.arch && S.cal[S.arch.id_viaggio]) || {}; }
function calUtili() {
  const now = M.nowMs(S.arch, S.settings.data_simulata), st = prepTrip().compiti;
  return deadlinesSorted().filter(x => M.deadlineMs(x) >= now).filter(x => { const c = (S.arch.preparazione || []).filter(k => k.scadenza_id === x.scadenza_id); return !c.length || c.some(k => M.taskState(k, st) === 'da fare'); });
}
function calButton(x) {
  const fatto = calTrip()[x.scadenza_id];
  if (S.calAsk === x.scadenza_id) return `<div class="cal-ask" id="cal-ask"><label class="small">Questa scadenza non ha un orario. A che ora vuoi l'avviso? <input type="time" id="cal-ora" value="${esc((fatto && fatto.ora) || '09:00')}"></label>
    <div class="tools-row"><button class="mini strong" data-act="cal-confirm" data-id="${esc(x.scadenza_id)}">${icon('calendar')}<span>Aggiungi</span></button><button class="mini" data-act="cal-cancel"><span>Annulla</span></button></div></div>`;
  return `<button class="mini" data-act="cal-add" data-id="${esc(x.scadenza_id)}">${icon('calendar')}<span>${fatto ? 'Di nuovo nel calendario' : 'Aggiungi al calendario'}</span></button>${fatto ? ` <span class="pill neutral" title="${esc(fmtDateTime(fatto.il))}">inviata al calendario</span>` : ''}`;
}
// Nelle cose da fare: riga a tutta larghezza sotto la scheda, come nel bozzetto approvato.
function calRow(x) {
  const fatto = calTrip()[x.scadenza_id];
  if (S.calAsk === x.scadenza_id) return `<div class="task-cal-box">${calButton(x)}</div>`;
  return `<button class="task-cal" data-act="cal-add" data-id="${esc(x.scadenza_id)}">${icon('bell')}<span>${fatto ? 'Reimposta promemoria' : 'Imposta promemoria'}</span></button>${fatto ? `<div class="sub cal-fatto">Promemoria inviato al calendario il ${esc(fmtDateTime(fatto.il))}</div>` : ''}`;
}
function calEsitoHTML() { const r = S.calEsito; return r ? `<div class="notice ${r.ok ? 'ok' : 'err'}" id="cal-esito" style="margin:10px 0"><b>${esc(r.msg)}</b></div>` : ''; }
async function calExport(lista, nome, oraScelta) {
  const st = prepTrip().compiti, mem = calTrip();
  const eventi = lista.map(x => M.deadlineEvent(S.arch, x, (S.arch.preparazione || []).filter(c => c.scadenza_id === x.scadenza_id && M.taskState(c, st) === 'da fare'), oraScelta || (mem[x.scadenza_id] && mem[x.scadenza_id].ora)));
  const ok = await shareOrDownload(nome, M.buildICS(eventi, Date.now()), 'text/calendar');
  if (!ok) return;
  const ora = nowISO(), nuovo = { ...mem };
  for (const x of lista) nuovo[x.scadenza_id] = { il: ora, ora: x.ora || oraScelta || (mem[x.scadenza_id] && mem[x.scadenza_id].ora) || '09:00' };
  S.cal = { ...S.cal, [S.arch.id_viaggio]: nuovo }; await db.kvSet('calendario', S.cal);
  S.calAsk = '';
  S.calEsito = { ok: true, msg: lista.length === 1 ? 'File del calendario creato. Aprilo con Calendario e conferma "Aggiungi": l\'avviso arriva anche ad app chiusa.' : `File con ${lista.length} scadenze creato. Aprilo con Calendario e conferma "Aggiungi tutti".${lista.some(x => !x.ora && !(mem[x.scadenza_id] && mem[x.scadenza_id].ora)) ? ' Quelle senza orario sono alle 09:00: per un orario diverso usa il pulsante della singola scadenza.' : ''}` };
  renderKeep();
}

function viewCose() {
  const st = prepTrip().compiti, now = M.nowMs(S.arch, S.settings.data_simulata);
  const scad = new Map((S.arch.scadenze || []).map(x => [x.scadenza_id, x]));
  const all = [...(S.arch.preparazione || [])].map((c, i) => ({ c, i, sc: scad.get(c.scadenza_id) || null }))
    .sort((x, y) => (x.sc ? M.deadlineMs(x.sc) : Infinity) - (y.sc ? M.deadlineMs(y.sc) : Infinity) || (x.c.ordine ?? Infinity) - (y.c.ordine ?? Infinity) || x.i - y.i);
  const daFare = all.filter(x => M.taskState(x.c, st) === 'da fare'), chiuse = all.filter(x => M.taskState(x.c, st) !== 'da fare');
  const urgenza = sc => !sc ? '' : M.deadlineMs(sc) < now ? 'late' : M.deadlineMs(sc) - now < 48 * 3600000 ? 'soon' : '';
  const giorni = []; // gruppi per giorno della scadenza, nell'ordine in cui scadono
  for (const x of daFare) { const k = x.sc ? x.sc.data : ''; let g = giorni.find(y => y.k === k); if (!g) giorni.push(g = { k, l: [] }); g.l.push(x); }
  const scadute = daFare.filter(x => urgenza(x.sc) === 'late').length, vicine = daFare.filter(x => urgenza(x.sc) === 'soon').length;
  let primoFuturo = true;
  return `
  ${subHead('Cose da fare', { href: prepVisible() ? '#preparazione' : '#oggi', label: prepVisible() ? 'Preparazione' : 'Oggi' })}
  <p class="muted small" style="margin-top:0">${daFare.length} da fare · ${chiuse.length} completate${scadute ? ` · <b class="c-red">${scadute} scadut${scadute === 1 ? 'a' : 'e'}</b>` : ''}${vicine ? ` · <b class="c-amber">${vicine} entro 48 ore</b>` : ''}</p>
  ${calUtili().length ? `<div class="tools-row" style="margin-bottom:10px"><button class="mini" data-act="cal-all">${icon('calendar')}<span>Scadenze nel calendario (${calUtili().length})</span></button></div>` : ''}
  ${calEsitoHTML()}
  ${daFare.length ? foldTools() + giorni.map(g => {
      const u = g.l.some(x => urgenza(x.sc) === 'late') ? 'late' : g.l.some(x => urgenza(x.sc) === 'soon') ? 'soon' : '';
      const aperta = !!u || (g.k && primoFuturo); if (g.k && !u) primoFuturo = false;
      const etichetta = !g.k ? 'Senza scadenza' : M.formatDateLong(g.k);
      const sotto = !g.k ? '' : esc(u === 'late' ? 'scaduta' : relTime(Math.max(...g.l.map(x => M.deadlineMs(x.sc))), g.l[0].sc.fuso));
      return fold(`cose:${g.k || '_senza'}`, etichetta, String(g.l.length), g.l.map(x => taskCard(x.c, st, urgenza(x.sc))).join(''), { aperta, tono: u, sotto });
    }).join('') : '<div class="empty">Tutto fatto.</div>'}
  ${doneGroup('cose', 'Completate', chiuse.length, chiuse.map(x => taskCard(x.c, st, '')).join(''))}
  <p class="muted small">Il calendario è quello di questo telefono: aggiungere una scadenza al calendario non la segna come fatta, e segnarla come fatta non la toglie dal calendario.</p>`;
}

function viewScadenze() {
  const st = prepTrip().compiti, now = M.nowMs(S.arch, S.settings.data_simulata);
  const list = deadlinesSorted();
  const fut = list.filter(x => M.deadlineMs(x) >= now), pass = list.filter(x => M.deadlineMs(x) < now);
  const card = x => {
    const links = M.linksFor(S.arch, 'scadenza', x.scadenza_id);
    const comp = (S.arch.preparazione || []).filter(c => c.scadenza_id === x.scadenza_id);
    const futura = M.deadlineMs(x) >= now;
    return `<div class="deadline${x.natura ? ' ' + x.natura : ''}">
      <div class="dl-when"><b>${esc(deadlineWhen(x))}</b> <span class="pill ${futura ? 'info' : 'neutral'}">${esc(relDeadline(x))}</span></div>
      <b>${esc(x.titolo)}</b>
      <div class="dl-pills">${naturaPill(x)} ${verifPill(x)}</div>
      <div class="sub">Fonte: ${esc(x.fonte)}${x.tipo ? ' · ' + esc(x.tipo) : ''}</div>
      ${comp.map(c => `<div class="sub">Da fare collegato: ${esc(c.titolo)} (${esc(M.taskState(c, st))})</div>`).join('')}
      ${links.length || futura ? `<div class="tools-row">${links.map(l => linkButton(l, DOC_TIPI.includes(l.tipo) || l.tipo === 'prenotazione' ? 'doc' : '')).join('')}${futura ? calButton(x) : ''}</div>` : ''}
    </div>`;
  };
  return `
  ${subHead('Scadenze', { href: prepVisible() ? '#preparazione' : '#oggi', label: prepVisible() ? 'Preparazione' : 'Oggi' })}
  ${calUtili().length ? `<div class="tools-row" style="margin-bottom:10px"><button class="mini" data-act="cal-all">${icon('calendar')}<span>Tutte nel calendario (${calUtili().length})</span></button></div>` : ''}
  ${calEsitoHTML()}
  ${fut.length ? `<div class="card tight">${fut.map(card).join('')}</div>` : '<div class="empty">Nessuna scadenza in arrivo.</div>'}
  ${pass.length ? doneGroup('scadenze', 'Passate', pass.length, pass.map(card).join(''), !fut.length) : ''}
  <p class="muted small">Ogni orario è indicato nel suo fuso. "Data verificata" vuol dire che giorno e ora sono stati controllati sulla fonte, non che la cosa sia stata fatta. L'app non invia notifiche: l'avviso arriva dal Calendario, se aggiungi la scadenza da qui.</p>`;
}

function activityRow(a, attuale) {
  return `<div class="act${attuale ? ' current' : ''}">
    <div class="act-time">${esc(M.timeLabel(a) || '—')}</div>
    <div class="grow">
      ${attuale ? '<span class="pill ok">Adesso</span> ' : ''}<b>${esc(a.titolo)}</b>${statoPill(a.stato_prenotazione)}
      ${a.localita ? `<div class="sub">${esc(a.localita)}</div>` : ''}
      ${a.descrizione ? `<div class="small">${esc(a.descrizione)}</div>` : ''}
      ${a.indirizzo_locale && !M.addressVerified(a) ? `<p class="addr-warn">${icon('alert')} Indirizzo da verificare</p>` : ''}
      <div class="tools-row">${activityTools(a, { withExpense: true })}</div>
    </div></div>`;
}

// ---------- 0.10.0: card delle attività, guide, immagini ----------
async function loadMediaIndex() {
  try { S.mediaIdx = S.arch ? await G.indice(S.arch.id_viaggio) : {}; } catch { S.mediaIdx = {}; }
  // Le immagini che servono all'archivio precedente (quello di "Ripristina archivio precedente") non si propongono mai per la rimozione.
  try { const prec = S.arch ? await db.kvGet('archivio_precedente') : null; S.mediaPrec = prec && prec.id_viaggio === S.arch.id_viaggio ? prec : null; } catch { S.mediaPrec = null; }
}
const ICONA_CARD = { volo: 'plane', treno: 'train', traghetto: 'arrow', trasferimento: 'car', hotel: 'bed', attrazione: 'pin', ristorante: 'fork', escursione: 'map', evento: 'ticket', libero: 'clock', altro: 'calendar' };
// Riquadro immagine: sotto c'è sempre la grafica di riserva della categoria; l'immagine, se presente sul telefono, la copre.
function mediaBox(mediaId, tipo, cls = '') {
  const m = M.mediaOf(S.arch, mediaId);
  return `<span class="mbox ${cls} t-${esc(tipo || 'altro')}">${icon(ICONA_CARD[tipo] || 'calendar')}${m && S.mediaIdx[mediaId] ? `<img data-media="${esc(mediaId)}" alt="${esc(m.testo_alternativo || m.didascalia || '')}" decoding="async">` : ''}</span>`;
}
async function hydrateMedia(root = document) {
  const trip = S.arch && S.arch.id_viaggio;
  for (const img of root.querySelectorAll('img[data-media]:not([src])')) {
    try {
      const u = await G.url(trip, S.mediaIdx[img.dataset.media]);
      if (!u) { img.remove(); continue; }
      img.onerror = () => img.remove();   // file illeggibile: resta la grafica di riserva
      img.src = u;
    } catch { img.remove(); }
  }
}
// Un'azione con una sola risorsa la apre direttamente; con più risorse apre un elenco compatto.
function actionButton(k, etichetta, ico, risorse, id, cls = '') {
  if (!risorse.length) return '';
  if (risorse.length === 1) { const r = risorse[0]; return r.media ? `<button class="mini ${cls}" data-act="media-zoom" data-id="${esc(r.media)}">${icon(ico)}<span>${esc(etichetta)}</span></button>` : r.documento ? (pagineImportate(M.documentOf(S.arch, r.documento) || {}) ? `<button class="mini ${cls}" data-act="doc-open" data-id="${esc(r.documento)}">${icon(ico)}<span>${esc(etichetta)}</span></button>` : `<button class="mini ${cls} ghost" data-act="doc-open" data-id="${esc(r.documento)}">${icon(ico)}<span>${esc(etichetta)} <em class="warn-t">· da importare</em></span></button>`) : (() => { const u = M.safeUrl(r.url); return u ? `<a class="mini ${cls}" href="${esc(u)}"${u.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${icon(ico)}<span>${esc(etichetta)}</span>${r.richiede_rete ? '<span class="net" title="Serve la rete">online</span>' : ''}</a>` : ''; })(); }
  return `<button class="mini ${cls}" data-act="act-sheet" data-k="${k}" data-id="${esc(id)}">${icon(ico)}<span>${esc(etichetta)}</span><span class="n">${risorse.length}</span></button>`;
}
const mappeDi = x => [...x.mappe, ...x.mappeStatiche.map(id => ({ media: id, etichetta: (M.mediaOf(S.arch, id) || {}).didascalia || 'Mappa del percorso' }))];
// Una sola card, tre varianti decise dal tipo di attività già presente nell'archivio (nessun campo nuovo):
//   esperienza (attrazione, escursione, evento): spazio a immagine e approfondimento;
//   compatta (ristorante, libero, altro);  logistica (volo, treno, traghetto, hotel, trasferimento): orari e documenti in primo piano.
const VARIANTE = { attrazione: 'exp', escursione: 'exp', evento: 'exp', volo: 'log', treno: 'log', traghetto: 'log', hotel: 'log', trasferimento: 'log' };
const CATEGORIA = { volo: 'Volo', treno: 'Treno', traghetto: 'Traghetto', trasferimento: 'Trasferimento', hotel: 'Hotel', attrazione: 'Visita', ristorante: 'Ristorante', escursione: 'Escursione', evento: 'Evento', libero: 'Tempo libero', altro: '' };
function statoRiga(stato) {
  if (!stato || stato === 'non necessario') return '';
  const tono = ['confermato', 'pagato'].includes(stato) ? 'ok' : stato === 'da prenotare' ? 'todo' : stato === 'da confermare' ? 'warn' : 'neutral';
  return `<p class="acard-stato ${tono}">${tono === 'ok' ? icon('check') : tono === 'todo' ? icon('ticket') : ''}<span>${esc(stato.charAt(0).toUpperCase() + stato.slice(1))}</span></p>`;
}
const spesaLink = a => `<a class="mini spesa" href="#spesa/nuova/${encodeURIComponent(a.attivita_id)}">${icon('plus')}<span>Spesa</span></a>`;
// Trasferimento semplice (nessun indirizzo, documento, collegamento o nota): una riga compatta fra le attività; toccandola si apre.
function trasferimentoSemplice(a, x) {
  return a.tipo === 'trasferimento' && !a.immagine && !x.guida && !a.indirizzo_locale && !x.indirizzo && !a.indicazioni && !a.info_pratiche && !a.avvertenze
    && ![x.mappe, x.mappeStatiche, x.biglietti, x.documenti, x.nonApribili, x.siti, x.altri].some(l => l.length);
}
// Azioni operative di un'attività: le stesse nella card e in testa alla guida. Solo quelle che hanno qualcosa da aprire.
// 0.12.0: etichette fisse e brevi (vanno a capo, non si troncano); i collegamenti con etichetta propria stanno nel corpo della card.
// 0.13.0: scheda essenziale = nulla da prenotare, nessuna guida, documento, indirizzo, collegamento o compito (colazioni, pause, riposo).
// Lì le azioni generiche non compaiono: "Spesa" solo dove si paga davvero (non nelle colazioni né nei momenti di tipo libero o altro),
// "Frasi" solo se il foglio ne associa di proprie all'attività (colonna frasi), mai quelle dedotte dal testo.
function schedaEssenziale(a, x, hl) {
  const libera = !a.stato_prenotazione || ['non necessario', 'incluso', 'facoltativo'].includes(a.stato_prenotazione);
  return libera && !x.guida && !hl && !a.indirizzo_locale && !a.indirizzo && !a.coordinate && !x.compiti.length && !x.tutti.length && !x.biglietti.length && !x.documenti.length;
}
const siPaga = a => !/colazion|breakfast/i.test(a.titolo || '') && !['libero', 'altro', 'hotel', ''].includes(a.tipo || '');
function azioniDi(a, x, { spesa = false, hl = null, corpo = false, senzaHotel = false } = {}) {
  const ess = corpo && schedaEssenziale(a, x, hl);
  if (ess) { spesa = spesa && siPaga(a); }
  const frasiCard = ess && !(a.frasi && a.frasi.length) ? [] : x.frasi;
  const hdocs = hl ? M.documentResources(S.arch, hl.hotel.documenti) : null;
  return [
    actionButton('mappe', 'Mappa', 'pin', mappeDi(x), a.attivita_id),
    actionButton('biglietti', 'Biglietti', 'ticket', [...x.biglietti, ...(hdocs ? hdocs.biglietti.filter(r => !x.biglietti.some(b => b.documento && b.documento === r.documento)) : [])], a.attivita_id, 'doc'),
    actionButton('documenti', 'Documenti', 'file', [...x.documenti, ...(hdocs ? hdocs.documenti.filter(r => !x.documenti.some(b => b.documento && b.documento === r.documento)) : [])], a.attivita_id, 'doc'),
    actionButton('siti', 'Sito', 'globe', x.siti, a.attivita_id),
    ...(hl ? M.linksFor(S.arch, 'hotel', hl.hotel.hotel_id).filter(l => !x.tutti.includes(l.url) && DOC_HOTEL.includes(l.tipo)).map(l => linkButton(l, 'doc')) : []),
    hl && !senzaHotel ? `<a class="mini" href="#hotel/${encodeURIComponent(hl.hotel.hotel_id)}" aria-label="Scheda dell'hotel">${icon('bed')}<span>Hotel</span></a>` : '',
    a.indirizzo_locale ? `<button class="mini" data-act="taxi-att" data-id="${esc(a.attivita_id)}">${icon('car')}<span>Tassista</span></button>`
      : hl && hl.hotel.indirizzo_cinese ? `<button class="mini" data-act="taxi" data-id="${esc(hl.hotel.hotel_id)}">${icon('car')}<span>Tassista</span></button>` : '',
    frasiCard.length ? `<button class="mini" data-act="frasi-att" data-id="${esc(a.attivita_id)}">${icon('speech')}<span>Frasi</span>${frasiCard.length > 1 ? `<span class="n">${frasiCard.length}</span>` : ''}</button>` : '',
    x.compiti.length ? (() => { const daFare = x.compiti.filter(c => M.taskState(c, prepTrip().compiti) === 'da fare').length; return `<a class="mini" href="#checklist/${encodeURIComponent(a.attivita_id)}">${icon('check')}<span>Checklist</span>${daFare ? `<span class="n">${daFare}</span>` : ''}</a>`; })() : '',
    ...(corpo ? [] : x.altri.map(l => linkButton(l))),
    spesa ? spesaLink(a) : '',
  ].filter(Boolean);
}
// Collegamenti con etichetta propria (prenotazione, menu, comando…): una riga ciascuno, etichetta intera.
const linkRow = l => { const u = M.safeUrl(l.url); if (!u) return ''; const ic = ['biglietto', 'voucher', 'checkin', 'prenotazione'].includes(l.tipo) ? 'ticket' : u.startsWith('shortcuts:') ? 'shortcut' : u.startsWith('tel:') ? 'phone' : l.tipo === 'app' || l.tipo === 'comando' ? 'shortcut' : 'link';
  return `<a class="ainfo-r alink" href="${esc(u)}"${u.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${icon(ic)}<span class="grow"><b>${esc(l.etichetta)}</b>${l.descrizione ? `<span class="sub"> · ${esc(l.descrizione)}</span>` : ''}</span>${l.richiede_rete ? '<span class="net">online</span>' : ''}${icon('right')}</a>`; };
// Testo delle attività con i marcatori "## ", "- " e **grassetto** (0.12.0); senza marcatori resta com'era (a capo conservati).
const inlineHTML = t => M.inlineSegments(t).map(x => x.b ? `<b>${esc(x.t)}</b>` : esc(x.t)).join('');
function testoAttivita(t) {
  if (!M.hasMarkup(t)) return `<span class="pre">${nl(t)}</span>`;
  return M.markupBlocks(t).map(b => b.tipo === 'titolo' ? `<b class="atit">${inlineHTML(b.testo)}</b>` : b.tipo === 'elenco' ? `<ul class="glist">${b.voci.map(v => `<li>${inlineHTML(v)}</li>`).join('')}</ul>` : `<span class="ablk">${inlineHTML(b.testo)}</span>`).join('');
}
// Riga del servizio (volo, treno, traghetto, tour): identificativo, tratta e orario di partenza, distinti dall'orario del compito.
// 0.13.0: l'etichetta dell'orario segue la natura dell'attività (partenza, inizio del tour, orario del buffet…); con ora_fine
// la finestra e la durata sono quelle del servizio, non dell'appuntamento. "Da verificare" compare anche senza un orario.
function servizioRiga(a) {
  const sv = M.serviceLine(a); if (!sv) return '';
  const testa = [sv.servizio ? `<b>${esc(sv.servizio)}</b>` : '', esc(sv.tratta)].filter(Boolean).join(' · ');
  const orario = sv.ora ? `<span class="acard-serv-l">${esc(sv.etichetta)}</span> <b>${esc(sv.ora)}${sv.fine ? `–${esc(sv.fine)}` : ''}</b>${sv.durata ? ` <span class="muted">· ${esc(sv.durata)}</span>` : ''}` : sv.daVerificare ? `<span class="acard-serv-l">${esc(sv.etichetta)}</span>` : '';
  return `<p class="acard-serv">${icon(ICONA_TIPO[a.tipo] || (a.tipo === 'ristorante' ? 'clock' : 'route'))}<span>${testa}${testa && orario ? '<br>' : ''}${orario}${sv.daVerificare ? ' <span class="pill warn">da verificare</span>' : ''}</span></p>`;
}
// Accesso alle guide di una card: la principale (con la sezione di destinazione, se indicata) e le aggiuntive, ognuna con la propria etichetta.
const hrefGuida = (a, g, z) => `#guida/${encodeURIComponent(g.guida_id)}/${encodeURIComponent(a.attivita_id)}${z ? '/' + encodeURIComponent(z) : ''}`;
const sezioneDi = (a, g) => (a.sezione_id && (S.arch.guide_sezioni || []).some(z => z.sezione_id === a.sezione_id && z.guida_id === g.guida_id)) ? a.sezione_id : '';
function guideLinks(a, x, escludi = null) {
  const giorno = (S.arch.giorni || []).find(g => g.data === a.data);
  return [x.guida, ...x.guideExtra].filter(g => g && g !== escludi && !(giorno && giorno.guida_id === g.guida_id)).map(g => `<a class="acard-guide" href="${hrefGuida(a, g, sezioneDi(a, g))}">${icon('book')}<span>${esc(M.guideAccessLabel(g))}</span>${icon('right')}</a>`).join('');
}
// 0.13.0: l'apertura principale della card è il contenuto pertinente all'attività: il menu o la guida se c'è, la scheda del
// soggiorno per un check-in o check-out, altrimenti la tendina con le indicazioni, se ce ne sono. Nient'altro.
function aperturaPrincipale(a, x, hl) {
  const giorno = (S.arch.giorni || []).find(g => g.data === a.data);
  const g = x.guida && !(giorno && giorno.guida_id === x.guida.guida_id) ? x.guida : null;
  if (g) return { guida: g, href: hrefGuida(a, g, sezioneDi(a, g)), etichetta: M.guideAccessLabel(g), ico: M.isGastro(g) ? 'fork' : 'book' };
  if (hl) return { hotel: hl.hotel, href: `#hotel/${encodeURIComponent(hl.hotel.hotel_id)}`, etichetta: 'Dettagli del soggiorno', ico: 'bed' };
  return null;
}
const normTesto = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\p{P}]+/gu, ' ').trim();
const DOC_HOTEL = ['voucher', 'prenotazione', 'checkin', 'biglietto'];
// Titolo di un'attività d'albergo che ripete soltanto "check-in/check-out" e il nome dell'hotel: non va scritto due volte.
const soloNomeHotel = (titolo, h) => !String(titolo || '').toLowerCase().split(String(h.nome || '').toLowerCase()).join(' ').replace(/check[\s-]?(in|out)|hotel|albergo/g, ' ').replace(/[\s\p{P}]+/gu, '');
// 0.13.0: al massimo tre azioni per riga (quattro spezzavano le etichette su iPhone).
const colonne = n => (n <= 3 ? n : n === 4 ? 2 : 3);
// hl: l'hotel a cui l'attività si riferisce con certezza (M.hotelLinks), oppure niente.
function activityCard(a, attuale, hl = null) {
  const x = M.activityActions(S.arch, a);
  const ora = M.cardTimeLabel(a);
  if (trasferimentoSemplice(a, x)) {
    const k = 'leg:' + a.attivita_id;
    const sv = M.serviceLine(a);
    return `<details class="aleg${attuale ? ' current' : ''}" data-att="${esc(a.attivita_id)}" data-group="${esc(k)}"${S.gruppiAperti?.[k] ? ' open' : ''}>
      <summary>${icon(ICONA_CARD[a.tipo])}<span class="aleg-t">${ora ? `<b>${esc(ora)}</b> · ` : ''}${esc(a.titolo)}${sv && sv.tratta ? `<span class="aleg-s">${esc(sv.tratta)}</span>` : ''}</span>${attuale ? '<span class="pill ok">Adesso</span>' : ''}<span class="chev">${icon('right')}</span></summary>
      <div class="aleg-b">${a.descrizione ? `<div class="aleg-d">${testoAttivita(a.descrizione)}</div>` : ''}${a.localita ? `<p class="sub">${esc(a.localita)}</p>` : ''}${statoRiga(a.stato_prenotazione)}<div class="tools-row">${spesaLink(a)}</div></div>
    </details>`;
  }
  const v = VARIANTE[a.tipo] || 'cmp';
  const mid = a.immagine || (x.guida && x.guida.immagine) || '';
  const conImg = !!M.mediaOf(S.arch, mid);          // l'archivio prevede un'immagine: se non è ancora sul telefono resta la grafica di riserva
  const box = conImg ? mediaBox(mid, a.tipo, 'acard-img') : '';
  const cat = hl ? (hl.ruolo === 'checkout' ? 'Check-out · hotel di partenza' : 'Check-in · hotel di questa notte') : CATEGORIA[a.tipo] || '';
  const giorno = (S.arch.giorni || []).find(g => g.data === a.data);
  const notte = giorno ? M.hotelsForDay(S.arch, giorno).destinazione : null;
  // 0.13.0: la località si mostra solo se aggiunge qualcosa: non la città del giorno, non ciò che il titolo dice già.
  // Ridondante anche quando dice le stesse parole in altro ordine ("Shenzhen · Nanshan" contro "Nanshan, Shenzhen").
  const parole = t => new Set(normTesto(t).split(' ').filter(Boolean));
  const stesseParole = (x, y) => { const px = parole(x), py = parole(y); return px.size > 0 && px.size === py.size && [...px].every(w => py.has(w)); };
  const ridondante = t => { const n = normTesto(t); return !n || normTesto(a.titolo).includes(n) || [giorno && giorno.zona_destinazione, hl && hl.hotel.citta, notte && notte.citta, a.luogo_partenza, a.luogo_arrivo].some(v => v && (normTesto(v) === n || stesseParole(v, t))); };
  const luogo = ridondante(a.localita) ? '' : a.localita;
  const apre = aperturaPrincipale(a, x, hl);
  // Indirizzo e nome cinese stanno in Tassista e Mappa: nella card compaiono solo quando quelle azioni non ci sono.
  const conTassista = !!a.indirizzo_locale || !!(hl && hl.hotel.indirizzo_cinese), conMappa = mappeDi(x).length > 0;
  const latino = a.indirizzo || (x.indirizzo && !/[㐀-鿿]/.test(x.indirizzo) ? x.indirizzo : '');
  const righe = [
    !conTassista && !conMappa && (latino || a.indirizzo_locale || a.nome_locale) ? `<div class="ainfo-r">${icon('pin')}<div class="grow">${latino ? `<b>${esc(latino)}</b>` : ''}${a.nome_locale ? `<div class="zh">${esc(a.nome_locale)}</div>` : ''}${a.indirizzo_locale ? `<div class="zh ainfo-addr">${esc(a.indirizzo_locale)}</div>` : ''}${a.indirizzo_locale && !M.addressVerified(a) ? `<div class="addr-warn">${icon('alert')} Indirizzo da verificare</div>` : ''}</div>${x.indirizzo ? `<button class="ainfo-copy" data-act="copy-addr" data-text="${esc(x.indirizzo)}" aria-label="Copia indirizzo">${icon('copy')}</button>` : ''}</div>` : '',
    a.info_pratiche ? `<div class="ainfo-r">${icon('info')}<div class="grow">${testoAttivita(a.info_pratiche)}</div></div>` : '',
    ...x.nonApribili.map(d => `<div class="ainfo-r">${icon('file')}<p class="grow">${esc(d.titolo || d.documento_id)} <span class="muted">(copia offline non presente${d.stato_file_locale ? ' · ' + esc(d.stato_file_locale) : ''})</span></p></div>`),
    ...x.altri.map(linkRow),
  ].filter(Boolean);
  const azioni = azioniDi(a, x, { spesa: true, hl, corpo: true, senzaHotel: !!(apre && apre.hotel) });
  const k = 'card:' + a.attivita_id;
  const conChev = !!apre || righe.length > 0;
  // In testa, sempre visibile: categoria, orario con la sua etichetta, titolo, riga del servizio, località utile, descrizione,
  // indicazioni (punto d'incontro, varco, uscita: indispensabili), stato, avvertenza. Nessuna tendina se non c'è altro.
  const testa = `<div class="acard-top">
      ${conImg ? `<div class="acard-side"><span class="acard-imgw">${box}</span></div>`
        : v === 'log' ? `<span class="acard-ico" aria-hidden="true">${icon(hl && hl.ruolo === 'checkout' ? 'logout' : ICONA_CARD[a.tipo] || 'calendar')}</span>` : ''}
      <div class="acard-main">
        ${cat || attuale ? `<div class="acard-cat">${v !== 'log' && !conImg && cat ? icon(ICONA_CARD[a.tipo] || 'calendar') : ''}<span>${esc(cat)}</span>${attuale ? '<span class="pill ok">Adesso</span>' : ''}</div>` : ''}
        ${ora ? `<div class="acard-time">${esc(ora)}${M.mainTimeLabel(a) ? `<span class="acard-time-l">${esc(M.mainTimeLabel(a))}</span>` : ''}</div>` : ''}
        ${hl ? `<h3>${esc(hl.hotel.nome)}</h3>
        ${hl.hotel.nome_cinese ? `<p class="acard-hotel"><span class="zh" lang="zh-Hans">${esc(hl.hotel.nome_cinese)}</span></p>` : ''}
        ${soloNomeHotel(a.titolo, hl.hotel) ? '' : `<p class="acard-d acard-tit">${esc(a.titolo)}</p>`}` : `<h3>${esc(a.titolo)}</h3>`}
        ${servizioRiga(a)}
        ${luogo ? `<p class="acard-luogo">${esc(luogo)}</p>` : ''}
        ${a.descrizione ? `<div class="acard-d">${testoAttivita(a.descrizione)}</div>` : ''}
        ${a.indicazioni ? `<div class="acard-ind">${icon('route')}<div class="grow">${testoAttivita(a.indicazioni)}</div></div>` : ''}
        ${statoRiga(a.stato_prenotazione)}
      </div>
      ${conChev ? `<span class="acard-chev" aria-hidden="true">${icon('right')}</span>` : ''}
    </div>
    ${a.avvertenze ? `<div class="acard-warn">${icon('alert')}<div class="grow">${testoAttivita(a.avvertenze)}</div></div>` : ''}`;
  const corpo = `<div class="acard-info">${righe.join('')}</div>`;
  return `<article class="acard v-${v} t-${esc(a.tipo || 'altro')}${attuale ? ' current' : ''}${conImg ? '' : ' noimg'}${conChev ? '' : ' flat'}" data-att="${esc(a.attivita_id)}"${hl ? ` data-hotel="${esc(hl.hotel.hotel_id)}" data-ruolo="${hl.ruolo}"` : ''}>
    ${apre ? `<a class="acard-open" href="${esc(apre.href)}" aria-label="${esc(apre.etichetta)}: ${esc(a.titolo)}">${testa}</a>`
      : righe.length ? `<details class="acard-fold" data-group="${esc(k)}"${S.gruppiAperti?.[k] ? ' open' : ''}><summary>${testa}</summary>${corpo}</details>` : testa}
    ${azioni.length ? `<div class="acard-acts" style="--cols:${colonne(azioni.length)}">${azioni.join('')}</div>` : ''}
    ${apre ? `<a class="acard-primary" href="${esc(apre.href)}">${icon(apre.ico)}<span>${esc(apre.etichetta)}</span>${icon('right')}</a>` : ''}
    ${apre && righe.length ? `<details class="acard-more" data-group="${esc(k)}"${S.gruppiAperti?.[k] ? ' open' : ''}><summary>${icon('info')}<span>Da sapere</span>${icon('right')}</summary>${corpo}</details>` : ''}
    ${guideLinks(a, x, apre && apre.guida)}
  </article>`;
}
// 0.12.0: guida della giornata (es. Menu delle coccole): accesso evidente in testa al giorno, nessuna tappa.
function dayGuideCard(g, data) {
  const guida = M.guideOf(S.arch, g.guida_id); if (!guida) return '';
  return `<a class="acard acard-day" href="#guida/${encodeURIComponent(guida.guida_id)}//d${encodeURIComponent(data)}" data-guida="${esc(guida.guida_id)}">
    ${guida.immagine && M.mediaOf(S.arch, guida.immagine) ? `<span class="acard-imgw">${mediaBox(guida.immagine, 'attrazione', 'acard-img')}</span>` : `<span class="acard-ico">${icon('book')}</span>`}
    <span class="grow"><span class="acard-cat">${esc(M.guideAccessLabel(guida))}</span><b>${esc(guida.titolo)}</b>${guida.nome_locale ? `<span class="zh sub">${esc(guida.nome_locale)}</span>` : ''}</span>${icon('right')}</a>`;
}
// Frasi di un'attività: foglio con le sole frasi pertinenti, cinese grande, Copia e Mostra.
function openPhrasesSheet(frasi, titolo = 'Frasi utili') {
  const L = lingue();
  closeSheet();
  const el = document.createElement('div'); el.id = 'sheet'; el.className = 'sheet-bg'; el.dataset.act = 'close-sheet';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(titolo)}"><div class="sheet-h"><b>${esc(titolo)}</b><button class="mini" data-act="close-sheet" aria-label="Chiudi">${icon('x')}</button></div>
    <div class="card tight" id="sheet-frasi">${frasi.map(f => `<div class="row frow"><span class="grow"><span class="zh frow-zh"${langAttr(L[0].html)}>${esc(f[L[0].campo] || '')}</span><br><span class="small">${esc(f.italiano)}</span></span>
      <button class="mini" data-act="copy" data-text="${esc(f[L[0].campo] || '')}" aria-label="Copia">${icon('copy')}<span>Copia</span></button><button class="mini strong" data-act="phrase" data-id="${esc(f.frase_id)}" aria-label="Mostra a schermo intero">${icon('speech')}<span>Mostra</span></button></div>`).join('')}</div></div>`;
  document.body.appendChild(el);
}
// Checklist di un'attività: i compiti collegati, con la spunta, anche a viaggio iniziato.
function viewChecklist(attId) {
  const a = (S.arch.attivita || []).find(x => x.attivita_id === attId);
  const comp = a ? M.tasksFor(S.arch, a.compiti) : [];
  const st = prepTrip().compiti, now = M.nowMs(S.arch, S.settings.data_simulata);
  const urgenza = c => { const sc = c.scadenza_id ? (S.arch.scadenze || []).find(x => x.scadenza_id === c.scadenza_id) : null; return !sc ? '' : M.deadlineMs(sc) < now ? 'late' : M.deadlineMs(sc) - now < 48 * 3600000 ? 'soon' : ''; };
  const back = { href: a ? `#programma/${a.data}` : '#programma', label: 'Programma' };
  const fatti = comp.filter(c => M.taskState(c, st) !== 'da fare').length;
  return `${subHead('Checklist', back)}
  ${a ? `<p class="muted small" style="margin-top:0">${esc([M.formatDateShort(a.data), M.timeLabel(a), a.titolo].filter(Boolean).join(' · '))} · ${fatti}/${comp.length} fatt${fatti === 1 ? 'o' : 'i'}</p>` : ''}
  ${comp.length ? `<div class="card tight" id="checklist">${comp.map(c => taskCard(c, st, urgenza(c))).join('')}</div>` : '<div class="empty">Nessun compito collegato a questa attività.</div>'}
  ${(S.arch.preparazione || []).length ? `<a class="more-link" href="${prepVisible() ? '#preparazione/cose' : '#preparazione/scadenze'}">${prepVisible() ? 'Tutte le cose da fare' : 'Tutte le scadenze'} ${icon('right')}</a>` : ''}`;
}
// 0.12.0: visore dei documenti. Pagine come immagini del pacchetto, una sotto l'altra, con ingrandimento e scorrimento;
// in testa la distinzione fra titolo valido e copia di consultazione, con dove sta l'originale; in fondo l'originale online.
async function openDocViewer(id) {
  const d = M.documentOf(S.arch, id); if (!d) return;
  const x = M.documentAccess(S.arch, d);
  closeSheet();
  const urls = [];
  for (const mid of d.pagine) { let u = null; try { u = await G.url(S.arch.id_viaggio, S.mediaIdx[mid]); } catch { /* pagina mancante */ } urls.push({ mid, u, m: M.mediaOf(S.arch, mid) }); }
  const n = urls.length, presenti = urls.filter(p => p.u).length;
  const o = document.getElementById('overlay');
  o.className = 'overlay dark-ok zoom docv';
  const onlineBtn = x.online && M.safeUrl(x.online.url) ? `<a class="docv-online" href="${esc(M.safeUrl(x.online.url))}"${M.safeUrl(x.online.url).startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${icon('globe')} ${esc(x.link ? x.online.etichetta : 'Originale online')} <span class="net">online</span></a>` : '';
  o.innerHTML = `<div class="docv-h"><div class="grow"><b class="docv-t">${esc(d.titolo || d.documento_id)}</b>${d.tipo ? `<span class="sub"> · ${esc(d.tipo)}</span>` : ''}</div><button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button></div>
    ${d.validita === 'copia' ? `<div class="docv-copy">${icon('alert')}<div class="grow"><b>Copia di consultazione</b>: il titolo valido sta altrove.${d.accesso_originale ? `<div class="pre">${nl(d.accesso_originale)}</div>` : ''}</div></div>`
      : d.validita === 'titolo' ? `<p class="docv-ok">${icon('check')} Titolo valido: mostrare questo${d.accesso_originale ? ` · ${esc(d.accesso_originale)}` : ''}</p>` : (d.accesso_originale ? `<p class="docv-ok pre">${nl(d.accesso_originale)}</p>` : '')}
    ${n ? `<div class="zoom-box docv-pages" data-act="zoom-toggle" title="Tocca per ingrandire o ridurre">${urls.map((p, i) => p.u ? `<figure class="docv-p"><img src="${esc(p.u)}" alt="${esc((p.m && (p.m.testo_alternativo || p.m.didascalia)) || `Pagina ${i + 1}`)}" decoding="async">${n > 1 ? `<figcaption>${i + 1} / ${n}</figcaption>` : ''}</figure>` : `<p class="zoom-msg docv-miss">Pagina ${i + 1} di ${n} non ancora importata su questo telefono.<br><span class="small">Altro › Archivio e backup › Importa pacchetto immagini</span></p>`).join('')}</div>
      ${presenti ? `<p class="zoom-src">${n > 1 ? `${n} pagine · ` : ''}Tocca per ingrandire, scorri con un dito, allarga con due.</p>` : ''}` : `<p class="zoom-msg">Copia offline non presente in questo archivio.${d.stato_file_locale ? `<br><span class="small">${esc(d.stato_file_locale)}</span>` : ''}</p>`}
    ${onlineBtn}`;
  o.hidden = false;
  requestWakeLock();
}
// 0.13.0: la validità dichiarata si vede prima di aprire: titolo valido (da mostrare) o copia di consultazione.
const validitaPill = v => v === 'titolo' ? ' <span class="pill ok">titolo valido</span>' : v === 'copia' ? ' <span class="pill neutral">copia</span>' : '';
function openSheet(titolo, risorse) {
  closeSheet();
  const el = document.createElement('div'); el.id = 'sheet'; el.className = 'sheet-bg'; el.dataset.act = 'close-sheet';
  el.innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(titolo)}"><div class="sheet-h"><b>${esc(titolo)}</b><button class="mini" data-act="close-sheet" aria-label="Chiudi">${icon('x')}</button></div>
    <div class="card tight">${risorse.map(r => r.media
      ? `<button class="row" data-act="media-zoom" data-id="${esc(r.media)}"><span class="badge-ico bg-blue">${icon('map')}</span><span class="grow"><b>${esc(r.etichetta)}</b><br><span class="sub">immagine salvata nel telefono${S.mediaIdx[r.media] ? '' : ' · non ancora importata'}</span></span><span class="chev">${icon('right')}</span></button>`
      : r.documento ? `<button class="row${pagineImportate(M.documentOf(S.arch, r.documento) || {}) ? '' : ' ghost'}" data-act="doc-open" data-id="${esc(r.documento)}"><span class="badge-ico bg-blue">${icon('ticket')}</span><span class="grow"><b>${esc(r.etichetta)}</b>${validitaPill(r.validita)}<br><span class="sub">${docSub(M.documentOf(S.arch, r.documento))}</span></span><span class="chev">${icon('right')}</span></button>`
      : (() => { const u = M.safeUrl(r.url); return u ? `<a class="row" href="${esc(u)}"${u.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}><span class="badge-ico bg-blue">${icon(r.tipo === 'mappa' ? 'map' : ['biglietto', 'voucher', 'checkin'].includes(r.tipo) ? 'ticket' : u.startsWith('shortcuts:') ? 'shortcut' : 'link')}</span><span class="grow"><b>${esc(r.etichetta)}</b>${validitaPill(r.validita)}<br><span class="sub">${r.richiede_rete ? 'serve la rete' : 'disponibile senza rete'}${r.descrizione ? ' · ' + esc(r.descrizione) : ''}</span></span><span class="chev">${icon('right')}</span></a>` : ''; })()).join('')}</div></div>`;
  document.body.appendChild(el);
}
function closeSheet() { const el = document.getElementById('sheet'); if (el) el.remove(); }
function openActivitySheet(id, k) {
  const a = (S.arch.attivita || []).find(x => x.attivita_id === id); if (!a) return;
  const x = M.activityActions(S.arch, a);
  // i documenti dell'hotel collegato alla card (check-in/check-out) stanno nello stesso elenco dei pulsanti
  const g = S.arch.giorni.find(d => d.data === a.data);
  const hl = g ? M.hotelLinks(S.arch, g).per[a.attivita_id] : null;
  const hd = hl ? M.documentResources(S.arch, hl.hotel.documenti) : { biglietti: [], documenti: [] };
  const elenchi = { mappe: ['Mappe e percorsi', mappeDi(x)], biglietti: ['Biglietti', [...x.biglietti, ...hd.biglietti.filter(r => !x.biglietti.some(b => b.documento === r.documento))]], documenti: ['Documenti', [...x.documenti, ...hd.documenti.filter(r => !x.documenti.some(b => b.documento === r.documento))]], siti: ['Siti', x.siti] };
  if (elenchi[k]) openSheet(elenchi[k][0], elenchi[k][1]);
}
// "sopra" e "extra" servono solo al dettaglio di un piatto (0.11.0): nome originale in testa, il resto sotto la fotografia.
async function openMediaZoom(id, extra = '', sopra = '') {
  const m = M.mediaOf(S.arch, id); if (!m) return;
  closeSheet();
  let u = null; try { u = await G.url(S.arch.id_viaggio, S.mediaIdx[id]); } catch { /* resta il messaggio */ }
  const o = document.getElementById('overlay');
  o.className = 'overlay dark-ok zoom';
  // 0.12.0: le foto dei piatti non si ingrandiscono oltre lo schermo (niente istruzioni, niente fonti operative); mappe e documenti sì.
  const piatto = m.tipo === 'piatto';
  o.innerHTML = `<button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button>${sopra}
    ${u ? `<div class="zoom-box${piatto ? ' fixed' : ''}"${piatto ? '' : ' data-act="zoom-toggle" title="Tocca per ingrandire o ridurre"'}><img src="${esc(u)}" alt="${esc(m.testo_alternativo || m.didascalia || '')}"></div>` : `<p class="zoom-msg">Immagine non ancora importata su questo telefono.<br><span class="small">Altro › Archivio e backup › Importa pacchetto immagini</span></p>`}
    ${u && !piatto ? '<p class="zoom-src">Tocca l\'immagine per ingrandirla e scorrila con un dito.</p>' : ''}${m.didascalia && !sopra ? `<p class="zoom-cap">${esc(m.didascalia)}</p>` : ''}${extra}${m.natura === 'illustrativa' ? '<p class="zoom-src zoom-ill">Fotografia illustrativa, non originale del locale.</p>' : ''}${piatto ? (m.attribuzione ? `<p class="zoom-src">${esc(m.attribuzione)}</p>` : '') : m.attribuzione || m.fonte ? `<p class="zoom-src">${esc([m.attribuzione, m.fonte].filter(Boolean).join(' · '))}</p>` : ''}`;
  o.hidden = false;
}
// 0.13.0: sull'immagine stanno la fonte (breve) e, se non è del posto, "illustrativa": si distinguono a colpo d'occhio.
function figura(id) {
  const m = M.mediaOf(S.arch, id); if (!m) return '';
  const fonte = String(m.attribuzione || m.fonte || '').replace(/^https?:\/\/(www\.)?/, '').split(/[/\s,;]/)[0].slice(0, 28);
  return `<figure class="gfig"><button data-act="media-zoom" data-id="${esc(id)}" aria-label="Ingrandisci${m.didascalia ? ': ' + esc(m.didascalia) : ''}">${mediaBox(id, m.tipo === 'mappa' ? 'escursione' : 'attrazione', m.tipo === 'mappa' ? 'gmap' : 'gfoto')}${m.natura === 'illustrativa' ? '<span class="gfig-ill">illustrativa</span>' : ''}${fonte && S.mediaIdx[id] ? `<span class="gfig-src">${esc(fonte)}</span>` : ''}</button>${m.didascalia ? `<figcaption>${esc(m.didascalia)}</figcaption>` : ''}</figure>`;
}
// Testo di una sezione: più righe brevi diventano un elenco, altrimenti paragrafi. Nessuna interpretazione oltre gli a capo.
// 0.12.0: se il testo usa i marcatori (## , - , 1) , > , **), viene disegnato a blocchi; i tipi procedura, impostazioni ed elenco sempre.
function testoSezione(t, tipo = '') {
  if (M.hasMarkup(t, tipo) || ['procedura', 'impostazioni', 'elenco'].includes(tipo)) return (tipo === 'impostazioni' ? '<p class="gill">Schema illustrativo: gli interruttori qui non si toccano, si cambiano nelle Impostazioni dell\'iPhone.</p>' : '') + blocchiHTML(M.markupBlocks(t, tipo, { base: 'tutto' }));
  const righe = String(t || '').split('\n').map(r => r.trim()).filter(Boolean);
  if (righe.length > 1 && righe.every(r => r.length <= 140)) return `<ul class="glist">${righe.map(r => `<li>${esc(r.replace(/^([-•*]|\d{1,2}[.)])\s+/, ''))}</li>`).join('')}</ul>`;
  return righe.map(r => `<p>${esc(r)}</p>`).join('');
}
// Campo da copiare: testo (cinese, numero, APN) grande e pulsante Copia; la traduzione sotto.
const copiaHTML = b => `<div class="gcopy"><span class="grow"><span class="gcopy-v${/[\u3400-\u9fff]/.test(b.testo) ? ' zh' : ''}">${esc(b.testo)}</span>${b.traduzione ? `<span class="gcopy-t">${esc(b.traduzione)}</span>` : ''}</span><button class="mini" data-act="copy" data-text="${esc(b.testo)}" aria-label="Copia ${esc(b.testo)}">${icon('copy')}<span>Copia</span></button></div>`;
function blocchiHTML(blocchi) {
  return blocchi.map(b => {
    switch (b.tipo) {
      case 'titolo': return `<h4 class="gsub-t">${inlineHTML(b.testo)}</h4>`;
      case 'elenco': return `<ul class="glist">${b.voci.map(v => `<li>${inlineHTML(v)}</li>`).join('')}</ul>`;
      case 'passo': return `<div class="gstep"><p class="gstep-t"><span class="n">${esc(b.numero)}</span><span>${inlineHTML(b.testo)}</span></p>${b.figli.map(f => f.tipo === 'copia' ? copiaHTML(f) : f.tipo === 'immagine' ? `<div class="gmedia gstep-img">${figura(f.media)}</div>` : `<p class="gstep-v">${inlineHTML(f.testo)}</p>`).join('')}</div>`;
      case 'copia': return copiaHTML(b);
      case 'immagine': return `<div class="gmedia">${figura(b.media)}</div>`;
      case 'interruttore': return `<div class="gswitch"><span class="grow">${inlineHTML(b.etichetta)}</span><span class="sw${b.acceso ? ' on' : ''}" role="img" aria-label="${b.acceso ? 'acceso' : 'spento'} (illustrativo)"><span class="sw-k"></span></span><span class="sw-t">${b.acceso ? 'ON' : 'OFF'}</span></div>`;
      case 'valore': return `<div class="gswitch gval"><span class="grow">${inlineHTML(b.etichetta)}</span><b>${esc(b.valore)}</b></div>`;
      case 'riga': return `<div class="gshop${b.priorita ? ' pri' : ''}">${b.priorita ? `<span class="gshop-star" aria-label="prioritario">${icon('star')}</span>` : ''}<div class="grow"><b>${esc(b.nome)}</b>${b.cinese ? `<span class="zh gshop-zh">${esc(b.cinese)}</span>` : ''}${b.codice || b.posizione ? `<span class="sub">${esc([b.codice, b.posizione].filter(Boolean).join(' · '))}</span>` : ''}${b.descrizione ? `<span class="small">${esc(b.descrizione)}</span>` : ''}</div></div>`;
      default: return `<p>${inlineHTML(b.testo)}</p>`;
    }
  }).join('');
}
// Frasi e compiti collegati a una sezione di guida (1.6): in fondo alla sezione.
function sezioneLink(z) {
  const fr = M.phrasesFor(S.arch, z.frasi), co = M.tasksFor(S.arch, z.compiti);
  const L = lingue();
  return `${fr.map(f => `<button class="proto-phrase gphrase" data-act="phrase" data-id="${esc(f.frase_id)}"><span class="grow"><span class="zh"${langAttr(L[0].html)}>${esc(f[L[0].campo] || '')}</span><br><span class="small">${esc(f.italiano)}</span></span><span class="chev">${icon('right')}</span></button>`).join('')}
    ${co.length ? `<div class="card tight gtasks">${co.map(c => taskCard(c, prepTrip().compiti, '')).join('')}</div>` : ''}`;
}
const ICONA_SEZIONE = { avvertenze: 'alert', descrizione: 'pin', perche: 'heart', storia: 'landmark', cosa_osservare: 'eye', curiosita: 'bulb', cosa_fare: 'check', consigli: 'info', orari: 'clock', biglietti: 'ticket', come_arrivare: 'route', mappa: 'map', galleria: 'image', aggiunte: 'plus', come_funziona: 'info', accesso: 'ticket', procedura: 'check', condizioni: 'book', impostazioni: 'grid', elenco: 'pin', altro: 'book' };
// Tendina della guida: stessa meccanica delle Emergenze (chiusa all'apertura, intestazione tutta cliccabile, più tendine aperte insieme).
function gFold(key, ico, titolo, html, extra = '', aperta = false) {
  return `<details class="fold gfold" data-group="${esc(key)}"${extra}${(S.gruppiAperti?.[key] ?? aperta) ? ' open' : ''}><summary><span class="gfold-i">${icon(ico)}</span><span class="grow"><b>${esc(titolo)}</b></span>${icon('right')}</summary><div class="gfold-b">${html}</div></details>`;
}
// 0.13.0: in testa alla guida di un trasporto (o di un tour con orario proprio) gli orari del servizio: partenza, arrivo o fine,
// durata, tratta e identificativo, dagli stessi campi della card. Nessun dato nuovo: ciò che manca non compare.
function servizioBlocco(a) {
  const sv = M.serviceLine(a); if (!sv || !sv.ora) return '';
  const [da, al] = sv.tratta ? sv.tratta.split(' → ') : ['', ''];
  const fine = sv.fine;
  return `<div class="gserv">
    <div class="gserv-row">
      <div class="gserv-t"><b>${esc(sv.ora)}</b>${da ? `<span>${esc(da)}</span>` : `<span>${esc(sv.etichetta)}</span>`}</div>
      ${fine ? `<div class="gserv-mid"><span class="gserv-arrow" aria-label="fino a">→</span>${sv.durata ? `<small>${esc(sv.durata)}</small>` : ''}</div><div class="gserv-t right"><b>${esc(fine)}</b>${al ? `<span>${esc(al)}</span>` : ''}</div>`
        : al ? `<div class="gserv-mid"><span class="gserv-arrow" aria-label="verso">→</span></div><div class="gserv-t right"><span>${esc(al)}</span></div>` : ''}
    </div>
    <p class="gserv-s">${[sv.servizio ? `<b>${esc(sv.servizio)}</b>` : '', esc(sv.etichetta) + (fine ? '' : ' ' + esc(sv.ora))].filter(Boolean).join(' · ')}${sv.daVerificare ? ' <span class="pill warn">da verificare</span>' : ''}</p>
  </div>`;
}
function viewGuida(id, attId, sezId = '') {
  const a0 = S.arch, g = M.guideOf(a0, id);
  const att = attId ? (a0.attivita || []).find(x => x.attivita_id === attId) : null;
  const dalGiorno = sezId.startsWith('d') ? sezId.slice(1) : '';   // aperta dalla giornata (guida del giorno): "d" + data
  if (dalGiorno) sezId = '';
  const back = { href: S.progScroll?.hash && S.progScroll.hash.startsWith('#programma') ? S.progScroll.hash : (att ? `#programma/${att.data}` : dalGiorno ? `#programma/${dalGiorno}` : '#programma'), label: 'Programma' };
  if (!g) return `${subHead('Guida', back, back)}<div class="empty">Guida non presente nell'archivio.</div>`;
  if (M.isGastro(g)) return viewGuidaGastro(g, att, back);   // 1.5: le altre guide proseguono qui sotto, invariate
  const tutte = M.guideSections(a0, g.guida_id);
  // Sempre visibile: la prima "descrizione" con testo fa da introduzione; le sezioni "accesso" stanno aperte subito sotto.
  // Tutto il resto va in tendine, nell'ordine dell'archivio; "condizioni" in fondo. Chi arriva con una sezione precisa la trova aperta.
  const intro = tutte.find(z => z.tipo === 'descrizione' && z.testo) || null;
  const accesso = tutte.filter(z => z !== intro && z.tipo === 'accesso');
  // 0.13.0: "avvertenze" è un riquadro giallo sempre visibile; "come_funziona" sta aperto sotto l'introduzione; "procedura"
  // parte aperta (si può chiudere). Il resto resta in tendine, "condizioni" in fondo.
  const avvert = tutte.filter(z => z.tipo === 'avvertenze'), comeFunz = tutte.filter(z => z.tipo === 'come_funziona');
  const sez = [...tutte.filter(z => z !== intro && !['accesso', 'condizioni', 'avvertenze', 'come_funziona'].includes(z.tipo)), ...tutte.filter(z => z.tipo === 'condizioni')];
  const x = att ? M.activityActions(a0, att) : null;
  const lg = M.linksFor(a0, 'guida', g.guida_id);
  // 0.12.0: aperta da una card la guida non ripete azioni, indirizzo e stato della card. Senza attività le azioni vengono dai collegamenti della guida.
  const azioni = att ? [] : [actionButton('mappe', 'Mappa', 'pin', lg.filter(l => l.tipo === 'mappa'), ''), ...lg.filter(l => l.tipo !== 'mappa').map(l => linkButton(l))].filter(Boolean);
  const k = z => `guida:${g.guida_id}:${z}`;
  if (sezId && tutte.some(z => z.sezione_id === sezId)) S.gruppiAperti = { ...(S.gruppiAperti || {}), [k(sezId)]: true };
  const corpo = z => `${z.testo ? `<div class="gtext">${testoSezione(z.testo, z.tipo)}</div>` : ''}${mediaCoda(M.mediaOutsideText(z))}${sezioneLink(z)}`;
  return `
  ${subHead('Guida', back, back)}
  ${g.immagine ? `<button class="ghero" data-act="media-zoom" data-id="${esc(g.immagine)}" aria-label="Ingrandisci l'immagine">${mediaBox(g.immagine, att ? att.tipo : 'attrazione', 'ghero-img')}</button>` : ''}
  <div class="ghead"><h1 class="gtitle">${esc(g.titolo)}</h1>${g.nome_locale ? `<p class="zh gloc">${esc(g.nome_locale)}</p>` : ''}
    ${att ? `<p class="gwhen">${esc([M.formatDateShort(att.data), M.cardTimeLabel(att)].filter(Boolean).join(' · '))}${M.mainTimeLabel(att) ? ` <span class="acard-time-l">${esc(M.mainTimeLabel(att))}</span>` : ''}</p>` : ''}</div>
  ${att ? servizioBlocco(att) : ''}
  ${accesso.map(z => `<section class="gaccess" data-tipo="accesso" data-sez="${esc(z.sezione_id)}" id="sez-${esc(z.sezione_id)}">${icon('ticket')}<div class="grow">${z.titolo ? `<b class="gaccess-t">${esc(z.titolo)}</b>` : ''}${corpo(z)}</div></section>`).join('')}
  ${intro ? (() => { const im = M.mediaOutsideText(intro).filter(m => m !== g.immagine); return `<div class="gintro">${testoSezione(intro.testo, intro.tipo)}${im.length ? `<div class="gmedia${im.length > 1 ? ' multi' : ''}">${im.map(figura).join('')}</div>` : ''}</div>`; })() : ''}
  ${avvert.map(z => `<section class="gwarn gwarn-sez" data-tipo="avvertenze" data-sez="${esc(z.sezione_id)}" id="sez-${esc(z.sezione_id)}">${icon('alert')}<div class="grow">${z.titolo ? `<b class="gaccess-t">${esc(z.titolo)}</b>` : ''}${corpo(z)}</div></section>`).join('')}
  ${comeFunz.map(z => `<section class="gopen" data-tipo="come_funziona" data-sez="${esc(z.sezione_id)}" id="sez-${esc(z.sezione_id)}"><h2 class="gsec-t">${esc(z.titolo || M.TITOLO_SEZIONE.come_funziona)}</h2>${corpo(z)}</section>`).join('')}
  ${azioni.length ? `<div class="acard-acts gacts" style="--cols:${colonne(azioni.length)}">${azioni.join('')}</div>` : ''}
  ${att ? '' : gAddrBox(g, null, k)}
  ${sez.length > 1 ? foldTools() : ''}
  ${sez.map(z => gFold(k(z.sezione_id), ICONA_SEZIONE[z.tipo] || 'book', z.titolo || M.TITOLO_SEZIONE[z.tipo] || 'Da sapere', corpo(z), ` data-tipo="${esc(z.tipo)}" data-sez="${esc(z.sezione_id)}" id="sez-${esc(z.sezione_id)}"`, z.tipo === 'procedura')).join('')}
  ${x && x.nonApribili.length && !att ? `<p class="muted small" style="margin-top:12px">${x.nonApribili.map(d => `Copia offline non presente: ${esc(d.titolo || d.documento_id)}.`).join(' ')}</p>` : ''}`;
}
// ---------- 0.11.0: scheda gastronomica (schema 1.5) ----------
// Solo per le guide con formato "gastronomica". Struttura fissa: informazioni pratiche, il nostro ordine, aggiunte,
// come funziona e cosa osservare, alternative, catalogo completo. L'app non calcola totali: il budget è quello scritto nell'archivio.
const VOUCHER_PIATTO = { incluso: 'Incluso nel voucher', aggiuntivo: 'Aggiuntivo', facoltativo: 'Facoltativo' };
function inEuro(v, cur) {
  if (!Number.isFinite(v) || !cur || cur === 'EUR') return '';
  const e = M.convert(v, cur, 'EUR', rates());
  return e === null ? '' : `≈ ${M.fmtMoney(e)} €`;
}
function prezzoHTML(v, cur, nota = '') {
  if (!Number.isFinite(v)) return '';
  const eur = inEuro(v, cur);
  return `<span class="dish-price">${esc(M.fmtPrezzo(v, cur))}</span>${nota ? ` <span class="dish-pnota">${esc(nota)}</span>` : ''}${eur ? ` <span class="dish-eur">${esc(eur)}</span>` : ''}`;
}
function avvisoIllustrative(piatti) {
  const nat = piatti.map(d => (M.mediaOf(S.arch, d.immagine) || {}).natura || '').filter((n, i) => piatti[i].immagine);
  const ill = nat.filter(n => n === 'illustrativa').length;
  if (!ill) return '';
  return `<p class="dish-ill">${ill === nat.length ? 'Fotografie illustrative, non originali del locale.' : 'Alcune fotografie sono illustrative, non originali del locale.'}</p>`;
}
function dishRow(d, conFoto) {
  const meta = [VOUCHER_PIATTO[d.voucher] || '', d.quantita].filter(Boolean).join(' · ');
  const testo = [d.nome_it, d.descrizione].filter(Boolean).map(t => /[.!?…]$/.test(t) ? t : t + '.').join(' ');
  const prezzo = prezzoHTML(d.prezzo, d.valuta, d.prezzo_nota);
  return `<button class="dish${conFoto ? '' : ' nofoto'}" data-act="dish-zoom" data-id="${esc(d.piatto_id)}" data-ruolo="${esc(d.ruolo)}" aria-label="Dettaglio: ${esc(d.nome_originale)}">
    ${conFoto ? `<span class="dish-img">${mediaBox(d.immagine, 'ristorante')}</span>` : ''}
    <span class="dish-b"><span class="zh dish-zh">${esc(d.nome_originale)}</span>
      ${testo ? `<span class="dish-it">${esc(testo)}</span>` : ''}
      ${meta ? `<span class="dish-meta">${esc(meta)}</span>` : ''}
      ${prezzo ? `<span class="dish-pr">${prezzo}</span>` : ''}
      ${d.note ? `<span class="dish-note">${esc(d.note)}</span>` : ''}</span></button>`;
}
// Se nessun piatto dell'elenco ha una foto, niente riquadri vuoti: solo testo. Se qualcuno ce l'ha, gli altri hanno il riquadro di riserva.
function dishList(piatti) {
  const conFoto = piatti.some(d => d.immagine);
  return `<div class="dishes">${piatti.map(d => dishRow(d, conFoto)).join('')}</div>`;
}
async function openDishZoom(id) {
  const d = (S.arch.piatti || []).find(x => x.piatto_id === id); if (!d) return;
  const sost = d.sostituisce ? (S.arch.piatti || []).find(x => x.piatto_id === d.sostituisce) : null;
  const prezzo = prezzoHTML(d.prezzo, d.valuta, d.prezzo_nota);
  // Il nome originale sta in testa, sopra la fotografia: si legge (e si mostra al cameriere) senza scorrere.
  const testa = `<div class="dish-det dish-det-top"><p class="zh dish-det-zh">${esc(d.nome_originale)}</p>${d.pinyin ? `<p class="dish-det-py">${esc(d.pinyin)}</p>` : ''}</div>`;
  const scheda = `<div class="dish-det">
    ${d.nome_it ? `<p class="dish-det-it">${esc(d.nome_it)}</p>` : ''}
    ${d.descrizione ? `<p class="dish-det-d">${esc(d.descrizione)}</p>` : ''}
    ${[VOUCHER_PIATTO[d.voucher] || '', d.quantita].filter(Boolean).length || prezzo ? `<p class="dish-det-m">${esc([VOUCHER_PIATTO[d.voucher] || '', d.quantita].filter(Boolean).join(' · '))}${prezzo ? ` ${prezzo}` : ''}</p>` : ''}
    ${d.note ? `<p class="dish-det-d">${esc(d.note)}</p>` : ''}
    ${sost ? `<p class="dish-det-d">In alternativa a: <span class="zh">${esc(sost.nome_originale)}</span>${sost.nome_it ? ` (${esc(sost.nome_it)})` : ''}</p>` : ''}</div>`;
  if (d.immagine && M.mediaOf(S.arch, d.immagine)) return openMediaZoom(d.immagine, scheda, testa);
  closeSheet();
  const o = document.getElementById('overlay');
  o.className = 'overlay dark-ok zoom';
  o.innerHTML = `<button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button><div class="dish-det-solo">${testa}${scheda}</div>`;
  o.hidden = false;
}
function viewGuidaGastro(g, att, back) {
  const a0 = S.arch;
  const k = z => `guida:${g.guida_id}:${z}`;
  const tutte = M.guideSections(a0, g.guida_id);
  const intro = tutte.find(z => z.tipo === 'descrizione' && z.testo) || null;
  const aggiunte = tutte.filter(z => z.tipo === 'aggiunte');
  const altre = tutte.filter(z => z !== intro && z.tipo !== 'aggiunte');
  const p = M.guideDishes(a0, g.guida_id);
  const corpo = z => `${z.testo ? `<div class="gtext">${testoSezione(z.testo, z.tipo)}</div>` : ''}${mediaCoda(M.mediaOutsideText(z))}${sezioneLink(z)}`;
  // Voucher: prima l'immagine salvata nel telefono (senza rete), altrimenti il primo collegamento di tipo voucher.
  const lg = M.linksFor(a0, 'guida', g.guida_id);
  const x0 = att ? M.activityActions(a0, att) : null;
  const vLink = g.voucher_immagine ? null : ((x0 ? x0.biglietti : lg).find(l => l.tipo === 'voucher') || null);
  const vUrl = vLink ? M.safeUrl(vLink.url) : '';
  const x = x0 && vUrl ? { ...x0, biglietti: x0.biglietti.filter(l => l !== vLink) } : x0;
  // 0.12.0: aperta da una card, la scheda non ripete le azioni né le avvertenze della card; resta il voucher.
  const azioni = att ? []
    : [actionButton('mappe', 'Mappa', 'pin', lg.filter(l => l.tipo === 'mappa'), ''), ...lg.filter(l => l.tipo !== 'mappa' && l !== vLink).map(l => linkButton(l))].filter(Boolean);
  const voucherBtn = g.voucher_immagine
    ? `<button class="btn gvoucher" data-act="media-zoom" data-id="${esc(g.voucher_immagine)}">${icon('ticket')} Apri voucher${S.mediaIdx[g.voucher_immagine] ? '' : '<span class="sub"> · non ancora importato</span>'}</button>`
    : vUrl ? `<a class="btn gvoucher" href="${esc(vUrl)}"${vUrl.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${icon('ticket')} Apri voucher${vLink.richiede_rete ? '<span class="net" title="Serve la rete">online</span>' : ''}</a>` : '';
  // Stato: quello dell'attività (nessuno stato nuovo), con l'importo del voucher se c'è; "non necessario" non si mostra.
  const stato = att && att.stato_prenotazione !== 'non necessario' ? att.stato_prenotazione : '';
  const conV = Number.isFinite(g.voucher_importo);
  const tono = ['confermato', 'pagato'].includes(stato) ? 'ok' : ['da prenotare', 'da confermare'].includes(stato) ? 'warn' : 'neutral';
  const maiusc = t => t.charAt(0).toUpperCase() + t.slice(1);
  const badgeTesto = conV ? `${stato === 'pagato' ? 'Voucher pagato' : stato ? `Voucher · ${stato}` : 'Voucher'} · ${M.fmtPrezzo(g.voucher_importo, g.voucher_valuta)}` : stato ? maiusc(stato) : '';
  const vEur = conV ? inEuro(g.voucher_importo, g.voucher_valuta) : '';
  const quando = att ? [M.formatDateShort(att.data), att.fascia && att.ora_inizio ? M.ETICHETTA_FASCIA[att.fascia] : '', M.timeLabel(att)].filter(Boolean).join(' · ') : '';
  const bEur = Number.isFinite(g.budget_importo) ? inEuro(g.budget_importo, g.budget_valuta) : '';
  const perCategoria = [];
  p.catalogo.forEach(d => { const c = d.categoria || ''; let gr = perCategoria.find(y => y.c === c); if (!gr) perCategoria.push(gr = { c, l: [] }); gr.l.push(d); });
  return `
  ${subHead('Guida', back, back)}
  <div class="gastro" data-formato="gastronomica">
  ${g.immagine ? `<button class="ghero" data-act="media-zoom" data-id="${esc(g.immagine)}" aria-label="Ingrandisci l'immagine">${mediaBox(g.immagine, 'ristorante', 'ghero-img')}</button>` : ''}
  <div class="ghead"><h1 class="gtitle">${esc(g.titolo)}</h1>${g.nome_locale ? `<p class="zh gloc">${esc(g.nome_locale)}</p>` : ''}
    ${quando ? `<p class="gwhen">${esc(quando)}</p>` : ''}${g.orario_apertura ? `<p class="gprat-r"><span class="muted">Orario del locale:</span> ${esc(g.orario_apertura)}</p>` : ''}</div>
  ${att ? '' : gAddrBox(g, att, k)}
  ${att ? '' : g.posizione ? `<p class="gprat-pos">${esc(g.posizione)}</p>` : ''}
  ${badgeTesto ? `<p class="gbadge ${tono}">${tono === 'ok' ? icon('check') : ''}<span>${esc(badgeTesto)}</span>${vEur ? `<span class="dish-eur">${esc(vEur)}</span>` : ''}</p>` : ''}
  ${voucherBtn}
  ${azioni.length ? `<div class="acard-acts gacts" style="--cols:${colonne(azioni.length)}">${azioni.join('')}</div>` : ''}
  ${p.ordine.length ? `<section class="gsec" data-sez="ordine"><h2 class="gsec-t">Il nostro ordine</h2>${avvisoIllustrative(p.ordine)}${dishList(p.ordine)}</section>` : ''}
  ${Number.isFinite(g.budget_importo) ? `<p class="gprat-r gbudget">Budget indicativo${g.budget_nota ? ' ' + esc(g.budget_nota) : ''}: <b>${esc(M.fmtPrezzo(g.budget_importo, g.budget_valuta))}</b>${bEur ? ` <span class="dish-eur">${esc(bEur)}</span>` : ''}</p>` : ''}
  ${intro ? `<div class="gintro gintro-dopo">${testoSezione(intro.testo)}${mediaCoda(M.mediaOutsideText(intro))}</div>` : ''}
  ${aggiunte.map(z => `<section class="gsec gsub" data-sez="aggiunte"><h3 class="gsec-s">${esc(z.titolo || 'Aggiunte')}</h3>${corpo(z)}</section>`).join('')}
  ${altre.length ? `<section class="gsec" data-sez="come"><h2 class="gsec-t">Come funziona e cosa osservare</h2>
    ${altre.map(z => z.tipo === 'come_funziona'
      ? `<div class="ginfo" data-tipo="come_funziona">${icon('info')}<div class="grow">${z.titolo ? `<b>${esc(z.titolo)}</b>` : ''}${corpo(z)}</div></div>`
      : `<div class="gblk" data-tipo="${esc(z.tipo)}"><h3 class="gsec-s">${esc(z.titolo || M.TITOLO_SEZIONE[z.tipo] || 'Da sapere')}</h3>${corpo(z)}</div>`).join('')}</section>` : ''}
  ${p.alternative.length ? `<section class="gsec" data-sez="alternative"><h2 class="gsec-t">Alternative</h2>${avvisoIllustrative(p.alternative)}${dishList(p.alternative)}</section>` : ''}
  ${p.catalogo.length ? gFold(k('_catalogo'), 'book', `Catalogo completo (${p.catalogo.length})`, `${avvisoIllustrative(p.catalogo)}${perCategoria.map(gr => `${gr.c ? `<h4 class="gcat">${esc(gr.c)}</h4>` : ''}${dishList(gr.l)}`).join('')}`, ' data-sez="catalogo"') : ''}
  ${g.nota_prezzi ? `<p class="gnota">${esc(g.nota_prezzi)}</p>` : ''}
  ${att ? (() => {
    // 0.13.0: se la card ha già Mappa e Tassista, l'indirizzo non si ripete. Resta solo l'indicazione specifica di accesso (posizione).
    const coperto = !!(x0 && mappeDi(x0).length && att.indirizzo_locale);
    if (coperto) return g.posizione ? `<p class="gprat-pos gdove" data-sez="dove">${icon('pin')}<span>${esc(g.posizione)}</span></p>` : '';
    return g.indirizzo_locale || g.indirizzo || att.indirizzo_locale || att.indirizzo || g.posizione ? gFold(k('_dove'), 'pin', 'Dove si trova', `${gAddrBox(g, att, k)}${g.posizione ? `<p class="gprat-pos">${esc(g.posizione)}</p>` : ''}`, ' data-sez="dove"') : '';
  })() : ''}
  </div>`;
}
// Indirizzo e fonti: stessi riquadri della guida normale.
function gAddrBox(g, att, k) {
  const locale = g.indirizzo_locale || (att && att.indirizzo_locale) || '', latino = g.indirizzo || (att && att.indirizzo) || '';
  const coord = g.coordinate || (att && att.coordinate) || '', sist = g.coordinate ? g.sistema_coordinate : (att && att.sistema_coordinate) || '';
  return locale || latino || coord ? `<div class="acard-info gaddr-box"><div class="ainfo-r">${icon('pin')}<div class="grow">${latino ? `<b>${esc(latino)}</b>` : ''}${locale ? `<div class="zh ainfo-addr">${esc(locale)}</div>` : ''}${coord ? `<details class="gcoord" data-group="${esc(k('_coord'))}"${S.gruppiAperti?.[k('_coord')] ? ' open' : ''}><summary><span>Coordinate</span>${icon('right')}</summary><div class="sub">${esc(coord)}<br>${sist ? `Sistema cartografico: ${esc(sist)}` : 'Sistema cartografico non indicato'}</div></details>` : ''}</div>
    ${locale || latino ? `<button class="ainfo-copy" data-act="copy-addr" data-text="${esc(locale || latino)}" aria-label="Copia indirizzo">${icon('copy')}</button>` : ''}</div></div>` : '';
}
// Immagini della sezione mostrate in coda: solo quelle non già collocate nel testo con "[M123]".
function mediaCoda(ids) { return ids.length ? `<div class="gmedia${ids.length > 1 ? ' multi' : ''}">${ids.map(figura).join('')}</div>` : ''; }
function gFonti(g, k) {
  return g.fonti || g.verificato_il ? `<details class="gfonti" data-group="${esc(k('_fonti'))}"${S.gruppiAperti?.[k('_fonti')] ? ' open' : ''}><summary>${icon('book')}<span>Fonti e verifica delle informazioni</span>${icon('right')}</summary><div class="small">${g.fonti ? testoSezione(g.fonti) : ''}${g.verificato_il ? `<p class="muted">Informazioni verificate il ${esc(M.formatDateShort(g.verificato_il))}</p>` : ''}</div></details>` : '';
}
// Pannello "Immagini e mappe" in Archivio e backup.
function mediaPanelHTML() {
  const st = M.mediaStatus(S.arch, S.mediaIdx, S.mediaPrec);
  if (!st.richiesti.length && !st.inutilizzati.length && !S.mediaEsito) return '';
  const n = st.presenti.length, t = st.richiesti.length, r = S.mediaEsito;
  const rev = Object.values(S.mediaIdx).map(v => v.revisione || '').sort().pop();
  return `<h2>Immagini e mappe</h2>
  <div class="card" id="media-panel">
    ${r ? `<div class="notice ${r.ok ? 'ok' : 'err'}"><b>${esc(r.msg)}</b>${r.dettagli && r.dettagli.length ? `<ul>${r.dettagli.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}</div>` : ''}
    <div class="mcount"><b>${n} / ${t}</b><span class="sub">risorse disponibili senza rete</span></div>
    ${progBar(n, t)}
    <p class="muted small" style="margin:8px 0 12px">${t === 0 ? 'L\'archivio non richiede immagini.' : n === t ? 'Tutte le immagini richieste dall\'archivio sono su questo telefono.' : `${t - n} ${t - n === 1 ? 'immagine ancora da importare' : 'immagini ancora da importare'}.`}${rev ? ` Ultimo pacchetto: revisione ${esc(rev)}.` : ''}</p>
    <div class="stack">
      <button class="btn primary" data-act="media-import">${icon('download')} Importa pacchetto immagini</button>
      ${st.mancanti.length ? `<details class="more" data-group="media-mancanti"${S.gruppiAperti?.['media-mancanti'] ? ' open' : ''}><summary>Visualizza risorse mancanti (${st.mancanti.length})</summary><div class="card tight">${st.mancanti.map(m => `<div class="row"><span class="grow"><b>${esc(m.media_id)}</b> <span class="pill neutral">${esc(m.tipo)}</span><br><span class="sub">${esc([m.file, m.didascalia].filter(Boolean).join(' · '))}</span></span></div>`).join('')}</div></details>` : ''}
      ${st.inutilizzati.length ? `<button class="btn" data-act="media-clean">${S.mediaArmed ? `Conferma: rimuovi ${st.inutilizzati.length} immagini` : `Rimuovi ${st.inutilizzati.length} ${st.inutilizzati.length === 1 ? 'immagine non più usata' : 'immagini non più usate'}`}</button>` : ''}
    </div>
    <p class="muted small" style="margin-top:10px">Le immagini arrivano con un file a parte, da File o AirDrop. Non sono nel backup: conserva il pacchetto. Importare un archivio o un backup non le tocca.</p>
  </div>`;
}
async function onImportMedia() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  S.mediaArmed = false;
  try {
    if (file.size > 80 * 1024 * 1024) throw new Error('File troppo grande (oltre 80 MB): dividi il pacchetto in più parti.');
    let raw; try { raw = JSON.parse((await file.text()).replace(/^﻿/, '')); } catch { throw new Error('Il file non è leggibile o è incompleto.'); }
    const v = M.validateImagePackage(raw, { idViaggio: S.arch.id_viaggio });
    if (!v.ok) { S.mediaEsito = { ok: false, msg: 'Pacchetto non importato: le immagini già presenti sono intatte.', dettagli: v.errori }; return render(); }
    const es = await G.importa(S.arch.id_viaggio, v.pacchetto, raw.dati, nowISO());
    await loadMediaIndex();
    const st = M.mediaStatus(S.arch, S.mediaIdx);
    const nonUsate = v.pacchetto.immagini.filter(m => !st.richiesti.some(x => x.media_id === m.media_id)).length;
    const dett = [];
    if (es.obsolete.length) dett.push(`${es.obsolete.length} immagini del pacchetto sono più vecchie di quelle già presenti e non le hanno sostituite: ${es.obsolete.slice(0, 6).join(', ')}${es.obsolete.length > 6 ? '…' : ''}.`);
    if (nonUsate) dett.push(`${nonUsate} immagini del pacchetto non sono citate dall'archivio di questo telefono: forse l'archivio va aggiornato.`);
    if (st.mancanti.length) dett.push(`Mancano ancora ${st.mancanti.length} immagini richieste dall'archivio${v.pacchetto.completo ? ': il pacchetto è stato creato da un archivio diverso da quello di questo telefono' : ' (pacchetto parziale)'}.`);
    S.mediaEsito = { ok: true, msg: `Pacchetto ${v.pacchetto.revisione}: ${es.nuove} nuove, ${es.sostituite} sostituite, ${es.uguali} già presenti.`, dettagli: dett };
  } catch (e) { S.mediaEsito = { ok: false, msg: (e.message || String(e)) + (/Nessuna immagine/.test(e.message || '') ? '' : ' Le immagini già presenti sono intatte.') }; }
  render();
}
async function onCleanMedia() {
  if (!S.mediaArmed) { S.mediaArmed = true; return renderKeep(); }
  S.mediaArmed = false;
  try {
    await loadMediaIndex();
    const st = M.mediaStatus(S.arch, S.mediaIdx, S.mediaPrec);
    const n = await G.rimuovi(S.arch.id_viaggio, st.inutilizzati);
    await loadMediaIndex();
    S.mediaEsito = { ok: true, msg: n ? `${n} immagini non più usate rimosse.` : 'Nessuna immagine da rimuovere: quelle rimaste servono all\'archivio precedente.' };
  } catch (e) { S.mediaEsito = { ok: false, msg: 'Rimozione non riuscita: ' + (e.message || e) }; }
  render();
}

function viewProgramma(sel) {
  const a = S.arch, t = today();
  const ctx = M.dayContext(a, t);
  const g = a.giorni.find(x => x.data === sel) || ctx.giorno;
  const i = a.giorni.indexOf(g);
  const prev = a.giorni[i - 1], next = a.giorni[i + 1];
  const { partenza, destinazione, trasferimento } = M.hotelsForDay(a, g);
  // Documenti del giorno: quelli degli hotel restano nella scheda dell'hotel e in Documenti, qui farebbero solo rumore.
  const docs = (a.documenti || []).filter(d => d.data === g.data && String(d.tipo || '').trim().toLowerCase() !== 'hotel');
  const att = M.activitiesForDay(a, g.data);
  const usaAttivita = M.dayUsesActivities(a, g.data);
  const n = g.data === t ? M.nextActivity(a, t, M.nowTimeIn(a.fuso_orario)) : null;
  const attuale = n && n.stato === 'adesso' ? n.attivita : null;
  // 0.10.0: nei giorni con attività l'hotel compare una volta sola. Se una card di check-in o check-out si riferisce
  // con certezza a un hotel, è lei l'accesso alla scheda; altrimenti resta la riga dell'hotel, come prima.
  const hl = M.hotelLinks(a, g);
  const hotelRighe = [
    hl.partenza && !hl.collegati.has(hl.partenza.hotel_id) && hl.incerte ? hotelCard(hl.partenza, 'Check-out · hotel di partenza') : '',
    destinazione && !hl.collegati.has(destinazione.hotel_id) ? hotelCard(destinazione, hl.arrivo ? 'Check-in · hotel di questa notte' : 'Hotel di questa notte') : '',
  ].filter(Boolean);
  const rotta = M.dayRoute(a, g);
  return `
  ${subHead(M.formatDateLong(g.data), null)}
  <div class="daystrip">
    ${a.giorni.map(d => {
      const [, , dd] = d.data.split('-');
      return `<a href="#programma/${d.data}/k" class="${d.data === t ? 'today' : ''}" aria-current="${d.data === g.data}">${esc(M.formatDateShort(d.data).split(' ')[0])}<b>${+dd}</b></a>`;
    }).join('')}
  </div>
  <div class="daynav">
    ${prev ? `<a class="btn" href="#programma/${prev.data}/k" aria-label="Giorno precedente">${icon('left')}</a>` : '<span class="btn" style="visibility:hidden"></span>'}
    <div class="title"><b>${rotta ? `${esc(rotta.da)} <span class="rotta-f" aria-label="verso">→</span> ${esc(rotta.a)}` : esc(g.zona_destinazione)}</b>${g.data === t ? ' <span class="pill info">Oggi</span>' : ''}<br><span class="sub">${rotta ? 'Trasferimento · ' : ''}Giorno ${i + 1} di ${a.giorni.length}</span></div>
    ${next ? `<a class="btn" href="#programma/${next.data}/k" aria-label="Giorno successivo">${icon('right')}</a>` : '<span class="btn" style="visibility:hidden"></span>'}
  </div>
  ${usaAttivita ? `
    ${g.guida_id ? dayGuideCard(g, g.data) : ''}
    <div class="acards">${att.map(x => activityCard(x, x === attuale, hl.per[x.attivita_id] || null)).join('')}</div>
    ${hotelRighe.length ? `<div class="card tight" id="prog-hotel">${hotelRighe.join('')}</div>` : ''}
    <div class="prog-rie">
      ${docs.length ? pFold('prog:doc', 'copy', 'Documenti del giorno', `<div class="card tight" id="prog-docs">${docs.map(docRow).join('')}</div>`, docs.length) : ''}
    </div>` : `
  ${g.programma ? `<div class="card accent-blue"><h3>Programma</h3><p class="pre">${nl(g.programma)}</p></div>`
      : (docs.length || g.spostamenti || g.note || destinazione ? '' : `<div class="card"><h3>Giornata libera</h3><p class="muted small">Nessuna attività in programma.</p></div>`)}
  ${docs.length ? `<h2>Documenti del giorno</h2><div class="card tight" id="prog-docs">${docs.map(docRow).join('')}</div>` : ''}
  ${g.spostamenti ? `<div class="card"><h3>Spostamenti</h3><p class="pre">${nl(g.spostamenti)}</p></div>` : ''}
  ${g.note ? `<div class="card"><h3>Note</h3><p class="pre small">${nl(g.note)}</p></div>` : ''}
  ${destinazione ? `<h2>Hotel</h2><div class="card tight" id="prog-hotel">${hotelCard(destinazione, trasferimento ? 'Check-in' : 'Notte')}</div>` : ''}`}
  ${g.valuta_predefinita ? `<p class="muted small">Valuta del giorno: ${esc(g.valuta_predefinita)}</p>` : ''}`;
}

// Riepilogo a tendina in fondo alla giornata.
function pFold(key, ico, titolo, html, conta = '', cls = '') {
  return `<details class="fold gfold pfold ${cls}" data-group="${esc(key)}"${S.gruppiAperti?.[key] ? ' open' : ''}><summary><span class="gfold-i">${icon(ico)}</span><span class="grow"><b>${esc(titolo)}</b></span>${conta !== '' ? `<span class="cnt">${conta}</span>` : ''}${icon('right')}</summary><div class="gfold-b">${html}</div></details>`;
}

// Sottotitolo di un documento: come si apre e che cosa è (titolo valido o copia).
function docSub(d) {
  if (!d) return '';
  const x = M.documentAccess(S.arch, d);
  return esc([d.tipo, x.offline ? (pagineImportate(d) ? `apri senza rete${d.pagine.length > 1 ? ` · ${d.pagine.length} pagine` : ''}` : 'pagine non ancora importate su questo telefono') : x.online ? (x.online.richiede_rete ? 'apri online · serve la rete' : 'apri') : 'copia offline non presente',
    x.offline || x.online ? '' : d.stato_file_locale].filter(Boolean).join(' · '));
}
function docRow(d) {
  const x = M.documentAccess(S.arch, d), u = x.online && M.safeUrl(x.online.url);
  const inner = `<span class="badge-ico bg-blue">${icon(x.offline || u ? 'ticket' : 'file')}</span>
    <span class="grow"><b>${esc(d.titolo || d.documento_id)}</b>${validitaPill(d.validita)}<br><span class="sub">${docSub(d)}</span></span>`;
  if (x.offline) return `<button class="row${pagineImportate(d) ? '' : ' ghost'}" data-act="doc-open" data-id="${esc(d.documento_id)}">${inner}<span class="chev">${icon('right')}</span></button>`;
  return u ? `<a class="row" href="${esc(u)}"${u.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${inner}<span class="chev">${icon('right')}</span></a>` : `<div class="row">${inner}</div>`;
}

function viewHotelList() {
  const a = S.arch, t = today();
  const { destinazione } = M.hotelsForDay(a, M.dayContext(a, t).giorno);
  return `
  ${subHead('Hotel', null)}
  <div class="eyebrow">${a.hotel.length} soggiorni</div>
  <div class="card tight" style="margin-top:10px">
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
  ${subHead(h.citta || 'Hotel', { href: '#hotel', label: 'Hotel' })}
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
  ${hotelDocsHTML(h)}
  ${M.linksFor(S.arch, 'hotel', h.hotel_id).length ? `<div class="tools-row" style="margin-bottom:12px">${M.linksFor(S.arch, 'hotel', h.hotel_id).map(l => linkButton(l)).join('')}</div>` : ''}
  ${hotelBookingHTML(h)}`;
}
// 0.12.0: documenti dell'hotel (voucher IT e CN) apribili direttamente, prima offline.
function hotelDocsHTML(h) {
  const docs = (h.documenti || []).map(id => M.documentOf(S.arch, id)).filter(Boolean);
  return docs.length ? `<div class="card tight" id="hotel-docs">${docs.map(docRow).join('')}</div>` : '';
}
// 0.12.0: blocco prenotazione leggibile (colonne 1.6); la prosa di dettagli_prenotazione resta solo quando non c'è nulla di strutturato.
function hotelBookingHTML(h) {
  if (!M.hotelBookingStructured(h)) return h.dettagli_prenotazione ? `<h2>Prenotazione</h2><div class="card"><p class="pre small">${nl(h.dettagli_prenotazione)}</p></div>` : '';
  const righe = t => String(t || '').split('\n').map(r => r.trim()).filter(Boolean);
  const kv = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const copia = v => v ? `<span class="hcopy"><span${/\s/.test(v) && v.length > 24 ? ' class="long"' : ''}>${esc(v)}</span><button class="mini" data-act="copy" data-text="${esc(v)}" aria-label="Copia ${esc(v)}">${icon('copy')}</button></span>` : '';
  const fr = M.phrasesFor(S.arch, h.frasi), L = lingue();
  const key = 'hotel:canc:' + h.hotel_id;
  return `<h2>Prenotazione</h2>
  <div class="card" id="hotel-booking"><dl class="kv">
    ${kv('Check-in', h.check_in_ora ? `dalle ${esc(h.check_in_ora)}` : '')}
    ${kv('Check-out', h.check_out_ora ? `entro le ${esc(h.check_out_ora)}` : '')}
    ${kv('Camera', esc(h.camera))}
    ${kv('Colazione', esc(h.colazione))}
    ${kv('Extra', esc(h.extra))}
    ${kv('Pagamento', esc(h.pagamento))}
    ${kv('N. prenotazione', copia(h.prenotazione_numero))}
    ${kv('N. conferma', copia(h.conferma_numero))}
  </dl>
  ${h.servizi_inclusi ? `<h3 class="hb-t">Servizi inclusi</h3><ul class="glist">${righe(h.servizi_inclusi).map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
  ${h.richieste ? `<h3 class="hb-t">Richieste</h3><ul class="glist">${righe(h.richieste).map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
  ${fr.length ? `<div class="tools-row" style="margin-top:8px"><button class="mini" data-act="frasi-hotel" data-id="${esc(h.hotel_id)}">${icon('speech')}<span>Frasi per la reception</span>${fr.length > 1 ? `<span class="n">${fr.length}</span>` : ''}</button></div>` : ''}
  ${h.cancellazione ? `<details class="more" data-group="${esc(key)}"${S.gruppiAperti?.[key] ? ' open' : ''}><summary>Cancellazione e penali</summary><p class="pre small" style="margin:6px 0 0">${nl(h.cancellazione)}</p></details>` : ''}
  </div>`;
}

function openTaxi(id) {
  const h = M.hotelById(S.arch, id);
  if (h) taxiOverlay({ locale: h.nome_cinese, indirizzo: h.indirizzo_cinese, originale: h.indirizzo_originale, latino: h.nome, telefono: h.telefono, stato: h.stato_indirizzo, verificato: M.addressVerified(h), chiama: 'Chiama hotel' });
}
function openTaxiActivity(id) {
  const a = (S.arch.attivita || []).find(x => x.attivita_id === id);
  if (a) { const d = M.taxiDestination(a); taxiOverlay({ locale: d.nome, indirizzo: d.indirizzo, originale: '', latino: d.latino, telefono: '', stato: d.stato, verificato: d.verificato }); }
}
// 0.13.0: solo la destinazione finale, grande: nome e indirizzo in lingua locale, sotto una traduzione discreta.
// Niente partenza, percorso, titolo dell'attività o testo di pianificazione. "Copia destinazione" per le app di trasporto.
function taxiOverlay(t) {
  const o = document.getElementById('overlay');
  o.className = 'overlay taxi';
  const nome = t.locale || t.latino || '';
  const copia = [t.locale, t.indirizzo || t.originale].filter(Boolean).join('\n');
  o.innerHTML = `
    <button class="close" data-act="close-overlay" aria-label="Chiudi">${icon('x')}</button>
    <div class="taxi-body">
      ${t.indirizzo ? (t.verificato ? '' : `<p class="taxi-warn">Indirizzo NON verificato${t.stato ? ' (' + esc(t.stato) + ')' : ''}: confrontalo con la prenotazione.</p>`) : '<p class="taxi-warn">Indirizzo in lingua locale non disponibile: mostro quello originale.</p>'}
      <div class="taxi-name zh" lang="zh-Hans">${esc(nome)}</div>
      <div class="taxi-addr zh" lang="zh-Hans">${esc(t.indirizzo || t.originale || '—')}</div>
      ${t.latino && t.latino !== nome ? `<div class="taxi-latin">${esc(t.latino)}</div>` : ''}
      ${t.telefono ? `<div class="taxi-tel">${esc(t.telefono)}</div>` : ''}
    </div>
    <div class="tools">${copia ? `<button data-act="copy" data-text="${esc(copia)}">${icon('copy')} Copia destinazione</button>` : ''}${t.telefono ? `<button data-act="tel" data-tel="${esc(t.telefono)}">${esc(t.chiama || 'Chiama')}</button>` : ''}<button data-act="close-overlay">Chiudi</button></div>`;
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
  return `<nav class="seg3" aria-label="Sezioni di Soldi">${items.map(([k, l]) => `<a href="#soldi/${k}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}

function viewSoldi(sub) {
  const head = `${subHead(sub === 'converti' ? 'Convertitore' : sub === 'spese' ? 'Spese' : 'Riepilogo', null)}${seg(sub)}`;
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
  <h2>Costo effettivo stimato</h2>
  <div class="card tight" id="costo-out"></div>
  ${viewCommissioni()}
  <div class="notice warn small">Cambio <b>indicativo</b>. Il costo effettivo dipende da carta, app di pagamento, commissioni e cambio applicato al momento dell'addebito.</div>
  <h2>Tassi in uso</h2>
  <div class="card tight">${Object.values(r).filter(c => c.valuta !== 'EUR').map(c => `
    <div class="row"><span class="grow"><b>1 EUR = ${c.unita_per_1_eur ? esc(String(c.unita_per_1_eur).replace('.', ',')) : '—'} ${esc(c.valuta)}</b>
      ${c.unita_per_1_eur && isDemoRate(c) ? ' <span class="pill danger">DIMOSTRATIVO</span>' : ''}${!c.unita_per_1_eur ? ' <span class="pill warn">mancante</span>' : ''}
      ${c.manuale ? ' <span class="pill info">manuale</span>' : ''}${c.online ? ' <span class="pill ok">online</span>' : ''}
      <br><span class="sub">${esc([c.online ? '' : c.fonte, (c.data_aggiornamento || c.data_online) && 'agg. ' + (c.data_aggiornamento || c.data_online), c.online ? '' : c.stato].filter(Boolean).join(' · ') || 'fonte non indicata')}</span>
      ${c.manualeSuperato ? '<br><span class="sub">Il tuo tasso manuale è più vecchio di quello dell\'archivio: uso l\'archivio.</span>' : ''}
      ${c.onlineNonUsato ? `<br><span class="sub">Tasso online disponibile (${esc(String(c.onlineNonUsato.v).replace('.', ','))}, agg. ${esc(c.onlineNonUsato.data)}): non usato, perché vale il tuo tasso manuale.</span>` : ''}</span>
      <button class="chip" data-act="rate-edit" data-cur="${esc(c.valuta)}">Modifica</button></div>`).join('')}
  </div>
  <div id="rate-form"></div>
  <button class="btn" data-act="rates-refresh">${icon('swap')} Aggiorna i cambi adesso <span class="net-tag">online</span></button>
  <p class="muted small" style="margin-top:10px">${S.cambiOnline.controllato_il ? `Ultimo controllo online riuscito: ${esc(fmtDateTime(S.cambiOnline.controllato_il))}.` : 'Nessun aggiornamento online ancora riuscito.'}
    Per ogni valuta resta salvato sul telefono l'ultimo tasso valido, con data e fonte: vale anche senza rete ed entra nel backup.
    La richiesta non contiene dati tuoi: né spese, né itinerario, né posizione.
    Fonte dei tassi online: <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>.</p>
  <div class="card"><h3>Quale tasso viene usato</h3>
    <ol class="order small"><li><b>Manuale</b>, se lo hai inserito: il tasso online non lo sostituisce mai. Cede solo a un archivio importato con data più recente, e l'app lo scrive. Per toglierlo: Modifica › Togli il tasso manuale.</li>
    <li><b>Online</b>, se non è più vecchio di quello dell'archivio.</li><li><b>Archivio</b> del viaggio.</li></ol>
    <p class="muted small" style="margin:8px 0 0">Le spese già salvate conservano il tasso del momento in cui le hai registrate.</p></div>`;
}

// 0.10.1: impostazioni delle commissioni. Restano su questo telefono (impostazioni locali): non sono nell'archivio,
// non viaggiano con la sincronizzazione e non cambiano il formato del backup.
function commissioni() {
  const c = S.settings.commissioni || {};
  const pers = c.carta === 'personalizzata' && Number.isFinite(c.carta_pct) && c.carta_pct >= 0 && c.carta_pct <= 100;
  return { metodo: c.metodo === 'carta' ? 'carta' : 'wechat', carta: pers ? 'personalizzata' : 'amex', carta_pct: pers ? c.carta_pct : M.COMMISSIONI.amex_pct, wechat_esente: c.wechat_esente === true };
}
const pctTxt = v => String(Math.round(v * 1000) / 1000).replace('.', ',') + '%';
function viewCommissioni() {
  const c = commissioni();
  const chip = (act, val, cur, txt) => `<button class="chip" data-act="${act}" data-val="${val}" aria-pressed="${val === cur}">${txt}</button>`;
  return `<details class="more" data-group="commissioni"${S.gruppiAperti?.commissioni ? ' open' : ''}><summary>Commissioni: ${c.metodo === 'wechat' ? 'WeChat Pay' : 'carta'}, ${c.carta === 'amex' ? 'American Express' : 'altra carta'} ${esc(pctTxt(c.carta_pct))}${c.metodo === 'wechat' && c.wechat_esente ? ', esenzione WeChat' : ''} · Modifica</summary>
    <div class="card"><div class="field"><span class="flabel">Pagamento</span><div class="chips">${chip('comm-metodo', 'wechat', c.metodo, 'WeChat Pay con carta')}${chip('comm-metodo', 'carta', c.metodo, 'Carta direttamente')}</div></div>
    <div class="field"><span class="flabel">Profilo della carta</span><div class="chips">${chip('comm-carta', 'amex', c.carta, `American Express ${pctTxt(M.COMMISSIONI.amex_pct)}`)}${chip('comm-carta', 'personalizzata', c.carta, 'Altra carta')}</div></div>
    ${c.carta === 'personalizzata' ? `<label class="field"><span>Commissione della carta, in %</span><input id="comm-pct" inputmode="decimal" autocomplete="off" value="${esc(String(c.carta_pct).replace('.', ','))}"></label>` : ''}
    <div class="field"><span class="flabel">Commissione WeChat Pay</span><div class="chips">${chip('comm-wechat', 'standard', c.wechat_esente ? 'esente' : 'standard', `Standard: ${M.COMMISSIONI.wechat_pct}% oltre ${M.COMMISSIONI.wechat_soglia_cny} CNY`)}${chip('comm-wechat', 'esente', c.wechat_esente ? 'esente' : 'standard', 'Esenzione promozionale')}</div></div>
    <p class="muted small" style="margin:0">WeChat Pay: nessuna commissione per pagamento fino a ${M.COMMISSIONI.wechat_soglia_cny} CNY inclusi; oltre, ${M.COMMISSIONI.wechat_pct}% sull'intero importo. La commissione della carta si calcola sul totale, compresa quella di WeChat. Queste scelte restano su questo telefono.</p></div></details>`;
}
function rateOrigine(c) {
  const quando = c.online ? [c.data_online && `tasso del ${c.data_online}`, c.scaricato_il && `scaricato il ${fmtDateTime(c.scaricato_il)}`]
    : c.manuale ? [c.salvato_il ? `inserito il ${fmtDateTime(c.salvato_il)}` : c.data_aggiornamento && `inserito il ${c.data_aggiornamento}, ora non registrata`]
    : [c.data_aggiornamento ? `agg. ${c.data_aggiornamento}` : 'data non indicata'];
  return [c.online ? 'Online' : c.manuale ? 'Manuale' : 'Archivio del viaggio', c.fonte, ...quando].filter(Boolean).join(' · ');
}
function updateCosto() {
  const out = document.getElementById('costo-out');
  if (!out) return;
  const r = rates(), amt = M.parseAmount(S.convAmt || ''), from = S.convFrom, rc = r[from] || {}, c = commissioni();
  const riga = (k, v, extra = '') => `<div class="row"><span class="grow">${k}</span><span class="${extra || 'spesa-amt'}">${v}</span></div>`;
  if (from === 'EUR') { out.innerHTML = '<div class="row muted">La stima delle commissioni vale per importi in valuta estera: scegli CNY, MOP o un\'altra valuta.</div>'; return; }
  if (!rc.unita_per_1_eur) { out.innerHTML = `<div class="row"><span class="grow"><span class="pill warn">Tasso mancante</span> per ${esc(from)}: inseriscilo con Modifica qui sotto.</span></div>`; return; }
  const st = isFinite(amt) ? M.stimaCosto({ importo: amt, valuta: from, unita_per_1_eur: rc.unita_per_1_eur, carta_pct: c.carta_pct, wechat: c.metodo === 'wechat', wechat_esente: c.wechat_esente }) : null;
  const eur = v => st ? M.fmtMoney(v) + ' €' : '—';
  const w = st?.wechat;
  out.innerHTML = [
    `<div class="row" id="costo-totale"><span class="grow"><b>Addebito totale stimato</b></span><span class="spesa-amt" style="font-size:24px">${eur(st?.totale)}</span></div>`,
    riga(`Controvalore<br><span class="sub">${isFinite(amt) ? esc(M.fmtMoney(amt) + ' ' + from) : 'importo'} al cambio ${esc(String(rc.unita_per_1_eur).replace('.', ','))} ${esc(from)}/EUR</span>`, eur(st?.controvalore)),
    c.metodo === 'wechat' ? riga(`Commissione WeChat Pay<br><span class="sub">${w ? (w.applicabile ? `${w.pct ? '' : '0%, '}${esc(w.motivo)}${w.cny ? ` (${esc(M.fmtMoney(w.cny))} ${esc(from)})` : ''}` : `non calcolata: ${esc(w.motivo)}`) : `0% fino a ${M.COMMISSIONI.wechat_soglia_cny} CNY inclusi, ${M.COMMISSIONI.wechat_pct}% oltre${c.wechat_esente ? ' (esenzione attiva)' : ''}`}</span>`, eur(w?.eur ?? 0)) : '',
    riga(`Commissione ${c.carta === 'amex' ? 'American Express' : 'carta'} ${esc(pctTxt(c.carta_pct))}<br><span class="sub">sul totale${c.metodo === 'wechat' ? ', compresa la commissione WeChat' : ''}</span>`, eur(st?.carta.eur)),
    `<div class="row"><span class="grow sub">Cambio usato: 1 EUR = ${esc(String(rc.unita_per_1_eur).replace('.', ','))} ${esc(from)}${isDemoRate(rc) ? ' <span class="pill danger">DIMOSTRATIVO</span>' : ''}<br>${esc(rateOrigine(rc))}${rc.online && navigator.onLine === false ? '<br>Senza rete: è l\'ultimo tasso salvato.' : ''}<br>
      <b>È una stima.</b> L'importo contabilizzato è quello dell'estratto conto della carta, con il cambio applicato dal circuito al momento dell'addebito. Le spese già registrate non vengono ricalcolate.</span></div>`,
  ].join('');
}

function updateConverter() {
  updateCosto();
  const out = document.getElementById('conv-out');
  if (!out) return;
  const r = rates(), amt = M.parseAmount(S.convAmt || '');
  const from = S.convFrom;
  out.innerHTML = Object.keys(r).filter(k => k !== from).map(k => {
    const v = isFinite(amt) ? M.convert(amt, from, k, r) : null;
    return `<div class="row"><span class="grow muted">${k}</span><span class="spesa-amt" style="font-size:24px">${isFinite(amt) ? M.fmtMoney(v) : '—'}</span></div>`;
  }).join('') || '<div class="row muted">Nessuna altra valuta.</div>';
}

// Cambi online (UX14). Un errore di rete non tocca i tassi già salvati.
const CAMBI_URL = 'https://open.er-api.com/v6/latest/EUR';
const CAMBI_OGNI_MS = 12 * 3600 * 1000, CAMBI_RIPROVA_MS = 15 * 60 * 1000;
async function refreshRates(richiesto = false) {
  if (!S.arch || S.cambiInCorso) return;
  const valute = S.arch.cambi.map(c => c.valuta).filter(v => v !== 'EUR');
  if (!valute.length) return;
  if (!richiesto) {
    if (navigator.onLine === false) return;
    const completo = valute.every(v => S.cambiOnline.tassi[v]);
    if (completo && S.cambiOnline.controllato_il && Date.now() - Date.parse(S.cambiOnline.controllato_il) < CAMBI_OGNI_MS) return;
    if (S.cambiTentativo && Date.now() - S.cambiTentativo < CAMBI_RIPROVA_MS) return;
  }
  S.cambiInCorso = true; S.cambiTentativo = Date.now();
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(CAMBI_URL, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctrl.signal });
    if (!res.ok) throw new Error('risposta ' + res.status);
    const dati = M.parseOnlineRates(await res.json(), valute);
    if (!dati) throw new Error('risposta non valida');
    // Valuta per valuta: una risposta parziale o più vecchia non cancella né sovrascrive un tasso valido più recente.
    const ora = nowISO();
    const nuovo = M.mergeOnlineRates(S.cambiOnline, { controllato_il: ora, tassi: Object.fromEntries(Object.entries(dati.tassi).map(([v, n]) => [v, { v: n, data: dati.data, fonte: dati.fonte, scaricato_il: ora }])) });
    await db.kvSet('cambi_online', nuovo);
    S.cambiOnline = nuovo;
    if (richiesto) toast('Cambi aggiornati');
    if (location.hash.startsWith('#soldi') && !document.getElementById('rate-val')) renderKeep();
  } catch (e) {
    if (richiesto) toast('Cambi non aggiornati: rete o servizio non disponibile. Restano quelli salvati.', 4000);
  } finally { clearTimeout(timer); S.cambiInCorso = false; }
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
    <span class="sub">${esc([s.ora_locale, s.categoria, s.metodo_pagamento, s.registrata_da ? personName(s.registrata_da) : s.dispositivo].filter(Boolean).join(' · '))}</span></span>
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
  <p class="muted small">Gli importi in euro sono stimati con il tasso registrato al momento della spesa, non con l'addebito reale. Dalla 0.10.2 le spese nuove pagate con carta o app comprendono le commissioni stimate; quelle registrate prima restano senza.</p>
  ${block('Per categoria', sm.perCategoria, true)}
  ${block('Per giorno (durante il viaggio)', sm.perGiorno.map(([d, v]) => [M.formatDateShort(d), v]))}
  ${block('Per metodo di pagamento', sm.perMetodo)}`;
}

function viewSpesaForm(id, fromActivity) {
  const a = S.arch;
  const existing = id && id !== 'nuova' ? S.spese.find(s => s.id === id) : null;
  const r = rates();
  const cats = a.categorie_spesa || DEFAULT_CATEGORIE;
  const mets = a.metodi_pagamento || DEFAULT_METODI;
  const g = M.dayContext(a, today()).giorno;
  // precompilazione facoltativa da un'attività (#spesa/nuova/ID_ATTIVITA)
  const att = !existing && fromActivity ? (a.attivita || []).find(x => x.attivita_id === fromActivity) : null;
  const metodo = mets.includes(S.settings.ultimo_metodo) ? S.settings.ultimo_metodo : mets[0];
  const f = S.form = existing ? { ...existing } : {
    id: null, _draftId: uuid(), valuta: localCurrency(), categoria: (att && M.categoryForActivity(att, cats)) || cats[0], metodo_pagamento: metodo, tipo_spesa: 'viaggio',
    data_locale: today(), ora_locale: M.nowTimeIn(a.fuso_orario), localita: (att && att.localita) || g.zona_destinazione || '',
    descrizione: att ? att.titolo : '', importo_originale: '', riferimento_prenotazione: '', note: '', attivita_id: att ? att.attivita_id : '',
  };
  S.formDirty = false; S.saving = false;
  const chips = (field, arr) => `<div class="chips">${arr.map(v => `<button class="chip green" data-act="form-chip" data-field="${field}" data-val="${esc(v)}" aria-pressed="${f[field] === v}">${esc(v)}</button>`).join('')}</div>`;
  const label = t => `<span class="flabel">${t}</span>`;
  const dettagliAperti = existing && (f.descrizione || f.riferimento_prenotazione || f.note || f.tipo_spesa === 'prenotazione');
  return `
  ${subHead(existing ? 'Modifica spesa' : 'Nuova spesa', { href: S.formBack || '#soldi/spese', label: S.formBack && S.formBack !== '#soldi/spese' ? 'Indietro' : 'Spese' })}
  ${att || existing ? `<div class="form-title" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px"><span class="muted small">${att ? 'da ' + esc(att.titolo) : ''}</span>${existing ? `<button class="btn" data-act="delete-spesa" style="width:auto;min-height:40px;color:var(--red)">Elimina</button>` : ''}</div>` : ''}
  <label class="field amount"><span class="sr">Importo</span><input id="f-importo" data-field="importo_originale" class="amount-input big" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0,00" aria-label="Importo" value="${esc(existing ? Number(f.importo_originale).toFixed(2).replace('.', ',') : '')}"></label>
  <div class="field">${chips('valuta', Object.keys(r))}</div>
  <p class="muted small" id="f-preview" style="margin:-6px 4px 14px"></p>
  <div class="field">${label('Categoria')}${chips('categoria', cats)}</div>
  <div class="field">${label('Pagato con')}${chips('metodo_pagamento', mets)}</div>
  <div id="f-error"></div>
  <div class="savebar"><button class="btn green" id="f-save" data-act="save-spesa">${icon('check')} <span id="f-save-label">Salva spesa</span></button></div>
  <details class="more"${dettagliAperti ? ' open' : ''}><summary>Dettagli facoltativi</summary>
    <label class="field"><span>Descrizione</span><input data-field="descrizione" value="${esc(f.descrizione)}" placeholder="es. taxi per l'hotel" autocomplete="off"></label>
    <div class="grid2">
      <label class="field"><span>Data</span><input type="date" data-field="data_locale" value="${esc(f.data_locale)}"></label>
      <label class="field"><span>Ora</span><input type="time" data-field="ora_locale" value="${esc(f.ora_locale)}"></label>
    </div>
    <label class="field"><span>Località prevista</span><input data-field="localita" value="${esc(f.localita)}" autocomplete="off"></label>
    <p class="muted small" style="margin:-8px 4px 14px">Proposta dal programma del giorno, non dalla posizione del telefono.</p>
    <div class="field">${label('Tipo')}
      <div class="chips"><button class="chip green" data-act="form-chip" data-field="tipo_spesa" data-val="viaggio" aria-pressed="${f.tipo_spesa !== 'prenotazione'}">Durante il viaggio</button>
      <button class="chip green" data-act="form-chip" data-field="tipo_spesa" data-val="prenotazione" aria-pressed="${f.tipo_spesa === 'prenotazione'}">Prenotazione già pagata</button></div></div>
    <label class="field"><span>Riferimento prenotazione</span><input data-field="riferimento_prenotazione" value="${esc(f.riferimento_prenotazione || '')}" autocomplete="off"></label>
    <label class="field"><span>Note</span><textarea data-field="note">${esc(f.note || '')}</textarea></label>
  </details>
  ${existing ? `<p class="muted small" style="margin-top:12px">Registrata il ${esc(fmtDateTime(existing.creata_il))}${existing.registrata_da ? ' da ' + esc(personName(existing.registrata_da)) : ''} su ${esc(existing.dispositivo || '—')}.${existing.modificata_da && existing.modificata_il !== existing.creata_il ? ' Ultima modifica di ' + esc(personName(existing.modificata_da)) + ', ' + esc(fmtDateTime(existing.modificata_il)) + '.' : ''} Tasso salvato: ${existing.unita_per_1_eur ?? '—'} ${esc(existing.valuta)} per 1 EUR.${String(existing.fonte_cambio || '').includes(M.MARCA_COMMISSIONI) ? ' ' + esc(existing.fonte_cambio.slice(existing.fonte_cambio.indexOf(M.MARCA_COMMISSIONI))) + '.' : ''}</p>` : ''}`;
}

// 0.10.2: stima con commissioni per una spesa. Spesa nuova: sì, se il metodo ha commissioni. Spesa già registrata:
// solo se era stata salvata con le commissioni (marcatore in fonte_cambio): le spese vecchie non vengono ricalcolate.
function stimaSpesa(f, amt, rate, existing) {
  if (f.valuta === 'EUR' || !rate || !isFinite(amt) || amt <= 0) return null;
  if (existing && !String(existing.fonte_cambio || '').includes(M.MARCA_COMMISSIONI)) return null;
  const tipo = M.metodoCommissione(f.metodo_pagamento);
  if (!tipo) { const v = Math.round(amt / rate * 100) / 100; return { controvalore: v, totale: v, nessuna: true, dettaglio: `nessuna (${f.metodo_pagamento || 'metodo non indicato'})` }; }
  const c = commissioni();
  const st = M.stimaCosto({ importo: amt, valuta: f.valuta, unita_per_1_eur: rate, carta_pct: c.carta_pct, wechat: tipo === 'wechat', wechat_esente: c.wechat_esente });
  if (!st) return null;
  const nomeCarta = c.carta === 'amex' ? 'American Express' : 'carta';
  st.dettaglio = [st.wechat && st.wechat.applicabile ? `WeChat ${M.fmtMoney(st.wechat.eur)} € (${st.wechat.esente ? 'esenzione' : pctTxt(st.wechat.pct)})` : '', `${nomeCarta} ${M.fmtMoney(st.carta.eur)} € (${pctTxt(st.carta.pct)})`].filter(Boolean).join(', ');
  return st;
}

function updateSpesaPreview() {
  const p = document.getElementById('f-preview');
  if (!p || !S.form) return;
  const f = S.form, amt = M.parseAmount(f.importo_originale);
  const btn = document.getElementById('f-save-label');
  if (btn) btn.textContent = isFinite(amt) && amt > 0 ? `Salva ${M.fmtMoney(amt, f.valuta)}` : 'Salva spesa';
  const r = rates();
  const rate = f.id && S.spese.find(s => s.id === f.id)?.valuta === f.valuta ? f.unita_per_1_eur : r[f.valuta]?.unita_per_1_eur;
  if (f.valuta === 'EUR') { p.textContent = ''; return; }
  if (!rate) { p.innerHTML = '<span class="pill warn">Tasso mancante</span> la spesa verrà salvata senza stima in euro.'; return; }
  const existing = f.id ? S.spese.find(s => s.id === f.id) : null;
  const st = stimaSpesa(f, amt, rate, existing);
  const demo = isDemoRate(r[f.valuta] || {}) ? ' <span class="pill danger">DIMOSTRATIVO</span>' : '';
  p.innerHTML = st && st.nessuna ? `≈ ${M.fmtMoney(st.totale, 'EUR')} · nessuna commissione per ${esc(f.metodo_pagamento || 'questo metodo')} · tasso ${esc(String(rate).replace('.', ','))} ${esc(f.valuta)}/EUR${demo}`
    : st
    ? `<b>≈ ${M.fmtMoney(st.totale, 'EUR')} con commissioni stimate</b> (${M.fmtMoney(st.controvalore)} € + ${esc(st.dettaglio)}) · tasso ${esc(String(rate).replace('.', ','))} ${esc(f.valuta)}/EUR${demo}`
    : `≈ ${M.fmtMoney(isFinite(amt) ? amt / rate : null, 'EUR')}${existing && f.valuta !== 'EUR' && !String(existing.fonte_cambio || '').includes(M.MARCA_COMMISSIONI) ? ' (registrata senza commissioni: non ricalcolata)' : ''} · tasso ${esc(String(rate).replace('.', ','))} ${esc(f.valuta)}/EUR${demo}`;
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
  const st = stimaSpesa(f, amt, rate, existing);
  const fonteBase = String((keepRate ? existing.fonte_cambio : (r[f.valuta]?.fonte || '')) || '').split(' · ' + M.MARCA_COMMISSIONI)[0];
  const now = nowISO();
  const s = {
    ...(existing || {}), ...f,
    id: existing ? existing.id : f._draftId, id_viaggio: existing ? existing.id_viaggio : S.arch.id_viaggio,
    importo_originale: Math.round(amt * 100) / 100, unita_per_1_eur: rate,
    importo_eur_stimato: st ? st.totale : rate ? Math.round(amt / rate * 100) / 100 : null,
    fonte_cambio: rate ? [fonteBase, st ? `${M.MARCA_COMMISSIONI}: ${st.dettaglio}` : ''].filter(Boolean).join(' · ') : '',
    ricevuta_file: existing?.ricevuta_file || '',
    dispositivo: existing ? existing.dispositivo : (S.settings.dispositivo || 'iPhone'), device_id: existing ? existing.device_id : S.settings.device_id,
    creata_il: existing ? existing.creata_il : now, modificata_il: now, eliminata: false,
    registrata_da: existing ? (existing.registrata_da || '') : me(), modificata_da: me(),
  };
  delete s._draftId;
  S.saving = true; if (btn) btn.disabled = true;
  try {
    await db.spesaPut(s); // stesso id a ogni tentativo: un secondo salvataggio sovrascrive, non duplica
  } catch (e) { S.saving = false; if (btn) btn.disabled = false; err.innerHTML = `<div class="notice err">Salvataggio non riuscito: ${esc(e.message || e)}</div>`; return; }
  S.formDirty = false;
  if (!existing && s.metodo_pagamento && S.settings.ultimo_metodo !== s.metodo_pagamento) { S.settings.ultimo_metodo = s.metodo_pagamento; saveSettings().catch(() => {}); }
  const i = S.spese.findIndex(x => x.id === s.id);
  if (i >= 0) S.spese[i] = s; else S.spese.push(s);
  toast(existing ? 'Spesa aggiornata' : 'Spesa salvata sul telefono');
  requestPersistence();
  await famTouch();
  location.hash = S.formBack || '#soldi/spese';
}

async function deleteSpesa(btn) {
  if (S.deleteArmed !== S.form.id) { S.deleteArmed = S.form.id; btn.textContent = 'Conferma eliminazione'; btn.className = 'btn red'; btn.style.color = '#fff'; return; }
  const s = { ...S.spese.find(x => x.id === S.form.id), eliminata: true, modificata_il: nowISO(), modificata_da: me() };
  await db.spesaPut(s); // eliminazione "soft": resta traccia per la futura sincronizzazione
  S.spese[S.spese.findIndex(x => x.id === s.id)] = s;
  S.deleteArmed = null;
  await famTouch();
  toast('Spesa eliminata');
  location.hash = '#soldi/spese';
}

// ---------- altro ----------
function viewAltro() {
  const row = (href, ic, tone, title, sub) => `<a class="row" href="${href}"><span class="badge-ico bg-${tone}">${icon(ic)}</span><span class="grow"><b>${title}</b>${sub ? `<br><span class="sub">${sub}</span>` : ''}</span><span class="chev">${icon('right')}</span></a>`;
  return `
  ${subHead('Altro', null)}
  <div class="card tight">${row('#emergenze', 'lifebuoy', 'red', 'Assistenza ed emergenze', 'Numeri, consolato, assicurazione, hotel')}
    ${prepVisible() ? row('#preparazione', 'luggage', 'blue', 'Preparazione', 'Bagagli, cose da fare, scadenze') : scadVisible() ? row('#preparazione/scadenze', 'calendar', 'blue', 'Scadenze', 'Termini e orari da ricordare') : ''}</div>
  <h2>Strumenti</h2>
  <div class="card tight">
    ${row('#frasi', 'speech', 'violet', 'Frasario', `${(S.arch.frasi || []).length} frasi`)}
    ${row('#strumenti', 'shortcut', 'violet', 'Comandi Rapidi e app', 'Controllo IP e collegamenti')}
    ${row('maps://', 'map', 'violet', 'Mappe', 'Apre l\'app Mappe, senza inviare destinazioni né posizione')}
  </div>
  <h2>Dati</h2>
  <div class="card tight">
    ${row('#famiglia', 'mobile', 'blue', 'Famiglia', famTrip().in_attesa ? `${famTrip().in_attesa} ${famTrip().in_attesa === 1 ? 'modifica locale' : 'modifiche locali'} non ancora in un pacchetto` : 'Condividi spese e preparativi con gli altri telefoni')}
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
  ${subHead('Frasario', { href: '#altro', label: 'Altro' })}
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
  const links = M.genericLinks(S.arch);
  return `
  ${subHead('Comandi Rapidi e app', { href: '#altro', label: 'Altro' })}
  ${links.length ? `<div class="card tight">${links.map(l => { const u = M.safeUrl(l.url); return u ? `<a class="row" href="${esc(u)}"><span class="badge-ico bg-violet">${icon(u.startsWith('shortcuts:') ? 'shortcut' : 'link')}</span><span class="grow"><b>${esc(l.etichetta)}</b>${l.richiede_rete ? ' <span class="pill neutral">serve la rete</span>' : ''}${l.descrizione ? `<br><span class="sub">${esc(l.descrizione)}</span>` : ''}</span><span class="chev">${icon('right')}</span></a>` : `<div class="row muted">${esc(l.etichetta)}: collegamento non consentito</div>`; }).join('')}</div>`
    : '<div class="empty">Nessun collegamento nell\'archivio.</div>'}
  ${M.ipCheckLink(S.arch) ? '<p class="muted small">"Controllo IP" ha bisogno della rete: il servizio interrogato vede per forza l\'indirizzo IP da cui parte la richiesta. Dice da dove risulti collegata, non dimostra che una VPN sia sicura.</p>' : ''}
  <p class="muted small">I collegamenti "shortcuts://" aprono l'app Comandi Rapidi ed eseguono il comando con quel nome esatto. Alla fine resti in Comandi Rapidi: per tornare qui usa lo scorrimento tra le app.</p>`;
}

// Schermata Emergenze: ogni blocco è una tendina (chiusa all'inizio, ricordata finché l'app resta aperta).
const emOpen = key => (S.gruppiAperti?.[key] ? ' open' : '');
const emSummary = (k, titolo, extra = '') => `<summary><span class="grow"><span class="em-k">${k}</span><b>${esc(titolo)}</b></span>${extra}${icon('right')}</summary>`;
function protocolCard(c, locale) {
  const L = lingue();
  const frasi = M.phrasesCited(S.arch, c.note);
  const u = c.url && M.safeUrl(c.url);
  const key = 'sos:p:' + c.contatto_id;
  return `<details class="fold em proto" data-group="${esc(key)}" data-proto="${esc(c.contatto_id)}"${emOpen(key)}>
    ${emSummary(`${icon('alert')}<span>${esc(c.tipo)}${locale ? ' · dove sei oggi' : ''}</span>`, c.nome)}
    <div class="em-body">
    ${M.protocolBlocks(c.note).map(b => b.tipo === 'titolo' ? `<p class="proto-t">${esc(b.testo)}</p>`
      : b.tipo === 'passo' ? `<div class="proto-step"><span class="n">${esc(b.etichetta)}</span><p>${esc(b.testo)}</p></div>`
      : `<p>${esc(b.testo)}</p>`).join('')}
    ${frasi.map(f => `<button class="proto-phrase" data-act="phrase" data-id="${esc(f.frase_id)}"><span class="grow"><span class="sub">Frase da mostrare · ${esc(f.frase_id)}</span><br><span class="zh"${langAttr(L[0].html)}>${esc(f[L[0].campo] || '')}</span><br><span class="small">${esc(f.italiano)}</span></span><span class="chev">${icon('right')}</span></button>`).join('')}
    ${c.telefono || u ? `<div class="tools-row">${c.telefono ? telLinks(c.telefono) : ''}${u ? linkButton({ url: u, etichetta: 'Apri', tipo: 'sito', richiede_rete: !/^(tel|shortcuts):/i.test(u) }) : ''}</div>` : ''}
    </div></details>`;
}
// Più numeri nello stesso campo (separati da virgola, punto e virgola o a capo): un pulsante per numero, mai un unico numero incollato.
const telLinks = t => String(t).split(/[,;\n]+/).map(x => x.trim()).filter(x => /\d/.test(x)).map(x => `<a href="tel:${esc(x.replace(/[^\d+]/g, ''))}" class="btn red tel">${icon('phone')} ${esc(x)}</a>`).join('');
const verificato = c => /^verificat/i.test(c.stato_verifica || '');
function contactCard(c) {
  const key = 'sos:c:' + (c.contatto_id || c.nome);
  // un numero di soccorso verificato resta raggiungibile anche a tendina chiusa
  const urgente = c.telefono && verificato(c) && /emergenz|soccors/i.test(`${c.tipo} ${c.nome}`);
  return `<details class="fold em em-c" data-group="${esc(key)}"${emOpen(key)}>
    ${emSummary(esc(c.tipo), c.nome, urgente ? `<span class="em-urg">${telLinks(c.telefono)}</span>` : '')}
    <div class="em-body">
      ${c.stato_verifica ? `<p><span class="pill ${verificato(c) ? 'ok' : 'warn'}">${esc(c.stato_verifica)}</span></p>` : ''}
      ${c.note ? `<p>${esc(c.note)}</p>` : ''}
      ${c.telefono ? `<div class="tools-row">${telLinks(c.telefono)}</div>` : ''}
    </div></details>`;
}
function viewEmergenze() {
  const a = S.arch, g = M.dayContext(a, today()).giorno;
  // I protocolli (tipo "Protocollo…") vanno in testa e non compaiono fra i contatti: prima quelli validi ovunque, poi quelli della tappa di oggi.
  const { generali, locali, altrove, ordinari: cont } = M.splitContacts(a, g.zona_destinazione);
  const zone = [...new Set(cont.map(c => c.zona || 'Generale'))].sort((x, y) => (y === g.zona_destinazione) - (x === g.zona_destinazione));
  return `
  ${subHead('Emergenze', { href: '#altro', label: 'Altro' })}
  ${foldTools()}
  ${generali.map(c => protocolCard(c, false)).join('')}${locali.map(c => protocolCard(c, true)).join('')}
  ${zone.map(z => `<h2>${esc(z)}${z === g.zona_destinazione ? ' · dove sei oggi' : ''}</h2>${cont.filter(c => (c.zona || 'Generale') === z).map(contactCard).join('')}`).join('') || (generali.length || locali.length ? '' : '<div class="empty">Nessun contatto nell\'archivio.</div>')}
  <h2>Hotel</h2>
  <details class="fold em em-h" data-group="sos:hotel"${emOpen('sos:hotel')}>
    ${emSummary('Strutture del viaggio', 'Contatti degli hotel')}
    <div class="em-body">${a.hotel.map(h => `<div class="em-hotel"><b>${esc(h.nome)}</b><span class="sub">${esc(h.citta)}</span>${h.telefono ? `<div class="tools-row">${telLinks(h.telefono)}</div>` : '<span class="muted small">tel. mancante</span>'}</div>`).join('')}</div></details>
  ${altrove.length ? `<details class="fold em proto-altre" data-group="sos:altre"${emOpen('sos:altre')}>
    ${emSummary(`${icon('alert')}<span>Protocolli</span>`, `Protocolli delle altre tappe (${altrove.length})`)}
    <div class="em-body">${altrove.map(c => protocolCard(c, false)).join('')}</div></details>` : ''}`;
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
    ${pb.senzaData ? `<br><span id="bk-senza-data">${pb.senzaData} ${pb.senzaData === 1 ? 'voce non ha' : 'voci non hanno'} una data di modifica valida: ${pb.senzaData === 1 ? 'viene aggiunta solo se manca' : 'vengono aggiunte solo se mancano'} su questo telefono e non ${pb.senzaData === 1 ? 'sostituisce' : 'sostituiscono'} mai un dato con una data valida.</span>` : ''}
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
  ${subHead('Archivio e backup', { href: '#altro', label: 'Altro' })}
  ${importResultHTML()}
  <h2>Archivio del viaggio</h2>
  <div class="card"><dl class="kv">
    <dt>Viaggio</dt><dd>${esc(a.viaggio)}${a.dimostrativo ? ' <span class="pill danger">DEMO</span>' : ''}</dd>
    <dt>Schema</dt><dd>${esc(a.versione || '—')}</dd>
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
  ${mediaPanelHTML()}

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
  ${subHead('Impostazioni', { href: '#altro', label: 'Altro' })}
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

// ---------- Famiglia (0.7.0): scambio manuale fra i telefoni. Nessun servizio online: la sincronizzazione automatica non esiste ancora. ----------
function me() { const id = S.settings.partecipante_id; return id && S.arch && (S.arch.partecipanti || []).some(p => p.partecipante_id === id) ? id : ''; }
function famTrip() { return (S.arch && S.famiglia[S.arch.id_viaggio]) || { dispositivi: {}, inviato_il: '', in_attesa: 0, da_inoltrare: false }; }
async function famSave(t) { const all = { ...S.famiglia, [S.arch.id_viaggio]: t }; S.famiglia = all; await db.kvSet('famiglia', all); }
// Una modifica locale ai dati condivisi: resta "da condividere" fino al prossimo Condividi.
async function famTouch() { try { await famSave({ ...famTrip(), in_attesa: famTrip().in_attesa + 1 }); } catch { /* il contatore è solo un promemoria */ } }
function fa(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const min = Math.round(ms / 60000);
  if (min < 1) return 'adesso';
  if (min < 60) return min === 1 ? '1 minuto fa' : `${min} minuti fa`;
  const ore = Math.round(min / 60);
  if (ore < 24) return ore === 1 ? '1 ora fa' : `${ore} ore fa`;
  return fmtDateTime(iso);
}
function famEsitoHTML() {
  const r = S.famEsito;
  if (!r) return '';
  if (!r.ok) return `<div class="notice err" style="margin-top:16px"><b>Pacchetto non unito.</b> I dati già presenti non sono stati toccati.<ul>${r.errori.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>`;
  return `<div class="notice ok" style="margin-top:16px"><b>${esc(r.msg)}</b></div>`;
}
function famPanelHTML() {
  const p = S.famPack;
  if (!p) return '';
  const d = p.diff, chi = p.mittente.partecipante_id && S.arch ? personName(p.mittente.partecipante_id) : '';
  const righe = [[d.speseNuove, 'spesa nuova', 'spese nuove'], [d.speseAggiornate, 'spesa modificata', 'spese modificate'], [d.speseEliminate, 'spesa eliminata', 'spese eliminate'], [d.eliminazioniNote, 'eliminazione di una spesa che questo telefono non aveva', 'eliminazioni di spese che questo telefono non aveva'], [d.spunte, 'spunta dei bagagli', 'spunte dei bagagli'], [d.compiti, 'cosa da fare', 'cose da fare']].filter(x => x[0]).map(([n, uno, tanti]) => [n, n === 1 ? uno : tanti]);
  const archDiverso = p.archivio && (!S.arch || JSON.stringify(p.archivio) !== JSON.stringify(S.arch));
  const piuVecchio = archDiverso && S.arch && p.archivio.aggiornato_il && S.arch.aggiornato_il && p.archivio.aggiornato_il < S.arch.aggiornato_il;
  return `<div class="notice warn" style="margin-top:12px" id="fam-panel"><b>Pacchetto letto:</b> creato ${esc(fmtDateTime(p.creato_il))} da ${esc([chi, p.mittente.dispositivo].filter(Boolean).join(', ') || 'un altro telefono')}.
    ${S.arch ? (righe.length ? `<ul>${righe.map(([n, t]) => `<li>${n} ${t}</li>`).join('')}</ul>` : '<br>Non contiene novità rispetto a questo telefono.') : `<br>Contiene il viaggio "${esc(p.archivio.viaggio || p.id_viaggio)}" e ${p.spese.filter(x => !x.eliminata).length} spese.`}
    ${p.avvisi.length ? `<ul>${p.avvisi.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    ${S.arch && archDiverso ? `<p style="margin:8px 0 0">Il pacchetto contiene anche un archivio del viaggio diverso dal tuo${p.archivio.aggiornato_il ? ` (aggiornato il ${esc(p.archivio.aggiornato_il)}${S.arch.aggiornato_il ? '; il tuo: ' + esc(S.arch.aggiornato_il) : ''})` : ''}.${piuVecchio ? ' <b>È più vecchio del tuo.</b>' : ''}</p>` : ''}
    Per ogni voce resta la modifica più recente; se due modifiche hanno lo stesso istante, tutti i telefoni scelgono la stessa. Impostazioni, frasi personali e tassi manuali non vengono toccati.
    <div class="stack" style="margin-top:10px">
      ${!S.arch ? '<button class="btn green" data-act="fam-confirm" data-arch="1">Installa viaggio e dati condivisi</button>'
        : `<button class="btn green" data-act="fam-confirm" data-arch="0">Unisci</button>
           ${archDiverso ? '<button class="btn" data-act="fam-confirm" data-arch="1">Unisci e aggiorna anche l\'archivio</button>' : ''}`}
      <button class="btn ghost" data-act="fam-cancel">Annulla</button></div></div>`;
}
function viewFamiglia() {
  const t = famTrip(), io = me();
  const pp = (S.arch.partecipanti || []).slice().sort((a, b) => (a.ordine ?? Infinity) - (b.ordine ?? Infinity));
  const ultimi = M.familyLastByParticipant(S.famiglia, S.arch.id_viaggio);
  const riga = (iniz, nome, sub) => `<div class="fam-row"><span class="avatar" aria-hidden="true">${esc(iniz)}</span><span class="grow"><b>${esc(nome)}</b><br><span class="sub">${sub}</span></span></div>`;
  // F3 dell'audit: l'app sa solo che cosa è successo su QUESTO telefono. Non può sapere se gli altri hanno ricevuto e unito il pacchetto.
  const stato = t.in_attesa ? [`${t.in_attesa} ${t.in_attesa === 1 ? 'modifica locale' : 'modifiche locali'} non ancora in un pacchetto`, 'Fatte su questo telefono dopo l\'ultimo pacchetto creato.']
    : t.inviato_il ? ['Nessuna nuova modifica locale', 'Dopo l\'ultimo pacchetto creato su questo telefono.'] : ['Nessun pacchetto creato finora', 'Tocca Condividi per creare un pacchetto con i tuoi dati.'];
  const nomeTel = id => { const d = t.dispositivi[id]; return d ? [d.partecipante_id && (S.arch.partecipanti || []).some(p => p.partecipante_id === d.partecipante_id) ? personName(d.partecipante_id) : '', d.dispositivo].filter(Boolean).join(', ') || 'un altro telefono' : 'un altro telefono'; };
  const ultimo = u => u.tramite ? `Dati fino a ${esc(fa(u.creato_il))}, riferiti tramite ${esc(nomeTel(u.tramite))}: non ricevuti direttamente${u.dispositivo ? ' · ' + esc(u.dispositivo) : ''}`
    : `Ultimo pacchetto ricevuto direttamente: creato ${esc(fa(u.creato_il))}${u.dispositivo ? ' · ' + esc(u.dispositivo) : ''}`;
  return `
  ${subHead('Famiglia', { href: '#altro', label: 'Altro' })}
  <div class="card"><h3 class="cap">Questo dispositivo</h3>
    <div class="fam-row"><span class="fam-ico">${icon('mobile')}</span><span class="grow"><b>${io ? esc(personName(io)) : 'Chi usa questo telefono?'}</b><br><span class="sub">${esc(S.settings.dispositivo || 'iPhone')}</span></span>${io ? `<span class="fam-ok" aria-label="Identificato">${icon('check')}</span>` : ''}</div>
    ${pp.length ? `<div class="chips" style="margin-top:10px">${pp.map(p => `<button class="chip green" data-act="fam-who" data-id="${esc(p.partecipante_id)}" aria-pressed="${p.partecipante_id === io}">${esc(p.nome)}</button>`).join('')}</div>
      <p class="muted small" style="margin:8px 0 0">Serve a indicare chi registra una spesa o segna una voce. Resta su questo telefono. Il nome del telefono si cambia in <a href="#impostazioni">Impostazioni</a>.</p>`
      : '<p class="muted small" style="margin:8px 0 0">L\'archivio di questo viaggio non elenca i partecipanti: lo scambio funziona lo stesso, con il nome del telefono.</p>'}
  </div>
  <div class="card"><h3 class="cap">Partecipanti</h3>
    ${pp.map(p => { const u = ultimi[p.partecipante_id]; return riga((p.nome || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase(), p.nome,
      p.partecipante_id === io ? 'Questo telefono' : u ? ultimo(u) : 'Nessun pacchetto ricevuto'); }).join('')}
    ${ultimi[''] ? riga('?', ultimi[''].dispositivo || 'Telefono senza nome', `${ultimo({ ...ultimi[''], dispositivo: '' })} · non ha indicato chi lo usa`) : ''}
    ${!pp.length && !ultimi[''] ? '<p class="muted small" style="margin:0">Nessun pacchetto ricevuto.</p>' : ''}
  </div>
  <div class="card"><b>${esc(stato[0])}</b><br><span class="sub">${esc(stato[1])}</span>
    ${t.inviato_il ? `<br><span class="sub">Ultimo pacchetto creato: ${esc(fa(t.inviato_il))}. L'app non può sapere se gli altri telefoni lo hanno ricevuto e unito.</span>` : ''}
    ${t.da_inoltrare ? '<p class="small" style="margin:8px 0 0" id="fam-inoltra"><b>Hai unito novità arrivate da un altro telefono.</b> Chi non ha ricevuto quel pacchetto le avrà solo quando gli passi un pacchetto creato da qui.</p>' : ''}
    ${syncTrip() ? '' : '<p class="muted small" style="margin:8px 0 0">La sincronizzazione non è attiva su questo telefono: per ora si aggiorna solo con lo scambio manuale più sotto.</p>'}</div>
  <h2>Sincronizzazione</h2>
  ${syncCardHTML()}
  <h2>Scambio manuale</h2>
  <div class="fam-tiles">
    <button data-act="fam-share">${icon('upload')}<span>Condividi</span></button>
    <button data-act="fam-receive">${icon('download')}<span>Ricevi</span></button>
  </div>
  <label class="fam-check"><input type="checkbox" id="fam-arch" ${S.famArch ? 'checked' : ''}> <span>Includi anche l'archivio del viaggio (itinerario, hotel, liste). Serve la prima volta e quando l'archivio è stato aggiornato.</span></label>
  ${famEsitoHTML()}
  ${famPanelHTML()}
  <div class="card"><h3>Come funziona</h3>
    <ol class="order small"><li><b>Condividi</b>: scegli AirDrop, Messaggi o "Salva su File". AirDrop funziona anche senza Internet.</li>
    <li>Sull'altro telefono: salva il file, apri Altrove, <b>Famiglia › Ricevi</b> e scegli il file.</li>
    <li>L'app mostra che cosa cambia e unisce: per ogni voce resta la modifica più recente, senza duplicati.</li>
    <li>In tre: chi riceve un pacchetto crea poi il proprio per il terzo telefono, così le novità arrivano a tutti.</li></ol>
    <p class="muted small" style="margin:8px 0 0">Nel pacchetto: spese (anche quelle eliminate), spunte dei bagagli, cose da fare. Mai: impostazioni, frasi personali, tassi manuali. Il file non è cifrato, come i backup: scambialo solo con chi viaggia con te.</p></div>`;
}
async function famShare() {
  const ora = nowISO();
  const pack = M.buildFamilyPackage({ arch: S.arch, spese: S.spese, prep: S.prep, settings: S.settings, famiglia: S.famiglia, ora, versioneApp: APP_VERSION, conArchivio: !!S.famArch });
  const chi = (me() || S.settings.dispositivo || 'iphone').toLowerCase().replace(/\W+/g, '');
  const ok = await shareOrDownload(`famiglia-${S.arch.id_viaggio}-${chi}-${stamp()}.json`, JSON.stringify(pack), 'application/json');
  if (!ok) return;
  // condivisione AVVIATA: l'app non può sapere se l'altro telefono ha davvero ricevuto il file
  await famSave({ ...famTrip(), inviato_il: ora, in_attesa: 0, da_inoltrare: false });
  S.famEsito = { ok: true, msg: 'Pacchetto creato e condivisione avviata. Gli altri sono aggiornati solo dopo aver fatto Famiglia › Ricevi con questo file.' + (pack.escluse ? ` ${pack.escluse} ${pack.escluse === 1 ? 'voce non è stata inclusa perché non ha' : 'voci non sono state incluse perché non hanno'} una data di modifica valida: ${pack.escluse === 1 ? 'resta' : 'restano'} su questo telefono e nel backup; ${pack.escluse === 1 ? 'modificala' : 'modificale'} di nuovo per condividerl${pack.escluse === 1 ? 'a' : 'e'}.` : '') };
  render();
}
async function famReceive() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  S.famPack = null;
  try {
    const raw = await readJSONFile(file);
    if (raw && raw.tipo === 'invito-famiglia') return syncAcceptInvite(raw);
    const v = M.validateFamilyPackage(raw, { idViaggio: S.arch ? S.arch.id_viaggio : '', ora: nowISO(), deviceId: S.settings.device_id, partecipanti: S.arch ? (S.arch.partecipanti || []).map(x => x.partecipante_id) : null });
    if (!v.ok) S.famEsito = { ok: false, errori: v.errori };
    else {
      const visto = S.arch ? famTrip().dispositivi[v.mittente.device_id] : null;
      if (visto && !visto.tramite && M.istante(visto.creato_il) >= M.istante(v.creato_il)) v.avvisi.push('Da questo telefono hai già ricevuto questo pacchetto o uno più recente: unirlo non riporta indietro nulla.');
      v.diff = M.familyDiff(S.spese, S.prep, v);
      S.famPack = v; S.famEsito = null;
    }
  } catch (e) { S.famEsito = { ok: false, errori: [e.message] }; }
  render();
  document.getElementById('fam-panel')?.scrollIntoView({ block: 'nearest' });
}
async function famConfirm(conArchivio) {
  const p = S.famPack; if (!p) return;
  const nuovo = !S.arch;
  const usaArch = !!p.archivio && (conArchivio || nuovo);
  const ora = nowISO();
  try {
    const meta = usaArch ? { importato_il: ora, origine: 'Famiglia', nome: `Da ${p.mittente.dispositivo || 'un altro telefono'}, ${fmtDateTime(p.creato_il)}` } : null;
    const r = await db.familyMerge({ spese: p.spese, preparazione_utente: p.preparazione_utente, archivio: usaArch ? p.archivio : null, archivio_meta: meta, famiglia: M.familyAfterReceive(S.famiglia, p, ora, S.settings.device_id, p.diff.totale > 0 || nuovo) });
    S.famiglia = M.normalizeFamilyState(await db.kvGet('famiglia'));
    S.prep = (await db.kvGet('preparazione_utente')) || {};
    S.spese = await db.speseAll();
    if (usaArch) { S.prevMeta = S.arch ? S.meta : S.prevMeta; S.arch = await db.kvGet('archivio'); S.meta = await db.kvGet('archivio_meta'); await loadMediaIndex(); }
    const n = p.diff.spunte + p.diff.compiti;
    S.famEsito = { ok: true, msg: `Unito. Spese: ${r.added} ${r.added === 1 ? 'aggiunta' : 'aggiunte'}, ${r.updated} ${r.updated === 1 ? 'aggiornata' : 'aggiornate'}${r.tombe ? `, ${r.tombe} ${r.tombe === 1 ? 'eliminazione registrata' : 'eliminazioni registrate'}` : ''}. Preparazione: ${n} ${n === 1 ? 'voce cambiata' : 'voci cambiate'}.${usaArch ? ' Archivio aggiornato.' : ''}` };
    requestPersistence(); if (usaArch) refreshRates();
  } catch (e) { S.famEsito = { ok: false, errori: ['Unione non riuscita, nessun dato modificato: ' + (e.message || e)] }; }
  S.famPack = null;
  if (nuovo && S.arch) { location.hash = '#famiglia'; }
  render();
}

// ---------- Sincronizzazione (0.8.0): un tocco invia e riceve. Il servizio conserva solo dati cifrati su questo telefono. ----------
// Lo stato (chiave, invito, sessione) resta SOLO su questo telefono: non entra nei backup né nei pacchetti.
function syncTrip() { return (S.arch && S.sync[S.arch.id_viaggio]) || null; }
async function syncSave(idViaggio, st) { S.sync = { ...S.sync, [idViaggio]: st }; await db.kvSet('sincronizzazione', S.sync); }
function syncSrv(idViaggio) { const st = S.sync[idViaggio]; return Y.servizio(st, x => syncSave(idViaggio, x)); }
function syncEsitoHTML() {
  const r = S.syncEsito; if (!r) return '';
  return `<div class="notice ${r.ok ? 'ok' : 'err'}" style="margin-top:10px" id="sync-esito"><b>${esc(r.msg)}</b>${r.avvisi && r.avvisi.length ? `<ul>${r.avvisi.slice(0, 6).map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`;
}
function syncArchiveBannerHTML() {
  const st = syncTrip();
  if (!st || !st.archivio_nuovo) return '';
  return `<div class="notice warn" style="margin-top:10px" id="sync-arch"><b>Viaggio aggiornato da un altro telefono</b> (${esc(fa(st.archivio_nuovo.pubblicato_il))}): itinerario, hotel o liste sono cambiati.
    <div class="stack" style="margin-top:8px"><button class="btn green" data-act="sync-archive">Aggiorna il viaggio</button></div></div>`;
}
function syncHomeHTML() {
  const st = syncTrip(); if (!st) return '';
  const t = famTrip();
  const riga = S.syncBusy ? 'Aggiornamento in corso…' : st.ultimo ? `Aggiornato ${fa(st.ultimo)}${t.in_attesa ? ` · ${t.in_attesa} ${t.in_attesa === 1 ? 'modifica' : 'modifiche'} da inviare` : ''}` : 'Mai aggiornato: tocca Aggiorna';
  return `<p class="muted small sync-line" id="sync-line">${esc(riga)}</p>${S.syncEsito && !S.syncEsito.ok ? syncEsitoHTML() : ''}${syncArchiveBannerHTML()}`;
}
function syncCardHTML() {
  const st = syncTrip();
  if (!st && S.arch.dimostrativo) return '<div class="card"><b>Non disponibile con i dati dimostrativi</b><br><span class="sub">La sincronizzazione si attiva solo su un viaggio vero. Con la demo puoi provare lo scambio manuale qui sotto.</span></div>';
  if (!st) return `<div class="card"><b>Non attiva su questo telefono</b><br><span class="sub">Con la sincronizzazione un tocco su Aggiorna invia e riceve spese, bagagli e cose da fare, senza scambiare file. Serve la rete; senza rete l'app funziona come sempre.</span>
    <div class="stack" style="margin-top:10px"><button class="btn green" data-act="sync-on">Attiva la sincronizzazione</button></div>
    <p class="muted small" style="margin:8px 0 0">La attiva un solo telefono, poi invita gli altri. Se qualcuno l'ha già attivata, fatti mandare l'invito e aprilo con <b>Ricevi</b>. I dati partono già cifrati: il servizio non può leggerli.</p>
    ${syncEsitoHTML()}</div>`;
  return `<div class="card"><b>Attiva</b><br><span class="sub">${esc(S.syncBusy ? 'Aggiornamento in corso…' : st.ultimo ? 'Ultimo aggiornamento: ' + fa(st.ultimo) : 'Mai aggiornato')}</span>
    <div class="stack" style="margin-top:10px">
      <button class="btn green" data-act="sync-now"${S.syncBusy ? ' disabled' : ''}>${icon('sync')} Aggiorna ora</button>
      <button class="btn" data-act="sync-invite">${icon('upload')} Invita un telefono</button>
      <button class="btn" data-act="sync-publish"${S.syncBusy ? ' disabled' : ''}>${icon('upload')} Pubblica il viaggio alla famiglia</button>
    </div>
    <p class="muted small" style="margin:8px 0 0">L'invito contiene la chiave del gruppo: mandalo solo a chi viaggia con te, con AirDrop. "Pubblica il viaggio" serve dopo aver importato un archivio aggiornato: agli altri compare il tasto per riceverlo. L'app non aggiorna da sola: lo fa quando tocchi Aggiorna.</p>
    ${syncEsitoHTML()}${syncArchiveBannerHTML()}</div>`;
}
async function syncActivate() {
  if (S.syncBusy || syncTrip() || S.arch.dimostrativo) return;
  const trip = S.arch.id_viaggio;
  S.syncBusy = true; S.syncEsito = null; renderKeep();
  const st = { ...Y.nuovoGruppo(), creatore: true, creato: false, membro: false, sessione: null, versione: 0, visti: {}, archivio_visto: 0, archivio_nuovo: null, ultimo: '' };
  S.sync = { ...S.sync, [trip]: st };
  try {
    const srv = syncSrv(trip);
    await srv.entra();
    S.sync[trip].archivio_visto = await srv.archivioPubblica(S.arch);
    await syncSave(trip, S.sync[trip]);
    S.syncBusy = false;
    await syncNow(true);
    if (!S.syncEsito || S.syncEsito.ok) S.syncEsito = { ok: true, msg: 'Sincronizzazione attiva. Ora tocca "Invita un telefono" e manda l\'invito agli altri con AirDrop.' };
  } catch (e) {
    const { [trip]: _via, ...resto } = S.sync; S.sync = resto; await db.kvSet('sincronizzazione', S.sync);
    S.syncEsito = { ok: false, msg: 'Attivazione non riuscita. ' + Y.servizio({}, async () => {}).spiega(e) };
  }
  S.syncBusy = false; renderKeep();
}
async function syncInvite() {
  const st = syncTrip(); if (!st) return;
  const ok = await shareOrDownload(`invito-altrove-${S.arch.id_viaggio}.json`, JSON.stringify(Y.creaInvito(st, S.arch.id_viaggio, S.arch.viaggio)), 'application/json');
  if (ok) { S.syncEsito = { ok: true, msg: 'Invito creato. Sull\'altro telefono: apri Altrove, Famiglia › Ricevi (oppure "Ricevi dalla famiglia" se l\'app è vuota) e scegli il file.' }; renderKeep(); }
}
async function syncAcceptInvite(raw) {
  const v = Y.validaInvito(raw);
  if (!v.ok) { S.famEsito = { ok: false, errori: v.errori }; return render(); }
  const inv = v.invito;
  if (S.arch && S.arch.id_viaggio !== inv.id_viaggio) { S.famEsito = { ok: false, errori: ['L\'invito riguarda un altro viaggio. Questo telefono ha un viaggio diverso: per cambiarlo usa Altro › Archivio e backup › Importa archivio aggiornato.'] }; return render(); }
  const gia = S.sync[inv.id_viaggio];
  if (gia && gia.gruppo === inv.gruppo) { S.famEsito = { ok: true, msg: 'Questo telefono fa già parte di questo gruppo.' }; return render(); }
  if (gia) { S.famEsito = { ok: false, errori: ['Su questo telefono la sincronizzazione è già attiva con un altro gruppo per lo stesso viaggio. Un viaggio ha un solo gruppo: usate tutti lo stesso invito.'] }; return render(); }
  S.syncBusy = true; S.famEsito = null; S.syncEsito = null; render();
  S.sync = { ...S.sync, [inv.id_viaggio]: { gruppo: inv.gruppo, chiave: inv.chiave, ingresso: inv.ingresso, creatore: false, creato: false, membro: false, sessione: null, versione: 0, visti: {}, archivio_visto: 0, archivio_nuovo: null, ultimo: '' } };
  try {
    const srv = syncSrv(inv.id_viaggio);
    await srv.entra();
    if (!S.arch) {
      const a = await srv.archivioLeggi();
      if (!a) throw new Error('Il gruppo non ha ancora pubblicato il viaggio: chi ha attivato la sincronizzazione tocchi "Pubblica il viaggio alla famiglia".');
      if (!a.archivio || a.archivio.id_viaggio !== inv.id_viaggio) throw new Error('Il viaggio pubblicato non corrisponde all\'invito.');
      if (!await importArchive(a.archivio, 'Famiglia (sincronizzazione)', a.archivio.viaggio)) throw new Error('Il viaggio ricevuto non è valido: ' + ((S.lastImport && S.lastImport.errori) || []).slice(0, 3).join(' '));
      S.lastImport = null;
      S.sync[inv.id_viaggio].archivio_visto = a.versione;
    }
    await syncSave(inv.id_viaggio, S.sync[inv.id_viaggio]);
    S.syncBusy = false;
    await syncNow(true);
    if (!S.syncEsito || S.syncEsito.ok) S.famEsito = { ok: true, msg: 'Sincronizzazione attiva su questo telefono. ' + ((S.syncEsito && S.syncEsito.msg) || '') + ' Ora indica chi usa questo telefono qui sopra.' };
    if (location.hash !== '#famiglia') location.hash = '#famiglia';
  } catch (e) {
    const { [inv.id_viaggio]: _via, ...resto } = S.sync; S.sync = resto; await db.kvSet('sincronizzazione', S.sync);
    S.famEsito = { ok: false, errori: ['Invito non applicato. ' + (e instanceof Y.ErroreRete || e.status ? Y.servizio({}, async () => {}).spiega(e) : e.message)] };
  }
  S.syncBusy = false; render();
}
async function syncNow(silenzioso = false) {
  const st0 = syncTrip();
  if (!st0 || S.syncBusy) return;
  const trip = S.arch.id_viaggio;
  S.syncBusy = true; if (!silenzioso) { S.syncEsito = null; renderKeep(); }
  const srv = syncSrv(trip), avvisi = [];
  let nuove = 0, ricevuti = 0;
  try {
    // 1. ricevo: ogni pacchetto degli altri passa dalle stesse verifiche e dalla stessa unione dello scambio manuale
    for (const r of await srv.scaricaPacchetti()) {
      const st = S.sync[trip];
      if (st.visti[r.utente] === r.aggiornato_il) continue;
      if (r.errore) { avvisi.push('Un pacchetto non è stato letto: ' + r.errore); continue; }
      const ora = nowISO();
      const v = M.validateFamilyPackage(r.pacchetto, { idViaggio: trip, ora, deviceId: S.settings.device_id, partecipanti: (S.arch.partecipanti || []).map(x => x.partecipante_id) });
      if (!v.ok) { if (!(r.pacchetto && r.pacchetto.mittente && r.pacchetto.mittente.device_id === S.settings.device_id)) avvisi.push('Un pacchetto non è stato unito: ' + v.errori.slice(0, 2).join(' ')); st.visti[r.utente] = r.aggiornato_il; continue; }
      const diff = M.familyDiff(S.spese, S.prep, v);
      await db.familyMerge({ spese: v.spese, preparazione_utente: v.preparazione_utente, archivio: null, archivio_meta: null, famiglia: M.familyAfterReceive(S.famiglia, v, ora, S.settings.device_id, false) });
      S.famiglia = M.normalizeFamilyState(await db.kvGet('famiglia'));
      S.prep = (await db.kvGet('preparazione_utente')) || {};
      S.spese = await db.speseAll();
      nuove += diff.totale; ricevuti++;
      st.visti[r.utente] = r.aggiornato_il;
    }
    // 2. invio: il mio pacchetto, che ora contiene anche ciò che ho appena unito
    const ora = nowISO();
    const pack = M.buildFamilyPackage({ arch: S.arch, spese: S.spese, prep: S.prep, settings: S.settings, famiglia: S.famiglia, ora, versioneApp: APP_VERSION, conArchivio: false });
    const st = S.sync[trip];
    await srv.caricaPacchetto(pack, (st.versione || 0) + 1);
    st.versione = (st.versione || 0) + 1;
    await famSave({ ...famTrip(), inviato_il: ora, in_attesa: 0, da_inoltrare: false });
    // 3. il viaggio: se un altro telefono ne ha pubblicata una versione più nuova, lo segnalo (si applica con un tocco)
    const a = await srv.archivioStato();
    if (a && a.mio) { st.archivio_visto = Math.max(st.archivio_visto || 0, a.versione); st.archivio_nuovo = null; }
    else if (a && a.versione > (st.archivio_visto || 0)) st.archivio_nuovo = { versione: a.versione, pubblicato_il: a.pubblicato_il };
    else st.archivio_nuovo = null;
    st.ultimo = nowISO();
    await syncSave(trip, st);
    S.syncEsito = { ok: true, avvisi, msg: `Aggiornato. ${nuove ? `${nuove} ${nuove === 1 ? 'novità ricevuta' : 'novità ricevute'}` : 'Nessuna novità dagli altri telefoni'}; i tuoi dati sono stati inviati.${pack.escluse ? ` ${pack.escluse} ${pack.escluse === 1 ? 'voce senza data valida non è stata inviata' : 'voci senza data valida non sono state inviate'}.` : ''}` };
  } catch (e) {
    try { await syncSave(trip, S.sync[trip]); } catch { /* lo stato resta quello di prima */ }
    S.syncEsito = { ok: false, avvisi, msg: 'Aggiornamento non riuscito: i dati su questo telefono sono intatti. ' + (e instanceof Y.ErroreRete || e.status ? srv.spiega(e) : (e.message || e)) };
  }
  S.syncBusy = false; if (!silenzioso) renderKeep();
}
async function syncPublish() {
  const st = syncTrip(); if (!st || S.syncBusy) return;
  const trip = S.arch.id_viaggio;
  S.syncBusy = true; S.syncEsito = null; renderKeep();
  try {
    const srv = syncSrv(trip);
    const v = await srv.archivioPubblica(S.arch);
    S.sync[trip].archivio_visto = v; S.sync[trip].archivio_nuovo = null; await syncSave(trip, S.sync[trip]);
    S.syncEsito = { ok: true, msg: 'Viaggio pubblicato. Gli altri lo ricevono al prossimo Aggiorna, con il tasto "Aggiorna il viaggio".' };
  } catch (e) { S.syncEsito = { ok: false, msg: 'Pubblicazione non riuscita. ' + (e instanceof Y.ErroreRete || e.status ? Y.servizio({}, async () => {}).spiega(e) : (e.message || e)) }; }
  S.syncBusy = false; renderKeep();
}
async function syncArchiveApply() {
  const st = syncTrip(); if (!st || S.syncBusy) return;
  const trip = S.arch.id_viaggio;
  S.syncBusy = true; S.syncEsito = null; renderKeep();
  try {
    const a = await syncSrv(trip).archivioLeggi();
    if (!a || !a.archivio) throw new Error('Nessun viaggio pubblicato.');
    if (a.archivio.id_viaggio !== trip) throw new Error('Il viaggio pubblicato ha un identificativo diverso: non lo applico.');
    if (!await importArchive(a.archivio, 'Famiglia (sincronizzazione)', a.archivio.viaggio)) throw new Error('Il viaggio ricevuto non è valido: ' + ((S.lastImport && S.lastImport.errori) || []).slice(0, 3).join(' '));
    S.lastImport = null;
    S.sync[trip].archivio_visto = a.versione; S.sync[trip].archivio_nuovo = null; await syncSave(trip, S.sync[trip]);
    S.syncEsito = { ok: true, msg: 'Viaggio aggiornato. Spese, spunte e cose da fare sono rimaste al loro posto.' };
  } catch (e) { S.syncEsito = { ok: false, msg: 'Viaggio non aggiornato. ' + (e instanceof Y.ErroreRete || e.status ? Y.servizio({}, async () => {}).spiega(e) : (e.message || e)) }; }
  S.syncBusy = false; renderKeep();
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
  S.arch = v.archivio; S.meta = meta; await loadMediaIndex();
  const avvisi = [...v.avvisi];
  if (changedTrip) avvisi.unshift('Viaggio diverso dal precedente: le spese del viaggio precedente restano salvate e nei backup, ma non compaiono qui.');
  S.lastImport = { ok: true, msg: `Archivio importato: ${v.archivio.giorni.length} giorni, ${v.archivio.hotel.length} hotel.`, avvisi };
  requestPersistence();
  refreshRates();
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
    try { // immagini dimostrative: illustrazioni inventate, incluse nell'app
      const pr = await (await fetch('./demo/immagini-demo.json')).json();
      const pv = M.validateImagePackage(pr, { idViaggio: S.arch.id_viaggio });
      if (pv.ok) await G.importa(S.arch.id_viaggio, pv.pacchetto, pr.dati, nowISO());
    } catch { /* senza immagini la demo resta utilizzabile */ }
    await loadMediaIndex();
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
  // voci con data di modifica mancante o non valida: in una sezione a parte, così non rendono inutilizzabile l'intero backup
  const sep = M.separaSenzaData(S.spese, S.prep);
  const backup = {
    tipo: 'backup', app: 'travel-assistant', versione_backup: 1, versione_app: APP_VERSION, creato_il: nowISO(),
    dispositivo: S.settings.dispositivo, device_id: S.settings.device_id,
    archivio: S.arch, archivio_meta: S.meta, spese: sep.spese, frasi_personali: S.frasiMie, preparazione_utente: sep.prep, cambi_online: S.cambiOnline,
    impostazioni: { cambi_manuali: S.settings.cambi_manuali || {} },
  };
  if (sep.n) backup.voci_senza_data_valida = sep.senza;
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
    const r = await db.restoreAll({ spese: pb.spese, frasi: pb.frasi, cambi_manuali: pb.cambi_manuali, preparazione_utente: pb.preparazione_utente, cambi_online: pb.cambi_online, archivio: useArch ? pb.archivio : null, archivio_meta: meta, impostazioniBase: S.settings });
    // ricarico tutto dallo stato salvato: è la verità
    S.settings = (await db.kvGet('impostazioni')) || S.settings;
    S.frasiMie = (await db.kvGet('frasi_personali')) || [];
    S.prep = (await db.kvGet('preparazione_utente')) || {};
    S.cambiOnline = M.normalizeOnlineRates(await db.kvGet('cambi_online'));
    S.spese = await db.speseAll();
    if (useArch) { S.prevMeta = S.arch ? S.meta : S.prevMeta; S.arch = await db.kvGet('archivio'); S.meta = await db.kvGet('archivio_meta'); await loadMediaIndex(); }
    S.lastImport = { ok: true, msg: `Backup ripristinato: ${r.added} spese aggiunte, ${r.updated} aggiornate, ${r.kept} già presenti,${r.tombe ? ` ${r.tombe} ${r.tombe === 1 ? 'eliminazione registrata' : 'eliminazioni registrate'},` : ''} ${r.frasiAggiunte} frasi personali.${useArch ? ' Archivio ripristinato.' : ''}`, avvisi: [] };
    requestPersistence(); refreshRates();
  } catch (e) { S.lastImport = { ok: false, errori: ['Ripristino non riuscito, nessun dato modificato: ' + (e.message || e)] }; }
  S.pendingBackup = null;
  if (S.arch && location.hash !== '#archivio') location.hash = '#archivio'; else render();
}

// Ridisegna la vista senza perdere la posizione di scorrimento (spunte e stati).
function renderKeep() { const y = $view.scrollTop; render(); $view.scrollTop = y; }

// ---------- eventi ----------
async function onClick(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  switch (act) {
    case 'load-demo': return loadDemo();
    case 'act-sheet': return openActivitySheet(el.dataset.id, el.dataset.k);
    case 'close-sheet': if (e.target === el || el.tagName === 'BUTTON') closeSheet(); return;
    case 'media-zoom': return openMediaZoom(el.dataset.id);
    case 'doc-open': return openDocViewer(el.dataset.id);
    case 'frasi-att': { const a = (S.arch.attivita || []).find(x => x.attivita_id === el.dataset.id); if (!a) return; return openPhrasesSheet(M.activityActions(S.arch, a).frasi, 'Frasi utili'); }
    case 'frasi-hotel': { const h = M.hotelById(S.arch, el.dataset.id); if (!h) return; return openPhrasesSheet(M.phrasesFor(S.arch, h.frasi), 'Frasi per la reception'); }
    case 'dish-zoom': return openDishZoom(el.dataset.id);
    case 'zoom-toggle': el.classList.toggle('big'); return;
    case 'media-import': return onImportMedia();
    case 'media-clean': return onCleanMedia();
    case 'copy-addr': try { await navigator.clipboard.writeText(el.dataset.text); toast('Indirizzo copiato'); } catch { toast('Copia non riuscita: tieni premuto sul testo per copiarlo'); } return;
    case 'import-archive': return onImportArchive();
    case 'taxi': return openTaxi(el.dataset.id);
    case 'taxi-att': return openTaxiActivity(el.dataset.id);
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
    case 'comm-metodo': case 'comm-carta': case 'comm-wechat': {
      const c0 = { ...(S.settings.commissioni || {}) };
      if (el.dataset.act === 'comm-metodo') c0.metodo = el.dataset.val;
      if (el.dataset.act === 'comm-carta') { c0.carta = el.dataset.val; if (el.dataset.val === 'personalizzata' && !Number.isFinite(c0.carta_pct)) c0.carta_pct = M.COMMISSIONI.amex_pct; }
      if (el.dataset.act === 'comm-wechat') c0.wechat_esente = el.dataset.val === 'esente';
      S.settings.commissioni = c0; S.gruppiAperti = { ...(S.gruppiAperti || {}), commissioni: true };
      await saveSettings(); return renderKeep();
    }
    case 'rate-edit': {
      const cur = el.dataset.cur, r = rates()[cur];
      if (cur === 'EUR') return;
      document.getElementById('rate-form').innerHTML = `<div class="card"><h3>Tasso ${esc(cur)} a mano</h3>
        <label class="field"><span>Quanti ${esc(cur)} per 1 EUR</span><input id="rate-val" inputmode="decimal" value="${r.unita_per_1_eur ? String(r.unita_per_1_eur).replace('.', ',') : ''}"></label>
        <div class="btn-row"><button class="btn green" data-act="rate-save" data-cur="${esc(cur)}">Salva</button>${manualRates()[cur] ? `<button class="btn" data-act="rate-reset" data-cur="${esc(cur)}">Togli il tasso manuale</button>` : ''}</div></div>`;
      document.getElementById('rate-val').focus();
      return;
    }
    case 'rate-save': {
      const v = M.parseAmount(document.getElementById('rate-val').value);
      if (!(v > 0)) return toast('Valore non valido');
      if (!Number.isFinite(v) || v > 1e6) return toast('Valore non valido');
      const trip = S.arch.id_viaggio, all = { ...(S.settings.cambi_manuali || {}) };
      all[trip] = { ...(all[trip] || {}), [el.dataset.cur]: { unita_per_1_eur: v, data: M.todayIn(S.arch.fuso_orario), salvato_il: new Date().toISOString() } };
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
    case 'bag-toggle': {
      const b = (S.arch.bagagli || []).find(x => x.voce_id === el.dataset.id); if (!b) return;
      await setPrep('bagagli', b.voce_id, M.voceState(S.arch, b, prepTrip().bagagli).stato !== 'pronta'); return renderKeep();
    }
    case 'bag-riga': {
      const r = (S.arch.bagagli_ripartizione || []).find(x => x.riga_id === el.dataset.id); if (!r) return;
      await setPrep('bagagli', r.riga_id, !M.rowReady(prepTrip().bagagli, r)); return renderKeep();
    }
    case 'bag-vista': S.bagVista = el.dataset.v === 'bagaglio' ? 'bagaglio' : 'persona'; return renderKeep();
    case 'fold-all': { const g = { ...(S.gruppiAperti || {}) }; document.querySelectorAll('#view details.fold[data-group]').forEach(d => { g[d.dataset.group] = el.dataset.open === '1'; }); S.gruppiAperti = g; return renderKeep(); }
    case 'cal-add': { const x = (S.arch.scadenze || []).find(k => k.scadenza_id === el.dataset.id); if (!x) return; S.calEsito = null;
      if (!x.ora) { S.calAsk = x.scadenza_id; renderKeep(); document.getElementById('cal-ask')?.scrollIntoView({ block: 'nearest' }); return; }
      return calExport([x], `scadenza-${x.scadenza_id}.ics`); }
    case 'cal-confirm': { const x = (S.arch.scadenze || []).find(k => k.scadenza_id === el.dataset.id); if (!x) return;
      const ora = document.getElementById('cal-ora')?.value || '09:00'; return calExport([x], `scadenza-${x.scadenza_id}.ics`, /^\d{2}:\d{2}$/.test(ora) ? ora : '09:00'); }
    case 'cal-cancel': S.calAsk = ''; return renderKeep();
    case 'cal-all': { const l = calUtili(); if (!l.length) return; S.calEsito = null; return calExport(l, `scadenze-${S.arch.id_viaggio}.ics`); }
    case 'task-toggle': {
      const c = (S.arch.preparazione || []).find(x => x.compito_id === el.dataset.id); if (!c) return;
      await setPrep('compiti', c.compito_id, M.taskState(c, prepTrip().compiti) === 'da fare' ? 'fatto' : 'da fare'); return renderKeep();
    }
    case 'rates-refresh': return refreshRates(true);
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
    case 'fam-who': S.settings.partecipante_id = el.dataset.id === S.settings.partecipante_id ? '' : el.dataset.id; await saveSettings(); return renderKeep();
    case 'fam-share': return famShare();
    case 'fam-receive': return famReceive();
    case 'fam-confirm': return famConfirm(el.dataset.arch === '1');
    case 'fam-cancel': S.famPack = null; return render();
    case 'sync-now': e.preventDefault(); return syncNow();
    case 'sync-on': return syncActivate();
    case 'sync-invite': return syncInvite();
    case 'sync-publish': return syncPublish();
    case 'sync-archive': return syncArchiveApply();
    case 'restore-backup': return onRestoreBackup();
    case 'restore-confirm': return confirmRestore(el.dataset.arch === '1');
    case 'restore-cancel': S.pendingBackup = null; return render();
    case 'restore-prev': {
      await db.swapWithPrevious();
      S.arch = await db.kvGet('archivio'); S.meta = await db.kvGet('archivio_meta'); S.prevMeta = await db.kvGet('archivio_precedente_meta'); await loadMediaIndex();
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

// Swipe orizzontale tra le sezioni, nello stesso ordine dei pulsanti in basso. I pulsanti restano l'alternativa completa.
const ORDINE_TAB = ['programma', 'hotel', 'oggi', 'soldi', 'altro'];
function scrollsSideways(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}
function initSwipe() {
  let t0 = null;
  document.addEventListener('touchstart', e => {
    t0 = null;
    if (e.touches.length !== 1 || !S.arch) return;
    const t = e.touches[0], el = e.target;
    if (t.clientX < 28 || t.clientX > window.innerWidth - 28) return;            // bordi: gesti di sistema
    if (!document.getElementById('overlay').hidden) return;                      // tassista, frase a schermo intero
    if (location.hash.startsWith('#spesa')) return;                              // modulo spesa: nessun rischio di perdere dati
    if (el.closest('input, textarea, select, [contenteditable], .tabbar, .banner') || scrollsSideways(el)) return;
    t0 = { x: t.clientX, y: t.clientY, at: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', e => {
    const s0 = t0; t0 = null;
    if (!s0 || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0], dx = t.clientX - s0.x, dy = t.clientY - s0.y;
    if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2.5 || Date.now() - s0.at > 700) return;
    const cur = document.querySelector('.tabbar a[aria-current="page"]')?.dataset.tab;
    const i = ORDINE_TAB.indexOf(cur), j = i + (dx < 0 ? 1 : -1);
    if (i < 0 || j < 0 || j >= ORDINE_TAB.length) return;
    location.hash = '#' + ORDINE_TAB[j];
  }, { passive: true });
  document.addEventListener('touchcancel', () => { t0 = null; }, { passive: true });
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'conv-amt') { S.convAmt = t.value; return updateConverter(); }
  if (t.id === 'comm-pct') {
    const v = M.parseAmount(t.value);
    if (!(Number.isFinite(v) && v >= 0 && v <= 100)) return;
    S.settings.commissioni = { ...(S.settings.commissioni || {}), carta: 'personalizzata', carta_pct: v };
    saveSettings().catch(() => {}); return updateConverter();
  }
  if (t.id === 'fam-arch') { S.famArch = t.checked; return; }
  if (t.dataset.field && S.form) { S.formDirty = true; S.form[t.dataset.field] = t.value; if (t.dataset.field === 'importo_originale') updateSpesaPreview(); }
}
function onChange(e) { onInput(e); }

init();
