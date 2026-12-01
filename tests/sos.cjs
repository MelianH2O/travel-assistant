// 0.9.2: protocolli in testa alla schermata Emergenze. Solo dati inventati, generati al volo dalla demo.
const { chromium } = require('playwright');
const L = require('./lib.cjs');
const { URL } = L;
const R = L.results(); const check = R.check;
const dev = { ...L.device(), viewport: { width: 390, height: 844 } };
const errs = [];

const NOTA = 'PRIMA DI SEPARARSI: scegliere un punto fisso e fotografarlo. SE CI PERDIAMO: 1) Fermarsi in un luogo sicuro. 2) Raggiungere il punto concordato; aspettare lì. 3) Mostrare la frase F99 al personale. Chiamare i soccorsi in caso di pericolo.';
function archivio() {
  const a = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../docs/demo/viaggio-demo.json'), 'utf8'));
  a.contatti = [
    a.contatti[0],
    { contatto_id: 'PR_LOCALE', zona: 'Guangzhou', tipo: 'Protocollo famiglia', nome: 'Centro DEMO — punto di ritrovo', telefono: '', url: '', note: 'Ritrovo al banco informazioni del piano terra. Frase F99.', stato_verifica: '' },
    ...a.contatti.slice(1),
    { contatto_id: 'PR_GENERALE', zona: 'Tutte le tappe', tipo: 'Protocollo famiglia', nome: 'SE CI PERDIAMO — come ritrovarci', telefono: '', url: '', note: NOTA, stato_verifica: '' },
    { contatto_id: 'PR_MACAO', zona: 'Macao', tipo: 'protocollo', nome: 'Protocollo DEMO di Macao', telefono: '000', url: '', note: 'Testo inventato.', stato_verifica: '' },
  ];
  a.contatti.push({ contatto_id: 'CV', zona: 'Guangzhou', tipo: 'Emergenze', nome: 'Numero VERIFICATO', telefono: '112', url: '', note: 'Inventato.', stato_verifica: 'Verificato fonte DEMO' });
  a.contatti.push({ contatto_id: 'CC', zona: 'Guangzhou', tipo: 'Consolato', nome: 'Consolato VERIFICATO', telefono: '+00 5', url: '', note: '', stato_verifica: 'Verificato DEMO' });
  a.hotel[0].nome = 'Hotel Dimostrativo dal Nome Molto Lungo sul Fiume delle Perle'; a.hotel[0].telefono = '+00-1111, +00-2222';
  a.frasi.push({ frase_id: 'F99', categoria: 'Emergenze', italiano: 'Mi sono perso. Potete aiutarmi?', cinese_semplificato: '我迷路了。', cinese_tradizionale: '我迷路了。' });
  a.frasi.push({ frase_id: 'F9', categoria: 'Emergenze', italiano: 'Frase che non deve comparire', cinese_semplificato: '不', cinese_tradizionale: '不' });
  return a;
}

