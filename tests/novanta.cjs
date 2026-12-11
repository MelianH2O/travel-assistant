// 0.9.0: bagagli in due viste, intestazione fissa, programma, natura delle scadenze, cose da fare per giorno, calendario.
// Solo dati dimostrativi (docs/demo): contenitori e ripartizione sono inventati.
const { chromium } = require('playwright');
const fs = require('fs');
const L = require('./lib.cjs');
const { URL } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const PRIMA = '2026-11-20T09:00:00+08:00';

async function apri(b, ora) {
  const c = await b.newContext({ ...dev, acceptDownloads: true });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  return { c, p };
}
const prepKv = p => L.idb(p, 'kv', 'preparazione_utente');
const vista = async (p, v) => { await p.click(`[data-act="bag-vista"][data-v="${v}"]`); await p.waitForTimeout(150); };
const scarica = async (p, sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); await p.waitForTimeout(200); return { nome: d.suggestedFilename(), testo: fs.readFileSync(await d.path(), 'utf8').replace(/\r\n /g, '') }; };

(async () => {
  const b = await chromium.launch();
  let { c, p } = await apri(b, PRIMA);

  // 1. Intestazione compatta fissa
  await p.goto(URL + '#preparazione/bagagli'); await p.waitForSelector('.subhead');
  const sh = async () => p.evaluate(() => { const s = document.querySelector('.subhead').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect(); return { top: Math.round(s.top - v.top), h: Math.round(s.height) }; });
  await L.apriTutto(p);
  const prima = await sh(); await p.evaluate(() => { document.getElementById('view').scrollTop = 600; }); await p.waitForTimeout(100); const dopo = await sh();
  check('Intestazione: titolo, freccia indietro e X, una sola X', (await p.textContent('.subhead .sh-title')) === 'Bagagli' && await p.getAttribute('.subhead .sh-back', 'href') === '#preparazione' && await p.locator('.home-x').count() === 1 && await p.locator('#view h1').count() === 0);
  check('Intestazione: resta visibile scorrendo', await p.evaluate(() => document.getElementById('view').scrollTop) > 100 && dopo.top === 0 && prima.top === 0, JSON.stringify([prima, dopo]));
  check('Intestazione: aree di tocco da 44 punti', await p.evaluate(() => [...document.querySelectorAll('.subhead a')].every(a => { const r = a.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })));
  await p.click('.subhead .sh-back'); await p.waitForSelector('.countdown');
  check('Intestazione: la freccia torna a Preparazione, che ha la sua intestazione', (await p.textContent('.subhead .sh-title')) === 'Preparazione');
  for (const [h, t] of [['preparazione/cose', 'Cose da fare'], ['preparazione/scadenze', 'Scadenze']]) { await p.goto(URL + '#' + h); await p.waitForTimeout(150); check(`Intestazione fissa anche in ${t}`, (await p.textContent('.subhead .sh-title')) === t && await p.locator('.home-x').count() === 1); }
  await p.goto(URL + '#programma/2026-11-30'); await p.waitForTimeout(150);
  check('Intestazione fissa nel Programma: data del giorno, senza titoli ripetuti', (await p.textContent('.subhead .sh-title')).includes('30 novembre') && await p.locator('#view h1').count() === 0 && (await p.textContent('.daynav .title')).includes('Giorno 5 di 13') && await p.locator('#view .eyebrow').count() === 0);

  // 1b. 0.9.1: intestazione fissa su tutte le pagine tranne la Home
  { const pagine = [['programma', ''], ['hotel', ''], ['hotel/H1', '#hotel'], ['soldi/converti', ''], ['soldi/spese', ''], ['soldi/riepilogo', ''], ['spesa/nuova', '#soldi/spese'], ['altro', ''], ['frasi', '#altro'], ['strumenti', '#altro'], ['emergenze', '#altro'], ['archivio', '#altro'], ['impostazioni', '#altro'], ['famiglia', '#altro'], ['preparazione', '#oggi'], ['preparazione/bagagli', '#preparazione'], ['preparazione/cose', '#preparazione'], ['preparazione/scadenze', '#preparazione']];
    const idH = await p.evaluate(() => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('archivio'); g.onsuccess = () => r(g.result.hotel[0].hotel_id); }; }));
    const male = [];
    for (const [h0, back] of pagine) { const h = h0.replace('H1', encodeURIComponent(idH));
      await p.goto(URL + '#' + h); await p.waitForTimeout(150);
      const e = await p.evaluate(async back => { const v = document.getElementById('view'), s = v.querySelector('.subhead'); if (!s) return 'manca';
        const filler = document.createElement('div'); filler.style.height = '1500px'; v.appendChild(filler); v.scrollTop = 500; await new Promise(r => setTimeout(r, 60));
        const top = Math.round(s.getBoundingClientRect().top - v.getBoundingClientRect().top), b = s.querySelector('.sh-back'), x = s.querySelectorAll('.home-x').length, t = s.querySelector('.sh-title').textContent.trim();
        const sopra = document.elementFromPoint(195, s.getBoundingClientRect().top + 20), y = v.scrollTop; filler.remove();
        return (y < 100 && 'non scorre') || (top !== 0 && 'top ' + top) || (!t && 'senza titolo') || (x !== 1 && 'X ' + x) || (document.querySelectorAll('.home-x').length !== 1 && 'due X') || ((b ? b.getAttribute('href') : '') !== back && 'indietro ' + (b && b.getAttribute('href'))) || (!s.contains(sopra) && 'coperta') || ''; }, back);
      if (e) male.push(h + ': ' + e); }
    check('Intestazione fissa su tutte le pagine tranne la Home, con titolo, X e freccia dove serve', male.length === 0, male.join(' | '));
    await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
    check('Home: nessuna intestazione fissa e nessuna X', await p.locator('.subhead').count() === 0 && await p.locator('.home-x').count() === 0); }

  // 2. Bagagli per persona: tendine con contatore
  await p.goto(URL + '#preparazione/bagagli/P1'); await p.waitForSelector('.check-row');
  await p.click('[data-act="fold-all"][data-open="0"]'); await p.waitForTimeout(120);
  check('Per persona: quattro persone con totale, categorie chiuse con contatore visibile', (await p.locator('.pchips .chip').allTextContents()).join('|').replace(/\s+/g, ' ') === 'Persona A 0/5|Persona B 0/5|Persona C 0/5|Comune 0/6' && await p.locator('details.fold[open]').count() === 0 && (await p.locator('details.fold > summary .cnt').allTextContents()).join() === '0/1,0/2,0/1,0/1' && await p.locator('details.fold > summary .cnt').first().isVisible());
  await L.apriTutto(p);
  check('Apri tutto / Chiudi tutto', await p.locator('details.fold[open]').count() === 4);
  check('Per persona: quantità e bagagli in cui sta la voce', (await p.textContent('[data-id="BP1-2"]')).includes('× 5') && (await p.textContent('[data-id="BP1-2"] .dove')).includes('Valigia grande × 4') && (await p.textContent('[data-id="BP1-2"] .dove')).includes('Indossato alla partenza × 1'));

  // 3. Coerenza delle spunte fra le due viste
  await p.click('[data-act="bag-toggle"][data-id="BP1-2"]'); await p.waitForTimeout(200);
  await vista(p, 'bagaglio'); await L.apriTutto(p);
  const righeM = await p.$$eval('[data-act="bag-riga"]', els => els.filter(e => e.textContent.includes('Magliette') && e.textContent.includes('Persona A')).map(e => ({ id: e.dataset.id, on: e.getAttribute('aria-pressed'), t: e.textContent.replace(/\s+/g, ' ') })));
  check('Spunta nella vista per persona: pronta in tutti i bagagli', righeM.length === 2 && righeM.every(r => r.on === 'true'), JSON.stringify(righeM));
  check('Per bagaglio: quantità della riga sul totale e proprietario accanto a ogni oggetto', righeM.some(r => r.t.includes('× 4 di 5')) && righeM.some(r => r.t.includes('× 1 di 5')) && (await p.locator('details.fold[data-group="cont:V1"] [data-act="bag-riga"]').allTextContents()).some(t => t.includes('Comune')));
  check('Per bagaglio: contatori sulle righe, valigia degli acquisti dichiarata vuota', (await p.textContent('details.fold[data-group="cont:V1"] > summary .cnt')) === '1/9' && (await p.textContent('details.fold[data-group="cont:IND"] > summary .cnt')) === '1/6' && (await p.textContent('details.fold[data-group="cont:V2"]')).includes('riservata agli acquisti') && (await p.textContent('details.fold[data-group="cont:V2"] > summary .cnt')) === 'vuota');
  const inValigia = righeM.find(r => r.t.includes('× 4')).id;
  await p.click(`[data-act="bag-riga"][data-id="${inValigia}"]`); await p.waitForTimeout(200);
  await vista(p, 'persona');
  check('Spunta tolta in un bagaglio: nella vista per persona la voce è parziale', await p.locator('[data-id="BP1-2"].half[aria-pressed="false"]').count() === 1 && (await p.textContent('[data-id="BP1-2"]')).includes('1 di 5 pronti') && (await p.textContent('.pchips')).replace(/\s+/g, ' ').includes('Persona A 0/5'));
  let kv = (await prepKv(p)).demo.bagagli;
  check('Salvataggio: voce e riga nella stessa mappa, con data', kv['BP1-2'].v === true && kv[inValigia].v === false && kv[inValigia].il > kv['BP1-2'].il);

  // 4. Pezzi ancora da assegnare: la voce non risulta pronta finché non lo è tutta
  await vista(p, 'bagaglio');
  const righeC = await p.$$eval('[data-act="bag-riga"]', els => els.filter(e => e.textContent.includes('Magliette') && e.textContent.includes('Persona C')).map(e => e.dataset.id));
  for (const id of righeC) { await p.click(`[data-act="bag-riga"][data-id="${id}"]`); await p.waitForTimeout(150); }
  const ass = await p.textContent('details.fold[data-group="cont:_da_assegnare"]');
  check('Per bagaglio: sezione "Da assegnare" con il pezzo che manca e la voce senza bagaglio', ass.includes('Magliette') && ass.replace(/\s+/g, ' ').includes('× 1 di 5') && ass.includes('Fazzoletti') && (await p.textContent('details.fold[data-group="cont:_da_assegnare"] > summary .cnt')) === '2');
  await vista(p, 'persona'); await p.goto(URL + '#preparazione/bagagli/P3'); await p.waitForTimeout(200); await L.apriTutto(p);
  check('Righe tutte pronte ma un pezzo da assegnare: voce parziale, non pronta', righeC.length === 2 && await p.locator('[data-id="BP3-2"].half[aria-pressed="false"]').count() === 1 && (await p.textContent('[data-id="BP3-2"]')).includes('4 di 5 pronti') && (await p.textContent('[data-id="BP3-2"] .dove')).includes('1 da assegnare'));
  await p.click('[data-act="bag-toggle"][data-id="BP3-2"]'); await p.waitForTimeout(200);
  check('Un tocco sulla voce parziale la segna tutta pronta', await p.locator('[data-id="BP3-2"][aria-pressed="true"]:not(.half)').count() === 1);
  await p.reload(); await p.waitForSelector('.check-row');
  check('Dopo il riavvio le spunte ci sono ancora', await p.locator('[data-id="BP3-2"][aria-pressed="true"]').count() === 1 && await p.locator('[data-id="BP1-2"].half').count() === 0 /* altra persona, non in pagina */);
  await p.goto(URL + '#archivio'); await p.waitForSelector('[data-act="export-backup"]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]);
  const bk = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  check('Backup: contiene anche le spunte per bagaglio', bk.preparazione_utente.demo.bagagli[inValigia].v === false && righeC.every(id => bk.preparazione_utente.demo.bagagli[id].v === true));

  // 4b. Contatori generali: stessa riga nelle due viste, pari alla somma delle persone; i contenitori contano le righe
  { await p.goto(URL + '#preparazione/bagagli/P1'); await p.waitForTimeout(200);
    const leggi = async () => ({ gen: (await p.locator('.pline').first().textContent()).replace(/\s+/g, ' ').trim(), bar: await p.getAttribute('.pbar', 'aria-valuenow') + '/' + await p.getAttribute('.pbar', 'aria-valuemax') });
    const per = await leggi(); const chips = (await p.locator('.pchips .chip .cnt').allTextContents()).map(t => t.split('/').map(Number));
    await vista(p, 'bagaglio'); const bag = await leggi();
    const cont = (await p.$$eval('details.fold[data-group^="cont:"]:not([data-group="cont:_da_assegnare"]) > summary .cnt', els => els.map(e => e.textContent))).filter(t => t.includes('/')).map(t => t.split('/').map(Number));
    const kv2 = (await prepKv(p)).demo.bagagli; const st = await p.evaluate(async sp => { const M = await import('./js/model.js'); const a = await new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('archivio'); g.onsuccess = () => r(g.result); }; });
      return { tot: M.luggageTotals(a, sp), righe: a.bagagli_ripartizione.length, righePronte: a.bagagli_ripartizione.filter(r => M.rowReady(sp, r)).length }; }, kv2);
    check('Contatore generale identico nelle due viste', per.gen === bag.gen && per.bar === bag.bar && per.gen.startsWith(`${st.tot.fatti} di ${st.tot.totale} pronti`), JSON.stringify([per, bag, st.tot]));
    check('Contatore generale = somma delle persone', chips.reduce((x, c) => x + c[0], 0) === st.tot.fatti && chips.reduce((x, c) => x + c[1], 0) === st.tot.totale, JSON.stringify(chips));
    check('Contatori dei bagagli = righe pronte e righe totali', cont.reduce((x, c) => x + c[0], 0) === st.righePronte && cont.reduce((x, c) => x + c[1], 0) === st.righe, JSON.stringify([cont, st]));
    await vista(p, 'persona'); }

  // 5. Archivio senza contenitori: una sola vista, come prima
  const senza = JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8')); senza.versione = '1.2'; delete senza.contenitori; delete senza.bagagli_ripartizione;
  { const { c: c2, p: p2 } = await apri(b, PRIMA);
    await p2.evaluate(a => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const tx = q.result.transaction('kv', 'readwrite'); const st = tx.objectStore('kv'); st.get('archivio').onsuccess = e => { const v = e.target.result; delete v.contenitori; delete v.bagagli_ripartizione; v.versione = '1.2'; st.put(v, 'archivio'); }; tx.oncomplete = r; }; }), senza);
    await p2.reload(); await p2.waitForSelector('.home-head'); await p2.goto(URL + '#preparazione/bagagli/P1'); await p2.waitForSelector('.check-row');
    check('Archivio 1.2 senza contenitori: solo la vista per persona, nessun riferimento ai bagagli', await p2.locator('.seg2').count() === 0 && await p2.locator('.dove').count() === 0 && await p2.locator('details.fold').count() === 4);
    await c2.close(); }

  // 6. Programma giornaliero
  await p.evaluate(() => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const tx = q.result.transaction('kv', 'readwrite'); const st = tx.objectStore('kv'); st.get('archivio').onsuccess = e => { const v = e.target.result;
    v.documenti.push({ documento_id: 'DOCH', titolo: 'Voucher hotel di prova', tipo: 'Hotel', data: '2026-11-30', hotel_id: '', stato_file_locale: '' }); st.put(v, 'archivio'); }; tx.oncomplete = r; }; }));
  await p.reload(); await p.waitForSelector('.subhead, .home-head, h1');
  await p.goto(URL + '#programma/2026-11-30'); await p.waitForTimeout(250);
  // 0.10.0: nei giorni con attività l'hotel compare una volta sola, nella card di check-in o check-out a cui si riferisce con certezza
  const prog = await p.evaluate(() => { const v = document.getElementById('view'); const y = s => { const e = v.querySelector(s); return e ? e.getBoundingClientRect().top : null; };
    return { programma: y('.acards'), docs: y('details[data-group="prog:doc"]'), spo: y('details[data-group="prog:spo"]'), hotelInFondo: !!v.querySelector('#prog-hotel'), h2Hotel: [...v.querySelectorAll('h2')].some(h => /Hotel/.test(h.textContent)),
      out: v.querySelector('.acard[data-ruolo="checkout"]')?.dataset.hotel, inn: v.querySelector('.acard[data-ruolo="checkin"]')?.dataset.hotel, scheda: !!v.querySelector('.acard[data-ruolo="checkin"] a[href="#hotel/D2"]'), cat: v.querySelector('.acard[data-ruolo="checkin"] .acard-cat')?.textContent || '' }; });
  check('Programma: check-out e check-in collegati ai due hotel, nessuna seconda scheda in fondo', prog.out === 'D1' && prog.inn === 'D2' && prog.scheda && !prog.hotelInFondo && !prog.h2Hotel && /Check-in/.test(prog.cat), JSON.stringify(prog));
  check('Programma: Documenti del giorno in una tendina dopo le attività; spostamenti e note non ripetuti (0.12.0)', prog.programma !== null && prog.docs !== null && prog.programma < prog.docs && prog.spo === null, JSON.stringify([prog.programma, prog.docs, prog.spo]));
  check('Programma: i documenti degli hotel non compaiono fra quelli del giorno', !(await p.textContent('#prog-docs')).includes('Voucher hotel di prova') && (await p.locator('#prog-docs .row').count()) === 1);
  await p.goto(URL + '#programma/2026-11-28'); await p.waitForTimeout(250);
  check('Programma: sezioni vuote nascoste, hotel in cui si resta indicato come "Hotel di questa notte"', await p.locator('#prog-docs').count() === 0 && !(await p.textContent('#view')).includes('Documenti del giorno') && (await p.textContent('#prog-hotel')).includes('Hotel di questa notte'));

  // 7. Scadenze: natura e "data verificata"
  await p.goto(URL + '#preparazione/scadenze'); await p.waitForSelector('.deadline');
  const sc = await p.$$eval('.deadline', els => els.map(e => ({ c: e.className, t: e.textContent.replace(/\s+/g, ' ') })));
  const esim = sc.find(x => x.t.includes('eSIM')), volo = sc.find(x => x.t.includes('check-in online'));
  check('Scadenze: promemoria interni distinti dalle scadenze dei fornitori', esim.c.includes('interno') && esim.t.includes('promemoria interno') && volo.c.includes('ufficiale') && volo.t.includes('scadenza del fornitore') && !volo.t.includes('promemoria interno'));
  check('Scadenze: "data verificata" / "data da verificare", mai "verificata" da sola', volo.t.includes('data verificata') && esim.t.includes('data da verificare') && sc.every(x => !/(^|[^a])\sverificata/.test(x.t.replace(/data verificata/g, ''))) && (await p.textContent('#view')).includes('non che la cosa sia stata fatta'));

  // 8. Cose da fare: per giorno, urgenza, completate a parte
  await p.goto(URL + '#preparazione/cose'); await p.waitForSelector('.task');
  const gruppi = await p.$$eval('details.fold', els => els.map(e => ({ k: e.dataset.group, open: e.open, cls: e.className, cnt: e.querySelector('summary .cnt').textContent, t: e.querySelector('summary').textContent.replace(/\s+/g, ' ') })));
  check('Cose da fare: gruppi per giorno in ordine di scadenza, senza scadenza in fondo', gruppi.map(g => g.k).join() === 'cose:2026-11-21,cose:2026-11-24,cose:2026-11-25,cose:_senza' && gruppi.map(g => g.cnt).join() === '1,1,1,3', JSON.stringify(gruppi));
  check('Cose da fare: l\'imminente è evidenziata e aperta, le altre chiuse con contatore', gruppi[0].cls.includes('soon') && gruppi[0].open && !gruppi[2].open && !gruppi[3].open && (await p.textContent('#view')).includes('1 entro 48 ore') && await p.locator('.task.soon').count() === 1);
  check('Cose da fare: completate in una sezione separata e chiusa', await p.locator('details.done-group:not([open]) [data-id="T7"]').count() === 1 && await p.locator('details.fold [data-id="T7"]').count() === 0);
  await L.apriTutto(p);

  // 9. Promemoria nel calendario
  check('Promemoria: riga "Imposta promemoria" solo sulle cose con scadenza', await p.locator('.task .task-cal').count() === 3 && (await p.textContent('.task:has([data-id="T4"]) .task-cal')).trim() === 'Imposta promemoria' && await p.locator('.task:has([data-id="T1"]) .task-cal').count() === 0);
  const f1 = await scarica(p, '.task:has([data-id="T4"]) .task-cal');
  check('Promemoria con orario: file .ics con identificativo stabile, istante UTC e avviso', f1.nome === 'scadenza-S1.ics' && f1.testo.includes('UID:demo.S1@altrove') && f1.testo.includes('DTSTART:20261125T023000Z') && f1.testo.includes('BEGIN:VALARM') && f1.testo.includes('Fare il check-in online del volo'));
  check('Promemoria impostato: segnato a parte, la cosa da fare NON risulta fatta', (await p.textContent('.task:has([data-id="T4"])')).includes('Promemoria inviato al calendario') && (await p.textContent('.task:has([data-id="T4"]) .task-cal')).includes('Reimposta') && await p.getAttribute('[data-act="task-toggle"][data-id="T4"]', 'aria-pressed') === 'false' && !((await prepKv(p)).demo.compiti || {}).T4 && !!(await L.idb(p, 'kv', 'calendario')).demo.S1.il);
  const f1b = await scarica(p, '.task:has([data-id="T4"]) .task-cal');
  check('Promemoria ripetuto: stesso identificativo, il Calendario aggiorna invece di duplicare', f1b.testo.match(/UID:.*/)[0] === f1.testo.match(/UID:.*/)[0]);
  await p.click('.task:has([data-id="T5"]) .task-cal'); await p.waitForSelector('#cal-ora');
  check('Scadenza senza orario: propone un orario modificabile prima di creare il file', (await p.inputValue('#cal-ora')) === '09:00');
  await p.fill('#cal-ora', '18:30');
  const f2 = await scarica(p, '[data-act="cal-confirm"]');
  check('Scadenza senza orario: usa l\'orario scelto, nel fuso della scadenza, e lo ricorda', f2.testo.includes('DTSTART:20261124T103000Z') && f2.testo.includes('orario scelto da te') && (await L.idb(p, 'kv', 'calendario')).demo.S4.ora === '18:30' && await p.locator('#cal-ora').count() === 0);
  const f3 = await scarica(p, '[data-act="cal-all"]');
  check('Esportazione cumulativa: solo le scadenze future ancora utili, ognuna una volta, con l\'orario già scelto', (f3.testo.match(/BEGIN:VEVENT/g) || []).length === 3 && ['S1', 'S2', 'S4'].every(s => (f3.testo.match(new RegExp(`UID:demo\\.${s}@altrove`, 'g')) || []).length === 1) && !f3.testo.includes('demo.S3@') && f3.testo.includes('DTSTART:20261124T103000Z'));
  await p.click('[data-act="task-toggle"][data-id="T4"]'); await p.waitForTimeout(200);
  const f4 = await scarica(p, '[data-act="cal-all"]');
  check('Esportazione cumulativa: una scadenza la cui cosa da fare è completata non viene riproposta', (f4.testo.match(/BEGIN:VEVENT/g) || []).length === 2 && !f4.testo.includes('demo.S1@'));
  const bk2 = await (async () => { await p.goto(URL + '#archivio'); await p.waitForSelector('[data-act="export-backup"]'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]); return fs.readFileSync(await d.path(), 'utf8'); })();
  check('Lo stato "nel calendario" resta su questo telefono: non entra nel backup', !bk2.includes('"calendario"'));

  // 10. Testo grande e tema scuro
  await c.close();
  { const c3 = await b.newContext({ ...dev, colorScheme: 'dark' }); await c3.clock.install({ time: new Date(PRIMA) }); const p3 = await c3.newPage(); p3.on('pageerror', e => errs.push(e.message));
    await p3.goto(URL); await p3.click('[data-act="load-demo"]'); await p3.waitForSelector('.home-head'); await p3.addStyleTag({ content: 'html{font-size:24px !important}' });
    const larghe = [];
    for (const h of ['preparazione/bagagli/P1', 'preparazione/cose', 'preparazione/scadenze', 'programma/2026-11-30']) { await p3.goto(URL + '#' + h); await p3.waitForTimeout(200); await L.apriTutto(p3); if (h.includes('bagagli')) await vista(p3, 'bagaglio'), await L.apriTutto(p3);
      if (!await p3.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.getElementById('view').scrollWidth <= document.getElementById('view').clientWidth)) larghe.push(h); }
    check('Testo grande e tema scuro: nessuno scorrimento orizzontale nelle pagine nuove', larghe.length === 0, larghe.join());
    await c3.close(); }

  check('Nessun errore JavaScript', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})();
