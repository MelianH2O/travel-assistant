// Logica pura: validazione archivio, date nel fuso del viaggio, hotel, cambi, riepiloghi.
// Nessun dato specifico di un viaggio: tutto arriva dall'archivio JSON.

export const SCHEMA_SUPPORTATI = ['1.0'];
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat('it-IT', { timeZone: tz }); return true; } catch { return false; }
}

export function todayIn(tz, simulated) {
  if (simulated && RE_DATA.test(simulated)) return simulated;
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function nowTimeIn(tz) {
  return new Intl.DateTimeFormat('it-IT', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
}

export function formatDateLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(dt);
}

export function formatDateShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dt);
}

export function daysBetween(a, b) {
  const pa = Date.UTC(...a.split('-').map((n, i) => i === 1 ? n - 1 : +n));
  const pb = Date.UTC(...b.split('-').map((n, i) => i === 1 ? n - 1 : +n));
  return Math.round((pb - pa) / 86400000);
}

const str = v => (v === null || v === undefined) ? '' : String(v).trim();

// Valida e normalizza. Ritorna { ok, errori[], avvisi[], archivio }.
// Non modifica nulla: chi chiama decide se salvare.
export function validateArchive(raw) {
  const errori = [], avvisi = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errori: ['Il file non contiene un oggetto JSON.'], avvisi };
  }
  if (raw.tipo === 'backup') {
    return { ok: false, errori: ['Questo file è un backup completo: usa "Ripristina backup", non "Importa archivio".'], avvisi };
  }
  const versione = str(raw.versione);
  if (!SCHEMA_SUPPORTATI.includes(versione)) errori.push(`Versione schema "${versione || 'mancante'}" non supportata (attese: ${SCHEMA_SUPPORTATI.join(', ')}).`);
  if (!str(raw.viaggio)) errori.push('Manca il nome del viaggio ("viaggio").');
  const fuso = str(raw.fuso_orario);
  if (!fuso || !isValidTimeZone(fuso)) errori.push(`Fuso orario non valido: "${fuso}".`);
  if (!Array.isArray(raw.giorni) || raw.giorni.length === 0) errori.push('Nessuna giornata in "giorni".');
  for (const k of ['hotel', 'documenti', 'frasi', 'contatti', 'cambi', 'collegamenti']) {
    if (raw[k] !== undefined && !Array.isArray(raw[k])) errori.push(`"${k}" deve essere un elenco.`);
  }
  if (errori.length) return { ok: false, errori, avvisi };

  const hotel = (raw.hotel || []).map(h => ({
    hotel_id: str(h.hotel_id), check_in_data: str(h.check_in_data), check_out_data: str(h.check_out_data),
    citta: str(h.citta), nome: str(h.nome), nome_cinese: str(h.nome_cinese),
    indirizzo_cinese: str(h.indirizzo_cinese), indirizzo_originale: str(h.indirizzo_originale),
    telefono: str(h.telefono), dettagli_prenotazione: str(h.dettagli_prenotazione), stato_indirizzo: str(h.stato_indirizzo),
  }));
  const hotelIds = new Set();
  hotel.forEach((h, i) => {
    if (!h.hotel_id) errori.push(`Hotel riga ${i + 1}: manca hotel_id.`);
    else if (hotelIds.has(h.hotel_id)) errori.push(`Hotel "${h.hotel_id}" duplicato.`);
    hotelIds.add(h.hotel_id);
    for (const f of ['check_in_data', 'check_out_data']) if (h[f] && !RE_DATA.test(h[f])) errori.push(`Hotel "${h.hotel_id}": ${f} non nel formato AAAA-MM-GG.`);
    if (h.check_in_data && h.check_out_data && h.check_out_data <= h.check_in_data) errori.push(`Hotel "${h.hotel_id}": check-out non successivo al check-in.`);
    if (!h.indirizzo_cinese) avvisi.push(`Hotel "${h.hotel_id}": indirizzo in lingua locale mancante.`);
  });

  const date = new Set();
  const giorni = raw.giorni.map(g => ({
    data: str(g.data), zona_destinazione: str(g.zona_destinazione),
    hotel_partenza_id: str(g.hotel_partenza_id), hotel_destinazione_id: str(g.hotel_destinazione_id),
    programma: str(g.programma), spostamenti: str(g.spostamenti), note: str(g.note),
    valuta_predefinita: str(g.valuta_predefinita).toUpperCase(),
  }));
  giorni.forEach((g, i) => {
    if (!RE_DATA.test(g.data)) errori.push(`Giornata ${i + 1}: data "${g.data}" non nel formato AAAA-MM-GG.`);
    else if (date.has(g.data)) errori.push(`Data duplicata: ${g.data}.`);
    date.add(g.data);
    for (const f of ['hotel_partenza_id', 'hotel_destinazione_id']) {
      if (g[f] && !hotelIds.has(g[f])) errori.push(`${g.data}: ${f} "${g[f]}" non esiste tra gli hotel.`);
    }
    const all = [g.programma, g.spostamenti, g.note].join(' ');
    if (/#(REF|N\/A|VALUE|ERROR|NAME)[!?]?/.test(all)) errori.push(`${g.data}: errore di formula nel foglio (${all.match(/#\w+[!?\/A]*/)[0]}).`);
  });
  giorni.sort((a, b) => a.data.localeCompare(b.data));

  const cambi = (raw.cambi || []).map(c => ({
    valuta: str(c.valuta).toUpperCase(), unita_per_1_eur: c.unita_per_1_eur === '' || c.unita_per_1_eur == null ? null : Number(String(c.unita_per_1_eur).replace(',', '.')),
    data_aggiornamento: str(c.data_aggiornamento), fonte: str(c.fonte), stato: str(c.stato),
  }));
  cambi.forEach(c => {
    if (!/^[A-Z]{3}$/.test(c.valuta)) errori.push(`Valuta "${c.valuta}" non è un codice ISO a 3 lettere.`);
    if (c.unita_per_1_eur !== null && !(c.unita_per_1_eur > 0)) errori.push(`Cambio ${c.valuta}: valore non valido.`);
    if (c.unita_per_1_eur === null) avvisi.push(`Cambio ${c.valuta}: tasso mancante.`);
  });
  if (!cambi.find(c => c.valuta === 'EUR')) cambi.unshift({ valuta: 'EUR', unita_per_1_eur: 1, data_aggiornamento: '', fonte: 'Valuta base', stato: 'Fisso' });

  if (errori.length) return { ok: false, errori, avvisi };

  const archivio = {
    versione, viaggio: str(raw.viaggio), id_viaggio: str(raw.id_viaggio) || slug(raw.viaggio),
    aggiornato_il: str(raw.aggiornato_il), fuso_orario: fuso, giorni, hotel,
    documenti: raw.documenti || [], frasi: (raw.frasi || []).map(f => ({ ...f })), contatti: raw.contatti || [],
    cambi, collegamenti: raw.collegamenti || [],
    categorie_spesa: Array.isArray(raw.categorie_spesa) && raw.categorie_spesa.length ? raw.categorie_spesa.map(str) : null,
    metodi_pagamento: Array.isArray(raw.metodi_pagamento) && raw.metodi_pagamento.length ? raw.metodi_pagamento.map(str) : null,
    dimostrativo: raw.dimostrativo === true,
    traduttore: raw.traduttore && typeof raw.traduttore === 'object' ? { comando: str(raw.traduttore.comando), etichetta_origine: str(raw.traduttore.etichetta_origine), bcp47: str(raw.traduttore.bcp47) } : null,
    lingue: Array.isArray(raw.lingue) ? raw.lingue : null,
  };
  return { ok: true, errori, avvisi, archivio };
}

