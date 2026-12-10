#!/usr/bin/env node
// Generatore del pacchetto immagini di Altrove (schema 1.4 e 1.5).
// Legge l'archivio esportato dal foglio (che contiene media[], cioè la scheda APP_MEDIA) e una cartella di immagini,
// ridimensiona e comprime, e scrive un unico file da importare nell'app: Altro › Archivio e backup › Importa pacchetto immagini.
// Nessun dato di un viaggio è scritto qui dentro. Il pacchetto e le immagini NON vanno mai nel repository.
//
// Uso:
//   node tools/pacchetto-immagini.mjs --archivio viaggio.json --sorgente ./immagini --uscita ./pacchetti
//   node tools/pacchetto-immagini.mjs --archivio viaggio.json --sorgente ./immagini --uscita ./pacchetti --incrementale
// Opzioni: --lato-foto 1280  --lato-piatto 1024  --lato-mappa 2000  --qualita-foto 0.78  --qualita-mappa 0.9  --solo-verifica
// Tipi di media: foto 1280 px; piatto 1024 px; mappa e documento (voucher) 2000 px sul lato corto (lato lungo fino a 8000 px),
// ad alta qualità, per testi e codici nitidi anche negli screenshot alti e stretti.
// I lati sono limiti massimi: un'immagine più piccola non viene mai ingrandita. Un JPEG o PNG già entro il limite non viene
// ricompresso: entra nel pacchetto com'è, togliendo solo i metadati (EXIF con posizione GPS, commenti) senza toccare i pixel.
// Requisiti: Node 18+ e Playwright con Chromium (gli stessi dei test). Per i file HEIC serve anche ImageMagick ("convert").
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, relative, extname, basename, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import * as M from '../docs/js/model.js';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const fine = (msg, cod = 1) => { console.error(msg); process.exit(cod); };
const ARCH = arg('archivio'), SRC = arg('sorgente'), OUT = arg('uscita', './pacchetti');
if (!ARCH || !SRC || ARCH === true || SRC === true) fine('Uso: node tools/pacchetto-immagini.mjs --archivio viaggio.json --sorgente <cartella immagini> [--uscita <cartella>] [--incrementale] [--solo-verifica]');
const P = { latoFoto: Number(arg('lato-foto', 1280)), latoPiatto: Number(arg('lato-piatto', 1024)), latoMappa: Number(arg('lato-mappa', 2000)), qFoto: Number(arg('qualita-foto', 0.78)), qMappa: Number(arg('qualita-mappa', 0.9)) };
const INCREMENTALE = arg('incrementale', false) === true, SOLO_VERIFICA = arg('solo-verifica', false) === true;
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.avif': 'image/avif' };
const HEIC = ['.heic', '.heif'];
const LATO_LUNGO_MAPPA = 8000;   // tetto del lato lungo di mappe e documenti (resta sotto i limiti di disegno di iPhone)
const sha = b => createHash('sha256').update(b).digest('hex');
const kB = n => (n / 1024).toFixed(0) + ' kB';

