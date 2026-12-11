#!/usr/bin/env node
// Controllo prima della pubblicazione: blocca dati reali, backup ed export anche se rinominati.
// Uso: node tools/verifica-pubblicazione.mjs   (esce con codice 1 se trova problemi)
// Termini privati facoltativi (cognomi, codici prenotazione…): variabile TERMINI_PRIVATI separata da virgole,
// oppure file locale .termini-privati (uno per riga, escluso da git). Non vanno MAI scritti nel repository.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, extname, basename } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP_DIRS = new Set(['.git', 'node_modules']);
const ESTENSIONI_SITO = new Set(['.html', '.css', '.js', '.webmanifest', '.png', '.json', '']);
const TESTO = new Set(['.html', '.css', '.js', '.mjs', '.cjs', '.webmanifest', '.json', '.md', '.gs', '.yml', '.txt', '.csv', '']);
const problemi = [];

function* files(dir) {
  for (const n of readdirSync(dir)) {
    if (SKIP_DIRS.has(n)) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p); else yield p;
  }
}

const termini = [
  ...(process.env.TERMINI_PRIVATI || '').split(','),
  ...(existsSync(join(ROOT, '.termini-privati')) ? readFileSync(join(ROOT, '.termini-privati'), 'utf8').split('\n') : []),
].map(t => t.trim().toLowerCase()).filter(t => t.length >= 3);

// 0.12.0: anche le immagini dimostrative vengono esaminate, non solo il testo. Devono essere poche, piccole,
// senza metadati (EXIF, commenti, testi incorporati) e coerenti con la loro impronta: una fotografia o un
// documento reale, anche rinominato, non passa.
const LIMITE_DEMO = { immagini: 12, byte: 400_000, lato: 2000 };
function controllaImmaginiDemo(j) {
  const errori = [];
  const imgs = Array.isArray(j.immagini) ? j.immagini : [];
  if (imgs.length > LIMITE_DEMO.immagini) errori.push(`pacchetto demo con ${imgs.length} immagini (massimo ${LIMITE_DEMO.immagini}).`);
  const dati = j.dati && typeof j.dati === 'object' ? j.dati : {};
  if (Object.keys(dati).some(h => !imgs.some(i => i.sha256 === h))) errori.push('pacchetto demo con dati non dichiarati nel manifesto.');
  for (const i of imgs) {
    const id = i.media_id || '?';
    if (!['image/jpeg', 'image/png'].includes(i.mime)) { errori.push(`immagine demo ${id}: tipo "${i.mime}" non ammesso.`); continue; }
    let b; try { b = Buffer.from(String(dati[i.sha256] || ''), 'base64'); } catch { b = Buffer.alloc(0); }
    if (!b.length) { errori.push(`immagine demo ${id}: dati mancanti.`); continue; }
    if (createHash('sha256').update(b).digest('hex') !== i.sha256) errori.push(`immagine demo ${id}: impronta non corrispondente.`);
    if (b.length > LIMITE_DEMO.byte || i.byte > LIMITE_DEMO.byte) errori.push(`immagine demo ${id}: ${b.length} byte (massimo ${LIMITE_DEMO.byte}).`);
    if (i.larghezza > LIMITE_DEMO.lato || i.altezza > LIMITE_DEMO.lato) errori.push(`immagine demo ${id}: ${i.larghezza}×${i.altezza} (massimo ${LIMITE_DEMO.lato} px).`);
    const jpeg = b[0] === 0xFF && b[1] === 0xD8, png = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
    if (i.mime === 'image/jpeg' && !jpeg) errori.push(`immagine demo ${id}: non è un JPEG.`);
    if (i.mime === 'image/png' && !png) errori.push(`immagine demo ${id}: non è un PNG.`);
    if (jpeg) {   // segmenti applicativi (EXIF, XMP, ICC…) e commenti: una foto vera li ha, un'illustrazione generata no
      let k = 2, w = 0, h = 0;
      while (k + 4 <= b.length && b[k] === 0xFF) {
        const m = b[k + 1]; if (m === 0xD9 || m === 0xDA) break;
        const l = b.readUInt16BE(k + 2);
        const icc = m === 0xE2 && b.toString('latin1', k + 4, k + 15) === 'ICC_PROFILE';   // profilo colore del canvas: ammesso
        if (((m >= 0xE1 && m <= 0xEF) && !icc) || m === 0xFE) { errori.push(`immagine demo ${id}: contiene metadati (segmento ${m.toString(16)}).`); break; }
        if (m === 0xC0 || m === 0xC2) { h = b.readUInt16BE(k + 5); w = b.readUInt16BE(k + 7); }
        k += 2 + l;
      }
      if (w && (w !== i.larghezza || h !== i.altezza)) errori.push(`immagine demo ${id}: dimensioni dichiarate ${i.larghezza}×${i.altezza}, reali ${w}×${h}.`);
    }
    if (png) {   // blocchi di testo o EXIF nel PNG
      let k = 8;
      while (k + 8 <= b.length) {
        const l = b.readUInt32BE(k), t = b.toString('latin1', k + 4, k + 8);
        if (['tEXt', 'zTXt', 'iTXt', 'eXIf'].includes(t)) { errori.push(`immagine demo ${id}: contiene metadati (blocco ${t}).`); break; }
        if (t === 'IHDR') { const w = b.readUInt32BE(k + 8), h = b.readUInt32BE(k + 12); if (w !== i.larghezza || h !== i.altezza) errori.push(`immagine demo ${id}: dimensioni dichiarate ${i.larghezza}×${i.altezza}, reali ${w}×${h}.`); }
        if (t === 'IEND') break;
        k += 12 + l;
      }
    }
  }
  return errori;
}

