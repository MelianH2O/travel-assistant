// Sincronizzazione (0.8.0): due e tre "telefoni" (profili separati di Chromium) e un servizio SIMULATO in memoria.
// Nessuna richiesta esce davvero: ogni chiamata al servizio è intercettata. NON sostituisce la prova sugli iPhone con il servizio vero.
// Il servizio simulato applica le stesse regole del database: solo i membri leggono e scrivono, si entra solo con l'invito.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const L = require('./lib.cjs');
const { URL } = L;
const R = L.results(); const check = R.check;
const errs = [];
const T0 = Date.parse('2026-11-20T10:00:00+01:00');
const SERVIZIO = 'https://yrqxkdzmuapthpzfpvmu.supabase.co';

// ---------- servizio simulato ----------
const srv = { utenti: {}, gruppi: {}, membri: {}, pacchetti: {}, archivio: {}, richieste: [], spento: false, anonimi: true, n: 0 };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });
async function servi(route) {
  const req = route.request(); const u = new globalThis.URL(req.url()); const m = req.method();
  if (srv.spento) return route.abort('internetdisconnected');
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const h = req.headers(); let corpo = null; try { corpo = JSON.parse(req.postData() || 'null'); } catch { /* vuoto */ }
  srv.richieste.push({ m, p: u.pathname, corpo: req.postData() || '' });
  if (!h.apikey) return json(route, 401, { message: 'No API key found in request' });
  const nuovaSessione = id => { const t = 'tok-' + (++srv.n); srv.utenti[t] = id; return { access_token: t, refresh_token: 'rin-' + id, expires_in: 3600, user: { id } }; };
  if (u.pathname === '/auth/v1/signup') {
    if (!srv.anonimi) return json(route, 422, { msg: 'Anonymous sign-ins are disabled' });
    return json(route, 200, nuovaSessione(crypto.randomUUID()));
  }
  if (u.pathname === '/auth/v1/token') { const id = String(corpo.refresh_token || '').replace(/^rin-/, ''); return json(route, 200, nuovaSessione(id)); }
  const io = srv.utenti[(h.authorization || '').replace(/^Bearer /, '')];
  if (!io) return json(route, 401, { message: 'JWT expired' });
  const membro = g => (srv.membri[g] || []).includes(io);
  if (u.pathname === '/rest/v1/rpc/crea_gruppo') {
    if (srv.gruppi[corpo.p_gruppo]) return json(route, 409, { message: 'duplicate key value violates unique constraint' });
    srv.gruppi[corpo.p_gruppo] = corpo.p_ingresso_hash; srv.membri[corpo.p_gruppo] = [io]; return json(route, 204);
  }
  if (u.pathname === '/rest/v1/rpc/entra_nel_gruppo') {
    const atteso = srv.gruppi[corpo.p_gruppo];
    if (!atteso || atteso !== crypto.createHash('sha256').update(corpo.p_ingresso).digest('hex')) return json(route, 400, { message: 'invito non valido' });
    if (!membro(corpo.p_gruppo)) srv.membri[corpo.p_gruppo].push(io);
    return json(route, 204);
  }
  const eq = k => (u.searchParams.get(k) || '').replace(/^(eq|neq)\./, '');
  if (u.pathname === '/rest/v1/pacchetti' && m === 'POST') {
    if (!membro(corpo.gruppo_id) || corpo.utente_id !== io) return json(route, 403, { message: 'new row violates row-level security policy' });
    srv.pacchetti[corpo.gruppo_id + '|' + io] = { gruppo_id: corpo.gruppo_id, utente_id: io, versione: corpo.versione, contenuto: corpo.contenuto, aggiornato_il: new Date(Date.now() + (++srv.n)).toISOString() };
    return json(route, 201);
  }
  if (u.pathname === '/rest/v1/pacchetti') {
    const g = eq('gruppo_id'), no = eq('utente_id');
    return json(route, 200, membro(g) ? Object.values(srv.pacchetti).filter(r => r.gruppo_id === g && r.utente_id !== no).map(({ gruppo_id, ...r }) => r) : []);
  }
  if (u.pathname === '/rest/v1/archivio' && m === 'POST') {
    if (!membro(corpo.gruppo_id)) return json(route, 403, { message: 'new row violates row-level security policy' });
    srv.archivio[corpo.gruppo_id] = { versione: corpo.versione, contenuto: corpo.contenuto, pubblicato_da: io, pubblicato_il: new Date().toISOString() };
    return json(route, 201);
  }
  if (u.pathname === '/rest/v1/archivio') { const g = eq('gruppo_id'); return json(route, 200, membro(g) && srv.archivio[g] ? [srv.archivio[g]] : []); }
  return json(route, 404, { message: 'non previsto: ' + u.pathname });
}

