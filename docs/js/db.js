// Persistenza locale su IndexedDB. Nessuna dipendenza esterna.
// Store:
//   kv      -> chiave/valore (archivio corrente, archivio precedente, impostazioni)
//   spese   -> una riga per spesa, chiave = id (UUID). Mai toccato dagli import di archivio.

import { mergePrepUser, mergeOnlineRates, spesaVince } from './model.js';
const DB_NAME = 'travel-assistant';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('spese')) {
        const s = db.createObjectStore('spese', { keyPath: 'id' });
        s.createIndex('viaggio', 'id_viaggio');
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(stores, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transazione annullata'));
    result = fn(t);
  }));
}

function reqValue(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function kvGet(key) {
  const db = await open();
  return reqValue(db.transaction('kv').objectStore('kv').get(key));
}

export function kvSet(key, value) {
  return tx(['kv'], 'readwrite', t => { t.objectStore('kv').put(value, key); });
}

// Sostituisce l'archivio in un'unica transazione: il corrente diventa "precedente".
// Se qualcosa fallisce, la transazione viene annullata e nulla cambia.
export function replaceArchive(newArchive, meta) {
  return tx(['kv'], 'readwrite', t => {
    const kv = t.objectStore('kv');
    kv.get('archivio').onsuccess = e1 => {
      const cur = e1.target.result;
      kv.get('archivio_meta').onsuccess = e2 => {
        if (cur) {
          kv.put(cur, 'archivio_precedente');
          kv.put(e2.target.result || null, 'archivio_precedente_meta');
        }
        kv.put(newArchive, 'archivio');
        kv.put(meta, 'archivio_meta');
      };
    };
  });
}

export function swapWithPrevious() {
  return tx(['kv'], 'readwrite', t => {
    const kv = t.objectStore('kv');
    const r = {};
    ['archivio', 'archivio_meta', 'archivio_precedente', 'archivio_precedente_meta'].forEach(k => {
      kv.get(k).onsuccess = e => {
        r[k] = e.target.result;
        if (Object.keys(r).length === 4 && r.archivio_precedente) {
          kv.put(r.archivio_precedente, 'archivio');
          kv.put(r.archivio_precedente_meta, 'archivio_meta');
          kv.put(r.archivio, 'archivio_precedente');
          kv.put(r.archivio_meta, 'archivio_precedente_meta');
        }
      };
    });
  });
}

export async function speseAll() {
  const db = await open();
  return reqValue(db.transaction('spese').objectStore('spese').getAll());
}

export function spesaPut(spesa) {
  return tx(['spese'], 'readwrite', t => { t.objectStore('spese').put(spesa); });
}

// Unione senza duplicati: chiave = id; vince la versione modificata più di recente, con la regola unica di model.js (spesaVince).
export function speseMerge(list) {
  let added = 0, updated = 0, kept = 0, tombe = 0;
  return tx(['spese'], 'readwrite', t => {
    const st = t.objectStore('spese');
    for (const s of list) {
      st.get(s.id).onsuccess = e => {
        const cur = e.target.result;
        if (!cur) { st.put(s); if (s.eliminata) tombe++; else added++; } // un'eliminazione mai vista viene conservata, ma non è una spesa aggiunta
        else if (spesaVince(s, cur)) { st.put(s); updated++; }
        else kept++;
      };
    }
  }).then(() => ({ added, updated, kept, tombe }));
}

// Ripristino completo in UNA transazione su entrambi gli store:
// o va tutto a buon fine, o non cambia nulla.
// payload: { spese[], frasi[], cambi_manuali{}, preparazione_utente?{}, archivio?, archivio_meta?, impostazioniBase{} }
export function restoreAll(payload) {
  const esito = { added: 0, updated: 0, kept: 0, tombe: 0, frasiAggiunte: 0 };
  return tx(['kv', 'spese'], 'readwrite', t => {
    const st = t.objectStore('spese');
    const kv = t.objectStore('kv');
    for (const s of payload.spese) {
      st.get(s.id).onsuccess = e => {
        const cur = e.target.result;
        if (!cur) { st.put(s); if (s.eliminata) esito.tombe++; else esito.added++; }
        else if (spesaVince(s, cur)) { st.put(s); esito.updated++; }
        else esito.kept++;
      };
    }
    kv.get('frasi_personali').onsuccess = e => {
      const cur = Array.isArray(e.target.result) ? e.target.result : [];
      const ids = new Set(cur.map(f => f.id));
      const nuove = payload.frasi.filter(f => !ids.has(f.id));
      esito.frasiAggiunte = nuove.length;
      kv.put([...cur, ...nuove], 'frasi_personali');
    };
    kv.get('impostazioni').onsuccess = e => {
      const imp = e.target.result || payload.impostazioniBase || {};
      const cm = { ...(imp.cambi_manuali || {}) };
      for (const [trip, rates] of Object.entries(payload.cambi_manuali || {})) cm[trip] = { ...rates, ...(cm[trip] || {}) };
      kv.put({ ...imp, cambi_manuali: cm }, 'impostazioni');
    };
    if (payload.preparazione_utente && Object.keys(payload.preparazione_utente).length) {
      kv.get('preparazione_utente').onsuccess = e => kv.put(mergePrepUser(e.target.result, payload.preparazione_utente), 'preparazione_utente');
    }
    if (payload.cambi_online && Object.keys(payload.cambi_online.tassi || {}).length) {
      kv.get('cambi_online').onsuccess = e => kv.put(mergeOnlineRates(e.target.result, payload.cambi_online), 'cambi_online');
    }
    if (payload.archivio) {
      kv.get('archivio').onsuccess = e1 => {
        const cur = e1.target.result;
        kv.get('archivio_meta').onsuccess = e2 => {
          if (cur) { kv.put(cur, 'archivio_precedente'); kv.put(e2.target.result || null, 'archivio_precedente_meta'); }
          kv.put(payload.archivio, 'archivio');
          kv.put(payload.archivio_meta, 'archivio_meta');
        };
      };
    }
  }).then(() => esito);
}

// Unione di un pacchetto della famiglia in UNA transazione: spese, spunte, eventuale archivio e stato Famiglia.
// o va tutto a buon fine, o non cambia nulla. Non tocca impostazioni, frasi personali e tassi.
export function familyMerge(payload) {
  const esito = { added: 0, updated: 0, kept: 0, tombe: 0 };
  return tx(['kv', 'spese'], 'readwrite', t => {
    const st = t.objectStore('spese');
    const kv = t.objectStore('kv');
    for (const s of payload.spese) {
      st.get(s.id).onsuccess = e => {
        const cur = e.target.result;
        if (!cur) { st.put(s); if (s.eliminata) esito.tombe++; else esito.added++; }
        else if (spesaVince(s, cur)) { st.put(s); esito.updated++; }
        else esito.kept++;
      };
    }
    if (payload.preparazione_utente && Object.keys(payload.preparazione_utente).length) {
      kv.get('preparazione_utente').onsuccess = e => kv.put(mergePrepUser(e.target.result, payload.preparazione_utente), 'preparazione_utente');
    }
    if (payload.archivio) {
      kv.get('archivio').onsuccess = e1 => {
        const cur = e1.target.result;
        kv.get('archivio_meta').onsuccess = e2 => {
          if (cur) { kv.put(cur, 'archivio_precedente'); kv.put(e2.target.result || null, 'archivio_precedente_meta'); }
          kv.put(payload.archivio, 'archivio');
          kv.put(payload.archivio_meta, 'archivio_meta');
        };
      };
    }
    kv.put(payload.famiglia, 'famiglia');
  }).then(() => esito);
}
