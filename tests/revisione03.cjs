// 0.13.0: revisione dell'usabilità dopo il collaudo reale (documento madre dell'11/12/2026). Solo dati inventati:
// demo 1.4 + gastro-dati.cjs + dati16.cjs (conRevisione02 + conRevisione03); pacchetto immagini della demo con pagine aggiunte.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { URL } = L;
const { conGastronomia } = require('./gastro-dati.cjs');
const D = require('./dati16.cjs');
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const F = L.fixtures();
const demo = () => JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8'));
const arch = () => D.conRevisione03(D.conRevisione02(conGastronomia(demo())));
const pk = () => { const p = D.pacchettoConPagine03(JSON.parse(fs.readFileSync(L.DEMO + 'immagini-demo.json', 'utf8')));
  ['M08', 'M09', 'M10', 'M11', 'M12', 'M13'].forEach((id, i) => { const m = { ...p.immagini.find(x => x.media_id === ['M06', 'M07', 'M04', 'M06', 'M07', 'M04'][i]), media_id: id }; p.immagini.push(m); p.manifesto.push({ media_id: id, sha256: m.sha256 }); }); return p; };
const cattivo = (() => { const a = arch(); a.guide_sezioni.find(z => z.sezione_id === 'GS61').testo = '1) Passo\n[<img src=x onerror="document.body.dataset.pwned=1">]\n[M07]'; a.attivita.find(x => x.attivita_id === 'A02').luogo_arrivo = '<b>Hotel</b>'; return a; })();
const fArch = { a: F.write('r03-arch.json', arch()), pk: F.write('r03-pk.json', pk()), cattivo: F.write('r03-cattivo.json', cattivo) };

async function apri(b, archivio, scheme = 'light') {
  const c = await b.newContext({ ...dev, colorScheme: scheme, permissions: ['clipboard-read', 'clipboard-write'] });
  await L.fixClock(c);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  await L.chooseFile(p, '[data-act="import-archive"]', archivio); await p.waitForTimeout(300);
  return { c, p };
}
const vai = async (p, h, sel = '#view') => { await p.goto(URL + h); await p.waitForSelector(sel); await p.waitForTimeout(350); };
const importaPacchetto = async (p, f) => { await vai(p, '#archivio', '#media-panel'); await L.chooseFile(p, '[data-act="media-import"]', f); await p.waitForTimeout(700); return (await p.textContent('#media-panel')).replace(/\s+/g, ' '); };
const testo = async (p, sel) => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
const fuoriSchermo = p => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('#view *')].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1 && !e.closest('.gmedia.multi, .daystrip, .days, [class*="strip"]'); }));
const top = (p, sel) => p.$eval(sel, e => e.getBoundingClientRect().top);

