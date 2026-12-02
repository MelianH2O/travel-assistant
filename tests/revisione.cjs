// Revisione UX Altrove (0.6.0): controlli automatici per UX01–UX15. Chromium con profilo iPhone: NON sostituisce il collaudo su iPhone.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { URL, REPO } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const API = 'https://open.er-api.com/v6/latest/EUR';
const okBody = { result: 'success', base_code: 'EUR', time_last_update_unix: Date.parse('2026-11-28T00:00:01Z') / 1000, rates: { EUR: 1, CNY: 8.1234, HKD: 9.05, MOP: 9.32, USD: 1.1 } };

async function apri(b, ora, { api = 'abort', opts = {}, demo = true } = {}) {
  const c = await b.newContext({ ...dev, acceptDownloads: true, ...opts });
  const chiamate = [];
  let modo = api;
  await c.route('https://open.er-api.com/**', r => {
    chiamate.push({ url: r.request().url(), method: r.request().method(), headers: r.request().headers(), body: r.request().postData() });
    if (modo === 'ok') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(okBody) });
    if (typeof modo === 'object') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(modo) });
    if (modo === 'rotto') return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ result: 'success', base_code: 'USD', rates: { CNY: 'x' } }) });
    return r.abort();
  });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  if (demo) { await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head'); }
  return { c, p, chiamate, setApi: m => { modo = m; } };
}
const unix = iso => Date.parse(iso) / 1000;
const hash = p => p.evaluate(() => location.hash);
const swipe = (p, sel, dx, dy = 0, x0 = null) => p.evaluate(([sel, dx, dy, x0]) => {
  const el = document.querySelector(sel); const r = el.getBoundingClientRect();
  const x = x0 ?? (r.left + r.width / 2), y = r.top + Math.min(r.height / 2, 40);
  const mk = (px, py) => new Touch({ identifier: 1, target: el, clientX: px, clientY: py });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x, y)], changedTouches: [mk(x, y)] }));
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x + dx, y + dy)] }));
}, [sel, dx, dy, x0]);
const css = (p, sel, prop) => p.$eval(sel, (e, prop) => getComputedStyle(e)[prop], prop);

