#!/usr/bin/env node
// Controllo prima della pubblicazione: blocca dati reali, backup ed export anche se rinominati.
// Uso: node tools/verifica-pubblicazione.mjs   (esce con codice 1 se trova problemi)
// Termini privati facoltativi (cognomi, codici prenotazione…): variabile TERMINI_PRIVATI separata da virgole,
// oppure file locale .termini-privati (uno per riga, escluso da git). Non vanno MAI scritti nel repository.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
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
        else txt = JSON.stringify({ ...j, dati: null });   // i dati codificati non sono testo da esaminare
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