async function telefono(b, ora) {
  const c = await b.newContext({ ...L.device(), viewport: { width: 390, height: 844 }, acceptDownloads: true });
  await c.clock.install({ time: new Date(ora) });
  await c.route(SERVIZIO + '/**', servi);
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  return { c, p };
}
const testo = p => p.textContent('#view');
const prep = async p => Object.values(await L.idb(p, 'kv', 'preparazione_utente') || {})[0] || { bagagli: {}, compiti: {} };
const spesa = async (p, importo) => { await p.goto(URL + '#spesa/nuova'); await p.waitForSelector('#f-importo'); await p.fill('#f-importo', importo); await p.click('[data-act="save-spesa"]'); await p.waitForTimeout(400); };
const vive = async p => (await L.idb(p, 'spese')).filter(s => !s.eliminata);
async function aggiornaDaHome(p) {
  await p.goto(URL + '#oggi'); await p.waitForSelector('.home-head');
  await p.click('[data-act="sync-now"]'); await p.waitForFunction(() => /Aggiornato |non riuscito/.test(document.querySelector('#view').textContent) && !document.querySelector('.q-sync.busy'), null, { timeout: 15000 });
  await p.waitForTimeout(200);
}

(async () => {
  const b = await chromium.launch();
  const F = L.fixtures();
  const demo = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/demo/viaggio-demo.json'), 'utf8'));
  const vero = { ...demo, id_viaggio: 'prova-sincronizzazione', viaggio: 'Viaggio di prova', dimostrativo: false };
  const fVero = F.write('sync-viaggio.json', vero);

  // ---- con la demo non si attiva
  const D = await telefono(b, T0);
  await D.p.click('[data-act="load-demo"]'); await D.p.waitForSelector('.home-head');
  await D.p.goto(URL + '#famiglia'); await D.p.waitForSelector('.fam-tiles');
  check('Demo: la sincronizzazione non si può attivare', await D.p.locator('[data-act="sync-on"]').count() === 0 && (await testo(D.p)).includes('Non disponibile con i dati dimostrativi'));
  check('Demo: in Home resta la casella IP o App, niente Aggiorna', await (async () => { await D.p.goto(URL + '#oggi'); await D.p.waitForSelector('.home-head'); return await D.p.locator('.q-sync').count() === 0; })());
  check('Demo: nessuna richiesta al servizio', srv.richieste.length === 0);
  await D.c.close();

  // ---- telefono A: viaggio vero, attiva
  const A = await telefono(b, T0);
  await L.chooseFile(A.p, '[data-act="import-archive"]', fVero); await A.p.waitForTimeout(300);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  await A.p.click('[data-act="fam-who"][data-id="P1"]'); await A.p.waitForTimeout(200);
  await spesa(A.p, '10');
  await A.p.goto(URL + '#preparazione/bagagli'); await A.p.locator('[data-act="bag-toggle"]').first().click(); await A.p.waitForTimeout(200);
  check('Prima dell\'attivazione: nessuna richiesta al servizio', srv.richieste.length === 0);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('[data-act="sync-on"]');
  check('Famiglia: scheda Sincronizzazione non attiva, con il tasto per attivarla', (await testo(A.p)).includes('Non attiva su questo telefono'));

  // servizio che non accetta accessi anonimi: messaggio chiaro, nessuno stato a metà
  srv.anonimi = false;
  await A.p.click('[data-act="sync-on"]'); await A.p.waitForSelector('#sync-esito');
  check('Accesso anonimo disattivato: errore spiegato e sincronizzazione non attiva', (await testo(A.p)).includes('va attivato l\'accesso anonimo') && await A.p.locator('[data-act="sync-on"]').count() === 1 && !(await L.idb(A.p, 'kv', 'sincronizzazione') || {})['prova-sincronizzazione']);
  srv.anonimi = true;

  await A.p.click('[data-act="sync-on"]'); await A.p.waitForSelector('[data-act="sync-invite"]', { timeout: 15000 });
  const stA = (await L.idb(A.p, 'kv', 'sincronizzazione'))['prova-sincronizzazione'];
  const gruppo = stA.gruppo;
  check('Attivazione: gruppo creato, viaggio pubblicato, pacchetto inviato', !!srv.gruppi[gruppo] && srv.archivio[gruppo].versione === 1 && Object.keys(srv.pacchetti).length === 1 && (await testo(A.p)).includes('Sincronizzazione attiva'));
  const tutto = JSON.stringify(srv.richieste.map(r => r.corpo)) + JSON.stringify(srv.archivio) + JSON.stringify(srv.pacchetti);
  check('Riservatezza: al servizio arrivano solo contenuti cifrati', /"contenuto":"v1\./.test(JSON.stringify(srv.pacchetti)) && !tutto.includes('Persona A') && !tutto.includes('Viaggio di prova') && !tutto.includes(stA.chiave) && !tutto.includes('"importo'));
  check('Riservatezza: il codice di ingresso non viene salvato dal servizio, solo la sua impronta', srv.gruppi[gruppo] !== stA.ingresso && /^[0-9a-f]{64}$/.test(srv.gruppi[gruppo]));

  // ---- invito
  const [dl] = await Promise.all([A.p.waitForEvent('download'), A.p.click('[data-act="sync-invite"]')]);
  const fInvito = path.join(L.WORK, 'invito.json'); await dl.saveAs(fInvito);
  const invito = JSON.parse(fs.readFileSync(fInvito, 'utf8'));
  check('Invito: contiene gruppo, chiave e ingresso; nessun dato del viaggio oltre al nome', invito.tipo === 'invito-famiglia' && invito.gruppo === gruppo && invito.chiave === stA.chiave && !JSON.stringify(invito).includes('Persona') && !('spese' in invito));

  // ---- telefono B: app vuota, entra con l'invito e riceve il viaggio
  const B = await telefono(b, T0 + 5 * 60000);
  await L.chooseFile(B.p, '[data-act="fam-receive"]', fInvito);
  await B.p.waitForSelector('.fam-tiles', { timeout: 15000 });
  const archB = await L.idb(B.p, 'kv', 'archivio');
  check('Telefono vuoto + invito: il viaggio arriva dal servizio', archB && archB.id_viaggio === 'prova-sincronizzazione' && archB.viaggio === 'Viaggio di prova' && archB.giorni.length === demo.giorni.length);
  check('Telefono vuoto + invito: arrivano anche spesa e spunta di A', (await vive(B.p)).length === 1 && Object.keys((await prep(B.p)).bagagli).length === 1 && (await testo(B.p)).includes('Sincronizzazione attiva su questo telefono'));
  await B.p.click('[data-act="fam-who"][data-id="P2"]'); await B.p.waitForTimeout(200);

  // ---- B lavora e aggiorna dalla Home; A riceve con un tocco
  await spesa(B.p, '25');
  await B.p.goto(URL + '#preparazione/bagagli/P2'); await B.p.locator('[data-act="bag-toggle"]').first().click(); await B.p.waitForTimeout(200);
  await B.p.goto(URL + '#oggi'); await B.p.waitForSelector('.home-head');
  check('Home con sincronizzazione: tasto Aggiorna al posto di IP, con le modifiche da inviare', await B.p.locator('.quick4 .q-sync').count() === 1 && await B.p.locator('.quick4 .q-ip').count() === 0 && await B.p.locator('.quick4 a').count() === 4 && /2 modifiche da inviare/.test(await B.p.textContent('#sync-line')));
  await aggiornaDaHome(B.p);
  check('B aggiorna: riga "Aggiornato adesso", niente più modifiche da inviare', /Aggiornato adesso/.test(await B.p.textContent('#sync-line')) && !/da inviare/.test(await B.p.textContent('#sync-line')));
  await aggiornaDaHome(A.p);
  const speseA = await vive(A.p);
  check('A aggiorna con un tocco: riceve la spesa e la spunta di B', speseA.length === 2 && speseA.some(s => s.registrata_da === 'P2') && Object.keys((await prep(A.p)).bagagli).length === 2);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  check('A: nella Famiglia compare il telefono di B', /Persona B[\s\S]*Ultimo pacchetto ricevuto direttamente/.test(await testo(A.p)));
  await A.p.click('[data-act="sync-now"]'); await A.p.waitForFunction(() => /Nessuna novità dagli altri telefoni/.test(document.querySelector('#view').textContent), null, { timeout: 15000 });
  check('Secondo Aggiorna senza novità: lo dice, e i dati non cambiano', (await vive(A.p)).length === 2);

  // ---- eliminazione: si propaga, e non ritorna
  const idB = speseA.find(s => s.registrata_da === 'P2').id;
  await A.p.clock.runFor(10 * 60000); // l'orologio di B è 5 minuti avanti: l'eliminazione deve essere successiva alla spesa di B
  await A.p.goto(URL + '#soldi/spese'); await A.p.click(`#view a.row[href*="${idB}"]`); await A.p.waitForSelector('[data-act="delete-spesa"]');
  await A.p.click('[data-act="delete-spesa"]'); await A.p.click('[data-act="delete-spesa"]'); await A.p.waitForTimeout(400);
  await aggiornaDaHome(A.p);
  await B.p.clock.runFor(120000);
  await aggiornaDaHome(B.p);
  check('Eliminazione su A: dopo Aggiorna sparisce anche da B', (await vive(B.p)).length === 1 && (await L.idb(B.p, 'spese')).some(s => s.id === idB && s.eliminata));

  // ---- senza rete: errore chiaro, dati intatti, l'app continua a funzionare
  srv.spento = true;
  await spesa(B.p, '7');
  await aggiornaDaHome(B.p);
  check('Senza rete: messaggio chiaro, dati intatti, modifica ancora da inviare', (await testo(B.p)).includes('Servizio non raggiungibile') && (await vive(B.p)).length === 2 && /1 modifica da inviare/.test(await B.p.textContent('#sync-line')));
  srv.spento = false;
  await aggiornaDaHome(B.p); await A.p.clock.runFor(180000); await aggiornaDaHome(A.p);
  check('Tornata la rete: la spesa fatta offline arriva ad A', (await vive(A.p)).length === 2 && (await vive(A.p)).some(s => Number(s.importo_originale) === 7));

  // ---- aggiornamento del viaggio: A importa e pubblica, B lo riceve con un tasto
  const fNuovo = F.write('sync-viaggio-2.json', { ...vero, viaggio: 'Viaggio di prova, seconda versione', aggiornato_il: '2026-11-20T12:00:00+01:00' });
  await A.p.goto(URL + '#archivio'); await A.p.waitForSelector('[data-act="import-archive"]');
  await L.chooseFile(A.p, '[data-act="import-archive"]', fNuovo); await A.p.waitForTimeout(300);
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('[data-act="sync-publish"]');
  await A.p.click('[data-act="sync-publish"]'); await A.p.waitForFunction(() => /Viaggio pubblicato/.test(document.querySelector('#view').textContent), null, { timeout: 15000 });
  check('A pubblica il viaggio: versione 2 sul servizio, sempre cifrata', srv.archivio[gruppo].versione === 2 && !srv.archivio[gruppo].contenuto.includes('seconda versione'));
  await aggiornaDaHome(A.p);
  check('Chi ha pubblicato non vede l\'avviso di viaggio aggiornato', await A.p.locator('#sync-arch').count() === 0);
  await aggiornaDaHome(B.p);
  check('B: dopo Aggiorna compare "Viaggio aggiornato da un altro telefono"', await B.p.locator('#sync-arch').count() === 1 && (await L.idb(B.p, 'kv', 'archivio')).viaggio === 'Viaggio di prova');
  const prima = { spese: (await vive(B.p)).length, bag: Object.keys((await prep(B.p)).bagagli).length };
  await B.p.click('[data-act="sync-archive"]'); await B.p.waitForFunction(() => !document.querySelector('#sync-arch'), null, { timeout: 15000 });
  check('B: un tasto e il viaggio è aggiornato; spese e spunte restano', (await L.idb(B.p, 'kv', 'archivio')).viaggio === 'Viaggio di prova, seconda versione' && (await vive(B.p)).length === prima.spese && Object.keys((await prep(B.p)).bagagli).length === prima.bag);
  await aggiornaDaHome(B.p);
  check('B: l\'avviso non ritorna dopo aver aggiornato', await B.p.locator('#sync-arch').count() === 0);

  // ---- inviti sbagliati
  const C = await telefono(b, T0 + 10 * 60000);
  await L.chooseFile(C.p, '[data-act="fam-receive"]', F.write('invito-falso.json', { ...invito, ingresso: 'a'.repeat(64) }));
  await C.p.waitForFunction(() => /Invito non applicato/.test(document.querySelector('#view').textContent), null, { timeout: 15000 });
  check('Invito con codice di ingresso sbagliato: rifiutato, nessun viaggio installato', (await testo(C.p)).includes('Invito non valido') && !(await L.idb(C.p, 'kv', 'archivio')) && !Object.keys(await L.idb(C.p, 'kv', 'sincronizzazione') || {}).length);
  await L.chooseFile(C.p, '[data-act="fam-receive"]', F.write('invito-chiave.json', { ...invito, chiave: Buffer.alloc(32, 7).toString('base64') }));
  await C.p.waitForFunction(() => /non decifrabile/.test(document.querySelector('#view').textContent), null, { timeout: 15000 });
  check('Invito con chiave sbagliata: il viaggio non si decifra e non viene installato', !(await L.idb(C.p, 'kv', 'archivio')));
  await L.chooseFile(C.p, '[data-act="fam-receive"]', F.write('invito-rotto.json', { tipo: 'invito-famiglia', app: 'travel-assistant', versione_invito: 1, id_viaggio: 'x', gruppo: 'non-un-uuid', chiave: 'abc', ingresso: 'zz' }));
  await C.p.waitForTimeout(400);
  check('Invito malformato: rifiutato senza chiamare il servizio', /gruppo valido/.test(await testo(C.p)) && /chiave di cifratura valida/.test(await testo(C.p)));
  // terzo telefono con l'invito giusto
  await L.chooseFile(C.p, '[data-act="fam-receive"]', fInvito); await C.p.waitForSelector('.fam-tiles', { timeout: 15000 });
  check('Terzo telefono: riceve viaggio aggiornato e dati di A e B in un colpo', (await L.idb(C.p, 'kv', 'archivio')).viaggio === 'Viaggio di prova, seconda versione' && (await vive(C.p)).length === 2 && Object.keys((await prep(C.p)).bagagli).length === 2 && srv.membri[gruppo].length === 4, JSON.stringify({ v: (await L.idb(C.p, 'kv', 'archivio')).viaggio, s: (await vive(C.p)).length, b: Object.keys((await prep(C.p)).bagagli).length, m: srv.membri[gruppo].length }));
  // invito di un altro viaggio su un telefono che ne ha già uno
  await L.chooseFile(C.p, '[data-act="fam-receive"]', F.write('invito-altro.json', { ...invito, id_viaggio: 'altro-viaggio' }));
  await C.p.waitForTimeout(400);
  check('Invito di un altro viaggio: rifiutato', (await testo(C.p)).includes('riguarda un altro viaggio'));

  // ---- lo stato della sincronizzazione non esce dal telefono
  await A.p.goto(URL + '#archivio'); await A.p.waitForSelector('[data-act="export-backup"]');
  const [dlB] = await Promise.all([A.p.waitForEvent('download'), A.p.click('[data-act="export-backup"]')]);
  const fBackup = path.join(L.WORK, 'sync-backup.json'); await dlB.saveAs(fBackup);
  const backup = fs.readFileSync(fBackup, 'utf8');
  check('Backup: non contiene chiave, invito né sessione', !backup.includes(stA.chiave) && !backup.includes(stA.ingresso) && !backup.includes('tok-') && !backup.includes(gruppo) && !/"sessione"|"ingresso"/.test(backup));
  await A.p.goto(URL + '#famiglia'); await A.p.waitForSelector('.fam-tiles');
  const [dlF] = await Promise.all([A.p.waitForEvent('download'), A.p.click('[data-act="fam-share"]')]);
  const fFam = path.join(L.WORK, 'sync-famiglia.json'); await dlF.saveAs(fFam);
  check('Scambio manuale: funziona ancora e il file non contiene la chiave', JSON.parse(fs.readFileSync(fFam, 'utf8')).tipo === 'famiglia' && !fs.readFileSync(fFam, 'utf8').includes(stA.chiave));

  // ---- sessione scaduta: si rinnova da sola
  const nPrima = Object.keys(srv.utenti).length; for (const k of Object.keys(srv.utenti)) delete srv.utenti[k];
  await A.p.clock.runFor(60000); await aggiornaDaHome(A.p);
  check('Sessione scaduta: rinnovo automatico, stessa identità, aggiornamento riuscito', /Aggiornato adesso/.test(await A.p.textContent('#sync-line')) && srv.membri[gruppo].length === 4 && nPrima > 0);

  // ---- riapertura: lo stato resta
  await B.p.reload(); await B.p.waitForSelector('.home-head');
  check('Dopo la riapertura: il tasto Aggiorna e l\'ultimo aggiornamento restano', await B.p.locator('.q-sync').count() === 1 && /Aggiornato /.test(await B.p.textContent('#sync-line')));

  check('Nessun errore JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  process.exit(R.print() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
