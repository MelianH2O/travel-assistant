// Logica pura: validazione archivio e backup, date nel fuso del viaggio, hotel, cambi, riepiloghi, CSV.
// Nessun dato specifico di un viaggio: tutto arriva dall'archivio JSON.
// Regola di sicurezza: tutto ciò che arriva da un file importato viene normalizzato qui
// (solo campi noti, solo stringhe/numeri finiti, URL e codici lingua in allowlist) prima di arrivare all'interfaccia.

export const SCHEMA_SUPPORTATI = ['1.0'];
export const VERSIONE_BACKUP = 1;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_ORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const RE_VALUTA = /^[A-Z]{3}$/;
const RE_LANG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
const RE_CAMPO = /^[a-z][a-z0-9_]{0,40}$/;
const PROTOCOLLI = ['https:', 'shortcuts:', 'tel:', 'mailto:'];

const str = v => (v === null || v === undefined || typeof v === 'object') ? '' : String(v).trim();
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---------- date ----------
export function isValidDate(s) {
  if (typeof s !== 'string' || !RE_DATA.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat('it-IT', { timeZone: tz }); return true; } catch { return false; }
}

function partsIn(tz, date = new Date()) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)) p[x.type] = x.value;
  return p;
}

export function todayIn(tz, simulated) {
  if (simulated && isValidDate(simulated)) return simulated;
  const p = partsIn(tz);
  return `${p.year}-${p.month}-${p.day}`;
}

