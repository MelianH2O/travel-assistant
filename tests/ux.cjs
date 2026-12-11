// UX 0.4.0: Home viaggio automatica (nessun "Fatto"), hotel, spesa rapida, collegamenti contestuali, schema 1.0.
const { chromium } = require('playwright');
const path = require('path');
const L = require('./lib.cjs');
const { URL, DEMO, WORK } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } }; // area utile dell'app installata su iPhone 13/14
const errs = [];

async function apri(b, ora, { archivio = null, opts = {} } = {}) {
  const c = await b.newContext({ ...dev, acceptDownloads: true, ...opts });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  if (archivio) await L.chooseFile(p, '[data-act="import-archive"]', archivio);
  else await p.click('[data-act="load-demo"]');
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  return { c, p };
}
const testo = p => p.textContent('#view');
const card = p => p.textContent('.next');
// visibile senza scorrere: sopra la barra in basso
const visibile = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); const tb = document.querySelector('.tabbar').getBoundingClientRect().top; return r.top >= 0 && r.bottom <= tb; });

(async () => {
  const b = await chromium.launch();

  // 1. Giornata normale, 10:00: attività in corso
  let { c, p } = await apri(b, '2026-11-28T10:00:00+08:00');
  let t = await testo(p);
  check('Header: data, giorno X di Y, destinazione, ora locale, SOS', t.includes('28 novembre') && t.includes('Giorno 3 di 13') && (await p.textContent('h1')) === 'Guangzhou' && (await p.textContent('#home-clock')) === '10:00' && await p.locator('.home-head a.sos[href="#emergenze"]').count() === 1);
  check('Attività: "In programma adesso" Quartiere storico', (await card(p)).includes('In programma adesso') && (await card(p)).includes('Quartiere storico'));
  check('Attività: "A seguire" e link "Programma di oggi"', (await card(p)).includes('A seguire') && (await card(p)).includes('Pranzo dim sum') && await p.locator('.next a[href="#programma"]').count() === 1);
  check('Nessun pulsante "Fatto" né spunte', await p.locator('[data-act="done"], .check').count() === 0 && !t.includes('Fatto'));
  check('4 accessi rapidi', (await p.locator('.quick4 a').allTextContents()).map(s => s.trim()).join(',') === 'Converti,Spesa,Traduci,IP');
  check('Hotel di stanotte con Tassista, Mappa, Dettagli', (await p.textContent('.hotel-c')).includes('Hotel Dimostrativo Fiume') && await p.locator('.hotel-c [data-act="taxi"]').count() === 1 && (await p.textContent('.hotel-c')).includes('Mappa') && (await p.textContent('.hotel-c')).includes('Dettagli'));
  check('Avvisi indirizzo non verificato (hotel e attività)', (await p.textContent('.hotel-c')).includes('da verificare') && (await card(p)).includes('da verificare'));
  check('Niente programma di domani nella Home', !t.includes('Domani') && !t.includes('Escursione di un giorno'));
  check('Stato archivio discreto', await p.locator('a.status-line[href="#archivio"]').count() === 1);
  check('Senza scorrere: attività, accessi rapidi e Tassista visibili', await visibile(p, '.next') && await visibile(p, '.quick4') && await visibile(p, '.hotel-c [data-act="taxi"]'));
  const hrefs = await p.$$eval('#view a', as => as.map(a => a.getAttribute('href')));
  check('Nessun collegamento senza destinazione', hrefs.every(h => h && h !== '#' && !/^javascript:/i.test(h)));
  await p.click('.next [data-act="taxi-att"]'); await p.waitForSelector('.taxi-addr');
  check('Tassista per attività con avviso NON verificato', (await p.textContent('.taxi-addr')).includes('老街') && (await p.textContent('#overlay')).includes('NON verificato'));
  await p.click('.overlay .tools [data-act="close-overlay"]');
  // il tempo passa: la Home si aggiorna da sola
  await p.clock.runFor(2.5 * 3600 * 1000); // 12:30
  await p.waitForTimeout(300);
  check('Aggiornamento automatico col passare del tempo (12:30 → Pranzo dim sum)', (await card(p)).includes('Pranzo dim sum') && (await card(p)).includes('In programma adesso') && (await p.textContent('#home-clock')) === '12:30');
  await p.clock.runFor(10 * 3600 * 1000 + 60000); // 22:31 → sera ancora in corso fino alle 23
  await p.clock.runFor(3600 * 1000); await p.waitForTimeout(300); // 23:31
  check('Dopo l\'ultima fascia: "Nessun altro impegno previsto"', (await card(p)).includes('Nessun altro impegno previsto'));
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(200);
  check('Programma: tutte le attività, comprese le precedenti', await p.locator('.acards .acard').count() === 4);
  await c.close();

  // 2. Prima dell'inizio e ritorno in primo piano
  ({ c, p } = await apri(b, '2026-11-28T08:00:00+08:00'));
  check('Prima dell\'inizio: "Prossima attività"', (await card(p)).includes('Prossima attività') && (await card(p)).includes('Quartiere storico'));
  await p.clock.setSystemTime(new Date('2026-11-28T10:00:00+08:00'));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(200);
  check('Ritorno in primo piano: Home ricalcolata', (await card(p)).includes('In programma adesso'));
  await c.close();

  // 3. Fasce senza orario e attività senza fine
  ({ c, p } = await apri(b, '2026-12-01T15:00:00+08:00'));
  check('Fascia "pomeriggio" usata quando manca l\'orario', (await card(p)).includes('In programma adesso') && (await card(p)).includes('Pasticceria portoghese'));
  await c.close();
  ({ c, p } = await apri(b, '2026-12-02T21:30:00+08:00'));
  check('Attività senza ora di fine: "Ultimo impegno previsto", non "in corso"', (await card(p)).includes('Ultimo impegno previsto') && !(await card(p)).includes('In programma adesso'));
  await c.close();

  // 4. Trasferimento: origine → destinazione e scelta dell'hotel
  ({ c, p } = await apri(b, '2026-11-30T10:05:00+08:00'));
  check('Trasferimento: header "Guangzhou → Macao"', (await p.textContent('h1')) === 'Guangzhou → Macao');
  check('Trasferimento: entrambi gli hotel, ognuno con il suo Tassista', (await p.textContent('.hotel-c')).includes('Da lasciare') && (await p.textContent('.hotel-c')).includes('Stanotte') && await p.locator('.hotel-c [data-act="taxi"]').count() === 2);
  await p.locator('.hotel-c [data-act="taxi"]').nth(1).click(); await p.waitForSelector('.taxi-name');
  check('Trasferimento: Tassista dell\'hotel scelto', (await p.textContent('.taxi-latin')).includes('Hotel Esempio Porto'));
  await p.click('.overlay .tools [data-act="close-overlay"]');
  check('Biglietto collegato: pulsante evidente con destinazione reale', await p.locator('.next a.mini.doc[href^="https://"]').count() === 1 && (await p.textContent('.next a.mini.doc')).includes('Biglietto treno'));
  check('Trasferimento: Tassista visibile senza scorrere', await visibile(p, '.hotel-c [data-act="taxi"]'));
  await c.close();

  // documento senza collegamento: solo testo, non sembra apribile
  ({ c, p } = await apri(b, '2026-11-26T08:00:00+08:00'));
  check('Documento senza collegamento: "copia offline non presente", nessun pulsante', (await card(p)).includes('copia offline non presente') && await p.locator('.next .mini.doc').count() === 0);
  await c.close();
  // 5. Giornata libera, prima e dopo il viaggio
  ({ c, p } = await apri(b, '2026-12-05T10:00:00+08:00'));
  check('Giornata libera, senza attività inventate', (await card(p)).includes('Giornata libera'));
  await c.close();
  ({ c, p } = await apri(b, '2026-11-20T09:00:00+08:00'));
  t = await card(p);
  check('Prima del viaggio: anteprima etichettata del programma', t.includes('Partenza tra 6 giorni') && t.includes('Anteprima') && t.includes('Volo di andata'));
  await c.close();
  ({ c, p } = await apri(b, '2026-12-20T09:00:00+08:00'));
  t = await testo(p);
  check('Dopo il viaggio: nessuna attività vecchia nella Home', t.includes('Viaggio concluso') && !t.includes('Volo di rientro') && await p.locator('.hotel-c').count() === 0);
  await c.close();

  // 6. Spesa rapida
  ({ c, p } = await apri(b, '2026-11-28T12:50:00+08:00'));
  await p.click('.quick4 a[href="#spesa/nuova"]'); await p.waitForSelector('#f-importo');
  check('Spesa: dettagli facoltativi chiusi, valuta locale preselezionata', await p.locator('details.more[open]').count() === 0 && await p.locator('[data-field="valuta"][data-val="CNY"][aria-pressed="true"]').count() === 1);
  await p.fill('#f-importo', '35,5');
  check('Spesa: pulsante "Salva 35,50 CNY"', (await p.textContent('#f-save')).trim() === 'Salva 35,50 CNY');
  const sov = await p.evaluate(() => { const s = document.getElementById('f-save').getBoundingClientRect(); return [...document.querySelectorAll('#view .chip, #view input')].some(e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > s.top && r.top < s.bottom; }); });
  check('Spesa: Salva non copre campi o metodi di pagamento', !sov);
  check('Spesa: Salva visibile senza scorrere', await visibile(p, '#f-save'));
  await p.click('[data-field="metodo_pagamento"][data-val="Alipay"]');
  await p.click('#f-save'); await p.waitForTimeout(400);
  check('Spesa: torna da dove era partita', (await p.evaluate(() => location.hash)) === '#oggi');
  await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo');
  check('Spesa: ricorda l\'ultimo metodo', await p.locator('[data-field="metodo_pagamento"][data-val="Alipay"][aria-pressed="true"]').count() === 1);
  await p.click('details.more > summary');
  check('Spesa: "Località prevista" dall\'itinerario, non GPS', (await testo(p)).includes('Località prevista') && (await testo(p)).includes('non dalla posizione'));
  await p.goto(URL + '#spesa/nuova/A05'); await p.waitForSelector('#f-importo');
  check('Spesa da attività: precompilata', await p.locator('[data-field="categoria"][data-val="Cibo"][aria-pressed="true"]').count() === 1 && (await p.inputValue('[data-field="descrizione"]')) === 'Pranzo dim sum');
  await p.fill('#f-importo', '120'); await p.click('#f-save'); await p.waitForTimeout(400);
  check('Spesa da attività: collegata all\'attività', (await L.idb(p, 'spese')).some(s => s.attivita_id === 'A05' && s.importo_originale === 120));
  await c.close();

  // 7. Archivio schema 1.0
  ({ c, p } = await apri(b, '2026-11-28T10:00:00+08:00', { archivio: DEMO + 'test-schema-1-0.json' }));
  t = await card(p);
  check('Schema 1.0: programma previsto in breve, senza fingere l\'attività in corso', t.includes('Programma previsto oggi') && t.includes('quartiere storico') && !t.includes('In programma adesso'));
  await p.goto(URL + '#strumenti'); await p.waitForTimeout(200);
  check('Schema 1.0: collegamenti generici in App', (await testo(p)).includes('Controllo IP'));
  await c.close();

  // 8. Tema scuro e testo grande
  ({ c, p } = await apri(b, '2026-11-28T10:00:00+08:00', { opts: { colorScheme: 'dark' } }));
  const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check('Tema scuro attivo', bg !== 'rgb(237, 239, 233)', bg);
  await p.addStyleTag({ content: 'html{font-size:24px!important}' }); await p.waitForTimeout(200);
  check('Testo grande: niente scorrimento orizzontale, verticale consentito', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('view').scrollHeight > document.getElementById('view').clientHeight));
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})();
