// Service worker: aggiornamento dalla versione di base (TA_BASE_REF, default 0.2.1) a quella corrente, con dati presenti.
// run.sh prepara WORK/v021 (versione di base), WORK/v030 (versione corrente) e serve WORK/site su TA_SW_URL.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const L = require('./lib.cjs');
const { fillDescr } = L;
const URL = process.env.TA_SW_URL || 'http://localhost:8767/'; const T = L.WORK; const SITE = path.join(T, 'site');
const VERS = fs.readFileSync(path.join(L.REPO, 'docs/js/app.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
const out = []; const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`);
const dev = L.device();
const deploy = v => execSync(`rm -rf ${SITE}/* && cp -r ${path.join(T, v)}/. ${SITE}/`);
const idb = L.idb;
async function waitBanner(p) {
  for (let i = 0; i < 20; i++) {
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update())).catch(() => {});
    await p.waitForTimeout(700);
    if (await p.locator('#banner:not([hidden])').count()) return true;
    if (i % 5 === 4) { await p.reload(); await p.waitForTimeout(800); }
  }
  return false;
}
(async () => {
  // A: 0.2.1 -> 0.3.0 con dati
  deploy('v021');
  const dir = path.join(T, 'sw1'); fs.rmSync(dir, { recursive: true, force: true });
  let c = await chromium.launchPersistentContext(dir, { ...dev }); await L.fixClock(c);
  let p = c.pages()[0]; const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.click('[data-act="load-demo"]'); await p.waitForSelector('.eyebrow');
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
  await p.goto(URL + '#spesa/nuova'); await p.fill('#f-importo', '20'); await fillDescr(p, 'prima-update'); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
  await p.goto(URL + '#soldi/converti'); await p.click('[data-act="rate-edit"][data-cur="CNY"]'); await p.fill('#rate-val', '8,5'); await p.click('[data-act="rate-save"]'); await p.waitForTimeout(300);
  await p.goto(URL + '#archivio'); await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-backup"]')]); await p.waitForTimeout(400);
  const old = await idb(p, 'kv', 'impostazioni');
  deploy('v030');
  check('A banner "nuova versione" compare', await waitBanner(p));
  await Promise.all([p.waitForEvent('load'), p.click('#banner button')]); await p.waitForTimeout(1200);
  await p.goto(URL + '#impostazioni'); await p.waitForTimeout(300);
  check(`A dopo Aggiorna gira la ${VERS}`, (await p.textContent('#view')).includes(VERS));
  check('A spesa registrata con la 0.2.1 conservata', (await idb(p, 'spese')).some(s => s.descrizione === 'prima-update'));
  const imp = await idb(p, 'kv', 'impostazioni');
  check('A esportazione della 0.2 NON considerata backup confermato', !!old.ultimo_backup && !imp.ultimo_backup && imp.ultima_esportazione === old.ultimo_backup);
  check('A tasso manuale 0.2 migrato sotto il viaggio demo', imp.cambi_manuali?.demo?.CNY?.unita_per_1_eur === 8.5, JSON.stringify(imp.cambi_manuali));
  // B: 0.3.0 -> 0.3.0b, aggiornamento durante una spesa
  execSync(`sed -i "s/const CACHE = '\\([^']*\\)'/const CACHE = '\\1-b'/" ${SITE}/sw.js`);
  await p.goto(URL + '#spesa/nuova'); await p.fill('#f-importo', '33'); await fillDescr(p, 'durante-update');
  let shown = false;
  for (let i = 0; i < 15 && !shown; i++) { await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update())); await p.waitForTimeout(700); shown = await p.locator('#banner:not([hidden])').count() > 0; }
  check('B banner compare anche mentre si compila una spesa', shown);
  let loads = 0; p.on('load', () => loads++);
  await p.click('#banner button'); await p.waitForTimeout(1500);
  check('B Aggiorna bloccato con spesa non salvata (nessuna ricarica, dati nel modulo)', loads === 0 && (await p.inputValue('#f-importo')) === '33');
  await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400);
  await Promise.all([p.waitForEvent('load'), p.click('#banner button')]); await p.waitForTimeout(1000);
  check('B dopo il salvataggio l\'aggiornamento parte e la spesa c\'è', (await idb(p, 'spese')).some(s => s.descrizione === 'durante-update'));
  await c.close();
  // offline dopo aggiornamento
  c = await chromium.launchPersistentContext(dir, { ...dev }); await L.fixClock(c); await c.setOffline(true); p = c.pages()[0];
  await p.goto(URL + '#soldi/spese'); await p.waitForTimeout(800);
  const t = await p.textContent('#view');
  check('B riapertura offline dopo aggiornamento: spese presenti', t.includes('prima-update') && t.includes('durante-update'));
  await c.close();
  // C: installazione fallita (file mancante), poi recupero
  deploy('v030'); fs.rmSync(path.join(SITE, 'icons/altrove-512.png'));
  const dir2 = path.join(T, 'sw2'); fs.rmSync(dir2, { recursive: true, force: true });
  c = await chromium.launchPersistentContext(dir2, { ...dev }); await L.fixClock(c); p = c.pages()[0]; const errs2 = []; p.on('pageerror', e => errs2.push(e.message));
  await p.goto(URL); await p.waitForTimeout(2000);
  const st = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r ? { active: !!r.active, installing: !!r.installing, waiting: !!r.waiting } : null; });
  check('C file mancante: service worker NON attivato (niente cache a metà)', !st || !st.active, JSON.stringify(st));
  await p.click('[data-act="load-demo"]'); await p.waitForSelector('.eyebrow');
  check('C l\'app funziona comunque online e salva i dati', !!(await idb(p, 'kv', 'archivio')) && errs2.length === 0, errs2.join('|'));
  fs.copyFileSync(path.join(T, 'v030/icons/altrove-512.png'), path.join(SITE, 'icons/altrove-512.png'));
  await p.reload(); await p.waitForTimeout(2500);
  const st2 = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r && !!r.active; });
  check('C ripristinato il file, al riavvio il service worker si installa', st2);
  await c.close();
  check('Nessun errore JS', errs.length === 0, errs.join(' | '));
  console.log(out.join('\n'));
  process.exit(out.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(1); });