async function apri(b, ora, file, offline = false) {
  const c = await b.newContext({ ...dev });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  if (file) { await L.chooseFile(p, '[data-act="import-archive"]', file); const ok = p.locator('[data-act="import-confirm"], [data-act="confirm-import"]'); if (await ok.count()) await ok.first().click(); }
  else { await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head'); }
  await p.waitForTimeout(300);
  if (offline) await c.setOffline(true);
  await p.goto(URL + '#emergenze'); await p.waitForSelector('.subhead');
  return { c, p };
}
const stato = p => p.evaluate(() => {
  const v = document.getElementById('view');
  const figli = [...v.children].filter(e => e.matches('.proto, h2, details.proto-altre'));
  return {
    ordine: figli.map(e => e.matches('.proto') ? 'P:' + e.dataset.proto : e.matches('details') ? 'ALTRE' : 'H:' + e.textContent.trim()),
    aperte: v.querySelectorAll('details.em[open]').length, tendine: v.querySelectorAll('details.em').length,
    visibili: [...v.querySelectorAll(':scope > .proto')].map(e => e.dataset.proto),
    altre: [...v.querySelectorAll('details.proto-altre .proto')].map(e => e.dataset.proto),
    righe: [...v.querySelectorAll('.em-c > summary b, .em-hotel b')].map(e => e.textContent.trim()),
  };
});

(async () => {
  const M = await import('../docs/js/model.js');
  const a = archivio();
  // modello
  const bl = M.protocolBlocks(NOTA);
  check('Blocchi: due intestazioni, tre passi numerati, testo fra loro', bl.filter(x => x.tipo === 'titolo').map(x => x.testo).join('|') === 'PRIMA DI SEPARARSI|SE CI PERDIAMO' && bl.filter(x => x.tipo === 'passo').map(x => x.etichetta).join('') === '123', JSON.stringify(bl));
  check('Blocchi: nessuna parola persa', bl.map(x => x.testo).join(' ').replace(/\s+/g, ' ').length >= NOTA.replace(/\d\) |:/g, '').replace(/\s+/g, ' ').length - 4);
  check('Blocchi: testo semplice e testo vuoto', M.protocolBlocks('Solo una riga.').length === 1 && M.protocolBlocks('Prima frase. Seconda frase. terza no.').length === 2 && M.protocolBlocks('').length === 0 && M.protocolBlocks(undefined).length === 0);
  check('Blocchi: "110 in Cina" e sigle brevi non diventano intestazioni', M.protocolBlocks('Polizia: 110. OK: va bene.').every(x => x.tipo === 'testo'));
  const sp = M.splitContacts(a, 'Guangzhou');
  check('Divisione a Guangzhou: generale, locale, altrove, ordinari', sp.generali.map(c => c.contatto_id).join() === 'PR_GENERALE' && sp.locali.map(c => c.contatto_id).join() === 'PR_LOCALE' && sp.altrove.map(c => c.contatto_id).join() === 'PR_MACAO' && sp.ordinari.length === 6 && !sp.ordinari.some(M.isProtocol));
  check('Divisione: senza zona di oggi il generale resta', M.splitContacts(a, '').generali.length === 1 && M.splitContacts(a, 'In viaggio').locali.length === 0);
  check('Divisione: archivio senza contatti o senza protocolli', M.splitContacts({ giorni: [] }, 'X').ordinari.length === 0 && M.splitContacts(JSON.parse(JSON.stringify({ ...a, contatti: a.contatti.filter(c => !M.isProtocol(c)) })), 'Guangzhou').generali.length === 0);
  check('Frasi citate: F99 sì, F9 no', M.phrasesCited(a, NOTA).map(f => f.frase_id).join() === 'F99');
  check('Validazione: protocolli senza telefono né link accettati senza errori', (() => { const v = M.validateArchive(a); return v.ok && !v.errori.length && v.archivio.contatti.length === 9; })());

  const f = L.fixtures().write('sos.json', a);
  const b = await chromium.launch();
  // giorni della demo: 27–29/11 Guangzhou, 30/11–2/12 Macao, 3–7/12 Sanya, 26/11 e 8/12 in viaggio
  for (const [nome, ora, locale, altre] of [
    ['Guangzhou', '2026-11-28T10:00:00+08:00', ['PR_LOCALE'], ['PR_MACAO']],
    ['Macao', '2026-12-01T10:00:00+08:00', ['PR_MACAO'], ['PR_LOCALE']],
    ['Sanya', '2026-12-04T10:00:00+08:00', [], ['PR_LOCALE', 'PR_MACAO']],
    ['In viaggio', '2026-11-26T10:00:00+08:00', [], ['PR_LOCALE', 'PR_MACAO']],
    ['prima della partenza', '2026-11-20T10:00:00+08:00', null, null],
    ['dopo il viaggio', '2026-12-20T10:00:00+08:00', null, null],
  ]) {
    const { c, p } = await apri(b, ora, f);
    const s = await stato(p);
    check(`${nome}: il protocollo generale è il primo elemento`, s.ordine[0] === 'P:PR_GENERALE', s.ordine.join(' > '));
    if (locale) {
      check(`${nome}: subito sotto solo i protocolli della tappa`, s.visibili.slice(1).join() === locale.join(), s.visibili.join());
      check(`${nome}: i protocolli delle altre tappe sono in fondo, richiusi`, s.altre.join() === altre.join() && s.ordine[s.ordine.length - 1] === 'ALTRE' && !(await p.locator('details.proto-altre').getAttribute('open')), s.altre.join());
    }
    check(`${nome}: nessun protocollo fra i contatti ordinari, gli altri contatti ci sono tutti`, !s.righe.some(t => /ritrov|Protocollo DEMO/i.test(t)) && ['Numero DEMO polizia', 'Numero DEMO emergenze', 'Assistenza DEMO 24h', 'Consolato DEMO'].every(n => s.righe.includes(n)), s.righe.join('|'));
    check(`${nome}: ogni blocco è una tendina, tutte chiuse all'apertura`, s.aperte === 0 && s.tendine === 3 + 6 + 1 + 1, `${s.aperte}/${s.tendine}`);
    check(`${nome}: ogni protocollo compare una volta sola`, new Set([...s.visibili, ...s.altre]).size === 3 && s.visibili.length + s.altre.length === 3);
    if (nome === 'Guangzhou' || nome === 'Macao') check(`${nome}: i contatti della tappa di oggi restano i primi dell'elenco ordinario`, s.ordine.find(x => x.startsWith('H:')) === `H:${nome} · dove sei oggi`, s.ordine.join(' > '));
    await c.close();
  }

  // aspetto e frase, senza rete
  { const { c, p } = await apri(b, '2026-11-28T10:00:00+08:00', f, true);
    const g = p.locator('.proto[data-proto="PR_GENERALE"]');
    check('Tendina chiusa: il contenuto non si vede, il titolo sì', !(await g.locator('.proto-step').first().isVisible()) && await g.locator('summary b').isVisible());
    check('Chiusa: il numero di soccorso verificato resta visibile, quello non verificato no', await p.locator('.em-c:has-text("Numero VERIFICATO") > summary a[href="tel:112"]').isVisible() && await p.locator('.em-c:has-text("Numero DEMO polizia") > summary a').count() === 0 && await p.locator('.em-c:has-text("Consolato VERIFICATO") > summary a').count() === 0);
    check('Intestazione interamente toccabile, alta almeno 44 punti, con chevron', await g.locator('summary').evaluate(e => { const r = e.getBoundingClientRect(), d = e.parentElement.getBoundingClientRect(); return r.height >= 44 && r.width >= d.width - 4 && !!e.querySelector(':scope > svg, :scope > .ico'); }));
    await g.locator('summary b').click(); await p.locator('.em-c:has-text("Assistenza DEMO") > summary').click(); await p.waitForTimeout(100);
    check('Più tendine aperte insieme', await p.locator('details.em[open]').count() === 2 && await g.locator('.proto-step').first().isVisible());
    await p.goto(URL + '#altro'); await p.goto(URL + '#emergenze'); await p.waitForSelector('.subhead');
    check('Tornando sulla schermata le tendine aperte restano aperte', await p.locator('details.em[open]').count() === 2);
    await p.click('[data-act="fold-all"][data-open="0"]'); await p.waitForTimeout(100);
    const chiuse = await p.locator('details.em[open]').count();
    await p.click('[data-act="fold-all"][data-open="1"]'); await p.waitForTimeout(100);
    check('Chiudi tutto e Apri tutto', chiuse === 0 && await p.locator('details.em[open]').count() === await p.locator('details.em').count());
    check('Hotel: due numeri nello stesso campo diventano due pulsanti distinti', await p.locator('.em-hotel a[href="tel:+001111"]').count() === 1 && await p.locator('.em-hotel a[href="tel:+002222"]').count() === 1);
    check('Hotel: nome e pulsanti non si sovrappongono né sbordano', await p.evaluate(() => [...document.querySelectorAll('.em-hotel')].every(h => { const n = h.querySelector('b').getBoundingClientRect(), box = h.getBoundingClientRect(); return n.width > box.width * .6 && [...h.querySelectorAll('a')].every(a => { const r = a.getBoundingClientRect(); return r.top >= n.bottom && r.right <= box.right + 1; }); })));
    check('Senza rete: tre passi numerati e due intestazioni ben separati', await g.locator('.proto-step').count() === 3 && await g.locator('.proto-t').count() === 2 && (await g.locator('.proto-step .n').allTextContents()).join('') === '123');
    check('Leggibilità: testo dei passi da almeno 16 px, nessuno sbordo orizzontale', await p.evaluate(() => [...document.querySelectorAll('.proto p:not(.proto-t)')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16) && document.getElementById('view').scrollWidth <= document.getElementById('view').clientWidth + 1));
    check('Frase: un solo pulsante, per la frase citata', await g.locator('.proto-phrase').count() === 1 && (await g.locator('.proto-phrase').textContent()).includes('我迷路了'));
    check('Frase: area di tocco da almeno 44 punti', await g.locator('.proto-phrase').evaluate(e => e.getBoundingClientRect().height >= 44));
    await g.locator('.proto-phrase').click(); await p.waitForTimeout(200);
    check('Frase: si apre a schermo intero con il sistema del Frasario, senza rete', await p.locator('#overlay:not([hidden]) .phrase-main').count() === 1 && (await p.textContent('#overlay .phrase-main')).includes('我迷路了') && (await p.textContent('#overlay .phrase-it')).includes('Mi sono perso'));
    await p.click('[data-act="close-overlay"]'); await p.waitForTimeout(150);
    check('Frase: chiudendo si torna alla schermata Emergenze', await p.locator('.proto').count() >= 2 && (await p.textContent('.subhead .sh-title')) === 'Emergenze');
    check('Protocollo senza telefono: nessun pulsante di chiamata vuoto', await g.locator('a[href^="tel:"]').count() === 0);
    check('Protocollo con telefono: il pulsante di chiamata c\'è', await p.locator('.proto[data-proto="PR_MACAO"] a[href="tel:000"]').count() === 1);
    for (const scheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme: scheme }); await p.waitForTimeout(100);
      const k = await g.evaluate(e => { const lum = c => { const [r, g2, b2] = c.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g2 + .0722 * b2; }; const s = getComputedStyle(e), t = getComputedStyle(e.querySelector('p')); const a = lum(t.color), b3 = lum(s.backgroundColor); return (Math.max(a, b3) + .05) / (Math.min(a, b3) + .05); });
      check(`Contrasto del testo sul fondo del protocollo (${scheme}) almeno 4,5:1`, k >= 4.5, k.toFixed(2)); }
    await c.close(); }

  // archivi precedenti: demo senza protocolli e senza frasi citate
  { const { c, p } = await apri(b, '2026-11-28T10:00:00+08:00', null);
    const s = await stato(p);
    check('Archivio senza protocolli: schermata come prima, zona di oggi per prima', s.visibili.length === 0 && s.altre.length === 0 && s.ordine[0] === 'H:Guangzhou · dove sei oggi' && s.righe.length >= 4 && await p.locator('details.proto-altre').count() === 0, s.ordine.join(' > '));
    await c.close(); }

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})();
