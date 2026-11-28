/**
 * Travel Assistant: esportazione dell'archivio di viaggio dal foglio Google.
 *
 * Legge le schede tecniche APP_* e scrive un file JSON privato su Google Drive,
 * nella stessa cartella del foglio (o in quella indicata in CONFIG).
 * NON modifica il foglio. Se trova errori NON scrive nulla: resta valido l'ultimo file esportato.
 *
 * Installazione: Estensioni › Apps Script › incolla questo file › Salva › ricarica il foglio.
 * Comparirà il menu "Travel Assistant".
 */

// ------------------------------------------------------------------
// CONFIGURAZIONE DEL VIAGGIO (l'unica parte da adattare a ogni viaggio)
// ------------------------------------------------------------------
const CONFIG = {
  NOME_VIAGGIO: '',            // vuoto = nome del foglio
  ID_VIAGGIO: '',              // vuoto = ricavato dal nome; tienilo stabile: separa le spese tra viaggi
  FUSO_ORARIO: 'Europe/Rome',  // fuso della destinazione, es. 'Asia/Shanghai'
  NOME_FILE: 'viaggio.json',
  CARTELLA_ID: '',             // vuoto = stessa cartella del foglio
  CATEGORIE_SPESA: ['Cibo', 'Trasporti', 'Ingressi', 'Alloggio', 'Acquisti', 'Altro'],
  METODI_PAGAMENTO: ['Contanti', 'Carta'],
  TRADUTTORE: null,            // es. { comando: 'Traduci viaggio', etichetta_origine: 'Italiano', bcp47: 'zh-CN' }
  COLLEGAMENTI: [],            // es. [{ titolo: 'Controllo IP', url: 'shortcuts://run-shortcut?name=Controllo%20IP', descrizione: '' }]
};

// Colonne attese in ogni scheda: se ne manca una, l'export si ferma.
const SCHEDE = {
  APP_GIORNI: ['data', 'zona_destinazione', 'hotel_partenza_id', 'hotel_destinazione_id', 'programma', 'spostamenti', 'note', 'valuta_predefinita'],
  APP_HOTEL: ['hotel_id', 'check_in_data', 'check_out_data', 'citta', 'nome', 'nome_cinese', 'indirizzo_cinese', 'indirizzo_originale', 'telefono', 'dettagli_prenotazione', 'stato_indirizzo'],
  APP_DOCUMENTI: ['documento_id', 'data', 'tipo', 'titolo', 'nome_file_locale', 'url_drive', 'dettagli_fonte', 'stato_file_locale'],
  APP_FRASI: ['frase_id', 'categoria', 'italiano', 'cinese_semplificato', 'cinese_tradizionale'],
  APP_CONTATTI: ['contatto_id', 'zona', 'tipo', 'nome', 'telefono', 'url', 'note', 'stato_verifica'],
  APP_CAMBI: ['valuta', 'unita_per_1_eur', 'data_aggiornamento', 'fonte', 'stato'],
};

const VERSIONE_SCHEMA = '1.0';

// ------------------------------------------------------------------
// Menu
// ------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Travel Assistant')
    .addItem('Controlla i dati (non esporta)', 'controllaDati')
    .addItem("Esporta l'archivio per l'app", 'esportaArchivio')
    .addToUi();
}

function controllaDati() {
  const r = preparaArchivio_();
  mostraEsito_(r, null);
}

function esportaArchivio() {
  const r = preparaArchivio_();
  if (r.errori.length) { mostraEsito_(r, null); return; }
  const file = scriviFile_(JSON.stringify(r.archivio, null, 1));
  mostraEsito_(r, file);
}

// ------------------------------------------------------------------
// Lettura e costruzione (funzioni pure, collaudabili fuori da Google)
// ------------------------------------------------------------------
function preparaArchivio_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tabelle = {};
  const errori = [];
  Object.keys(SCHEDE).forEach(function (nome) {
    const sh = ss.getSheetByName(nome);
    if (!sh) { errori.push('Scheda mancante: ' + nome); return; }
    tabelle[nome] = sh.getDataRange().getDisplayValues(); // valori come li vedi: date AAAA-MM-GG e #REF! inclusi
  });
  if (errori.length) return { errori: errori, avvisi: [], archivio: null };
  const cfg = Object.assign({}, CONFIG, { NOME_VIAGGIO: CONFIG.NOME_VIAGGIO || ss.getName() });
  return costruisciArchivio(tabelle, cfg, new Date().toISOString());
}