// 1. archivio: deve essere valido per l'app, altrimenti il pacchetto non avrebbe senso
let raw; try { raw = JSON.parse(readFileSync(ARCH, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { fine('Archivio non leggibile: ' + e.message); }
const v = M.validateArchive(raw);
if (!v.ok) fine('Archivio non valido per l\'app:\n- ' + v.errori.join('\n- '));
const arch = v.archivio;
const richiesti = M.mediaRequired(arch), richiestiId = new Set(richiesti.map(m => m.media_id));
if (!arch.media.length) fine('L\'archivio non contiene media (scheda APP_MEDIA vuota o non esportata): niente da fare.', 0);

// 2. cartella sorgente
if (!existsSync(SRC) || !statSync(SRC).isDirectory()) fine('Cartella sorgente inesistente: ' + SRC);
const tutti = [];
(function giro(d) { for (const n of readdirSync(d)) { if (n.startsWith('.')) continue; const p = join(d, n); statSync(p).isDirectory() ? giro(p) : tutti.push(relative(SRC, p).split('\\').join('/')); } })(SRC);
const immaginiSrc = tutti.filter(f => MIME[extname(f).toLowerCase()] || HEIC.includes(extname(f).toLowerCase()));
const norm = s => s.normalize('NFC').toLowerCase();
const senzaExt = s => s.replace(/\.[^./]+$/, '');
function trova(file) {
  if (!file) return null;
  const f = norm(file.replace(/^\.?\//, ''));
  return immaginiSrc.find(x => norm(x) === f)                               // percorso esatto (maiuscole ignorate)
    || unico(immaginiSrc.filter(x => norm(basename(x)) === norm(basename(f))))   // stesso nome in un'altra sottocartella
    || unico(immaginiSrc.filter(x => norm(senzaExt(basename(x))) === norm(senzaExt(basename(f))))); // stesso nome, estensione diversa
}
const unico = l => (l.length === 1 ? l[0] : null);

const rep = { mancanti: [], non_richieste: [], senza_attribuzione: [], nome_diverso: [], doppioni: [], errori: [], non_utilizzate: [], elaborate: [] };
const lavori = [];
for (const m of arch.media) {
  if (!richiestiId.has(m.media_id)) { rep.non_richieste.push(`${m.media_id} (${m.file || 'senza file'}): presente in APP_MEDIA ma non usato da attività, guide o sezioni; non entra nel pacchetto.`); continue; }
  if (!m.fonte && !m.attribuzione) rep.senza_attribuzione.push(`${m.media_id} (${m.file || 'senza file'})`);
  const f = trova(m.file);
  if (!f) { rep.mancanti.push(`${m.media_id}: file "${m.file || '(nome mancante)'}" non trovato nella cartella.`); continue; }
  if (norm(f) !== norm(m.file)) rep.nome_diverso.push(`${m.media_id}: "${m.file}" trovato come "${f}".`);
  lavori.push({ m, f });
}
const usati = new Set(lavori.map(l => l.f));
rep.non_utilizzate = immaginiSrc.filter(f => !usati.has(f));

// 3. stato precedente (per l'incrementale): che cosa è già stato distribuito
const statoFile = join(OUT, `stato-immagini-${arch.id_viaggio}.json`);
let prec = { media: {} };
if (existsSync(statoFile)) { try { const s = JSON.parse(readFileSync(statoFile, 'utf8')); if (s.id_viaggio === arch.id_viaggio && s.media) prec = s; } catch { /* stato illeggibile: si riparte da zero */ } }
if (INCREMENTALE && !Object.keys(prec.media).length) console.warn('Nessun pacchetto precedente registrato in ' + statoFile + ': il pacchetto incrementale conterrà tutte le immagini.');

// 4. elaborazione con Chromium: stessa resa del telefono, nessuna libreria nativa. La tela elimina i metadati (posizione GPS compresa).
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { fine('Manca Playwright: npm i -D playwright && npx playwright install chromium'); }
function leggi(f) {
  const ext = extname(f).toLowerCase(); const p = join(SRC, f);
  if (!HEIC.includes(ext)) return { bytes: readFileSync(p), mime: MIME[ext] };
  const t = join(mkdtempSync(join(tmpdir(), 'heic-')), 'x.jpg');
  try { execFileSync('convert', [p, '-auto-orient', '-quality', '95', t]); } catch { throw new Error('file HEIC: serve ImageMagick ("convert") oppure salva la foto come JPEG'); }
  return { bytes: readFileSync(t), mime: 'image/jpeg' };
}
// Metadati tolti senza ricomprimere. Ritorna i byte ripuliti, oppure null se il file va ridisegnato
// (foto ruotata via EXIF, struttura non riconosciuta): in quel caso ci pensa la tela, come sempre.
function ripulisciJpeg(b) {
  if (b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return null;
  const parti = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xFF) return null;
    const mk = b[i + 1];
    if (mk === 0xDA) { parti.push(b.subarray(i)); return Buffer.concat(parti); }   // dati dell'immagine: fino alla fine
    const len = b.readUInt16BE(i + 2); if (len < 2 || i + 2 + len > b.length) return null;
    const seg = b.subarray(i, i + 2 + len);
    if (mk === 0xE1 && seg.subarray(4, 10).toString('latin1') === 'Exif\0\0') {
      const t = seg.subarray(10); const le = t.subarray(0, 2).toString('latin1') === 'II';
      const u16 = o => (le ? t.readUInt16LE(o) : t.readUInt16BE(o)), u32 = o => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
      try { const ifd = u32(4), n = u16(ifd); for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (u16(e) === 0x0112 && u16(e + 8) > 1) return null; } } catch { return null; }
    }
    if (![0xE1, 0xED, 0xFE].includes(mk)) parti.push(seg);   // via EXIF/XMP, IPTC e commenti; restano profilo colore e tabelle
    i += 2 + len;
  }
  return null;
}
function ripulisciPng(b) {
  const FIRMA = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  if (b.length < 8 || !b.subarray(0, 8).equals(FIRMA)) return null;
  const parti = [FIRMA]; let i = 8;
  while (i + 12 <= b.length) {
    const len = b.readUInt32BE(i), tipo = b.subarray(i + 4, i + 8).toString('latin1'); if (i + 12 + len > b.length) return null;
    if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(tipo)) parti.push(b.subarray(i, i + 12 + len));
    i += 12 + len;
    if (tipo === 'IEND') return Buffer.concat(parti);
  }
  return null;
}
const ripulisci = (bytes, mime) => (mime === 'image/jpeg' ? ripulisciJpeg(bytes) : mime === 'image/png' ? ripulisciPng(bytes) : null);
const browser = lavori.length && !SOLO_VERIFICA ? await chromium.launch() : null;
const page = browser ? await browser.newPage() : null;
const dati = {}, immagini = [], stato = {};
const perContenuto = new Map();
for (const { m, f } of lavori) {
  try {
    const src = leggi(f); const shaSrc = sha(src.bytes);
    const mappa = m.tipo === 'mappa' || m.tipo === 'documento'; const lato = mappa ? P.latoMappa : m.tipo === 'piatto' ? P.latoPiatto : P.latoFoto;
    const firma = `${shaSrc}|${m.tipo}|${lato}|${mappa ? P.qMappa + '|corto' : P.qFoto}`;
    if (perContenuto.has(shaSrc) && perContenuto.get(shaSrc) !== m.media_id) rep.doppioni.push(`${m.media_id} e ${perContenuto.get(shaSrc)} usano la stessa immagine: nel pacchetto i dati compaiono una volta sola.`);
    perContenuto.set(shaSrc, perContenuto.get(shaSrc) || m.media_id);
    if (SOLO_VERIFICA) { rep.elaborate.push({ media_id: m.media_id, file: f, tipo: m.tipo, sorgente_byte: src.bytes.length }); continue; }
    // Già ottimizzata? JPEG sempre; PNG solo per mappe e documenti (una foto in PNG conviene comunque portarla a JPEG).
    const pulita = HEIC.includes(extname(f).toLowerCase()) ? null : ripulisci(src.bytes, src.mime);
    const tieni = !!pulita && (src.mime === 'image/jpeg' || mappa) && pulita.length <= M.MAX_BYTE_IMMAGINE;
    const r = await page.evaluate(async ({ b64, mime, lato, latoLungo, mappa, q, senzaAlfa, tieni }) => {
      const img = new Image(); img.src = `data:${mime};base64,${b64}`;
      await img.decode();
      let w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) { w = 1600; h = 1200; }                       // SVG senza dimensioni proprie
      // Foto e piatti: il limite vale per il lato lungo. Mappe e documenti: per il lato corto, perché uno screenshot alto e stretto
      // (voucher, mappa a scorrimento) ridotto sul lato lungo diventerebbe illeggibile; il lato lungo ha solo un tetto di sicurezza.
      const k = mappa ? Math.min(1, lato / Math.min(w, h), latoLungo / Math.max(w, h)) : Math.min(1, lato / Math.max(w, h));
      const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      const out = async (tipo, qual) => { if (tipo === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); } else x.clearRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); const b = await new Promise(r => c.toBlob(r, tipo, qual)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return { mime: tipo, b64: btoa(s), byte: u.length }; };
      if (k === 1 && tieni) return { tieni: true, W, H };          // già entro il limite: nessuna ricompressione
      // Foto: JPEG. Mappe: PNG se resta leggera (testi e linee nitidi), altrimenti JPEG ad alta qualità.
      let o;
      if (mappa && senzaAlfa) { o = await out('image/png'); if (o.byte > 900 * 1024) o = await out('image/jpeg', q); }
      else o = await out('image/jpeg', q);
      return { ...o, W, H };
    }, { b64: src.bytes.toString('base64'), mime: src.mime, lato, latoLungo: LATO_LUNGO_MAPPA, mappa, q: mappa ? P.qMappa : P.qFoto, senzaAlfa: src.mime !== 'image/jpeg', tieni });
    if (r.tieni) { r.b64 = pulita.toString('base64'); r.mime = src.mime; }
    const bytes = Buffer.from(r.b64, 'base64'); const h = sha(bytes);
    if (bytes.length > M.MAX_BYTE_IMMAGINE) throw new Error(`risultato di ${kB(bytes.length)}, oltre il limite dell'app`);
    dati[h] = r.b64;
    immagini.push({ media_id: m.media_id, sha256: h, mime: r.mime, larghezza: r.W, altezza: r.H, byte: bytes.length });
    stato[m.media_id] = { firma, sha256: h, file: f };
    rep.elaborate.push({ media_id: m.media_id, file: f, tipo: m.tipo, sorgente_byte: src.bytes.length, byte: bytes.length, larghezza: r.W, altezza: r.H, mime: r.mime, invariata: !!r.tieni, cambiata: !prec.media[m.media_id] || prec.media[m.media_id].firma !== firma });
  } catch (e) { rep.errori.push(`${m.media_id} (${f}): ${e.message}`); }
}
if (browser) await browser.close();

