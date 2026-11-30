// Famiglia (0.7.0): scambio manuale fra due "telefoni" (due profili separati di Chromium). NON sostituisce la prova con AirDrop su iPhone.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs');
const { URL } = L;
const R = L.results(); const check = R.check;
const errs = [];
const T0 = Date.parse('2026-11-20T10:00:00+01:00');

async function telefono(b, ora, demo) {
  const c = await b.newContext({ ...L.device(), viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await c.clock.install({ time: new Date(ora) });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  if (demo) { await p.click('[data-act="load-demo"]'); await p.waitForSelector('.home-head'); }
  return { c, p };
}
const spesa = async (p, importo) => { await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo'); await p.fill('#f-importo', importo); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400); };
let nFile = 0;
async function condividi(p, conArchivio) {
  await p.goto(URL + '#famiglia'); await p.waitForSelector('.fam-tiles');
  if (conArchivio) await p.check('#fam-arch');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="fam-share"]')]);
  const f = path.join(L.WORK, `famiglia-${++nFile}.json`); await dl.saveAs(f); await p.waitForTimeout(300);
  return f;
}
async function ricevi(p, f, conferma = '[data-act="fam-confirm"][data-arch="0"]') {
  if (await p.locator('.fam-tiles').count() === 0 && await p.locator('.tabbar:not([hidden])').count()) { await p.goto(URL + '#famiglia'); await p.waitForSelector('.fam-tiles'); }
  await L.chooseFile(p, '[data-act="fam-receive"]', f);
  if (conferma && await p.locator(conferma).count()) { await p.click(conferma); await p.waitForTimeout(500); return true; }
  return false;
}
const vive = async p => (await L.idb(p, 'spese')).filter(s => !s.eliminata);
const testo = p => p.textContent('#view');
// stesso contenuto a prescindere dall'ordine delle chiavi e delle righe
const canon = l => JSON.stringify(l.map(o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1))).sort((x, y) => x.id < y.id ? -1 : 1));