function righeComeOggetti(valori, colonneAttese, nomeScheda, errori) {
  if (!valori || !valori.length) { errori.push(nomeScheda + ': scheda vuota.'); return []; }
  const intest = valori[0].map(function (h) { return String(h).trim(); });
  const mancanti = colonneAttese.filter(function (c) { return intest.indexOf(c) < 0; });
  if (mancanti.length) { errori.push(nomeScheda + ': colonne mancanti ' + mancanti.join(', ') + '.'); return []; }
  const out = [];
  for (let i = 1; i < valori.length; i++) {
    const riga = valori[i];
    if (riga.every(function (v) { return String(v).trim() === ''; })) continue;
    const o = { _riga: i + 1 };
    colonneAttese.forEach(function (c) { o[c] = String(riga[intest.indexOf(c)] == null ? '' : riga[intest.indexOf(c)]).trim(); });
    out.push(o);
  }
  return out;
}

function slug_(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'viaggio';
}

function numero_(s) {
  const t = String(s || '').trim().replace(/\s/g, '');
  if (!t) return null;
  const n = Number(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t);
  return isFinite(n) ? n : NaN;
}

function costruisciArchivio(tabelle, cfg, adesso) {
  const errori = [], avvisi = [];
  const t = {};
  Object.keys(SCHEDE).forEach(function (n) { t[n] = righeComeOggetti(tabelle[n], SCHEDE[n], n, errori); });
  if (errori.length) return { errori: errori, avvisi: avvisi, archivio: null };

  const reData = /^\d{4}-\d{2}-\d{2}$/;
  const reErrore = /#(REF|N\/A|VALUE|ERROR|NAME|DIV\/0|NUM)[!?]?/;
  const pulisci = function (o) { const c = Object.assign({}, o); delete c._riga; return c; };

  // Errori di formula in qualsiasi cella esportata
  Object.keys(t).forEach(function (n) {
    t[n].forEach(function (o) {
      Object.keys(o).forEach(function (k) { if (k !== '_riga' && reErrore.test(o[k])) errori.push(n + ' riga ' + o._riga + ', ' + k + ': errore di formula (' + o[k].match(reErrore)[0] + ').'); });
    });
  });

  // Hotel
  const hotelIds = {};
  t.APP_HOTEL.forEach(function (h) {
    const dove = 'APP_HOTEL riga ' + h._riga;
    if (!h.hotel_id) errori.push(dove + ': manca hotel_id.');
    else if (hotelIds[h.hotel_id]) errori.push(dove + ': hotel_id "' + h.hotel_id + '" duplicato.');
    hotelIds[h.hotel_id] = h;
    ['check_in_data', 'check_out_data'].forEach(function (f) { if (!reData.test(h[f])) errori.push(dove + ': ' + f + ' "' + h[f] + '" non è AAAA-MM-GG.'); });
    if (h.check_out_data <= h.check_in_data) errori.push(dove + ': check-out non successivo al check-in.');
    if (!h.indirizzo_cinese) avvisi.push('Hotel ' + h.hotel_id + ': manca l\'indirizzo in cinese (modalità tassista).');
    if (!h.nome_cinese) avvisi.push('Hotel ' + h.hotel_id + ': manca il nome in cinese.');
    if (!h.telefono) avvisi.push('Hotel ' + h.hotel_id + ': manca il telefono.');
  });

  // Giorni
  const viste = {};
  t.APP_GIORNI.forEach(function (g) {
    const dove = 'APP_GIORNI riga ' + g._riga;
    if (!reData.test(g.data)) errori.push(dove + ': data "' + g.data + '" non è AAAA-MM-GG.');
    else if (viste[g.data]) errori.push(dove + ': data ' + g.data + ' duplicata.');
    viste[g.data] = true;
    ['hotel_partenza_id', 'hotel_destinazione_id'].forEach(function (f) {
      if (g[f] && !hotelIds[g[f]]) errori.push(dove + ' (' + g.data + '): ' + f + ' "' + g[f] + '" non esiste in APP_HOTEL.');
    });
    const d = hotelIds[g.hotel_destinazione_id];
    if (d && !(d.check_in_data <= g.data && g.data < d.check_out_data)) avvisi.push(g.data + ': l\'hotel ' + d.hotel_id + ' non copre questa notte (soggiorno ' + d.check_in_data + ' → ' + d.check_out_data + ').');
    const p = hotelIds[g.hotel_partenza_id];
    if (p && !(p.check_in_data < g.data && g.data <= p.check_out_data)) avvisi.push(g.data + ': l\'hotel di partenza ' + p.hotel_id + ' non corrisponde alle sue date.');
    g.valuta_predefinita = g.valuta_predefinita.toUpperCase();
  });
  const giorni = t.APP_GIORNI.slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  for (let i = 1; i < giorni.length; i++) {
    const a = new Date(giorni[i - 1].data + 'T12:00:00Z'), b = new Date(giorni[i].data + 'T12:00:00Z');
    if (Math.round((b - a) / 86400000) !== 1) avvisi.push('Buco nel calendario tra ' + giorni[i - 1].data + ' e ' + giorni[i].data + '.');
  }
  if (!giorni.length) errori.push('APP_GIORNI: nessuna giornata.');

  // Cambi
  const cambi = t.APP_CAMBI.map(function (c) {
    const v = numero_(c.unita_per_1_eur);
    const valuta = c.valuta.toUpperCase();
    if (!/^[A-Z]{3}$/.test(valuta)) errori.push('APP_CAMBI riga ' + c._riga + ': valuta "' + c.valuta + '" non valida.');
    if (v !== null && !(v > 0)) errori.push('APP_CAMBI ' + valuta + ': tasso "' + c.unita_per_1_eur + '" non valido.');
    if (v === null) avvisi.push('Cambio ' + valuta + ': tasso vuoto, il convertitore non potrà usarlo.');
    return { valuta: valuta, unita_per_1_eur: v, data_aggiornamento: c.data_aggiornamento, fonte: c.fonte, stato: c.stato };
  });

  // Contatti
  t.APP_CONTATTI.forEach(function (c) {
    if (!c.telefono && !c.url) avvisi.push('Contatto ' + (c.contatto_id || c.nome) + ': né telefono né link.');
    else if (/da verific|da recuper/i.test(c.stato_verifica)) avvisi.push('Contatto ' + (c.contatto_id || c.nome) + ': ' + c.stato_verifica + '.');
  });

  if (errori.length) return { errori: errori, avvisi: avvisi, archivio: null };

  const archivio = {
    versione: VERSIONE_SCHEMA,
    viaggio: cfg.NOME_VIAGGIO,
    id_viaggio: cfg.ID_VIAGGIO || slug_(cfg.NOME_VIAGGIO),
    aggiornato_il: adesso,
    fuso_orario: cfg.FUSO_ORARIO,
    giorni: giorni.map(pulisci),
    hotel: t.APP_HOTEL.map(pulisci),
    documenti: t.APP_DOCUMENTI.map(pulisci),
    frasi: t.APP_FRASI.map(pulisci),
    contatti: t.APP_CONTATTI.map(pulisci),
    cambi: cambi,
    categorie_spesa: cfg.CATEGORIE_SPESA,
    metodi_pagamento: cfg.METODI_PAGAMENTO,
    collegamenti: cfg.COLLEGAMENTI || [],
  };
  if (cfg.TRADUTTORE) archivio.traduttore = cfg.TRADUTTORE;
  return { errori: errori, avvisi: avvisi, archivio: archivio };
}

