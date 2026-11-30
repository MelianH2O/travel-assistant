// Anteprime della home su iPhone (viewport 390x844) con dati dimostrativi, tema chiaro e scuro.
// Uso: TA_URL=http://localhost:8766/ node tests/anteprime.cjs  → immagini in $TA_WORK/anteprime
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const { URL, WORK, device } = require('./lib.cjs');
const OUT = path.join(WORK, 'anteprime'); fs.mkdirSync(OUT, { recursive: true });

const SCENARI = [
  { nome: '1-giornata-normale', ora: '2026-11-28T10:10:00+08:00' },
  { nome: '2-trasferimento-treno', ora: '2026-11-30T10:05:00+08:00' },
  { nome: '3-trasferimento-volo', ora: '2026-12-03T08:15:00+08:00' },
  { nome: '4-giornata-libera', ora: '2026-12-05T10:00:00+08:00' },
  { nome: '4b-fine-impegni', ora: '2026-12-02T21:30:00+08:00' },
  { nome: '5-prima-della-partenza', ora: '2026-11-20T09:00:00+08:00' },
  { nome: '6-spesa-rapida', ora: '2026-11-28T12:50:00+08:00', pagina: '#spesa/nuova/A05', attesa: '#f-importo', importo: '35,5' },
  // Preparazione (0.5.0): sei giorni prima della partenza dimostrativa
  { nome: '7-preparazione', ora: '2026-11-20T09:00:00+08:00', pagina: '#preparazione', attesa: '.countdown' },
  { nome: '11-soldi-converti', ora: '2026-11-28T12:50:00+08:00', pagina: '#soldi/converti', attesa: '.seg3', intera: true },
  { nome: '12-altro', ora: '2026-11-20T09:00:00+08:00', pagina: '#altro', attesa: '.row' },
  { nome: '8-bagagli', ora: '2026-11-20T09:00:00+08:00', pagina: '#preparazione/bagagli/P1', attesa: '.check-row', tocchi: ['[data-id="BP1-1"]', '[data-id="BP1-4"]'], intera: true },
  { nome: '9-cose-da-fare', ora: '2026-11-20T09:00:00+08:00', pagina: '#preparazione/cose', attesa: '.task', tocchi: ['[data-act="task-toggle"][data-id="T3"]'], intera: true },
  { nome: '10-scadenze', ora: '2026-11-20T09:00:00+08:00', pagina: '#preparazione/scadenze', attesa: '.deadline', intera: true },
];

(async () => {
  const b = await chromium.launch();
  for (const tema of ['light', 'dark']) for (const sc of SCENARI) {
    // 390x844: area utile dell'app aperta dall'icona su iPhone 13/14 (senza le barre di Safari)
    const ctx = await b.newContext({ ...device(), viewport: { width: 390, height: sc.intera ? 1500 : 844 }, colorScheme: tema, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await p.clock.install({ time: new Date(sc.ora) });
    await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForSelector('.home-head');
    if (sc.pagina) { await p.evaluate(h => { location.hash = h; }, sc.pagina); await p.waitForSelector(sc.attesa); }
    if (sc.importo) await p.fill('#f-importo', sc.importo);
    { const apri = p.locator('[data-act="fold-all"][data-open="1"]'); if (await apri.count()) { await apri.first().click(); await p.waitForTimeout(150); } }
    for (const t of sc.tocchi || []) { await p.click(t); await p.waitForTimeout(150); }
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, `${sc.nome}-${tema}.png`), });
    await ctx.close();
  }
  await b.close();
  console.log('Anteprime in', OUT);
})();
