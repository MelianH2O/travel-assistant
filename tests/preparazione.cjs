// Fase D (0.5.0): Preparazione, bagagli, cose da fare, scadenze, regole di navigazione e passaggio al viaggio.
// Solo dati dimostrativi: partenza demo 26/11/2026 03:30 ora italiana (= 02:30 UTC = 10:30 in Cina).
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { URL, WORK } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const PRIMA = '2026-11-20T09:00:00+08:00';

async function apri(b, ora, opts = {}) {
  const c = await b.newContext({ ...dev, acceptDownloads: true, ...opts });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  return { c, p };
}
const hash = p => p.evaluate(() => location.hash);
const prepKv = p => L.idb(p, 'kv', 'preparazione_utente');
const visibile = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); const tb = document.querySelector('.tabbar').getBoundingClientRect().top; return r.top >= 0 && r.bottom <= tb; });
const tornaVisibile = p => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pageshow')); });

(async () => {
  const b = await chromium.launch();

  // 1. Home prima della partenza: scheda tra anteprima del programma e azioni rapide
  let { c, p } = await apri(b, PRIMA);
  const ordine = await p.$$eval('#view > *', els => els.map(e => e.className));
  const iNext = ordine.findIndex(x => x.includes('next')), iPrep = ordine.findIndex(x => x.includes('prep-c')), iQ = ordine.findIndex(x => x.includes('quick4'));
  check('Home pre-partenza: scheda Preparazione tra anteprima e azioni rapide', iNext >= 0 && iNext < iPrep && iPrep < iQ, ordine.join(' | '));
  const pc = await p.textContent('.prep-c');
  check('Scheda: Bagagli con nomi e Comune, Cose da fare, Scadenze', pc.includes('Bagagli') && pc.includes('Persona A') && pc.includes('Comune') && pc.includes('Cose da fare') && pc.includes('6 da fare') && pc.includes('Scadenze') && pc.includes('domani'));
  check('Scheda: "Apri preparazione" e azioni rapide visibili senza scorrere', await visibile(p, '.prep-c a[href="#preparazione"]') && await visibile(p, '.quick4'));
  check('Home pre-partenza: niente hotel di stanotte', await p.locator('.hotel-c').count() === 0);
  await p.goto(URL + '#altro');
  check('Altro: voce Preparazione prima della partenza', await p.locator('#view a[href="#preparazione"]').count() === 1);

  // 2. Navigazione
  await p.goto(URL + '#oggi'); await p.click('.prep-c a[href="#preparazione"]'); await p.waitForSelector('.countdown');
  const cd = await p.textContent('.countdown');
  check('Conto alla rovescia: 6 giorni, destinazione, volo di andata, ora e fuso', cd.includes('6') && cd.includes('giorni alla partenza') && cd.includes('Viaggio dimostrativo') && cd.includes('Volo di andata') && cd.includes('03:30') && cd.includes('ora italiana'));
  check('Conto alla rovescia: documento senza collegamento solo come testo', cd.includes('copia offline non presente') && await p.locator('.countdown a.mini').count() === 0);
  check('In Preparazione la scheda Oggi resta evidenziata', await p.getAttribute('.tabbar a[data-tab="oggi"]', 'aria-current') === 'page');
  await p.click('a[href="#preparazione/bagagli"]'); await p.waitForSelector('.check-row'); await L.apriTutto(p);
  await p.click('[data-act="bag-toggle"][data-id="BP1-1"]'); await p.waitForTimeout(200);
  await p.click('[data-act="bag-toggle"][data-id="BP1-4"]'); await p.waitForTimeout(200);
  check('Bagagli: progresso per persona aggiornato', (await p.locator('.pline').nth(1).textContent()).includes('2 di 5') && (await p.textContent('.pchips')).includes('2/5'));
  check('Bagagli: categorie a tendina, contatore aggiornato e categoria completa evidenziata', (await p.textContent('details.fold[data-group="bag:P1:Documenti"] > summary .cnt')) === '1/1' && await p.locator('details.fold.tutto[data-group="bag:P1:Documenti"]').count() === 1 && (await p.textContent('details.fold[data-group="bag:P1:Abbigliamento"] > summary .cnt')) === '0/2');
  let kv = await prepKv(p);
  check('Spunte salvate offline, separate dall\'archivio', kv && kv.demo && kv.demo.bagagli['BP1-1'].v === true && !!kv.demo.bagagli['BP1-1'].il && !JSON.stringify(await L.idb(p, 'kv', 'archivio')).includes('"il"'));
  await p.click('.pchips a:has-text("Comune")'); await p.waitForTimeout(200);
  check('Bagagli: selettore Comune con le voci comuni', (await p.locator('.pline').nth(1).textContent()).includes('Comune') && (await p.textContent('#view')).includes('Adattatori di presa'));
  // ritorno da un'altra app o dallo sblocco: resta dov'era
  await p.goto(URL + '#preparazione/bagagli/P1'); await tornaVisibile(p); await p.clock.runFor(60000); await p.waitForTimeout(300);
  check('Cambio app / blocco: resta in Preparazione', (await hash(p)) === '#preparazione/bagagli/P1');
  await p.reload(); await p.waitForSelector('.check-row');
  check('Ricaricamento nella stessa sessione: resta in Bagagli con le spunte', (await hash(p)) === '#preparazione/bagagli/P1' && await p.locator('[data-id="BP1-1"][aria-pressed="true"]').count() === 1);
  await p.click('a[href="#preparazione"]'); await p.waitForSelector('.countdown');
  await p.click('.subhead .sh-back'); await p.waitForSelector('.home-head');
  check('Indietro dalla Preparazione: Home viaggio', (await hash(p)) === '#oggi');
  await p.goto(URL + '#preparazione/cose'); await p.waitForSelector('.task');
  await p.click('.tabbar a[data-tab="oggi"]'); await p.waitForSelector('.home-head');
  check('Scheda Oggi dalla Preparazione: Home viaggio', (await hash(p)) === '#oggi');

  // 3. Cose da fare
  await p.goto(URL + '#preparazione/cose'); await p.waitForSelector('.task'); await L.apriTutto(p);
  await p.click('[data-act="task-toggle"][data-id="T3"]'); await p.waitForTimeout(200);
  let t = await p.textContent('#view');
  check('Cose da fare: la voce fatta passa nel gruppo "Completate", chiuso', t.includes('5 da fare') && t.includes('2 completate') && await p.locator('details.done-group:not([open])').count() === 1 && await p.locator('details.done-group [data-id="T3"]').count() === 1);
  check('Nessun pulsante "Non necessario"', await p.locator('[data-act="task-nn"]').count() === 0 && !(await p.locator('#view button').allTextContents()).join('|').includes('Non necessario'));
  check('Cose da fare: persona, scadenza collegata e collegamento funzionante', t.includes('Persona A') && await p.locator('.task a.sc-link').count() >= 1 && await p.locator('.task a.mini[href^="shortcuts://"]').count() >= 1);
  kv = await prepKv(p);
  check('Stato salvato: T3 fatto', kv.demo.compiti.T3.v === 'fatto');
  await p.click('details.done-group > summary'); await p.waitForTimeout(150);
  await p.click('[data-act="task-toggle"][data-id="T7"]'); await p.waitForTimeout(200);
  check('Gruppo aperto: resta aperto dopo un tocco e la voce si ripristina', await p.locator('details.done-group[open]').count() === 1 && (await p.textContent('#view')).includes('6 da fare'));
  await p.click('[data-act="task-toggle"][data-id="T3"]'); await p.waitForTimeout(200);
  check('Fatto si può annullare', (await prepKv(p)).demo.compiti.T3.v === 'da fare');
  // stato storico "non necessario" (versioni precedenti o backup): resta leggibile, senza conversioni silenziose
  await p.evaluate(() => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const tx = q.result.transaction('kv', 'readwrite'); const st = tx.objectStore('kv');
    st.get('preparazione_utente').onsuccess = e => { const v = e.target.result; v.demo.compiti.T6 = { v: 'non necessario', il: '2026-11-19T10:00:00.000Z' }; st.put(v, 'preparazione_utente'); }; tx.oncomplete = r; }; }));
  await p.reload(); await p.waitForSelector('.task'); await p.click('details.done-group > summary');
  check('Stato storico "non necessario": mostrato tra le completate e conservato', (await p.textContent('details.done-group')).includes('non necessario') && (await prepKv(p)).demo.compiti.T6.v === 'non necessario');

  // 4. Scadenze
  await p.goto(URL + '#preparazione/scadenze'); await p.waitForSelector('.deadline');
  const dl = await p.$$eval('.deadline', els => els.map(e => e.textContent));
  check('Scadenze in ordine, con fuso e stato di verifica', dl[0].includes('Ultimo giorno') && dl[0].includes('ora della Cina') && dl[0].includes('da verificare') && dl[2].includes('ora italiana') && dl[2].includes('verificata'));
  check('Scadenza passata in fondo, ogni scadenza con fonte e collegamento', dl[3].includes('Cancellazione gratuita') && (await p.textContent('#view')).includes('Passate') && dl.every(x => x.includes('Fonte:')) && await p.locator('.deadline a.mini[href^="https://"]').count() === 4);
  check('Calendario: un pulsante per ogni scadenza futura, nessuno sulle passate', await p.locator('.card > .deadline [data-act="cal-add"]').count() === 3 && await p.locator('details.done-group [data-act="cal-add"]').count() === 0);

  // 5. Backup: le spunte viaggiano nel backup e si uniscono al ripristino
  await p.goto(URL + '#archivio');
  const [d1] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]);
  const bpath = path.join(WORK, 'backup-prep.json'); await d1.saveAs(bpath);
  const bk = JSON.parse(fs.readFileSync(bpath, 'utf8'));
  check('Backup: contiene preparazione_utente', bk.preparazione_utente?.demo?.bagagli?.['BP1-1']?.v === true);
  await c.close();

  ({ c, p } = await apri(b, PRIMA));
  await p.goto(URL + '#preparazione/bagagli/P1'); await p.waitForSelector('.check-row'); await L.apriTutto(p);
  await p.click('[data-act="bag-toggle"][data-id="BP1-2"]'); await p.waitForTimeout(200);
  await p.goto(URL + '#archivio');
  await L.chooseFile(p, '[data-act="restore-backup"]', bpath);
  await p.click('[data-act="restore-confirm"][data-arch="0"]'); await p.waitForTimeout(600);
  kv = await prepKv(p);
  check('Ripristino: spunte del backup unite a quelle del telefono', kv.demo.bagagli['BP1-1'].v === true && kv.demo.bagagli['BP1-4'].v === true && kv.demo.bagagli['BP1-2'].v === true);
  // avvio completo (nuova sessione) su un indirizzo di Preparazione: si riparte dalla Home
  const p2 = await c.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(URL + '#preparazione/bagagli/P1'); await p2.waitForSelector('.home-head');
  check('Avvio completo: riparte dalla Home viaggio', (await hash(p2)) === '#oggi');
  await c.close();

  // 6. Passaggio al viaggio all'istante reale della partenza (non al cambio di data)
  ({ c, p } = await apri(b, '2026-11-26T02:28:30Z'));
  check('Un minuto prima della partenza: in Cina è già il 26, ma la Preparazione c\'è', await p.locator('.prep-c').count() === 1 && (await p.textContent('.eyebrow')).includes('Giorno 1'));
  await p.goto(URL + '#preparazione/bagagli/P1'); await p.waitForSelector('.check-row'); await L.apriTutto(p);
  await p.click('[data-act="bag-toggle"][data-id="BP1-3"]'); await p.waitForTimeout(200);
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  await p.clock.runFor(2 * 60000); await p.waitForTimeout(400);
  check('Dopo la partenza: la scheda Preparazione sparisce da sola', await p.locator('.prep-c').count() === 0);
  await p.goto(URL + '#altro');
  check('Dopo la partenza: niente Preparazione in Altro', await p.locator('#view a[href="#preparazione"]').count() === 0);
  await p.goto(URL + '#preparazione'); await p.waitForSelector('.home-head');
  check('Dopo la partenza: #preparazione riporta alla Home', (await hash(p)) === '#oggi');
  check('Dopo la partenza: le spunte restano salvate', (await prepKv(p)).demo.bagagli['BP1-3'].v === true);
  // 6b. In viaggio restano solo le scadenze, senza la sezione Preparazione (0.7.1)
  await p.goto(URL + '#altro');
  check('In viaggio: in Altro c\'è la voce Scadenze', await p.locator('#view a[href="#preparazione/scadenze"]').count() === 1 && (await p.textContent('#view a[href="#preparazione/scadenze"]')).includes('Scadenze'));
  await p.click('#view a[href="#preparazione/scadenze"]'); await p.waitForSelector('.deadline');
  const vs = await p.textContent('#view');
  check('In viaggio: #preparazione/scadenze si apre e resta', (await hash(p)) === '#preparazione/scadenze' && await p.locator('.deadline').count() === 4);
  check('In viaggio: Scadenze senza la dicitura Preparazione, ritorno a Oggi', !vs.includes('Preparazione') && await p.locator('#view .subhead .sh-back[href="#oggi"]').count() === 1 && await p.locator('#view a[href="#preparazione"]').count() === 0);
  await p.goto(URL + '#preparazione/bagagli'); await p.waitForSelector('.home-head');
  check('In viaggio: #preparazione/bagagli riporta alla Home', (await hash(p)) === '#oggi');
  await p.goto(URL + '#preparazione/cose'); await p.waitForSelector('.home-head');
  check('In viaggio: #preparazione/cose riporta alla Home', (await hash(p)) === '#oggi');
  check('In viaggio, nessuna scadenza futura: niente scheda Scadenze in Home', await p.locator('.scad-c').count() === 0);
  // una scadenza dopo la partenza: compare in Home, da sola
  await p.evaluate(() => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const s = q.result.transaction('kv', 'readwrite').objectStore('kv'); const g = s.get('archivio'); g.onsuccess = () => { const rec = g.result, a = rec && rec.value && rec.value.scadenze ? rec.value : rec; a.scadenze.push({ scadenza_id: 'S9', titolo: 'Ritiro biglietti di prova', data: '2026-11-28', ora: '09:00', fuso: 'Asia/Shanghai', fonte: 'prova', stato_verifica: 'verificata' }); const w = s.keyPath ? s.put(rec) : s.put(rec, 'archivio'); w.onsuccess = () => r(); }; }; }));
  await p.goto(URL + '#oggi'); await p.reload(); await p.waitForSelector('.home-head');
  const sc = await p.locator('.scad-c').count() ? await p.textContent('.scad-c') : '';
  check('In viaggio, scadenza futura: scheda Scadenze in Home con la prossima', sc.includes('Scadenze') && sc.includes('Ritiro biglietti di prova') && !sc.includes('Bagagli') && await p.locator('.prep-c').count() === 0, sc);
  await p.click('.scad-c a'); await p.waitForSelector('.deadline');
  check('In viaggio: dalla Home si aprono le scadenze', (await hash(p)) === '#preparazione/scadenze' && await p.locator('.deadline').count() === 5);
  // data simulata per il collaudo: si torna "prima"
  await p.goto(URL + '#impostazioni'); await p.fill('#set-date', '2026-11-20'); await p.click('[data-act="save-settings"]');
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  check('Data simulata 20/11: Preparazione di nuovo visibile', await p.locator('.prep-c').count() === 1);
  await c.close();

  // 7. In Preparazione quando parte il viaggio (app rimasta aperta): al ritorno va alla Home
  ({ c, p } = await apri(b, '2026-11-26T02:28:30Z'));
  await p.goto(URL + '#preparazione'); await p.waitForSelector('.countdown');
  check('Il giorno della partenza: "Oggi si parte"', (await p.textContent('.countdown')).includes('Oggi'));
  await p.clock.runFor(3 * 60000); await tornaVisibile(p); await p.waitForTimeout(300);
  check('Ritorno in primo piano dopo la partenza: Home viaggio', (await hash(p)) === '#oggi' && await p.locator('.prep-c').count() === 0);
  await c.close();

  // 7b. Sera in Italia (in Cina è già il giorno dopo): Home e Preparazione contano gli stessi giorni, nel fuso della partenza
  ({ c, p } = await apri(b, '2026-11-20T20:00:00+01:00'));
  const home = await p.textContent('.next .next-k');
  await p.goto(URL + '#preparazione'); await p.waitForSelector('.countdown');
  check('Sera in Italia: Home e Preparazione dicono entrambe 6 giorni', home.includes('6 GIORNI') || home.toLowerCase().includes('6 giorni') ? (await p.textContent('.cd-num')).includes('6') : false, home);
  await c.close();

  // 8. Archivio senza preparazione (1.0): nessuna scheda né voce, nessun pulsante vuoto
  ({ c, p } = await apri(b, PRIMA));
  await p.goto(URL + '#archivio');
  await L.chooseFile(p, '[data-act="import-archive"]', L.DEMO + 'test-schema-1-0.json');
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  check('Archivio 1.0: nessuna scheda Preparazione', await p.locator('.prep-c').count() === 0);
  await p.goto(URL + '#altro');
  check('Archivio 1.0: nessuna voce Preparazione in Altro', await p.locator('#view a[href="#preparazione"]').count() === 0);
  await c.close();

  // 9. Tema scuro e testo grande: la scheda resta leggibile e la Home scorre senza tagli
  ({ c, p } = await apri(b, PRIMA, { colorScheme: 'dark' }));
  await p.addStyleTag({ content: 'html{font-size:24px !important}' });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check('Testo grande: nessuno scorrimento orizzontale', sw);
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})();
