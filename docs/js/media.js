// Immagini e mappe delle guide (0.10.0). Stanno in un database a parte, "travel-assistant-media":
// il database principale (archivio, spese, spunte) non cambia versione e non viene mai toccato da qui.
// Così un problema con le immagini non può compromettere i dati del viaggio, e tornare a una versione
// precedente dell'app non richiede alcuna conversione.
//   blob    -> chiave "id_viaggio|sha256": { id_viaggio, sha256, mime, byte, dati: ArrayBuffer }
//   indice  -> chiave "id_viaggio|media_id": { id_viaggio, media_id, sha256, mime, larghezza, altezza, byte, revisione, importato_il }
// Le chiavi cominciano sempre con il viaggio: le immagini di viaggi diversi non si sovrascrivono.
import { imagePackagePlan, MIME_IMMAGINI, MAX_BYTE_IMMAGINE } from './model.js';

const DB_NAME = 'travel-assistant-media';
let dbPromise = null;
function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('blob')) db.createObjectStore('blob');
      if (!db.objectStoreNames.contains('indice')) db.createObjectStore('indice');
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); dbPromise = null; }; resolve(db); };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Archivio delle immagini occupato da un\'altra finestra di Altrove: chiudila e riprova.'));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}
const intervallo = trip => IDBKeyRange.bound(trip + '|', trip + '|￿');
const esito = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

// Indice delle immagini presenti per un viaggio: { media_id: { sha256, revisione, mime, larghezza, altezza, byte } }
export async function indice(trip) {
  const db = await open();
  const righe = await esito(db.transaction('indice').objectStore('indice').getAll(intervallo(trip)));
  return Object.fromEntries(righe.filter(r => r.id_viaggio === trip).map(r => [r.media_id, r]));
}

const URLS = new Map(); // "trip|sha" -> object URL
export async function url(trip, voce) {
  if (!voce) return null;
  const k = `${trip}|${voce.sha256}`;
  if (URLS.has(k)) return URLS.get(k);
  const db = await open();
  const b = await esito(db.transaction('blob').objectStore('blob').get(k));
  if (!b || !b.dati) return null;
  const u = URL.createObjectURL(new Blob([b.dati], { type: b.mime }));
  URLS.set(k, u);
  return u;
}
function dimentica(k) { const u = URLS.get(k); if (u) { URL.revokeObjectURL(u); URLS.delete(k); } }

function daBase64(t) { const s = atob(t); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
// Il contenuto deve essere davvero un'immagine del formato dichiarato (primi byte), non solo dichiararsi tale.
function formatoReale(u) {
  if (u[0] === 0xFF && u[1] === 0xD8 && u[2] === 0xFF) return 'image/jpeg';
  if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4E && u[3] === 0x47) return 'image/png';
  if (u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50) return 'image/webp';
  return '';
}

// Importa un pacchetto già validato nella forma (model.validateImagePackage). Due tempi:
// 1) in memoria: decodifica e verifica dell'impronta di OGNI immagine da scrivere; al primo errore si esce senza aver scritto nulla;
// 2) una sola transazione: o entrano tutte, o nessuna. Nulla viene eliminato, tranne i dati di un'immagine appena sostituita.
export async function importa(trip, pacchetto, datiGrezzi, ora) {
  if (pacchetto.id_viaggio !== trip) throw new Error('Il pacchetto appartiene a un altro viaggio.');
  const attuale = await indice(trip);
  const piano = imagePackagePlan(pacchetto, attuale);
  const daScrivere = [...piano.nuove, ...piano.sostituite];
  const pronti = new Map();
  for (const m of daScrivere) {
    if (pronti.has(m.sha256)) continue;
    let u; try { u = daBase64(datiGrezzi[m.sha256]); } catch { throw new Error(`Immagine ${m.media_id}: dati non leggibili. Nessuna immagine è stata importata.`); }
    if (u.length > MAX_BYTE_IMMAGINE) throw new Error(`Immagine ${m.media_id}: troppo grande. Nessuna immagine è stata importata.`);
    if (hex(await crypto.subtle.digest('SHA-256', u)) !== m.sha256) throw new Error(`Immagine ${m.media_id}: il contenuto non corrisponde all'impronta (file danneggiato o incompleto). Nessuna immagine è stata importata.`);
    const reale = formatoReale(u);
    if (!MIME_IMMAGINI.includes(reale) || reale !== m.mime) throw new Error(`Immagine ${m.media_id}: il contenuto non è un'immagine ${m.mime}. Nessuna immagine è stata importata.`);
    pronti.set(m.sha256, { id_viaggio: trip, sha256: m.sha256, mime: m.mime, byte: u.length, dati: u.buffer });
  }
  if (daScrivere.length) {
    const db = await open();
    await new Promise((res, rej) => {
      const t = db.transaction(['blob', 'indice'], 'readwrite');
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Scrittura annullata: nessuna immagine è stata importata.'));
      const blob = t.objectStore('blob'), ind = t.objectStore('indice');
      for (const b of pronti.values()) blob.put(b, `${trip}|${b.sha256}`);
      for (const m of daScrivere) ind.put({ id_viaggio: trip, media_id: m.media_id, sha256: m.sha256, mime: m.mime, larghezza: m.larghezza, altezza: m.altezza, byte: m.byte, revisione: pacchetto.revisione, importato_il: ora }, `${trip}|${m.media_id}`);
      // i dati di un'immagine sostituita si tolgono solo se nessun altro media del viaggio li usa ancora
      const vecchie = new Set(piano.sostituite.map(m => attuale[m.media_id].sha256));
      if (vecchie.size) ind.getAll(intervallo(trip)).onsuccess = e => {
        const inUso = new Set(e.target.result.map(r => r.sha256));
        for (const s of vecchie) if (!inUso.has(s)) blob.delete(`${trip}|${s}`);
      };
    });
    for (const m of piano.sostituite) dimentica(`${trip}|${attuale[m.media_id].sha256}`);
  }
  return { nuove: piano.nuove.length, sostituite: piano.sostituite.length, uguali: piano.uguali.length, obsolete: piano.obsolete.map(m => m.media_id) };
}

// Rimozione esplicita (mai automatica) di immagini che l'archivio non usa più.
export async function rimuovi(trip, mediaIds) {
  if (!mediaIds.length) return 0;
  const attuale = await indice(trip);
  const db = await open();
  await new Promise((res, rej) => {
    const t = db.transaction(['blob', 'indice'], 'readwrite');
    t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    const blob = t.objectStore('blob'), ind = t.objectStore('indice');
    for (const id of mediaIds) if (attuale[id]) ind.delete(`${trip}|${id}`);
    ind.getAll(intervallo(trip)).onsuccess = e => {
      const inUso = new Set(e.target.result.map(r => r.sha256));
      for (const id of mediaIds) if (attuale[id] && !inUso.has(attuale[id].sha256)) blob.delete(`${trip}|${attuale[id].sha256}`);
    };
  });
  for (const id of mediaIds) if (attuale[id]) dimentica(`${trip}|${attuale[id].sha256}`);
  return mediaIds.filter(id => attuale[id]).length;
}
