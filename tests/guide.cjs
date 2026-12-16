// 0.10.0: Guide del giorno. Card del Programma, pagina della guida, pacchetto immagini.
// Solo dati inventati: archivio e pacchetti di prova derivano dalla demo e sono generati al volo.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { URL } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const F = L.fixtures();
const demo = () => JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8'));
const pacchetto = () => JSON.parse(fs.readFileSync(L.DEMO + 'immagini-demo.json', 'utf8'));

// Pacchetti di prova
const PK = pacchetto();
const sha = id => PK.immagini.find(m => m.media_id === id).sha256;
function parziale(ids, extra = {}) {
  const p = pacchetto(); p.completo = false;
  p.immagini = p.immagini.filter(m => ids.includes(m.media_id));
  p.dati = Object.fromEntries(p.immagini.map(m => [m.sha256, p.dati[m.sha256]]));
  return Object.assign(p, extra);
}
// M01 con il contenuto (valido) di un'altra immagine: serve a provare sostituzione e revisioni
function m01Diversa(revisione) {
  const p = parziale(['M02'], { revisione });
  p.immagini[0].media_id = 'M01';
  return p;
}
const file = {
  completo: F.write('pk-completo.json', PK),
  parziale: F.write('pk-parziale.json', parziale(['M01', 'M02', 'M06'])),
  altroViaggio: F.write('pk-altro.json', { ...pacchetto(), id_viaggio: 'altro-viaggio' }),
  versione: F.write('pk-versione.json', { ...pacchetto(), versione_pacchetto: 99 }),
  troncato: F.write('pk-troncato.json', JSON.stringify(PK).slice(0, 5000)),
  nonPacchetto: F.write('pk-archivio.json', demo()),
  incompleto: F.write('pk-incompleto.json', (() => { const p = pacchetto(); delete p.dati[sha('M03')]; return p; })()),
  completoFalso: F.write('pk-completo-falso.json', (() => { const p = parziale(['M01', 'M02']); p.completo = true; return p; })()),
  impronta: F.write('pk-impronta.json', (() => { const p = pacchetto(); p.dati[sha('M03')] = p.dati[sha('M04')]; return p; })()),
  finto: F.write('pk-finto.json', (() => { const p = parziale(['M01']); const d = Buffer.from('questo non è un file immagine'); const h = require('crypto').createHash('sha256').update(d).digest('hex');
    p.immagini[0].sha256 = h; p.manifesto = [{ media_id: 'M01', sha256: h }]; p.dati = { [h]: d.toString('base64') }; return p; })()),
  vecchio: F.write('pk-vecchio.json', m01Diversa('20200101-000000')),
  nuovo: F.write('pk-nuovo.json', m01Diversa('20991231-235959')),
};
// Archivi di prova
const a13 = (() => { const a = demo(); a.versione = '1.3'; delete a.guide; delete a.guide_sezioni; delete a.media;
  for (const x of a.attivita) for (const k of ['immagine', 'guida_id', 'indicazioni', 'info_pratiche', 'avvertenze', 'indirizzo', 'coordinate', 'sistema_coordinate']) delete x[k];
  a.collegamenti = a.collegamenti.filter(l => l.riferimento_tipo !== 'guida'); return a; })();
const aParziale = (() => { const a = demo(); a.guide = []; a.guide_sezioni = []; for (const x of a.attivita) x.guida_id = ''; a.collegamenti = a.collegamenti.filter(l => l.riferimento_tipo !== 'guida'); return a; })();
const aSenzaM07 = (() => { const a = demo(); a.media = a.media.filter(m => m.media_id !== 'M07'); for (const s of a.guide_sezioni) if (Array.isArray(s.media)) s.media = s.media.filter(x => x !== 'M07'); else if (typeof s.media === 'string') s.media = s.media.split(',').map(x => x.trim()).filter(x => x && x !== 'M07').join(','); return a; })();
const fArch = { demo: F.write('arch-demo.json', demo()), a13: F.write('arch-13.json', a13), parziale: F.write('arch-parziale.json', aParziale), senzaM07: F.write('arch-senza-m07.json', aSenzaM07) };

async function apri(b, { archivio, scheme = 'light' } = {}) {
  const c = await b.newContext({ ...dev, colorScheme: scheme, permissions: ['clipboard-read', 'clipboard-write'] });
  await L.fixClock(c);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  if (archivio) { await L.chooseFile(p, '[data-act="import-archive"]', archivio); await p.waitForTimeout(300); }
  else { await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head'); await p.waitForTimeout(400); }
  return { c, p };
}
const vai = async (p, h, sel = '#view') => { await p.goto(URL + h); await p.waitForSelector(sel); await p.waitForTimeout(350); };
const importaArchivio = async (p, f) => { await vai(p, '#archivio'); await L.chooseFile(p, '[data-act="import-archive"]', f); await p.waitForTimeout(400); };
const importaPacchetto = async (p, f) => { await vai(p, '#archivio', '#media-panel'); await L.chooseFile(p, '[data-act="media-import"]', f); await p.waitForTimeout(600); return (await p.textContent('#media-panel')).replace(/\s+/g, ' '); };
const conteggio = async p => (await p.textContent('#media-panel .mcount b')).replace(/\s+/g, '');
const indiceMedia = p => p.evaluate(() => new Promise(r => { const q = indexedDB.open('travel-assistant-media'); q.onsuccess = () => { const t = q.result.transaction(['indice', 'blob']); const a = t.objectStore('indice').getAll(), k = t.objectStore('blob').getAllKeys(); t.oncomplete = () => r({ indice: Object.fromEntries(a.result.map(x => [x.id_viaggio + '|' + x.media_id, x.sha256])), blob: k.result }); }; }));
const immaginiCaricate = (p, sel) => p.$$eval(sel + ' img[data-media]', els => els.map(e => e.complete && e.naturalWidth > 0));
const fuoriSchermo = p => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('#view *')].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1 && !e.closest('.gmedia.multi, .daystrip, .days, [class*="strip"]'); }));

