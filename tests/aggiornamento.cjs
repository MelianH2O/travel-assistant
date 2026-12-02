// 0.10.0: aggiornamento dalla versione pubblicata (0.9.1) con dati presenti, aggiornamento interrotto,
// vecchia finestra ancora aperta e ritorno alla versione precedente. Solo dati dimostrativi.
// run.sh prepara WORK/v091 (versione pubblicata) e WORK/v030 (versione corrente) e serve WORK/site su TA_SW_URL.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const L = require('./lib.cjs');
const { fillDescr } = L;
const URL = process.env.TA_SW_URL || 'http://localhost:8767/'; const T = L.WORK; const SITE = path.join(T, 'site');
const VERS = fs.readFileSync(path.join(L.REPO, 'docs/js/app.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
const R = L.results(); const check = R.check;
const dev = L.device();
const deploy = v => execSync(`rm -rf ${SITE}/* && cp -r ${path.join(T, v)}/. ${SITE}/`);
const errs = [];
async function waitBanner(p) {
  for (let i = 0; i < 20; i++) {
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update())).catch(() => {});
    await p.waitForTimeout(700);
    if (await p.locator('#banner:not([hidden])').count()) return true;
    if (i % 5 === 4) { await p.reload(); await p.waitForTimeout(800); }
  }
  return false;
}
// Fotografia completa del database principale: ogni chiave e ogni spesa.
const foto = p => p.evaluate(() => new Promise(r => {
  const q = indexedDB.open('travel-assistant');
  q.onsuccess = () => { const db = q.result; const t = db.transaction(['kv', 'spese']); const k = t.objectStore('kv').getAllKeys(), v = t.objectStore('kv').getAll(), s = t.objectStore('spese').getAll();
    t.oncomplete = () => { const kv = {}; k.result.forEach((x, i) => { kv[x] = v.result[i]; }); r({ versione: db.version, stores: [...db.objectStoreNames].sort(), kv, spese: s.result.sort((a, b) => String(a.id).localeCompare(String(b.id))) }); db.close(); }; };
}));
const versioneApp = async p => { await p.goto(URL + '#impostazioni'); await p.waitForTimeout(400); return (await p.textContent('#view')); };
const testo = async (p, h) => { await p.goto(URL + h); await p.waitForTimeout(450); return (await p.textContent('#view')).replace(/\s+/g, ' '); };
const spesa = async (p, importo, descr) => { await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo'); await p.fill('#f-importo', importo); await fillDescr(p, descr); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400); };
const diff = (a, b) => { const out = []; for (const k of new Set([...Object.keys(a.kv), ...Object.keys(b.kv)])) if (JSON.stringify(a.kv[k]) !== JSON.stringify(b.kv[k])) out.push(k); if (JSON.stringify(a.spese) !== JSON.stringify(b.spese)) out.push('SPESE'); return out; };

(async () => {
  if (!fs.existsSync(path.join(T, 'v091/index.html'))) { console.log('FAIL  manca WORK/v091 (eseguire con tests/run.sh)'); process.exit(1); }

  // ---------- A: 0.9.1 con dati -> 0.10.0 ----------
  deploy('v091');
  const dir = path.join(T, 'agg1'); fs.rmSync(dir, { recursive: true, force: true });
  let c = await chromium.launchPersistentContext(dir, { ...dev }); await c.clock.install({ time: new Date('2026-11-20T09:00:00+08:00') });
  let p = c.pages()[0]; p.on('pageerror', e => errs.push('A: ' + e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
  check('A parte dalla 0.9.1', (await versioneApp(p)).includes('0.9.1'));
  // spese: una resta, una viene eliminata
  await spesa(p, '20', 'spesa-che-resta'); await spesa(p, '7', 'spesa-da-eliminare');
  await p.goto(URL + '#soldi/spese'); await p.waitForTimeout(300);
  await p.click('#view a.row:has-text("spesa-da-eliminare")'); await p.waitForSelector('[data-act="delete-spesa"]');
  await p.click('[data-act="delete-spesa"]'); await p.click('[data-act="delete-spesa"]'); await p.waitForTimeout(400);
  // bagagli: una spunta per persona e una ripartizione parziale
  await p.goto(URL + '#preparazione/bagagli/P1'); await p.waitForSelector('.subhead'); await p.waitForTimeout(250); await L.apriTutto(p);
  await p.click('[data-act="bag-toggle"][data-id="BP1-1"]'); await p.waitForTimeout(200);
  await p.click('[data-act="bag-vista"][data-v="bagaglio"]'); await p.waitForTimeout(200); await L.apriTutto(p);
  const riga = await p.$$eval('[data-act="bag-riga"]', els => { const e = els.find(x => x.textContent.includes('Magliette') && x.getAttribute('aria-pressed') !== 'true'); return e ? e.dataset.id : ''; });
  if (riga) { await p.click(`[data-act="bag-riga"][data-id="${riga}"]`); await p.waitForTimeout(200); }
  // cosa da fare completata
  await p.goto(URL + '#preparazione/cose'); await p.waitForTimeout(300); await L.apriTutto(p);
  await p.click('[data-act="task-toggle"][data-id="T4"]'); await p.waitForTimeout(200);
  // identità familiare e tasso manuale
  await p.goto(URL + '#famiglia'); await p.waitForSelector('.fam-tiles'); await p.click('[data-act="fam-who"][data-id="P1"]'); await p.waitForTimeout(200);
  await p.goto(URL + '#soldi/converti'); await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.fill('#rate-val', '8,5'); await p.click('[data-act="rate-save"]'); await p.waitForTimeout(300);
  await p.goto(URL + '#oggi'); await p.waitForTimeout(300);
  const prima = await foto(p);
  const pu = prima.kv.preparazione_utente, fam = prima.kv.famiglia;
  check('A dati di partenza: una spesa attiva; quella eliminata non è fra le attive', prima.spese.filter(x => !x.eliminata && !x.eliminato_il).some(x => x.descrizione === 'spesa-che-resta') && !prima.spese.some(x => x.descrizione === 'spesa-da-eliminare' && !x.eliminata && !x.eliminato_il && !x.cancellata), JSON.stringify(prima.spese.map(x => Object.keys(x))).slice(0, 300));
  check('A dati di partenza: spunta bagaglio, ripartizione parziale, cosa da fare e identità presenti', !!pu && JSON.stringify(pu).includes('BP1-1') && (!riga || JSON.stringify(pu).includes(riga)) && JSON.stringify(pu).includes('T4') && prima.kv.impostazioni.partecipante_id === 'P1', JSON.stringify(pu).slice(0, 300));
  check('A dati di partenza: modifiche locali non ancora condivise in attesa', !!fam && JSON.stringify(fam).includes('in_attesa') && Object.values(fam).some(v => v && v.in_attesa > 0), JSON.stringify(fam).slice(0, 200));

  deploy('v030');
  check('A compare l\'avviso "nuova versione"', await waitBanner(p));
  await Promise.all([p.waitForEvent('load'), p.click('#banner button')]); await p.waitForTimeout(1500);
  check(`A dopo Aggiorna gira la ${VERS}`, (await versioneApp(p)).includes(VERS));
  await p.goto(URL + '#oggi'); await p.waitForTimeout(400);
  const dopo = await foto(p);
  check('A database principale: stessa versione (1) e stessi archivi interni', dopo.versione === prima.versione && dopo.versione === 1 && dopo.stores.join() === prima.stores.join(), `${prima.versione}->${dopo.versione} ${dopo.stores}`);
  const d = diff(prima, dopo);
  check('A nessuna chiave e nessuna spesa cambiata dall\'aggiornamento', d.length === 0, d.join(','));
  check('A spesa conservata, spesa eliminata non ricompare', (await testo(p, '#soldi/spese')).includes('spesa-che-resta') && !(await testo(p, '#soldi/spese')).includes('spesa-da-eliminare'));
  await p.goto(URL + '#preparazione/bagagli/P1'); await p.waitForSelector('.subhead'); await p.waitForTimeout(250); await L.apriTutto(p);
  check('A spunta dei bagagli conservata', await p.getAttribute('[data-act="bag-toggle"][data-id="BP1-1"]', 'aria-pressed') === 'true' || await p.getAttribute('[data-act="bag-toggle"][data-id="BP1-1"]', 'aria-checked') === 'true' || await p.$eval('[data-act="bag-toggle"][data-id="BP1-1"]', e => e.classList.contains('on') || e.closest('.check-row').classList.contains('done') || e.closest('.check-row').classList.contains('on')));
  if (riga) { await p.click('[data-act="bag-vista"][data-v="bagaglio"]'); await p.waitForTimeout(200); await L.apriTutto(p);
    check('A ripartizione parziale conservata (una riga spuntata, le altre no)', await p.getAttribute(`[data-act="bag-riga"][data-id="${riga}"]`, 'aria-pressed') === 'true' && await p.$$eval('[data-act="bag-riga"]', els => els.some(x => x.textContent.includes('Magliette') && x.getAttribute('aria-pressed') !== 'true'))); }
  check('A cosa da fare completata conservata', JSON.stringify((await foto(p)).kv.preparazione_utente).includes('T4'));
  check('A identità familiare e modifiche in attesa conservate', (await testo(p, '#famiglia')).includes('Questo telefono') && JSON.stringify((await foto(p)).kv.famiglia) === JSON.stringify(fam));
  check('A tasso manuale conservato', dopo.kv.impostazioni.cambi_manuali?.demo?.CNY?.unita_per_1_eur === 8.5);
  // la nuova versione lavora sugli stessi dati
  await spesa(p, '12', 'spesa-dopo-aggiornamento');
  check('A nuova spesa con la versione aggiornata', (await testo(p, '#soldi/spese')).includes('spesa-dopo-aggiornamento') && (await testo(p, '#soldi/spese')).includes('spesa-che-resta'));
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(500);
  check('A Programma con le card sull\'archivio 1.3 già presente (nessuna reimportazione)', await p.locator('.acards [data-att]').count() === 4 && (await foto(p)).kv.archivio.versione === '1.3');
  await c.close();
  c = await chromium.launchPersistentContext(dir, { ...dev }); await c.clock.install({ time: new Date('2026-11-20T09:00:00+08:00') }); await c.setOffline(true); p = c.pages()[0]; p.on('pageerror', e => errs.push('A-offline: ' + e.message));
  await p.goto(URL + '#soldi/spese'); await p.waitForTimeout(900);
  check('A riapertura senza rete dopo l\'aggiornamento: app e dati presenti', (await p.textContent('#view')).includes('spesa-che-resta'));
  await c.setOffline(false);

  // ---------- D: ritorno alla versione precedente, con un archivio 1.4 e immagini già importati ----------
  await p.goto(URL + '#oggi'); await p.waitForTimeout(500);
  await p.click('[data-act="load-demo"]').catch(() => {});
  await p.goto(URL + '#archivio'); await p.waitForTimeout(400);
  await p.click('[data-act="load-demo"]'); await p.waitForTimeout(1500);
  const con14 = await foto(p);
  check('D preparazione: archivio 1.4 e immagini sul telefono', con14.kv.archivio.versione === '1.4' && (await testo(p, '#archivio')).replace(/\s/g, '').includes('7/7'));
  deploy('v091');
  check('D ripubblicata la 0.9.1: compare l\'avviso', await waitBanner(p));
  await Promise.all([p.waitForEvent('load'), p.click('#banner button')]); await p.waitForTimeout(1500);
  check('D gira di nuovo la 0.9.1', (await versioneApp(p)).includes('0.9.1'));
  const t1 = await testo(p, '#oggi'), t2 = await testo(p, '#programma/2026-11-28'), t3 = await testo(p, '#soldi/spese');
  check('D la 0.9.1 apre Home, Programma e Spese sui dati lasciati dalla 0.10.0', t1.length > 100 && t2.includes('Quartiere storico') && t3.includes('spesa-che-resta') && t3.includes('spesa-dopo-aggiornamento'), t2.slice(0, 120));
  const tornato = await foto(p);
  check('D nessuna spesa e nessuna spunta persa nel ritorno', JSON.stringify(tornato.spese) === JSON.stringify(con14.spese) && JSON.stringify(tornato.kv.preparazione_utente) === JSON.stringify(con14.kv.preparazione_utente) && tornato.versione === 1);
  deploy('v030');
  check('D di nuovo alla versione corrente: avviso', await waitBanner(p));
  await Promise.all([p.waitForEvent('load'), p.click('#banner button')]); await p.waitForTimeout(1500);
  check('D dopo andata e ritorno le immagini sono ancora sul telefono', (await versioneApp(p)).includes(VERS) && (await testo(p, '#archivio')).replace(/\s/g, '').includes('7/7'));
  await c.close();

  // ---------- B: aggiornamento interrotto (un file della nuova versione non arriva) ----------
  deploy('v091');
  const dir2 = path.join(T, 'agg2'); fs.rmSync(dir2, { recursive: true, force: true });
  c = await chromium.launchPersistentContext(dir2, { ...dev }); await c.clock.install({ time: new Date('2026-11-20T09:00:00+08:00') }); p = c.pages()[0]; p.on('pageerror', e => errs.push('B: ' + e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
  await spesa(p, '15', 'prima-di-interruzione');
  const primaB = await foto(p);
  deploy('v030'); fs.rmSync(path.join(SITE, 'js/media.js'));
  let visto = false;
  for (let i = 0; i < 6 && !visto; i++) { await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update())).catch(() => {}); await p.waitForTimeout(700); visto = await p.locator('#banner:not([hidden])').count() > 0; }
  await p.reload(); await p.waitForTimeout(800);
  check('B scaricamento incompleto: nessun avviso di aggiornamento, resta la 0.9.1 funzionante', !visto && (await versioneApp(p)).includes('0.9.1'));
  await spesa(p, '3', 'durante-interruzione');
  check('B dati intatti e app utilizzabile durante l\'interruzione', diff(primaB, { ...(await foto(p)), spese: primaB.spese }).filter(k => k !== 'famiglia' && k !== 'impostazioni').length === 0 && (await testo(p, '#soldi/spese')).includes('durante-interruzione'));
  fs.copyFileSync(path.join(T, 'v030/js/media.js'), path.join(SITE, 'js/media.js'));
  check('B arrivato il file mancante, l\'aggiornamento riparte da solo', await waitBanner(p));
  await Promise.all([p.waitForEvent('load'), p.click('#banner button')]); await p.waitForTimeout(1500);
  const tB = await testo(p, '#soldi/spese');
  check('B aggiornamento completato con tutte le spese', (await versioneApp(p)).includes(VERS) && tB.includes('prima-di-interruzione') && tB.includes('durante-interruzione'));
  await c.close();

  // ---------- C: una finestra con la versione vecchia resta aperta mentre un'altra si aggiorna ----------
  deploy('v091');
  const dir3 = path.join(T, 'agg3'); fs.rmSync(dir3, { recursive: true, force: true });
  c = await chromium.launchPersistentContext(dir3, { ...dev }); await c.clock.install({ time: new Date('2026-11-20T09:00:00+08:00') }); const vecchia = c.pages()[0]; vecchia.on('pageerror', e => errs.push('C-vecchia: ' + e.message));
  await vecchia.goto(URL); await vecchia.click('[data-act="load-demo"]'); await vecchia.waitForSelector('.home-head');
  await vecchia.evaluate(() => navigator.serviceWorker.ready); await vecchia.reload(); await vecchia.waitForTimeout(500);
  await spesa(vecchia, '9', 'dalla-finestra-vecchia-1');
  deploy('v030');
  const nuova = await c.newPage(); nuova.on('pageerror', e => errs.push('C-nuova: ' + e.message));
  await nuova.goto(URL); await nuova.waitForTimeout(600);
  check('C avviso nella seconda finestra', await waitBanner(nuova));
  await Promise.all([nuova.waitForEvent('load'), nuova.click('#banner button')]); await nuova.waitForTimeout(1500);
  check('C la seconda finestra gira la versione nuova', (await versioneApp(nuova)).includes(VERS));
  // la nuova importa le immagini mentre la vecchia è aperta: nessun blocco fra le due
  await nuova.goto(URL + '#archivio'); await nuova.waitForTimeout(400);
  await nuova.click('[data-act="load-demo"]'); await nuova.waitForTimeout(1500);
  check('C la versione nuova importa archivio 1.4 e immagini con la vecchia finestra aperta', (await testo(nuova, '#archivio')).replace(/\s/g, '').includes('7/7'));
  // la vecchia, ancora in memoria, continua a salvare
  await vecchia.evaluate(() => { location.hash = '#spesa/nuova'; }); await vecchia.waitForSelector('#f-importo');
  await vecchia.fill('#f-importo', '4'); await fillDescr(vecchia, 'dalla-finestra-vecchia-2'); await vecchia.click('[data-act="save-spesa"]'); await vecchia.waitForTimeout(500);
  await nuova.reload(); await nuova.waitForTimeout(600);   // due finestre aperte non si aggiornano a vicenda in diretta: i dati si vedono alla riapertura
  const tC = await testo(nuova, '#soldi/spese');
  check('C le spese salvate dalla finestra vecchia, prima e dopo, sono nella nuova alla riapertura', tC.includes('dalla-finestra-vecchia-1') && tC.includes('dalla-finestra-vecchia-2'), tC.slice(0, 300) + ' // vecchia: ' + (await vecchia.textContent('#view')).replace(/\s+/g, ' ').slice(0, 200));
  check('C database principale sempre alla versione 1', (await foto(nuova)).versione === 1);
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  process.exit(R.print() ? 1 : 0);
})().catch(e => { R.print(); console.error(e); process.exit(1); });
