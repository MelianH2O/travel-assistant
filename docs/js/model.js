// Logica pura: validazione archivio e backup, date nel fuso del viaggio, hotel, cambi, riepiloghi, CSV.
// Nessun dato specifico di un viaggio: tutto arriva dall'archivio JSON.
// Regola di sicurezza: tutto ciò che arriva da un file importato viene normalizzato qui
// (solo campi noti, solo stringhe/numeri finiti, URL e codici lingua in allowlist) prima di arrivare all'interfaccia.

export const SCHEMA_SUPPORTATI = ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6'];
export const TIPI_CONTENITORE = ['valigia', 'trolley', 'zaino', 'borsa', 'indossato', 'altro'];
export const VERSIONE_BACKUP = 1;
// 1.4 — Guide del giorno
export const TIPI_SEZIONE = ['descrizione', 'perche', 'storia', 'cosa_osservare', 'curiosita', 'cosa_fare', 'consigli', 'orari', 'biglietti', 'come_arrivare', 'mappa', 'galleria', 'aggiunte', 'come_funziona', 'accesso', 'procedura', 'condizioni', 'impostazioni', 'elenco', 'avvertenze', 'altro'];
// 1.6 — Revisione usabilità 02: sezioni operative
export const TIPI_SEZIONE_16 = ['accesso', 'procedura', 'condizioni', 'impostazioni', 'elenco', 'avvertenze'];
export const VALIDITA_DOCUMENTO = ['titolo', 'copia'];
export const STATI_ORA_SERVIZIO = ['verificata', 'da verificare'];
export const TITOLO_SEZIONE = { descrizione: 'Il luogo', perche: 'Perché vale la pena', storia: 'Storia e contesto', cosa_osservare: 'Cosa osservare', curiosita: 'Curiosità', cosa_fare: 'Cosa fare', consigli: 'Consigli pratici', orari: 'Orari', biglietti: 'Biglietti', come_arrivare: 'Come arrivare', mappa: 'Mappe e percorsi', galleria: 'Immagini', aggiunte: 'Aggiunte', come_funziona: 'Come funziona', accesso: 'Come si entra', procedura: 'Procedura', condizioni: 'Condizioni e regole', impostazioni: 'Impostazioni', elenco: 'Elenco', avvertenze: 'Attenzione', altro: '' };
export const TIPI_MEDIA = ['foto', 'mappa', 'piatto', 'documento'];
// 1.5 — Schede gastronomiche
export const FORMATI_GUIDA = ['gastronomica'];
export const RUOLI_PIATTO = ['ordine', 'alternativa', 'catalogo'];
export const VOUCHER_PIATTO = ['incluso', 'aggiuntivo', 'facoltativo'];
export const NATURE_MEDIA = ['originale', 'illustrativa'];
export const SISTEMI_COORDINATE = ['WGS84', 'GCJ02', 'BD09'];
const RE_MID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const RE_COORD = /^-?\d{1,2}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?$/;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_ORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const RE_VALUTA = /^[A-Z]{3}$/;
const RE_LANG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
const RE_CAMPO = /^[a-z][a-z0-9_]{0,40}$/;
const PROTOCOLLI = ['https:', 'shortcuts:', 'tel:', 'mailto:'];
export const FASCE = ['mattina', 'pranzo', 'pomeriggio', 'sera', 'notte', 'giornata'];
export const TIPI_ATTIVITA = ['volo', 'treno', 'traghetto', 'trasferimento', 'hotel', 'attrazione', 'ristorante', 'escursione', 'evento', 'libero', 'altro'];
export const STATI_PRENOTAZIONE = ['confermato', 'pagato', 'da confermare', 'da prenotare', 'facoltativo', 'non necessario'];
export const TIPI_COLLEGAMENTO = ['mappa', 'sito', 'biglietto', 'voucher', 'checkin', 'telefono', 'comando', 'app', 'menu', 'prenotazione', 'controllo_ip', 'documento', 'altro'];
const RIFERIMENTI = ['attivita', 'hotel', 'documento', 'giorno', 'preparazione', 'scadenza', 'bagaglio', 'approfondimento', 'ristorante', 'guida'];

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