export function nowTimeIn(tz) {
  const p = partsIn(tz);
  return `${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
}

export function formatDateLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function formatDateShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function daysBetween(a, b) {
  const t = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 86400000);
}

// ---------- URL e codici lingua ----------
export function safeUrl(u) {
  const s = str(u);
  if (!s) return '';
  try {
    const url = new URL(s);
    return PROTOCOLLI.includes(url.protocol) ? s : '';
  } catch { return ''; }
}
export function isValidLang(t) { return typeof t === 'string' && RE_LANG.test(t); }

export function slug(s) {
  return str(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'viaggio';
}

function num(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (typeof v === 'number') return v;
  const t = String(v).trim().replace(/\s/g, '');
  if (!t) return null;
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}

function pick(o, fields) {
  const r = {};
  for (const f of fields) r[f] = str(o[f]);
  return r;
}

// ---------- archivio ----------
// Valida e normalizza. Ritorna { ok, errori[], avvisi[], archivio }. Non salva nulla.
export function validateArchive(raw) {
  const errori = [], avvisi = [];
  if (!isObj(raw)) return { ok: false, errori: ['Il file non contiene un oggetto JSON.'], avvisi };
  if (raw.tipo === 'backup') return { ok: false, errori: ['Questo file è un backup completo: usa "Ripristina da backup", non "Importa archivio".'], avvisi };
  const versione = str(raw.versione);
  if (!SCHEMA_SUPPORTATI.includes(versione)) errori.push(`Versione schema "${versione || 'mancante'}" non supportata (attese: ${SCHEMA_SUPPORTATI.join(', ')}).`);
  if (!str(raw.viaggio)) errori.push('Manca il nome del viaggio ("viaggio").');
  const fuso = str(raw.fuso_orario);
  if (!fuso || !isValidTimeZone(fuso)) errori.push(`Fuso orario non valido: "${fuso}".`);
  if (!Array.isArray(raw.giorni) || raw.giorni.length === 0) errori.push('Nessuna giornata in "giorni".');
  for (const k of ['hotel', 'documenti', 'frasi', 'contatti', 'cambi', 'collegamenti', 'lingue', 'categorie_spesa', 'metodi_pagamento']) {
    if (raw[k] !== undefined && raw[k] !== null && !Array.isArray(raw[k])) errori.push(`"${k}" deve essere un elenco.`);
  }
  if (errori.length) return { ok: false, errori, avvisi };

  const elenco = (k, campi, nome) => (raw[k] || []).map((o, i) => {
    if (!isObj(o)) { errori.push(`${nome} n. ${i + 1}: non è un oggetto.`); return null; }
    return pick(o, campi);
  }).filter(Boolean);

  // hotel
  const hotel = elenco('hotel', ['hotel_id', 'check_in_data', 'check_out_data', 'citta', 'nome', 'nome_cinese', 'indirizzo_cinese', 'indirizzo_originale', 'telefono', 'dettagli_prenotazione', 'stato_indirizzo'], 'Hotel');
  const hotelIds = new Set();
  hotel.forEach((h, i) => {
    if (!h.hotel_id) errori.push(`Hotel n. ${i + 1}: manca hotel_id.`);
    else if (hotelIds.has(h.hotel_id)) errori.push(`Hotel "${h.hotel_id}" duplicato.`);
    hotelIds.add(h.hotel_id);
    for (const f of ['check_in_data', 'check_out_data']) if (h[f] && !isValidDate(h[f])) errori.push(`Hotel "${h.hotel_id}": ${f} "${h[f]}" non è una data valida (AAAA-MM-GG).`);
    if (h.check_in_data && h.check_out_data && h.check_out_data <= h.check_in_data) errori.push(`Hotel "${h.hotel_id}": check-out non successivo al check-in.`);
    if (!h.indirizzo_cinese) avvisi.push(`Hotel "${h.hotel_id}": indirizzo in lingua locale mancante.`);
  });

  // giorni
  const date = new Set();
  const giorni = elenco('giorni', ['data', 'zona_destinazione', 'hotel_partenza_id', 'hotel_destinazione_id', 'programma', 'spostamenti', 'note', 'valuta_predefinita'], 'Giornata');
  giorni.forEach((g, i) => {
    g.valuta_predefinita = g.valuta_predefinita.toUpperCase();
    if (!isValidDate(g.data)) errori.push(`Giornata ${i + 1}: "${g.data}" non è una data valida (AAAA-MM-GG).`);
    else if (date.has(g.data)) errori.push(`Data duplicata: ${g.data}.`);
    date.add(g.data);
    for (const f of ['hotel_partenza_id', 'hotel_destinazione_id']) if (g[f] && !hotelIds.has(g[f])) errori.push(`${g.data}: ${f} "${g[f]}" non esiste tra gli hotel.`);
    if (g.valuta_predefinita && !RE_VALUTA.test(g.valuta_predefinita)) errori.push(`${g.data}: valuta "${g.valuta_predefinita}" non valida.`);
    const all = [g.programma, g.spostamenti, g.note].join(' ');
    const m = all.match(/#(REF|N\/A|VALUE|ERROR|NAME|DIV\/0|NUM)[!?]?/);
    if (m) errori.push(`${g.data}: errore di formula nel foglio (${m[0]}).`);
  });
  giorni.sort((a, b) => a.data.localeCompare(b.data));

  // documenti, contatti, frasi, collegamenti
  const documenti = elenco('documenti', ['documento_id', 'data', 'tipo', 'titolo', 'nome_file_locale', 'url_drive', 'dettagli_fonte', 'stato_file_locale'], 'Documento');
  documenti.forEach(d => {
    if (d.data && !isValidDate(d.data)) errori.push(`Documento "${d.documento_id}": data "${d.data}" non valida.`);
    if (d.url_drive && !safeUrl(d.url_drive)) errori.push(`Documento "${d.documento_id}": link non consentito.`);
  });
  const contatti = elenco('contatti', ['contatto_id', 'zona', 'tipo', 'nome', 'telefono', 'url', 'note', 'stato_verifica'], 'Contatto');
  contatti.forEach(c => { if (c.url && !safeUrl(c.url)) errori.push(`Contatto "${c.contatto_id || c.nome}": link non consentito (ammessi: ${PROTOCOLLI.join(' ')}).`); });
  const frasi = elenco('frasi', ['frase_id', 'categoria', 'italiano', 'cinese_semplificato', 'cinese_tradizionale'], 'Frase');
  const fids = new Set();
  frasi.forEach((f, i) => {
    if (!f.frase_id) f.frase_id = 'F' + (i + 1);
    if (fids.has(f.frase_id)) errori.push(`Frase "${f.frase_id}" duplicata.`);
    fids.add(f.frase_id);
  });
  const collegamenti = elenco('collegamenti', ['titolo', 'url', 'descrizione'], 'Collegamento');
  collegamenti.forEach(l => { if (!safeUrl(l.url)) errori.push(`Collegamento "${l.titolo}": URL non consentito (ammessi: ${PROTOCOLLI.join(' ')}).`); });

  // lingue del frasario: i campi devono essere nomi semplici, i codici lingua validi
  let lingue = null;
  if (Array.isArray(raw.lingue) && raw.lingue.length) {
    lingue = elenco('lingue', ['campo', 'etichetta', 'bcp47', 'html'], 'Lingua');
    lingue.forEach(l => {
      if (!RE_CAMPO.test(l.campo)) errori.push(`Lingua: nome di campo "${l.campo}" non valido.`);
      for (const k of ['bcp47', 'html']) if (l[k] && !isValidLang(l[k])) errori.push(`Lingua "${l.campo}": codice ${k} "${l[k]}" non valido.`);
    });
    // i campi lingua aggiuntivi vengono copiati nelle frasi, come stringhe
    (raw.frasi || []).forEach((o, i) => { if (isObj(o) && frasi[i]) lingue.forEach(l => { if (RE_CAMPO.test(l.campo)) frasi[i][l.campo] = str(o[l.campo]); }); });
  }

  // cambi
  const viste = new Set();
  const cambi = elenco('cambi', ['valuta', 'unita_per_1_eur', 'data_aggiornamento', 'fonte', 'stato'], 'Cambio').map((c, i) => {
    const o = raw.cambi[i] || {};
    const v = num(isObj(o) ? o.unita_per_1_eur : null);
    return { ...c, valuta: c.valuta.toUpperCase(), unita_per_1_eur: v };
  });
  cambi.forEach(c => {
    if (!RE_VALUTA.test(c.valuta)) errori.push(`Valuta "${c.valuta}" non è un codice ISO a 3 lettere.`);
    if (viste.has(c.valuta)) errori.push(`Valuta ${c.valuta} presente due volte nei cambi.`);
    viste.add(c.valuta);
    if (c.unita_per_1_eur !== null && !(Number.isFinite(c.unita_per_1_eur) && c.unita_per_1_eur > 0)) errori.push(`Cambio ${c.valuta}: valore "${raw.cambi.find(x => isObj(x) && str(x.valuta).toUpperCase() === c.valuta)?.unita_per_1_eur}" non valido.`);
    if (c.valuta === 'EUR' && c.unita_per_1_eur !== null && c.unita_per_1_eur !== 1) errori.push('Cambio EUR: deve valere 1 (è la valuta di riferimento).');
    if (c.data_aggiornamento && !isValidDate(c.data_aggiornamento.slice(0, 10))) errori.push(`Cambio ${c.valuta}: data di aggiornamento non valida.`);
    if (c.unita_per_1_eur === null && c.valuta !== 'EUR') avvisi.push(`Cambio ${c.valuta}: tasso mancante.`);
  });
  const eur = cambi.find(c => c.valuta === 'EUR');
  if (eur) eur.unita_per_1_eur = 1;
  else cambi.unshift({ valuta: 'EUR', unita_per_1_eur: 1, data_aggiornamento: '', fonte: 'Valuta base', stato: 'Fisso' });

  const lista = (k) => Array.isArray(raw[k]) ? raw[k].map(str).filter(Boolean).slice(0, 30) : [];
  let traduttore = null;
  if (isObj(raw.traduttore) && str(raw.traduttore.comando)) {
    traduttore = pick(raw.traduttore, ['comando', 'etichetta_origine', 'bcp47']);
    if (traduttore.bcp47 && !isValidLang(traduttore.bcp47)) errori.push(`Traduttore: codice lingua "${traduttore.bcp47}" non valido.`);
  }
  const idViaggio = str(raw.id_viaggio);
  if (!idViaggio) avvisi.push('Manca "id_viaggio": lo ricavo dal nome. Meglio indicarlo esplicitamente e non cambiarlo più.');
  if (idViaggio && !/^[A-Za-z0-9._-]{1,80}$/.test(idViaggio)) errori.push(`id_viaggio "${idViaggio}" non valido (solo lettere, numeri, . _ -).`);

  if (errori.length) return { ok: false, errori, avvisi };
  const archivio = {
    versione, viaggio: str(raw.viaggio), id_viaggio: idViaggio || slug(raw.viaggio),
    aggiornato_il: str(raw.aggiornato_il), fuso_orario: fuso, giorni, hotel, documenti, frasi, contatti, cambi, collegamenti,
    categorie_spesa: lista('categorie_spesa').length ? lista('categorie_spesa') : null,
    metodi_pagamento: lista('metodi_pagamento').length ? lista('metodi_pagamento') : null,
    dimostrativo: raw.dimostrativo === true, traduttore, lingue,
  };
  return { ok: true, errori, avvisi, archivio };
}

// ---------- giorno corrente e hotel ----------
export function dayContext(arch, today) {
  const g = arch.giorni;
  const first = g[0].data, last = g[g.length - 1].data;
  let fase = 'durante';
  let giorno = g.find(x => x.data === today);
  if (today < first) { fase = 'prima'; giorno = g[0]; }
  else if (today > last) { fase = 'dopo'; giorno = g[g.length - 1]; }
  else if (!giorno) { giorno = [...g].reverse().find(x => x.data < today) || g[0]; }
  return { fase, giorno, index: g.indexOf(giorno), totale: g.length, giorniAllInizio: daysBetween(today, first) };
}

export function hotelById(arch, id) { return arch.hotel.find(h => h.hotel_id === id) || null; }

export function hotelsForDay(arch, giorno) {
  let partenza = hotelById(arch, giorno.hotel_partenza_id);
  let destinazione = hotelById(arch, giorno.hotel_destinazione_id);
  if (!giorno.hotel_partenza_id && !giorno.hotel_destinazione_id) {
    destinazione = arch.hotel.find(h => h.check_in_data <= giorno.data && giorno.data < h.check_out_data) || null;
    partenza = arch.hotel.find(h => h.check_out_data === giorno.data) || null;
    if (partenza && destinazione && partenza.hotel_id === destinazione.hotel_id) partenza = null;
  }
  return { partenza, destinazione, trasferimento: !!(partenza && destinazione && partenza.hotel_id !== destinazione.hotel_id) };
}

// Stato dell'indirizzo: valori espliciti, nessuna ricerca di parole nel testo.
// Solo "verificato" (maiuscole, accenti e spazi esterni ignorati) conta come verificato;
// qualsiasi altro valore ("da verificare", "non ancora verificato", vuoto, …) NON lo è.
export const STATI_INDIRIZZO = ['verificato', 'da verificare', 'mancante'];
export function normStato(s) { return str(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '); }
export function addressVerified(h) { return normStato(h && h.stato_indirizzo) === 'verificato'; }

// ---------- cambi ----------
// manuali = { VALUTA: { unita_per_1_eur, data } } del SOLO viaggio corrente.
// Precedenza: il tasso manuale vale finché l'archivio non porta un tasso con data uguale o più recente.
export function rateMap(arch, manuali = {}) {
  const m = {};
  for (const c of arch.cambi) {
    const o = manuali[c.valuta];
    const archDate = (c.data_aggiornamento || '').slice(0, 10);
    if (c.valuta !== 'EUR' && o && Number.isFinite(o.unita_per_1_eur) && o.unita_per_1_eur > 0 && (!c.unita_per_1_eur || !archDate || o.data > archDate)) {
      m[c.valuta] = { ...c, unita_per_1_eur: o.unita_per_1_eur, data_aggiornamento: o.data, fonte: 'Inserito a mano su questo telefono', stato: 'Manuale', manuale: true, archivio: c };
    } else {
      m[c.valuta] = { ...c, manualeSuperato: !!(o && c.valuta !== 'EUR') };
    }
  }
  return m;
}

export function convert(amount, from, to, rates) {
  const rf = rates[from]?.unita_per_1_eur, rt = rates[to]?.unita_per_1_eur;
  if (!(rf > 0) || !(rt > 0) || !Number.isFinite(amount)) return null;
  return amount / rf * rt;
}

export function parseAmount(s) {
  if (typeof s === 'number') return s;
  const t = String(s || '').trim().replace(/\s/g, '');
  if (!t) return NaN;
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return /^-?\d*\.?\d+$/.test(norm) ? Number(norm) : NaN;
}

export function fmtMoney(v, cur) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) + (cur ? ' ' + cur : '');
}

// ---------- riepiloghi ----------
export function summarize(spese) {
  const vive = spese.filter(s => !s.eliminata);
  const val = s => Number(s.importo_eur_stimato) || 0;
  const sum = arr => arr.reduce((a, s) => a + val(s), 0);
  const group = key => {
    const m = new Map();
    for (const s of vive) { const k = s[key] || '—'; m.set(k, (m.get(k) || 0) + val(s)); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const viaggio = vive.filter(s => s.tipo_spesa !== 'prenotazione');
  const pren = vive.filter(s => s.tipo_spesa === 'prenotazione');
  const perGiorno = new Map();
  for (const s of viaggio) perGiorno.set(s.data_locale, (perGiorno.get(s.data_locale) || 0) + val(s));
  return {
    n: vive.length, totale: sum(vive), totaleViaggio: sum(viaggio), totalePrenotazioni: sum(pren),
    perCategoria: group('categoria'), perMetodo: group('metodo_pagamento'),
    perGiorno: [...perGiorno.entries()].sort((a, b) => b[0].localeCompare(a[0])),
    senzaCambio: vive.filter(s => s.importo_eur_stimato === null || s.importo_eur_stimato === undefined).length,
  };
}

// ---------- CSV ----------
export const COLONNE_SPESE = ['id_spesa', 'data_locale', 'ora_locale', 'localita', 'categoria', 'descrizione', 'valuta', 'importo_originale', 'unita_per_1_eur', 'importo_eur_stimato', 'metodo_pagamento', 'ricevuta_file', 'riferimento_prenotazione', 'note'];
const COLONNE_TECNICHE = ['tipo_spesa', 'dispositivo', 'creata_il', 'modificata_il', 'eliminata', 'id_viaggio'];

// Un testo che inizia con = + - @ (o tab/a capo) verrebbe interpretato come formula da Excel/Fogli:
// lo si fa precedere da un apostrofo, che i fogli di calcolo non mostrano.
export function csvCell(v) {
  if (v === null || v === undefined) return '';
  let s;
  if (typeof v === 'number') s = String(v).replace('.', ',');
  else if (typeof v === 'boolean') s = v ? 'TRUE' : 'FALSE';
  else { s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; }
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function speseToCSV(spese) {
  const cols = [...COLONNE_SPESE, ...COLONNE_TECNICHE];
  const rows = spese.map(s => cols.map(c => csvCell(c === 'id_spesa' ? s.id : s[c])).join(';'));
  return '﻿' + [cols.join(';'), ...rows].join('\r\n');
}

// ---------- backup ----------
const CAMPI_SPESA_TESTO = ['id', 'id_viaggio', 'data_locale', 'ora_locale', 'localita', 'categoria', 'descrizione', 'valuta', 'metodo_pagamento', 'ricevuta_file', 'riferimento_prenotazione', 'note', 'tipo_spesa', 'dispositivo', 'device_id', 'creata_il', 'modificata_il', 'fonte_cambio'];

export function normalizeSpesa(s, idx, errori) {
  const dove = `Spesa ${idx + 1}`;
  if (!isObj(s)) { errori.push(`${dove}: non è un oggetto.`); return null; }
  const o = {};
  for (const f of CAMPI_SPESA_TESTO) o[f] = str(s[f]);
  if (!o.id || o.id.length > 100) errori.push(`${dove}: identificativo mancante o non valido.`);
  if (!o.id_viaggio) errori.push(`${dove}: manca id_viaggio.`);
  if (!isValidDate(o.data_locale)) errori.push(`${dove} (${o.id}): data "${o.data_locale}" non valida.`);
  if (o.ora_locale && !RE_ORA.test(o.ora_locale)) errori.push(`${dove} (${o.id}): ora "${o.ora_locale}" non valida.`);
  if (!RE_VALUTA.test(o.valuta)) errori.push(`${dove} (${o.id}): valuta "${o.valuta}" non valida.`);
  o.importo_originale = typeof s.importo_originale === 'number' ? s.importo_originale : NaN;
  if (!(Number.isFinite(o.importo_originale) && o.importo_originale > 0)) errori.push(`${dove} (${o.id}): importo non valido.`);
  o.unita_per_1_eur = s.unita_per_1_eur === null || s.unita_per_1_eur === undefined ? null : s.unita_per_1_eur;
  if (o.unita_per_1_eur !== null && !(typeof o.unita_per_1_eur === 'number' && Number.isFinite(o.unita_per_1_eur) && o.unita_per_1_eur > 0)) errori.push(`${dove} (${o.id}): tasso non valido.`);
  o.importo_eur_stimato = s.importo_eur_stimato === null || s.importo_eur_stimato === undefined ? null : s.importo_eur_stimato;
  if (o.importo_eur_stimato !== null && !(typeof o.importo_eur_stimato === 'number' && Number.isFinite(o.importo_eur_stimato) && o.importo_eur_stimato >= 0)) errori.push(`${dove} (${o.id}): importo in euro non valido.`);
  if (s.eliminata !== undefined && typeof s.eliminata !== 'boolean') errori.push(`${dove} (${o.id}): campo "eliminata" non valido.`);
  o.eliminata = s.eliminata === true;
  if (!o.modificata_il || isNaN(Date.parse(o.modificata_il))) errori.push(`${dove} (${o.id}): data di modifica non valida.`);
  if (o.tipo_spesa && !['viaggio', 'prenotazione'].includes(o.tipo_spesa)) errori.push(`${dove} (${o.id}): tipo "${o.tipo_spesa}" non valido.`);
  return o;
}

function normalizeManualRates(obj, fallbackTrip, errori) {
  // formato 0.3: { id_viaggio: { VALUTA: { unita_per_1_eur, data } } }; formato 0.2: { VALUTA: {...} }
  const out = {};
  if (obj === undefined || obj === null) return out;
  if (!isObj(obj)) { errori.push('Impostazioni: cambi manuali non validi.'); return out; }
  const flat = Object.keys(obj).length > 0 && Object.keys(obj).every(k => RE_VALUTA.test(k));
  const byTrip = flat ? (fallbackTrip ? { [fallbackTrip]: obj } : {}) : obj;
  for (const [trip, rates] of Object.entries(byTrip)) {
    if (!isObj(rates)) { errori.push(`Cambi manuali "${trip}": non validi.`); continue; }
    out[trip] = {};
    for (const [cur, r] of Object.entries(rates)) {
      if (!RE_VALUTA.test(cur) || cur === 'EUR' || !isObj(r) || !(typeof r.unita_per_1_eur === 'number' && Number.isFinite(r.unita_per_1_eur) && r.unita_per_1_eur > 0) || !isValidDate(str(r.data))) {
        errori.push(`Cambio manuale ${cur} (${trip}): non valido.`); continue;
      }
      out[trip][cur] = { unita_per_1_eur: r.unita_per_1_eur, data: str(r.data) };
    }
  }
  return out;
}

export function validateBackup(raw) {
  const errori = [];
  if (!isObj(raw) || raw.tipo !== 'backup' || raw.app !== 'travel-assistant') return { ok: false, errori: ['Il file non è un backup di questa app.'] };
  if (raw.versione_backup !== VERSIONE_BACKUP) return { ok: false, errori: [`Versione del backup "${raw.versione_backup}" non supportata.`] };
  if (!Array.isArray(raw.spese)) return { ok: false, errori: ['Il backup non contiene l\'elenco delle spese.'] };
  if (raw.spese.length > 20000) return { ok: false, errori: ['Il backup contiene troppe spese.'] };

  const spese = raw.spese.map((s, i) => normalizeSpesa(s, i, errori)).filter(Boolean);
  const ids = new Set();
  spese.forEach(s => { if (ids.has(s.id)) errori.push(`Spesa ${s.id}: presente due volte.`); ids.add(s.id); });

  let frasi = [];
  if (raw.frasi_personali !== undefined) {
    if (!Array.isArray(raw.frasi_personali)) errori.push('Frasi personali non valide.');
    else {
      const fids = new Set();
      frasi = raw.frasi_personali.map((f, i) => {
        if (!isObj(f) || !str(f.id) || !str(f.traduzione)) { errori.push(`Frase personale ${i + 1}: non valida.`); return null; }
        const o = pick(f, ['id', 'italiano', 'traduzione', 'creata_il', 'id_viaggio']);
        if (fids.has(o.id)) errori.push(`Frase personale ${o.id}: presente due volte.`);
        fids.add(o.id);
        return o;
      }).filter(Boolean);
    }
  }

  let archivio = null, avvisi = [];
  if (raw.archivio !== undefined && raw.archivio !== null) {
    const v = validateArchive(raw.archivio);
    if (!v.ok) errori.push('Archivio contenuto nel backup non valido: ' + v.errori.join(' '));
    else { archivio = v.archivio; avvisi = v.avvisi; }
  }
  if (raw.impostazioni !== undefined && !isObj(raw.impostazioni)) errori.push('Impostazioni non valide.');
  const cambi_manuali = normalizeManualRates(raw.impostazioni?.cambi_manuali, archivio?.id_viaggio, errori);

  return {
    ok: errori.length === 0, errori, avvisi, archivio, spese, frasi, cambi_manuali,
    creato_il: str(raw.creato_il), dispositivo: str(raw.dispositivo),
  };
}

export { normalizeManualRates };