for (const f of files(ROOT)) {
  const rel = relative(ROOT, f);
  if (rel === '.termini-privati') continue;
  const ext = extname(f).toLowerCase();
  const nelSito = rel.startsWith('docs/');

  if (nelSito && !ESTENSIONI_SITO.has(ext)) problemi.push(`${rel}: tipo di file non previsto nel sito.`);
  if (['.csv', '.xlsx', '.pdf', '.numbers', '.zip'].includes(ext)) problemi.push(`${rel}: export/documento non ammesso nel repository.`);
  // 0.10.0: nessuna fotografia nel repository. Sono ammesse solo le icone dell'app e le illustrazioni inventate della demo.
  if (['.jpg', '.jpeg', '.heic', '.heif', '.webp', '.gif', '.tif', '.tiff', '.bmp', '.avif'].includes(ext)) problemi.push(`${rel}: immagine non ammessa nel repository (le immagini del viaggio restano private).`);
  if (ext === '.png' && !rel.startsWith('docs/icons/')) problemi.push(`${rel}: immagine PNG fuori da docs/icons/.`);
  if (ext === '.svg' && !rel.startsWith('tools/demo-immagini/')) problemi.push(`${rel}: immagine SVG fuori da tools/demo-immagini/.`);
  if (!TESTO.has(ext)) continue;
  let txt = readFileSync(f, 'utf8');

  if (ext === '.json') {
    let j;
    try { j = JSON.parse(txt); } catch { if (!basename(f).startsWith('test-')) problemi.push(`${rel}: JSON non valido (solo i file "test-*" possono esserlo).`); j = null; }
    if (j && typeof j === 'object') {
      if (j.tipo === 'immagini' || (j.dati && j.immagini)) {
        if (rel !== 'docs/demo/immagini-demo.json' || j.id_viaggio !== 'demo') problemi.push(`${rel}: PACCHETTO IMMAGINI non ammesso (solo quello dimostrativo in docs/demo/).`);
        else { for (const e of controllaImmaginiDemo(j)) problemi.push(`${rel}: ${e}`); txt = JSON.stringify({ ...j, dati: null }); }   // i dati codificati non sono testo da esaminare
      }
      if (j.tipo === 'backup' || 'spese' in j || 'frasi_personali' in j) problemi.push(`${rel}: sembra un BACKUP con spese personali.`);
      const isArchivio = Array.isArray(j.giorni) || Array.isArray(j.hotel);
      if (isArchivio && j.dimostrativo !== true) problemi.push(`${rel}: archivio di viaggio senza "dimostrativo": true.`);
      if (isArchivio && !rel.startsWith('docs/demo/')) problemi.push(`${rel}: archivio fuori da docs/demo/.`);
    }
  }
  // indizi di dati reali nei file di testo
  const emails = txt.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
  for (const e of emails) if (!/noreply@anthropic\.com$/i.test(e)) problemi.push(`${rel}: indirizzo email "${e}".`);
  for (const m of txt.match(/(?<![\w.])\d{9,}(?![\w.])/g) || []) problemi.push(`${rel}: numero lungo "${m}" (codice prenotazione o telefono?).`);
  if (/\bPIN\s*[:=]\s*\d{3,}/i.test(txt)) problemi.push(`${rel}: contiene un PIN.`);
  if (/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/.test(txt) && /IBAN/i.test(txt)) problemi.push(`${rel}: possibile IBAN.`);
  const low = txt.toLowerCase();
  for (const t of termini) if (low.includes(t)) problemi.push(`${rel}: contiene un termine privato.`);
}

if (problemi.length) {
  console.error('PUBBLICAZIONE BLOCCATA:\n- ' + [...new Set(problemi)].join('\n- '));
  process.exit(1);
}
console.log(`Controllo superato${termini.length ? ` (${termini.length} termini privati controllati)` : ''}.`);