// Istante assoluto (ms) di una data e ora locali in un fuso IANA. Gestisce l'ora legale con due passaggi.
export function zonedToEpoch(data, ora, tz) {
  const [y, mo, d] = data.split('-').map(Number);
  const [h, mi] = (ora || '00:00').split(':').map(Number);
  const target = Date.UTC(y, mo - 1, d, h, mi);
  let t = target;
  for (let k = 0; k < 2; k++) {
    const p = partsIn(tz, new Date(t));
    const seen = Date.UTC(+p.year, +p.month - 1, +p.day, p.hour === '24' ? 0 : +p.hour, +p.minute);
    t += target - seen;
  }
  return t;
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
  for (const k of ['hotel', 'documenti', 'frasi', 'contatti', 'cambi', 'collegamenti', 'attivita', 'lingue', 'categorie_spesa', 'metodi_pagamento']) {
    if (raw[k] !== undefined && raw[k] !== null && !Array.isArray(raw[k])) errori.push(`"${k}" deve essere un elenco.`);
  }
  if (errori.length) return { ok: false, errori, avvisi };

  // difesa in profondità: un valore che non è un elenco non arriva mai a .map (è già segnalato come errore sopra)
  const elenco = (k, campi, nome) => (Array.isArray(raw[k]) ? raw[k] : []).map((o, i) => {
    if (!isObj(o)) { errori.push(`${nome} n. ${i + 1}: non è un oggetto.`); return null; }
    return pick(o, campi);
  }).filter(Boolean);

  // hotel
  const hotel = elenco('hotel', ['hotel_id', 'check_in_data', 'check_out_data', 'citta', 'nome', 'nome_cinese', 'indirizzo_cinese', 'indirizzo_originale', 'telefono', 'dettagli_prenotazione', 'stato_indirizzo',
    'documenti', 'check_in_ora', 'check_out_ora', 'camera', 'colazione', 'extra', 'pagamento', 'prenotazione_numero', 'conferma_numero', 'servizi_inclusi', 'richieste', 'frasi', 'cancellazione'], 'Hotel');
  const hotelIds = new Set();
  hotel.forEach((h, i) => {
    if (!h.hotel_id) errori.push(`Hotel n. ${i + 1}: manca hotel_id.`);
    else if (hotelIds.has(h.hotel_id)) errori.push(`Hotel "${h.hotel_id}" duplicato.`);
    hotelIds.add(h.hotel_id);
    for (const f of ['check_in_data', 'check_out_data']) if (h[f] && !isValidDate(h[f])) errori.push(`Hotel "${h.hotel_id}": ${f} "${h[f]}" non è una data valida (AAAA-MM-GG).`);
    if (h.check_in_data && h.check_out_data && h.check_out_data <= h.check_in_data) errori.push(`Hotel "${h.hotel_id}": check-out non successivo al check-in.`);
    if (!h.indirizzo_cinese) avvisi.push(`Hotel "${h.hotel_id}": indirizzo in lingua locale mancante.`);
    for (const f of ['check_in_ora', 'check_out_ora']) if (h[f] && !RE_ORA.test(h[f])) { avvisi.push(`Hotel "${h.hotel_id}": ${f} "${h[f]}" non valida (HH:MM), ignorata.`); h[f] = ''; }
  });

  // giorni
  const date = new Set();
  const giorni = elenco('giorni', ['data', 'zona_destinazione', 'hotel_partenza_id', 'hotel_destinazione_id', 'programma', 'spostamenti', 'note', 'valuta_predefinita', 'guida_id'], 'Giornata');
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
  const documenti = elenco('documenti', ['documento_id', 'data', 'tipo', 'titolo', 'nome_file_locale', 'url_drive', 'dettagli_fonte', 'stato_file_locale', 'pagine', 'validita', 'accesso_originale'], 'Documento');
  documenti.forEach((d, i) => {
    if (d.data && !isValidDate(d.data)) errori.push(`Documento "${d.documento_id}": data "${d.data}" non valida.`);
    if (d.url_drive && !safeUrl(d.url_drive)) errori.push(`Documento "${d.documento_id}": link non consentito.`);
    // 1.6: pagine (media di tipo documento, controllate più avanti quando i media sono noti) e validità del titolo
    const praw = isObj((raw.documenti || [])[i]) ? raw.documenti[i].pagine : '';
    d.pagine = (Array.isArray(praw) ? praw.map(str) : d.pagine.split(/[,;\s]+/)).filter(Boolean);
    d.validita = normStato(d.validita);
    if (d.validita && !VALIDITA_DOCUMENTO.includes(d.validita)) { avvisi.push(`Documento "${d.documento_id}": validita "${d.validita}" non riconosciuta (ammessi: ${VALIDITA_DOCUMENTO.join(', ')}), ignorata.`); d.validita = ''; }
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
  // Collegamenti 1.1: { collegamento_id, riferimento_tipo, riferimento_id, etichetta, tipo, url, richiede_rete, descrizione }
  // Compatibile 1.0: { titolo, url, descrizione } = collegamento generico (sezione App).
  const collegamenti = elenco('collegamenti', ['collegamento_id', 'riferimento_tipo', 'riferimento_id', 'etichetta', 'titolo', 'tipo', 'url', 'richiede_rete', 'descrizione'], 'Collegamento').map((l, i) => {
    const o = (raw.collegamenti || [])[i];
    const rr = isObj(o) ? o.richiede_rete : undefined;
    return {
      collegamento_id: l.collegamento_id || 'L' + (i + 1), riferimento_tipo: l.riferimento_tipo.toLowerCase(), riferimento_id: l.riferimento_id,
      etichetta: l.etichetta || l.titolo, titolo: l.etichetta || l.titolo, tipo: (l.tipo || 'altro').toLowerCase(), url: l.url, descrizione: l.descrizione,
      richiede_rete: rr === true || /^(si|sì|true|vero|1)$/i.test(str(rr)) ? true : (rr === false || /^(no|false|falso|0)$/i.test(str(rr)) ? false : !/^(tel|shortcuts):/i.test(l.url)),
    };
  });
  collegamenti.forEach(l => {
    if (!safeUrl(l.url)) errori.push(`Collegamento "${l.etichetta}": URL non consentito (ammessi: ${PROTOCOLLI.join(' ')}).`);
    if (!l.etichetta) errori.push(`Collegamento ${l.collegamento_id}: manca l'etichetta.`);
    if (l.riferimento_tipo && !RIFERIMENTI.includes(l.riferimento_tipo)) errori.push(`Collegamento "${l.etichetta}": riferimento_tipo "${l.riferimento_tipo}" non valido (ammessi: ${RIFERIMENTI.join(', ')}).`);
    if (!TIPI_COLLEGAMENTO.includes(l.tipo)) avvisi.push(`Collegamento "${l.etichetta}": tipo "${l.tipo}" sconosciuto, mostrato come generico.`);
  });

  // Attività strutturate (schema 1.1, facoltative)
  const attivita = elenco('attivita', ['attivita_id', 'data', 'ora_inizio', 'ora_fine', 'fascia', 'ordine', 'titolo', 'descrizione', 'localita', 'tipo', 'stato_prenotazione', 'documenti', 'nome_locale', 'indirizzo_locale', 'stato_indirizzo', 'immagine', 'guida_id', 'indicazioni', 'info_pratiche', 'avvertenze', 'indirizzo', 'coordinate', 'sistema_coordinate',
    'frasi', 'compiti', 'sezione_id', 'guide_extra', 'servizio', 'luogo_partenza', 'luogo_arrivo', 'ora_servizio', 'ora_servizio_stato'], 'Attività');
  const aids = new Set();
  attivita.forEach((a, i) => {
    const dove = `Attività ${a.attivita_id || i + 1}`;
    if (!a.attivita_id) errori.push(`${dove}: manca attivita_id.`);
    else if (aids.has(a.attivita_id)) errori.push(`${dove}: attivita_id duplicato.`);
    aids.add(a.attivita_id);
    if (!isValidDate(a.data)) errori.push(`${dove}: data "${a.data}" non valida.`);
    else if (!date.has(a.data)) avvisi.push(`${dove}: la data ${a.data} non è tra le giornate del viaggio.`);
    if (!a.titolo) errori.push(`${dove}: manca il titolo.`);
    for (const f of ['ora_inizio', 'ora_fine']) if (a[f] && !RE_ORA.test(a[f])) errori.push(`${dove}: ${f} "${a[f]}" non valida (HH:MM).`);
    if (a.ora_inizio && a.ora_fine && a.ora_fine < a.ora_inizio) avvisi.push(`${dove}: ora_fine precedente a ora_inizio.`);
    a.fascia = a.fascia.toLowerCase();
    if (a.fascia && !FASCE.includes(a.fascia)) errori.push(`${dove}: fascia "${a.fascia}" non valida (ammesse: ${FASCE.join(', ')}).`);
    const ord = a.ordine === '' ? null : Number(a.ordine);
    if (ord !== null && !Number.isFinite(ord)) errori.push(`${dove}: ordine "${a.ordine}" non numerico.`);
    a.ordine = ord;
    a.tipo = (a.tipo || 'altro').toLowerCase();
    if (!TIPI_ATTIVITA.includes(a.tipo)) avvisi.push(`${dove}: tipo "${a.tipo}" sconosciuto, trattato come "altro".`);
    a.stato_prenotazione = normStato(a.stato_prenotazione);
    if (a.stato_prenotazione && !STATI_PRENOTAZIONE.includes(a.stato_prenotazione)) avvisi.push(`${dove}: stato "${a.stato_prenotazione}" non riconosciuto.`);
    const docRaw = isObj((raw.attivita || [])[i]) ? raw.attivita[i].documenti : '';
    a.documenti = (Array.isArray(docRaw) ? docRaw.map(str).join(',') : a.documenti).split(/[,;\s]+/).filter(Boolean);
    const docIds = new Set(documenti.map(d => d.documento_id));
    a.documenti.forEach(d => { if (!docIds.has(d)) avvisi.push(`${dove}: documento "${d}" inesistente.`); });
    // 1.6: intestazione del servizio (volo, treno, traghetto, tour), distinta dall'orario del compito
    if (a.ora_servizio && !RE_ORA.test(a.ora_servizio)) { avvisi.push(`${dove}: ora_servizio "${a.ora_servizio}" non valida (HH:MM), ignorata.`); a.ora_servizio = ''; }
    a.ora_servizio_stato = normStato(a.ora_servizio_stato);
    if (a.ora_servizio_stato && !STATI_ORA_SERVIZIO.includes(a.ora_servizio_stato)) { avvisi.push(`${dove}: ora_servizio_stato "${a.ora_servizio_stato}" non riconosciuto (ammessi: ${STATI_ORA_SERVIZIO.join(', ')}), ignorato.`); a.ora_servizio_stato = ''; }
  });
  const hotelDocs = hotel.map((h, i) => { const o = (raw.hotel || [])[i]; const r = isObj(o) ? o.documenti : ''; return (Array.isArray(r) ? r.map(str) : h.documenti.split(/[,;\s]+/)).filter(Boolean); });
  hotel.forEach((h, i) => { const docIds = new Set(documenti.map(d => d.documento_id)); h.documenti = hotelDocs[i].filter(d => { if (docIds.has(d)) return true; avvisi.push(`Hotel "${h.hotel_id}": documento "${d}" inesistente.`); return false; }); });
  collegamenti.forEach(l => {
    if (l.riferimento_tipo === 'attivita' && !aids.has(l.riferimento_id)) avvisi.push(`Collegamento "${l.etichetta}": attività "${l.riferimento_id}" inesistente.`);
    if (l.riferimento_tipo === 'hotel' && !hotelIds.has(l.riferimento_id)) avvisi.push(`Collegamento "${l.etichetta}": hotel "${l.riferimento_id}" inesistente.`);
  });

  // 1.4 — Guide del giorno: media (solo la scheda descrittiva: i file stanno nel pacchetto immagini), guide e sezioni. Tutto facoltativo.
  const elencoIds = v => (Array.isArray(v) ? v.map(str) : str(v).split(/[,;\s]+/)).filter(Boolean);
  const coord = (o, dove) => {
    o.coordinate = o.coordinate.replace(/\s+/g, ''); o.sistema_coordinate = o.sistema_coordinate.toUpperCase().replace(/[-_ ]/g, '');
    if (o.coordinate && !RE_COORD.test(o.coordinate)) { avvisi.push(`${dove}: coordinate "${o.coordinate}" non valide (attese come "lat,lng"), ignorate.`); o.coordinate = ''; }
    if (o.sistema_coordinate && !SISTEMI_COORDINATE.includes(o.sistema_coordinate)) { avvisi.push(`${dove}: sistema di coordinate "${o.sistema_coordinate}" non riconosciuto (ammessi: ${SISTEMI_COORDINATE.join(', ')}).`); o.sistema_coordinate = ''; }
    if (o.coordinate && !o.sistema_coordinate) avvisi.push(`${dove}: coordinate senza sistema di riferimento (${SISTEMI_COORDINATE.join(', ')}).`);
  };
  for (const k of ['guide', 'guide_sezioni', 'media']) if (raw[k] !== undefined && raw[k] !== null && !Array.isArray(raw[k])) errori.push(`"${k}" deve essere un elenco.`);
  const media = elenco('media', ['media_id', 'tipo', 'file', 'didascalia', 'testo_alternativo', 'fonte', 'attribuzione', 'natura'], 'Media');
  const mids = new Set();
  media.forEach((m, i) => {
    const dove = `Media ${m.media_id || i + 1}`;
    if (!m.media_id) errori.push(`${dove}: manca media_id.`);
    else if (!RE_MID.test(m.media_id)) errori.push(`${dove}: media_id non valido (lettere, cifre, punto, trattino, trattino basso; al massimo 64 caratteri).`);
    else if (mids.has(m.media_id)) errori.push(`${dove}: media_id duplicato.`);
    mids.add(m.media_id);
    m.tipo = (m.tipo || 'foto').toLowerCase();
    if (!TIPI_MEDIA.includes(m.tipo)) { avvisi.push(`${dove}: tipo "${m.tipo}" sconosciuto, trattato come "foto".`); m.tipo = 'foto'; }
    m.natura = m.natura.toLowerCase();
    if (m.natura && !NATURE_MEDIA.includes(m.natura)) { avvisi.push(`${dove}: natura "${m.natura}" non riconosciuta (ammesse: ${NATURE_MEDIA.join(', ')}), ignorata.`); m.natura = ''; }
    if (!m.file) avvisi.push(`${dove}: manca il nome del file.`);
    if (!m.fonte && !m.attribuzione) avvisi.push(`${dove}: senza fonte né attribuzione.`);
  });
  const guide = elenco('guide', ['guida_id', 'titolo', 'immagine', 'nome_locale', 'indirizzo', 'indirizzo_locale', 'stato_indirizzo', 'coordinate', 'sistema_coordinate', 'fonti', 'verificato_il',
    'formato', 'posizione', 'orario_apertura', 'voucher_importo', 'voucher_valuta', 'budget_importo', 'budget_valuta', 'budget_nota', 'voucher_immagine', 'nota_prezzi', 'etichetta_accesso'], 'Guida');
  // 1.5: importo con la sua valuta. Importo non numerico o senza valuta valida: avviso, importo non mostrato (mai un errore: è un dato accessorio).
  const importo = (o, kImp, kVal, dove, nome) => {
    const t = o[kImp].replace(/\s+/g, '').replace(',', '.');
    let n = t === '' ? null : Number(t);
    o[kVal] = o[kVal].toUpperCase();
    if (n !== null && !(Number.isFinite(n) && n >= 0)) { avvisi.push(`${dove}: ${nome} "${o[kImp]}" non numerico, ignorato.`); n = null; }
    if (o[kVal] && !RE_VALUTA.test(o[kVal])) { avvisi.push(`${dove}: valuta "${o[kVal]}" non valida (tre lettere, es. CNY).`); o[kVal] = ''; }
    if (n !== null && !o[kVal]) { avvisi.push(`${dove}: ${nome} senza valuta, non mostrato.`); n = null; }
    o[kImp] = n;
  };
  const gids = new Set();
  guide.forEach((g, i) => {
    const dove = `Guida ${g.guida_id || i + 1}`;
    if (!g.guida_id) errori.push(`${dove}: manca guida_id.`);
    else if (!RE_MID.test(g.guida_id)) errori.push(`${dove}: guida_id non valido.`);
    else if (gids.has(g.guida_id)) errori.push(`${dove}: guida_id duplicato.`);
    gids.add(g.guida_id);
    if (!g.titolo) errori.push(`${dove}: manca il titolo.`);
    if (g.immagine && !mids.has(g.immagine)) { avvisi.push(`${dove}: immagine "${g.immagine}" inesistente fra i media.`); g.immagine = ''; }
    if (g.verificato_il && !isValidDate(g.verificato_il)) { avvisi.push(`${dove}: verificato_il "${g.verificato_il}" non è una data valida, ignorata.`); g.verificato_il = ''; }
    coord(g, dove);
    g.formato = g.formato.toLowerCase();
    if (g.formato && !FORMATI_GUIDA.includes(g.formato)) { avvisi.push(`${dove}: formato "${g.formato}" sconosciuto, mostrata come guida normale.`); g.formato = ''; }
    importo(g, 'voucher_importo', 'voucher_valuta', dove, 'importo del voucher');
    importo(g, 'budget_importo', 'budget_valuta', dove, 'budget');
    if (g.voucher_immagine && !mids.has(g.voucher_immagine)) { avvisi.push(`${dove}: immagine del voucher "${g.voucher_immagine}" inesistente fra i media.`); g.voucher_immagine = ''; }
  });
  // 1.5 — piatti delle schede gastronomiche. Ordine, alternative e catalogo nella stessa tabella, separati da "ruolo".
  if (raw.piatti !== undefined && raw.piatti !== null && !Array.isArray(raw.piatti)) errori.push('"piatti" deve essere un elenco.');
  const piatti = elenco('piatti', ['piatto_id', 'guida_id', 'ruolo', 'ordine', 'nome_originale', 'pinyin', 'nome_it', 'descrizione', 'quantita', 'prezzo', 'valuta', 'prezzo_nota', 'voucher', 'immagine', 'categoria', 'sostituisce', 'note', 'fonte'], 'Piatto');
  const dids = new Map();
  piatti.forEach((d, i) => {
    const dove = `Piatto ${d.piatto_id || i + 1}`;
    if (!d.piatto_id) errori.push(`${dove}: manca piatto_id.`);
    else if (!RE_MID.test(d.piatto_id)) errori.push(`${dove}: piatto_id non valido.`);
    else if (dids.has(d.piatto_id)) errori.push(`${dove}: piatto_id duplicato.`);
    dids.set(d.piatto_id, d);
    if (!gids.has(d.guida_id)) errori.push(`${dove}: guida "${d.guida_id}" inesistente.`);
    d.ruolo = d.ruolo.toLowerCase();
    if (!RUOLI_PIATTO.includes(d.ruolo)) errori.push(`${dove}: ruolo "${d.ruolo}" non ammesso (${RUOLI_PIATTO.join(', ')}).`);
    if (!d.nome_originale) errori.push(`${dove}: manca nome_originale.`);
    const ord = d.ordine === '' ? null : Number(d.ordine);
    if (ord !== null && !Number.isFinite(ord)) errori.push(`${dove}: ordine "${d.ordine}" non numerico.`);
    d.ordine = ord;
    importo(d, 'prezzo', 'valuta', dove, 'prezzo');
    d.voucher = d.voucher.toLowerCase();
    if (d.voucher && !VOUCHER_PIATTO.includes(d.voucher)) { avvisi.push(`${dove}: voucher "${d.voucher}" non riconosciuto (ammessi: ${VOUCHER_PIATTO.join(', ')}), ignorato.`); d.voucher = ''; }
    if (d.immagine && !mids.has(d.immagine)) { avvisi.push(`${dove}: immagine "${d.immagine}" inesistente fra i media.`); d.immagine = ''; }
  });
  piatti.forEach(d => {
    if (!d.sostituisce) return;
    const t = dids.get(d.sostituisce);
    if (!t || t === d || t.guida_id !== d.guida_id) { avvisi.push(`Piatto ${d.piatto_id}: "sostituisce" indica un piatto inesistente, sé stesso o di un'altra guida ("${d.sostituisce}"), ignorato.`); d.sostituisce = ''; }
  });
  guide.forEach(g => {
    const suoi = piatti.filter(d => d.guida_id === g.guida_id);
    if (suoi.length && g.formato !== 'gastronomica') avvisi.push(`Guida ${g.guida_id}: ha ${suoi.length} piatti ma non ha formato "gastronomica": non verranno mostrati.`);
    if (g.formato === 'gastronomica' && !suoi.some(d => d.ruolo === 'ordine')) avvisi.push(`Guida ${g.guida_id}: scheda gastronomica senza piatti nell'ordine.`);
  });
  if (piatti.length && ['1.0', '1.1', '1.2', '1.3', '1.4'].includes(versione)) avvisi.push('Piatti presenti in un archivio precedente alla 1.5: le app non aggiornate li scartano senza avvisare. Esporta con versione 1.5.');
  const guide_sezioni = elenco('guide_sezioni', ['sezione_id', 'guida_id', 'ordine', 'tipo', 'titolo', 'testo', 'media', 'frasi', 'compiti'], 'Sezione di guida');
  const zids = new Set();
  guide_sezioni.forEach((z, i) => {
    const dove = `Sezione ${z.sezione_id || i + 1}`;
    if (!z.sezione_id) errori.push(`${dove}: manca sezione_id.`);
    else if (!RE_MID.test(z.sezione_id)) errori.push(`${dove}: sezione_id non valido.`);
    else if (zids.has(z.sezione_id)) errori.push(`${dove}: sezione_id duplicato.`);
    zids.add(z.sezione_id);
    if (!gids.has(z.guida_id)) errori.push(`${dove}: guida "${z.guida_id}" inesistente.`);
    const ord = z.ordine === '' ? null : Number(z.ordine);
    if (ord !== null && !Number.isFinite(ord)) errori.push(`${dove}: ordine "${z.ordine}" non numerico.`);
    z.ordine = ord;
    z.tipo = (z.tipo || 'altro').toLowerCase();
    if (z.tipo === 'avvertenza') z.tipo = 'avvertenze';   // 0.13.0: nel foglio reale compare al singolare
    if (!TIPI_SEZIONE.includes(z.tipo)) { avvisi.push(`${dove}: tipo "${z.tipo}" sconosciuto, mostrato come sezione generica.`); z.tipo = 'altro'; }
    const mraw = isObj((raw.guide_sezioni || [])[i]) ? raw.guide_sezioni[i].media : '';
    z.media = elencoIds(mraw).filter(id => { if (mids.has(id)) return true; avvisi.push(`${dove}: media "${id}" inesistente.`); return false; });
    // 0.13.0: una riga "[M123]" nel testo colloca quell'immagine lì (vicino al passo); un identificativo sconosciuto viene tolto con avviso.
    z.testo = String(z.testo || '').split('\n').filter(r => { const m = RE_IMMAGINE.exec(r.trim()); if (!m || mids.has(m[1])) return true; avvisi.push(`${dove}: immagine "${m[1]}" citata nel testo inesistente fra i media, tolta.`); return false; }).join('\n');
    // Tracciabilità (decisione dell'11/12/2026): un'immagine citata nel testo deve stare anche nella colonna media della sezione.
    // Se manca, l'app la associa da sé (così resta nel conteggio delle risorse senza rete) e lo segnala perché il foglio venga corretto.
    imagesCited(z.testo).forEach(id => { if (!z.media.includes(id)) { z.media.push(id); avvisi.push(`${dove}: immagine "${id}" citata nel testo ma assente dalla colonna media della sezione: aggiungerla nel foglio.`); } });
    if (!z.testo && !z.media.length) avvisi.push(`${dove}: sezione vuota, non verrà mostrata.`);
  });
  attivita.forEach(a => {
    const dove = `Attività ${a.attivita_id}`;
    if (a.immagine && !mids.has(a.immagine)) { avvisi.push(`${dove}: immagine "${a.immagine}" inesistente fra i media.`); a.immagine = ''; }
    if (a.guida_id && !gids.has(a.guida_id)) { avvisi.push(`${dove}: guida "${a.guida_id}" inesistente.`); a.guida_id = ''; }
    coord(a, dove);
  });
  collegamenti.forEach(l => { if (l.riferimento_tipo === 'guida' && !gids.has(l.riferimento_id)) avvisi.push(`Collegamento "${l.etichetta}": guida "${l.riferimento_id}" inesistente.`); });
  // 1.6: pagine dei documenti (media di tipo documento), guida della giornata, guide aggiuntive e sezione di destinazione
  const mediaDoc = new Set(media.filter(m => m.tipo === 'documento').map(m => m.media_id));
  documenti.forEach(d => {
    d.pagine = d.pagine.filter(id => { if (mediaDoc.has(id)) return true; avvisi.push(`Documento "${d.documento_id}": pagina "${id}" ${mids.has(id) ? 'non è un media di tipo documento' : 'inesistente fra i media'}, ignorata.`); return false; });
  });
  giorni.forEach(g => { if (g.guida_id && !gids.has(g.guida_id)) { avvisi.push(`${g.data}: guida "${g.guida_id}" inesistente.`); g.guida_id = ''; } });
  attivita.forEach((a, i) => {
    const dove = `Attività ${a.attivita_id}`;
    a.guide_extra = elencoIds(isObj((raw.attivita || [])[i]) ? raw.attivita[i].guide_extra : '').filter(id => { if (gids.has(id) && id !== a.guida_id) return true; if (!gids.has(id)) avvisi.push(`${dove}: guida aggiuntiva "${id}" inesistente.`); return false; });
    if (a.sezione_id) {
      const z = guide_sezioni.find(x => x.sezione_id === a.sezione_id);
      if (!z || ![a.guida_id, ...a.guide_extra].includes(z.guida_id)) { avvisi.push(`${dove}: sezione_id "${a.sezione_id}" ${z ? 'non appartiene alle guide dell\'attività' : 'inesistente'}, ignorata.`); a.sezione_id = ''; }
    }
  });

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

  // ---- 1.2: partenza, partecipanti, bagagli, cose da fare, scadenze ----
  let partenza = null;
  // Un archivio già passato da qui (dentro un backup o un pacchetto della famiglia) ha "partenza" come oggetto: lo rileggo, altrimenti andrebbe perso.
  const pGia = isObj(raw.partenza) && !raw.partenza_data_ora ? raw.partenza : null;
  const pdo = pGia ? `${str(pGia.data)}T${str(pGia.ora)}` : str(raw.partenza_data_ora), pfu = pGia ? str(pGia.fuso) : str(raw.partenza_fuso);
  if (pdo || pfu) {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(pdo);
    if (!m || !isValidDate(m[1]) || !RE_ORA.test(m[2])) errori.push(`partenza_data_ora "${pdo}" non valida (AAAA-MM-GGTHH:MM).`);
    else if (!pfu || !isValidTimeZone(pfu)) errori.push(`partenza_fuso "${pfu}" non valido.`);
    else partenza = { data: m[1], ora: m[2], fuso: pfu, luogo: str(pGia ? pGia.luogo : raw.partenza_luogo) };
  }
  const RE_ID = /^[A-Za-z0-9._-]{1,80}$/;
  const unici = (list, campo, nome) => { const v = new Set(); list.forEach((x, i) => {
    if (!x[campo] || !RE_ID.test(x[campo])) errori.push(`${nome} n. ${i + 1}: ${campo} mancante o non valido.`);
    else if (v.has(x[campo])) errori.push(`${nome} "${x[campo]}" duplicato.`);
    v.add(x[campo]); }); return v; };
  const numOrNull = (v, dove) => { if (v === '' || v === undefined) return null; const n = Number(v); if (!Number.isFinite(n)) { errori.push(`${dove}: valore numerico non valido.`); return null; } return n; };

  for (const k of ['partecipanti', 'bagagli', 'preparazione', 'scadenze', 'contenitori', 'bagagli_ripartizione']) {
    if (raw[k] !== undefined && raw[k] !== null && !Array.isArray(raw[k])) errori.push(`"${k}" deve essere un elenco.`);
  }
  const partecipanti = elenco('partecipanti', ['partecipante_id', 'nome', 'ordine'], 'Partecipante');
  const pids = unici(partecipanti, 'partecipante_id', 'Partecipante');
  if (pids.has('COMUNE')) errori.push('Partecipante: "COMUNE" è riservato alla categoria Comune.');
  partecipanti.forEach(p => { if (!p.nome) errori.push(`Partecipante "${p.partecipante_id}": manca il nome.`); p.ordine = numOrNull(p.ordine, `Partecipante "${p.partecipante_id}"`); });
  const chi = (id, dove, obbl) => { if (!id) { if (obbl) errori.push(`${dove}: manca partecipante_id.`); return; } if (id !== 'COMUNE' && !pids.has(id)) errori.push(`${dove}: partecipante "${id}" inesistente.`); };

  const bagagli = elenco('bagagli', ['voce_id', 'partecipante_id', 'categoria', 'voce', 'quantita', 'note', 'ordine'], 'Bagaglio');
  unici(bagagli, 'voce_id', 'Voce bagaglio');
  bagagli.forEach(b => { const d = `Voce bagaglio "${b.voce_id}"`; chi(b.partecipante_id, d, true); if (!b.voce) errori.push(`${d}: manca il testo.`); b.quantita = numOrNull(b.quantita, d); b.ordine = numOrNull(b.ordine, d); });

  // ---- 1.3: contenitori e ripartizione dei bagagli (facoltativi: senza, resta la sola vista per persona) ----
  const voci = new Map(bagagli.map(b => [b.voce_id, b]));
  const contenitori = elenco('contenitori', ['contenitore_id', 'nome', 'tipo', 'partecipante_id', 'trasporto', 'riservato_acquisti', 'note', 'ordine'], 'Contenitore');
  const cids = unici(contenitori, 'contenitore_id', 'Contenitore');
  contenitori.forEach((c, i) => {
    const d = `Contenitore "${c.contenitore_id}"`, o = (raw.contenitori || [])[i];
    if (!c.nome) errori.push(`${d}: manca il nome.`);
    c.tipo = c.tipo.toLowerCase() || 'altro';
    if (!TIPI_CONTENITORE.includes(c.tipo)) errori.push(`${d}: tipo "${c.tipo}" non valido (ammessi: ${TIPI_CONTENITORE.join(', ')}).`);
    c.partecipante_id = c.partecipante_id || 'COMUNE'; chi(c.partecipante_id, d, false);
    c.trasporto = c.trasporto.toLowerCase();
    if (c.trasporto && !['stiva', 'cabina', 'indossato'].includes(c.trasporto)) { avvisi.push(`${d}: trasporto "${c.trasporto}" non riconosciuto, ignorato.`); c.trasporto = ''; }
    c.riservato_acquisti = (isObj(o) && o.riservato_acquisti === true) || ['true', 'si', 'sì', '1'].includes(c.riservato_acquisti.toLowerCase());
    c.ordine = numOrNull(c.ordine, d);
  });
  const bagagli_ripartizione = elenco('bagagli_ripartizione', ['riga_id', 'voce_id', 'contenitore_id', 'quantita', 'note'], 'Ripartizione');
  unici(bagagli_ripartizione, 'riga_id', 'Riga di ripartizione');
  { const coppie = new Set(), somma = new Map();
    bagagli_ripartizione.forEach(r => {
      const d = `Riga di ripartizione "${r.riga_id}"`;
      if (voci.has(r.riga_id)) errori.push(`${d}: l'identificativo coincide con una voce dei bagagli. Riga e voce devono avere identificativi diversi.`);
      if (!voci.has(r.voce_id)) errori.push(`${d}: voce "${r.voce_id}" inesistente.`);
      if (!cids.has(r.contenitore_id)) errori.push(`${d}: contenitore "${r.contenitore_id}" inesistente.`);
      const k = r.voce_id + '\u0000' + r.contenitore_id;
      if (coppie.has(k)) errori.push(`${d}: la voce "${r.voce_id}" compare due volte nel contenitore "${r.contenitore_id}".`);
      coppie.add(k);
      r.quantita = numOrNull(r.quantita === '' ? 1 : r.quantita, d);
      if (r.quantita !== null && (!Number.isInteger(r.quantita) || r.quantita < 1)) errori.push(`${d}: quantita deve essere un numero intero da 1 in su.`);
      somma.set(r.voce_id, (somma.get(r.voce_id) || 0) + (r.quantita || 0));
    });
    for (const [id, n] of somma) { const b = voci.get(id); if (b && n > (b.quantita || 1)) avvisi.push(`Voce bagaglio "${id}": ripartiti ${n} pezzi, ma la voce ne prevede ${b.quantita || 1}.`); }
  }

  const preparazione = elenco('preparazione', ['compito_id', 'titolo', 'descrizione', 'partecipante_id', 'categoria', 'scadenza_id', 'stato_iniziale', 'ordine'], 'Compito');
  unici(preparazione, 'compito_id', 'Compito');
  const scadenze = elenco('scadenze', ['scadenza_id', 'titolo', 'data', 'ora', 'fuso', 'tipo', 'fonte', 'stato_verifica', 'avvisi_minuti', 'natura'], 'Scadenza');
  // un archivio già normalizzato (arrivato da un altro telefono) ha gli avvisi come elenco: li riporto a testo, altrimenti andrebbero persi
  scadenze.forEach((x, i) => { const o = (raw.scadenze || [])[i]; if (isObj(o) && Array.isArray(o.avvisi_minuti)) x.avvisi_minuti = o.avvisi_minuti.join(','); });
  const sids = unici(scadenze, 'scadenza_id', 'Scadenza');
  preparazione.forEach(c => {
    const d = `Compito "${c.compito_id}"`;
    if (!c.titolo) errori.push(`${d}: manca il titolo.`);
    chi(c.partecipante_id, d, false);
    c.stato_iniziale = normStato(c.stato_iniziale) || 'da fare';
    if (!STATI_COMPITO.includes(c.stato_iniziale)) errori.push(`${d}: stato "${c.stato_iniziale}" non valido (ammessi: ${STATI_COMPITO.join(', ')}).`);
    if (c.scadenza_id && !sids.has(c.scadenza_id)) avvisi.push(`${d}: scadenza "${c.scadenza_id}" inesistente.`);
    c.ordine = numOrNull(c.ordine, d);
  });
  scadenze.forEach(x => {
    const d = `Scadenza "${x.scadenza_id}"`;
    if (!x.titolo) errori.push(`${d}: manca il titolo.`);
    if (!isValidDate(x.data)) errori.push(`${d}: data "${x.data}" non valida.`);
    if (x.ora && !RE_ORA.test(x.ora)) errori.push(`${d}: ora "${x.ora}" non valida.`);
    x.fuso = x.fuso || fuso;
    if (!isValidTimeZone(x.fuso)) errori.push(`${d}: fuso "${x.fuso}" non valido.`);
    if (!x.fonte) errori.push(`${d}: manca la fonte. Una scadenza senza fonte non si inserisce.`);
    x.stato_verifica = normStato(x.stato_verifica);
    if (!['verificata', 'da verificare'].includes(x.stato_verifica)) errori.push(`${d}: stato_verifica deve essere "verificata" o "da verificare".`);
    x.avvisi_minuti = x.avvisi_minuti ? x.avvisi_minuti.split(/[,;\s]+/).filter(Boolean).map(Number) : [];
    if (x.avvisi_minuti.some(n => !Number.isInteger(n) || n < 0 || n > 525600)) errori.push(`${d}: avvisi_minuti non validi.`);
    x.natura = x.natura.toLowerCase();
    if (x.natura && !['ufficiale', 'interno'].includes(x.natura)) { avvisi.push(`${d}: natura "${x.natura}" non riconosciuta (ammessi: ufficiale, interno), ignorata.`); x.natura = ''; }
  });
  collegamenti.forEach(l => {
    if (l.riferimento_tipo === 'preparazione' && !preparazione.some(c => c.compito_id === l.riferimento_id)) avvisi.push(`Collegamento "${l.etichetta}": compito "${l.riferimento_id}" inesistente.`);
    if (l.riferimento_tipo === 'scadenza' && !sids.has(l.riferimento_id)) avvisi.push(`Collegamento "${l.etichetta}": scadenza "${l.riferimento_id}" inesistente.`);
  });
  // 1.6: frasi e compiti collegati ad attività, sezioni di guida e hotel (identificativi, mai testo)
  const compIds = new Set(preparazione.map(c => c.compito_id));
  const rifFrasi = (o, i, k, dove) => { const r = isObj(k) ? k.frasi : ''; o.frasi = (Array.isArray(r) ? r.map(str) : o.frasi.split(/[,;\s]+/)).filter(Boolean).filter(id => { if (fids.has(id)) return true; avvisi.push(`${dove}: frase "${id}" inesistente.`); return false; }); };
  const rifCompiti = (o, k, dove) => { const r = isObj(k) ? k.compiti : ''; o.compiti = (Array.isArray(r) ? r.map(str) : o.compiti.split(/[,;\s]+/)).filter(Boolean).filter(id => { if (compIds.has(id)) return true; avvisi.push(`${dove}: compito "${id}" inesistente.`); return false; }); };
  attivita.forEach((a, i) => { const k = (raw.attivita || [])[i]; rifFrasi(a, i, k, `Attività ${a.attivita_id}`); rifCompiti(a, k, `Attività ${a.attivita_id}`); });
  guide_sezioni.forEach((z, i) => { const k = (raw.guide_sezioni || [])[i]; rifFrasi(z, i, k, `Sezione ${z.sezione_id}`); rifCompiti(z, k, `Sezione ${z.sezione_id}`); });
  hotel.forEach((h, i) => { rifFrasi(h, i, (raw.hotel || [])[i], `Hotel "${h.hotel_id}"`); });
  if (!['1.6'].includes(versione) && ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5'].includes(versione)) {
    const usa16 = documenti.some(d => d.pagine.length || d.validita || d.accesso_originale) || attivita.some(a => a.frasi.length || a.compiti.length || a.sezione_id || a.guide_extra.length || a.servizio || a.luogo_partenza || a.luogo_arrivo || a.ora_servizio)
      || giorni.some(g => g.guida_id) || guide.some(g => g.etichetta_accesso) || guide_sezioni.some(z => TIPI_SEZIONE_16.includes(z.tipo) || z.frasi.length || z.compiti.length) || hotel.some(h => h.documenti.length || h.frasi.length || h.camera || h.pagamento || h.prenotazione_numero);
    if (usa16) avvisi.push('Campi della revisione 1.6 in un archivio con versione precedente: le app non aggiornate li scartano senza avvisare. Esporta con versione 1.6.');
  }
  if (versione === '1.2') {
    if (Array.isArray(raw.approfondimenti) && raw.approfondimenti.length) avvisi.push('Approfondimenti presenti: verranno mostrati in una versione successiva dell\'app.');
    if (Array.isArray(raw.ristoranti) && raw.ristoranti.length) avvisi.push('Ristoranti presenti: verranno mostrati in una versione successiva dell\'app.');
    if ((raw.attivita || []).some(a => isObj(a) && str(a.fuso) && str(a.fuso) !== fuso)) avvisi.push('Alcune attività hanno un fuso diverso da quello del viaggio: per ora gli orari sono mostrati come scritti, senza conversione.');
  }

  if (errori.length) return { ok: false, errori, avvisi };
  const archivio = {
    versione, viaggio: str(raw.viaggio), id_viaggio: idViaggio || slug(raw.viaggio),
    aggiornato_il: str(raw.aggiornato_il), fuso_orario: fuso, giorni, hotel, documenti, frasi, contatti, cambi, collegamenti,
    categorie_spesa: lista('categorie_spesa').length ? lista('categorie_spesa') : null,
    metodi_pagamento: lista('metodi_pagamento').length ? lista('metodi_pagamento') : null,
    dimostrativo: raw.dimostrativo === true, traduttore, lingue, attivita, guide, guide_sezioni, media, piatti,
    partenza, partecipanti, bagagli, preparazione, scadenze, contenitori, bagagli_ripartizione,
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

// 0.10.0: a quale hotel si riferisce un'attività di tipo "hotel" del giorno, e in che ruolo.
// Solo quando i dati non lasciano dubbi; i titoli non vengono mai letti. Nel dubbio non si associa nulla
// e chi disegna la giornata conserva entrambe le informazioni (card generica + righe degli hotel).
//  - se nello stesso giorno più hotel hanno il check-in, o più hotel il check-out: nessuna associazione;
//  - se l'attività porta un nome o un indirizzo locale diverso da quello dell'hotel: nessuna associazione;
//  - giorno con un solo evento d'albergo (solo arrivo o solo partenza) e una sola attività "hotel": è quella;
//  - giorno di cambio d'albergo con esattamente due attività "hotel", entrambe con orario e in orari diversi:
//    la prima è il check-out dell'hotel di partenza, la seconda il check-in di quello di destinazione, ma solo se
//    fra le due c'è un viaggio (volo, treno o traghetto con orario) oppure entrambe portano il nome o l'indirizzo
//    locale del proprio hotel: due attività nello stesso albergo (check-out e ritiro bagagli) non vengono scambiate;
//  - quando il giorno ha viaggi con orario, il check-out deve precederli tutti e il check-in seguirli tutti.
export function hotelLinks(arch, giorno) {
  const { partenza, destinazione } = hotelsForDay(arch, giorno);
  const diversi = !!(partenza && destinazione && partenza.hotel_id !== destinazione.hotel_id);
  const P = partenza && (!destinazione || diversi) && partenza.check_out_data === giorno.data ? partenza : null;
  const A = destinazione && (!partenza || diversi) && destinazione.check_in_data === giorno.data ? destinazione : null;
  const delGiorno = activitiesForDay(arch, giorno.data);
  const H = delGiorno.filter(a => a.tipo === 'hotel');
  const V = delGiorno.filter(a => ['volo', 'treno', 'traghetto'].includes(a.tipo) && a.ora_inizio).map(a => a.ora_inizio).sort();
  const univoco = (arch.hotel || []).filter(h => h.check_in_data === giorno.data).length <= 1 && (arch.hotel || []).filter(h => h.check_out_data === giorno.data).length <= 1;
  const uguale = (x, y) => !!str(x) && str(x) === str(y);
  const stesso = (x, y) => !str(x) || !str(y) || str(x) === str(y);
  const compatibile = (a, h) => stesso(a.nome_locale, h.nome_cinese) && stesso(a.indirizzo_locale, h.indirizzo_cinese);
  const dichiarato = (a, h) => uguale(a.nome_locale, h.nome_cinese) || uguale(a.indirizzo_locale, h.indirizzo_cinese);
  const prima = a => !V.length || (!!a.ora_inizio && a.ora_inizio < V[0]);
  const dopo = a => !V.length || (!!a.ora_inizio && a.ora_inizio > V[V.length - 1]);
  const per = {};
  if (!univoco) { /* più alberghi nello stesso giorno: non si sceglie */ }
  else if (P && A) {
    if (H.length === 2 && H[0].ora_inizio && H[1].ora_inizio && H[0].ora_inizio < H[1].ora_inizio && compatibile(H[0], P) && compatibile(H[1], A)
      && (V.length ? prima(H[0]) && dopo(H[1]) : dichiarato(H[0], P) && dichiarato(H[1], A))) {
      per[H[0].attivita_id] = { hotel: P, ruolo: 'checkout' }; per[H[1].attivita_id] = { hotel: A, ruolo: 'checkin' };
    }
  } else if ((P || A) && H.length === 1 && compatibile(H[0], P || A) && (P ? prima(H[0]) : dopo(H[0]))) per[H[0].attivita_id] = { hotel: P || A, ruolo: P ? 'checkout' : 'checkin' };
  const collegati = new Set(Object.values(per).map(x => x.hotel.hotel_id));
  return { per, partenza: P, arrivo: A, notte: destinazione, collegati, incerte: H.some(a => !per[a.attivita_id]) };
}
// Giornata di spostamento fra due città, solo se entrambe sono scritte nelle schede dei due hotel e sono diverse.
export function dayRoute(arch, giorno) {
  const { partenza, destinazione, trasferimento } = hotelsForDay(arch, giorno);
  const da = trasferimento ? str(partenza.citta) : '', aa = trasferimento ? str(destinazione.citta) : '';
  return da && aa && da.toLowerCase() !== aa.toLowerCase() ? { da, a: aa } : null;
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
// online = { tassi: { VALUTA: { v, data: 'AAAA-MM-GG', fonte, scaricato_il } }, controllato_il }: ultimo tasso valido PER VALUTA, conservato sul telefono.
// Precedenza, dalla più forte: 1) tasso manuale (scelta dell'utente: l'online non lo sostituisce mai);
// 2) tasso online, se non è più vecchio di quello dell'archivio; 3) tasso dell'archivio.
export function rateMap(arch, manuali = {}, online = null) {
  const m = {};
  for (const c0 of arch.cambi) {
    let c = c0;
    const on = online && online.tassi ? online.tassi[c0.valuta] : null;
    const archDate0 = (c0.data_aggiornamento || '').slice(0, 10);
    if (c0.valuta !== 'EUR' && on && Number.isFinite(on.v) && on.v > 0 && (!c0.unita_per_1_eur || !archDate0 || on.data >= archDate0)) {
      c = { ...c0, unita_per_1_eur: on.v, data_aggiornamento: '', data_online: on.data, scaricato_il: on.scaricato_il || '', fonte: on.fonte || 'Servizio online', stato: 'Online', online: true };
    }
    const o = manuali[c.valuta];
    // Il manuale cede solo a un ARCHIVIO importato con data uguale o più recente (regola in vigore dalla 0.3), mai al tasso online.
    if (c.valuta !== 'EUR' && o && Number.isFinite(o.unita_per_1_eur) && o.unita_per_1_eur > 0 && (!c0.unita_per_1_eur || !archDate0 || o.data > archDate0)) {
      m[c.valuta] = { ...c, unita_per_1_eur: o.unita_per_1_eur, data_aggiornamento: o.data, data_online: '', scaricato_il: '', salvato_il: o.salvato_il || '', online: false, fonte: 'Inserito a mano su questo telefono', stato: 'Manuale', manuale: true, archivio: c,
        onlineNonUsato: c.online ? { v: c.unita_per_1_eur, data: c.data_online } : null };
    } else {
      m[c.valuta] = { ...c, manualeSuperato: !!(o && c.valuta !== 'EUR') };
    }
  }
  return m;
}

// Risposta del servizio cambi (formato ExchangeRate-API "open access"): accetto solo base EUR e numeri finiti positivi.
export function parseOnlineRates(json, valute) {
  if (!isObj(json) || json.result !== 'success' || json.base_code !== 'EUR' || !isObj(json.rates)) return null;
  const t = Number(json.time_last_update_unix);
  if (!Number.isFinite(t) || t < 15e8 || t > 41e8) return null;
  const tassi = {};
  for (const v of valute) {
    const n = json.rates[v];
    if (/^[A-Z]{3}$/.test(v) && v !== 'EUR' && typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 1e7) tassi[v] = n;
  }
  if (!Object.keys(tassi).length) return null;
  return { data: new Date(t * 1000).toISOString().slice(0, 10), tassi, fonte: 'ExchangeRate-API (online)' };
}

// Unisce due insiemi di tassi online VALUTA PER VALUTA: per ciascuna resta il tasso con la data più recente
// (a pari data, quello scaricato più di recente). Una risposta parziale o più vecchia non cancella né sovrascrive nulla.
export function mergeOnlineRates(cur, inc) {
  const out = { tassi: { ...((cur && cur.tassi) || {}) }, controllato_il: [cur?.controllato_il, inc?.controllato_il].filter(Boolean).sort((a, b) => istante(a) - istante(b)).pop() || '' };
  for (const [v, n] of Object.entries((inc && inc.tassi) || {})) {
    const c = out.tassi[v];
    if (!c || n.data > c.data || (n.data === c.data && (istante(n.scaricato_il) > istante(c.scaricato_il) || (istante(n.scaricato_il) === istante(c.scaricato_il) && n.v > c.v)))) out.tassi[v] = n;
  }
  return out;
}
// Tassi online letti dal telefono o da un backup: tengo solo le voci valide. Accetta anche la forma provvisoria { data, tassi: { VALUTA: numero } }.
export function normalizeOnlineRates(raw, errori = []) {
  const out = { tassi: {}, controllato_il: '' };
  if (raw === undefined || raw === null) return out;
  if (!isObj(raw) || (raw.tassi !== undefined && !isObj(raw.tassi))) { errori.push('Tassi online non validi.'); return out; }
  const iso = isoUTC;
  out.controllato_il = iso(raw.controllato_il) || iso(raw.scaricato_il);
  for (const [val, r0] of Object.entries(raw.tassi || {})) {
    const r = typeof r0 === 'number' ? { v: r0, data: raw.data, fonte: raw.fonte, scaricato_il: raw.scaricato_il } : r0;
    if (!/^[A-Z]{3}$/.test(val) || val === 'EUR' || !isObj(r) || typeof r.v !== 'number' || !Number.isFinite(r.v) || r.v <= 0 || r.v >= 1e7 || !isValidDate(str(r.data))) { errori.push(`Tasso online "${val}": non valido.`); continue; }
    out.tassi[val] = { v: r.v, data: r.data, fonte: str(r.fonte).slice(0, 80) || 'Servizio online', scaricato_il: iso(r.scaricato_il) };
  }
  return out;
}

export function convert(amount, from, to, rates) {
  const rf = rates[from]?.unita_per_1_eur, rt = rates[to]?.unita_per_1_eur;
  if (!(rf > 0) || !(rt > 0) || !Number.isFinite(amount)) return null;
  return amount / rf * rt;
}

// ---------- costo effettivo stimato (0.10.1) ----------
// Regole date da Giulia il 3/12/2026, verificate con un pagamento reale del 2/12/2026 (90 CNY, cambio 7,2697 = 12,38 + 0,31 = 12,69 EUR).
// - WeChat Pay con carta estera: 0% per transazione fino a 200 CNY inclusi; oltre, 3% sull'INTERO importo. Regola solo per importi in CNY.
// - Commissione della carta: percentuale sull'importo complessivo in euro, compresa l'eventuale commissione WeChat.
// Ogni voce è arrotondata al centesimo e il totale è la somma delle voci mostrate. È una STIMA: non tocca le spese registrate.
export const COMMISSIONI = { amex_pct: 2.5, wechat_pct: 3, wechat_soglia_cny: 200 };
const cent = v => Math.round((v + (v >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
export function stimaCosto({ importo, valuta, unita_per_1_eur, carta_pct = COMMISSIONI.amex_pct, wechat = false, wechat_esente = false }) {
  const rate = Number(unita_per_1_eur), pct = Number(carta_pct);
  if (!Number.isFinite(importo) || importo < 0 || !(rate > 0) || !Number.isFinite(pct) || pct < 0 || pct > 100 || valuta === 'EUR') return null;
  const controvalore = cent(importo / rate);
  let w = null;
  if (wechat) {
    if (valuta !== 'CNY') w = { applicabile: false, motivo: 'regola definita solo per pagamenti in CNY', cny: 0, eur: 0, pct: 0 };
    else if (wechat_esente) w = { applicabile: true, esente: true, motivo: 'esenzione promozionale', cny: 0, eur: 0, pct: 0 };
    else {
      const oltre = Math.round(importo * 100) > COMMISSIONI.wechat_soglia_cny * 100;
      const cny = oltre ? cent(importo * COMMISSIONI.wechat_pct / 100) : 0;
      w = { applicabile: true, esente: false, motivo: oltre ? `oltre ${COMMISSIONI.wechat_soglia_cny} CNY: ${COMMISSIONI.wechat_pct}% sull'intero importo` : `fino a ${COMMISSIONI.wechat_soglia_cny} CNY inclusi`, cny, eur: cent(cny / rate), pct: oltre ? COMMISSIONI.wechat_pct : 0 };
    }
  }
  const base = cent(controvalore + (w ? w.eur : 0));
  const carta = cent(base * pct / 100);
  return { controvalore, wechat: w, carta: { pct, base, eur: carta }, totale: cent(base + carta), unita_per_1_eur: rate, valuta };
}

// 0.10.2: commissioni nelle spese nuove, secondo il metodo di pagamento scelto. Nessun campo nuovo:
// l'importo in euro della spesa diventa il totale stimato e "fonte_cambio" riporta il dettaglio (marcatore MARCA_COMMISSIONI).
// WeChat Pay = regola WeChat + carta; Carta, Alipay e nomi di carte = solo carta (per Alipay nessuna regola propria data da Giulia); Contanti e altro = nessuna.
export const MARCA_COMMISSIONI = 'commissioni stimate';
export function metodoCommissione(metodo) {
  const m = String(metodo || '').toLowerCase();
  if (/wechat|weixin/.test(m)) return 'wechat';
  if (/carta|card|amex|american express|visa|mastercard|alipay/.test(m)) return 'carta';
  return null;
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

// ---------- regola unica di unione (0.7.0, dopo l'audit) ----------
// Vale per backup, pacchetti della famiglia, spunte e anteprima. È un ordine TOTALE: due telefoni che si scambiano i dati,
// in qualunque ordine e quante volte vogliono, arrivano allo stesso risultato.
//   1. vince l'istante di modifica più recente (confrontato come istante, non come testo);
//   2. a parità di istante, per le spese vince l'eliminazione sulla modifica;
//   3. a parità anche di questo, vince il contenuto che viene dopo in un ordine fisso (arbitrario ma uguale su tutti i telefoni).
// Fra modifica ed eliminazione in istanti diversi vale la regola 1: una modifica successiva a un'eliminazione fa tornare la spesa.
// Istanti (audit 0.7.0, F2). Un timestamp vale solo se è ISO 8601 con fuso ESPLICITO (Z oppure ±hh:mm): senza fuso lo stesso testo
// indicherebbe istanti diversi su telefoni con fusi diversi. Il calcolo è fatto a mano, non con Date.parse, così non dipende
// né dal fuso del dispositivo né dal motore JavaScript. I file scritti dall'app hanno sempre avuto la Z finale: restano validi.
const RE_ISTANTE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/;
export function msIstante(v) {
  const m = typeof v === 'string' && v.length <= 40 ? RE_ISTANTE.exec(v) : null;
  if (!m) return NaN;
  const [Y, Mo, D, h, mi, sec] = [m[1], m[2], m[3], m[4], m[5], m[6] || '0'].map(Number);
  const ms = m[7] ? Number((m[7] + '00').slice(0, 3)) : 0;
  if (Mo < 1 || Mo > 12 || D < 1 || h > 23 || mi > 59 || sec > 59) return NaN;
  const t = Date.UTC(Y, Mo - 1, D, h, mi, sec, ms);
  if (new Date(t).getUTCDate() !== D) return NaN; // 30 febbraio e simili
  let off = 0;
  if (m[8] !== 'Z') { const oh = Number(m[8].slice(1, 3)), om = Number(m[8].slice(4, 6)); if (oh > 14 || om > 59) return NaN; off = (m[8][0] === '-' ? -1 : 1) * (oh * 60 + om) * 60000; }
  return t - off;
}
// Data e ora scritte in modo plausibile ma senza fuso (o in un formato che dipende dal telefono): serve a dare un errore chiaro.
export const senzaFuso = v => typeof v === 'string' && v !== '' && Number.isNaN(msIstante(v)) && /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?$/.test(v);
export const istante = v => { const n = msIstante(v); return Number.isFinite(n) ? n : -Infinity; };
export const isoUTC = v => { const n = msIstante(v); return Number.isFinite(n) ? new Date(n).toISOString() : ''; };
const erroreData = v => senzaFuso(v) ? `"${v}" non indica il fuso orario (serve la Z finale oppure +hh:mm): senza fuso lo stesso file darebbe risultati diversi da un telefono all'altro` : 'non valida';
// stessa forma a prescindere dall'ordine delle chiavi; campi vuoti e assenti si equivalgono
const canonico = o => JSON.stringify(Object.keys(o).sort().filter(k => o[k] !== '' && o[k] !== null && o[k] !== undefined && o[k] !== false).map(k => [k, o[k]]));
export function spesaVince(inc, cur) {
  if (!cur) return true;
  const a = istante(inc.modificata_il), b = istante(cur.modificata_il);
  if (a !== b) return a > b;
  if (!!inc.eliminata !== !!cur.eliminata) return !!inc.eliminata;
  // stessa forma su tutti i telefoni: il confronto non deve dipendere da come la voce è stata salvata
  const n = x => normalizeSpesa(x, 0, []) || x;
  return canonico(n(inc)) > canonico(n(cur));
}
export function voceVince(inc, cur) {
  if (!cur) return true;
  const a = istante(inc.il), b = istante(cur.il);
  if (a !== b) return a > b;
  const n = x => ({ v: String(x.v), da: typeof x.da === 'string' ? x.da : '' });
  return canonico(n(inc)) > canonico(n(cur));
}
// Unione pura di due elenchi di spese (la stessa regola usata dal database): serve ai test di convergenza.
export function mergeSpeseList(cur, inc) {
  const m = new Map((cur || []).map(s => [s.id, s]));
  for (const s of inc || []) if (spesaVince(s, m.get(s.id))) m.set(s.id, s);
  return [...m.values()];
}

// ---------- backup ----------
const CAMPI_SPESA_TESTO = ['id', 'id_viaggio', 'data_locale', 'ora_locale', 'localita', 'categoria', 'descrizione', 'valuta', 'metodo_pagamento', 'ricevuta_file', 'riferimento_prenotazione', 'note', 'tipo_spesa', 'dispositivo', 'device_id', 'creata_il', 'modificata_il', 'fonte_cambio', 'attivita_id', 'registrata_da', 'modificata_da'];

export function normalizeSpesa(s, idx, errori, { senzaData = false } = {}) {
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
  if (senzaData) { if (isoUTC(o.modificata_il)) errori.push(`${dove} (${o.id}): ha una data di modifica valida, non può stare fra le voci senza data valida.`); o.modificata_il = o.modificata_il.slice(0, 40); } // conservata com'è: nessun fuso assegnato per ipotesi
  else if (!isoUTC(o.modificata_il)) errori.push(`${dove} (${o.id}): data di modifica ${o.modificata_il ? erroreData(o.modificata_il) : 'mancante'}.`);
  else o.modificata_il = isoUTC(o.modificata_il); // stesso formato UTC per tutti: nessun confronto fra rappresentazioni diverse
  if (o.creata_il) o.creata_il = isoUTC(o.creata_il) || o.creata_il;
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
      out[trip][cur] = { unita_per_1_eur: r.unita_per_1_eur, data: str(r.data), ...(isoUTC(r.salvato_il) ? { salvato_il: isoUTC(r.salvato_il) } : {}) };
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
  // Voci che sul telefono di origine avevano una data di modifica mancante o non valida (vedi separaSenzaData): conservate, mai vincenti.
  const sd = raw.voci_senza_data_valida;
  let nSenzaData = 0, prepSenzaData = {};
  if (sd !== undefined && sd !== null) {
    if (!isObj(sd) || (sd.spese !== undefined && !Array.isArray(sd.spese))) errori.push('Sezione delle voci senza data valida non corretta.');
    else {
      const extra = (sd.spese || []).slice(0, 20000).map((s, i) => normalizeSpesa(s, raw.spese.length + i, errori, { senzaData: true })).filter(Boolean);
      spese.push(...extra); nSenzaData += extra.length;
      prepSenzaData = normalizePrepUser(sd.preparazione_utente, errori, { senzaData: true });
    }
  }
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
  const preparazione_utente = normalizePrepUser(raw.preparazione_utente, errori);
  for (const [trip, t] of Object.entries(prepSenzaData)) for (const sez of ['bagagli', 'compiti']) for (const [id, r] of Object.entries(t[sez])) {
    const o = preparazione_utente[trip] = preparazione_utente[trip] || { bagagli: {}, compiti: {} };
    if (o[sez][id]) errori.push(`Preparazione "${trip}": voce "${id}" presente due volte.`); else { o[sez][id] = r; nSenzaData++; }
  }
  if (nSenzaData) avvisi.push(`${nSenzaData} ${nSenzaData === 1 ? 'voce del backup non ha' : 'voci del backup non hanno'} una data di modifica valida: ${nSenzaData === 1 ? 'viene aggiunta solo se manca' : 'vengono aggiunte solo se mancano'} su questo telefono e non ${nSenzaData === 1 ? 'sostituisce' : 'sostituiscono'} mai un dato con una data valida.`);
  const cambi_online = normalizeOnlineRates(raw.cambi_online, errori);

  return {
    ok: errori.length === 0, errori, avvisi, archivio, spese, frasi, cambi_manuali, preparazione_utente, cambi_online, senzaData: nSenzaData,
    creato_il: str(raw.creato_il), dispositivo: str(raw.dispositivo),
  };
}

export { normalizeManualRates };

// Spunte dei bagagli e stato delle cose da fare: dati dell'utente, separati dall'archivio importato.
// Forma: { id_viaggio: { bagagli: { voce_id: { v: true|false, il: ISO } }, compiti: { compito_id: { v: stato, il: ISO } } } }
export const STATI_COMPITO = ['da fare', 'fatto', 'non necessario'];
export function normalizePrepUser(raw, errori = [], { senzaData = false } = {}) {
  const out = {};
  if (raw === undefined || raw === null) return out;
  if (!isObj(raw)) { errori.push('Dati della preparazione non validi.'); return out; }
  const RE = /^[A-Za-z0-9._-]{1,80}$/;
  for (const [trip, t] of Object.entries(raw)) {
    if (!RE.test(trip) || !isObj(t)) { errori.push(`Preparazione del viaggio "${trip}": non valida.`); continue; }
    const o = { bagagli: {}, compiti: {} };
    for (const [sez, ok] of [['bagagli', v => typeof v === 'boolean'], ['compiti', v => STATI_COMPITO.includes(v)]]) {
      if (t[sez] === undefined) continue;
      if (!isObj(t[sez])) { errori.push(`Preparazione "${trip}": "${sez}" non valido.`); continue; }
      for (const [id, r] of Object.entries(t[sez])) {
        if (!RE.test(id) || !isObj(r) || !ok(r.v)) { errori.push(`Preparazione "${trip}": voce "${id}" non valida.`); continue; }
        // Una voce senza data di modifica valida non può partecipare a "vince la più recente": si rifiuta il file, prima di scrivere qualsiasi cosa.
        // Unica eccezione, la sezione dichiarata "voci_senza_data_valida" dei backup: lì la data resta com'è e la voce non sostituisce mai nulla.
        if (senzaData) { if (isoUTC(r.il)) { errori.push(`Preparazione "${trip}": voce "${id}" ha una data valida, non può stare fra le voci senza data valida.`); continue; } }
        else if (!isoUTC(r.il)) { errori.push(`Preparazione "${trip}": voce "${id}", data di modifica ${r.il === undefined || r.il === '' ? 'mancante' : erroreData(r.il)}.`); continue; }
        o[sez][id] = { v: r.v, il: senzaData ? (typeof r.il === 'string' ? r.il.slice(0, 40) : '') : isoUTC(r.il) };
        if (typeof r.da === 'string' && RE.test(r.da)) o[sez][id].da = r.da; // chi ha fatto la modifica (0.7.0)
      }
    }
    out[trip] = o;
  }
  return out;
}
// Unione: per ogni voce vince la modifica più recente.
export function mergePrepUser(cur, inc) {
  const out = JSON.parse(JSON.stringify(cur || {}));
  for (const [trip, t] of Object.entries(inc || {})) {
    const o = out[trip] = out[trip] || { bagagli: {}, compiti: {} };
    for (const sez of ['bagagli', 'compiti']) {
      o[sez] = o[sez] || {};
      for (const [id, r] of Object.entries(t[sez] || {})) if (voceVince(r, o[sez][id])) o[sez][id] = r;
    }
  }
  return out;
}


// ---------- attività e prossima attività (regole deterministiche, nessuna interpretazione del testo) ----------
const ORDINE_FASCE = { mattina: 1, pranzo: 2, pomeriggio: 3, sera: 4, notte: 5, giornata: 0 };
export const ETICHETTA_FASCIA = { mattina: 'Mattina', pranzo: 'Pranzo', pomeriggio: 'Pomeriggio', sera: 'Sera', notte: 'Notte', giornata: 'Tutto il giorno' };

// Ordine nella giornata: "ordine" se presente; poi ora di inizio; poi fascia; poi ordine di comparsa nell'archivio.
export function activitiesForDay(arch, data) {
  const list = (arch.attivita || []).map((a, i) => ({ a, i })).filter(x => x.a.data === data);
  const key = x => [
    x.a.ordine ?? Infinity,
    x.a.ora_inizio || '99:99',
    x.a.fascia ? (ORDINE_FASCE[x.a.fascia] ?? 9) : 9,
    x.i,
  ];
  list.sort((x, y) => { const kx = key(x), ky = key(y); for (let k = 0; k < kx.length; k++) { if (kx[k] < ky[k]) return -1; if (kx[k] > ky[k]) return 1; } return 0; });
  return list.map(x => x.a);
}

export function hasStructuredActivities(arch) { return Array.isArray(arch.attivita) && arch.attivita.length > 0; }
// Una giornata usa le attività strutturate solo se ne ha almeno una; altrimenti vale il programma testuale di quel giorno.
export function dayUsesActivities(arch, data) { return hasStructuredActivities(arch) && arch.attivita.some(a => a.data === data); }

// Fasce orarie convenzionali, in ora locale del viaggio (documentate in SCHEMA).
export const FASCE_ORARIE = { mattina: ['06:00', '12:00'], pranzo: ['12:00', '14:30'], pomeriggio: ['14:30', '19:00'], sera: ['19:00', '23:00'], notte: ['23:00', '24:00'], giornata: ['00:00', '24:00'] };

// Intervallo [inizio, fine) di ogni attività del giorno. Regole, senza interpretare testo:
// - orario: inizio = ora_inizio; fine = ora_fine, altrimenti l'inizio della prima attività successiva; se non ce n'è, fine sconosciuta;
// - solo fascia: l'intervallo della fascia;
// - né orario né fascia: nessun intervallo (non si sa quando si svolge).
export function activityWindows(arch, data) {
  const fasce = FASCE_ORARIE;
  // l'ordine editoriale (campo "ordine") serve alla visualizzazione; qui conta solo il tempo
  const list = activitiesForDay(arch, data).map(a => {
    if (a.ora_inizio) {
      // fine prima dell'inizio = attraversa la mezzanotte: per questa giornata vale fino alle 24:00
      const fine = a.ora_fine ? (a.ora_fine > a.ora_inizio ? a.ora_fine : '24:00') : null;
      return { a, inizio: a.ora_inizio, fine };
    }
    if (a.fascia && fasce[a.fascia]) return { a, inizio: fasce[a.fascia][0], fine: fasce[a.fascia][1], daFascia: true };
    return { a, inizio: null, fine: null };
  });
  const cronologico = list.filter(w => w.inizio).sort((x, y) => x.inizio.localeCompare(y.inizio));
  for (const w of cronologico) {
    if (!w.fine) {
      // senza ora di fine: dura fino all'inizio della prima attività che comincia dopo (in ordine di tempo, non editoriale)
      const succ = cronologico.find(x => x.inizio > w.inizio && x.a.fascia !== 'giornata');
      w.fine = succ ? succ.inizio : null;
    }
  }
  return list;
}

export function nextActivity(arch, today, nowHHMM) {
  const ctx = dayContext(arch, today);
  if (ctx.fase === 'dopo') return { stato: 'concluso', ctx };
  if (ctx.fase === 'prima') {
    const primo = hasStructuredActivities(arch) ? arch.giorni.map(g => activitiesForDay(arch, g.data)[0]).find(Boolean) || null : null;
    return { stato: 'anteprima', ctx, attivita: primo };
  }
  if (!dayUsesActivities(arch, today)) {
    // giornata senza attività strutturate: se c'è un programma testuale lo mostro, altrimenti è libera
    return str(ctx.giorno.programma) ? { stato: 'testo', ctx, giorno: ctx.giorno } : { stato: 'libera', ctx };
  }
  const w = activityWindows(arch, today);
  const conTempo = w.filter(x => x.inizio).sort((x, y) => x.inizio.localeCompare(y.inizio));
  const senzaTempo = w.filter(x => !x.inizio).map(x => x.a);
  if (!conTempo.length) return { stato: 'elenco', ctx, attivita: w.map(x => x.a) };
  // in corso: iniziata e non finita; tra più attività in corso vince quella iniziata più di recente,
  // e una "giornata" cede il posto a quelle più precise
  const inCorso = conTempo.filter(x => x.inizio <= nowHHMM && x.fine !== null && nowHHMM < x.fine);
  inCorso.sort((x, y) => (x.a.fascia === 'giornata') - (y.a.fascia === 'giornata') || y.inizio.localeCompare(x.inizio));
  const future = conTempo.filter(x => x.inizio > nowHHMM);
  if (inCorso.length) { const c = inCorso[0]; return { stato: 'adesso', ctx, attivita: c.a, finestra: c, seguente: future[0]?.a || null, senzaTempo }; }
  if (future.length) return { stato: 'prossima', ctx, attivita: future[0].a, finestra: future[0], seguente: future[1]?.a || null, senzaTempo };
  // nessuna attività in corso né futura: se l'ultima iniziata non ha una fine nota, la mostro senza dire che è in corso
  const ultima = [...conTempo].reverse().find(x => x.inizio <= nowHHMM && x.fine === null);
  if (ultima) return { stato: 'ultimo', ctx, attivita: ultima.a, finestra: ultima, senzaTempo };
  // attività senza orario ancora possibili: non dico che non ci sono altri impegni
  if (senzaTempo.length) return { stato: 'senza-orario', ctx, attivita: senzaTempo };
  return { stato: 'nessun-altro', ctx, totale: w.length };
}

export function linksFor(arch, tipo, id) {
  return (arch.collegamenti || []).filter(l => l.riferimento_tipo === tipo && l.riferimento_id === id && safeUrl(l.url));
}
// Comando "Controllo IP" dell'archivio, se c'è: tipo "controllo_ip" oppure etichetta "Controllo IP".
export function ipCheckLink(arch) {
  const g = (arch.collegamenti || []).filter(l => !l.riferimento_tipo && safeUrl(l.url));
  return g.find(l => l.tipo === 'controllo_ip') || g.find(l => /^controllo\s*ip$/i.test(l.etichetta)) || null;
}
export function genericLinks(arch) {
  return (arch.collegamenti || []).filter(l => !l.riferimento_tipo);
}

// Categoria di spesa suggerita dal tipo di attività (solo se la categoria esiste nell'archivio).
const CATEGORIA_DA_TIPO = { ristorante: 'Cibo', attrazione: 'Ingressi', escursione: 'Ingressi', evento: 'Ingressi', volo: 'Trasporti', treno: 'Trasporti', traghetto: 'Trasporti', trasferimento: 'Trasporti', hotel: 'Alloggio' };
export function categoryForActivity(a, categorie) {
  const c = a && CATEGORIA_DA_TIPO[a.tipo];
  return c && categorie.includes(c) ? c : null;
}
export function timeLabel(a) {
  if (a.ora_inizio) return a.ora_fine ? `${a.ora_inizio}–${a.ora_fine}` : a.ora_inizio;
  return a.fascia ? ETICHETTA_FASCIA[a.fascia] : '';
}


// ---------- avvio del viaggio e preparazione (schema 1.2) ----------
// Istante in cui comincia la modalità viaggio, con la regola di SCHEMA.md:
// 1) partenza_data_ora + partenza_fuso; 2) primo volo/treno/traghetto con orario; 3) mezzanotte del primo giorno nel fuso del viaggio.
export function tripStart(arch) {
  if (arch.partenza) return { ms: zonedToEpoch(arch.partenza.data, arch.partenza.ora, arch.partenza.fuso), fonte: 'partenza', ...arch.partenza };
  const tr = (arch.attivita || []).filter(a => ['volo', 'treno', 'traghetto'].includes(a.tipo) && a.ora_inizio).sort((x, y) => (x.data + x.ora_inizio).localeCompare(y.data + y.ora_inizio))[0];
  if (tr) return { ms: zonedToEpoch(tr.data, tr.ora_inizio, arch.fuso_orario), fonte: 'attivita', data: tr.data, ora: tr.ora_inizio, fuso: arch.fuso_orario, luogo: tr.localita };
  const d = arch.giorni[0].data;
  return { ms: zonedToEpoch(d, '00:00', arch.fuso_orario), fonte: 'primo-giorno', data: d, ora: '', fuso: arch.fuso_orario, luogo: '' };
}
// "Adesso" come istante. Con una data simulata uso quella data e l'ora reale nel fuso del viaggio.
export function nowMs(arch, simulated) {
  if (simulated && isValidDate(simulated)) return zonedToEpoch(simulated, nowTimeIn(arch.fuso_orario), arch.fuso_orario);
  return Date.now();
}
export function tripStarted(arch, simulated) { return nowMs(arch, simulated) >= tripStart(arch).ms; }
export function hasPreparation(arch) { return !!((arch.bagagli && arch.bagagli.length) || (arch.preparazione && arch.preparazione.length) || (arch.scadenze && arch.scadenze.length)); }
export function participantsWithCommon(arch) {
  const p = [...(arch.partecipanti || [])].sort((a, b) => (a.ordine ?? Infinity) - (b.ordine ?? Infinity));
  const out = p.map(x => ({ id: x.partecipante_id, nome: x.nome }));
  if ((arch.bagagli || []).some(b => b.partecipante_id === 'COMUNE') || (arch.preparazione || []).some(c => c.partecipante_id === 'COMUNE' || !c.partecipante_id)) out.push({ id: 'COMUNE', nome: 'Comune' });
  return out;
}
// stato = { voce_id/compito_id: { v: true|'fatto'|..., il: ISO } } del viaggio corrente
export function luggageProgress(arch, chi, spunte) {
  const l = (arch.bagagli || []).filter(b => b.partecipante_id === chi);
  const st = l.map(b => voceState(arch, b, spunte).stato);
  return { fatti: st.filter(x => x === 'pronta').length, parziali: st.filter(x => x === 'parziale').length, totale: l.length };
}

// ---------- bagagli in due viste (1.3) ----------
// Le spunte stanno tutte in preparazione_utente[viaggio].bagagli: chiave voce_id (vista per persona) oppure riga_id (vista per bagaglio).
// Stato di una riga = la spunta più recente fra la sua e quella della voce. Così spuntare la voce segna pronte tutte le sue righe,
// e una modifica successiva dentro un bagaglio cambia solo quella riga. Nessuna spunta esistente va convertita.
export function hasContainers(arch) { return (arch.contenitori || []).length > 0; }
export function rowsOf(arch, voceId) { return (arch.bagagli_ripartizione || []).filter(r => r.voce_id === voceId); }
export function rowTick(spunte, riga) {
  const r = spunte[riga.riga_id], v = spunte[riga.voce_id];
  if (r && v) return istante(v.il) > istante(r.il) ? v : r;
  return r || v || null;
}
export const rowReady = (spunte, riga) => rowTick(spunte, riga)?.v === true;
// Stato di una voce: 'pronta' | 'parziale' | 'da fare'. I pezzi non ancora assegnati a un contenitore seguono la spunta della voce.
export function voceState(arch, voce, spunte) {
  const righe = rowsOf(arch, voce.voce_id), tot = voce.quantita || 1;
  const propria = spunte[voce.voce_id]?.v === true;
  if (!righe.length) return { stato: propria ? 'pronta' : 'da fare', pezzi: tot, pezziPronti: propria ? tot : 0, daAssegnare: tot, righe: 0 };
  const assegnati = righe.reduce((n, r) => n + (r.quantita || 1), 0), resto = Math.max(0, tot - assegnati);
  const prontiRighe = righe.filter(r => rowReady(spunte, r));
  const pezziPronti = prontiRighe.reduce((n, r) => n + (r.quantita || 1), 0) + (propria ? resto : 0);
  const tutto = prontiRighe.length === righe.length && (resto === 0 || propria);
  return { stato: tutto ? 'pronta' : pezziPronti > 0 ? 'parziale' : 'da fare', pezzi: Math.max(tot, assegnati), pezziPronti, daAssegnare: resto, righe: righe.length };
}
export function containerProgress(arch, contenitoreId, spunte) {
  const l = (arch.bagagli_ripartizione || []).filter(r => r.contenitore_id === contenitoreId);
  return { fatti: l.filter(r => rowReady(spunte, r)).length, totale: l.length };
}
export function luggageTotals(arch, spunte) {
  const st = (arch.bagagli || []).map(b => voceState(arch, b, spunte).stato);
  return { fatti: st.filter(x => x === 'pronta').length, parziali: st.filter(x => x === 'parziale').length, totale: st.length };
}

// ---------- calendario (file .ics) ----------
// Un evento per scadenza, con identificativo stabile: reimportarlo aggiorna l'evento invece di duplicarlo.
// Gli orari sono istanti assoluti (UTC): il Calendario li mostra nel fuso del telefono, senza ambiguità.
const icsTesto = t => String(t || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsData = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
function icsPiega(riga) { const out = []; let r = riga; while (r.length > 60) { out.push(r.slice(0, 60)); r = ' ' + r.slice(60); } out.push(r); return out.join('\r\n'); }
// eventi: [{ uid, titolo, descrizione, inizioMs, durataMin, avvisi: [minuti prima] }]
export function buildICS(eventi, oraMs) {
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Altrove//Scadenze//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of eventi) {
    righe.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${icsData(oraMs)}`, `DTSTART:${icsData(e.inizioMs)}`, `DTEND:${icsData(e.inizioMs + (e.durataMin || 15) * 60000)}`,
      `SUMMARY:${icsTesto(e.titolo)}`);
    if (e.descrizione) righe.push(`DESCRIPTION:${icsTesto(e.descrizione)}`);
    for (const m of [...new Set(e.avvisi && e.avvisi.length ? e.avvisi : [0])]) righe.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTesto(e.titolo)}`, `TRIGGER:-PT${Math.max(0, Math.round(m))}M`, 'END:VALARM');
    righe.push('END:VEVENT');
  }
  righe.push('END:VCALENDAR');
  return righe.map(icsPiega).join('\r\n') + '\r\n';
}
export function deadlineEvent(arch, x, compiti, oraScelta) {
  const ora = x.ora || oraScelta || '09:00';
  const aperti = (compiti || []).map(c => '- ' + c.titolo);
  return {
    uid: `${arch.id_viaggio}.${x.scadenza_id}@altrove`, titolo: x.titolo, inizioMs: zonedToEpoch(x.data, ora, x.fuso), durataMin: 15, avvisi: x.avvisi_minuti || [],
    descrizione: [`${x.data} ${ora} (${x.fuso})${x.ora ? '' : ' · orario scelto da te: la scadenza non ha un orario'}`, x.natura === 'interno' ? 'Promemoria interno' : x.natura === 'ufficiale' ? 'Scadenza del fornitore' : '', x.fonte ? 'Fonte: ' + x.fonte : '', aperti.length ? 'Da fare:\n' + aperti.join('\n') : ''].filter(Boolean).join('\n'),
  };
}
export function taskState(c, stati) { return (stati[c.compito_id] && stati[c.compito_id].v) || c.stato_iniziale || 'da fare'; }
export function deadlineMs(x) { return zonedToEpoch(x.data, x.ora || '23:59', x.fuso); }
// Data (AAAA-MM-GG) di un istante in un fuso.
export function dateAt(ms, tz) { const p = partsIn(tz, new Date(ms)); return `${p.year}-${p.month}-${p.day}`; }
// Giorni di calendario alla partenza, contati nel fuso della partenza (0 = si parte oggi).
export function daysToDeparture(arch, simulated) {
  const st = tripStart(arch);
  return daysBetween(dateAt(nowMs(arch, simulated), st.fuso), st.data);
}
// Nome leggibile di un fuso: "Europe/Rome" -> "ora di Rome" (con qualche nome italiano noto).
const CITTA_FUSO = { 'Europe/Rome': 'ora italiana', 'Asia/Shanghai': 'ora della Cina', 'Asia/Hong_Kong': 'ora di Hong Kong', 'Asia/Macau': 'ora di Macao' };
export function tzLabel(tz) { return CITTA_FUSO[tz] || `ora di ${String(tz).split('/').pop().replace(/_/g, ' ')}`; }

// ---------- Famiglia (0.7.0): scambio fra i telefoni dei partecipanti ----------
// Pacchetto ridotto: solo i dati condivisi del viaggio (spese con le eliminazioni, spunte dei bagagli, stato delle cose da fare)
// e, se richiesto, l'archivio. Mai impostazioni, frasi personali o tassi manuali: restano individuali.
// L'unione è la stessa dei backup: voce per voce vince la modifica più recente.
export const VERSIONE_FAMIGLIA = 1;
export const TOLLERANZA_OROLOGIO_MS = 10 * 60 * 1000;
const RE_ID_FAM = /^[A-Za-z0-9._-]{1,80}$/;
const isoOk = v => !!isoUTC(v);

function normDevice(d) {
  if (!isObj(d)) return null;
  const o = { partecipante_id: RE_ID_FAM.test(str(d.partecipante_id)) ? str(d.partecipante_id) : '', dispositivo: str(d.dispositivo).slice(0, 60), creato_il: isoUTC(d.creato_il) };
  if (isoOk(d.ricevuto_il)) o.ricevuto_il = isoUTC(d.ricevuto_il);
  if (RE_ID_FAM.test(str(d.tramite))) o.tramite = str(d.tramite); // saputo da un altro telefono, non ricevuto direttamente
  return o;
}

// Stato locale della sezione Famiglia: { id_viaggio: { dispositivi: { device_id: { partecipante_id, dispositivo, creato_il, ricevuto_il? } }, inviato_il, in_attesa } }
export function normalizeFamilyState(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [trip, t] of Object.entries(raw)) {
    if (!RE_ID_FAM.test(trip) || !isObj(t)) continue;
    const o = { dispositivi: {}, inviato_il: isoUTC(t.inviato_il), in_attesa: Number.isInteger(t.in_attesa) && t.in_attesa > 0 ? t.in_attesa : 0, da_inoltrare: t.da_inoltrare === true };
    for (const [id, d] of Object.entries(isObj(t.dispositivi) ? t.dispositivi : {})) { const n = RE_ID_FAM.test(id) ? normDevice(d) : null; if (n) o.dispositivi[id] = n; }
    out[trip] = o;
  }
  return out;
}

export function buildFamilyPackage({ arch, spese, prep, settings, famiglia, ora, versioneApp, conArchivio }) {
  const trip = arch.id_viaggio;
  const valide = separaSenzaData((spese || []).filter(s => s.id_viaggio === trip), { [trip]: (prep || {})[trip] || {} });
  const visti = {};
  for (const [id, d] of Object.entries(famiglia?.[trip]?.dispositivi || {})) if (id !== settings.device_id && d.creato_il) visti[id] = { partecipante_id: d.partecipante_id, dispositivo: d.dispositivo, creato_il: d.creato_il };
  const p = {
    tipo: 'famiglia', app: 'travel-assistant', versione_famiglia: VERSIONE_FAMIGLIA, versione_app: versioneApp || '', creato_il: ora, id_viaggio: trip,
    mittente: { device_id: settings.device_id, partecipante_id: settings.partecipante_id || '', dispositivo: settings.dispositivo || '' },
    visti,
    spese: valide.spese,
    preparazione_utente: { [trip]: { bagagli: {}, compiti: {}, ...(valide.prep[trip] || {}) } },
  };
  if (valide.n) Object.defineProperty(p, 'escluse', { value: valide.n, enumerable: false }); // non finisce nel file: serve solo per avvisare chi condivide
  if (conArchivio) p.archivio = arch;
  return p;
}

// opzioni: idViaggio (viaggio presente sul telefono, '' se nessuno), ora (ISO), deviceId (questo telefono)
export function validateFamilyPackage(raw, { idViaggio = '', ora, deviceId = '', partecipanti = null } = {}) {
  const errori = [], avvisi = [];
  if (!isObj(raw) || raw.tipo !== 'famiglia' || raw.app !== 'travel-assistant') {
    return { ok: false, errori: [isObj(raw) && raw.tipo === 'backup' ? 'Questo file è un backup, non un pacchetto della famiglia: usa "Ripristina da backup" in Archivio e backup.' : 'Il file non è un pacchetto della famiglia di questa app.'] };
  }
  if (raw.versione_famiglia !== VERSIONE_FAMIGLIA) return { ok: false, errori: [`Versione del pacchetto "${raw.versione_famiglia}" non supportata: aggiorna l'app su tutti i telefoni.`] };
  const trip = str(raw.id_viaggio);
  if (!RE_ID_FAM.test(trip)) return { ok: false, errori: ['Il pacchetto non indica il viaggio.'] };
  if (!isoOk(raw.creato_il)) return { ok: false, errori: [senzaFuso(raw.creato_il) ? `La data del pacchetto ${erroreData(raw.creato_il)}.` : 'Il pacchetto non ha una data valida.'] };
  if (!isObj(raw.mittente) || !RE_ID_FAM.test(str(raw.mittente.device_id))) return { ok: false, errori: ['Il pacchetto non indica il telefono che lo ha creato.'] };
  if (!Array.isArray(raw.spese) || raw.spese.length > 20000) return { ok: false, errori: ['Elenco delle spese mancante o non valido.'] };
  const mittente = { device_id: str(raw.mittente.device_id), ...normDevice({ ...raw.mittente, creato_il: raw.creato_il }) };

  let archivio = null;
  if (raw.archivio !== undefined && raw.archivio !== null) {
    const v = validateArchive(raw.archivio);
    if (!v.ok) errori.push('Archivio contenuto nel pacchetto non valido: ' + v.errori.join(' '));
    else if (v.archivio.id_viaggio !== trip) errori.push('L\'archivio contenuto nel pacchetto è di un altro viaggio.');
    else archivio = v.archivio;
  }
  if (idViaggio && idViaggio !== trip) errori.push('Il pacchetto è di un altro viaggio: non viene unito.');
  if (!idViaggio && !archivio) errori.push('Su questo telefono non c\'è ancora il viaggio e il pacchetto non contiene l\'archivio: chiedi a chi lo invia di includere l\'archivio.');

  const spese = raw.spese.map((s, i) => normalizeSpesa(s, i, errori)).filter(Boolean);
  const ids = new Set();
  for (const s of spese) { if (ids.has(s.id)) errori.push(`Spesa ${s.id}: presente due volte.`); ids.add(s.id); if (s.id_viaggio !== trip) errori.push(`Spesa ${s.id}: appartiene a un altro viaggio.`); }
  const prepTutti = normalizePrepUser(raw.preparazione_utente, errori);
  const preparazione_utente = prepTutti[trip] ? { [trip]: prepTutti[trip] } : {};

  const visti = {};
  for (const [id, d] of Object.entries(isObj(raw.visti) ? raw.visti : {})) { const n = RE_ID_FAM.test(id) ? normDevice(d) : null; if (n && n.creato_il) visti[id] = { partecipante_id: n.partecipante_id, dispositivo: n.dispositivo, creato_il: n.creato_il }; }

  // L'identità è dichiarata, non autenticata: almeno deve essere un partecipante di questo viaggio, altrimenti resta solo il nome del telefono.
  const noti = archivio ? (archivio.partecipanti || []).map(x => x.partecipante_id) : partecipanti;
  if (Array.isArray(noti) && noti.length) {
    const ok = new Set(noti);
    if (mittente.partecipante_id && !ok.has(mittente.partecipante_id)) { mittente.partecipante_id = ''; avvisi.push('Il pacchetto indica una persona che non è fra i partecipanti di questo viaggio: viene mostrato solo il nome del telefono.'); }
    for (const d of Object.values(visti)) if (d.partecipante_id && !ok.has(d.partecipante_id)) d.partecipante_id = '';
  }

  // Orologi: "vince la più recente" funziona solo se le date sono credibili. Una data nel futuro vincerebbe sempre.
  const adesso = msIstante(ora);
  let max = msIstante(raw.creato_il);
  for (const s of spese) max = Math.max(max, msIstante(s.modificata_il) || 0);
  for (const sez of ['bagagli', 'compiti']) for (const r of Object.values(preparazione_utente[trip]?.[sez] || {})) max = Math.max(max, msIstante(r.il) || 0);
  const avanti = max - adesso;
  if (Number.isFinite(adesso) && avanti > TOLLERANZA_OROLOGIO_MS) {
    const min = Math.round(avanti / 60000);
    errori.push(`Il pacchetto contiene modifiche con una data nel futuro (circa ${min >= 120 ? Math.round(min / 60) + ' ore' : min + ' minuti'} avanti rispetto a questo telefono). Uno dei due telefoni ha l'orologio sbagliato: attivate data e ora automatiche in Impostazioni di iOS e rifate lo scambio. Nessun dato è stato modificato.`);
  }
  if (deviceId && mittente.device_id === deviceId) avvisi.push('Questo pacchetto è stato creato da questo stesso telefono: unirlo non cambia nulla.');
  return { ok: errori.length === 0, errori, avvisi, id_viaggio: trip, creato_il: isoUTC(raw.creato_il), mittente, visti, spese, preparazione_utente, archivio };
}

// Dati già salvati sul telefono con una data di modifica mancante o non valida (arrivati da file accettati da versioni precedenti).
// Non si cancellano e non si inventa un fuso: nel backup vanno in una sezione a parte, così il resto del file resta valido;
// nel pacchetto della famiglia non entrano. Tornano normali appena la voce viene modificata di nuovo sul telefono.
export function separaSenzaData(spese, prep) {
  const buone = [], senza = { spese: [], preparazione_utente: {} }; let n = 0;
  for (const s of spese || []) if (isoUTC(s?.modificata_il)) buone.push(s); else { senza.spese.push(s); n++; }
  const ok = {};
  for (const [trip, t] of Object.entries(isObj(prep) ? prep : {})) {
    if (!isObj(t)) { ok[trip] = t; continue; }
    ok[trip] = { ...t, bagagli: {}, compiti: {} };
    for (const sez of ['bagagli', 'compiti']) for (const [id, r] of Object.entries(isObj(t[sez]) ? t[sez] : {})) {
      if (isoUTC(r?.il)) ok[trip][sez][id] = r;
      else { const q = senza.preparazione_utente[trip] = senza.preparazione_utente[trip] || { bagagli: {}, compiti: {} }; q[sez][id] = r; n++; }
    }
  }
  return { spese: buone, prep: ok, senza, n };
}

// Che cosa cambierebbe unendo il pacchetto: serve per l'anteprima prima della conferma. Non modifica nulla.
export function familyDiff(spese, prep, pack) {
  const mie = new Map((spese || []).map(s => [s.id, s]));
  const d = { speseNuove: 0, speseAggiornate: 0, speseEliminate: 0, eliminazioniNote: 0, spunte: 0, compiti: 0 };
  for (const s of pack.spese) {
    const cur = mie.get(s.id);
    if (!cur) { if (s.eliminata) d.eliminazioniNote++; else d.speseNuove++; } // anche l'eliminazione di una spesa mai vista è un dato nuovo: va tenuta e inoltrata
    else if (spesaVince(s, cur)) { if (s.eliminata && !cur.eliminata) d.speseEliminate++; else if (!s.eliminata || !cur.eliminata) d.speseAggiornate++; }
  }
  const trip = pack.id_viaggio, cur = (prep || {})[trip] || {}, inc = pack.preparazione_utente[trip] || {};
  for (const [sez, k] of [['bagagli', 'spunte'], ['compiti', 'compiti']]) for (const [id, r] of Object.entries(inc[sez] || {})) {
    const c = (cur[sez] || {})[id];
    if (voceVince(r, c) && (c ? c.v : (sez === 'bagagli' ? false : 'da fare')) !== r.v) d[k]++;
  }
  d.totale = d.speseNuove + d.speseAggiornate + d.speseEliminate + d.eliminazioniNote + d.spunte + d.compiti;
  return d;
}

// Stato Famiglia dopo aver ricevuto un pacchetto: ricorda quando è arrivato l'ultimo aggiornamento di ogni telefono (anche indiretto).
export function familyAfterReceive(stato, pack, ora, deviceId, novita = false) {
  const out = normalizeFamilyState(stato);
  const t = out[pack.id_viaggio] = out[pack.id_viaggio] || { dispositivi: {}, inviato_il: '', in_attesa: 0, da_inoltrare: false };
  const metti = (id, d, diretto) => {
    if (id === deviceId) return;
    const cur = t.dispositivi[id];
    // un pacchetto ricevuto direttamente vale più della stessa notizia riferita: a parità di istante toglie "tramite"
    if (!cur || istante(d.creato_il) > istante(cur.creato_il) || (diretto && cur.tramite && istante(d.creato_il) === istante(cur.creato_il))) {
      const n = { partecipante_id: d.partecipante_id || cur?.partecipante_id || '', dispositivo: d.dispositivo || cur?.dispositivo || '', creato_il: d.creato_il };
      if (diretto) n.ricevuto_il = ora; else { n.tramite = pack.mittente.device_id; if (cur?.ricevuto_il) n.ricevuto_il = cur.ricevuto_il; }
      t.dispositivi[id] = n;
    } else if (diretto) cur.ricevuto_il = ora;
  };
  if (novita) t.da_inoltrare = true; // questo telefono ora ha dati che gli altri possono non avere
  metti(pack.mittente.device_id, pack.mittente, true);
  for (const [id, d] of Object.entries(pack.visti || {})) metti(id, d, false);
  return out;
}

// Ultimo aggiornamento ricevuto per partecipante: il più recente fra i suoi telefoni.
export function familyLastByParticipant(stato, trip) {
  const out = {};
  for (const d of Object.values(stato?.[trip]?.dispositivi || {})) {
    const k = d.partecipante_id || '';
    if (!out[k] || istante(d.creato_il) > istante(out[k].creato_il)) out[k] = d;
  }
  return out;
}

// ---------- protocolli nella schermata Emergenze (0.9.2) ----------
// Un contatto il cui tipo comincia con "Protocollo" è un insieme di istruzioni operative, non un recapito:
// va in testa alla schermata, senza comparire fra i contatti ordinari. Nessun identificativo è scritto nel codice.
export function isProtocol(c) { return /^\s*protocoll/i.test((c && c.tipo) || ''); }
// generali: zona vuota o che non è una tappa del viaggio (es. "Tutte le tappe"), sempre per primi;
// locali: zona uguale a quella di oggi; altrove: protocolli di altre tappe; ordinari: tutti gli altri contatti.
export function splitContacts(arch, zonaOggi) {
  const tappe = new Set((arch.giorni || []).map(g => g.zona_destinazione).filter(Boolean));
  const out = { generali: [], locali: [], altrove: [], ordinari: [] };
  for (const c of arch.contatti || []) {
    if (!isProtocol(c)) out.ordinari.push(c);
    else if (!c.zona || !tappe.has(c.zona)) out.generali.push(c);
    else if (c.zona === zonaOggi) out.locali.push(c);
    else out.altrove.push(c);
  }
  return out;
}
// Divide il testo di un protocollo in blocchi leggibili: { tipo: 'titolo'|'passo'|'testo', etichetta?, testo }.
// Riconosce i passi numerati "1) …" e le intestazioni in maiuscolo seguite da due punti ("SE CI PERDIAMO: …").
export function protocolBlocks(note) {
  const righe = String(note || '')
    .replace(/([.!?;:])\s+(?=[A-ZÀ-Ý][A-ZÀ-Ý' ]{3,}:)/g, '$1\n')
    .replace(/\s+(?=\d{1,2}\)\s)/g, '\n')
    .split(/\n+/).map(r => r.trim()).filter(Boolean);
  const out = [];
  for (const r of righe) {
    let m = r.match(/^(\d{1,2})\)\s+([\s\S]+)$/);
    if (m) { out.push({ tipo: 'passo', etichetta: m[1], testo: m[2] }); continue; }
    m = r.match(/^([A-ZÀ-Ý][A-ZÀ-Ý' ]{3,}):\s*([\s\S]*)$/);
    if (m) { out.push({ tipo: 'titolo', testo: m[1] }); if (m[2]) out.push({ tipo: 'testo', testo: m[2].charAt(0).toUpperCase() + m[2].slice(1) }); continue; }
    out.push({ tipo: 'testo', testo: r });
  }
  // un periodo per riga: le istruzioni senza numeri non restano un blocco unico
  return out.flatMap(b => b.tipo !== 'testo' ? [b] : b.testo.replace(/([.!?])\s+(?=[A-ZÀ-Ý])/g, '$1\n').split('\n').map(t => ({ tipo: 'testo', testo: t })));
}
// Frasi dell'archivio citate per identificativo nel testo (es. "frase P35"): diventano pulsanti nel protocollo.
export function phrasesCited(arch, testo) {
  const t = String(testo || '');
  return (arch.frasi || []).filter(f => f.frase_id && new RegExp('(^|[^A-Za-z0-9_])' + String(f.frase_id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_])').test(t));
}

// ---------- 1.4: guide del giorno ----------
export function guideOf(arch, id) { return id ? (arch.guide || []).find(g => g.guida_id === id) || null : null; }
export function mediaOf(arch, id) { return id ? (arch.media || []).find(m => m.media_id === id) || null : null; }
// Sezioni di una guida, nell'ordine dei dati: "ordine" se presente, poi ordine di comparsa. Le sezioni vuote non compaiono.
export function guideSections(arch, guidaId) {
  return (arch.guide_sezioni || []).map((z, i) => ({ z, i })).filter(x => x.z.guida_id === guidaId && (x.z.testo || (x.z.media || []).length))
    .sort((x, y) => ((x.z.ordine ?? Infinity) - (y.z.ordine ?? Infinity)) || (x.i - y.i)).map(x => x.z);
}
// 1.5: piatti di una scheda gastronomica, divisi per ruolo. L'ordine consigliato non si mescola mai con alternative e catalogo.
export function guideDishes(arch, guidaId) {
  const suoi = (arch.piatti || []).map((d, i) => ({ d, i })).filter(x => x.d.guida_id === guidaId)
    .sort((x, y) => ((x.d.ordine ?? Infinity) - (y.d.ordine ?? Infinity)) || (x.i - y.i)).map(x => x.d);
  return { ordine: suoi.filter(d => d.ruolo === 'ordine'), alternative: suoi.filter(d => d.ruolo === 'alternativa'), catalogo: suoi.filter(d => d.ruolo === 'catalogo') };
}
export const isGastro = g => !!g && g.formato === 'gastronomica';
// Simbolo breve per i prezzi dei piatti; valuta non prevista: il codice.
const SIMBOLI = { CNY: '¥', EUR: '€', HKD: 'HK$', MOP: 'MOP$', USD: '$' };
export function fmtPrezzo(v, cur) {
  if (!Number.isFinite(v)) return '';
  const n = new Intl.NumberFormat('it-IT', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).format(v);
  return SIMBOLI[cur] ? SIMBOLI[cur] + n : `${n} ${cur}`;
}
// Tutti i media che l'archivio cita (card, guide, sezioni): sono quelli che il pacchetto immagini deve fornire.
export function mediaRequired(arch) {
  const usati = new Set();
  (arch.attivita || []).forEach(a => a.immagine && usati.add(a.immagine));
  (arch.guide || []).forEach(g => { g.immagine && usati.add(g.immagine); g.voucher_immagine && usati.add(g.voucher_immagine); });
  (arch.piatti || []).forEach(d => d.immagine && usati.add(d.immagine));
  (arch.guide_sezioni || []).forEach(z => { (z.media || []).forEach(id => usati.add(id)); imagesCited(z.testo).forEach(id => usati.add(id)); });
  (arch.documenti || []).forEach(d => (d.pagine || []).forEach(id => usati.add(id)));
  return (arch.media || []).filter(m => usati.has(m.media_id));
}
// 1.6: un documento si apre senza rete solo se ha pagine (immagini nel pacchetto); altrimenti online tramite un collegamento
// di riferimento_tipo "documento" o il link Drive; senza né l'uno né l'altro non è apribile da qui.
export function documentOf(arch, id) { return id ? (arch.documenti || []).find(d => d.documento_id === id) || null : null; }
export function documentAccess(arch, d) {
  const l = linksFor(arch, 'documento', d.documento_id)[0] || null;
  const online = l ? { url: l.url, etichetta: l.etichetta, richiede_rete: l.richiede_rete, tipo: l.tipo } : (safeUrl(d.url_drive) ? { url: d.url_drive, etichetta: 'Originale online', richiede_rete: true, tipo: 'documento' } : null);
  return { offline: (d.pagine || []).length > 0, link: l, online };
}
const RE_BIGLIETTO = /bigliett|voucher|ticket|imbarco|boarding/i;
// Risorse di un'attività raggruppate per azione rapida. Un documento con pagine è una risorsa offline ({ documento }),
// uno con un collegamento è un link; chi non ha né l'uno né l'altro resta solo come indicazione.
const TIPI_BIGLIETTO = ['biglietto', 'voucher', 'checkin'];
export function documentResources(arch, ids) {
  const docs = (ids || []).map(id => documentOf(arch, id)).filter(Boolean).map(d => ({ d, ...documentAccess(arch, d) }));
  // 0.13.0: la validità dichiarata prevale sul titolo: un "titolo" è sempre un biglietto, una "copia" è una conferma di consultazione
  // (va fra i Documenti, non fra i Biglietti). Fra i biglietti i titoli validi vengono prima.
  const comeBiglietto = x => x.d.validita === 'titolo' || (x.d.validita !== 'copia' && ((x.link && TIPI_BIGLIETTO.includes(x.link.tipo)) || RE_BIGLIETTO.test(`${x.d.tipo} ${x.d.titolo}`)));
  const risorsa = x => x.offline ? { documento: x.d.documento_id, etichetta: x.d.titolo || x.d.documento_id, tipo: 'documento', validita: x.d.validita }
    : { ...x.online, etichetta: x.d.titolo || x.online.etichetta, documento_online: x.d.documento_id, validita: x.d.validita };
  const apribili = docs.filter(x => x.offline || x.online);
  const primaITitoli = (x, y) => (y.d.validita === 'titolo') - (x.d.validita === 'titolo');
  return {
    biglietti: apribili.filter(comeBiglietto).sort(primaITitoli).map(risorsa),
    documenti: apribili.filter(x => !comeBiglietto(x)).map(risorsa),
    nonApribili: docs.filter(x => !x.offline && !x.online).map(x => x.d),
  };
}
export function activityActions(arch, a) {
  const g = guideOf(arch, a.guida_id);
  const extra = (a.guide_extra || []).map(id => guideOf(arch, id)).filter(Boolean);
  const la = linksFor(arch, 'attivita', a.attivita_id), lg = g ? linksFor(arch, 'guida', g.guida_id) : [];
  const tutti = [...la, ...lg.filter(l => !la.some(x => x.url === l.url))];
  const docs = documentResources(arch, a.documenti);
  const mappeStatiche = g ? guideSections(arch, g.guida_id).filter(z => z.tipo === 'mappa').flatMap(z => z.media) : [];
  return {
    guida: g, guideExtra: extra,
    mappe: tutti.filter(l => l.tipo === 'mappa'), mappeStatiche,
    biglietti: [...docs.biglietti, ...tutti.filter(l => TIPI_BIGLIETTO.includes(l.tipo))],
    documenti: [...docs.documenti, ...tutti.filter(l => l.tipo === 'documento')],
    nonApribili: docs.nonApribili,
    siti: tutti.filter(l => l.tipo === 'sito'),
    altri: tutti.filter(l => !['mappa', 'sito', 'documento', ...TIPI_BIGLIETTO].includes(l.tipo)),
    tutti: tutti.map(l => l.url),
    indirizzo: a.indirizzo_locale || a.indirizzo || (g && (g.indirizzo_locale || g.indirizzo)) || '',
    frasi: phrasesFor(arch, a.frasi, a.frasi && a.frasi.length ? '' : [a.descrizione, a.indicazioni, a.info_pratiche, a.avvertenze].join('\n')),
    compiti: tasksFor(arch, a.compiti),
  };
}
// Frasi per identificativo; in mancanza, quelle citate nel testo (transizione dagli archivi che scrivono "frase P37").
export function phrasesFor(arch, ids, testoFallback = '') {
  const l = (ids || []).map(id => (arch.frasi || []).find(f => f.frase_id === id)).filter(Boolean);
  return l.length || !testoFallback ? l : phrasesCited(arch, testoFallback);
}
export function tasksFor(arch, ids) { return (ids || []).map(id => (arch.preparazione || []).find(c => c.compito_id === id)).filter(Boolean); }
// Etichetta del pulsante che apre una guida: quella scritta nell'archivio, altrimenti una generica per formato.
export function guideAccessLabel(g) { return (g && g.etichetta_accesso) || (isGastro(g) ? 'Il nostro menu' : 'Scopri il luogo'); }
// Riga del servizio di un trasporto: "CA974 · Venezia VCE → Pechino PEK · parte 21:15 · da verificare". Vuota se non c'è nulla.
export function serviceLine(a) {
  const tratta = a.luogo_partenza || a.luogo_arrivo ? [a.luogo_partenza, a.luogo_arrivo].filter(Boolean).join(' → ') : '';
  const etichetta = serviceTimeLabel(a);
  // 0.13.0: "da verificare" senza orario (es. l'orario del buffet non ancora noto) produce comunque la riga, senza inventare l'ora.
  const senzaOra = !a.ora_servizio && a.ora_servizio_stato === 'da verificare';
  const parti = [a.servizio, tratta, a.ora_servizio ? `${etichetta.toLowerCase()} ${a.ora_servizio}` : senzaOra ? `${etichetta.toLowerCase()} da verificare` : ''].filter(Boolean);
  if (!parti.length) return null;
  const t = serviceWindow(a);
  return { testo: parti.join(' · '), servizio: a.servizio || '', tratta, ora: a.ora_servizio || '', etichetta, fine: t.fine, durata: t.durata, daVerificare: senzaOra || (!!a.ora_servizio && a.ora_servizio_stato !== 'verificata') };
}
// 0.13.0: che cosa è l'orario del servizio, secondo la natura dell'attività: partenza di un mezzo, inizio di un tour, orario del locale…
export function serviceTimeLabel(a) {
  const t = String(a.titolo || '').toLowerCase(), tipo = a.tipo || '';
  if (['volo', 'treno', 'traghetto', 'trasferimento'].includes(tipo)) return 'Partenza';
  if (tipo === 'ristorante') return /colazion|buffet|breakfast/.test(t) ? 'Orario del buffet' : 'Orario del locale';
  if (['escursione', 'evento'].includes(tipo)) return 'Inizio';
  if (tipo === 'attrazione') return /prenot|fascia|ingresso|visita/.test(t) ? 'Ingresso' : 'Apertura';
  if (tipo === 'hotel') return /check[\s-]?out/.test(t) ? 'Check-out entro' : 'Check-in dalle';
  return 'Orario';
}
// Minuti fra due orari HH:MM (notte compresa); null se non calcolabili.
export function minutesBetween(a, b) {
  if (!RE_ORA.test(a || '') || !RE_ORA.test(b || '')) return null;
  const m = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
  let d = m(b) - m(a); if (d < 0) d += 24 * 60;
  return d;
}
export function fmtDurata(min) { if (!Number.isFinite(min) || min <= 0) return ''; const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`; }
// 0.13.0: quando l'orario del servizio è diverso da quello della card, la fine della finestra (ora_fine) appartiene al servizio:
// "10:15 ritrovo" e "tour 10:30–13:00", non "10:15–13:00". La durata è quella del servizio.
export function serviceWindow(a) {
  const distinto = !!a.ora_servizio && !!a.ora_inizio && a.ora_servizio !== a.ora_inizio;
  let fine = a.ora_servizio && a.ora_fine && a.ora_fine !== a.ora_servizio ? a.ora_fine : '';
  // Se la finestra della card finisce prima che il servizio cominci (l'attesa in stazione 10:00–10:50 di un treno delle 11:00),
  // la fine non è del servizio: niente arrivo né durata. Solo un mezzo può arrivare "il giorno dopo" (volo notturno).
  const notte = ['volo', 'treno', 'traghetto', 'bus', 'trasferimento'].includes(a.tipo || '');
  if (fine && !notte && fine < a.ora_servizio) fine = '';
  return { distinto, fine, durata: fine ? fmtDurata(minutesBetween(a.ora_servizio, fine)) : '' };
}
// Orario principale della card: con un servizio distinto resta solo l'inizio (ritrovo, check-in), altrimenti la finestra intera.
export function cardTimeLabel(a) { return serviceWindow(a).distinto ? a.ora_inizio : timeLabel(a); }
// 0.13.0, Tassista: solo la destinazione finale. Nome e indirizzo in lingua locale; come traduzione discreta il luogo d'arrivo
// (ultimo tratto se il testo descrive un percorso "A → B"), poi la località, poi il titolo. Mai il percorso intero.
// Eccezione: un mezzo di linea (volo, treno, traghetto, bus) con il percorso nel nome locale ("珠海站 → 广州南站"). Il taxi porta
// alla stazione di PARTENZA e l'indirizzo del foglio è il suo: vale il primo tratto e la traduzione è il luogo di partenza,
// così nome, indirizzo e traduzione indicano lo stesso posto.
export function taxiDestination(a) {
  const tratti = t => String(t || '').split(/\s*(?:→|->|—>)\s*/).filter(Boolean);
  const partenza = ['volo', 'treno', 'traghetto', 'bus'].includes(a.tipo || '') && tratti(a.nome_locale).length > 1;
  const tratto = t => { const v = tratti(t); return (partenza ? v[0] : v[v.length - 1]) || ''; };
  const latino = tratto(partenza ? a.luogo_partenza : a.luogo_arrivo) || tratto(a.localita) || tratto(a.titolo);
  return { nome: tratto(a.nome_locale), indirizzo: tratto(a.indirizzo_locale), latino, stato: a.stato_indirizzo || '', verificato: addressVerified(a) };
}
// 1.6: quando c'è l'orario di partenza del servizio e l'orario principale della card è diverso, l'etichetta dice che cosa è
// quell'orario. Prima il titolo dell'attività (check-in, imbarco, ritrovo, stazione, aeroporto, porto), poi il tipo.
export function mainTimeLabel(a) {
  if (!a.ora_servizio || !a.ora_inizio || a.ora_servizio === a.ora_inizio) return '';
  const t = String(a.titolo || '').toLowerCase();
  if (/check[\s-]?in/.test(t)) return 'Check-in';
  if (/imbarco|boarding|gate/.test(t)) return 'Imbarco';
  if (/ritrovo|appuntamento|meeting|incontro/.test(t)) return 'Ritrovo';
  if (['trasferimento', 'taxi'].includes(a.tipo)) return 'Trasferimento';
  if (/stazione/.test(t)) return 'In stazione';
  if (/aeroporto|airport/.test(t)) return 'In aeroporto';
  if (/porto|terminal|molo/.test(t)) return 'Al terminal';
  if (a.tipo === 'volo') return 'Check-in';
  if (['treno', 'traghetto', 'bus', 'trasporto'].includes(a.tipo)) return 'Convocazione';
  if (['escursione', 'tour', 'visita'].includes(a.tipo)) return 'Ritrovo';
  return 'Appuntamento';
}
// 1.6: il blocco prenotazione dell'hotel è strutturato se almeno una colonna nuova è compilata; allora la prosa non si mostra.
const CAMPI_PRENOTAZIONE_HOTEL = ['check_in_ora', 'check_out_ora', 'camera', 'colazione', 'extra', 'pagamento', 'prenotazione_numero', 'conferma_numero', 'servizi_inclusi', 'richieste', 'cancellazione'];
export function hotelBookingStructured(h) { return CAMPI_PRENOTAZIONE_HOTEL.some(k => str(h[k])) || (h.frasi || []).length > 0; }

// ---------- 1.6: marcatori di testo ----------
// Riga per riga, senza HTML: "## " sottotitolo, "- " voce di elenco, "1) " passo numerato, "> testo | traduzione" campo da copiare,
// "Etichetta = ON/OFF" interruttore e "Etichetta = valore" riga di valore (solo tipo impostazioni),
// "nome | cinese | codice | posizione | descrizione" (solo tipo elenco, asterisco iniziale = voce prioritaria), **grassetto** dentro il testo.
// Ritorna blocchi { tipo, ... }; il grassetto è un elenco di segmenti { t, b } già pronti per l'interfaccia (che fa l'escape).
export function inlineSegments(testo) {
  const out = []; const t = String(testo || '');
  const re = /\*\*([^*]+?)\*\*/g; let i = 0, m;
  while ((m = re.exec(t))) { if (m.index > i) out.push({ t: t.slice(i, m.index), b: false }); out.push({ t: m[1], b: true }); i = m.index + m[0].length; }
  if (i < t.length) out.push({ t: t.slice(i), b: false });
  return out;
}
const RE_PASSO = /^(\d{1,2})[).]\s+(.+)$/, RE_TITOLO = /^##\s+(.+)$/, RE_VOCE = /^[-•]\s+(.+)$/, RE_COPIA = /^>\s*(.+)$/, RE_IMPOST = /^(.+?)\s*=\s*(.+)$/;
// 0.13.0: "[M123]" su una riga da sola = l'immagine M123 va qui (dentro un passo resta sotto quel passo). Solo nelle sezioni di guida.
const RE_IMMAGINE = /^\[([A-Za-z0-9][A-Za-z0-9._-]{0,63})\]$/;
// Media della sezione che non sono già collocati nel testo con "[M123]": sono quelli da mostrare in coda.
export function mediaOutsideText(z) { const c = imagesCited(z.testo); return (z.media || []).filter(id => !c.includes(id)); }
export function imagesCited(testo) { return String(testo || '').split('\n').map(r => RE_IMMAGINE.exec(r.trim())).filter(Boolean).map(m => m[1]); }
export function markupBlocks(testo, tipo = '', { base = ['titolo', 'voce', 'grassetto'] } = {}) {
  const righe = String(testo || '').split('\n').map(r => r.trim()).filter(Boolean);
  const out = [];
  const ultimo = () => out[out.length - 1];
  const tutto = base === 'tutto';
  for (const r of righe) {
    let m;
    if ((m = RE_TITOLO.exec(r)) && (tutto || base.includes('titolo'))) { out.push({ tipo: 'titolo', testo: m[1] }); continue; }
    if ((m = RE_IMMAGINE.exec(r)) && (tutto || base.includes('immagine'))) {
      const b = { tipo: 'immagine', media: m[1] };
      const u = ultimo(); if (u && u.tipo === 'passo') u.figli.push(b); else out.push(b);
      continue;
    }
    if (tipo === 'elenco' && r.includes('|')) {
      const campi = r.replace(/^\*\s*/, '').split('|').map(x => x.trim());
      out.push({ tipo: 'riga', priorita: r.startsWith('*'), nome: campi[0] || '', cinese: campi[1] || '', codice: campi[2] || '', posizione: campi[3] || '', descrizione: campi.slice(4).filter(Boolean).join(' · ') });
      continue;
    }
    if ((m = RE_COPIA.exec(r)) && (tutto || base.includes('copia'))) {
      const [v, ...tr] = m[1].split('|').map(x => x.trim());
      const b = { tipo: 'copia', testo: v, traduzione: tr.filter(Boolean).join(' | ') };
      const u = ultimo(); if (u && u.tipo === 'passo') u.figli.push(b); else out.push(b);
      continue;
    }
    if ((m = RE_PASSO.exec(r)) && (tutto || base.includes('passo'))) { out.push({ tipo: 'passo', numero: m[1], testo: m[2], figli: [] }); continue; }
    if ((m = RE_VOCE.exec(r)) && (tutto || base.includes('voce'))) {
      const u = ultimo();
      if (u && u.tipo === 'passo') { u.figli.push({ tipo: 'voce', testo: m[1] }); continue; }
      if (u && u.tipo === 'elenco') u.voci.push(m[1]); else out.push({ tipo: 'elenco', voci: [m[1]] });
      continue;
    }
    if (tipo === 'impostazioni' && (m = RE_IMPOST.exec(r))) {
      const v = m[2].trim(), on = /^(on|acceso|attiv[oa]|sì|si)$/i.test(v), off = /^(off|spento|disattiv[oa]|no)$/i.test(v);
      out.push(on || off ? { tipo: 'interruttore', etichetta: m[1].trim(), acceso: on } : { tipo: 'valore', etichetta: m[1].trim(), valore: v });
      continue;
    }
    // 0.13.0: una riga di testo semplice subito dopo un passo (o dentro di esso) appartiene a quel passo, come un capoverso.
    { const u = ultimo(); if (u && u.tipo === 'passo') { u.figli.push({ tipo: 'testo', testo: r }); continue; } }
    out.push({ tipo: 'testo', testo: r });
  }
  return out;
}
// Vero se il testo usa almeno un marcatore: altrimenti chi disegna può tenere la resa precedente (elenco automatico delle righe brevi).
export function hasMarkup(testo, tipo = '') {
  const t = String(testo || '');
  return /(^|\n)\s*(##\s|-\s|•\s|\d{1,2}\)\s|>\s|\[[A-Za-z0-9][A-Za-z0-9._-]*\]\s*(\n|$))/.test(t) || /\*\*[^*]+\*\*/.test(t) || (tipo === 'elenco' && t.includes('|')) || (tipo === 'impostazioni' && /=\s*\S/.test(t));
}

// ---------- 1.4: pacchetto immagini ----------
// File a parte, creato da tools/pacchetto-immagini.mjs. Non passa dal servizio di sincronizzazione.
// { tipo:'immagini', app:'travel-assistant', versione_pacchetto:1, id_viaggio, revisione, creato_il, completo,
//   manifesto:[{ media_id, sha256 }], immagini:[{ media_id, sha256, mime, larghezza, altezza, byte }], dati:{ sha256: base64 } }
export const VERSIONE_PACCHETTO_IMMAGINI = 1;
export const MIME_IMMAGINI = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_BYTE_IMMAGINE = 3 * 1024 * 1024;
const RE_SHA = /^[0-9a-f]{64}$/;
const RE_REVISIONE = /^\d{8}-\d{6}$/;
// Controlli di forma, senza toccare nulla. L'integrità dei byte (impronta) si verifica a parte, prima di scrivere.
export function validateImagePackage(raw, { idViaggio } = {}) {
  const errori = [];
  if (!isObj(raw) || raw.tipo !== 'immagini' || raw.app !== 'travel-assistant') return { ok: false, errori: ['Il file non è un pacchetto immagini di Altrove.'] };
  if (raw.versione_pacchetto !== VERSIONE_PACCHETTO_IMMAGINI) return { ok: false, errori: ['Pacchetto immagini creato per una versione diversa dell\'app: aggiorna Altrove oppure rigenera il pacchetto.'] };
  if (str(raw.id_viaggio) !== idViaggio) return { ok: false, errori: [`Il pacchetto appartiene a un altro viaggio ("${str(raw.id_viaggio).slice(0, 80)}"): non lo importo.`] };
  if (!RE_REVISIONE.test(str(raw.revisione))) errori.push('Revisione del pacchetto mancante o non valida.');
  if (!Array.isArray(raw.immagini) || !isObj(raw.dati)) errori.push('Pacchetto senza elenco delle immagini o senza dati.');
  if (errori.length) return { ok: false, errori };
  const visti = new Set(), immagini = [];
  raw.immagini.forEach((m, i) => {
    const dove = `Immagine ${isObj(m) && str(m.media_id) || i + 1}`;
    if (!isObj(m)) { errori.push(`${dove}: non è un oggetto.`); return; }
    const o = { media_id: str(m.media_id), sha256: str(m.sha256).toLowerCase(), mime: str(m.mime).toLowerCase(), larghezza: Number(m.larghezza) || 0, altezza: Number(m.altezza) || 0, byte: Number(m.byte) || 0 };
    if (!RE_MID.test(o.media_id)) errori.push(`${dove}: media_id non valido.`);
    else if (visti.has(o.media_id)) errori.push(`${dove}: compare due volte nel pacchetto.`);
    visti.add(o.media_id);
    if (!RE_SHA.test(o.sha256)) errori.push(`${dove}: impronta mancante o non valida.`);
    else if (typeof raw.dati[o.sha256] !== 'string' || !raw.dati[o.sha256]) errori.push(`${dove}: i dati dell'immagine non sono nel pacchetto (file incompleto).`);
    else if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.dati[o.sha256])) errori.push(`${dove}: dati non leggibili.`);
    else if (raw.dati[o.sha256].length * 0.75 > MAX_BYTE_IMMAGINE) errori.push(`${dove}: immagine troppo grande (oltre ${MAX_BYTE_IMMAGINE / 1024 / 1024} MB).`);
    if (!MIME_IMMAGINI.includes(o.mime)) errori.push(`${dove}: formato "${o.mime}" non ammesso (${MIME_IMMAGINI.join(', ')}).`);
    immagini.push(o);
  });
  const manifesto = (Array.isArray(raw.manifesto) ? raw.manifesto : []).filter(isObj).map(m => ({ media_id: str(m.media_id), sha256: str(m.sha256).toLowerCase() })).filter(m => RE_MID.test(m.media_id) && RE_SHA.test(m.sha256));
  if (raw.completo === true) for (const m of manifesto) if (!visti.has(m.media_id)) errori.push(`Pacchetto dichiarato completo ma senza l'immagine ${m.media_id}.`);
  if (errori.length) return { ok: false, errori: errori.slice(0, 12) };
  return { ok: true, errori, pacchetto: { id_viaggio: idViaggio, revisione: str(raw.revisione), creato_il: str(raw.creato_il), completo: raw.completo === true, manifesto, immagini } };
}
// Che cosa farebbe l'importazione, immagine per immagine, dato l'indice già presente sul telefono ({ media_id: { sha256, revisione } }).
// Regola prudente: un'immagine già presente viene sostituita solo da un pacchetto con revisione più recente; mai da uno più vecchio.
export function imagePackagePlan(pacchetto, indice = {}) {
  const piano = { nuove: [], sostituite: [], uguali: [], obsolete: [] };
  for (const m of pacchetto.immagini) {
    const ho = indice[m.media_id];
    if (!ho) piano.nuove.push(m);
    else if (ho.sha256 === m.sha256) piano.uguali.push(m);
    else if (pacchetto.revisione > (ho.revisione || '')) piano.sostituite.push(m);
    else piano.obsolete.push(m);
  }
  return piano;
}
// Stato delle immagini rispetto all'archivio: quante servono, quante ci sono, quali mancano, quali non servono più.
export function mediaStatus(arch, indice = {}, archPrecedente = null) {
  const richiesti = mediaRequired(arch);
  const presenti = richiesti.filter(m => indice[m.media_id]);
  const tengo = new Set([...richiesti, ...(archPrecedente ? mediaRequired(archPrecedente) : [])].map(m => m.media_id));
  return { richiesti, presenti, mancanti: richiesti.filter(m => !indice[m.media_id]), inutilizzati: Object.keys(indice).filter(id => !tengo.has(id)) };
}
