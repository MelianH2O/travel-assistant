// 0.11.0: schede gastronomiche (schema 1.5). Solo dati inventati: l'archivio di prova è la demo 1.4 più tests/gastro-dati.cjs,
// e il pacchetto immagini è generato al volo dalle illustrazioni di tools/demo-immagini con il generatore vero.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const L = require('./lib.cjs');
const { URL } = L;
const { conGastronomia } = require('./gastro-dati.cjs');
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];
const F = L.fixtures();
const demo = () => JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8'));
const gastro = () => conGastronomia(demo());

const fArch = { demo: F.write('g-demo14.json', demo()), gastro: F.write('g-gastro15.json', gastro()) };
// varianti
const senzaFoto = (() => { const a = gastro(); a.piatti.forEach(d => { d.immagine = ''; }); return a; })();
const misto = (() => { const a = gastro(); a.media.find(m => m.media_id === 'M08').natura = 'originale'; a.guide.find(g => g.guida_id === 'G04').voucher_immagine = '';
  a.collegamenti.push({ collegamento_id: 'L44', riferimento_tipo: 'guida', riferimento_id: 'G04', etichetta: 'Voucher PDF', tipo: 'voucher', url: 'shortcuts://run-shortcut?name=Apri%20documento%20viaggio&input=text&text=DOCX', richiede_rete: false, descrizione: '' });
  a.attivita.find(x => x.attivita_id === 'A05').stato_prenotazione = 'da confermare'; return a; })();
const cattivo = (() => { const a = gastro(); const d = a.piatti[0]; d.nome_originale = '<img src=x onerror="document.body.dataset.pwned=1">'; d.nome_it = '<b>grassetto</b>'; d.note = '<script>document.body.dataset.pwned=1</script>'; d.pinyin = '"><i>x</i>';
  a.guide.find(g => g.guida_id === 'G04').posizione = '<u>pos</u>'; return a; })();