(async () => {
  const b = await chromium.launch();
  const A = await telefono(b, T0, true);

  // ---- sezione Famiglia e identità del telefono
  await A.p.goto(URL + '#altro');
  check('Altro: c\'è la voce Famiglia', await A.p.locator('#view a.row[href="#famiglia"]').count() === 1);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  let t = await testo(A.p);
  check('Famiglia: sezioni del riferimento (dispositivo, partecipanti, stato, scambio manuale)', /Questo dispositivo/i.test(t) && /Partecipanti/i.test(t) && /Scambio manuale/i.test(t) && await A.p.locator('.fam-tiles button').count() === 2 && await A.p.locator('.fam-row .avatar').count() === 3);
  check('Famiglia: non presenta la sincronizzazione automatica come attiva', t.includes('La sincronizzazione non è attiva su questo telefono') && !/Sincronizzato|Sincronizza adesso/.test(t));
  check('Famiglia: senza identità chiede chi usa il telefono', t.includes('Chi usa questo telefono?'));
  await A.p.click('[data-act="fam-who"][data-id="P1"]'); await A.p.waitForTimeout(200);
  check('Famiglia: identità salvata nelle impostazioni del telefono', (await L.idb(A.p, 'kv', 'impostazioni')).partecipante_id === 'P1' && (await testo(A.p)).includes('Questo telefono') && await A.p.locator('.fam-ok').count() === 1);
  check('Famiglia: X per tornare alla Home presente', await A.p.locator('.home-x').count() === 1);

  // ---- A lavora: una spesa, una spunta, una cosa fatta
  await spesa(A.p, '10');
  await A.p.goto(URL + '#preparazione/bagagli'); await A.p.locator('[data-act="bag-toggle"]').first().click(); await A.p.waitForTimeout(200);
  await A.p.goto(URL + '#preparazione/cose'); await A.p.locator('[data-act="task-toggle"]').first().click(); await A.p.waitForTimeout(200);
  const prepA = (await L.idb(A.p, 'kv', 'preparazione_utente'))['demo-cina-sud'] || Object.values(await L.idb(A.p, 'kv', 'preparazione_utente'))[0];
  const bagA = Object.keys(prepA.bagagli)[0], taskA = Object.keys(prepA.compiti)[0];
  check('Tracciamento: spunte e spese portano chi le ha fatte', prepA.bagagli[bagA].da === 'P1' && prepA.compiti[taskA].da === 'P1' && (await vive(A.p))[0].registrata_da === 'P1' && (await vive(A.p))[0].modificata_da === 'P1');
  check('Tracciamento: "segnato da" visibile nelle cose da fare', (await testo(A.p)).includes('segnato da Persona A'));
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  check('Famiglia: 3 modifiche locali non ancora in un pacchetto', (await testo(A.p)).includes('3 modifiche locali non ancora in un pacchetto'));
  await A.p.goto(URL + '#frasi'); // dati personali che NON devono viaggiare
  await A.p.goto(URL + '#soldi/converti'); await A.p.click('[data-act="rate-edit"][data-cur="CNY"]'); await A.p.fill('#rate-val', '7,7'); await A.p.click('[data-act="rate-save"]'); await A.p.waitForTimeout(300);

  const f1 = await condividi(A.p, true);
  const k1 = JSON.parse(fs.readFileSync(f1, 'utf8'));
  check('Pacchetto: solo dati condivisi (niente impostazioni, frasi, tassi, identificativi di backup)', k1.tipo === 'famiglia' && k1.app === 'travel-assistant' && !('impostazioni' in k1) && !('frasi_personali' in k1) && !('cambi_online' in k1) && !JSON.stringify({ ...k1, archivio: null }).includes('cambi_manuali'));
  check('Pacchetto: mittente, viaggio, spese e spunte presenti; archivio solo perché richiesto', k1.mittente.partecipante_id === 'P1' && !!k1.mittente.device_id && k1.spese.length === 1 && !!k1.archivio && Object.keys(k1.preparazione_utente).length === 1);
  t = await testo(A.p);
  check('Famiglia: dopo Condividi il contatore torna a zero', t.includes('Nessuna nuova modifica locale') && (await L.idb(A.p, 'kv', 'famiglia'))[k1.id_viaggio].in_attesa === 0);
  check('Famiglia: dopo Condividi l\'app dice "condivisione avviata" e non promette che gli altri siano aggiornati', t.includes('Pacchetto creato e condivisione avviata') && t.includes('non può sapere se gli altri telefoni lo hanno ricevuto') && !/Tutto condiviso|tutti aggiornati|Sincronizzato/i.test(t));

  // ---- B: telefono nuovo, riceve tutto dal pacchetto, senza le impostazioni personali di A
  const B = await telefono(b, T0 + 5 * 60000, false);
  await B.p.waitForSelector('[data-act="load-demo"]');
  check('Telefono nuovo: "Ricevi dalla famiglia" nella schermata iniziale', await B.p.locator('[data-act="fam-receive"]').count() === 1);
  await L.chooseFile(B.p, '[data-act="fam-receive"]', f1);
  check('Telefono nuovo: anteprima prima di installare', (await testo(B.p)).includes('Pacchetto letto') && await B.p.locator('[data-act="fam-confirm"][data-arch="1"]').count() === 1 && !(await L.idb(B.p, 'kv', 'archivio')));
  await B.p.click('[data-act="fam-confirm"][data-arch="1"]'); await B.p.waitForSelector('.fam-tiles');
  const archA = await L.idb(A.p, 'kv', 'archivio'), archB = await L.idb(B.p, 'kv', 'archivio');
  check('Telefono nuovo: archivio identico a quello di chi invia, partenza compresa', JSON.stringify(archA) === JSON.stringify(archB) && !!archB.partenza);
  const impB = await L.idb(B.p, 'kv', 'impostazioni');
  check('Telefono nuovo: spese e preparativi arrivati; impostazioni, tassi manuali e identità NON copiati', (await vive(B.p)).length === 1 && (await L.idb(B.p, 'kv', 'preparazione_utente'))[k1.id_viaggio].bagagli[bagA].v === true && !impB.partecipante_id && !Object.keys(impB.cambi_manuali || {}).length && impB.device_id !== k1.mittente.device_id);
  t = await testo(B.p);
  check('Famiglia: B vede l\'ultimo aggiornamento ricevuto da Persona A', /Persona A[^]*?Ultimo pacchetto ricevuto direttamente: creato (adesso|\d+ minut)/.test(t));
  await B.p.click('[data-act="fam-who"][data-id="P2"]'); await B.p.waitForTimeout(200);

  // ---- modifiche offline su entrambi, nello stesso periodo
  const idS1 = (await vive(B.p))[0].id;
  await B.p.goto(URL + '#soldi/spese'); await B.p.click('#view a.row'); await B.p.waitForSelector('#f-importo'); await B.p.fill('#f-importo', '15'); await B.p.click('[data-act="save-spesa"]'); await B.p.waitForTimeout(400);
  await spesa(B.p, '20');
  await B.p.goto(URL + '#preparazione/bagagli'); await B.p.$eval(`[data-act="bag-toggle"][data-id="${bagA}"]`, e => e.click()); /* è nel gruppo richiuso delle voci fatte */ await B.p.waitForTimeout(200); // B toglie la spunta di A
  const f2 = await condividi(B.p, false);
  const k2 = JSON.parse(fs.readFileSync(f2, 'utf8'));
  check('Pacchetto senza archivio quando non richiesto; porta i telefoni già visti', !('archivio' in k2) && !!k2.visti[k1.mittente.device_id]);

  await A.c.clock.fastForward(10 * 60000);
  await spesa(A.p, '30');
  await A.p.goto(URL + '#preparazione/bagagli'); await L.apriTutto(A.p); await A.p.locator(`[data-act="bag-toggle"]:not([data-id="${bagA}"])`).first().click(); await A.p.waitForTimeout(200); // A spunta un'altra voce
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  await L.chooseFile(A.p, '[data-act="fam-receive"]', f2);
  t = await testo(A.p);
  check('Ricevi: anteprima con il conteggio di ciò che cambia, prima di unire', t.includes('1 spesa nuova') && t.includes('1 spesa modificata') && t.includes('1 spunta dei bagagli') && (await vive(A.p)).length === 2);
  await A.p.click('[data-act="fam-confirm"][data-arch="0"]'); await A.p.waitForTimeout(500);
  let sA = await vive(A.p);
  const prep2 = (await L.idb(A.p, 'kv', 'preparazione_utente'))[k1.id_viaggio];
  check('Unione: tre spese, nessun duplicato', sA.length === 3 && new Set(sA.map(s => s.id)).size === 3);
  check('Unione: la modifica più recente vince (spesa corretta da B) e resta scritto chi l\'ha fatta', sA.find(s => s.id === idS1).importo_originale === 15 && sA.find(s => s.id === idS1).modificata_da === 'P2' && sA.find(s => s.id === idS1).registrata_da === 'P1');
  check('Unione: modifiche offline di entrambi conservate (spunta tolta da B, altra spunta messa da A)', prep2.bagagli[bagA].v === false && prep2.bagagli[bagA].da === 'P2' && Object.values(prep2.bagagli).filter(x => x.v === true && x.da === 'P1').length === 1);
  check('Unione: impostazioni di A intatte (identità e tasso manuale)', (await L.idb(A.p, 'kv', 'impostazioni')).partecipante_id === 'P1' && Object.values((await L.idb(A.p, 'kv', 'impostazioni')).cambi_manuali)[0].CNY.unita_per_1_eur === 7.7);
  await A.p.goto(URL + '#soldi/spese');
  check('Tracciamento: nell\'elenco delle spese compare chi ha registrato', (await testo(A.p)).includes('Persona B') && (await testo(A.p)).includes('Persona A'));
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  await L.chooseFile(A.p, '[data-act="fam-receive"]', f2);
  t = await testo(A.p);
  check('Stesso pacchetto due volte: nessuna novità, avviso di pacchetto già ricevuto', t.includes('Non contiene novità') && t.includes('già ricevuto questo pacchetto o uno più recente'));
  await A.p.click('[data-act="fam-confirm"][data-arch="0"]'); await A.p.waitForTimeout(400);
  check('Stesso pacchetto due volte: nulla cambia', (await vive(A.p)).length === 3);

  // ---- eliminazione: viaggia come modifica e non ricompare
  const idB = sA.find(s => s.registrata_da === 'P2').id;
  await A.p.goto(URL + '#soldi/spese'); await A.p.click(`#view a.row[href*="${idB}"]`); await A.p.waitForSelector('[data-act="delete-spesa"]');
  await A.p.click('[data-act="delete-spesa"]'); await A.p.click('[data-act="delete-spesa"]'); await A.p.waitForTimeout(400);
  const f3 = await condividi(A.p, false);
  await B.c.clock.fastForward(10 * 60000);
  await B.p.goto(URL + '#famiglia'); await B.p.waitForSelector('.fam-tiles');
  await L.chooseFile(B.p, '[data-act="fam-receive"]', f3);
  check('Eliminazione: annunciata nell\'anteprima', (await testo(B.p)).includes('1 spesa eliminata'));
  await B.p.click('[data-act="fam-confirm"][data-arch="0"]'); await B.p.waitForTimeout(500);
  const tuttiB = await L.idb(B.p, 'spese');
  check('Eliminazione: arriva sull\'altro telefono, con chi l\'ha fatta', tuttiB.find(s => s.id === idB).eliminata === true && tuttiB.find(s => s.id === idB).modificata_da === 'P1' && (await vive(B.p)).length === 2);
  await ricevi(A.p, f2);
  check('Eliminazione: un pacchetto vecchio non fa ricomparire la spesa', (await L.idb(A.p, 'spese')).find(s => s.id === idB).eliminata === true);
  check('Convergenza: i due telefoni hanno le stesse spese e le stesse spunte', canon(await L.idb(A.p, 'spese')) === canon(await L.idb(B.p, 'spese'))
    && JSON.stringify((await L.idb(A.p, 'kv', 'preparazione_utente'))[k1.id_viaggio].bagagli[bagA]) === JSON.stringify((await L.idb(B.p, 'kv', 'preparazione_utente'))[k1.id_viaggio].bagagli[bagA]));

  // ---- pacchetti da rifiutare: nessun dato toccato
  const prima = JSON.stringify([await L.idb(A.p, 'spese'), await L.idb(A.p, 'kv', 'preparazione_utente'), await L.idb(A.p, 'kv', 'archivio')]);
  const w = (n, o) => { const f = path.join(L.WORK, n); fs.writeFileSync(f, JSON.stringify(o)); return f; };
  const futuro = JSON.parse(JSON.stringify(k2)); futuro.spese[0].modificata_il = new Date(T0 + 5 * 3600000).toISOString(); futuro.spese[0].importo_originale = 999;
  const casi = [
    ['orologio avanti (modifica con data nel futuro)', w('fam-futuro.json', futuro), 'data nel futuro'],
    ['altro viaggio', w('fam-altro.json', { ...k2, id_viaggio: 'altro-viaggio', spese: [], preparazione_utente: {} }), 'altro viaggio'],
    ['spesa non valida', w('fam-rotto.json', { ...k2, spese: [{ id: 'x', importo_originale: -5 }] }), 'non valid'],
    ['versione sconosciuta', w('fam-vers.json', { ...k2, versione_famiglia: 99 }), 'non supportata'],
    ['file qualsiasi', w('fam-nulla.json', { ciao: 1 }), 'non è un pacchetto'],
  ];
  for (const [nome, f, atteso] of casi) {
    await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
    await L.chooseFile(A.p, '[data-act="fam-receive"]', f);
    const tt = await testo(A.p);
    check(`Rifiutato: ${nome}`, tt.includes('Pacchetto non unito') && tt.includes(atteso) && await A.p.locator('[data-act="fam-confirm"]').count() === 0, tt.includes(atteso) ? '' : tt.slice(tt.indexOf('Pacchetto non unito'), tt.indexOf('Pacchetto non unito') + 200));
  }
  await A.p.goto(URL + '#archivio');
  const [dlb] = await Promise.all([A.p.waitForEvent('download'), A.p.click('[data-act="export-backup"]')]);
  const fb = path.join(L.WORK, 'fam-backup.json'); await dlb.saveAs(fb);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles'); await L.chooseFile(A.p, '[data-act="fam-receive"]', fb);
  check('Rifiutato: un backup scelto per errore, con l\'indicazione giusta', (await testo(A.p)).includes('è un backup'));
  check('Rifiuti: nessun dato modificato', JSON.stringify([await L.idb(A.p, 'spese'), await L.idb(A.p, 'kv', 'preparazione_utente'), await L.idb(A.p, 'kv', 'archivio')]) === prima);
  await L.chooseFile(A.p, '[data-act="fam-receive"]', f3);
  check('Pacchetto del proprio telefono: avviso', (await testo(A.p)).includes('creato da questo stesso telefono'));
  await A.p.click('[data-act="fam-cancel"]');

  // ---- compatibilità con i backup
  const bk = JSON.parse(fs.readFileSync(fb, 'utf8'));
  check('Backup: formato invariato, con i nuovi campi "chi"; lo stato Famiglia del telefono non entra', bk.versione_backup === 1 && bk.spese.some(s => s.registrata_da === 'P2') && Object.values(bk.preparazione_utente)[0].bagagli[bagA].da === 'P2' && !('famiglia' in bk));
  const C = await telefono(b, T0 + 30 * 60000, false);
  await L.chooseFile(C.p, '[data-act="restore-backup"]', fb); await C.p.click('[data-act="restore-confirm"][data-arch="1"]'); await C.p.waitForTimeout(600);
  check('Backup ripristinato su un telefono nuovo: la partenza del viaggio non va persa (difetto corretto)', JSON.stringify(await L.idb(C.p, 'kv', 'archivio')) === JSON.stringify(archA) && (await L.idb(C.p, 'spese')).some(s => s.modificata_da === 'P2'));

  // ---- aggiornamento dell'archivio distribuito con il pacchetto
  const nuovoArch = JSON.parse(fs.readFileSync(L.DEMO + 'viaggio-demo.json', 'utf8')); nuovoArch.hotel[0].nome = 'Hotel Aggiornato (DEMO)'; nuovoArch.aggiornato_il = '2026-11-21';
  await A.p.goto(URL + '#archivio'); await L.chooseFile(A.p, '[data-act="import-archive"]', w('arch-nuovo.json', nuovoArch));
  const f4 = await condividi(A.p, true);
  await B.p.goto(URL + '#famiglia'); await B.p.waitForSelector('.fam-tiles'); await L.chooseFile(B.p, '[data-act="fam-receive"]', f4);
  t = await testo(B.p);
  check('Archivio aggiornato: l\'app lo segnala e lascia scegliere', t.includes('archivio del viaggio diverso dal tuo') && await B.p.locator('[data-act="fam-confirm"]').count() === 2);
  await B.p.click('[data-act="fam-confirm"][data-arch="0"]'); await B.p.waitForTimeout(400);
  check('Archivio aggiornato: con "Unisci" l\'archivio non cambia', (await L.idb(B.p, 'kv', 'archivio')).hotel[0].nome !== 'Hotel Aggiornato (DEMO)');
  await L.chooseFile(B.p, '[data-act="fam-receive"]', f4); await B.p.click('[data-act="fam-confirm"][data-arch="1"]'); await B.p.waitForTimeout(500);
  const impB2 = await L.idb(B.p, 'kv', 'impostazioni');
  check('Archivio aggiornato: con la seconda scelta arriva, il precedente resta recuperabile, impostazioni intatte', (await L.idb(B.p, 'kv', 'archivio')).hotel[0].nome === 'Hotel Aggiornato (DEMO)' && !!(await L.idb(B.p, 'kv', 'archivio_precedente')) && impB2.partecipante_id === 'P2' && (await vive(B.p)).length === 2);

  // ---- audit F1: stessa spesa, stesso istante, contenuto diverso sui due telefoni → devono convergere, in entrambi gli ordini
  const pari = (dev, imp, extra = {}) => ({ ...k2, creato_il: new Date(T0 + 6 * 60000).toISOString(), mittente: { device_id: dev, partecipante_id: 'P3', dispositivo: 'Terzo' }, visti: {}, preparazione_utente: {},
    spese: [{ ...k2.spese[0], id: 'pari-1', importo_originale: imp, importo_eur_stimato: imp, modificata_il: new Date(T0 + 6 * 60000).toISOString(), ...extra }] });
  await ricevi(A.p, w('pari-a.json', pari('dev-pa', 40)));
  await ricevi(B.p, w('pari-b.json', pari('dev-pb', 41)));
  const fPA = await condividi(A.p, false), fPB = await condividi(B.p, false);
  await B.p.goto(URL + '#famiglia'); await B.p.waitForSelector('.fam-tiles'); await L.chooseFile(B.p, '[data-act="fam-receive"]', fPA); const antB = await testo(B.p); await B.p.click('[data-act="fam-confirm"][data-arch="0"]'); await B.p.waitForTimeout(400);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles'); await L.chooseFile(A.p, '[data-act="fam-receive"]', fPB); const antA = await testo(A.p); await A.p.click('[data-act="fam-confirm"][data-arch="0"]'); await A.p.waitForTimeout(400);
  const pA = (await L.idb(A.p, 'spese')).find(x => x.id === 'pari-1'), pB = (await L.idb(B.p, 'spese')).find(x => x.id === 'pari-1');
  check('Parità (stesso istante, importi diversi): dopo lo scambio incrociato i due telefoni hanno la stessa spesa', pA.importo_originale === pB.importo_originale, `${pA.importo_originale} / ${pB.importo_originale}`);
  check('Parità: l\'anteprima annuncia "1 spesa modificata" proprio sul telefono che cambia, e solo lì', antA.includes('1 spesa modificata') !== antB.includes('1 spesa modificata'));
  // modifica contro eliminazione allo stesso istante, via pacchetto su A e via backup su B
  await ricevi(A.p, w('pari-c.json', pari('dev-pa', 50, { id: 'pari-2' })));
  const bkPari = { ...bk, spese: [{ ...k2.spese[0], id: 'pari-2', importo_originale: 50, importo_eur_stimato: 50, modificata_il: '2026-11-20T17:06:00+08:00', eliminata: true }], archivio: undefined, impostazioni: undefined, frasi_personali: [], preparazione_utente: {} };
  await B.p.goto(URL + '#archivio'); await L.chooseFile(B.p, '[data-act="restore-backup"]', w('pari-bk.json', bkPari)); await B.p.click('[data-act="restore-confirm"]'); await B.p.waitForTimeout(500);
  const bkStored = (await L.idb(B.p, 'spese')).find(x => x.id === 'pari-2');
  check('Date: una spesa arrivata dal backup con fuso +08:00 è salvata in UTC', !!bkStored && bkStored.modificata_il === new Date(T0 + 6 * 60000).toISOString(), bkStored && bkStored.modificata_il);
  const fEA = await condividi(A.p, false), fEB = await condividi(B.p, false);
  await ricevi(B.p, fEA); await ricevi(A.p, fEB);
  check('Parità (modifica ed eliminazione allo stesso istante): su entrambi i telefoni resta eliminata', (await L.idb(A.p, 'spese')).find(x => x.id === 'pari-2').eliminata === true && (await L.idb(B.p, 'spese')).find(x => x.id === 'pari-2').eliminata === true);
  check('Convergenza dopo le parità: stesse spese sui due telefoni', canon(await L.idb(A.p, 'spese')) === canon(await L.idb(B.p, 'spese')));

  // ---- audit F3: tre telefoni. B → A, poi A → C. C sa di B solo tramite A.
  await B.c.clock.fastForward(60000); await spesa(B.p, '77');
  const fBA = await condividi(B.p, false);
  await ricevi(A.p, fBA);
  t = await testo(A.p);
  check('Inoltro: dopo aver unito novità, A avvisa che gli altri le avranno solo con un suo pacchetto', await A.p.locator('#fam-inoltra').count() === 1 && (await L.idb(A.p, 'kv', 'famiglia'))[k1.id_viaggio].da_inoltrare === true);
  await ricevi(A.p, fBA);
  check('Inoltro: l\'avviso resta anche riaprendo lo stesso pacchetto senza novità', await A.p.locator('#fam-inoltra').count() === 1);
  const fAC = await condividi(A.p, false);
  check('Inoltro: creato il pacchetto, l\'avviso sparisce', await A.p.locator('#fam-inoltra').count() === 0);
  await C.c.clock.fastForward(20 * 60000);
  await C.p.goto(URL + '#famiglia'); await C.p.waitForSelector('.fam-tiles');
  await ricevi(C.p, fAC);
  t = await testo(C.p);
  check('Tre telefoni: la spesa di B arriva a C passando da A', (await vive(C.p)).some(x => x.importo_originale === 77) && canon((await L.idb(C.p, 'spese'))) === canon(await L.idb(A.p, 'spese')));
  check('Tre telefoni: C distingue ciò che ha ricevuto direttamente (A) da ciò che è riferito tramite un altro telefono (B)', /Persona A[^]*?Ultimo pacchetto ricevuto direttamente/.test(t) && /Persona B[^]*?riferiti tramite Persona A[^]*?non ricevuti direttamente/.test(t), t.slice(t.indexOf('Partecipanti'), t.indexOf('Partecipanti') + 400));
  const ignoto = { ...k2, creato_il: new Date(T0 + 7 * 60000).toISOString(), mittente: { device_id: 'dev-ignoto', partecipante_id: 'P99', dispositivo: 'Sconosciuto' }, visti: {}, spese: [], preparazione_utente: {} };
  await L.chooseFile(C.p, '[data-act="fam-receive"]', w('fam-ignoto.json', ignoto));
  check('Identità: un partecipante che non è nel viaggio viene segnalato e non compare come persona', (await testo(C.p)).includes('non è fra i partecipanti'));
  await C.p.click('[data-act="fam-cancel"]');

  // ---- secondo audit, F3: C conosce B solo tramite A; poi riceve da B un pacchetto con lo STESSO timestamp → diventa ricezione diretta
  const famC = (await L.idb(C.p, 'kv', 'famiglia'))[k1.id_viaggio];
  const [idDevB, vistoB] = Object.entries(famC.dispositivi).find(([, d]) => d.partecipante_id === 'P2' && d.tramite);
  await ricevi(C.p, w('fam-stesso-istante.json', { ...k2, creato_il: vistoB.creato_il.replace('Z', '+00:00'), mittente: { device_id: idDevB, partecipante_id: 'P2', dispositivo: vistoB.dispositivo }, visti: {}, spese: [], preparazione_utente: {} }));
  t = await testo(C.p);
  const dopoB = (await L.idb(C.p, 'kv', 'famiglia'))[k1.id_viaggio].dispositivi[idDevB];
  check('Da "tramite" a diretto con lo stesso timestamp: C mostra Persona B come ricevuta direttamente', !dopoB.tramite && !!dopoB.ricevuto_il && /^[^]*?Ultimo pacchetto ricevuto direttamente[^]*?Persona C/.test(t.slice(t.lastIndexOf('Persona B'))) && !/riferiti tramite[^]*Persona C/.test(t.slice(t.lastIndexOf('Persona B'), t.lastIndexOf('Persona C'))), t.slice(t.lastIndexOf('Persona B'), t.lastIndexOf('Persona B') + 200));

  // ---- secondo audit: eliminazione di una spesa che il telefono non ha mai avuto
  await condividi(C.p, false); // azzera il promemoria lasciato dalle ricezioni precedenti
  const nSpeseC = (await L.idb(C.p, 'spese')).length;
  const tomba = { ...k2.spese[0], id: 'tomba-1', importo_originale: 9, importo_eur_stimato: 9, modificata_il: new Date(T0 + 6 * 60000).toISOString(), eliminata: true };
  const packT = { ...k2, creato_il: new Date(T0 + 7 * 60000).toISOString(), mittente: { device_id: 'dev-t', partecipante_id: 'P2', dispositivo: 'Altro telefono' }, visti: {}, preparazione_utente: {}, spese: [tomba] };
  await C.p.goto(URL + '#famiglia'); await C.p.waitForSelector('.fam-tiles');
  check('Eliminazione mai vista: prima di riceverla nessun promemoria di inoltro', await C.p.locator('#fam-inoltra').count() === 0);
  await L.chooseFile(C.p, '[data-act="fam-receive"]', w('fam-tomba.json', packT));
  t = await testo(C.p);
  check('Eliminazione mai vista: l\'anteprima la conta (non dice "Non contiene novità")', t.includes('1 eliminazione di una spesa che questo telefono non aveva') && !t.includes('Non contiene novità') && !t.includes('spesa nuova'));
  await C.p.click('[data-act="fam-confirm"][data-arch="0"]'); await C.p.waitForTimeout(500);
  t = await testo(C.p);
  const tC = (await L.idb(C.p, 'spese')).find(x => x.id === 'tomba-1');
  check('Eliminazione mai vista: conservata sul telefono, contata come eliminazione e non come spesa aggiunta', !!tC && tC.eliminata === true && (await L.idb(C.p, 'spese')).length === nSpeseC + 1 && t.includes('0 aggiunte') && t.includes('1 eliminazione registrata'));
  check('Eliminazione mai vista: compare il promemoria di inoltro', await C.p.locator('#fam-inoltra').count() === 1 && (await L.idb(C.p, 'kv', 'famiglia'))[k1.id_viaggio].da_inoltrare === true);
  await ricevi(A.p, w('fam-viva.json', { ...packT, creato_il: new Date(T0 + 5 * 60000).toISOString(), mittente: { ...packT.mittente, device_id: 'dev-u' }, spese: [{ ...tomba, eliminata: false, modificata_il: new Date(T0 + 5 * 60000).toISOString() }] }));
  const vivaSuA = (await L.idb(A.p, 'spese')).find(x => x.id === 'tomba-1');
  const fCT = await condividi(C.p, false);
  await A.c.clock.fastForward(60 * 60000); // l'orologio simulato di C è più avanti: senza questo il pacchetto sarebbe (giustamente) rifiutato come "nel futuro"
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles'); await L.chooseFile(A.p, '[data-act="fam-receive"]', fCT);
  t = await testo(A.p);
  await A.p.click('[data-act="fam-confirm"][data-arch="0"]'); await A.p.waitForTimeout(500);
  check('Eliminazione mai vista: C la inoltra e su A, che aveva la spesa, questa viene eliminata', vivaSuA && vivaSuA.eliminata === false && JSON.parse(fs.readFileSync(fCT, 'utf8')).spese.some(x => x.id === 'tomba-1' && x.eliminata) && t.includes('1 spesa eliminata') && (await L.idb(A.p, 'spese')).find(x => x.id === 'tomba-1').eliminata === true);

  // ---- secondo audit, F2: timestamp senza fuso esplicito → rifiutato in pacchetto e backup, nessun dato toccato
  const primaF2 = JSON.stringify([await L.idb(A.p, 'spese'), await L.idb(A.p, 'kv', 'preparazione_utente')]);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  await L.chooseFile(A.p, '[data-act="fam-receive"]', w('fam-senza-fuso.json', { ...packT, spese: [{ ...tomba, id: 'senza-fuso', eliminata: false, modificata_il: '2026-11-20T10:06:00' }] }));
  t = await testo(A.p);
  check('Fuso obbligatorio: pacchetto con modifica senza fuso rifiutato con spiegazione', t.includes('Pacchetto non unito') && t.includes('non indica il fuso orario') && await A.p.locator('[data-act="fam-confirm"]').count() === 0);
  await A.p.goto(URL + '#archivio');
  await L.chooseFile(A.p, '[data-act="restore-backup"]', w('bk-senza-fuso.json', { ...bk, spese: [{ ...tomba, id: 'senza-fuso', eliminata: false, modificata_il: '2026-11-20T10:06:00' }], archivio: undefined, impostazioni: undefined, frasi_personali: [], preparazione_utente: {} }));
  t = await testo(A.p);
  check('Fuso obbligatorio: backup con modifica senza fuso rifiutato con spiegazione', t.includes('non indica il fuso orario') && await A.p.locator('[data-act="restore-confirm"]').count() === 0, t.slice(0, 300));
  check('Fuso obbligatorio: dopo i due rifiuti nessun dato modificato', JSON.stringify([await L.idb(A.p, 'spese'), await L.idb(A.p, 'kv', 'preparazione_utente')]) === primaF2);
  await L.chooseFile(A.p, '[data-act="restore-backup"]', fb);
  check('Compatibilità: un backup creato dall\'app (date con la Z finale) resta ripristinabile', await A.p.locator('[data-act="restore-confirm"]').count() >= 1 && !(await testo(A.p)).includes('fuso orario'));

  // ---- terzo audit: spunta senza data. File identico a quello allegato dall'audit (altrove-spunta-senza-data.json)
  const allegato = { tipo: 'famiglia', app: 'travel-assistant', versione_famiglia: 1, versione_app: '0.7.0', creato_il: '2026-11-20T09:00:00.000Z', id_viaggio: 'demo',
    mittente: { device_id: 'audit-demo', partecipante_id: 'P1', dispositivo: 'Telefono di prova' }, spese: [], preparazione_utente: { demo: { bagagli: { 'BP1-1': { v: true } }, compiti: {} } } };
  const E = await telefono(b, T0 + 2 * 3600000, true);
  const statoE = async () => JSON.stringify([await L.idb(E.p, 'spese'), await L.idb(E.p, 'kv', 'preparazione_utente') || null, await L.idb(E.p, 'kv', 'famiglia') || null]);
  const primaE = await statoE();
  await E.p.goto(URL + '#famiglia'); await E.p.waitForSelector('.fam-tiles');
  await L.chooseFile(E.p, '[data-act="fam-receive"]', w('altrove-spunta-senza-data.json', allegato));
  t = await testo(E.p);
  check('File dell\'audit: la spunta senza data viene rifiutata all\'importazione, con la voce e il motivo', t.includes('Pacchetto non unito') && t.includes('BP1-1') && t.includes('mancante') && await E.p.locator('[data-act="fam-confirm"]').count() === 0, t.slice(t.indexOf('Pacchetto'), t.indexOf('Pacchetto') + 250));
  check('File dell\'audit: nessun dato scritto sul telefono', await statoE() === primaE);
  await E.p.goto(URL + '#archivio');
  await L.chooseFile(E.p, '[data-act="restore-backup"]', w('bk-spunta-senza-data.json', { ...bk, spese: [], archivio: undefined, impostazioni: undefined, frasi_personali: [], preparazione_utente: allegato.preparazione_utente }));
  check('Stessa spunta dentro un backup: rifiutata, nessun dato scritto', (await testo(E.p)).includes('mancante') && await E.p.locator('[data-act="restore-confirm"]').count() === 0 && await statoE() === primaE);

  // ---- dati preesistenti: sul telefono ci sono già voci con data mancante o senza fuso (salvate da una versione che le accettava)
  await spesa(E.p, '12');
  await E.p.evaluate(() => new Promise((ok, ko) => { const q = indexedDB.open('travel-assistant'); q.onsuccess = () => { const tx = q.result.transaction(['kv', 'spese'], 'readwrite'); const st = tx.objectStore('spese'), kv = tx.objectStore('kv');
    st.getAll().onsuccess = e => { const s = e.target.result[0]; st.put({ ...s, id: 'vecchia-1', importo_originale: 33, importo_eur_stimato: 33, modificata_il: '' }); st.put({ ...s, id: 'vecchia-2', importo_originale: 44, importo_eur_stimato: 44, modificata_il: '2026-11-20T10:00:00' }); };
    kv.put({ demo: { bagagli: { 'BP1-1': { v: true, il: '' }, 'BP1-2': { v: true, il: '2026-11-20T09:30:00.000Z' } }, compiti: { T1: { v: 'fatto', il: '' } } } }, 'preparazione_utente');
    tx.oncomplete = ok; tx.onerror = () => ko(tx.error); }; }));
  await E.p.goto(URL); await E.p.reload(); await E.p.waitForSelector('.home-head');
  await E.p.goto(URL + '#preparazione/bagagli'); await E.p.waitForTimeout(300);
  check('Dati preesistenti: l\'app si apre e mostra la spunta senza data come fatta', await E.p.locator('[data-act="bag-toggle"][data-id="BP1-1"]').count() === 1 && (await L.idb(E.p, 'kv', 'preparazione_utente')).demo.bagagli['BP1-1'].il === '');
  const esportaE = async n => { await E.p.goto(URL + '#archivio'); const [d] = await Promise.all([E.p.waitForEvent('download'), E.p.click('[data-act="export-backup"]')]); const f = path.join(L.WORK, n); await d.saveAs(f); await E.p.waitForTimeout(200); return f; };
  const fbE = await esportaE('bk-preesistenti.json'), bkE = JSON.parse(fs.readFileSync(fbE, 'utf8'));
  check('Dati preesistenti: nel backup esportato le voci senza data valida sono conservate in una sezione a parte, con la data com\'era', bkE.spese.length === 1 && bkE.voci_senza_data_valida.spese.map(x => x.id).sort().join() === 'vecchia-1,vecchia-2' && bkE.voci_senza_data_valida.spese.find(x => x.id === 'vecchia-2').modificata_il === '2026-11-20T10:00:00'
    && Object.keys(bkE.preparazione_utente.demo.bagagli).join() === 'BP1-2' && bkE.voci_senza_data_valida.preparazione_utente.demo.bagagli['BP1-1'].il === '' && bkE.voci_senza_data_valida.preparazione_utente.demo.compiti.T1.v === 'fatto');
  const F = await telefono(b, T0 + 3 * 3600000, false);
  await F.p.waitForSelector('[data-act="restore-backup"]');
  await L.chooseFile(F.p, '[data-act="restore-backup"]', fbE);
  check('Esportazione e ripristino con dati preesistenti: il backup viene accettato (prima era rifiutato per intero) e l\'app avvisa delle voci senza data', await F.p.locator('[data-act="restore-confirm"][data-arch="1"]').count() === 1 && await F.p.locator('#bk-senza-data').count() === 1 && (await F.p.textContent('#bk-senza-data')).includes('4 voci'));
  await F.p.click('[data-act="restore-confirm"][data-arch="1"]'); await F.p.waitForTimeout(700);
  const spF = await L.idb(F.p, 'spese'), prF = (await L.idb(F.p, 'kv', 'preparazione_utente')).demo;
  check('Ripristino: tutte le voci arrivano sul telefono nuovo, comprese quelle senza data valida, senza date inventate', spF.length === 3 && spF.find(x => x.id === 'vecchia-1').importo_originale === 33 && spF.find(x => x.id === 'vecchia-1').modificata_il === '' && spF.find(x => x.id === 'vecchia-2').modificata_il === '2026-11-20T10:00:00'
    && prF.bagagli['BP1-1'].v === true && prF.bagagli['BP1-1'].il === '' && prF.bagagli['BP1-2'].il === '2026-11-20T09:30:00.000Z' && prF.compiti.T1.v === 'fatto');
  await F.p.goto(URL + '#archivio'); await L.chooseFile(F.p, '[data-act="restore-backup"]', fbE); await F.p.click('[data-act="restore-confirm"][data-arch="0"]'); await F.p.waitForTimeout(500);
  check('Ripristino ripetuto dello stesso backup: nessun duplicato, nulla cambia', canon(await L.idb(F.p, 'spese')) === canon(spF) && JSON.stringify((await L.idb(F.p, 'kv', 'preparazione_utente')).demo) === JSON.stringify(prF));
  const fE1 = await condividi(E.p, false), kE1 = JSON.parse(fs.readFileSync(fE1, 'utf8'));
  t = await testo(E.p);
  check('Pacchetto famiglia da un telefono con date non valide: contiene solo voci con data valida e l\'app dice quante ne ha lasciate fuori', kE1.spese.length === 1 && Object.keys(kE1.preparazione_utente.demo.bagagli).join() === 'BP1-2' && Object.keys(kE1.preparazione_utente.demo.compiti).length === 0 && !('voci_senza_data_valida' in kE1) && t.includes('4 voci non sono state incluse'));
  await F.p.goto(URL + '#famiglia'); await F.p.waitForSelector('.fam-tiles'); await L.chooseFile(F.p, '[data-act="fam-receive"]', fE1);
  check('Quel pacchetto viene accettato da un altro telefono (prima era rifiutato)', (await testo(F.p)).includes('Pacchetto letto') && await F.p.locator('[data-act="fam-confirm"]').count() >= 1);
  await F.p.click('[data-act="fam-cancel"]');
  await E.p.goto(URL + '#preparazione/bagagli'); await E.p.$eval('[data-act="bag-toggle"][data-id="BP1-1"]', e => e.click()); await E.p.waitForTimeout(300);
  const bkE2 = JSON.parse(fs.readFileSync(await esportaE('bk-preesistenti-2.json'), 'utf8'));
  check('Riparazione naturale: modificando di nuovo la voce sul telefono, questa prende una data valida e torna fra i dati normali', bkE2.preparazione_utente.demo.bagagli['BP1-1'].v === false && /Z$/.test(bkE2.preparazione_utente.demo.bagagli['BP1-1'].il) && !bkE2.voci_senza_data_valida.preparazione_utente.demo.bagagli['BP1-1'] && bkE2.voci_senza_data_valida.spese.length === 2);

  // ---- testo ingrandito e tema scuro: niente tagli
  await A.p.goto(URL + '#famiglia'); await A.p.addStyleTag({ content: 'html{font-size:26px !important}' }); await A.p.waitForTimeout(100);
  check('Famiglia: con testo ingrandito nulla esce dallo schermo', await A.p.evaluate(() => [...document.querySelectorAll('#view .fam-tiles button, #view .chip, #view .fam-row')].every(e => { const r = e.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= 0; })));

  check('Nessun errore JavaScript', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})().catch(e => { R.print(); console.error(e); process.exit(1); });
