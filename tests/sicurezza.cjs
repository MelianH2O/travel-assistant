// Sicurezza e robustezza (rilievi della revisione 0.2.1). Richiede backup.json prodotto da regressione.cjs.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const L = require('./lib.cjs');
const { fillDescr } = L;
const URL = L.URL; const T = L.WORK; const F = L.fixtures();
const out = []; const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`);
const dev = L.device();
async function choose(p, sel, f) { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(sel)]); await fc.setFiles(f); await p.waitForTimeout(500); }
const idb = (p, store, key) => p.evaluate(([store, key]) => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const s = q.result.transaction(store).objectStore(store); const g = key ? s.get(key) : s.getAll(); g.onsuccess = () => r(g.result); }; }), [store, key]);
async function ctx(name, url = URL) {
  const dir = path.join(T, name); fs.rmSync(dir, { recursive: true, force: true });
  const c = await chromium.launchPersistentContext(dir, { ...dev, acceptDownloads: true });
  await L.fixClock(c);
  const p = c.pages()[0]; const errs = []; p.on('pageerror', e => errs.push(e.message));
  return { c, p, errs };
}
(async () => {
  // R10 + R1
  let { c, p, errs } = await ctx('n1');
  let loads = 0; p.on('load', () => loads++);
  await p.goto(URL); await p.waitForTimeout(2500);
  check('R10 primo avvio senza ricarica automatica', loads === 1, `load=${loads}`);
  check('R1 "Ripristina da backup" nella schermata iniziale', await p.locator('[data-act="restore-backup"]').count() === 1);
  await choose(p, '[data-act="restore-backup"]', path.join(T, 'backup.json'));
  check('R1 pannello con "Ripristina tutto" su telefono vuoto', await p.locator('[data-act="restore-confirm"][data-arch="1"]').count() === 1);
  await p.click('[data-act="restore-confirm"][data-arch="1"]'); await p.waitForTimeout(700);
  const sp = await idb(p, 'spese');
  check('R1 ripristino completo: archivio + spese', !!(await idb(p, 'kv', 'archivio')) && sp.length === 1 && (await p.textContent('#view')).includes('Archivio ripristinato'));
  // R2
  await p.goto(URL + '#archivio'); await choose(p, '#view [data-act="import-archive"]', F.evil);
  let t = await p.textContent('#view');
  check('R2 URL javascript: rifiutato', t.includes('URL non consentito'));
  check('R2 attributo lang malevolo rifiutato', t.includes('codice html'));
  await choose(p, '#view [data-act="import-archive"]', F.evilLang);
  check('R2 file con solo lang malevolo rifiutato', (await p.textContent('#view')).includes('non valido'));
  await p.goto(URL + '#frasi'); await p.waitForTimeout(300);
  check('R2 nessun attributo iniettato nel DOM', await p.locator('[data-pwned]').count() === 0);
  // R3 / R8
  await p.goto(URL + '#archivio'); await choose(p, '#view [data-act="import-archive"]', F.bad2);
  t = await p.textContent('#view');
  check('R3 EUR diverso da 1 rifiutato', t.includes('Cambio EUR: deve valere 1'));
  check('R3 valuta duplicata rifiutata', t.includes('presente due volte'));
  check('R8 data inesistente 2026-02-30 rifiutata', t.includes('2026-02-30'));
  check('R2 elemento null in documenti rifiutato', t.includes('Documento n.'));
  await choose(p, '#view [data-act="import-archive"]', F.inf);
  check('R3 tasso "Infinity" rifiutato', (await p.textContent('#view')).includes('non valido'));
  await p.goto(URL + '#soldi/converti'); await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.fill('#rate-val', '8,5'); await p.click('[data-act="rate-save"]');
  await p.goto(URL + '#archivio'); await choose(p, '#view [data-act="import-archive"]', F.altro);
  await p.goto(URL + '#soldi/converti'); await p.click('[data-act="conv-from"][data-cur="CNY"]'); await p.fill('#conv-amt', '75');
  check('R3 tasso manuale del viaggio demo NON applicato al nuovo viaggio (75 CNY = 10,00 EUR)', (await p.textContent('#conv-out')).includes('10,00'));
  await p.goto(URL + '#archivio'); await p.click('[data-act="restore-prev"]'); await p.waitForTimeout(300);
  await p.goto(URL + '#soldi/converti'); await p.click('[data-act="conv-from"][data-cur="CNY"]'); await p.fill('#conv-amt', '85');
  check('R3 tasso manuale torna valido sul suo viaggio (85 CNY = 10,00 EUR a 8,5)', (await p.textContent('#conv-out')).includes('10,00'));
  check('R3 tasso manuale etichettato', (await p.textContent('#view')).includes('manuale'));
  // R4
  await p.goto(URL + '#archivio');
  p.once('download', d => d.cancel());
  await p.click('[data-act="export-backup"]'); await p.waitForTimeout(800);
  let imp = await idb(p, 'kv', 'impostazioni');
  check('R4 esportazione avviata NON conta come backup', !imp.ultimo_backup && !!imp.ultima_esportazione);
  check('R4 richiesta di conferma mostrata', await p.locator('[data-act="backup-saved"]').count() === 1);
  await p.click('[data-act="backup-saved"]'); await p.waitForTimeout(300);
  imp = await idb(p, 'kv', 'impostazioni');
  check('R4 backup confermato registrato', imp.ultimo_backup === imp.ultima_esportazione);
  // R5
  await p.goto(URL + '#spesa/nuova'); await p.fill('#f-importo', '12'); await fillDescr(p, 'doppio');
  await p.evaluate(() => { const b = document.querySelector('[data-act="save-spesa"]'); b.click(); b.click(); b.click(); });
  await p.waitForTimeout(800);
  check('R5 tre tocchi = una spesa', (await idb(p, 'spese')).filter(s => s.descrizione === 'doppio').length === 1);
  // R9
  await p.goto(URL + '#spesa/nuova'); await p.fill('#f-importo', '1'); await fillDescr(p, '=HYPERLINK("http://x","y")'); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(500);
  await p.goto(URL + '#archivio');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-csv"]')]);
  const csvp = path.join(T, 'n.csv'); await dl.saveAs(csvp);
  check('R9 formula neutralizzata nel CSV', fs.readFileSync(csvp, 'utf8').includes(`"'=HYPERLINK(`));
  // R6
  await choose(p, '[data-act="restore-backup"]', F.badBackup);
  t = await p.textContent('#view');
  check('R6 backup malformato rifiutato (versione/app)', t.includes('non è un backup'));
  const bb = JSON.parse(fs.readFileSync(path.join(T, 'backup.json'), 'utf8'));
  const bad = JSON.parse(JSON.stringify(bb)); bad.spese.push({ ...bad.spese[0] }); bad.spese.push({ ...bad.spese[0], id: 'x2', data_locale: '2026-13-01', valuta: 'xx', importo_originale: 'Infinity' });
  fs.writeFileSync(path.join(T, 'bad3.json'), JSON.stringify(bad));
  await choose(p, '[data-act="restore-backup"]', path.join(T, 'bad3.json'));
  t = await p.textContent('#view');
  check('R6 duplicati, date, valute, importi non validi rifiutati', t.includes('presente due volte') && t.includes('2026-13-01') && t.includes('valuta "xx"') && t.includes('importo non valido'));
  const old = JSON.parse(JSON.stringify(bb)); old.impostazioni = { cambi_manuali: { CNY: { unita_per_1_eur: 7.9, data: '2026-11-28' } } };
  fs.writeFileSync(path.join(T, 'old02.json'), JSON.stringify(old));
  await choose(p, '[data-act="restore-backup"]', path.join(T, 'old02.json'));
  check('R6 backup della 0.2 (cambi manuali vecchio formato) accettato', await p.locator('[data-act="restore-confirm"]').count() > 0);
  await p.click('[data-act="restore-cancel"]');
  // R7
  await p.goto(URL + '#hotel/D3'); await p.click('#view [data-act="taxi"]'); await p.waitForSelector('.taxi-addr');
  check('R7 avviso indirizzo non verificato in modalità tassista', (await p.textContent('#overlay')).includes('NON verificato'));
  await p.screenshot({ path: path.join(T, '16-taxi-warn.png') });
  const stati = await p.evaluate(async () => { const M = await import('./js/model.js'); return ['verificato', ' Verificato ', 'non ancora verificato', 'Da verificare', 'verificato? no', 'Confermato dal voucher', ''].map(x => M.addressVerified({ stato_indirizzo: x })); });
  check('Stati indirizzo espliciti: solo "verificato" conta', JSON.stringify(stati) === JSON.stringify([true, true, false, false, false, false, false]), JSON.stringify(stati));
  check('Nessun errore JS', errs.length === 0, errs.join(' | '));
  await c.close();

  // R11
  const tmp = path.join(T, 'repo-copy'); fs.rmSync(tmp, { recursive: true, force: true });
  execSync(`cp -r ${L.REPO} ${tmp} && rm -rf ${tmp}/.git ${tmp}/.termini-privati`);
  const run = () => { try { execSync(`node ${tmp}/tools/verifica-pubblicazione.mjs`, { stdio: 'pipe' }); return 0; } catch (e) { return e.status; } };
  check('R11 repository pulito: controllo superato', run() === 0);
  fs.copyFileSync(path.join(T, 'backup.json'), path.join(tmp, 'docs/demo/immagine.json'));
  check('R11 backup rinominato bloccato', run() === 1); fs.rmSync(path.join(tmp, 'docs/demo/immagine.json'));
  fs.copyFileSync(F.altro, path.join(tmp, 'docs/demo/dati.json'));
  check('R11 archivio non dimostrativo bloccato', run() === 1); fs.rmSync(path.join(tmp, 'docs/demo/dati.json'));
  fs.writeFileSync(path.join(tmp, 'note.md'), 'prenotazione ' + '12345' + '67890123');
  check('R11 codice prenotazione lungo bloccato', run() === 1); fs.rmSync(path.join(tmp, 'note.md'));
  fs.writeFileSync(path.join(tmp, '.termini-privati'), 'Fiume\n');
  check('R11 termine privato bloccato', run() === 1); fs.rmSync(path.join(tmp, '.termini-privati'));
  // 0.12.0: anche le immagini dimostrative vengono esaminate. Una "foto" con EXIF, anche se infilata nel pacchetto demo, è bloccata.
  const pd = path.join(tmp, 'docs/demo/immagini-demo.json'); const pacchetto = JSON.parse(fs.readFileSync(pd, 'utf8'));
  const base = Buffer.from(pacchetto.dati[pacchetto.immagini[0].sha256], 'base64');
  const exif = Buffer.concat([Buffer.from([0xFF, 0xE1, 0x00, 0x08]), Buffer.from('Exif\0\0')]);
  const conExif = Buffer.concat([base.subarray(0, 2), exif, base.subarray(2)]);
  const h = require('crypto').createHash('sha256').update(conExif).digest('hex');
  const { larghezza, altezza } = pacchetto.immagini[0];
  pacchetto.immagini.push({ media_id: 'M98', sha256: h, mime: 'image/jpeg', larghezza, altezza, byte: conExif.length }); pacchetto.dati[h] = conExif.toString('base64');
  fs.writeFileSync(pd, JSON.stringify(pacchetto));
  check('R11 immagine demo con metadati EXIF bloccata', run() === 1);
  console.log(out.join('\n'));
  process.exit(out.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(1); });