// ------------------------------------------------------------------
// Scrittura su Drive (stesso file aggiornato, non copie multiple)
// ------------------------------------------------------------------
function scriviFile_(contenuto) {
  let cartella;
  if (CONFIG.CARTELLA_ID) cartella = DriveApp.getFolderById(CONFIG.CARTELLA_ID);
  else {
    const padri = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents();
    cartella = padri.hasNext() ? padri.next() : DriveApp.getRootFolder();
  }
  const esistenti = cartella.getFilesByName(CONFIG.NOME_FILE);
  if (esistenti.hasNext()) {
    const f = esistenti.next();
    f.setContent(contenuto);
    return f;
  }
  return cartella.createFile(CONFIG.NOME_FILE, contenuto, 'application/json');
}

function mostraEsito_(r, file) {
  const ui = SpreadsheetApp.getUi();
  let msg = '';
  if (r.errori.length) {
    msg += 'ESPORTAZIONE NON ESEGUITA. Il file già presente su Drive non è stato toccato.\n\nErrori da correggere:\n- ' + r.errori.join('\n- ');
  } else if (file) {
    msg += 'Archivio esportato: ' + file.getName() + '\n' + r.archivio.giorni.length + ' giorni, ' + r.archivio.hotel.length + ' hotel.\nCartella: ' + file.getParents().next().getName();
  } else {
    msg += 'Nessun errore bloccante: l\'export si può fare.';
  }
  if (r.avvisi.length) msg += '\n\nDa completare (non bloccante, ' + r.avvisi.length + '):\n- ' + r.avvisi.slice(0, 30).join('\n- ') + (r.avvisi.length > 30 ? '\n…' : '');
  ui.alert('Travel Assistant', msg, ui.ButtonSet.OK);
}

// Per i test fuori da Google
if (typeof module !== 'undefined') module.exports = { costruisciArchivio: costruisciArchivio, SCHEDE: SCHEDE };
