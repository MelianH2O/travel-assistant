// 0.12.0: revisione usabilità 02 (schema 1.6). Solo dati inventati: l'archivio di prova è la demo 1.4 + gastro-dati.cjs + dati16.cjs,
// il pacchetto immagini è quello della demo con le pagine dei documenti aggiunte (stessi byte, identificativi nuovi).
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const L = require('./lib.cjs');
const { URL } = L;
const { conGastronomia } = require('./gastro-dati.cjs');
const D = require('./dati16.cjs');
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const F = L.fixtures();
const demo = () => JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8'));
const arch16 = () => D.conRevisione02(conGastronomia(demo()));
// le immagini della scheda gastronomica di prova (M08–M13) con gli stessi byte della demo: qui conta solo che ci siano
const pk16 = () => { const p = D.pacchettoConPagine(JSON.parse(fs.readFileSync(L.DEMO + 'immagini-demo.json', 'utf8')));
  ['M08', 'M09', 'M10', 'M11', 'M12', 'M13'].forEach((id, i) => { const m = { ...p.immagini.find(x => x.media_id === ['M06', 'M07', 'M04', 'M06', 'M07', 'M04'][i]), media_id: id }; p.immagini.push(m); p.manifesto.push({ media_id: id, sha256: m.sha256 }); }); return p; };
const cattivo = (() => { const a = arch16(); const att = a.attivita.find(x => x.attivita_id === 'A01');
  att.descrizione = '**<img src=x onerror="document.body.dataset.pwned=1">** e `<b>no</b>`'; att.info_pratiche = '## <script>document.body.dataset.pwned=1</script>\n- <u>voce</u>';
  a.guide_sezioni.find(z => z.sezione_id === 'GS93').testo = '* <i>uno</i> | <b>二</b> | <u>c</u> | <s>p</s> | <em>d</em>';
  a.guide_sezioni.find(z => z.sezione_id === 'GS94').testo = '## <b>t</b>\n<i>x</i> = ON\n> <u>apn</u> | <b>tr</b>';
  a.hotel.find(h => h.hotel_id === 'D1').prenotazione_numero = '<b>123</b>'; return a; })();
const fArch = { a16: F.write('r02-arch16.json', arch16()), pk: F.write('r02-pk16.json', pk16()), cattivo: F.write('r02-cattivo.json', cattivo) };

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
const immaginiCaricate = (p, sel) => p.$$eval(sel + ' img', es => es.map(e => e.complete && e.naturalWidth > 0));