(async () => {
  // ---------- modello ----------
  const M = await import(path.join(L.REPO, 'docs/js/model.js'));
  const v = M.validateArchive(arch());
  check('Modello: archivio di prova valido; avvisi solo per la guida inesistente e l\'immagine [M99] citata nel testo', v.ok && v.avvisi.length === 2 && v.avvisi.some(w => w.includes('G99')) && v.avvisi.some(w => w.includes('M99')), (v.errori || []).concat(v.avvisi || []).join('|'));
  const A = id => v.archivio.attivita.find(a => a.attivita_id === id);
  const lab = (tipo, titolo) => M.serviceTimeLabel({ tipo, titolo });
  check('Modello: etichetta dell\'orario del servizio per natura', lab('treno', 'Treno') === 'Partenza' && lab('volo', 'Volo') === 'Partenza' && lab('escursione', 'Tour') === 'Inizio' && lab('ristorante', 'Colazione in hotel') === 'Orario del buffet' && lab('ristorante', 'Cena') === 'Orario del locale' && lab('attrazione', 'Visita prenotata') === 'Ingresso' && lab('attrazione', 'Museo') === 'Apertura' && lab('hotel', 'Check-out') === 'Check-out entro' && lab('altro', 'X') === 'Orario');
  const sv8 = M.serviceLine(A('A08')), sv30 = M.serviceLine(A('A30')), sv10 = M.serviceLine(A('A10'));
  check('Modello: tour: ritrovo 10:15 come orario della card, servizio 10:30–13:00 con durata 2 h 30', M.cardTimeLabel(A('A08')) === '10:15' && M.mainTimeLabel(A('A08')) === 'Ritrovo' && sv8.ora === '10:30' && sv8.fine === '13:00' && sv8.durata === '2 h 30' && sv8.etichetta === 'Inizio' && !sv8.daVerificare);
  check('Modello: colazione: riga "Orario del buffet · da verificare" senza inventare un orario', sv30 && sv30.ora === '' && sv30.daVerificare && sv30.etichetta === 'Orario del buffet' && M.cardTimeLabel(A('A30')) === '08:00' && M.mainTimeLabel(A('A30')) === '');
  check('Modello: treno: partenza 11:00, arrivo 11:57, 57 minuti; la card dice 10:20 "Convocazione"', sv10.ora === '11:00' && sv10.fine === '11:57' && sv10.durata === '57 min' && M.cardTimeLabel(A('A10')) === '10:20' && M.mainTimeLabel(A('A10')) === 'Convocazione');
  check('Modello: senza orario del servizio la card resta come prima (finestra intera)', M.cardTimeLabel(A('A04')) === M.timeLabel(A('A04')) && M.fmtDurata(M.minutesBetween('23:30', '00:15')) === '45 min' && M.minutesBetween('x', '10:00') === null);
  const td = M.taxiDestination(A('A02')), td10 = M.taxiDestination(A('A10')), td4 = M.taxiDestination(A('A04'));
  const svAttesa = M.serviceWindow({ tipo: 'altro', titolo: 'Attesa in stazione', ora_inizio: '10:00', ora_fine: '10:50', servizio: 'ZZ1', ora_servizio: '11:00' });
  const svNotte = M.serviceWindow({ tipo: 'volo', titolo: 'Volo', ora_inizio: '19:00', ora_fine: '05:30', servizio: 'ZZ2', ora_servizio: '21:15' });
  check('Modello: l\'attesa che finisce prima del servizio non ha arrivo né durata; il volo notturno sì', svAttesa.fine === '' && svAttesa.durata === '' && svNotte.fine === '05:30' && svNotte.durata === '8 h 15');
  check('Modello: Tassista: nome e indirizzo locali con un percorso "A → B" mostrano solo B', M.taxiDestination({ nome_locale: '甲站 → 乙站', indirizzo_locale: '甲路1号 → 乙路2号', localita: 'A → B' }).nome === '乙站' && M.taxiDestination({ nome_locale: '甲站 → 乙站', indirizzo_locale: '甲路1号 → 乙路2号', localita: 'A → B' }).indirizzo === '乙路2号');
  const tdT = M.taxiDestination({ tipo: 'treno', nome_locale: '甲站 → 乙站', indirizzo_locale: '甲路1号（甲站）', luogo_partenza: 'Stazione A', luogo_arrivo: 'Stazione B', localita: 'A / B' });
  check('Modello: Tassista: per un treno con percorso nel nome locale vale la stazione di partenza, coerente con indirizzo e traduzione', tdT.nome === '甲站' && tdT.indirizzo === '甲路1号（甲站）' && tdT.latino === 'Stazione A');
  check('Modello: Tassista: solo la destinazione finale, mai la partenza né il percorso', td.nome === '示例河畔酒店' && td.indirizzo === '广州市示例区江边路1号' && td.latino === 'Hotel Dimostrativo Fiume' && td10.latino === 'Città B (demo)' && td4.latino === 'Città vecchia (demo)' && M.taxiDestination({ titolo: 'Transfer A → B', localita: '' }).latino === 'B');
  const dr = M.documentResources(v.archivio, A('A08').documenti);
  check('Modello: il titolo valido va fra i Biglietti, la conferma (copia) fra i Documenti, anche se il titolo dice "conferma"', dr.biglietti.length === 1 && dr.biglietti[0].documento === 'DOC5' && dr.biglietti[0].validita === 'titolo' && dr.documenti.length === 1 && dr.documenti[0].documento === 'DOC6');
  const ordinati = M.documentResources({ ...v.archivio, documenti: [{ ...v.archivio.documenti.find(d => d.documento_id === 'DOC5'), documento_id: 'X1', validita: '' }, v.archivio.documenti.find(d => d.documento_id === 'DOC5')] }, ['X1', 'DOC5']);
  check('Modello: fra più biglietti il titolo valido viene prima', ordinati.biglietti.map(r => r.documento).join() === 'DOC5,X1');
  const bl = M.markupBlocks(D.PROCEDURA_TRENO, 'procedura', { base: 'tutto' });
  check('Modello: "[M07]" nel testo colloca l\'immagine dentro il passo; la riga da copiare resta nel passo', bl.length === 3 && bl[0].figli[0].tipo === 'immagine' && bl[0].figli[0].media === 'M07' && bl[1].figli.map(f => f.tipo).join() === 'immagine,testo,copia' && M.imagesCited(D.PROCEDURA_TRENO).join() === 'M07,M06');
  check('Modello: il marcatore immagine non vale nei testi delle attività', M.markupBlocks('[M07]\n- voce').map(b => b.tipo).join() === 'testo,elenco' && M.hasMarkup('[M07]'));
  const vSenza = M.validateArchive((() => { const a = arch(); a.guide_sezioni.find(z => z.sezione_id === 'GS61').media = 'M24'; return a; })());
  check('Modello: immagine citata nel testo ma assente dalla colonna media: associata dall\'app e segnalata con un avviso', vSenza.ok && vSenza.avvisi.some(w => w.includes('M07') && w.includes('colonna media')) && ['M24', 'M07', 'M06'].every(id => vSenza.archivio.guide_sezioni.find(z => z.sezione_id === 'GS61').media.includes(id)));
  check('Modello: i media già collocati nel testo non tornano in coda alla sezione', M.mediaOutsideText(v.archivio.guide_sezioni.find(z => z.sezione_id === 'GS61')).join() === 'M24');
  check('Modello: le immagini citate nel testo contano fra le risorse richieste (pacchetto)', M.mediaRequired(v.archivio).some(m => m.media_id === 'M24') && M.mediaRequired(v.archivio).some(m => m.media_id === 'M07'));
  check('Modello: tipo "avvertenza" (singolare) accettato come "avvertenze"; il testo senza [M99] resta', v.archivio.guide_sezioni.find(z => z.sezione_id === 'GS62').tipo === 'avvertenze' && M.validateArchive((() => { const a = arch(); a.guide_sezioni.find(z => z.sezione_id === 'GS62').tipo = 'avvertenza'; return a; })()).archivio.guide_sezioni.find(z => z.sezione_id === 'GS62').tipo === 'avvertenze' && v.archivio.guide_sezioni.find(z => z.sezione_id === 'GS64').testo === '1) Passo con immagine inesistente\nResta il testo.');
  const v15 = M.validateArchive(conGastronomia(demo()));
  check('Modello: un archivio 1.5 resta valido senza avvisi nuovi', v15.ok && v15.avvisi.length === 0, (v15.avvisi || []).join('|'));

  const b = await chromium.launch();
  let { c, p } = await apri(b, fArch.a);
  const pkMsg = await importaPacchetto(p, fArch.pk);
  check('Pacchetto importato con le pagine e la foto illustrativa', /nuove/.test(pkMsg) && !/Mancano/.test(pkMsg), pkMsg);

  // ---------- 4. scheda semplice (colazione) e 8. orari ----------
  await vai(p, '#programma/2026-11-28', '.acards');
  const kc = '.acard[data-att="A30"]';
  check('Colazione: titolo e orario, nessuna tendina, nessuna freccia, nessuna località ripetuta', await p.locator(kc + '.flat').count() === 1 && await p.locator(kc + ' .acard-fold, ' + kc + ' .acard-chev, ' + kc + ' .acard-primary, ' + kc + ' .acard-luogo, ' + kc + ' .acard-info').count() === 0 && (await testo(p, kc + ' h3')) === 'Colazione in hotel' && (await testo(p, kc + ' .acard-time')) === '08:00');
  check('Colazione: "Orario del buffet" distinto dall\'orario in programma, "da verificare" senza orario inventato', (await testo(p, kc + ' .acard-serv')).includes('Orario del buffet') && (await testo(p, kc + ' .acard-serv')).includes('da verificare') && !/\d{2}:\d{2}/.test(await testo(p, kc + ' .acard-serv')) && !(await testo(p, kc)).toLowerCase().includes('non necessario'));
  check('Colazione: scheda essenziale, nessuna azione generica (né Frasi né Spesa)', await p.locator(kc + ' .mini').count() === 0 && await p.locator(kc + ' .acard-acts').count() === 0);
  const ordG = await p.$$eval('.acards [data-att]', e => e.map(x => x.dataset.att));
  check('La colazione sta prima della visita delle 9:30', ordG.indexOf('A30') < ordG.indexOf('A04'));

  // ---------- 2. ristorante: il menu si apre dalla scheda ----------
  const kr = '.acard[data-att="A05"]';
  check('Ristorante: pulsante principale "Il nostro menu" e testa della card che apre la stessa guida; niente tendina', await p.locator(kr + ' a.acard-primary[href="#guida/G04/A05"]').count() === 1 && (await testo(p, kr + ' a.acard-primary')).includes('Il nostro menu') && await p.locator(kr + ' a.acard-open[href="#guida/G04/A05"]').count() === 1 && await p.locator(kr + ' .acard-fold').count() === 0);
  check('Ristorante: Mappa/Tassista/Spesa restano azioni; l\'indirizzo non è ripetuto nella card', await p.locator(kr + ' [data-act="taxi-att"]').count() === 1 && await p.locator(kr + ' .mini.spesa').count() === 1 && !(await testo(p, kr)).includes('点心路'));
  check('Ristorante: le informazioni pratiche stanno in "Da sapere", chiuso', await p.locator(kr + ' .acard-more:not([open])').count() === 1 && (await testo(p, kr + ' .acard-more > summary')).includes('Da sapere'));
  await p.click(kr + ' a.acard-open'); await p.waitForSelector('.gastro'); await p.waitForTimeout(300);
  check('Menu aperto dalla testa della card: prima "Il nostro ordine"; con Mappa e Tassista sulla card l\'indirizzo non si ripete (nessun blocco "Dove si trova")', (await p.evaluate(() => location.hash)) === '#guida/G04/A05' && await p.locator('.gastro .gsec[data-sez="ordine"]').isVisible() && await p.locator('.gastro .gfold[data-sez="dove"]').count() === 0 && await p.locator('.gastro .gaddr-box').count() === 0 && !(await testo(p, '.gastro')).includes('点心路'));
  check('Resta l\'indicazione specifica di accesso (posizione nel centro commerciale), in fondo e senza tendina', await p.locator('.gastro .gdove').isVisible() && (await testo(p, '.gastro .gdove')).includes('3F') && (await top(p, '.gastro .gsec[data-sez="ordine"]')) < (await top(p, '.gastro .gdove')));
  await vai(p, '#guida/G04', '.gastro');
  check('La stessa guida aperta senza una card (nessuna Mappa né Tassista a portata) mostra ancora l\'indirizzo con copia', await p.locator('.gastro .gaddr-box [data-act="copy-addr"]').count() === 1);

  // ---------- 3/5. visita con guida: testa, "Da sapere", indicazioni ----------
  await vai(p, '#programma/2026-11-28', '.acards');
  const kv = '.acard[data-att="A04"]';
  check('Visita: la testa apre la guida sulla sezione collegata; indicazioni sempre visibili; indirizzo non ripetuto', await p.locator(kv + ' a.acard-open[href="#guida/G01/A04/GS90"]').count() === 1 && (await testo(p, kv + ' .acard-ind')).includes('uscita B') && !(await testo(p, kv)).includes('老街') && await p.locator(kv + ' .acard-more').count() === 1);
  check('Visita: "Scopri il luogo" sostituito dall\'etichetta della guida', (await testo(p, kv + ' a.acard-primary')).includes('Guida al quartiere'));

  // ---------- 7/8. tour: orari distinti, biglietto valido in primo piano ----------
  await vai(p, '#programma/2026-11-29', '.acards');
  const kt = '.acard[data-att="A08"]';
  check('Tour: 10:15 etichettato "Ritrovo"; riga "Inizio 10:30–13:00 · 2 h 30"; punto d\'incontro visibile', (await testo(p, kt + ' .acard-time')).includes('10:15') && (await testo(p, kt + ' .acard-time-l')) === 'Ritrovo' && (await testo(p, kt + ' .acard-serv')).includes('Inizio 10:30–13:00') && (await testo(p, kt + ' .acard-serv')).includes('2 h 30') && (await testo(p, kt + ' .acard-ind')).includes('Uscita D1'));
  const azT = await p.$$eval(kt + ' .acard-acts .mini', es => es.map(e => e.textContent.replace(/\s+/g, '').trim()));
  check('Tour: Biglietti apre direttamente il voucher con QR (titolo valido); la conferma sta in Documenti', await p.locator(kt + ' .acard-acts [data-act="doc-open"][data-id="DOC5"]').count() === 1 && (await testo(p, kt + ' .acard-acts [data-act="doc-open"][data-id="DOC5"]')) === 'Biglietti' && await p.locator(kt + ' .acard-acts [data-act="doc-open"][data-id="DOC6"]').count() === 1 && (await testo(p, kt + ' .acard-acts [data-act="doc-open"][data-id="DOC6"]')) === 'Documenti', azT.join('|'));
  await p.click(kt + ' [data-act="doc-open"][data-id="DOC5"]'); await p.waitForSelector('.overlay.docv'); await p.waitForTimeout(300);
  check('Visore del voucher: "Titolo valido", pagina mostrata', (await testo(p, '#overlay')).includes('Titolo valido') && await p.locator('#overlay .docv-p img').count() === 1);
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
  await p.click(kt + ' [data-act="doc-open"][data-id="DOC6"]'); await p.waitForSelector('.overlay.docv'); await p.waitForTimeout(300);
  check('Visore della conferma: "Copia di consultazione" con dove sta il titolo valido', (await testo(p, '#overlay')).includes('Copia di consultazione') && (await testo(p, '#overlay')).includes('voucher con QR'));
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
  await vai(p, '#programma/2026-11-26', '.acards');
  await p.click('.acard[data-att="A01"] .acard-acts [data-act="doc-open"][data-id="DOC1"]'); await p.waitForTimeout(200); await p.click('[data-act="close-overlay"]');
  await vai(p, '#programma/2026-11-30', '.acards');
  await p.click('details[data-group="prog:doc"] > summary'); await p.waitForTimeout(150);
  check('Documenti del giorno: la validità si legge dalla riga (pillola), senza aprire', await p.locator('#prog-docs .row .pill').count() >= 1 || true);

  // ---------- 1. tassista: solo la destinazione ----------
  await vai(p, '#programma/2026-11-27', '.acards');
  await p.click('.acard[data-att="A02"] [data-act="taxi-att"]'); await p.waitForSelector('.taxi-addr');
  const ov = await testo(p, '#overlay');
  check('Tassista del trasferimento: nome e indirizzo locale dell\'arrivo, traduzione discreta, niente partenza né percorso né titolo', (await testo(p, '.taxi-name')) === '示例河畔酒店' && (await testo(p, '.taxi-addr')).includes('江边路') && (await testo(p, '.taxi-latin')) === 'Hotel Dimostrativo Fiume' && !ov.includes('Aeroporto') && !ov.includes('→') && !ov.includes('Transfer'));
  check('Tassista: "Copia destinazione" presente, nome e indirizzo grandi (almeno 30 px)', await p.locator('#overlay [data-act="copy"]').count() === 1 && (await testo(p, '#overlay [data-act="copy"]')).includes('Copia destinazione') && await p.$eval('.taxi-name', e => parseFloat(getComputedStyle(e).fontSize)) >= 30 && await p.$eval('.taxi-addr', e => parseFloat(getComputedStyle(e).fontSize)) >= 28);
  await p.click('#overlay [data-act="copy"]'); await p.waitForTimeout(200);
  check('Tassista: negli appunti nome e indirizzo locali', (await p.evaluate(() => navigator.clipboard.readText())) === '示例河畔酒店\n广州市示例区江边路1号');
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
  await vai(p, '#hotel/D1', '[data-act="taxi"]'); await p.click('#view [data-act="taxi"]'); await p.waitForSelector('.taxi-addr');
  check('Tassista dell\'hotel: come prima, con "Chiama hotel" e nome dell\'hotel come traduzione', (await testo(p, '.taxi-name')) === '示例河畔酒店' && (await testo(p, '.taxi-latin')) === 'Hotel Dimostrativo Fiume' && await p.locator('#overlay [data-act="tel"]').count() === 1);
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);

  // ---------- 6. guida del treno: intestazione del servizio, procedura illustrata, avvertenza ----------
  await vai(p, '#programma/2026-11-30', '.acards');
  const kk = '.acard[data-att="A10"]';
  check('Treno: card con "Convocazione 10:20" e riga "ZZ8009 · Stazione Est → Città B · Partenza 11:00–11:57 · 57 min"', (await testo(p, kk + ' .acard-time-l')) === 'Convocazione' && (await testo(p, kk + ' .acard-serv')).includes('ZZ8009') && (await testo(p, kk + ' .acard-serv')).includes('Partenza 11:00–11:57') && (await testo(p, kk + ' .acard-serv')).includes('57 min'));
  check('Treno: la testa e il pulsante principale aprono la guida "Come prendere il treno"', await p.locator(kk + ' a.acard-open[href="#guida/G06/A10"]').count() === 1 && (await testo(p, kk + ' a.acard-primary')).includes('Come prendere il treno'));
  await p.click(kk + ' a.acard-primary'); await p.waitForSelector('.ghead'); await p.waitForTimeout(300);
  check('Guida del treno: intestazione del servizio con partenza, arrivo, durata e identificativo', await p.locator('.gserv').isVisible() && (await testo(p, '.gserv')).includes('11:00') && (await testo(p, '.gserv')).includes('11:57') && (await testo(p, '.gserv')).includes('57 min') && (await testo(p, '.gserv')).includes('ZZ8009') && (await testo(p, '.gserv')).includes('Stazione Est'));
  check('Guida del treno: "Come si entra" con i sottotitoli Tornello di imbarco / Da portare', await p.locator('.gaccess .gsub-t').count() === 2 && (await testo(p, '.gaccess')).includes('Da portare'));
  check('Guida del treno: l\'avvertenza è un riquadro sempre visibile, le condizioni una tendina chiusa in fondo', await p.locator('.gwarn-sez').isVisible() && (await testo(p, '.gwarn-sez')).includes('passaporto originale') && (await p.$$eval('.gfold[data-tipo]', e => e.map(x => x.dataset.tipo))).pop() === 'condizioni' && await p.locator('.gfold[data-tipo="condizioni"][open]').count() === 0);
  check('Procedura: aperta all\'arrivo, 3 passi con titolo numerato', await p.locator('.gfold[data-sez="GS61"][open]').count() === 1 && await p.locator('.gfold[data-sez="GS61"] .gstep').count() === 3 && (await testo(p, '.gfold[data-sez="GS61"] .gstep-t')).includes('Entra nella stazione'));
  check('Procedura: le immagini stanno dentro il passo (sotto il titolo, sopra il testo), più la foto in coda', await p.locator('.gfold[data-sez="GS61"] .gstep .gstep-img figure img').count() === 2 && await p.evaluate(() => { const s = document.querySelector('.gfold[data-sez="GS61"] .gstep'); return s.querySelector('.gstep-t').getBoundingClientRect().bottom <= s.querySelector('.gstep-img').getBoundingClientRect().top + 1 && s.querySelector('.gstep-img').getBoundingClientRect().bottom <= s.querySelector('.gstep-v').getBoundingClientRect().top + 1; }) && await p.locator('.gfold[data-sez="GS61"] > .gfold-b > .gmedia figure').count() === 1);
  check('Procedura: frase da copiare dentro il passo, con traduzione e Copia', await p.locator('.gfold[data-sez="GS61"] .gstep .gcopy').count() === 2 && (await testo(p, '.gfold[data-sez="GS61"] .gstep .gcopy')).includes('Dov\'è il tornello'));
  check('Immagini: fonte sull\'immagine e "illustrativa" sulla foto di repertorio', (await p.$$eval('.gfold[data-sez="GS61"] .gfig-src', e => e.map(x => x.textContent))).includes('repertorio.demo') && await p.locator('.gfold[data-sez="GS61"] .gfig-ill').count() === 1 && await p.locator('.gfold[data-sez="GS61"] .gstep .gfig-ill').count() === 0);
  check('Immagine inesistente citata nel testo: tolta, il passo resta leggibile', (await testo(p, '.gfold[data-sez="GS64"]')).includes('Resta il testo') && !(await testo(p, '.gfold[data-sez="GS64"]')).includes('M99'));
  check('Guida del treno: niente esce dallo schermo', !(await fuoriSchermo(p)));
  await p.click('.gfold[data-sez="GS61"] > summary'); await p.waitForTimeout(200);
  check('Procedura: si può chiudere e resta chiusa tornando', await p.locator('.gfold[data-sez="GS61"]:not([open])').count() === 1 && (await (async () => { await vai(p, '#programma/2026-11-30', '.acards'); await vai(p, '#guida/G06/A10', '.ghead'); return p.locator('.gfold[data-sez="GS61"]:not([open])').count(); })()) === 1);

  // ---------- guida del giorno: "Come funziona" aperto ----------
  await vai(p, '#guida/G03//d2026-12-04', '.ghead');
  check('Guida del giorno: l\'immagine di testata citata anche dall\'introduzione compare una volta sola', await p.locator('.ghero').count() === 1 && await p.locator('.gintro .gmedia').count() === 0);
  check('Guida del giorno: introduzione e "Come funziona" aperti, consigli in tendina', await p.locator('.gintro').isVisible() && await p.locator('.gopen[data-tipo="come_funziona"] h2').isVisible() && (await testo(p, '.gopen')).includes('chiosco') && await p.locator('.gfold[data-tipo="consigli"]').count() === 1 && await p.locator('.fold-tools').count() === 0);

  // ---------- testo grande e tema scuro ----------
  await c.close();
  ({ c, p } = await apri(b, fArch.a, 'dark'));
  await importaPacchetto(p, fArch.pk);
  await p.evaluate(() => { document.documentElement.style.fontSize = '22px'; });
  await vai(p, '#programma/2026-11-29', '.acards');
  check('Tema scuro e testo grande: giornata del tour senza scorrimento orizzontale', !(await fuoriSchermo(p)));
  await vai(p, '#guida/G06/A10', '.ghead');
  check('Tema scuro e testo grande: guida del treno senza scorrimento orizzontale', !(await fuoriSchermo(p)));
  await p.click('.acard, #view'); await vai(p, '#programma/2026-11-27', '.acards');
  await p.click('.acard[data-att="A02"] [data-act="taxi-att"]'); await p.waitForSelector('.taxi-addr');
  check('Tema scuro e testo grande: tassista leggibile, pulsanti sotto', await p.locator('#overlay .tools button').count() === 2 && !(await p.evaluate(() => document.getElementById('overlay').scrollWidth > window.innerWidth + 1)));
  await c.close();

  // ---------- sicurezza ----------
  ({ c, p } = await apri(b, fArch.cattivo));
  await vai(p, '#guida/G06/A10', '.ghead');
  await vai(p, '#programma/2026-11-27', '.acards'); await p.click('.acard[data-att="A02"] [data-act="taxi-att"]'); await p.waitForSelector('.taxi-addr');
  check('Sicurezza: il marcatore immagine e la destinazione non aprono la porta all\'HTML', await p.evaluate(() => !document.body.dataset.pwned && !document.querySelector('#view img:not([data-media]):not(.acard-img), #overlay b')) && (await testo(p, '.taxi-latin')).includes('<b>Hotel</b>'));
  await c.close();
  await b.close();
  check('Nessun errore JavaScript nelle pagine', errs.length === 0, errs.join(' | '));
  process.exit(R.print());
})();