// 5. pacchetto
const adesso = new Date();
const revisione = adesso.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const tutteCiSono = immagini.length === richiesti.length;
let scelte = immagini;
if (INCREMENTALE) scelte = immagini.filter(i => rep.elaborate.find(e => e.media_id === i.media_id).cambiata);
const completo = !INCREMENTALE && tutteCiSono;
const pacchetto = {
  tipo: 'immagini', app: 'travel-assistant', versione_pacchetto: M.VERSIONE_PACCHETTO_IMMAGINI,
  id_viaggio: arch.id_viaggio, revisione, creato_il: adesso.toISOString(), completo,
  manifesto: immagini.map(i => ({ media_id: i.media_id, sha256: i.sha256 })),
  immagini: scelte, dati: Object.fromEntries([...new Set(scelte.map(i => i.sha256))].map(h => [h, dati[h]])),
};
const righe = [];
const sez = (t, l) => { if (l.length) { righe.push('', `## ${t} (${l.length})`, ...l.map(x => `- ${x}`)); } };
righe.push(`# Resoconto del pacchetto immagini`, '', `- Viaggio: ${arch.id_viaggio}`, `- Revisione: ${revisione}`, `- Tipo: ${SOLO_VERIFICA ? 'sola verifica, nessun file scritto' : INCREMENTALE ? 'incrementale' : completo ? 'completo' : 'INCOMPLETO (mancano immagini richieste)'}`,
  `- Immagini richieste dall'archivio: ${richiesti.length}`, `- Elaborate: ${rep.elaborate.length}`, `- Nel pacchetto: ${SOLO_VERIFICA ? 0 : scelte.length}`);