Object.assign(fArch, { senzaFoto: F.write('g-senzafoto.json', senzaFoto), misto: F.write('g-misto.json', misto), cattivo: F.write('g-cattivo.json', cattivo) });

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
// HTML di una pagina senza gli attributi che dipendono dal caricamento delle immagini
const html = p => p.evaluate(() => document.querySelector('#view').innerHTML.replace(/ src="blob:[^"]*"/g, ''));

(async () => {
  const M = await import('../docs/js/model.js');

  // ---------- generatore del pacchetto: 1024 px per i piatti, alta risoluzione per i documenti ----------
  const out = path.join(L.WORK, 'g-pacchetti'); fs.rmSync(out, { recursive: true, force: true });
  execFileSync('node', [path.join(L.REPO, 'tools/pacchetto-immagini.mjs'), '--archivio', fArch.gastro, '--sorgente', path.join(L.REPO, 'tools/demo-immagini'), '--uscita', out], { stdio: 'pipe' });
  const fPk = path.join(out, fs.readdirSync(out).find(n => n.startsWith('immagini-demo-')));
  const PK = JSON.parse(fs.readFileSync(fPk, 'utf8'));
  const im = id => PK.immagini.find(x => x.media_id === id);
  check('Generatore: pacchetto completo con le 13 immagini dell\'archivio di prova', PK.completo === true && PK.immagini.length === 13 && M.validateImagePackage(PK, { idViaggio: 'demo' }).ok);
  check('Generatore: foto dei piatti a 1024 px sul lato lungo', ['M08', 'M09', 'M10', 'M11', 'M12'].every(id => Math.max(im(id).larghezza, im(id).altezza) === 1024), JSON.stringify(im('M08')));
  check('Generatore: le altre foto restano a 1280 px', Math.max(im('M01').larghezza, im('M01').altezza) === 1280);
  check('Generatore: voucher (documento) nitido, non ridotto a 1024', im('M13').altezza === 1400 && im('M13').mime === 'image/png', JSON.stringify(im('M13')));

  // ---------- generatore: i lati sono limiti massimi, niente ingrandimenti né ricompressioni inutili ----------
  {
    const bz = await chromium.launch(); const pz = await bz.newPage();
    const tela = (w, h, tipo, q) => pz.evaluate(async ({ w, h, tipo, q }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 37 % 360} 60% ${30 + i % 5 * 10}%)`; x.fillRect((i * 53) % w, (i * 31) % h, w / 4, h / 5); }
      const b = await new Promise(r => c.toBlob(r, tipo, q)); return [...new Uint8Array(await b.arrayBuffer())]; }, { w, h, tipo, q }).then(a => Buffer.from(a));
    const exif = o => { const t = Buffer.from([0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]); const corpo = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t, Buffer.from('GPS-FINTO-45.0N', 'latin1')]);
      const l = Buffer.alloc(2); l.writeUInt16BE(corpo.length + 2); return Buffer.concat([Buffer.from([0xFF, 0xE1]), l, corpo]); };
    const conExif = (j, o) => Buffer.concat([j.subarray(0, 2), exif(o), Buffer.from([0xFF, 0xFE, 0, 9]), Buffer.from('segreto', 'latin1'), j.subarray(2)]);
    const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
    const conTesto = png => { const d = Buffer.from('Comment\0posizione-finta', 'latin1'), tp = Buffer.from('tEXt', 'latin1'); const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const k = Buffer.alloc(4); k.writeUInt32BE(crc(Buffer.concat([tp, d])));
      return Buffer.concat([png.subarray(0, 33), l, tp, d, k, png.subarray(33)]); };
    const piccola = await tela(320, 240, 'image/jpeg', 0.6), grande = await tela(2000, 1500, 'image/jpeg', 0.8), doc = await tela(600, 800, 'image/png'), alta = await tela(500, 2400, 'image/png');
    await bz.close();
    const src = path.join(L.WORK, 'g-sorgenti'); fs.rmSync(src, { recursive: true, force: true }); fs.cpSync(path.join(L.REPO, 'tools/demo-immagini'), src, { recursive: true });
    const scrivi = (n, b) => fs.writeFileSync(path.join(src, n), b);
    scrivi('gia-pronta.jpg', piccola); scrivi('con-exif.jpg', conExif(piccola, 1)); scrivi('ruotata.jpg', conExif(piccola, 6)); scrivi('grande.jpg', grande); scrivi('voucher-reale.png', conTesto(doc)); scrivi('mappa-alta.png', alta);
    const a = gastro(); const f = { M08: 'gia-pronta.jpg', M09: 'con-exif.jpg', M10: 'ruotata.jpg', M11: 'grande.jpg', M13: 'voucher-reale.png', M06: 'mappa-alta.png' }; a.media.forEach(m => { if (f[m.media_id]) m.file = f[m.media_id]; });
    const out2 = path.join(L.WORK, 'g-pacchetti-2'); fs.rmSync(out2, { recursive: true, force: true });
    execFileSync('node', [path.join(L.REPO, 'tools/pacchetto-immagini.mjs'), '--archivio', F.write('g-leggero.json', a), '--sorgente', src, '--uscita', out2], { stdio: 'pipe' });
    const P2 = JSON.parse(fs.readFileSync(path.join(out2, fs.readdirSync(out2).find(n => n.startsWith('immagini-demo-'))), 'utf8'));
    const v = id => { const x = P2.immagini.find(y => y.media_id === id); return { ...x, dati: Buffer.from(P2.dati[x.sha256], 'base64') }; };
    check('Generatore: pacchetto con immagini già pronte valido per l\'app', M.validateImagePackage(P2, { idViaggio: 'demo' }).ok && P2.immagini.length === 13);
    check('Generatore: fotografia già piccola e pulita lasciata identica, non ingrandita', v('M08').dati.equals(piccola) && v('M08').larghezza === 320 && v('M08').altezza === 240 && v('M08').mime === 'image/jpeg', `${v('M08').byte} contro ${piccola.length}`);
    check('Generatore: metadati tolti senza ricomprimere (stessi pixel, niente EXIF né commenti)', v('M09').dati.equals(piccola) && !v('M09').dati.includes('GPS-FINTO') && !v('M09').dati.includes('segreto'));
    check('Generatore: fotografia ruotata via EXIF ridisegnata dritta, senza metadati', !v('M10').dati.includes('Exif') && !v('M10').dati.includes('GPS-FINTO') && v('M10').larghezza === 240 && v('M10').altezza === 320, JSON.stringify({ l: v('M10').larghezza, a: v('M10').altezza }));
    check('Generatore: fotografia oltre il limite ridotta a 1024 px', v('M11').larghezza === 1024 && v('M11').altezza === 768 && v('M11').byte < grande.length);
    check('Generatore: mappa alta e stretta non rimpicciolita (il limite vale per il lato corto)', v('M06').larghezza === 500 && v('M06').altezza === 2400, JSON.stringify({ l: v('M06').larghezza, a: v('M06').altezza }));
    check('Generatore: voucher PNG entro il limite lasciato com\'è, senza testo nascosto', v('M13').dati.equals(doc) && v('M13').larghezza === 600 && v('M13').altezza === 800 && v('M13').mime === 'image/png');
  }

  // ---------- la versione pubblicata rifiuta un archivio 1.5 ----------
  try {
    const vecchio = path.join(L.WORK, 'model-0102.mjs');
    fs.writeFileSync(vecchio, execFileSync('git', ['-C', L.REPO, 'show', (process.env.TA_PUB_0102 || 'a7ac530') + ':docs/js/model.js']));
    const V = await import(vecchio);
    const r = V.validateArchive(gastro());
    check('App 0.10.2: un archivio 1.5 viene rifiutato con un messaggio chiaro', !r.ok && r.errori.some(e => e.includes('1.5') && e.includes('non supportata')), (r.errori || []).join('|'));
  } catch (e) { check('App 0.10.2: un archivio 1.5 viene rifiutato con un messaggio chiaro', false, 'versione pubblicata non leggibile: ' + e.message); }

  const b = await chromium.launch();

  // ---------- le guide normali e il Programma non cambiano ----------
  {
    const A = await apri(b, fArch.demo), B = await apri(b, fArch.gastro);
    for (const h of ['#guida/G01/A04', '#guida/G02', '#guida/G03', '#programma/2026-11-29', '#programma/2026-11-27']) {
      await vai(A.p, h); await vai(B.p, h);
      const [x, y] = [await html(A.p), await html(B.p)];
      check(`Invariato fra archivio 1.4 e 1.5: ${h}`, x === y && x.length > 200 && !x.includes('class="gastro"'));
    }
    await vai(B.p, '#programma/2026-11-28');
    check('Programma: la card del pranzo porta alla scheda gastronomica', await B.p.locator('a[href="#guida/G04/A05"]').count() >= 1);
    await vai(A.p, '#archivio'); await vai(B.p, '#archivio');
    check('Archivio: schema 1.5 riconosciuto', /1\.5/.test(await testo(B.p, '#view')));
    await A.c.close(); await B.c.close();
  }

  // ---------- scheda senza pacchetto immagini: funziona lo stesso ----------
  const { c, p } = await apri(b, fArch.gastro);
  await vai(p, '#guida/G04/A05', '.gastro');
  check('Senza immagini importate: la scheda si apre, con tutti i piatti', await p.locator('[data-sez="ordine"] .dish').count() === 5 && await p.locator('.gastro img[data-media]').count() === 0);
  check('Senza immagini importate: riquadri di riserva al posto delle foto', await p.locator('[data-sez="ordine"] .dish-img .mbox').count() === 5);
  check('Senza immagini importate: il tasto del voucher lo dice', /non ancora importato/.test(await testo(p, '.gvoucher')));
  await p.click('.gvoucher'); await p.waitForTimeout(250);
  check('Senza immagini importate: aprire il voucher spiega come importarlo', /non ancora importata/i.test(await testo(p, '#overlay')));
  await p.click('[data-act="close-overlay"]');

  // ---------- scheda completa ----------
  const esito = await importaPacchetto(p, fPk);
  check('Pacchetto importato: 13 / 13', /13 \/ 13/.test(esito), esito.slice(0, 160));
  await vai(p, '#guida/G04/A05', '.gastro'); await p.waitForTimeout(500);
  const testa = await testo(p, '.ghead');
  check('Informazioni pratiche: nome, nome cinese, data, pasto e orario', testa.includes('Sala da tè Esempio') && testa.includes('示例茶楼') && /28 nov/.test(testa) && testa.includes('Pranzo') && testa.includes('12:30–13:30'), testa);
  check('Informazioni pratiche: stato e importo del voucher', (await testo(p, '.gbadge')).startsWith('Voucher pagato · ¥178') && await p.locator('.gbadge.ok').count() === 1, await testo(p, '.gbadge'));
  const prat = await p.$$eval('.ghead, .gprat-pos, .gbudget', e => e.map(x => x.textContent).join(' '));
  check('Informazioni pratiche: posizione, orario del locale, budget scritto nell\'archivio', prat.includes('Example Mall · 3F · Zona est') && prat.includes('10:00–22:00') && prat.includes('Budget indicativo per tre: ¥216'), prat);
  check('Budget: non è la somma dei piatti (68+48+38+3 = 157)', !prat.includes('157') && !(await testo(p, '.gastro')).includes('¥157'));
  check('Euro: equivalente in piccolo accanto alla valuta locale', prat.includes('≈ 27,00 €') && await p.evaluate(() => { const e = document.querySelector('.gbudget .dish-eur'), b = document.querySelector('.gbudget b'); return parseFloat(getComputedStyle(e).fontSize) < parseFloat(getComputedStyle(b).fontSize); }));
  check('Indirizzo: dalla card con Mappa e Tassista non si ripete; resta la posizione del locale', await p.locator('.gastro .gaddr-box').count() === 0 && (await testo(p, '.gastro .gdove')).includes('3F'));

  const ordSez = await p.evaluate(() => [...document.querySelectorAll('.gastro [data-sez]')].map(e => e.dataset.sez));
  check('Struttura: ordine, aggiunte, come funziona, alternative, catalogo', ordSez.join() === 'ordine,aggiunte,come,alternative,catalogo,dove', ordSez.join());
  const ids = sel => p.$$eval(sel + ' .dish', els => els.map(e => e.dataset.id).join());
  check('Il nostro ordine: solo i piatti dell\'ordine, nella sequenza scritta', await ids('[data-sez="ordine"]') === 'D01,D02,D03,D04,D05');
  check('Alternative: separate dall\'ordine e subito visibili', await ids('[data-sez="alternative"]') === 'D06' && await p.locator('[data-sez="alternative"] .dish').first().isVisible());
  check('Catalogo completo: in una tendina chiusa, con i suoi piatti', await ids('[data-sez="catalogo"]') === 'D07,D08,D09' && !(await p.locator('[data-sez="catalogo"]').first().evaluate(e => e.open)) && !(await p.locator('.dish[data-id="D07"]').isVisible()));
  const d1 = await p.evaluate(() => { const d = document.querySelector('.dish[data-id="D01"]'); const r = s => d.querySelector(s).getBoundingClientRect(); const fs = s => parseFloat(getComputedStyle(d.querySelector(s)).fontSize);
    return { imgL: r('.dish-img').left, imgR: r('.dish-img').right, zhL: r('.dish-zh').left, zhTop: r('.dish-zh').top, itTop: r('.dish-it').top, zh: fs('.dish-zh'), it: fs('.dish-it'), img: d.querySelector('img[data-media]')?.naturalWidth || 0, txt: d.textContent.replace(/\s+/g, ' ') }; });
  check('Piatto: fotografia a sinistra, nome cinese a destra e più grande della traduzione', d1.imgR <= d1.zhL && d1.zhTop < d1.itTop && d1.zh > d1.it && d1.img > 0, JSON.stringify(d1));
  check('Piatto: traduzione, descrizione, voucher, prezzo e nota del prezzo', d1.txt.includes('Pollo alla salsa di soia. Mezza porzione.') && d1.txt.includes('Incluso nel voucher') && d1.txt.includes('¥68') && d1.txt.includes('riferimento') && d1.txt.includes('≈ 8,50 €'), d1.txt);
  check('Piatto: niente pinyin nell\'elenco', !(await testo(p, '.gastro')).includes('chǐyóu'));
  const d5 = await testo(p, '.dish[data-id="D05"]');
  check('Piatto senza fotografia: riga completa con riquadro di riserva', d5.includes('白饭') && d5.includes('Aggiuntivo') && d5.includes('¥3') && await p.locator('.dish[data-id="D05"] .dish-img .mbox').count() === 1 && await p.locator('.dish[data-id="D05"] img').count() === 0, d5);
  check('Piatto senza prezzo: nessun prezzo inventato', !(await testo(p, '.dish[data-id="D04"]')).includes('¥') && (await testo(p, '.dish[data-id="D04"]')).includes('2 porzioni'));
  check('Fotografie illustrative: avvertenza sotto il titolo', (await testo(p, '[data-sez="ordine"] .dish-ill')) === 'Fotografie illustrative, non originali del locale.');
  check('Aggiunte: dopo l\'ordine, testo dell\'archivio', (await testo(p, '[data-sez="aggiunte"]')).includes('Terza porzione di riso'));
  const come = await testo(p, '[data-sez="come"]');
  check('Come funziona e cosa osservare: istruzioni in evidenza, ricerca e salse con il proprio titolo', come.startsWith('Come funziona e cosa osservare') && await p.locator('[data-sez="come"] .ginfo').count() === 1 && come.includes('Mostrare il voucher prima di ordinare') && come.includes('Ricerca gastronomica') && come.includes('Salsa della casa'), come.slice(0, 200));
  check('Nota sui prezzi in fondo; niente sezione Fonti (0.12.0)', (await testo(p, '.gnota')).includes('non garantiti') && await p.locator('.gastro .gfonti').count() === 0);
  check('Nessun elemento fuori dallo schermo', !(await fuoriSchermo(p)));

  // dettaglio del piatto e ingrandimento
  await p.click('.dish[data-id="D01"]'); await p.waitForTimeout(400);
  const det = await testo(p, '#overlay');
  check('Dettaglio del piatto: fotografia grande, nome cinese, pinyin, traduzione', await p.locator('#overlay .zoom-box img').count() === 1 && det.includes('示例豉油鸡') && det.includes('shìlì chǐyóu jī') && det.includes('Pollo alla salsa di soia'), det);
  const pos = await p.evaluate(() => { const z = document.querySelector('#overlay .dish-det-zh').getBoundingClientRect(), i = document.querySelector('#overlay .zoom-box').getBoundingClientRect(); return { zhBottom: z.bottom, zhTop: z.top, imgTop: i.top, imgH: i.height, px: parseFloat(getComputedStyle(document.querySelector('#overlay .dish-det-zh')).fontSize), cap: !!document.querySelector('#overlay .zoom-cap') }; });
  check('Dettaglio del piatto: nome cinese grande in testa, sopra la fotografia, visibile senza scorrere', pos.zhTop >= 0 && pos.zhBottom <= pos.imgTop + 1 && pos.zhBottom < 300 && pos.px >= 30 && pos.imgH > 150 && !pos.cap, JSON.stringify(pos));
  check('Dettaglio del piatto: fotografia dichiarata illustrativa, con attribuzione', det.includes('Fotografia illustrativa, non originale del locale.') && det.includes('dominio pubblico'));
  await p.click('#overlay .zoom-box'); await p.waitForTimeout(150);
  check('Dettaglio del piatto: la fotografia non si ingrandisce (0.12.0: miniature piccole, niente zoom)', await p.locator('#overlay .zoom-box.big').count() === 0 && await p.locator('#overlay .zoom-box.fixed').count() === 1);
  await p.click('[data-act="close-overlay"]');
  await p.click('.dish[data-id="D05"]'); await p.waitForTimeout(250);
  check('Dettaglio di un piatto senza fotografia: si apre lo stesso', (await testo(p, '#overlay')).includes('白饭') && await p.locator('#overlay img').count() === 0);
  await p.click('[data-act="close-overlay"]');
  await p.click('.dish[data-id="D06"]'); await p.waitForTimeout(300);
  check('Dettaglio di un\'alternativa: dice quale piatto sostituisce', (await testo(p, '#overlay')).includes('In alternativa a: 蒜蓉菜心'));
  await p.click('[data-act="close-overlay"]');
  await p.click('[data-sez="catalogo"] > summary'); await p.waitForTimeout(200);
  check('Catalogo aperto: piatti raggruppati per categoria, senza riquadri vuoti', (await p.$$eval('[data-sez="catalogo"] .gcat', e => e.map(x => x.textContent).join())) === 'Dim sum,Bevande' && await p.locator('[data-sez="catalogo"] .dish.nofoto').count() === 3 && await p.locator('[data-sez="catalogo"] .dish-img').count() === 0);

  // voucher e uso senza rete
  await c.setOffline(true);
  await vai(p, '#guida/G04/A05', '.gastro').catch(() => {});
  await p.waitForTimeout(400);
  check('Senza rete: la scheda si apre con le fotografie', await p.locator('.gastro').count() === 1 && (await p.$$eval('[data-sez="ordine"] img[data-media]', els => els.filter(e => e.complete && e.naturalWidth > 0).length)) === 4);
  await p.click('.gvoucher'); await p.waitForTimeout(400);
  check('Senza rete: "Apri voucher" mostra l\'immagine salvata nel telefono', await p.locator('#overlay .zoom-box img').evaluate(e => e.complete && e.naturalWidth > 0) && (await testo(p, '#overlay')).includes('Voucher dimostrativo'));
  await p.click('[data-act="close-overlay"]');
  await c.setOffline(false);
  await c.close();

  // ---------- varianti ----------
  {
    const { c, p } = await apri(b, fArch.senzaFoto);
    await vai(p, '#guida/G04/A05', '.gastro');
    check('Nessuna fotografia in tutta la scheda: elenco solo testo, senza riquadri', await p.locator('.gastro .dish').count() === 9 && await p.locator('.gastro .dish-img').count() === 0 && await p.locator('.dish-ill').count() === 0 && !(await fuoriSchermo(p)));
    await c.close();
  }
  {
    const { c, p } = await apri(b, fArch.misto);
    await vai(p, '#guida/G04/A05', '.gastro');
    check('Fotografie miste: l\'avvertenza dice "alcune"', (await testo(p, '[data-sez="ordine"] .dish-ill')).startsWith('Alcune fotografie sono illustrative'));
    check('Voucher solo in PDF: "Apri voucher" usa il Comando Rapido, senza doppione fra le azioni', (await p.getAttribute('a.gvoucher', 'href')).startsWith('shortcuts://') && !(await testo(p, '.gvoucher')).includes('online') && await p.locator('.gacts [data-k="biglietti"], .gacts a[href^="shortcuts"]').count() === 0);
    check('Stato non pagato: badge di avviso con lo stato scritto', (await testo(p, '.gbadge')).startsWith('Voucher · da confermare · ¥178') && await p.locator('.gbadge.warn').count() === 1);
    await vai(p, '#guida/G04', '.gastro');
    check('Scheda aperta senza attività: funziona, senza data né stato', await p.locator('.gwhen').count() === 0 && (await testo(p, '.gbadge')).startsWith('Voucher · ¥178') && await p.locator('[data-sez="ordine"] .dish').count() === 5);
    await c.close();
  }
  {
    const { c, p } = await apri(b, fArch.cattivo);
    await vai(p, '#guida/G04/A05', '.gastro');
    await p.click('.dish[data-id="D01"]'); await p.waitForTimeout(300);
    check('Sicurezza: testo dei piatti mai interpretato come HTML', await p.evaluate(() => !document.body.dataset.pwned && !document.querySelector('.dish b, .gastro u, #overlay i, #overlay b, #overlay script, .gastro img:not([data-media]), #overlay img')) && (await testo(p, '.gprat-pos')).includes('<u>pos</u>'));
    await c.close();
  }
  {
    const { c, p } = await apri(b, fArch.gastro, 'dark');
    await vai(p, '#guida/G04/A05', '.gastro');
    check('Tema scuro: testo dei piatti leggibile', await p.evaluate(() => { const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const a = lum(getComputedStyle(document.querySelector('.dish-zh')).color), z = lum(getComputedStyle(document.body).backgroundColor); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05) >= 7; }));
    await c.close();
  }

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})().catch(e => { R.print(); console.error(e); process.exit(1); });