export function slug(s) {
  return str(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'viaggio';
}

// Stato del giorno rispetto al viaggio
export function dayContext(arch, today) {
  const g = arch.giorni;
  const first = g[0].data, last = g[g.length - 1].data;
  let fase = 'durante';
  let giorno = g.find(x => x.data === today);
  if (today < first) { fase = 'prima'; giorno = g[0]; }
  else if (today > last) { fase = 'dopo'; giorno = g[g.length - 1]; }
  else if (!giorno) { giorno = [...g].reverse().find(x => x.data < today) || g[0]; }
  const index = g.indexOf(giorno);
  return { fase, giorno, index, totale: g.length, giorniAllInizio: daysBetween(today, first) };
}

export function hotelById(arch, id) { return arch.hotel.find(h => h.hotel_id === id) || null; }

// Hotel della giornata: usa gli id del foglio; se mancano, ricava dalle date di soggiorno.
export function hotelsForDay(arch, giorno) {
  let partenza = hotelById(arch, giorno.hotel_partenza_id);
  let destinazione = hotelById(arch, giorno.hotel_destinazione_id);
  if (!giorno.hotel_partenza_id && !giorno.hotel_destinazione_id) {
    destinazione = arch.hotel.find(h => h.check_in_data <= giorno.data && giorno.data < h.check_out_data) || null;
    partenza = arch.hotel.find(h => h.check_out_data === giorno.data) || null;
    if (partenza && destinazione && partenza.hotel_id === destinazione.hotel_id) partenza = null;
  }
  const trasferimento = !!(partenza && destinazione && partenza.hotel_id !== destinazione.hotel_id);
  return { partenza, destinazione, trasferimento };
}

export function rateMap(arch, overrides = {}) {
  const m = {};
  for (const c of arch.cambi) {
    const o = overrides[c.valuta];
    m[c.valuta] = o ? { ...c, unita_per_1_eur: o.unita_per_1_eur, data_aggiornamento: o.data, fonte: 'Inserito a mano su questo telefono', stato: 'Manuale' } : { ...c };
  }
  return m;
}

export function convert(amount, from, to, rates) {
  const rf = rates[from]?.unita_per_1_eur, rt = rates[to]?.unita_per_1_eur;
  if (!(rf > 0) || !(rt > 0) || !isFinite(amount)) return null;
  return amount / rf * rt;
}

export function parseAmount(s) {
  if (typeof s === 'number') return s;
  const t = String(s || '').trim().replace(/\s/g, '');
  if (!t) return NaN;
  // accetta "1.234,56", "1234,56", "1234.56"
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return /^-?\d*\.?\d+$/.test(norm) ? Number(norm) : NaN;
}

export function fmtMoney(v, cur) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  return new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) + (cur ? ' ' + cur : '');
}

