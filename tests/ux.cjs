// UX 0.4.0: nuova home, "Fatto", spesa rapida, collegamenti contestuali, compatibilità schema 1.0.
const { chromium } = require('playwright');
const path = require('path');
const L = require('./lib.cjs');
const { URL, DEMO, WORK } = L;
const R = L.results(); const check = R.check;
const dev = L.device();
const errs = [];

async function apri(b, ora, { archivio = null } = {}) {
  const c = await b.newContext({ ...dev, acceptDownloads: true });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  if (archivio) await L.chooseFile(p, '[data-act="import-archive"]', archivio);
  else await p.click('[data-act="load-demo"]');
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  return { c, p };
}
const testo = p => p.textContent('#view');

(async () => {
  const b = await chromium.launch();

  // 1. Giornata normale
  let { c, p } = await apri(b, '2026-11-28T10:00:00+08:00');
  let t = await testo(p);
  check('Home: intestazione con data, giorno X di Y e città', t.includes('28 novembre') && t.includes('Giorno 3 di 13') && (await p.textContent('h1')) === 'Guangzhou');
  check('Home: pulsante SOS verso le emergenze', await p.locator('.home-head a.sos[href="#emergenze"]').count() === 1);
  check('Home: prossima attività "Quartiere storico" in corso', (await p.textContent('.next')).includes('Quartiere storico') && (await p.textContent('.next')).includes('Adesso'));
  check('Home: 4 azioni rapide (Converti, Spesa, Traduci, App)', (await p.locator('.quick4 a').allTextContents()).map(s => s.trim()).join(',') === 'Converti,Spesa,Traduci,App');
  check('Home: hotel di stanotte con Tassista, Mappa e Dettagli', (await p.textContent('.hotel-c')).includes('Hotel Dimostrativo Fiume') && await p.locator('.hotel-c [data-act="taxi"]').count() === 1 && (await p.textContent('.hotel-c')).includes('Mappa') && (await p.textContent('.hotel-c')).includes('Dettagli'));
  check('Home: avviso indirizzo non verificato (hotel e attività)', await p.locator('.hotel-c .addr-warn').count() === 1 && await p.locator('.next .addr-warn').count() === 1);
  check('Home: niente programma completo né anteprima di domani', !t.includes('Mattina: quartiere storico') && !t.includes('Domani'));
  check('Home: riga di stato discreta verso Archivio', await p.locator('a.status-line[href="#archivio"]').count() === 1);
  const hrefs = await p.$$eval('#view a', as => as.map(a => a.getAttribute('href')));
  check('Home: nessun collegamento senza destinazione', hrefs.every(h => h && h !== '#' && !/^javascript:/i.test(h)), hrefs.filter(h => !h || h === '#').join(','));
  // tassista per attività
  await p.click('.next [data-act="taxi-att"]'); await p.waitForSelector('.taxi-addr');
  check('Tassista per attività: indirizzo locale e avviso NON verificato', (await p.textContent('.taxi-addr')).includes('老街') && (await p.textContent('#overlay')).includes('NON verificato'));
  await p.click('.overlay .tools [data-act="close-overlay"]');
  // Fatto
  await p.click('.next [data-act="done"]'); await p.waitForTimeout(300);
  check('Fatto: passa alla successiva (Pranzo dim sum) con "Annulla"', (await p.textContent('.next')).includes('Pranzo dim sum') && await p.locator('.undo button').count() === 1);
  await p.reload(); await p.waitForSelector('.home-head');
  check('Fatto: resta dopo la riapertura', (await p.textContent('.next')).includes('Pranzo dim sum'));
  const kv = await L.idb(p, 'kv', 'attivita_completate');
  check('Fatto: salvato a parte, per viaggio', !!kv?.demo?.A04 && !(await L.idb(p, 'kv', 'archivio')).attivita.some(a => a.completata));
  await p.goto(URL + '#archivio'); await L.chooseFile(p, '#view [data-act="import-archive"]', DEMO + 'viaggio-demo-v2.json');
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  check('Fatto: un nuovo import dell\'archivio non lo cancella', (await p.textContent('.next')).includes('Pranzo dim sum'));
  await p.goto(URL + '#archivio'); await p.click('[data-act="restore-prev"]'); await p.waitForTimeout(300);
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(200);
  check('Programma: attività strutturate con spunta', await p.locator('.acts .act').count() === 4 && await p.locator('.acts .check[aria-pressed="true"]').count() === 1);
  await p.click('.acts .check[aria-pressed="true"]'); await p.waitForTimeout(200);
  check('Programma: la spunta si toglie', await p.locator('.acts .check[aria-pressed="true"]').count() === 0);
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  check('Home torna a "Quartiere storico"', (await p.textContent('.next')).includes('Quartiere storico'));
  // spesa rapida
  await p.click('.quick4 a[href="#spesa/nuova"]'); await p.waitForSelector('#f-importo');
  check('Spesa: dettagli facoltativi chiusi', await p.locator('details.more[open]').count() === 0 && !(await p.isVisible('[data-field="descrizione"]')));
  check('Spesa: valuta locale preselezionata (CNY)', await p.locator('[data-field="valuta"][data-val="CNY"][aria-pressed="true"]').count() === 1);
  await p.fill('#f-importo', '35,5');
  check('Spesa: pulsante dinamico "Salva 35,50 CNY"', (await p.textContent('#f-save')).trim() === 'Salva 35,50 CNY', (await p.textContent('#f-save')).trim());
  await p.click('[data-field="metodo_pagamento"][data-val="Alipay"]');
  await p.click('#f-save'); await p.waitForTimeout(400);
  check('Spesa: torna da dove era partita', (await p.evaluate(() => location.hash)) === '#oggi');
  await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo');
  check('Spesa: ricorda l\'ultimo metodo di pagamento', await p.locator('[data-field="metodo_pagamento"][data-val="Alipay"][aria-pressed="true"]').count() === 1);
  await p.goto(URL + '#spesa/nuova/A05'); await p.waitForSelector('#f-importo');
  check('Spesa da attività: categoria e descrizione precompilate', await p.locator('[data-field="categoria"][data-val="Cibo"][aria-pressed="true"]').count() === 1 && (await p.inputValue('[data-field="descrizione"]')) === 'Pranzo dim sum');
  await p.fill('#f-importo', '120'); await p.click('#f-save'); await p.waitForTimeout(400);
  const sp = await L.idb(p, 'spese');
  check('Spesa da attività: collegata all\'attività', sp.some(s => s.attivita_id === 'A05' && s.importo_originale === 120));
  // backup con "Fatto"
  await p.goto(URL + '#oggi'); await p.click('.next [data-act="done"]'); await p.waitForTimeout(200);
  await p.goto(URL + '#archivio'); await p.waitForTimeout(200);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]);
  const bk = path.join(WORK, 'backup-ux.json'); await dl.saveAs(bk);
  await c.close();
  ({ c, p } = await apri(b, '2026-11-28T10:00:00+08:00'));
  await p.goto(URL + '#archivio'); await L.chooseFile(p, '#view [data-act="restore-backup"]', bk);
  await p.click('[data-act="restore-confirm"]'); await p.waitForTimeout(400);
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  check('Backup: le attività fatte vengono ripristinate', (await p.textContent('.next')).includes('Pranzo dim sum'));
  await c.close();

  // 2. Trasferimento in treno
  ({ c, p } = await apri(b, '2026-11-30T10:05:00+08:00'));
  t = await testo(p);
  check('Trasferimento: mostra hotel di partenza e di arrivo', t.includes('Oggi cambi hotel') && t.includes('Hotel Dimostrativo Fiume') && t.includes('Hotel Esempio Porto') && await p.locator('.hotel-c [data-act="taxi"]').count() === 2);
  check('Trasferimento: prima attività con orario passato e senza "Fatto" automatico', (await p.textContent('.next')).includes('Check-out') && (await p.textContent('.next')).includes('Orario passato'));
  await c.close();
  // 3. Giornata libera
  ({ c, p } = await apri(b, '2026-12-05T10:00:00+08:00'));
  check('Giornata libera', (await p.textContent('.next')).includes('Giornata libera') && await p.locator('.next [data-act="done"]').count() === 0);
  await c.close();
  // 4. Prima e dopo il viaggio
  ({ c, p } = await apri(b, '2026-11-20T09:00:00+08:00'));
  t = await p.textContent('.next');
  check('Prima del viaggio: conto alla rovescia e anteprima etichettata, senza "Fatto"', t.includes('Partenza tra 6 giorni') && t.includes('Anteprima') && t.includes('Volo di andata') && await p.locator('.next [data-act="done"]').count() === 0);
  await c.close();
  ({ c, p } = await apri(b, '2026-12-20T09:00:00+08:00'));
  t = await testo(p);
  check('Dopo il viaggio: nessuna attività vecchia', t.includes('Viaggio concluso') && !t.includes('Volo di rientro') && await p.locator('.hotel-c').count() === 0);
  await c.close();
  // 5. Archivio schema 1.0 (senza attività)
  ({ c, p } = await apri(b, '2026-11-28T10:00:00+08:00', { archivio: DEMO + 'test-schema-1-0.json' }));
  t = await p.textContent('.next');
  check('Schema 1.0: la home mostra il programma testuale in breve', t.includes('Programma di oggi') && t.includes('quartiere storico'));
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(200);
  check('Schema 1.0: Programma mostra il testo del giorno', (await testo(p)).includes('Mattina: quartiere storico'));
  await p.goto(URL + '#strumenti'); await p.waitForTimeout(200);
  check('Schema 1.0: collegamenti generici in App', (await testo(p)).includes('Controllo IP'));
  await c.close();
  // 6. Tema scuro e testo grande non rompono la home
  const cd = await b.newContext({ ...dev, colorScheme: 'dark' }); await cd.clock.install({ time: new Date('2026-11-28T10:00:00+08:00') });
  p = await cd.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  await p.addStyleTag({ content: 'html{font-size:24px!important}' }); await p.waitForTimeout(200);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check('Testo grande (24px): nessuno scorrimento orizzontale', !overflow);
  await cd.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})();
