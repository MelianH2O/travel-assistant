// 0.10.1: costo effettivo stimato nel convertitore (commissioni carta e WeChat Pay). Chromium con profilo iPhone: NON sostituisce il collaudo su iPhone.
// Caso reale verificato da Giulia il 2/12/2026: 90 CNY al cambio 7,2697, WeChat zero = 12,38 + 0,31 = 12,69 EUR.
const { chromium } = require('playwright');
const fs = require('fs');
const L = require('./lib.cjs');
const { URL } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const okBody = { result: 'success', base_code: 'EUR', time_last_update_unix: Date.parse('2026-11-28T00:00:01Z') / 1000, rates: { EUR: 1, CNY: 7.2697, HKD: 9.05, MOP: 9.32 } };

async function apri(b, api) {
  const c = await b.newContext({ ...dev, acceptDownloads: true });
  let modo = api; const chiamate = [];
  await c.route('https://open.er-api.com/**', r => {
    chiamate.push(r.request().url());
    if (modo === 'ok') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(okBody) });
    return r.abort();
  });
  await L.fixClock(c);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  return { c, p, chiamate, setApi: m => { modo = m; } };
}
const costo = p => p.textContent('#costo-out');
async function importo(p, v) { await p.fill('#conv-amt', v); await p.waitForTimeout(80); return costo(p); }
async function tocca(p, act, val) { await p.click(`[data-act="${act}"][data-val="${val}"]`); await p.waitForTimeout(250); }