(async () => {
  const b = await chromium.launch();
  const GIORNO = '2026-11-28T10:00:00+08:00';

  // UX01, UX02: identità, senza toccare origine, avvio, database
  let { c, p } = await apri(b, GIORNO, { demo: false });
  const man = JSON.parse(fs.readFileSync(path.join(REPO, 'docs/manifest.webmanifest'), 'utf8'));
  check('UX01 nome Altrove in titolo, manifest e schermata iniziale, con sottotitolo', (await p.title()) === 'Altrove' && man.name === 'Altrove' && man.short_name === 'Altrove' && (await p.textContent('h1')) === 'Altrove' && (await p.textContent('#view')).includes('Il tuo compagno di viaggio.'));
  check('UX01 identità tecnica invariata: start_url, scope, nessun id nuovo', man.start_url === './#oggi' && man.scope === './' && man.id === undefined);
  check('UX02 icone nuove presenti e dichiarate', man.icons.every(i => fs.existsSync(path.join(REPO, 'docs', i.src))) && (await p.getAttribute('link[rel="apple-touch-icon"]', 'href')) === 'icons/altrove-180.png');
  await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
  check('UX01 database principale e chiavi invariati (versione 1); dalla 0.10.0 le immagini stanno in un database a parte', (await p.evaluate(async () => (await indexedDB.databases()).map(d => d.name + '@' + d.version).sort().join(','))) === 'travel-assistant-media@1,travel-assistant@1' && !!(await L.idb(p, 'kv', 'archivio')));

  // UX03: guscio fisso, il documento non scorre, il fondo è raggiungibile
  const guscio = await p.evaluate(() => ({ doc: document.documentElement.scrollHeight <= window.innerHeight, tb: Math.round(document.querySelector('.tabbar').getBoundingClientRect().bottom) === window.innerHeight, pos: getComputedStyle(document.querySelector('.tabbar')).position }));
  check('UX03 il documento non scorre e la barra in basso non è più "fixed"', guscio.doc && guscio.tb && guscio.pos !== 'fixed');
  for (const [nome, fs2] of [['testo normale', null], ['testo ingrandito', 26]]) {
    if (fs2) await p.addStyleTag({ content: `html{font-size:${fs2}px !important}` });
    const fondo = await p.evaluate(() => { const v = document.getElementById('view'); v.scrollTop = v.scrollHeight; const last = v.lastElementChild.getBoundingClientRect(); return { ok: last.bottom <= document.querySelector('.tabbar').getBoundingClientRect().top + 1, top: v.getBoundingClientRect().top >= 0 }; });
    check(`UX03 ultimo elemento della Home raggiungibile sopra la barra (${nome})`, fondo.ok && fondo.top);
  }
  // UX04: SOS allineato alla data, senza sovrapposizioni anche con testo ingrandito
  const sos = await p.evaluate(() => { document.getElementById('view').scrollTop = 0; const s = document.querySelector('.sos').getBoundingClientRect(), e = document.querySelector('.home-head .eyebrow').getBoundingClientRect(), g = document.querySelector('.home-head .grow').getBoundingClientRect(); return { dy: Math.abs(s.top - e.top), sovr: s.left < g.right - 1, dentro: s.right <= window.innerWidth }; });
  check('UX04 SOS in alto a destra, allineato alla riga della data, senza sovrapposizioni (testo ingrandito)', sos.dy <= 6 && !sos.sovr && sos.dentro, JSON.stringify(sos));
  await c.close();

  ({ c, p } = await apri(b, GIORNO));
  // UX05: Oggi al centro
  check('UX05 ordine della barra: Programma, Hotel, Oggi, Soldi, Altro', (await p.locator('.tabbar a').evaluateAll(a => a.map(x => x.dataset.tab).join(','))) === 'programma,hotel,oggi,soldi,altro');
  check('UX05 scheda attiva riconoscibile non solo dal colore', (await css(p, '.tabbar a[aria-current="page"]', 'boxShadow')) !== 'none');

  // UX06: swipe
  await swipe(p, '.next', -140); await p.waitForTimeout(150);
  check('UX06 swipe a sinistra dalla Home: Soldi', (await hash(p)) === '#soldi');
  await swipe(p, '#view', 140); await p.waitForTimeout(150);
  check('UX06 swipe a destra: torna a Oggi', (await hash(p)) === '#oggi');
  await swipe(p, '.next', 140); await p.waitForTimeout(150);
  await swipe(p, '#view', 140); await p.waitForTimeout(150);
  check('UX06 stesso ordine dei pulsanti: Hotel, poi Programma', (await hash(p)) === '#programma');
  await swipe(p, '#view', 140); await p.waitForTimeout(150);
  check('UX06 al primo pulsante lo swipe non fa nulla', (await hash(p)) === '#programma');
  await swipe(p, '.daystrip', -140); await p.waitForTimeout(150);
  check('UX06 nessun conflitto con la striscia dei giorni (scorre in orizzontale)', (await hash(p)) === '#programma');
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  await swipe(p, '.next', -90, 120); await p.waitForTimeout(150);
  check('UX06 uno scorrimento in diagonale o verticale non cambia sezione', (await hash(p)) === '#oggi');
  await swipe(p, '.next', -140, 0, 10); await p.waitForTimeout(150);
  check('UX06 dal bordo dello schermo non parte (gesti di sistema)', (await hash(p)) === '#oggi');
  await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo'); await p.fill('#f-importo', '12');
  await swipe(p, '.subhead', -160); await p.waitForTimeout(150);
  check('UX06 nel modulo spesa lo swipe è disattivato: nessun dato perso', (await hash(p)) === '#spesa/nuova' && (await p.inputValue('#f-importo')) === '12');
  await p.goto(URL + '#hotel'); await p.click('#view a.row'); await p.click('[data-act="taxi"]'); await p.waitForSelector('#overlay:not([hidden])');
  await swipe(p, '#overlay', -160); await p.waitForTimeout(150);
  check('UX06 con la schermata Tassista aperta lo swipe è disattivato', (await hash(p)).startsWith('#hotel/') && await p.locator('#overlay:not([hidden])').count() === 1);
  await p.click('#overlay [data-act="close-overlay"]');

  // UX07, UX08, UX09
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  const q = await p.locator('.quick4 a').evaluateAll(a => a.map(x => { const s = getComputedStyle(x), i = getComputedStyle(x.querySelector('.ico')); return [s.backgroundColor, s.borderTopColor, s.borderTopWidth, i.color].join('|'); }));
  const cardBg = await css(p, '.next', 'backgroundColor');
  check('UX08 quattro scorciatoie con lo stesso trattamento', new Set(q).size === 1, q[0]);
  check('UX07 scorciatoie distinte dalle schede: fondo diverso e bordo visibile', !q[0].startsWith(cardBg) && parseFloat(q[0].split('|')[2]) >= 1);
  check('UX07 pulsanti secondari con bordo (non solo colore)', parseFloat(await css(p, '.hc-actions a.btn:not(.org)', 'borderTopWidth')) >= 1 && parseFloat(await css(p, '.mini', 'borderTopWidth')) >= 1);
  await p.keyboard.press('Tab');
  check('UX07 focus da tastiera visibile', await p.evaluate(() => { document.querySelector('.quick4 a').focus(); const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; }));
  check('UX09 IP al posto di App, collegato al comando "Controllo IP"', (await p.locator('.quick4 a').allTextContents()).map(s => s.trim()).join(',') === 'Converti,Spesa,Traduci,IP' && (await p.getAttribute('.quick4 a.q-ip', 'href')) === 'shortcuts://run-shortcut?name=Controllo%20IP' && (await p.getAttribute('.quick4 a.q-ip', 'aria-label')).includes('serve la rete'));
  // UX10, UX11
  await p.goto(URL + '#altro');
  check('UX10 Mappe in Altro: apre l\'app, senza destinazione né posizione', (await p.getAttribute('#view a.row:has-text("Mappe")', 'href')) === 'maps://');
  check('UX09 il percorso generico agli strumenti resta in Altro', await p.locator('#view a[href="#strumenti"]').count() === 1);
  await p.goto(URL + '#strumenti');
  const st = await p.textContent('#view');
  check('UX11 nella demo restano solo i comandi utili (Controllo IP); traduzione intatta', await p.locator('#view .card a.row').count() === 1 && st.includes('Controllo IP') && !st.includes('Apri Comandi Rapidi') && !st.includes('Travel Assistant'));
  check('UX09 spiegato che serve la rete e che non prova la sicurezza di una VPN', st.includes('ha bisogno della rete') && st.includes('non dimostra che una VPN sia sicura'));
  await p.goto(URL + '#frasi');
  check('UX11 traduttore ancora configurato', await p.locator('[data-act="tr-run"]').count() === 1);

  // UX15: Soldi
  await p.goto(URL + '#soldi/spese'); await p.waitForSelector('.seg3');
  const seg = await p.locator('.seg3 a').evaluateAll(a => a.map(x => { const s = getComputedStyle(x), r = x.getBoundingClientRect(); return { t: x.textContent.trim(), h: r.height, bw: parseFloat(s.borderTopWidth), bg: s.backgroundColor, cur: x.getAttribute('aria-current'), ico: x.querySelectorAll('svg').length, clip: x.scrollWidth > x.clientWidth + 1 }; }));
  check('UX15 tre pulsanti Converti, Spese, Riepilogo, senza icone', seg.map(x => x.t).join(',') === 'Converti,Spese,Riepilogo' && seg.every(x => x.ico === 0));
  check('UX15 altezza minima 44 punti e bordo visibile anche sui non selezionati', seg.every(x => x.h >= 44 && x.bw >= 1));
  check('UX15 attivo pieno, diverso dagli altri, con aria-current', seg[1].cur === 'page' && seg[1].bg !== seg[0].bg && seg[0].bg === seg[2].bg);
  await p.addStyleTag({ content: 'html{font-size:26px !important}' });
  const segG = await p.locator('.seg3 a').evaluateAll(a => a.every(x => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= window.innerWidth));
  check('UX15 nessun taglio con testo ingrandito', segG);
  await c.close();

  // UX09: archivio senza comando "Controllo IP": resta App, nessun pulsante vuoto
  ({ c, p } = await apri(b, GIORNO));
  await p.goto(URL + '#archivio'); await L.chooseFile(p, '[data-act="import-archive"]', L.DEMO + 'test-schema-1-0.json');
  const haIp = JSON.parse(fs.readFileSync(L.DEMO + 'test-schema-1-0.json', 'utf8')).collegamenti?.some(l => /controllo\s*ip/i.test(l.etichetta || l.titolo || ''));
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  const quarto = (await p.locator('.quick4 a').last().textContent()).trim();
  check('UX09 senza il comando nell\'archivio resta "App"; con il comando compare "IP"', haIp ? quarto === 'IP' : quarto === 'App', `quarto=${quarto} haIp=${haIp}`);
  await c.close();

  // UX14: cambi online
  let x = await apri(b, GIORNO, { api: 'ok' }); c = x.c; p = x.p;
  await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo');
  for (let i = 0; i < 40 && !((await L.idb(p, 'kv', 'cambi_online')) || {}).controllato_il; i++) await p.waitForTimeout(100);
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('.seg3');
  let t = await p.textContent('#view');
  check('UX14 tasso online in uso, con etichetta e data; il nome del servizio non è nelle righe (0.6.1)', t.includes('8,1234') && t.includes('online') && !(await p.textContent('#view .card.tight:has([data-act="rate-edit"])')).includes('ExchangeRate') && t.includes('agg. 2026-11-28') && !/8,1234 CNY[^]*?DIMOSTRATIVO[^]*?HKD/.test(t.split('1 EUR = 9,05')[0]));
  check('UX14 attribuzione della fonte visibile', await p.locator('a[href="https://www.exchangerate-api.com"]').count() === 1);
  const ch = x.chiamate[0];
  check('UX14 la richiesta non porta dati: GET senza parametri, corpo, cookie o referrer', x.chiamate.length >= 1 && ch.url === API && ch.method === 'GET' && !ch.body && !ch.headers.cookie && !ch.headers.referer, JSON.stringify(ch && { u: ch.url, m: ch.method, r: ch.headers.referer }));
  check('UX14 una sola richiesta: non si ripete a ogni schermata', x.chiamate.length === 1, String(x.chiamate.length));
  // spesa con il tasso online, poi il tasso cambia: la spesa non viene ricalcolata
  await p.goto(URL + '#spesa/nuova'); await p.fill('#f-importo', '81,234'.replace('81,234', '81,23')); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
  const sp1 = (await L.idb(p, 'spese'))[0];
  check('UX14 la spesa nuova registra il tasso online e la sua fonte', sp1.unita_per_1_eur === 8.1234 && /ExchangeRate/.test(sp1.fonte_cambio), JSON.stringify([sp1.unita_per_1_eur, sp1.fonte_cambio]));
  // senza rete: resta l'ultimo tasso valido
  x.setApi('abort'); await c.setOffline(true);
  await p.reload(); await p.goto(URL + '#soldi/converti').catch(() => {}); await p.waitForSelector('.seg3');
  check('UX14 offline: ultimo tasso online ancora disponibile', (await p.textContent('#view')).includes('8,1234'));
  await p.click('[data-act="rates-refresh"]'); await p.waitForTimeout(600);
  check('UX14 errore di rete non distruttivo: avviso e tassi invariati', (await p.textContent('#toast')).includes('Restano quelli salvati') && (await p.textContent('#view')).includes('8,1234') && (await L.idb(p, 'kv', 'cambi_online')).tassi.CNY.v === 8.1234);
  await c.setOffline(false); x.setApi('rotto');
  await p.click('[data-act="rates-refresh"]'); await p.waitForTimeout(600);
  let co = await L.idb(p, 'kv', 'cambi_online');
  check('UX14 risposta non valida scartata: tassi invariati', co.tassi.CNY.v === 8.1234 && co.tassi.HKD.v === 9.05);
  check('Cambi: ogni valuta conserva il suo tasso con data, fonte e momento dello scarico', ['CNY', 'HKD', 'MOP'].every(v => co.tassi[v].data === '2026-11-28' && /ExchangeRate/.test(co.tassi[v].fonte) && !!co.tassi[v].scaricato_il) && !!co.controllato_il);
  // risposta più vecchia: non sovrascrive nulla
  x.setApi({ ...okBody, time_last_update_unix: unix('2026-11-20T00:00:01Z'), rates: { EUR: 1, CNY: 7.01, HKD: 7.02, MOP: 7.03 } });
  await p.click('[data-act="rates-refresh"]'); await p.waitForTimeout(600);
  co = await L.idb(p, 'kv', 'cambi_online');
  check('Cambi: una risposta più vecchia non sovrascrive i tassi più recenti', co.tassi.CNY.v === 8.1234 && co.tassi.HKD.v === 9.05 && co.tassi.MOP.v === 9.32 && co.tassi.CNY.data === '2026-11-28' && !(await p.textContent('#view')).includes('7,01'));
  // risposta parziale più recente: aggiorna solo la valuta presente, le altre restano con la loro data
  x.setApi({ ...okBody, time_last_update_unix: unix('2026-11-29T00:00:01Z'), rates: { EUR: 1, CNY: 8.3, HKD: 'n/d', MOP: -1 } });
  await p.click('[data-act="rates-refresh"]'); await p.waitForTimeout(600);
  co = await L.idb(p, 'kv', 'cambi_online');
  check('Cambi: una risposta parziale aggiorna solo la valuta valida e non cancella le altre', co.tassi.CNY.v === 8.3 && co.tassi.CNY.data === '2026-11-29' && co.tassi.HKD.v === 9.05 && co.tassi.HKD.data === '2026-11-28' && co.tassi.MOP.v === 9.32);
  t = await p.textContent('#view');
  check('Cambi: ogni riga mostra la data del proprio tasso', t.includes('8,3 CNY') && t.includes('agg. 2026-11-29') && t.includes('agg. 2026-11-28'));
  // manuale: non viene sostituito dall'online
  await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.fill('#rate-val', '7,5'); await p.click('[data-act="rate-save"]'); await p.waitForTimeout(300);
  x.setApi('ok'); await p.click('[data-act="rates-refresh"]'); await p.waitForTimeout(600);
  t = await p.textContent('#view');
  check('UX14 il tasso manuale resta e si distingue da quello online', t.includes('1 EUR = 7,5 CNY') && t.includes('manuale') && t.includes('9,05'));
  check('Cambi: precedenza del manuale spiegata, con il tasso online non usato in chiaro', t.includes('Quale tasso viene usato') && t.includes('Tasso online disponibile (8,3, agg. 2026-11-29): non usato, perché vale il tuo tasso manuale') && (await L.idb(p, 'kv', 'cambi_online')).tassi.CNY.v === 8.3);
  check('UX14 nessun ricalcolo delle spese già salvate', (await L.idb(p, 'spese'))[0].unita_per_1_eur === 8.1234 && (await L.idb(p, 'spese'))[0].importo_eur_stimato === sp1.importo_eur_stimato);
  await p.goto(URL + '#archivio');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]);
  const bk = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  check('Backup: formato e identificativo invariati', bk.tipo === 'backup' && bk.app === 'travel-assistant' && bk.versione_backup === 1);
  check('Backup: contiene i tassi online per valuta, con data e fonte', bk.cambi_online && bk.cambi_online.tassi.CNY.v === 8.3 && bk.cambi_online.tassi.CNY.data === '2026-11-29' && bk.cambi_online.tassi.HKD.v === 9.05 && /ExchangeRate/.test(bk.cambi_online.tassi.HKD.fonte));
  const fBk = path.join(L.WORK, 'backup-cambi.json'); fs.writeFileSync(fBk, JSON.stringify(bk));
  // togliendo il manuale si torna al tasso online, senza rete
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('.seg3');
  await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.click('[data-act="rate-reset"]'); await p.waitForTimeout(300);
  t = await p.textContent('#view');
  check('Cambi: tolto il manuale torna in uso il tasso online', t.includes('1 EUR = 8,3 CNY') && !t.includes('non usato, perché vale'));
  await c.close();

  // Ripristino senza rete su un telefono "nuovo": i tassi online del backup sono subito utilizzabili
  x = await apri(b, GIORNO, { api: 'abort' }); c = x.c; p = x.p;
  await c.setOffline(true); const prima = x.chiamate.length;
  check('Cambi: telefono nuovo senza rete, nessun tasso online salvato', Object.keys(((await L.idb(p, 'kv', 'cambi_online')) || { tassi: {} }).tassi).length === 0);
  await p.goto(URL + '#archivio').catch(() => {}); await L.chooseFile(p, '[data-act="restore-backup"]', fBk);
  await p.click('[data-act="restore-confirm"][data-arch="0"]'); await p.waitForTimeout(500);
  await p.goto(URL + '#soldi/converti').catch(() => {}); await p.waitForSelector('.seg3');
  t = await p.textContent('#view');
  check('Ripristino offline: i tassi online del backup sono in uso, con data e fonte', t.includes('1 EUR = 9,05 HKD') && t.includes('1 EUR = 9,32 MOP') && t.includes('agg. 2026-11-28') && await p.locator('a[href="https://www.exchangerate-api.com"]').count() === 1 && x.chiamate.length === prima);
  check('Ripristino offline: il manuale del backup resta in testa, con l\'online indicato', t.includes('1 EUR = 7,5 CNY') && t.includes('Tasso online disponibile (8,3'));
  await p.reload().catch(() => {}); await p.goto(URL + '#soldi/converti').catch(() => {}); await p.waitForSelector('.seg3');
  check('Ripristino offline: i tassi restano dopo il riavvio', (await p.textContent('#view')).includes('1 EUR = 9,05 HKD'));
  await c.close();

  // Ripristino su un telefono con tassi più recenti del backup: restano i più recenti, valuta per valuta
  x = await apri(b, GIORNO, { api: { ...okBody, time_last_update_unix: unix('2026-11-30T00:00:01Z'), rates: { EUR: 1, CNY: 8.6, HKD: 9.6 } } }); c = x.c; p = x.p;
  for (let i = 0; i < 40 && !((await L.idb(p, 'kv', 'cambi_online')) || {}).controllato_il; i++) await p.waitForTimeout(100);
  x.setApi('abort');
  await p.goto(URL + '#archivio'); await L.chooseFile(p, '[data-act="restore-backup"]', fBk);
  await p.click('[data-act="restore-confirm"][data-arch="0"]'); await p.waitForTimeout(500);
  co = await L.idb(p, 'kv', 'cambi_online');
  check('Ripristino: un backup più vecchio non sovrascrive i tassi più recenti', co.tassi.CNY.v === 8.6 && co.tassi.HKD.v === 9.6 && co.tassi.CNY.data === '2026-11-30');
  check('Ripristino: dal backup entra solo la valuta che mancava', co.tassi.MOP.v === 9.32 && co.tassi.MOP.data === '2026-11-28');
  // backup con tassi online non validi: rifiutato per intero, nessun dato toccato
  const fRotto = path.join(L.WORK, 'backup-cambi-rotto.json'); fs.writeFileSync(fRotto, JSON.stringify({ ...bk, cambi_online: { controllato_il: 'ieri', tassi: { CNY: { v: -3, data: 'boh' } } } }));
  await p.goto(URL + '#archivio'); await L.chooseFile(p, '[data-act="restore-backup"]', fRotto);
  const dopo = await L.idb(p, 'kv', 'cambi_online');
  check('Ripristino: backup con tassi online non validi rifiutato, tassi invariati', await p.locator('[data-act="restore-confirm"]').count() === 0 && dopo.tassi.CNY.v === 8.6);
  // backup della 0.5 (senza tassi online): si ripristina come prima
  const vecchio = { ...bk }; delete vecchio.cambi_online;
  const fVecchio = path.join(L.WORK, 'backup-senza-cambi.json'); fs.writeFileSync(fVecchio, JSON.stringify(vecchio));
  await p.goto(URL + '#archivio'); await L.chooseFile(p, '[data-act="restore-backup"]', fVecchio);
  await p.click('[data-act="restore-confirm"][data-arch="0"]'); await p.waitForTimeout(500);
  check('Ripristino: un backup precedente (senza tassi online) funziona e non cancella i tassi', (await L.idb(p, 'kv', 'cambi_online')).tassi.CNY.v === 8.6 && (await p.textContent('#view')).includes('Backup ripristinato'));
  await c.close();

  // 0.6.1: X in alto a destra che riporta alla Home, su ogni pagina tranne la Home
  ({ c, p } = await apri(b, '2026-11-20T10:00:00+01:00'));
  check('X: assente nella Home', await p.locator('.home-x').count() === 0);
  const pagine = ['programma', 'hotel', 'soldi/converti', 'soldi/spese', 'soldi/riepilogo', 'altro', 'frasi', 'strumenti', 'emergenze', 'archivio', 'impostazioni', 'preparazione', 'preparazione/bagagli', 'preparazione/cose', 'preparazione/scadenze', 'spesa/nuova'];
  const esiti = [];
  for (const h of pagine) {
    await p.goto(URL + '#' + h); await p.waitForTimeout(120);
    esiti.push(await p.evaluate(h => { const x = document.querySelector('.home-x'); if (!x) return h + ': manca'; const r = x.getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect();
      const sovr = [...document.querySelectorAll('#view a, #view button, #view input')].filter(e => e !== x && !x.contains(e)).some(e => { const q = e.getBoundingClientRect(); return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; });
      return (document.querySelectorAll('.home-x').length === 1 && r.width >= 44 && r.height >= 44 && r.right <= v.right && r.right >= v.right - 40 && r.top - v.top < 30 && !sovr) ? '' : h + ': ' + JSON.stringify({ w: r.width, h: r.height, right: v.right - r.right, top: r.top - v.top, sovr }); }, h));
  }
  check('X: presente in alto a destra su tutte le altre pagine, 44 punti, senza sovrapposizioni', esiti.every(e => !e), esiti.filter(Boolean).join(' | '));
  await p.goto(URL + '#hotel'); await p.click('#view a.row'); await p.waitForTimeout(150);
  check('X: presente anche nel dettaglio di un hotel', await p.locator('.home-x').count() === 1);
  await p.click('.home-x'); await p.waitForSelector('.home-head');
  check('X: un tocco riporta alla Home', (await hash(p)) === '#oggi' && (await p.getAttribute('.tabbar a[aria-current="page"]', 'data-tab')) === 'oggi');
  await p.goto(URL + '#preparazione/cose'); await p.addStyleTag({ content: 'html{font-size:26px !important}' }); await p.waitForTimeout(100);
  check('X: con testo ingrandito resta dentro lo schermo', await p.evaluate(() => { const r = document.querySelector('.home-x').getBoundingClientRect(); return r.right <= window.innerWidth && r.left >= 0; }));
  await c.close();

  // tema scuro: pulsanti ancora distinti
  ({ c, p } = await apri(b, GIORNO, { opts: { colorScheme: 'dark' } }));
  await p.goto(URL + '#soldi/converti'); await p.waitForSelector('.seg3');
  const sd = await p.locator('.seg3 a').evaluateAll(a => a.map(x => getComputedStyle(x).backgroundColor));
  check('Tema scuro: pulsante attivo di Soldi distinto dagli altri', sd[0] !== sd[1]);
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})();