let nomeFile = '';
if (!SOLO_VERIFICA) {
  const testo = JSON.stringify(pacchetto);
  const ctl = M.validateImagePackage(JSON.parse(testo), { idViaggio: arch.id_viaggio });
  if (!ctl.ok) fine('Errore interno: il pacchetto prodotto non supera i controlli dell\'app:\n- ' + ctl.errori.join('\n- '));
  for (const i of scelte) if (sha(Buffer.from(pacchetto.dati[i.sha256], 'base64')) !== i.sha256) fine('Errore interno: impronta non corrispondente per ' + i.media_id);
  righe.push(`- Dimensione del file: ${(testo.length / 1024 / 1024).toFixed(2)} MB`, `- Peso delle immagini: ${kB(scelte.reduce((s, i) => s + i.byte, 0))} (sorgenti: ${kB(rep.elaborate.reduce((s, e) => s + e.sorgente_byte, 0))})`);
  if (scelte.length) {
    mkdirSync(OUT, { recursive: true });
    nomeFile = `immagini-${arch.id_viaggio}-${revisione}${INCREMENTALE ? '-incrementale' : ''}.json`;
    writeFileSync(join(OUT, nomeFile), testo);
    writeFileSync(statoFile, JSON.stringify({ id_viaggio: arch.id_viaggio, revisione, media: { ...(INCREMENTALE ? prec.media : {}), ...stato } }, null, 1));
    righe.push(`- File: ${nomeFile}`);
  } else righe.push('- Nessuna immagine nuova o cambiata: nessun file scritto.');
}
sez('Mancanti nella cartella', rep.mancanti); sez('Errori di elaborazione', rep.errori); sez('Senza fonte né attribuzione', rep.senza_attribuzione);
sez('Trovate con un nome diverso da APP_MEDIA', rep.nome_diverso); sez('Stessa immagine per più media', rep.doppioni);
sez('In APP_MEDIA ma non usate dall\'archivio', rep.non_richieste); sez('File nella cartella non citati da APP_MEDIA', rep.non_utilizzate);
if (rep.elaborate.length && !SOLO_VERIFICA) { righe.push('', '## Immagini elaborate', '', '| media_id | file | tipo | sorgente | risultato | dimensioni | nel pacchetto |', '|---|---|---|---|---|---|---|');
  for (const e of rep.elaborate) righe.push(`| ${e.media_id} | ${e.file} | ${e.tipo} | ${kB(e.sorgente_byte)} | ${kB(e.byte)} ${e.mime.replace('image/', '')}${e.invariata ? ' (non ricompressa)' : ''} | ${e.larghezza}×${e.altezza} | ${scelte.some(i => i.media_id === e.media_id) ? 'sì' : 'no, invariata'} |`); }
const resoconto = righe.join('\n') + '\n';
if (!SOLO_VERIFICA) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, `resoconto-immagini-${arch.id_viaggio}-${revisione}.md`), resoconto); }
console.log(resoconto);
process.exit(rep.mancanti.length || rep.errori.length ? 2 : 0);
