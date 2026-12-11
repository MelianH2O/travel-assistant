// Anteprime della 0.13.0 su iPhone (390x844, scala 2) con i soli dati inventati di revisione03.
// Uso: TA_URL=http://localhost:8768/ TA_OUT=/percorso node tests/anteprime-0.13.cjs
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { conGastronomia } = require('./gastro-dati.cjs');
const D = require('./dati16.cjs');
const OUT = process.env.TA_OUT || path.join(L.WORK, 'anteprime-0.13.0'); fs.mkdirSync(OUT, { recursive: true });
const demo = () => JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8'));
const arch = D.conRevisione03(D.conRevisione02(conGastronomia(demo())));
const pk = (() => { const p = D.pacchettoConPagine03(JSON.parse(fs.readFileSync(L.DEMO + 'immagini-demo.json', 'utf8')));
  ['M08', 'M09', 'M10', 'M11', 'M12', 'M13'].forEach((id, i) => { const m = { ...p.immagini.find(x => x.media_id === ['M06', 'M07', 'M04', 'M06', 'M07', 'M04'][i]), media_id: id }; p.immagini.push(m); p.manifesto.push({ media_id: id, sha256: m.sha256 }); }); return p; })();
const F = L.fixtures(); const fA = F.write('ant-arch.json', arch), fP = F.write('ant-pk.json', pk);
const SCENE = [
  { nome: '01-colazione-e-visita', hash: '#programma/2026-11-28', attesa: '.acards', scroll: 0 },
  { nome: '02-ristorante-menu-diretto', hash: '#programma/2026-11-28', attesa: '.acards', scrollA: '.acard[data-att="A05"]' },
  { nome: '03-menu-aperto', hash: '#guida/G04/A05', attesa: '.gastro' },
  { nome: '04-tour-orari-e-biglietti', hash: '#programma/2026-11-29', attesa: '.acards', scrollA: '.acard[data-att="A08"]' },
  { nome: '05-voucher-titolo-valido', hash: '#programma/2026-11-29', attesa: '.acards', click: '.acard[data-att="A08"] [data-act="doc-open"][data-id="DOC5"]', attesa2: '.overlay.docv' },
  { nome: '06-tassista-solo-destinazione', hash: '#programma/2026-11-27', attesa: '.acards', click: '.acard[data-att="A02"] [data-act="taxi-att"]', attesa2: '.taxi-addr' },
  { nome: '07-treno-card', hash: '#programma/2026-11-30', attesa: '.acards', scrollA: '.acard[data-att="A10"]' },
  { nome: '08-treno-guida-testa', hash: '#guida/G06/A10', attesa: '.ghead' },
  { nome: '09-treno-procedura', hash: '#guida/G06/A10', attesa: '.ghead', scrollA: '.gfold[data-sez="GS61"]', alto: 1400 },
  { nome: '10-visita-da-sapere', hash: '#programma/2026-11-28', attesa: '.acards', scrollA: '.acard[data-att="A04"]', click: '.acard[data-att="A04"] .acard-more > summary' },
  { nome: '11-check-in-hotel', hash: '#programma/2026-11-30', attesa: '.acards', scrollA: '.acard[data-att="A21"]' },
  { nome: '12-guida-giorno-come-funziona', hash: '#guida/G03//d2026-12-04', attesa: '.ghead' },
];
(async () => {
  const b = await chromium.launch();
  for (const tema of ['light', 'dark']) {
    const c = await b.newContext({ ...L.device(), viewport: { width: 390, height: 844 }, colorScheme: tema, deviceScaleFactor: 2 });
    await L.fixClock(c);
    const p = await c.newPage();
    await p.goto(L.URL); await L.chooseFile(p, '[data-act="import-archive"]', fA); await p.waitForTimeout(300);
    await p.goto(L.URL + '#archivio'); await p.waitForSelector('#media-panel'); await L.chooseFile(p, '[data-act="media-import"]', fP); await p.waitForTimeout(800);
    for (const sc of SCENE) {
      if (tema === 'dark' && !['01-colazione-e-visita', '04-tour-orari-e-biglietti', '06-tassista-solo-destinazione', '08-treno-guida-testa'].includes(sc.nome)) continue;
      if (sc.alto) await p.setViewportSize({ width: 390, height: sc.alto }); else await p.setViewportSize({ width: 390, height: 844 });
      await p.evaluate(() => { const o = document.getElementById('overlay'); if (o) { o.hidden = true; o.innerHTML = ''; } });
      await p.goto(L.URL + sc.hash); await p.waitForSelector(sc.attesa); await p.waitForTimeout(400);
      if (sc.scrollA) await p.evaluate(sel => { const e = document.querySelector(sel); const v = document.getElementById('view'); v.scrollTop = e.getBoundingClientRect().top - v.getBoundingClientRect().top + v.scrollTop - 8; }, sc.scrollA);
      if (sc.click) { await p.click(sc.click); if (sc.attesa2) await p.waitForSelector(sc.attesa2); await p.waitForTimeout(400); }
      await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(OUT, `${sc.nome}${tema === 'dark' ? '-scuro' : ''}.png`) });
    }
    await c.close();
  }
  await b.close();
  console.log('Anteprime in', OUT);
})();