(async () => {
  // ---------- modello ----------
  const M = await import(path.join(L.REPO, 'docs/js/model.js'));
  const v = M.validateArchive(arch16());
  check('Modello: archivio 1.6 di prova valido, un solo avviso (guida aggiuntiva inesistente)', v.ok && v.avvisi.length === 1 && v.avvisi[0].includes('G99'), (v.errori || []).concat(v.avvisi || []).join('|'));
  const d1 = v.archivio.documenti.find(d => d.documento_id === 'DOC1');
  check('Modello: pagine, validità e accesso all\'originale letti', d1.pagine.join() === 'M20,M21' && d1.validita === 'copia' && d1.accesso_originale.includes('Le mie prenotazioni'));
  const a1 = v.archivio.attivita.find(a => a.attivita_id === 'A01');
  check('Modello: servizio, frasi, compiti e guida aggiuntiva dell\'attività', a1.servizio === 'XY123' && a1.ora_servizio === '13:40' && a1.ora_servizio_stato === 'da verificare' && a1.frasi.join() === 'F04,F10' && a1.compiti.join() === 'T4,T3' && a1.guide_extra.join() === 'G05');
  check('Modello: la guida aggiuntiva inesistente viene tolta, le altre restano', v.archivio.attivita.find(a => a.attivita_id === 'A13').guide_extra.join() === 'G05');
  const x1 = M.activityActions(v.archivio, a1);
  check('Modello: azioni della card: la copia di consultazione sta fra i Documenti (0.13.0), 2 frasi, 2 compiti, guida eSIM', x1.documenti.length === 1 && x1.documenti[0].documento === 'DOC1' && x1.documenti[0].validita === 'copia' && x1.biglietti.length === 0 && x1.frasi.length === 2 && x1.compiti.length === 2 && x1.guideExtra.length === 1 && x1.guideExtra[0].guida_id === 'G05');
  const acc = M.documentAccess(v.archivio, v.archivio.documenti.find(d => d.documento_id === 'DOC2'));
  check('Modello: documento con solo collegamento Drive = online, non offline', !acc.offline && acc.online && acc.online.url.startsWith('https://'));
  const v15 = M.validateArchive(conGastronomia(demo()));
  check('Modello: un archivio 1.5 resta valido senza avvisi nuovi', v15.ok && v15.avvisi.length === 0, (v15.avvisi || []).join('|'));
  const vecchio15 = (() => { const a = arch16(); a.versione = '1.5'; return M.validateArchive(a); })();
  check('Modello: campi 1.6 in un archivio 1.5: letti lo stesso, con l\'avviso che le app vecchie li scartano', vecchio15.ok && vecchio15.avvisi.some(w => w.includes('1.6')) && vecchio15.archivio.documenti.find(d => d.documento_id === 'DOC1').pagine.join() === 'M20,M21' && vecchio15.archivio.attivita.find(a => a.attivita_id === 'A01').servizio === 'XY123', vecchio15.avvisi.join('|'));
  const blocchi = M.markupBlocks(D.PROCEDURA, 'procedura', { base: 'tutto' });
  check('Modello: procedura in passi numerati con righe da copiare e sottoelenchi', blocchi.filter(b => b.tipo === 'passo').length === 4 && blocchi[0].figli[0].tipo === 'copia' && blocchi[0].figli[0].traduzione === 'Quartiere storico (demo)' && blocchi[2].figli.filter(f => f.tipo === 'voce').length === 2);
  const imp = M.markupBlocks(D.IMPOSTAZIONI, 'impostazioni', { base: 'tutto' });
  check('Modello: impostazioni con titoli, interruttori ON/OFF e valori', imp.filter(b => b.tipo === 'titolo').length === 3 && imp.filter(b => b.tipo === 'interruttore').length === 5 && imp.filter(b => b.tipo === 'valore').length === 1 && imp.find(b => b.tipo === 'interruttore').acceso === false);
  const el = M.markupBlocks(D.ELENCO, 'elenco', { base: 'tutto' });
  check('Modello: elenco a 5 colonne con riga prioritaria e colonne vuote', el.length === 3 && el[0].priorita && el[0].codice === '1A005' && !el[1].priorita && el[1].cinese === '' && el[1].descrizione === 'Collezionabili (demo)');
  const lab = (tipo, titolo, oi = '10:00', os = '12:00') => M.mainTimeLabel({ tipo, titolo, ora_inizio: oi, ora_servizio: os });
  check('Modello: etichetta dell\'orario principale dal titolo, poi dal tipo', lab('altro', 'Check-in Air China e consegna bagagli') === 'Check-in' && lab('altro', 'Aeroporto: bagagli, controlli e imbarco') === 'Imbarco' && lab('altro', 'Accesso e attesa in stazione') === 'In stazione' && lab('escursione', 'Tour tecnologico') === 'Ritrovo' && lab('trasferimento', 'DiDi per l\'aeroporto T2') === 'Trasferimento' && lab('treno', 'Treno Zhuhai → Guangzhou South') === 'Convocazione' && lab('volo', 'Volo di andata') === 'Check-in' && lab('volo', 'Volo', '12:00', '12:00') === '' && lab('volo', 'Volo', '', '12:00') === '');
  check('Modello: testi senza marcatori non cambiano', !M.hasMarkup('Testo semplice.\nSeconda riga.') && M.markupBlocks('a\nb').every(b => b.tipo === 'testo'));
  // ---------- la versione pubblicata rifiuta un archivio 1.6 ----------
  try {
    const vecchio = path.join(L.WORK, 'model-0110.mjs');
    fs.writeFileSync(vecchio, execFileSync('git', ['-C', L.REPO, 'show', (process.env.TA_PUB_0110 || 'b97b4a7') + ':docs/js/model.js']));
    const V = await import(vecchio);
    const r = V.validateArchive(arch16());
    check('App 0.11.0: un archivio 1.6 viene rifiutato con un messaggio chiaro (la sincronizzazione non lo applica)', !r.ok && r.errori.some(e => e.includes('1.6') && e.includes('non supportata')), (r.errori || []).join('|'));
    const r15 = V.validateArchive(conGastronomia(demo()));
    check('App 0.11.0: l\'archivio 1.5 resta importabile durante la transizione', r15.ok);
  } catch (e) { check('App 0.11.0: un archivio 1.6 viene rifiutato con un messaggio chiaro', false, 'versione pubblicata non leggibile: ' + e.message); }

  const b = await chromium.launch();
  let { c, p } = await apri(b, fArch.a16);
  check('Archivio 1.6 importato', (await testo(p, '#view')).includes('13 giorni') && (await testo(p, '#view')).includes('1.6'));
  await vai(p, '#programma/2026-11-26', '.acards');
  check('Senza pacchetto: il pulsante del biglietto dice "da importare" e non sembra utilizzabile', (await testo(p, '.acard[data-att="A01"] .acard-acts .mini.doc')).includes('da importare') && await p.locator('.acard[data-att="A01"] .acard-acts .mini.doc.ghost').count() === 1);
  await p.click('.acard[data-att="A01"] .acard-acts .mini.doc'); await p.waitForSelector('.overlay.docv'); await p.waitForTimeout(300);
  check('Senza pacchetto: il visore spiega che le pagine mancano', await p.locator('.docv-miss').count() === 2 && await p.locator('.docv-p img').count() === 0);
  await p.click('[data-act="close-overlay"]');
  await vai(p, '#hotel/D1', '#hotel-docs');
  check('Senza pacchetto: la riga del voucher dell\'hotel lo dice', (await testo(p, '#hotel-docs')).includes('non ancora importate') && await p.locator('#hotel-docs .row.ghost').count() === 1);
  const pkMsg = await importaPacchetto(p, fArch.pk);
  check('Pacchetto con le pagine dei documenti importato, nessuna immagine mancante', /16 nuove/.test(pkMsg) && !/Mancano/.test(pkMsg), pkMsg);

  // ---------- card come tendina ----------
  await vai(p, '#programma/2026-11-26', '.acards');
  const k = '.acard[data-att="A01"]';
  check('Card chiusa: tendina chiusa, azioni e avvertenza visibili', await p.locator(k + ' .acard-fold[open]').count() === 0 && await p.locator(k + ' .acard-acts .mini').first().isVisible() && await p.locator(k + ' .acard-warn').isVisible() && (await testo(p, k + ' .acard-warn')).includes('Imbarco chiuso'));
  const serv = await testo(p, k + ' .acard-serv');
  check('Card chiusa: riga del servizio con codice, tratta, orario di partenza e "da verificare"', serv.includes('XY123') && serv.includes('Città A') && serv.includes('Città B') && serv.includes('Partenza 13:40') && serv.includes('da verificare'), serv);
  check('Card chiusa: l\'orario principale è etichettato come check-in, distinto dalla partenza prevista', (await testo(p, k + ' .acard-time')).includes('10:30') && (await testo(p, k + ' .acard-time .acard-time-l')) === 'Check-in');
  check('Card chiusa: la prima riga della descrizione resta visibile, il grassetto è reso', (await testo(p, k + ' .acard-d')).includes('Arrivo finale') && await p.locator(k + ' .acard-d b').count() === 1 && (await testo(p, k + ' .acard-d b')).includes('Da chiedere'));
  const azioni = await p.$$eval(k + ' .acard-acts .mini', es => es.map(e => e.textContent.replace(/\s+/g, '').trim()));
  check('Card chiusa: Documenti (la copia, senza "da importare"), Frasi (2), Checklist (2 da fare), Spesa', azioni.join('|') === 'Documenti|Frasi2|Checklist2|Spesa' && await p.locator(k + ' .acard-acts .mini.doc.ghost').count() === 0, azioni.join('|'));
  check('Card chiusa: collegamento alla guida aggiuntiva con la sua etichetta', await p.locator(k + ' a.acard-guide[href="#guida/G05/A01"]').count() === 1 && (await testo(p, k + ' a.acard-guide')).includes('Guida eSIM'));
  check('Card chiusa: blocco pratico nascosto', !(await p.locator(k + ' .acard-info').isVisible()));
  check('Giorno con attività: niente Spostamenti, Note e Testo originale, resta la tendina dei documenti', await p.locator('details[data-group="prog:spo"], details[data-group="prog:note"], details.prog-testo').count() === 0 && await p.locator('details[data-group="prog:doc"]:not([open])').count() === 1);
  check('Nessuna card mostra "non necessario"', !(await testo(p, '.acards')).toLowerCase().includes('non necessario'));
  check('Card: tocco di 44 px su azioni e tendina', await p.$$eval(k + ' .acard-acts .mini, ' + k + ' .acard-fold > summary', els => els.every(e => e.getBoundingClientRect().height >= 44)));
  await p.click(k + ' .acard-fold > summary'); await p.waitForTimeout(300);
  check('Card aperta: blocco pratico con sottotitolo ed elenco dai marcatori', await p.locator(k + ' .acard-fold[open]').count() === 1 && await p.locator(k + ' .acard-info').isVisible() && (await testo(p, k + ' .acard-info .atit')).includes('Prima di partire') && await p.locator(k + ' .acard-info .glist li').count() === 2 && (await testo(p, k + ' .acard-info')).includes('23 kg a testa'));
  check('Card aperta: l\'elenco sta sotto il sottotitolo, non in colonna accanto', await p.evaluate(() => { const t = document.querySelector('.acard[data-att="A01"] .acard-info .atit').getBoundingClientRect(), l = document.querySelector('.acard[data-att="A01"] .acard-info .glist').getBoundingClientRect(); return l.top >= t.bottom - 1 && t.width > 150; }));
  check('Card aperta: la tendina resta aperta cambiando giorno e tornando', (await (async () => { await vai(p, '#programma/2026-11-27', '.acards'); await vai(p, '#programma/2026-11-26', '.acards'); return p.locator(k + ' .acard-fold[open]').count(); })()) === 1);
  check('Nessun elemento esce dallo schermo', !(await fuoriSchermo(p)));

  // ---------- visore documenti ----------
  await p.click(k + ' [data-act="doc-open"]'); await p.waitForSelector('.overlay.docv'); await p.waitForTimeout(400);
  check('Visore: titolo, copia di consultazione e dove sta l\'originale', (await testo(p, '.docv-h')).includes('Biglietto') && (await testo(p, '.docv-copy')).includes('Copia di consultazione') && (await testo(p, '.docv-copy')).includes('Le mie prenotazioni'));
  check('Visore: due pagine caricate, numerate', (await immaginiCaricate(p, '.docv-pages')).join() === 'true,true' && (await p.$$eval('.docv-p figcaption', e => e.map(x => x.textContent.trim()))).join('|') === '1 / 2|2 / 2');
  const w1 = await p.$eval('.docv-p img', e => e.getBoundingClientRect().width);
  await p.click('.docv-pages'); await p.waitForTimeout(200);
  check('Visore: un tocco ingrandisce le pagine, che restano scorribili', await p.locator('.docv-pages.big').count() === 1 && (await p.$eval('.docv-p img', e => e.getBoundingClientRect().width)) > w1 * 1.5);
  check('Visore: l\'originale online è un collegamento a parte, segnato "online"', (await p.getAttribute('.docv-online', 'href')) === 'https://example.org/volo.pdf' && (await testo(p, '.docv-online')).includes('online'));
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
  check('Visore: si chiude', await p.locator('#overlay:not([hidden])').count() === 0);

  // ---------- frasi e checklist dalla card ----------
  await p.click(k + ' [data-act="frasi-att"]'); await p.waitForSelector('#sheet-frasi');
  check('Frasi dalla card: solo le due frasi collegate, con Copia e Mostra', await p.locator('#sheet-frasi .frow').count() === 2 && await p.locator('#sheet-frasi .frow [data-act="copy"]').count() === 2 && await p.locator('#sheet-frasi .frow [data-act="phrase"]').count() === 2);
  const zh = await testo(p, '#sheet-frasi .frow .frow-zh');
  await p.click('#sheet-frasi .frow [data-act="copy"]'); await p.waitForTimeout(200);
  check('Frasi dalla card: Copia mette negli appunti il testo in cinese', zh.length > 0 && (await p.evaluate(() => navigator.clipboard.readText())) === zh);
  await p.click('#sheet-frasi .frow [data-act="phrase"]'); await p.waitForSelector('.overlay'); await p.waitForTimeout(200);
  check('Frasi dalla card: Mostra apre la frase a schermo intero', (await testo(p, '#overlay .phrase-main')).includes(zh));
  await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
  check('Frasi dalla card: chiusa la frase si torna all\'elenco', await p.locator('#sheet-frasi').count() === 1);
  await p.click('#sheet .sheet-h [data-act="close-sheet"]'); await p.waitForTimeout(150);
  await p.click(k + ' a[href="#checklist/A01"]'); await p.waitForSelector('#checklist');
  check('Checklist dalla card: i due compiti collegati, con la spunta, e ritorno al giorno', await p.locator('#checklist .task').count() === 2 && (await testo(p, '#view')).includes('0/2 fatti') && (await p.getAttribute('.subhead .sh-back', 'href')) === '#programma/2026-11-26');
  await p.click('#checklist .task [data-act="task-toggle"]'); await p.waitForTimeout(250);
  check('Checklist dalla card: la spunta si salva', (await testo(p, '#view')).includes('1/2 fatto'));
  await p.click('.subhead .sh-back'); await p.waitForSelector('.acards');
  check('Checklist dalla card: il contatore sulla card conta solo i compiti da fare', (await testo(p, k + ' a[href="#checklist/A01"]')).replace(/\s+/g, '') === 'Checklist1');

  // ---------- stato, collegamenti con etichetta, trasferimenti ----------
  await vai(p, '#programma/2026-11-29', '.acards');
  check('"Da prenotare" in evidenza rossa come azione aperta, con icona del biglietto', await p.locator('.acard[data-att="A08"] .acard-stato.todo').count() === 1 && (await testo(p, '.acard[data-att="A08"] .acard-stato.todo')) === 'Da prenotare' && await p.evaluate(() => { const e = document.querySelector('.acard[data-att="A08"] .acard-stato.todo'); const c = getComputedStyle(e).color.match(/\d+/g).map(Number); return c[0] > c[1] + 40 && c[0] > c[2] + 40; }));
  await vai(p, '#programma/2026-12-03', '.acards');
  check('Volo del 3 dicembre: riga del servizio con orario verificato senza avviso, carta d\'imbarco "copia offline non presente"', (await testo(p, '.acard[data-att="A16"] .acard-serv')).includes('ZZ9') && !(await testo(p, '.acard[data-att="A16"] .acard-serv')).includes('da verificare') && (await testo(p, '.acard[data-att="A16"]')).includes('copia offline non presente') && (await testo(p, '.acard[data-att="A16"]')).includes('Da scaricare al check-in'));
  const giornoA08 = arch16().attivita.find(a => a.attivita_id === 'A08').data;
  await vai(p, '#programma/' + giornoA08, '.acards');
  await p.click('.acard[data-att="A08"] .acard-fold > summary'); await p.waitForTimeout(250);
  check('Collegamento con etichetta propria: riga nel corpo della card, non fra le azioni', await p.locator('.acard[data-att="A08"] .acard-info a.alink[href="https://example.org/prenota"]').count() === 1 && (await testo(p, '.acard[data-att="A08"] .acard-info a.alink')).includes('Prenota sul sito del gestore') && !(await testo(p, '.acard[data-att="A08"] .acard-acts')).includes('Prenota sul sito'));

  // ---------- guida aperta dalla card su una sezione ----------
  await vai(p, '#programma/2026-11-28', '.acards');
  await p.click('.acard[data-att="A04"] a.acard-primary'); await p.waitForSelector('.ghead'); await p.waitForTimeout(300);
  check('Guida dalla card: si apre sulla sezione collegata, già aperta', (await p.evaluate(() => location.hash)) === '#guida/G01/A04/GS90' && await p.locator('.gfold[data-sez="GS90"][open]').count() === 1 && await p.locator('.gfold[open]').count() === 1);
  check('Guida dalla card: niente azioni, indirizzo e Fonti ripetuti', await p.locator('.gacts, .gaddr-box, .gfonti').count() === 0);
  check('Guida: "Come si entra" sempre visibile in testa, con il grassetto e l\'elenco', await p.locator('.gaccess').isVisible() && (await testo(p, '.gaccess')).includes('Come si entra') && await p.locator('.gaccess b').count() >= 1 && await p.locator('.gaccess .glist li').count() === 2 && await p.evaluate(() => document.querySelector('.gaccess').getBoundingClientRect().top < document.querySelector('.gintro').getBoundingClientRect().top));
  const ordine = await p.$$eval('.gfold[data-tipo]', e => e.map(x => x.dataset.tipo));
  check('Guida: le condizioni stanno per ultime', ordine[ordine.length - 1] === 'condizioni', ordine.join());
  check('Procedura: 4 passi numerati, 3 righe da copiare con traduzione, sottoelenco nel passo 3', await p.locator('.gfold[data-sez="GS90"] .gstep').count() === 4 && await p.locator('.gfold[data-sez="GS90"] .gcopy').count() === 3 && (await testo(p, '.gfold[data-sez="GS90"] .gcopy')).includes('Quartiere storico (demo)') && await p.locator('.gfold[data-sez="GS90"] .gstep .gstep-v').count() === 2);
  await p.click('.gfold[data-sez="GS90"] .gcopy [data-act="copy"]'); await p.waitForTimeout(200);
  check('Procedura: la riga da copiare finisce negli appunti', (await p.evaluate(() => navigator.clipboard.readText())) === '示例历史街区');
  check('Procedura: frasi e compiti della sezione in fondo', await p.locator('.gfold[data-sez="GS90"] .gphrase').count() === 1 && await p.locator('.gfold[data-sez="GS90"] .gtasks .task').count() === 1);
  await p.locator('.gfold[data-sez="GS93"] > summary').click(); await p.waitForTimeout(250);
  check('Elenco: tre righe con nome, cinese, codice, posizione e descrizione; stella sulla prioritaria', await p.locator('.gfold[data-sez="GS93"] .gshop').count() === 3 && await p.locator('.gfold[data-sez="GS93"] .gshop.pri .gshop-star').count() === 1 && (await testo(p, '.gfold[data-sez="GS93"] .gshop.pri')).includes('1A005') && (await testo(p, '.gfold[data-sez="GS93"] .gshop.pri')).includes('示例店一'));
  check('Guida: niente esce dallo schermo', !(await fuoriSchermo(p)));
  await p.click('.subhead .sh-back'); await p.waitForSelector('.acards');
  check('Guida: Indietro torna al giorno', (await p.evaluate(() => location.hash)) === '#programma/2026-11-28');
  await vai(p, '#guida/G01', '.ghead');
  check('Guida aperta da sola: azioni dai collegamenti e indirizzo, con le sezioni chiuse', await p.locator('.gacts .mini').count() === 2 && await p.locator('.gaddr-box').count() === 1);

  // ---------- guida eSIM ----------
  await vai(p, '#guida/G05/A01', '.ghead');
  await p.locator('.gfold[data-sez="GS94"] > summary').click(); await p.waitForTimeout(250);
  check('Impostazioni: tre titoli, cinque interruttori (3 accesi), un valore, una riga da copiare', await p.locator('.gfold[data-sez="GS94"] .gsub-t').count() === 3 && await p.locator('.gfold[data-sez="GS94"] .gswitch:not(.gval)').count() === 5 && await p.locator('.gfold[data-sez="GS94"] .sw.on').count() === 3 && await p.locator('.gfold[data-sez="GS94"] .gval').count() === 1 && (await testo(p, '.gfold[data-sez="GS94"] .gval')).includes('eSIM Prova') && (await testo(p, '.gfold[data-sez="GS94"] .gcopy')).includes('apn.demo'));
  check('Impostazioni: nota che gli interruttori sono illustrativi, non toccabili', (await testo(p, '.gfold[data-sez="GS94"] .gill')).includes('illustrativo') && await p.evaluate(() => getComputedStyle(document.querySelector('.gfold[data-sez="GS94"] .sw')).pointerEvents === 'none'));
  check('Impostazioni: compito della sezione in fondo', await p.locator('.gfold[data-sez="GS94"] .gtasks .task').count() === 1);

  // ---------- hotel ----------
  await vai(p, '#hotel/D1', '#hotel-booking');
  const hb = await testo(p, '#hotel-booking');
  check('Hotel: blocco prenotazione strutturato con orari, camera, colazione, extra, pagamento', hb.includes('dalle 14:00') && hb.includes('entro le 12:00') && hb.includes('Doppia con letto aggiunto') && hb.includes('Due colazioni') && hb.includes('28 CNY') && hb.includes('140,20'));
  check('Hotel: numeri di prenotazione e conferma copiabili', await p.locator('#hotel-booking .hcopy [data-act="copy"]').count() === 2 && hb.includes('DEMO-PREN-0001'));
  await p.click('#hotel-booking .hcopy [data-act="copy"]'); await p.waitForTimeout(200);
  check('Hotel: Copia mette il numero negli appunti', (await p.evaluate(() => navigator.clipboard.readText())) === 'DEMO-PREN-0001');
  check('Hotel: servizi inclusi e richieste come elenchi, cancellazione in un dettaglio chiuso', hb.includes('Tè pomeridiano') && hb.includes('non fumatori') && await p.locator('#hotel-booking details.more:not([open])').count() === 1);
  check('Hotel: voucher cinese apribile senza rete', await p.locator('#hotel-docs [data-act="doc-open"]').count() === 1 && (await testo(p, '#hotel-docs')).includes('apri senza rete'));
  await p.click('[data-act="frasi-hotel"]'); await p.waitForSelector('#sheet-frasi');
  check('Hotel: frasi per la reception', await p.locator('#sheet-frasi .frow').count() === 2);
  await p.click('#sheet .sheet-h [data-act="close-sheet"]'); await p.waitForTimeout(150);
  await p.click('#hotel-docs [data-act="doc-open"]'); await p.waitForSelector('.overlay.docv'); await p.waitForTimeout(300);
  check('Hotel: il voucher si apre nel visore come titolo valido, una pagina', (await testo(p, '.docv-ok')).includes('Titolo valido') && await p.locator('.docv-p').count() === 1 && (await immaginiCaricate(p, '.docv-pages')).join() === 'true');
  await p.click('[data-act="close-overlay"]');
  // card di check-in nel Programma: i documenti dell'hotel fra le azioni
  await vai(p, '#programma/2026-11-30', '.acards');
  check('Card di check-out: il voucher dell\'hotel è fra le azioni, apribile senza rete', await p.locator('.acard[data-ruolo="checkout"][data-hotel="D1"] .acard-acts [data-act="doc-open"]').count() === 1);

  // ---------- Menu delle coccole: guida del giorno ----------
  await vai(p, '#programma/2026-12-04', '.acards, .acard-day');
  check('Giorno con guida: nessun secondo accesso alla stessa guida dalle card del giorno', await p.locator('.acards .acard-guide[href^="#guida/G03"]').count() === 0);
  check('Giorno con guida: card in testa con etichetta propria', await p.locator('.acard-day[data-guida="G03"]').count() === 1 && (await testo(p, '.acard-day')).includes('Menu delle coccole (demo)') && (await p.getAttribute('.acard-day', 'href')) === '#guida/G03//d2026-12-04');
  await p.click('.acard-day'); await p.waitForSelector('.ghead'); await p.waitForTimeout(250);
  check('Giorno con guida: si apre la guida e Indietro riporta al giorno', (await p.getAttribute('.subhead .sh-back', 'href')) === '#programma/2026-12-04');

  // ---------- gastronomia ----------
  await vai(p, '#guida/G04/A05', '.gastro');
  check('Scheda gastronomica dalla card: intestazione compatta, senza azioni e Fonti', await p.locator('.gastro .gacts, .gastro .gfonti').count() === 0 && !(await testo(p, '.gastro')).toLowerCase().includes('non necessario'));
  await p.click('.dish[data-id="D01"]'); await p.waitForTimeout(400);
  check('Piatto: fotografia senza ingrandimento, senza "Fonte"', await p.locator('#overlay .zoom-box.fixed').count() === 1 && !(await testo(p, '#overlay')).includes('Fonte:'));
  await p.click('[data-act="close-overlay"]');

  // ---------- testo grande e tema scuro ----------
  await c.close();
  ({ c, p } = await apri(b, fArch.a16, 'dark'));
  await p.evaluate(() => { document.documentElement.style.fontSize = '22px'; });
  await vai(p, '#programma/2026-11-26', '.acards');
  await p.click(k + ' .acard-fold > summary'); await p.waitForTimeout(250);
  check('Tema scuro e testo grande: card aperta senza scorrimento orizzontale', !(await fuoriSchermo(p)));
  await vai(p, '#guida/G01/A04/GS90', '.ghead');
  check('Tema scuro e testo grande: guida con procedura senza scorrimento orizzontale', !(await fuoriSchermo(p)));
  await c.close();

  // ---------- sicurezza: i marcatori non aprono la porta all'HTML ----------
  ({ c, p } = await apri(b, fArch.cattivo));
  await vai(p, '#programma/2026-11-26', '.acards');
  await p.click(k + ' .acard-fold > summary'); await p.waitForTimeout(250);
  await vai(p, '#guida/G01/A04/GS93', '.ghead');
  await vai(p, '#guida/G05/A01/GS94', '.ghead');
  await vai(p, '#hotel/D1', '#hotel-booking');
  check('Sicurezza: testo con marcatori mai interpretato come HTML', await p.evaluate(() => !document.body.dataset.pwned && !document.querySelector('#view u, #view i, #view s, #view em, #view script, #view img:not([data-media]):not(.acard-img)')) && (await testo(p, '#hotel-booking')).includes('<b>123</b>'));
  check('Hotel: i numeri copiabili non vanno a capo', await p.evaluate(() => [...document.querySelectorAll('#hotel-booking .hcopy > span')].every(e => e.getBoundingClientRect().height < 30)));
  await c.close();

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})().catch(e => { R.print(); console.error(e); process.exit(1); });
