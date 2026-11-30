// Utilità comuni ai test. Nessun dato reale: tutto deriva dalla demo in docs/demo.
const fs = require('fs'); const path = require('path'); const os = require('os');
const REPO = path.resolve(__dirname, '..');
const DEMO = path.join(REPO, 'docs/demo') + '/';
const URL = process.env.TA_URL || 'http://localhost:8766/';
const WORK = process.env.TA_WORK || path.join(os.tmpdir(), 'ta-tests');
fs.mkdirSync(WORK, { recursive: true });

// I test non devono dipendere dalla rete: il servizio dei cambi online è irraggiungibile in tutti i test,
// tranne dove una suite lo simula con context.route (tests/revisione.cjs).
{ const pw = require('playwright'); const launch = pw.chromium.launch.bind(pw.chromium);
  pw.chromium.launch = (o = {}) => launch({ ...o, args: [...(o.args || []), '--host-resolver-rules=MAP open.er-api.com 0.0.0.0'] }); }

function results() {
  const out = [];
  return {
    check: (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`),
    print: () => { console.log(out.join('\n')); const f = out.filter(l => l.startsWith('FAIL')).length; console.log(`\n${out.length - f}/${out.length} superati`); return f; },
  };
}

function device() {
  const { devices } = require('playwright');
  const d = { ...devices['iPhone 13'] }; delete d.defaultBrowserType; return d;
}

async function chooseFile(p, sel, f) {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(sel)]);
  await fc.setFiles(f); await p.waitForTimeout(500);
}

const idb = (p, store, key) => p.evaluate(([store, key]) => new Promise(r => {
  const q = indexedDB.open('travel-assistant');
  q.onsuccess = () => { const s = q.result.transaction(store).objectStore(store); const g = key ? s.get(key) : s.getAll(); g.onsuccess = () => r(g.result); };
}), [store, key]);

// File di prova generati al volo (non vanno nel repository: il controllo anti-pubblicazione li bloccherebbe)
function fixtures() {
  const demo = () => JSON.parse(fs.readFileSync(DEMO + 'viaggio-demo.json', 'utf8'));
  const w = (n, o) => { const f = path.join(WORK, n); fs.writeFileSync(f, typeof o === 'string' ? o : JSON.stringify(o)); return f; };
  const evil = demo(); evil.id_viaggio = 'altro-viaggio'; evil.dimostrativo = false; evil.cambi[1].unita_per_1_eur = 7.5;
  evil.lingue = [{ campo: 'cinese_semplificato', etichetta: 'S', bcp47: 'zh-CN', html: 'zh" data-pwned="1' }];
  evil.collegamenti = [{ titolo: 'Cattivo', url: 'javascript:document.body.dataset.pwned=1' }];
  const lang = demo(); lang.lingue = evil.lingue;
  const altro = demo(); altro.id_viaggio = 'altro-viaggio'; altro.dimostrativo = false; altro.cambi[1].unita_per_1_eur = 7.5;
  const bad2 = demo(); bad2.cambi.push({ valuta: 'CNY', unita_per_1_eur: 9, data_aggiornamento: '', fonte: '', stato: '' }); bad2.cambi[0].unita_per_1_eur = 2; bad2.giorni[2].data = '2026-02-30'; bad2.documenti.push(null);
  const inf = demo(); inf.cambi[1].unita_per_1_eur = 'Infinity';
  return {
    evil: w('evil.json', evil), evilLang: w('evil-lang.json', lang), altro: w('altro.json', altro), bad2: w('bad2.json', bad2), inf: w('inf.json', inf),
    badBackup: w('badbackup.json', { tipo: 'backup', spese: [{ id: 'a', importo_originale: 5, data_locale: 'banana', valuta: 'xx' }] }),
    write: w,
  };
}

// Dalla 0.4.0 la descrizione sta in "Dettagli facoltativi" (chiuso): lo apre se serve.
async function fillDescr(p, v) {
  const sum = p.locator('details.more:not([open]) > summary');
  if (await sum.count()) await sum.first().click();
  await p.fill('[data-field="descrizione"]', v);
}
// Data e ora fisse nel periodo della demo (giorno 3, ore 10:00 a Shanghai): i test non dipendono dal giorno in cui girano.
const ORA_DEMO = new Date('2026-11-28T10:00:00+08:00');
async function fixClock(c) { await c.clock.install({ time: ORA_DEMO }); }

// 0.9.0: le sezioni a tendina partono chiuse; "Apri tutto" le apre finché l'app resta aperta.
async function apriTutto(p) { const b = p.locator('[data-act="fold-all"][data-open="1"]'); if (await b.count()) { await b.first().click(); await p.waitForTimeout(120); } }

module.exports = { apriTutto, REPO, DEMO, URL, WORK, results, device, chooseFile, idb, fixtures, fillDescr, fixClock, ORA_DEMO };