export function summarize(spese) {
  const vive = spese.filter(s => !s.eliminata);
  const sum = arr => arr.reduce((a, s) => a + (Number(s.importo_eur_stimato) || 0), 0);
  const group = key => {
    const m = new Map();
    for (const s of vive) { const k = s[key] || '—'; m.set(k, (m.get(k) || 0) + (Number(s.importo_eur_stimato) || 0)); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const viaggio = vive.filter(s => s.tipo_spesa !== 'prenotazione');
  const pren = vive.filter(s => s.tipo_spesa === 'prenotazione');
  const perGiorno = new Map();
  for (const s of viaggio) perGiorno.set(s.data_locale, (perGiorno.get(s.data_locale) || 0) + (Number(s.importo_eur_stimato) || 0));
  const senzaCambio = vive.filter(s => s.importo_eur_stimato === null || s.importo_eur_stimato === undefined).length;
  return {
    n: vive.length, totale: sum(vive), totaleViaggio: sum(viaggio), totalePrenotazioni: sum(pren),
    perCategoria: group('categoria'), perMetodo: group('metodo_pagamento'),
    perGiorno: [...perGiorno.entries()].sort((a, b) => b[0].localeCompare(a[0])), senzaCambio,
  };
}

// CSV con le stesse colonne della scheda SPESE (+ colonne tecniche in coda), separatore ";" per Excel/Sheets italiani.
export const COLONNE_SPESE = ['id_spesa', 'data_locale', 'ora_locale', 'localita', 'categoria', 'descrizione', 'valuta', 'importo_originale', 'unita_per_1_eur', 'importo_eur_stimato', 'metodo_pagamento', 'ricevuta_file', 'riferimento_prenotazione', 'note'];
const COLONNE_TECNICHE = ['tipo_spesa', 'dispositivo', 'creata_il', 'modificata_il', 'eliminata', 'id_viaggio'];

export function speseToCSV(spese) {
  const cols = [...COLONNE_SPESE, ...COLONNE_TECNICHE];
  const esc = v => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'number') s = String(v).replace('.', ',');
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const rows = spese.map(s => cols.map(c => esc(c === 'id_spesa' ? s.id : s[c])).join(';'));
  return '﻿' + [cols.join(';'), ...rows].join('\r\n');
}

export function validateBackup(raw) {
  if (!raw || raw.tipo !== 'backup' || !Array.isArray(raw.spese)) return { ok: false, errori: ['Il file non è un backup valido di questa app.'] };
  const errori = [];
  raw.spese.forEach((s, i) => {
    if (!s || typeof s.id !== 'string' || !s.id) errori.push(`Spesa ${i + 1}: manca l'identificativo.`);
    else if (!isFinite(Number(s.importo_originale))) errori.push(`Spesa ${s.id}: importo non valido.`);
  });
  let archivio = null;
  if (raw.archivio) {
    const v = validateArchive(raw.archivio);
    if (!v.ok) errori.push('Archivio contenuto nel backup non valido: ' + v.errori.join(' '));
    else archivio = v.archivio;
  }
  return { ok: errori.length === 0, errori, archivio, spese: raw.spese };
}
