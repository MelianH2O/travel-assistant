// Regressione: le funzioni collaudate su iPhone dalla 0.1 in poi.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { fillDescr } = L;
const URL = L.URL, DEMO = L.DEMO, OUT = L.WORK;
const VERSIONE = fs.readFileSync(path.join(L.REPO, 'docs/sw.js'), 'utf8').match(/const CACHE = '([^']+)'/)[1];
const results = [];
const check = (name, cond, extra='') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const dev = L.device();

async function ctx(dir, offline=false) {
  const c = await chromium.launchPersistentContext(dir, { ...dev, acceptDownloads: true, timezoneId: 'Europe/Rome', locale: 'it-IT' });
  await L.fixClock(c);
  if (offline) await c.setOffline(true);
  const p = c.pages()[0] || await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  return { c, p, errs };
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false });
async function chooseFile(p, selector, file) {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(selector)]);
  await fc.setFiles(file); await p.waitForTimeout(600);
}

(async () => {
  const dir = path.join(OUT, 'profile1'); fs.rmSync(dir, { recursive: true, force: true });
  // 1. prima apertura online
  let { c, p, errs } = await ctx(dir);
  await p.goto(URL); await p.waitForSelector('[data-act="load-demo"]');
  await shot(p, '01-benvenuto');
  await p.click('[data-act="load-demo"]'); await p.waitForSelector('.eyebrow');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForTimeout(800);
  check('SW controlla la pagina', await p.evaluate(() => !!navigator.serviceWorker.controller));
  const caches = await p.evaluate(async (v) => (await (await caches.open(v)).keys()).length, VERSIONE);
  check('Shell in cache', caches >= 12, caches + ' file');
  await c.close();

  // 2. offline: riapertura a freddo
  ({ c, p, errs } = await ctx(dir, true));
  await p.goto(URL + '#oggi'); await p.waitForSelector('h1');
  const h1 = await p.textContent('h1'); const eb = await p.textContent('.eyebrow');
  check('Offline: Oggi si apre', !!h1, `${h1} | ${eb}`);
  await shot(p, '02-oggi-offline');
  await p.click('#view [data-act="taxi"]'); await p.waitForSelector('.taxi-addr');
  check('Offline: modalità tassista con indirizzo cinese', (await p.textContent('.taxi-addr')).includes('号') || (await p.textContent('.taxi-addr')).includes('號'), await p.textContent('.taxi-addr'));
  await shot(p, '03-tassista');
  await p.click('.overlay .tools [data-act="close-overlay"]');
  await p.goto(URL + '#programma/2026-11-30'); await p.waitForTimeout(300);
  // 0.10.0: nel giorno di trasferimento gli hotel compaiono una volta sola, nelle card di check-out e check-in
  check('Offline: giorno di trasferimento con check-out e check-in collegati ai due hotel, senza scheda ripetuta in fondo', await p.locator('.acard[data-ruolo="checkout"][data-hotel="D1"]').count() === 1 && await p.locator('.acard[data-ruolo="checkin"][data-hotel="D2"] a[href="#hotel/D2"]').count() >= 1 && (await p.textContent('.acard[data-ruolo="checkin"]')).includes('Hotel Esempio Porto') && await p.locator('#prog-hotel').count() === 0);
  await shot(p, '04-programma-trasferimento');
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('#conv-amt');
  await p.click('[data-act="conv-from"][data-cur="CNY"]'); await p.fill('#conv-amt', '80');
  const conv = await p.textContent('#conv-out');
  check('Offline: 80 CNY = 10,00 EUR (tasso demo 8)', conv.includes('10,00'), conv.replace(/\s+/g,' ').trim());
  await shot(p, '05-convertitore');
  // spesa offline
  await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo');
  await p.fill('#f-importo', '35,50'); await fillDescr(p, 'Dim sum test');
  await p.click('[data-act="form-chip"][data-field="valuta"][data-val="CNY"]');
  await shot(p, '06-nuova-spesa');
  await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(500);
  check('Offline: spesa salvata', (await p.textContent('#view')).includes('Dim sum test'));
  // spesa non valida
  await p.goto(URL + '#spesa/nuova'); await p.fill('#f-importo', 'abc'); await p.click('[data-act="save-spesa"]');
  check('Importo non valido rifiutato', (await p.textContent('#f-error')).includes('importo valido'));
  await c.close();

  // 3. riapertura offline: spesa conservata
  ({ c, p, errs } = await ctx(dir, true));
  await p.goto(URL + '#soldi/spese'); await p.waitForTimeout(500);
  check('Offline dopo chiusura: spesa conservata', (await p.textContent('#view')).includes('Dim sum test'));
  await p.goto(URL + '#soldi/riepilogo'); await p.waitForTimeout(300);
  check('Riepilogo: 35,50 CNY ≈ 4,44 EUR', (await p.textContent('#view')).includes('4,44'));
  await shot(p, '07-riepilogo');
  // import archivio aggiornato
  await p.goto(URL + '#archivio'); await p.waitForTimeout(300);
  await chooseFile(p, '#view [data-act="import-archive"]', DEMO + 'viaggio-demo-v2.json');
  check('Import v2 riuscito', (await p.textContent('#view')).includes('Archivio importato'));
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(300);
  check('Programma aggiornato a v2', (await p.textContent('#view')).includes('[V2]'));
  await p.goto(URL + '#soldi/spese'); await p.waitForTimeout(300);
  check('Spese intatte dopo import', (await p.textContent('#view')).includes('Dim sum test'));
  // JSON rotto
  await p.goto(URL + '#archivio'); await p.waitForTimeout(300);
  await chooseFile(p, '#view [data-act="import-archive"]', DEMO + 'test-json-rotto.json');
  check('JSON rotto: rifiutato con messaggio', (await p.textContent('#view')).includes('non è JSON valido'));
  await shot(p, '08-json-rotto');
  await chooseFile(p, '#view [data-act="import-archive"]', DEMO + 'test-struttura-errata.json');
  const t = await p.textContent('#view');
  check('Struttura errata: rifiutata con errori puntuali', t.includes('INESISTENTE') && t.includes('duplicata'));
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(300);
  check('Dopo file errati archivio v2 ancora attivo', (await p.textContent('#view')).includes('[V2]'));
  // torna al precedente
  await p.goto(URL + '#archivio'); await p.waitForTimeout(300);
  await p.click('[data-act="restore-prev"]'); await p.waitForTimeout(300);
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(300);
  check('Ripristino archivio precedente', !(await p.textContent('#view')).includes('[V2]'));
  // backup
  await p.goto(URL + '#archivio'); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]);
  const bpath = path.join(OUT, 'backup.json'); await dl.saveAs(bpath);
  const b = JSON.parse(fs.readFileSync(bpath, 'utf8'));
  check('Backup esportato', b.tipo === 'backup' && b.spese.length === 1, dl.suggestedFilename());
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-csv"]')]);
  const csvp = path.join(OUT, 'spese.csv'); await dl2.saveAs(csvp);
  check('CSV con colonne della scheda SPESE', fs.readFileSync(csvp, 'utf8').split('\n')[0].includes('id_spesa;data_locale;ora_locale;localita;categoria'));
  await shot(p, '09-archivio');
  check('Nessun errore JS', errs.length === 0, errs.join(' | '));
  await c.close();

  // 4. telefono "nuovo": ripristino backup
  const dir2 = path.join(OUT, 'profile2'); fs.rmSync(dir2, { recursive: true, force: true });
  ({ c, p, errs } = await ctx(dir2));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForTimeout(500);
  await p.goto(URL + '#archivio'); await p.waitForTimeout(300);
  await chooseFile(p, '[data-act="restore-backup"]', bpath);
  await p.click('[data-act="restore-confirm"][data-arch="0"]'); await p.waitForTimeout(500);
  check('Ripristino backup: 1 spesa aggiunta', (await p.textContent('#view')).includes('1 spese aggiunte'));
  await chooseFile(p, '[data-act="restore-backup"]', bpath);
  await p.click('[data-act="restore-confirm"][data-arch="0"]'); await p.waitForTimeout(500);
  check('Secondo ripristino: nessun duplicato', (await p.textContent('#view')).includes('0 spese aggiunte'));
  await p.goto(URL + '#frasi'); await p.waitForTimeout(300); await shot(p, '10-frasario');
  await p.goto(URL + '#emergenze'); await p.waitForTimeout(300); await shot(p, '11-emergenze');
  await p.goto(URL + '#hotel/D1'); await p.waitForTimeout(300); await shot(p, '12-hotel');
  // 5. traduttore + elimina in alto
  await c.grantPermissions(['clipboard-read','clipboard-write'], { origin: 'http://localhost:8766' });
  await p.goto(URL + '#frasi'); await p.waitForSelector('#tr-text');
  await p.fill('#tr-text', 'Buonasera');
  let navUrl = null; p.on('request', r => { if (r.url().startsWith('shortcuts:')) navUrl = r.url(); });
  const href = await p.evaluate(() => new Promise(res => { const o = Object.getOwnPropertyDescriptor(Location.prototype, 'href'); res(null); }));
  await p.evaluate(() => navigator.clipboard.writeText('晚上好'));
  await p.click('[data-act="tr-paste"]'); await p.waitForSelector('.phrase-main');
  check('Traduttore: incolla mostra traduzione grande', (await p.textContent('.phrase-main')).includes('晚上好'));
  await shot(p, '13-traduzione');
  await p.click('[data-act="my-phrase-save"]'); await p.waitForTimeout(400);
  check('Frase salvata in Le mie frasi', (await p.textContent('#view')).includes('Le mie frasi') && (await p.textContent('#view')).includes('Buonasera'));
  await p.reload(); await p.waitForTimeout(600); await p.goto(URL + '#frasi'); await p.waitForTimeout(300);
  check('Frase personale persiste', (await p.textContent('#view')).includes('晚上好'));
  await shot(p, '14-frasario');
  await p.goto(URL + '#soldi/spese'); await p.waitForTimeout(300);
  await p.click('#view a.row'); await p.waitForSelector('[data-act="delete-spesa"]');
  const box = await p.locator('[data-act="delete-spesa"]').boundingBox();
  check('Elimina visibile in alto senza scorrere', box && box.y < 200, JSON.stringify(box));
  await shot(p, '15-modifica-spesa');
  await p.click('[data-act="delete-spesa"]'); await p.click('[data-act="delete-spesa"]'); await p.waitForTimeout(400);
  check('Spesa eliminata', !(await p.textContent('#view')).includes('Dim sum test'));
  await c.close();

  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