(async () => {
  const b = await chromium.launch();

  // 1. Tasso manuale = cambio Amex del caso reale
  let { c, p } = await apri(b, 'abort');
  await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo');
  await p.fill('#f-importo', '50'); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
  const spesaPrima = JSON.stringify(await L.idb(p, 'spese'));
  const archPrima = JSON.stringify(await L.idb(p, 'kv', 'archivio'));
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('#conv-amt');
  await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.fill('#rate-val', '7,2697'); await p.click('[data-act="rate-save"]'); await p.waitForTimeout(300);
  await p.click('[data-act="conv-from"][data-cur="CNY"]');
  let t = await importo(p, '90');
  check('Caso reale 90 CNY: controvalore 12,38, WeChat 0,00, Amex 0,31, addebito 12,69', t.includes('12,38 €') && t.includes('Commissione WeChat Pay') && t.includes('0,00 €') && t.includes('Commissione American Express 2,5%') && t.includes('0,31 €') && (await p.textContent('#costo-totale')).includes('12,69 €'), t);
  check('Voci separate: controvalore, commissione WeChat, commissione carta, totale', await p.locator('#costo-out .row').count() === 5);
  check('Addebito totale stimato come prima riga, poi il dettaglio (richiesta di Giulia del 3/12)', await p.locator('#costo-out .row').first().getAttribute('id') === 'costo-totale' && (await p.locator('#costo-out .row').nth(1).textContent()).startsWith('Controvalore'));
  check('Stima distinta dall\'importo contabilizzato', t.includes('È una stima') && t.includes('estratto conto') && t.includes('non vengono ricalcolate'));
  check('Cambio usato con origine, data e ora (manuale)', t.includes('1 EUR = 7,2697 CNY') && t.includes('Manuale') && /inserito il .*\d{2}:\d{2}/.test(t), t.slice(-300));
  check('Il convertitore classico resta: 90 CNY = 12,38 EUR', (await p.textContent('#conv-out')).includes('12,38'));

  t = await importo(p, '200');
  check('200 CNY (soglia inclusa): WeChat 0%, carta 0,69, totale 28,20', t.includes('27,51 €') && t.includes('fino a 200 CNY inclusi') && t.includes('0,69 €') && (await p.textContent('#costo-totale')).includes('28,20 €'), t);
  t = await importo(p, '201');
  check('201 CNY: WeChat 3% sull\'intero importo (6,03 CNY = 0,83 €), carta sul totale 0,71, totale 29,19', t.includes('27,65 €') && t.includes('6,03 CNY') && t.includes('0,83 €') && t.includes('0,71 €') && t.includes('compresa la commissione WeChat') && (await p.textContent('#costo-totale')).includes('29,19 €'), t);

  // 2. Esenzione promozionale
  await p.click('details[data-group="commissioni"] > summary'); await p.waitForTimeout(100);
  await tocca(p, 'comm-wechat', 'esente');
  t = await costo(p);
  check('Esenzione promozionale: 201 CNY senza commissione WeChat, totale 28,34', t.includes('esenzione promozionale') && !t.includes('6,03 CNY') && (await p.textContent('#costo-totale')).includes('28,34 €'), t);
  check('Dopo una scelta il pannello resta aperto e l\'importo resta', await p.locator('details[data-group="commissioni"][open]').count() === 1 && (await p.inputValue('#conv-amt')) === '201');
  await p.reload(); await p.goto(URL + '#soldi/converti'); await p.waitForSelector('#conv-amt');
  await p.click('[data-act="conv-from"][data-cur="CNY"]'); t = await importo(p, '201');
  check('Esenzione ricordata dopo il riavvio (impostazione del telefono)', (await p.textContent('#costo-totale')).includes('28,34 €') && (await L.idb(p, 'kv', 'impostazioni')).commissioni.wechat_esente === true);
  await p.click('details[data-group="commissioni"] > summary'); await p.waitForTimeout(100);
  await tocca(p, 'comm-wechat', 'standard');
  check('Esenzione tolta: torna 29,19', (await p.textContent('#costo-totale')).includes('29,19 €'));

  // 3. Carta direttamente e altra carta
  await tocca(p, 'comm-metodo', 'carta');
  t = await costo(p);
  check('Carta direttamente: nessuna voce WeChat, 201 CNY = 27,65 + 0,69 = 28,34', !t.includes('WeChat') && (await p.textContent('#costo-totale')).includes('28,34 €'), t);
  await tocca(p, 'comm-carta', 'personalizzata');
  check('Altra carta: parte dal 2,5% finché non la cambi', (await p.inputValue('#comm-pct')) === '2,5');
  await p.fill('#comm-pct', '0'); await p.waitForTimeout(150);
  t = await costo(p);
  check('Altra carta allo 0%: addebito = controvalore', t.includes('Commissione carta 0%') && (await p.textContent('#costo-totale')).includes('27,65 €'), t);
  await p.fill('#comm-pct', '1,75'); await p.waitForTimeout(150);
  check('Altra carta 1,75%: 0,48 €', (await costo(p)).includes('0,48 €') && (await L.idb(p, 'kv', 'impostazioni')).commissioni.carta_pct === 1.75);
  await p.fill('#comm-pct', 'abc'); await p.waitForTimeout(150);
  check('Percentuale non valida: resta l\'ultima valida', (await L.idb(p, 'kv', 'impostazioni')).commissioni.carta_pct === 1.75);
  await tocca(p, 'comm-carta', 'amex'); await tocca(p, 'comm-metodo', 'wechat');
  check('Ritorno ad American Express e WeChat: 29,19', (await p.textContent('#costo-totale')).includes('29,19 €'));

  // 4. Altre valute e casi limite
  await p.click('[data-act="conv-from"][data-cur="MOP"]'); t = await importo(p, '300');
  check('MOP con WeChat: la regola dei 200 CNY non viene applicata, e lo dice', t.includes('non calcolata') && t.includes('solo per pagamenti in CNY'), t);
  await p.click('[data-act="conv-from"][data-cur="EUR"]');
  check('Importo in EUR: nessuna commissione stimata, spiegato', (await costo(p)).includes('valuta estera'));
  await p.click('[data-act="conv-from"][data-cur="CNY"]'); t = await importo(p, '');
  check('Senza importo: trattini, nessun numero inventato', (await p.textContent('#costo-totale')).includes('—'));

  // 5. Niente ricalcoli, archivio intatto, backup invariato
  check('Le spese già registrate non vengono ricalcolate né modificate', JSON.stringify(await L.idb(p, 'spese')) === spesaPrima);
  check('L\'archivio del viaggio non viene toccato', JSON.stringify(await L.idb(p, 'kv', 'archivio')) === archPrima);
  await p.goto(URL + '#archivio');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]);
  const bk = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  check('Backup: formato invariato, le commissioni non entrano', bk.versione_backup === 1 && Object.keys(bk.impostazioni).join() === 'cambi_manuali' && !!bk.impostazioni.cambi_manuali.demo.CNY.salvato_il);
  await c.close();

  // 6. Online e poi offline: resta l'ultimo tasso scaricato, con data, ora e fonte
  let x = await apri(b, 'ok'); c = x.c; p = x.p;
  for (let i = 0; i < 40 && !((await L.idb(p, 'kv', 'cambi_online')) || {}).controllato_il; i++) await p.waitForTimeout(100);
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('#conv-amt');
  await p.click('[data-act="conv-from"][data-cur="CNY"]'); t = await importo(p, '90');
  check('Online: tasso aggiornato e caso reale 12,69', t.includes('Online') && t.includes('ExchangeRate') && t.includes('tasso del 2026-11-28') && /scaricato il .*\d{2}:\d{2}/.test(t) && (await p.textContent('#costo-totale')).includes('12,69 €'), t.slice(-320));
  x.setApi('abort'); await c.setOffline(true);
  await p.reload().catch(() => {}); await p.goto(URL + '#soldi/converti').catch(() => {}); await p.waitForSelector('#conv-amt');
  await p.click('[data-act="conv-from"][data-cur="CNY"]'); t = await importo(p, '201');
  check('Offline: stima con l\'ultimo tasso salvato, data, ora e fonte, avviso senza rete', t.includes('1 EUR = 7,2697 CNY') && t.includes('ExchangeRate') && /scaricato il .*\d{2}:\d{2}/.test(t) && t.includes('Senza rete') && (await p.textContent('#costo-totale')).includes('29,19 €'), t.slice(-320));
  await c.close();

  // 7. 0.10.2: commissioni nelle spese nuove, secondo il metodo di pagamento
  x = await apri(b, 'abort'); c = x.c; p = x.p;
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('#conv-amt');
  await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.fill('#rate-val', '7,2697'); await p.click('[data-act="rate-save"]'); await p.waitForTimeout(300);
  const nuova = async (importo, metodo, descr) => {
    await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo');
    await p.click('[data-act="form-chip"][data-field="valuta"][data-val="CNY"]');
    await p.click(`[data-act="form-chip"][data-field="metodo_pagamento"][data-val="${metodo}"]`);
    await p.fill('#f-importo', importo); await L.fillDescr(p, descr); await p.waitForTimeout(100);
    const prev = await p.textContent('#f-preview');
    await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
    return { prev, sp: (await L.idb(p, 'spese')).find(x => x.descrizione === descr) };
  };
  let n = await nuova('90', 'WeChat Pay', 'caso-90');
  check('Spesa 90 CNY con WeChat Pay: anteprima e importo salvato 12,69 con commissioni', n.prev.includes('12,69 EUR con commissioni stimate') && n.prev.includes('12,38 €') && n.sp.importo_eur_stimato === 12.69 && n.sp.importo_originale === 90 && n.sp.unita_per_1_eur === 7.2697, n.prev + ' ' + JSON.stringify(n.sp && n.sp.importo_eur_stimato));
  check('Il dettaglio delle commissioni resta nella spesa senza campi nuovi', n.sp.fonte_cambio.includes('commissioni stimate: WeChat 0,00 € (0%), American Express 0,31 € (2,5%)') && !('commissione' in n.sp) && !('importo_contabilizzato' in n.sp), n.sp.fonte_cambio);
  n = await nuova('201', 'WeChat Pay', 'caso-201');
  check('Spesa 201 CNY con WeChat Pay: 29,19', n.sp.importo_eur_stimato === 29.19);
  n = await nuova('90', 'Carta', 'caso-carta');
  check('Spesa 90 CNY con Carta: solo Amex, 12,69', n.sp.importo_eur_stimato === 12.69 && !n.sp.fonte_cambio.includes('WeChat'));
  n = await nuova('201', 'Alipay', 'caso-alipay');
  check('Spesa 201 CNY con Alipay: solo la carta (nessuna regola Alipay), 28,34', n.sp.importo_eur_stimato === 28.34 && !n.sp.fonte_cambio.includes('WeChat'));
  n = await nuova('90', 'Contanti', 'caso-contanti');
  check('Spesa 90 CNY in contanti: nessuna commissione, 12,38, e lo dice', n.sp.importo_eur_stimato === 12.38 && n.prev.includes('nessuna commissione per Contanti') && n.sp.fonte_cambio.includes('commissioni stimate: nessuna'));
  // correggo il metodo di una spesa nuova: si ricalcola
  await p.goto(URL + '#spesa/' + encodeURIComponent(n.sp.id)); await p.waitForSelector('#f-importo');
  await p.click('[data-act="form-chip"][data-field="metodo_pagamento"][data-val="WeChat Pay"]'); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
  check('Spesa nuova corretta da Contanti a WeChat Pay: 12,69', (await L.idb(p, 'spese')).find(x => x.id === n.sp.id).importo_eur_stimato === 12.69);
  // spesa registrata prima della 0.10.2 (senza dettaglio delle commissioni): non viene ricalcolata
  const vecchia = { ...n.sp, id: 'spesa-vecchia', descrizione: 'vecchia', metodo_pagamento: 'WeChat Pay', importo_eur_stimato: 12.38, fonte_cambio: 'Inserito a mano su questo telefono' };
  await p.evaluate(v => new Promise(r => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const t = q.result.transaction('spese', 'readwrite'); t.objectStore('spese').put(v); t.oncomplete = r; }; }), vecchia);
  await p.reload(); await p.waitForSelector('.tabbar:not([hidden])');
  await p.goto(URL + '#spesa/spesa-vecchia'); await p.waitForSelector('#f-importo');
  const pv = await p.textContent('#f-preview');
  await p.fill('[data-field="note"]', 'modificata').catch(async () => { await p.click('details.more > summary'); await p.fill('[data-field="note"]', 'modificata'); });
  await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
  const sv = (await L.idb(p, 'spese')).find(x => x.id === 'spesa-vecchia');
  check('Spesa registrata prima: anche modificandola resta senza commissioni (12,38) e lo dice', sv.importo_eur_stimato === 12.38 && sv.note === 'modificata' && !sv.fonte_cambio.includes('commissioni') && pv.includes('registrata senza commissioni'), pv);
  // esenzione WeChat dalle impostazioni del convertitore
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('#conv-amt');
  await p.click('details[data-group="commissioni"] > summary'); await p.waitForTimeout(100); await tocca(p, 'comm-wechat', 'esente');
  n = await nuova('201', 'WeChat Pay', 'caso-esente');
  check('Spesa 201 CNY con WeChat ed esenzione attiva: 28,34', n.sp.importo_eur_stimato === 28.34 && n.sp.fonte_cambio.includes('esenzione'));
  await p.goto(URL + '#soldi/riepilogo'); await p.waitForSelector('.total');
  check('Riepilogo: spiega che le spese nuove comprendono le commissioni stimate', (await p.textContent('#view')).includes('comprendono le commissioni stimate'));
  await p.goto(URL + '#soldi/spese'); await p.waitForSelector('.row');
  check('Elenco spese: importo in euro con le commissioni', (await p.textContent('#view')).includes('29,19 EUR'));
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