(async () => {
  const M = await import('../docs/js/model.js');

  // ---------- modello ----------
  const v14 = M.validateArchive(demo()), v13 = M.validateArchive(a13), vp = M.validateArchive(aParziale);
  check('Modello: archivio 1.4 completo valido, con guide, sezioni e immagini', v14.ok && v14.archivio.guide.length === 3 && v14.archivio.guide_sezioni.length === 13 && v14.archivio.media.length === 7);
  check('Modello: archivio 1.3 senza le nuove strutture valido, elenchi vuoti', v13.ok && v13.archivio.guide.length === 0 && v13.archivio.media.length === 0 && v13.archivio.attivita.every(a => a.guida_id === '' && a.immagine === ''), (v13.errori || []).join('|'));
  check('Modello: archivio con strutture parziali (immagini senza guide) valido', vp.ok && vp.archivio.guide.length === 0 && vp.archivio.media.length === 7, (vp.errori || []).join('|'));
  const rotto = demo(); rotto.guide_sezioni[0].guida_id = 'G99'; rotto.media.push({ ...rotto.media[0] });
  const vr = M.validateArchive(rotto);
  check('Modello: sezione di una guida inesistente e immagine doppia rifiutate con messaggio', !vr.ok && vr.errori.length >= 2, (vr.errori || []).join('|'));
  const sez = M.guideSections(v14.archivio, 'G01');
  const disordine = demo(); disordine.guide_sezioni.reverse();
  check('Modello: sezioni nell\'ordine indicato dall\'archivio, anche se le righe arrivano mescolate', sez.map(s => s.sezione_id).join() === 'GS01,GS02,GS03,GS04,GS05,GS06,GS07,GS08,GS09,GS10' && M.guideSections(M.validateArchive(disordine).archivio, 'G01').map(s => s.sezione_id).join() === sez.map(s => s.sezione_id).join());
  const st0 = M.mediaStatus(v14.archivio, {});
  check('Modello: stato immagini senza pacchetto: 7 richieste, 0 presenti, 7 mancanti', st0.richiesti.length === 7 && st0.presenti.length === 0 && st0.mancanti.length === 7);
  const ok = M.validateImagePackage(PK, { idViaggio: 'demo' });
  check('Pacchetto valido riconosciuto', ok.ok && ok.pacchetto.immagini.length === 7 && ok.pacchetto.completo);
  check('Pacchetto di un altro viaggio rifiutato', !M.validateImagePackage(PK, { idViaggio: 'altro' }).ok);
  check('Pacchetto di versione sconosciuta rifiutato', !M.validateImagePackage({ ...PK, versione_pacchetto: 99 }, { idViaggio: 'demo' }).ok);
  check('Pacchetto senza i dati di un\'immagine rifiutato', !M.validateImagePackage(JSON.parse(fs.readFileSync(file.incompleto, 'utf8')), { idViaggio: 'demo' }).ok);
  check('Pacchetto dichiarato completo ma parziale rifiutato', !M.validateImagePackage(JSON.parse(fs.readFileSync(file.completoFalso, 'utf8')), { idViaggio: 'demo' }).ok);
  check('Valori che non sono pacchetti non fanno eccezione', [null, [], 'x', 5, {}, { tipo: 'immagini' }].every(x => M.validateImagePackage(x, { idViaggio: 'demo' }).ok === false));
  const piano = M.imagePackagePlan({ revisione: '20260101-000000', immagini: [{ media_id: 'A', sha256: 'x' }, { media_id: 'B', sha256: 'y' }, { media_id: 'C', sha256: 'z' }, { media_id: 'D', sha256: 'w' }] }, { A: { sha256: 'x', revisione: '20250101-000000' }, B: { sha256: 'q', revisione: '20250101-000000' }, C: { sha256: 'q', revisione: '20270101-000000' } });
  check('Piano di importazione: uguale, sostituita se più recente, mai da una più vecchia, nuova', piano.uguali[0].media_id === 'A' && piano.sostituite[0].media_id === 'B' && piano.obsolete[0].media_id === 'C' && piano.nuove[0].media_id === 'D');

  { const A = M.validateArchive(demo()).archivio, g30 = A.giorni.find(x => x.data === '2026-11-30');
    const l = M.hotelLinks(A, g30);
    check('Hotel: due attività "hotel" con orario nel giorno di cambio → check-out di partenza e check-in di arrivo', l.per.A09?.ruolo === 'checkout' && l.per.A09.hotel.hotel_id === 'D1' && l.per.A21?.ruolo === 'checkin' && l.per.A21.hotel.hotel_id === 'D2' && !l.incerte);
    const varia = f => { const d = demo(); f(d); const v = M.validateArchive(d).archivio; return M.hotelLinks(v, v.giorni.find(x => x.data === '2026-11-30')); };
    const una = varia(d => { d.attivita = d.attivita.filter(x => x.attivita_id !== 'A21'); });
    check('Hotel: una sola attività "hotel" nel giorno di cambio → nessuna associazione (resta incerta)', Object.keys(una.per).length === 0 && una.incerte);
    const senzaOra = varia(d => { const x = d.attivita.find(y => y.attivita_id === 'A21'); x.ora_inizio = ''; x.fascia = 'pomeriggio'; });
    check('Hotel: una delle due senza orario → nessuna associazione', Object.keys(senzaOra.per).length === 0 && senzaOra.incerte);
    const titoli = varia(d => { d.attivita = d.attivita.filter(x => x.attivita_id !== 'A21'); d.attivita.find(y => y.attivita_id === 'A09').titolo = 'Check-in Hotel Esempio Porto'; });
    check('Hotel: i titoli non vengono letti (un titolo "Check-in …" da solo non associa nulla)', Object.keys(titoli.per).length === 0);
    const contrasto = varia(d => { d.attivita.find(y => y.attivita_id === 'A21').nome_locale = '别的酒店'; });
    check('Hotel: nome locale diverso da quello della scheda → nessuna associazione', Object.keys(contrasto.per).length === 0 && contrasto.incerte);
    const arrivo = (() => { const d = demo(); d.attivita.push({ ...d.attivita.find(y => y.attivita_id === 'A21'), attivita_id: 'AX', data: '2026-11-27', ora_inizio: '16:00', titolo: 'Arrivo' }); const v = M.validateArchive(d).archivio; return M.hotelLinks(v, v.giorni.find(x => x.data === '2026-11-27')); })();
    check('Hotel: giorno di solo arrivo con una attività "hotel" → check-in di quell\'hotel', arrivo.per.AX?.ruolo === 'checkin' && arrivo.per.AX.hotel.hotel_id === 'D1');
    const nessuna = l => Object.keys(l.per).length === 0 && l.incerte;
    const stessoAlbergo = varia(d => { const x = d.attivita.find(y => y.attivita_id === 'A21'); x.ora_inizio = '10:30'; x.titolo = 'Ritiro bagagli in hotel'; });
    check('Hotel ambiguo: due attività "hotel" entrambe prima del treno (stesso albergo) → nessuna associazione', nessuna(stessoAlbergo));
    const senzaViaggio = varia(d => { d.attivita = d.attivita.filter(x => x.attivita_id !== 'A10'); });
    check('Hotel ambiguo: cambio di albergo senza un viaggio con orario fra le due attività → nessuna associazione', nessuna(senzaViaggio));
    const dichiarati = varia(d => { d.attivita = d.attivita.filter(x => x.attivita_id !== 'A10'); d.attivita.find(y => y.attivita_id === 'A09').nome_locale = d.hotel[0].nome_cinese; d.attivita.find(y => y.attivita_id === 'A21').nome_locale = d.hotel[1].nome_cinese; });
    check('Hotel: senza viaggio, ma con il nome locale del proprio hotel su entrambe → associazione', dichiarati.per.A09?.hotel.hotel_id === 'D1' && dichiarati.per.A21?.hotel.hotel_id === 'D2');
    const dueArrivi = varia(d => { d.hotel.push({ ...d.hotel[1], hotel_id: 'DX', nome: 'Secondo albergo di prova' }); });
    check('Hotel ambiguo: due alberghi con check-in lo stesso giorno → nessuna associazione', nessuna(dueArrivi));
    const scambiati = varia(d => { d.attivita.find(y => y.attivita_id === 'A09').ora_inizio = '14:00'; d.attivita.find(y => y.attivita_id === 'A09').ora_fine = ''; d.attivita.find(y => y.attivita_id === 'A21').ora_inizio = '09:00'; });
    check('Hotel ambiguo: orari che non rispettano il viaggio (attività dopo il treno e prima del treno invertite) → i ruoli seguono gli orari, mai i titoli', scambiati.per.A21?.ruolo === 'checkout' && scambiati.per.A09?.ruolo === 'checkin');
    const primaDelVolo = (() => { const d = demo(); d.attivita.push({ ...d.attivita.find(y => y.attivita_id === 'A21'), attivita_id: 'AX', data: '2026-11-27', ora_inizio: '09:00' }, { ...d.attivita.find(y => y.attivita_id === 'A10'), attivita_id: 'AV', data: '2026-11-27', ora_inizio: '11:00', tipo: 'volo' }); const v = M.validateArchive(d).archivio; return M.hotelLinks(v, v.giorni.find(x => x.data === '2026-11-27')); })();
    check('Hotel ambiguo: giorno di arrivo con attività "hotel" prima del volo → nessuna associazione', nessuna(primaDelVolo));
    const soggiorno = M.hotelLinks(A, A.giorni.find(x => x.data === '2026-11-28'));
    check('Hotel: giorno di soggiorno → nessuna associazione, hotel della notte indicato', Object.keys(soggiorno.per).length === 0 && soggiorno.notte?.hotel_id === 'D1' && !soggiorno.partenza && !soggiorno.arrivo);
    check('Tragitto del giorno: solo se le città delle due schede hotel esistono e sono diverse', JSON.stringify(M.dayRoute(A, g30)) === '{"da":"Guangzhou","a":"Macao"}' && M.dayRoute(A, A.giorni.find(x => x.data === '2026-11-28')) === null && (() => { const d = demo(); d.hotel[1].citta = ''; const v = M.validateArchive(d).archivio; return M.dayRoute(v, v.giorni.find(x => x.data === '2026-11-30')) === null; })());
  }

  const b = await chromium.launch();

  // ---------- demo con immagini: Programma ----------
  let { c, p } = await apri(b);
  await vai(p, '#programma/2026-11-28', '.acards');
  check('Programma: una card per attività, nell\'ordine del giorno', (await p.$$eval('.acard', e => e.map(x => x.dataset.att))).join() === 'A04,A05,A06,A07');
  check('Card: immagine a sinistra, orario, titolo e descrizione a destra', await p.evaluate(() => { const k = document.querySelector('.acard[data-att="A04"]'); const i = k.querySelector('.acard-imgw').getBoundingClientRect(), m = k.querySelector('.acard-main').getBoundingClientRect(); return i.right <= m.left && i.width >= 90 && /09:30/.test(k.querySelector('.acard-time').textContent) && !!k.querySelector('h3').textContent && !!k.querySelector('.acard-d'); }));
  const img = await immaginiCaricate(p, '.acards');
  check('Card: le immagini importate si vedono (3 su 4 attività ne hanno una)', img.length === 3 && img.every(Boolean), JSON.stringify(img));
  check('Card senza immagine: nessuna colonna vuota, il testo parte dal bordo della card', await p.evaluate(() => { const k = document.querySelector('.acard[data-att="A07"]'); return k.classList.contains('noimg') && !k.querySelector('.mbox') && k.querySelector('.acard-main').getBoundingClientRect().left - k.getBoundingClientRect().left < 20; }));
  check('Varianti dal tipo di attività: esperienza per la visita, compatta per il ristorante', await p.locator('.acard.v-exp[data-att="A04"]').count() === 1 && await p.locator('.acard.v-cmp[data-att="A05"]').count() === 1 && await p.evaluate(() => document.querySelector('.acard[data-att="A04"] .acard-imgw').getBoundingClientRect().height > document.querySelector('.acard[data-att="A05"] .acard-imgw').getBoundingClientRect().height + 30));
  check('Card: categoria, stato della prenotazione e blocco pratico visibili senza aprire nulla', (await p.textContent('.acard[data-att="A04"] .acard-cat')).includes('Visita') && (await p.textContent('.acard[data-att="A05"] .acard-stato')).includes('Confermato') && await p.locator('.acard[data-att="A04"] .acard-info .ainfo-r').count() >= 1 && await p.locator('.acard details.acard-fold[open]').count() === 0 && await p.locator('.acard[data-att="A04"] .acard-acts .mini').first().isVisible());
  check('Card: la guida si apre dal pulsante principale e dalla testa della card (0.13.0)', await p.locator('.acard[data-att="A04"] a.acard-imgw').count() === 0 && await p.locator('.acard[data-att="A04"] a.acard-primary[href="#guida/G01/A04"]').count() === 1 && await p.locator('.acard[data-att="A04"] a.acard-open[href="#guida/G01/A04"]').count() === 1 && await p.locator('.acard[data-att="A05"] .acard-guide, .acard[data-att="A05"] .acard-primary').count() === 0);
  check('Card: azioni e copia indirizzo abbastanza grandi per il dito (almeno 44 px)', await p.$$eval('.acard-acts .mini, .ainfo-copy, .acard-guide, .acard-primary', els => els.every(e => { const r = e.getBoundingClientRect(); return r.height >= 44 && r.width >= 44; })));
  check('Card: nessuna azione doppia nella stessa card', await p.$$eval('.acard', ks => ks.every(k => { const t = [...k.querySelectorAll('.acard-acts .mini > span:not(.ico):not(.net):not(.n)')].map(e => e.textContent.trim()); return t.every(Boolean) && new Set(t).size === t.length; })));
  check('Card: nessun elemento esce dallo schermo', !(await fuoriSchermo(p)));
  check('Card: "Spesa" su ogni attività in cui si paga; non sulla scheda essenziale (passeggiata, 0.13.0)', await p.locator('.acard a[href^="#spesa/nuova/"]').count() === 3 && await p.locator('.acard[data-att="A07"] .mini').count() === 0 && await p.locator('.acard[data-att="A06"] a[href^="#spesa/nuova/"]').count() === 1);
  check('Card: Tassista dove c\'è un indirizzo locale', await p.locator('.acard[data-att="A04"] [data-act="taxi-att"]').count() === 1);
  check('Card: avvertenza in evidenza', (await p.textContent('.acard[data-att="A04"] .acard-warn')).includes('Pavimentazione'));
  check('0.12.0: testo originale, spostamenti e note tolti dalle giornate con attività', await p.locator('details.prog-testo, details[data-group="prog:spo"], details[data-group="prog:note"]').count() === 0);
  // azioni: una risorsa = apertura diretta, più risorse = elenco
  check('Azione con una sola risorsa: collegamento diretto', await p.locator('.acard[data-att="A04"] .acard-acts a.mini[href^="https://example.org/quartiere"]').count() === 1 && await p.locator('.acard[data-att="A04"] [data-act="act-sheet"][data-k="siti"]').count() === 0);
  await p.click('.acard[data-att="A04"] [data-act="act-sheet"][data-k="mappe"]'); await p.waitForSelector('#sheet');
  check('Azione con più risorse: elenco compatto (2 mappe online + 1 mappa salvata)', await p.locator('#sheet .row').count() === 3 && await p.locator('#sheet [data-act="media-zoom"]').count() === 1 && (await p.textContent('#sheet')).includes('serve la rete'));
  await p.click('#sheet [data-act="media-zoom"]'); await p.waitForSelector('.overlay.zoom img');
  check('Mappa statica: si apre come immagine ingrandibile, con didascalia', await p.locator('#sheet').count() === 0 && await p.$eval('.overlay.zoom img', e => e.naturalWidth > 0) && !!(await p.textContent('.zoom-cap')));
  const w1 = await p.$eval('.overlay.zoom img', e => e.getBoundingClientRect().width);
  await p.click('.zoom-box'); await p.waitForTimeout(150);
  check('Mappa statica: un tocco la ingrandisce', await p.$eval('.overlay.zoom img', e => e.getBoundingClientRect().width) > w1 * 1.8);
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
  await p.click('.acard[data-att="A04"] [data-act="act-sheet"][data-k="mappe"]'); await p.waitForSelector('#sheet');
  await p.mouse.click(195, 60); await p.waitForTimeout(150);
  check('Elenco: si chiude toccando fuori', await p.locator('#sheet').count() === 0);
  await p.click('.acard[data-att="A04"] .acard-more > summary'); await p.waitForTimeout(250);
  check('0.13.0: con una guida la card non è una tendina; "Da sapere" apre il resto, senza ripetere l\'indirizzo (sta in Tassista e Mappa)', await p.locator('.acard[data-att="A04"] .acard-fold').count() === 0 && await p.locator('.acard[data-att="A04"] .acard-more[open] .acard-info').isVisible() && await p.locator('.acard[data-att="A04"] [data-act="copy-addr"]').count() === 0 && await p.locator('.acard[data-att="A04"] .acard-ind').isVisible());
  await p.click('.acard[data-att="A04"] [data-act="taxi-att"]'); await p.waitForSelector('.taxi-addr');
  await p.click('#overlay [data-act="copy"]'); await p.waitForTimeout(200);
  check('Tassista: "Copia destinazione" mette negli appunti l\'indirizzo locale dell\'attività', (await p.evaluate(() => navigator.clipboard.readText())).includes(v14.archivio.attivita.find(a => a.attivita_id === 'A04').indirizzo_locale));
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);

  // giornata con treno, hotel e trasferimento semplice
  await vai(p, '#programma/2026-11-30', '.acards');
  check('Logistica: treno e hotel nella variante con orario in evidenza, senza fotografia', await p.locator('.acard.v-log[data-att="A10"] .acard-ico').count() === 1 && await p.locator('.acard.v-log[data-att="A09"]').count() === 1 && await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.acard[data-att="A10"] .acard-time')).fontSize) > parseFloat(getComputedStyle(document.querySelector('.acard[data-att="A10"] h3')).fontSize)));
  check('Logistica: documento del treno fra le azioni', await p.locator('.acard[data-att="A10"] .acard-acts .mini.doc').count() >= 1);
  check('Trasferimento semplice: riga compatta fra le attività, nell\'ordine del giorno', (await p.$$eval('.acards [data-att]', e => e.map(x => x.dataset.att + ':' + x.tagName))).join() === 'A09:ARTICLE,A10:ARTICLE,A11:DETAILS,A21:ARTICLE,A12:ARTICLE');
  await p.click('.aleg[data-att="A11"] > summary'); await p.waitForTimeout(150);
  check('Trasferimento semplice: toccandolo si aprono descrizione e Spesa', await p.locator('.aleg[data-att="A11"][open] a[href="#spesa/nuova/A11"]').isVisible() && (await p.textContent('.aleg[data-att="A11"] .aleg-b')).includes('Passaporti'));
  check('Giorno di cambio hotel: check-out e check-in sono le card dei due hotel, con accesso alla scheda', await p.locator('.acard[data-att="A09"][data-ruolo="checkout"][data-hotel="D1"] a[href="#hotel/D1"]').count() >= 1 && await p.locator('.acard[data-att="A21"][data-ruolo="checkin"][data-hotel="D2"] a[href="#hotel/D2"]').count() >= 1 && (await p.textContent('.acard[data-att="A09"] .acard-cat')).includes('Check-out') && await p.locator('#prog-hotel').count() === 0);
  { const c = p.locator('.acard[data-att="A21"]');
    check('Card di check-in: nome dell\'hotel scritto una sola volta, con nome locale e città nello stesso blocco', (await c.textContent()).split('Hotel Esempio Porto').length === 2 && !(await c.locator('.acard-hotel').textContent()).includes('Macao') && (await c.locator('.acard-hotel .zh').count()) === 1);   // 0.13.0: la città del giorno non si ripete
    check('Card di check-in e check-out: la scheda del soggiorno si apre dal pulsante principale e dalla testa, nessun pulsante "Hotel" doppio (0.13.0)', await c.locator('a.acard-primary[href="#hotel/D2"]').count() === 1 && await c.locator('a.acard-open[href="#hotel/D2"]').count() === 1 && await c.locator('.acard-acts a[href="#hotel/D2"]').count() === 0 && await p.locator('.acard[data-att="A09"] a.acard-primary[href="#hotel/D1"]').count() === 1);
    check('Card di check-in: il voucher dell\'hotel si apre direttamente dalla card', await c.locator('.acard-acts a.mini.doc[href="https://example.org/"]').count() === 1 && (await c.locator('.acard-acts a.mini.doc').textContent()).includes('Voucher'));
    check('Card di check-in: Tassista e Spesa conservati', await c.locator('[data-act="taxi"][data-id="D2"]').count() === 1 && await c.locator('.mini.spesa').count() === 1);
  }
  check('Giorno di cambio hotel: intestazione con origine e destinazione prese dalle schede degli hotel', (await p.textContent('.daynav .title')).replace(/\s+/g, ' ').includes('Guangzhou → Macao'));
  check('0.12.0: nei giorni con attività resta solo la tendina chiusa dei documenti', (await p.$$eval('.prog-rie > details', e => e.map(x => x.dataset.group + ':' + x.open))).join() === 'prog:doc:false');
  await p.click('details[data-group="prog:doc"] > summary'); await p.waitForTimeout(150);
  check('Documenti del giorno: nella tendina e, in più, accesso diretto dalla card del treno', await p.locator('#prog-docs .row').first().isVisible() && await p.locator('.acard[data-att="A10"] .acard-acts .mini.doc').count() >= 1);
  check('Avvertenze e indicazioni restano visibili nella card, senza tendina (0.13.0)', await p.locator('.acard[data-att="A10"] .acard-warn').isVisible() && await p.locator('.acard[data-att="A10"] .acard-ind').isVisible() && await p.locator('.acard[data-att="A10"] .acard-fold, .acard[data-att="A10"] .acard-chev').count() === 0);
  check('Giornata logistica: niente esce dallo schermo', !(await fuoriSchermo(p)));
  await vai(p, '#programma/2026-11-28', '.acards');
  check('Giorno di soggiorno: resta la riga "Hotel di questa notte", una volta sola', await p.locator('#prog-hotel .row').count() === 1 && (await p.textContent('#prog-hotel')).includes('Hotel di questa notte') && !(await p.textContent('.daynav .title')).includes('→'));

  // ---------- guida ----------
  await p.evaluate(() => { document.getElementById('view').scrollTop = 260; });
  await p.evaluate(() => document.querySelector('.acard[data-att="A04"] a.acard-primary').click()); await p.waitForSelector('.ghead');
  check('Guida: il collegamento della card apre la guida dell\'attività', (await p.evaluate(() => location.hash)) === '#guida/G01/A04' && (await p.textContent('.gtitle')).includes('Quartiere storico'));
  const titoli = await p.$$eval('.gfold[data-tipo]', e => e.map(x => x.dataset.tipo));
  check('Guida: la prima descrizione fa da introduzione sempre visibile, le altre sezioni sono tendine nell\'ordine dell\'archivio', titoli.join() === sez.slice(1).map(s => s.tipo).join() && (await p.textContent('.gintro')).includes('reticolo di vicoli'), titoli.join());
  check('Guida: tendine chiuse all\'apertura, con icona e titolo', await p.locator('.gfold[open]').count() === 0 && await p.$$eval('.gfold > summary', e => e.every(x => x.querySelector('.gfold-i svg') && x.querySelector('b').textContent.trim() && x.getBoundingClientRect().height >= 44)));
  check('0.12.0: aperta dalla card, la guida non ripete azioni, indirizzo e avvertenza della card', await p.locator('.ghero').isVisible() && await p.locator('.gwarn, .gacts, .gaddr-box').count() === 0);
  await p.click('.gfold[data-tipo="perche"] > summary b'); await p.click('.gfold[data-tipo="curiosita"] > summary'); await p.waitForTimeout(150);
  check('Guida: intestazione tutta cliccabile, più tendine aperte insieme', await p.locator('.gfold[open]').count() === 2 && await p.locator('.gfold[data-tipo="perche"] .gtext').isVisible());
  await p.click('[data-act="fold-all"][data-open="1"]'); await p.waitForTimeout(200);
  check('Guida: Apri tutto apre ogni sezione, con testi, immagini e didascalie', await p.locator('.gfold:not([open])').count() === 0 && await p.locator('.gfold[data-tipo="galleria"] figure').count() === 2 && await p.locator('.gfold[data-tipo="galleria"] figcaption').first().isVisible() && await p.locator('.gfold[data-tipo="mappa"] .gmap').count() === 1);
  const testoGuida = (await p.textContent('#view')).replace(/\s+/g, ' ');
  check('Guida: nessun contenuto perso (ogni testo di ogni sezione è nella pagina)', sez.every(z => String(z.testo || '').split('\n').map(r => r.trim().replace(/^([-•*]|\d{1,2}[.)])\s+/, '')).filter(Boolean).every(r => testoGuida.includes(r.replace(/\s+/g, ' ')))));
  await p.click('[data-act="fold-all"][data-open="0"]'); await p.waitForTimeout(200);
  check('Guida: Chiudi tutto richiude ogni sezione', await p.locator('.gfold[open]').count() === 0);
  await p.click('[data-act="fold-all"][data-open="1"]'); await p.waitForTimeout(200);
  check('Guida: nome locale, giorno e orario dell\'attività', (await p.textContent('.ghead')).includes('示例老街') && (await p.textContent('.ghead')).includes('09:30'));
  check('Guida: galleria con più immagini, tutte caricate', (await immaginiCaricate(p, '.gmedia.multi')).length >= 2 && (await immaginiCaricate(p, '#view')).every(Boolean));
  check('0.12.0: niente sezione Fonti', await p.locator('details.gfonti').count() === 0 && !(await p.textContent('#view')).includes('Fonti'));
  check('Guida: niente esce dallo schermo', !(await fuoriSchermo(p)));
  await p.click('.subhead .sh-back'); await p.waitForSelector('.acards'); await p.waitForTimeout(250);
  check('Guida: Indietro torna allo stesso giorno e alla stessa posizione', (await p.evaluate(() => location.hash)) === '#programma/2026-11-28' && Math.abs(await p.evaluate(() => document.getElementById('view').scrollTop) - 260) < 4);
  // 0.13.2: la X della guida fa la stessa strada della freccia (Programma, stesso giorno e posizione), non la Home.
  await p.evaluate(() => { document.getElementById('view').scrollTop = 260; });
  await p.evaluate(() => document.querySelector('.acard[data-att="A04"] a.acard-primary').click()); await p.waitForSelector('.ghead'); await p.waitForTimeout(250);
  check('0.13.2: nella guida la X punta al Programma come la freccia, una sola X', await p.getAttribute('.subhead .home-x', 'href') === '#programma/2026-11-28' && await p.getAttribute('.subhead .sh-back', 'href') === '#programma/2026-11-28' && await p.locator('.home-x').count() === 1 && (await p.getAttribute('.subhead .home-x', 'aria-label')).includes('Programma'));
  await p.click('.subhead .home-x'); await p.waitForSelector('.acards'); await p.waitForTimeout(250);
  check('0.13.2: la X della guida torna allo stesso giorno e alla stessa posizione', (await p.evaluate(() => location.hash)) === '#programma/2026-11-28' && Math.abs(await p.evaluate(() => document.getElementById('view').scrollTop) - 260) < 4);
  await vai(p, '#guida/G01/A04', '.ghead');
  check('0.13.2: guida aperta da un indirizzo diretto, la X porta al giorno dell\'attività', await p.getAttribute('.subhead .home-x', 'href') === '#programma/2026-11-28');
  await vai(p, '#hotel', '.subhead');
  check('0.13.2: fuori dalle guide la X porta ancora alla Home', await p.getAttribute('.subhead .home-x', 'href') === '#oggi');
  await vai(p, '#guida/G01', '.ghead');
  check('Guida aperta da sola: azioni dai collegamenti della guida, indirizzo copiabile', await p.locator('.gacts a.mini[href="https://example.org/mappa-locale"]').isVisible() && await p.locator('.gacts .mini').count() === 2 && await p.locator('.gaddr-box [data-act="copy-addr"]').isVisible() && await p.locator('.gacts a[href^="#spesa"]').count() === 0);
  check('Guida: coordinate e sistema cartografico in un dettaglio chiuso, indirizzo e copia sempre visibili', await p.locator('.gaddr-box details.gcoord:not([open])').count() === 1 && !(await p.locator('.gaddr-box details.gcoord > div').isVisible()) && (await p.locator('.gaddr-box details.gcoord > div').textContent()).includes('Sistema cartografico') && await p.locator('.gaddr-box .ainfo-addr').isVisible());
  await p.locator('.gaddr-box details.gcoord > summary').click(); await p.waitForTimeout(150);
  check('Guida: il dettaglio delle coordinate si apre', await p.locator('.gaddr-box details.gcoord > div').isVisible());
  await vai(p, '#guida/G99/A04');
  check('Guida inesistente: messaggio, nessun errore', (await p.textContent('#view')).includes('Guida non presente'));
  await vai(p, '#archivio', '#media-panel');
  check('Archivio: schema 1.4 e conteggio immagini 7 / 7', (await p.textContent('#view')).includes('1.4') && await conteggio(p) === '7/7' && (await p.textContent('#media-panel')).includes('Tutte le immagini'));
  // senza rete
  await c.setOffline(true);
  await vai(p, '#guida/G01/A04', '.ghead');
  check('Senza rete: guida e immagini disponibili', (await immaginiCaricate(p, '#view')).every(Boolean) && (await immaginiCaricate(p, '#view')).length >= 3);
  await c.setOffline(false);
  // testo ingrandito
  await vai(p, '#impostazioni');
  await p.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
  await vai(p, '#programma/2026-11-28', '.acards'); await p.evaluate(() => { document.documentElement.style.fontSize = '130%'; }); await p.waitForTimeout(150);
  check('Card con testo ingrandito: niente esce dallo schermo', !(await fuoriSchermo(p)));
  await c.close();

  // ---------- archivio senza immagini sul telefono, poi pacchetti ----------
  ({ c, p } = await apri(b, { archivio: fArch.demo }));
  await vai(p, '#programma/2026-11-28', '.acards');
  check('Senza pacchetto: segnaposto dove l\'immagine è prevista, nessuna immagine rotta', await p.locator('.acard img').count() === 0 && await p.locator('.acard .mbox svg').count() === 3);
  await vai(p, '#guida/G01/A04', '.ghead');
  check('Senza pacchetto: la guida si legge comunque per intero', (await p.$$eval('.gfold[data-tipo]', e => e.length)) === 9 && await p.locator('.gintro').count() === 1 && await p.locator('#view img').count() === 0);
  await p.click('.ghero'); await p.waitForSelector('.zoom-msg');
  check('Senza pacchetto: toccando l\'immagine si spiega come importarla', (await p.textContent('.zoom-msg')).includes('non ancora importata'));
  await p.click('[data-act="close-overlay"]');
  await vai(p, '#archivio', '#media-panel');
  check('Archivio: 0 / 7 ed elenco delle risorse mancanti', await conteggio(p) === '0/7' && (await p.textContent('#media-panel')).includes('7 immagini ancora da importare') && await p.locator('#media-panel details .row').count() === 7);

  const vuoto = JSON.stringify(await indiceMedia(p));
  for (const [nome, f, atteso] of [['file troncato', file.troncato, /non è leggibile|incompleto/], ['file che non è un pacchetto', file.nonPacchetto, /non è un pacchetto/], ['altro viaggio', file.altroViaggio, /altro viaggio/], ['versione sconosciuta', file.versione, /versione diversa/],
    ['dati mancanti', file.incompleto, /incompleto/], ['completo solo di nome', file.completoFalso, /dichiarato completo/], ['impronta che non corrisponde', file.impronta, /impronta/], ['contenuto che non è un\'immagine', file.finto, /non è un'immagine/]]) {
    const t = await importaPacchetto(p, f);
    check(`Pacchetto rifiutato (${nome}): messaggio chiaro e nessuna immagine scritta`, atteso.test(t) && await conteggio(p) === '0/7' && JSON.stringify(await indiceMedia(p)) === vuoto, t.slice(0, 160));
  }
  let t = await importaPacchetto(p, file.parziale);
  check('Pacchetto parziale: entrano 3 immagini, restano 4 da importare', /3 nuove/.test(t) && await conteggio(p) === '3/7' && await p.locator('#media-panel details .row').count() === 4, t.slice(0, 200));
  const dopo3 = JSON.stringify(await indiceMedia(p));
  t = await importaPacchetto(p, file.impronta);
  check('Pacchetto danneggiato dopo un\'importazione riuscita: le immagini presenti restano intatte', /Nessuna immagine è stata importata|intatte/.test(t) && await conteggio(p) === '3/7' && JSON.stringify(await indiceMedia(p)) === dopo3);
  t = await importaPacchetto(p, file.altroViaggio);
  check('Pacchetto di un altro viaggio: non sovrascrive nulla', await conteggio(p) === '3/7' && JSON.stringify(await indiceMedia(p)) === dopo3);
  t = await importaPacchetto(p, file.completo);
  check('Aggiornamento incrementale: entrano solo le 4 mancanti, le altre non si duplicano', /4 nuove, 0 sostituite, 3 già presenti/.test(t) && await conteggio(p) === '7/7' && (await indiceMedia(p)).blob.length === 7, t.slice(0, 200));
  t = await importaPacchetto(p, file.completo);
  check('Stesso pacchetto due volte: nessun doppione', /0 nuove, 0 sostituite, 7 già presenti/.test(t) && (await indiceMedia(p)).blob.length === 7);
  t = await importaPacchetto(p, file.vecchio);
  check('Pacchetto più vecchio con un\'immagine diversa: non sostituisce quella presente e lo dice', /più vecchie/.test(t) && (await indiceMedia(p)).indice['demo|M01'] === sha('M01'), t.slice(0, 220));
  t = await importaPacchetto(p, file.nuovo);
  let im = await indiceMedia(p);
  check('Pacchetto più recente: sostituisce l\'immagine, senza lasciare dati orfani', /1 sostituite/.test(t) && im.indice['demo|M01'] === sha('M02') && im.blob.length === 6 && await conteggio(p) === '7/7', t.slice(0, 200) + ' blob=' + im.blob.length);
  await vai(p, '#programma/2026-11-28', '.acards');
  check('Dopo l\'importazione: le card mostrano le immagini', (await immaginiCaricate(p, '.acards')).filter(Boolean).length === 3);
  // riapertura: le immagini restano
  await p.reload(); await p.waitForSelector('.acards'); await p.waitForTimeout(500);
  check('Riapertura dell\'app: immagini ancora presenti', (await immaginiCaricate(p, '.acards')).filter(Boolean).length === 3);
  // importare di nuovo l'archivio non tocca le immagini
  await importaArchivio(p, fArch.demo); await vai(p, '#archivio', '#media-panel');
  check('Nuova importazione dell\'archivio: immagini intatte', await conteggio(p) === '7/7' && (await indiceMedia(p)).blob.length === 6);
  // archivio che non usa più un'immagine: rimozione solo su richiesta, e mai se serve all'archivio precedente
  await importaArchivio(p, fArch.senzaM07); await vai(p, '#archivio', '#media-panel');
  check('Immagine non più citata ma usata dall\'archivio precedente: non si propone di rimuoverla', await conteggio(p) === '6/6' && await p.locator('[data-act="media-clean"]').count() === 0 && !!(await indiceMedia(p)).indice['demo|M07']);
  await importaArchivio(p, fArch.senzaM07); await vai(p, '#archivio', '#media-panel');
  check('Immagine non più usata: la rimozione è proposta, non automatica', await p.locator('[data-act="media-clean"]').count() === 1 && !!(await indiceMedia(p)).indice['demo|M07']);
  await p.click('[data-act="media-clean"]'); await p.waitForTimeout(250);
  check('Rimozione: il primo tocco chiede conferma', (await p.textContent('[data-act="media-clean"]')).includes('Conferma') && !!(await indiceMedia(p)).indice['demo|M07']);
  await p.click('[data-act="media-clean"]'); await p.waitForTimeout(400);
  im = await indiceMedia(p);
  check('Rimozione confermata: tolta solo l\'immagine non usata', !im.indice['demo|M07'] && Object.keys(im.indice).length === 6 && await conteggio(p) === '6/6');
  // un altro viaggio non vede le immagini di questo, e non le cancella
  await importaArchivio(p, (() => { const a = demo(); a.id_viaggio = 'altro-viaggio'; a.dimostrativo = false; return F.write('arch-altro14.json', a); })());
  await vai(p, '#archivio', '#media-panel');
  check('Altro viaggio: non usa le immagini del primo (0 / 7) e non le elimina', await conteggio(p) === '0/7' && Object.keys((await indiceMedia(p)).indice).length === 6);
  await c.close();

  // associazione incerta: restano sia la card dell'attività sia le righe dei due hotel
  ({ c, p } = await apri(b, { archivio: F.write('arch-incerto.json', (() => { const a = demo(); a.attivita = a.attivita.filter(x => x.attivita_id !== 'A21'); return a; })()) }));
  await vai(p, '#programma/2026-11-30', '.acards');
  check('Associazione incerta: la card resta generica e in fondo compaiono hotel di partenza e hotel della notte, distinti', await p.locator('.acard[data-att="A09"][data-ruolo]').count() === 0 && (await p.textContent('.acard[data-att="A09"] .acard-cat')).trim() === 'Hotel' && await p.locator('#prog-hotel .row').count() === 2 && (await p.textContent('#prog-hotel')).includes('Check-out · hotel di partenza') && (await p.textContent('#prog-hotel')).includes('Check-in · hotel di questa notte'));
  await c.close();

  // ---------- archivi senza o con parte delle nuove strutture ----------
  ({ c, p } = await apri(b, { archivio: fArch.a13 }));
  await vai(p, '#programma/2026-11-28', '.acards');
  check('Archivio 1.3: card senza guida né immagini, azioni di sempre', await p.locator('.acard').count() === 4 && await p.locator('.acard a[href^="#guida/"]').count() === 0 && await p.locator('.acard a[href^="#spesa/nuova/"]').count() === 3 && await p.locator('.acard[data-att="A04"] [data-act="taxi-att"]').count() === 1);
  await vai(p, '#archivio');
  check('Archivio 1.3: nessun pannello immagini', await p.locator('#media-panel').count() === 0 && (await p.textContent('#view')).includes('1.3'));
  await c.close();
  ({ c, p } = await apri(b, { archivio: fArch.parziale, scheme: 'dark' }));
  await vai(p, '#programma/2026-11-28', '.acards');
  check('Strutture parziali (immagini senza guide): card con immagine ingrandibile e nessun pulsante Guida', await p.locator('.acard a[href^="#guida/"]').count() === 0 && await p.locator('.acard[data-att="A04"] .mbox').count() === 1);
  check('Tema scuro: testo delle card leggibile', await p.evaluate(() => { const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const k = document.querySelector('.acard'), h = k.querySelector('h3'); const a = lum(getComputedStyle(h).color), z = lum(getComputedStyle(k).backgroundColor); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05) >= 4.5; }));
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})().catch(e => { R.print(); console.error(e); process.exit(1); });
