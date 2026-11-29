// Test del modello senza browser: validazione e scelta dell'attività. Uso: node tests/modello.mjs
import * as M from '../docs/js/model.js';
import fs from 'fs';
const out = []; const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`);
const demo = () => JSON.parse(fs.readFileSync(new URL('../docs/demo/viaggio-demo.json', import.meta.url)));
const valida = raw => { try { return M.validateArchive(raw); } catch (e) { return { ok: false, eccezione: e.message, errori: [] }; } };

// 1. "attivita" e "collegamenti" malformati: errore chiaro, mai un'eccezione
for (const [nome, val] of [['oggetto', { a: 1 }], ['stringa', 'abc'], ['numero', 42], ['booleano', true]]) {
  for (const k of ['attivita', 'collegamenti']) {
    const r = demo(); r[k] = val; const v = valida(r);
    check(`${k} = ${nome}: rifiutato senza eccezioni`, !v.ok && !v.eccezione && v.errori.some(e => e.includes(`"${k}" deve essere un elenco`)), v.eccezione || v.errori[0]);
  }
}
{ const r = demo(); r.attivita = [null, 'x', 5, ...r.attivita]; const v = valida(r);
  check('attivita con elementi null/stringa/numero: rifiutato senza eccezioni', !v.ok && !v.eccezione && v.errori.filter(e => e.includes('non è un oggetto')).length === 3); }
{ const r = demo(); r.attivita = null; const v = valida(r); check('attivita = null: trattato come assente', v.ok && v.archivio.attivita.length === 0); }
{ const r = demo(); r.attivita[0].ora_inizio = { x: 1 }; r.attivita[1].titolo = ['a']; const v = valida(r);
  check('campi attività non testuali: rifiutati senza eccezioni', !v.ok && !v.eccezione); }

// helper: archivio con attività su misura per il 2026-11-28
const conAttivita = (lista, extra = {}) => {
  const r = demo(); r.attivita = r.attivita.filter(a => a.data !== '2026-11-28');
  lista.forEach((a, i) => r.attivita.push({ attivita_id: 'T' + i, data: '2026-11-28', titolo: a.t, ora_inizio: a.da || '', ora_fine: a.a || '', fascia: a.f || '', ordine: a.o ?? '', tipo: 'altro' }));
  Object.assign(r, extra);
  const v = M.validateArchive(r); if (!v.ok) throw new Error(v.errori.join(' ')); return v.archivio;
};
const stato = (arch, ora, data = '2026-11-28') => M.nextActivity(arch, data, ora);

// 2. Fallback per giornata: giorni con solo testo non diventano "giornata libera"
{ const r = demo(); r.attivita = r.attivita.filter(a => a.data !== '2026-12-01'); const a = M.validateArchive(r).archivio;
  const n = stato(a, '10:00', '2026-12-01');
  check('Giornata senza attività ma con programma testuale: mostra il testo', n.stato === 'testo', n.stato);
  const n2 = stato(a, '10:00', '2026-12-05');
  check('Giornata senza attività e senza testo: giornata libera', n2.stato === 'libera', n2.stato); }

// 3. Ordine editoriale diverso da quello cronologico
{ const a = conAttivita([{ t: 'Cena', da: '19:30', o: 1 }, { t: 'Museo', da: '10:00', a: '12:00', o: 2 }, { t: 'Pranzo', da: '12:30', o: 3 }]);
  check('Programma: ordine editoriale rispettato', M.activitiesForDay(a, '2026-11-28').map(x => x.titolo).join(',') === 'Cena,Museo,Pranzo');
  let n = stato(a, '08:00'); check('Ordine editoriale ≠ orari: la prossima è la più vicina nel tempo (Museo)', n.stato === 'prossima' && n.attivita.titolo === 'Museo' && n.seguente.titolo === 'Pranzo', `${n.stato} ${n.attivita?.titolo} ${n.seguente?.titolo}`);
  n = stato(a, '13:00'); check('Senza ora di fine: dura fino alla successiva in ordine di tempo (Pranzo in corso alle 13)', n.stato === 'adesso' && n.attivita.titolo === 'Pranzo', `${n.stato} ${n.attivita?.titolo}`);
  n = stato(a, '20:00'); check('Ultima senza fine: "ultimo impegno", non "in corso"', n.stato === 'ultimo' && n.attivita.titolo === 'Cena', n.stato); }

// 4. Attività senza orario insieme a quelle con orario
{ const a = conAttivita([{ t: 'Visita', da: '09:00', a: '11:00' }, { t: 'Comprare tè' }]);
  let n = stato(a, '10:00'); check('Con attività senza orario: quella con orario resta "adesso"', n.stato === 'adesso' && n.senzaTempo.length === 1);
  n = stato(a, '12:00'); check('Finite quelle con orario ma ne resta una senza orario: non dice "nessun altro impegno"', n.stato === 'senza-orario' && n.attivita[0].titolo === 'Comprare tè', n.stato); }
{ const a = conAttivita([{ t: 'A' }, { t: 'B' }]);
  check('Solo attività senza orario: elenco, senza fingere quale sia in corso', stato(a, '10:00').stato === 'elenco'); }

// 5. Intervalli sovrapposti e convenzionali
{ const a = conAttivita([{ t: 'Mattina libera', f: 'mattina' }, { t: 'Tempio', da: '09:30', a: '11:00' }, { t: 'Spiaggia', f: 'giornata' }]);
  let n = stato(a, '10:00'); check('Sovrapposizione: vince l\'attività più precisa iniziata più di recente (Tempio)', n.stato === 'adesso' && n.attivita.titolo === 'Tempio', n.attivita?.titolo);
  n = stato(a, '11:30'); check('Finita la puntuale, torna la fascia (Mattina libera)', n.stato === 'adesso' && n.attivita.titolo === 'Mattina libera', n.attivita?.titolo);
  n = stato(a, '15:00'); check('"Giornata" vale quando non c\'è altro (Spiaggia)', n.stato === 'adesso' && n.attivita.titolo === 'Spiaggia', n.attivita?.titolo); }
{ const a = conAttivita([{ t: 'Pranzo', f: 'pranzo' }, { t: 'Pomeriggio', f: 'pomeriggio' }]);
  check('Fasce contigue: alle 14:30 è già pomeriggio', stato(a, '14:30').attivita.titolo === 'Pomeriggio');
  check('Fasce contigue: alle 14:29 è ancora pranzo', stato(a, '14:29').attivita.titolo === 'Pranzo'); }
{ const a = conAttivita([{ t: 'Treno notte', da: '22:00', a: '06:30' }]);
  check('Fine prima dell\'inizio (attraversa la mezzanotte): in corso alle 23:30', stato(a, '23:30').stato === 'adesso'); }
{ const a = conAttivita([{ t: 'Passeggiata', f: 'sera' }]);
  check('Dopo l\'ultima fascia: nessun altro impegno', stato(a, '23:30').stato === 'nessun-altro'); }

// 6. Compatibilità dichiarata
check('Schemi accettati: 1.0, 1.1 e 1.2 (non 1.3)', M.SCHEMA_SUPPORTATI.join(',') === '1.0,1.1,1.2');
{ const r = demo(); r.versione = '1.3'; check('Archivio 1.3 rifiutato con messaggio chiaro', !M.validateArchive(r).ok); }

// 5. Schema 1.2: partenza, partecipanti, bagagli, cose da fare, scadenze
{ const v = valida(demo()); check('Demo 1.2 valida, senza avvisi', v.ok && v.avvisi.length === 0 && v.archivio.versione === '1.2', v.errori.join(' ')); }
{ const v = valida(JSON.parse(fs.readFileSync(new URL('../docs/demo/test-schema-1-0.json', import.meta.url))));
  check('Archivio 1.0 ancora valido, senza preparazione', v.ok && !M.hasPreparation(v.archivio) && v.archivio.partenza === null); }
for (const k of ['partecipanti', 'bagagli', 'preparazione', 'scadenze']) {
  const r = demo(); r[k] = { x: 1 }; const v = valida(r);
  check(`${k} non elenco: rifiutato senza eccezioni`, !v.ok && !v.eccezione && v.errori.some(e => e.includes(`"${k}" deve essere un elenco`)));
}
{ const r = demo(); r.partecipanti.push({ partecipante_id: 'COMUNE', nome: 'X' }); check('COMUNE riservato', !valida(r).ok); }
{ const r = demo(); r.bagagli[0].partecipante_id = 'P9'; check('Bagaglio di partecipante inesistente: rifiutato', !valida(r).ok); }
{ const r = demo(); r.bagagli[1].voce_id = r.bagagli[0].voce_id; check('Voce bagaglio duplicata: rifiutata', !valida(r).ok); }
{ const r = demo(); r.preparazione[0].stato_iniziale = 'forse'; check('Stato compito non valido: rifiutato', !valida(r).ok); }
{ const r = demo(); r.scadenze[0].fonte = ''; const v = valida(r); check('Scadenza senza fonte: rifiutata', !v.ok && v.errori.some(e => e.includes('fonte'))); }
{ const r = demo(); r.scadenze[0].stato_verifica = 'ok'; check('Scadenza con stato_verifica non ammesso: rifiutata', !valida(r).ok); }
{ const r = demo(); r.scadenze[0].fuso = 'Marte/Base'; check('Scadenza con fuso non valido: rifiutata', !valida(r).ok); }
{ const r = demo(); r.partenza_data_ora = '2026-11-26 03:30'; check('partenza_data_ora malformata: rifiutata', !valida(r).ok); }
{ const r = demo(); r.partenza_fuso = ''; check('partenza senza fuso: rifiutata', !valida(r).ok); }
{ const v = valida(demo()); check('Scadenza senza fuso: prende il fuso del viaggio', v.archivio.scadenze.find(x => x.scadenza_id === 'S4').fuso === 'Asia/Shanghai'); }

// 6. Inizio del viaggio: istante reale con data, ora e fuso della partenza
check('zonedToEpoch: Roma in inverno (UTC+1)', new Date(M.zonedToEpoch('2026-12-22', '10:30', 'Europe/Rome')).toISOString() === '2026-12-22T09:30:00.000Z');
check('zonedToEpoch: Roma il giorno del cambio d\'ora (UTC+2 dopo le 3)', new Date(M.zonedToEpoch('2026-03-29', '03:30', 'Europe/Rome')).toISOString() === '2026-03-29T01:30:00.000Z');
check('zonedToEpoch: Shanghai (UTC+8)', new Date(M.zonedToEpoch('2026-11-28', '10:00', 'Asia/Shanghai')).toISOString() === '2026-11-28T02:00:00.000Z');
{ const a = valida(demo()).archivio, st = M.tripStart(a);
  check('tripStart: usa partenza_data_ora + partenza_fuso', st.fonte === 'partenza' && new Date(st.ms).toISOString() === '2026-11-26T02:30:00.000Z');
  const r = demo(); delete r.partenza_data_ora; delete r.partenza_fuso; const b = valida(r).archivio;
  check('tripStart senza partenza: primo volo con orario nel fuso del viaggio', M.tripStart(b).fonte === 'attivita' && new Date(M.tripStart(b).ms).toISOString() === '2026-11-26T02:30:00.000Z');
  const r2 = demo(); delete r2.partenza_data_ora; delete r2.partenza_fuso; r2.attivita = []; const c = valida(r2).archivio;
  check('tripStart senza voli: mezzanotte del primo giorno nel fuso del viaggio', M.tripStart(c).fonte === 'primo-giorno' && new Date(M.tripStart(c).ms).toISOString() === '2026-11-25T16:00:00.000Z');
  const realNow = Date.now;
  Date.now = () => Date.parse('2026-11-26T02:29:00Z'); const prima = M.tripStarted(a);
  Date.now = () => Date.parse('2026-11-26T02:30:00Z'); const dopo = M.tripStarted(a);
  Date.now = realNow;
  check('tripStarted cambia all\'istante della partenza, non al cambio di data', prima === false && dopo === true);
}

// 7. Spunte e stati: dati utente, normalizzati e uniti per data di modifica
{ const e = []; const n = M.normalizePrepUser({ demo: { bagagli: { 'BP1-1': { v: true, il: '2026-11-20T10:00:00Z' }, bad: { v: 'x' } }, compiti: { T1: { v: 'fatto', il: '2026-11-20T10:00:00Z' }, T2: { v: 'boh' } } } }, e);
  check('normalizePrepUser: tiene le voci valide e segnala le altre', n.demo.bagagli['BP1-1'].v === true && !n.demo.bagagli.bad && n.demo.compiti.T1.v === 'fatto' && !n.demo.compiti.T2 && e.length === 2); }
{ const cur = { demo: { bagagli: { a: { v: true, il: '2026-11-20T10:00:00Z' }, b: { v: false, il: '2026-11-21T10:00:00Z' } }, compiti: {} } };
  const inc = { demo: { bagagli: { a: { v: false, il: '2026-11-19T10:00:00Z' }, b: { v: true, il: '2026-11-22T10:00:00Z' }, c: { v: true, il: '2026-11-22T10:00:00Z' } }, compiti: { T1: { v: 'fatto', il: '2026-11-22T10:00:00Z' } } } };
  const m = M.mergePrepUser(cur, inc);
  check('mergePrepUser: vince la modifica più recente, nessuna voce persa', m.demo.bagagli.a.v === true && m.demo.bagagli.b.v === true && m.demo.bagagli.c.v === true && m.demo.compiti.T1.v === 'fatto'); }
{ const v = M.validateBackup({ tipo: 'backup', app: 'travel-assistant', versione_backup: 1, spese: [] });
  check('Backup senza preparazione (versioni precedenti): accettato', v.ok && Object.keys(v.preparazione_utente).length === 0); }

// 8. Cambi online: ultimo tasso valido per singola valuta, backup, precedenze
{ const T = (v, data, il = data + 'T10:00:00.000Z') => ({ v, data, fonte: 'ExchangeRate-API (online)', scaricato_il: il });
  const cur = { controllato_il: '2026-11-28T10:00:00.000Z', tassi: { CNY: T(8.1, '2026-11-28'), HKD: T(9.0, '2026-11-28'), MOP: T(9.3, '2026-11-27') } };
  let m = M.mergeOnlineRates(cur, { controllato_il: '2026-11-29T10:00:00.000Z', tassi: { CNY: T(8.2, '2026-11-29') } });
  check('Cambi online: risposta parziale aggiorna solo la sua valuta, le altre restano', m.tassi.CNY.v === 8.2 && m.tassi.HKD.v === 9.0 && m.tassi.MOP.v === 9.3 && m.tassi.MOP.data === '2026-11-27');
  m = M.mergeOnlineRates(cur, { tassi: { CNY: T(7.0, '2026-11-20'), HKD: T(9.9, '2026-11-29') } });
  check('Cambi online: un tasso più vecchio non sovrascrive quello più recente', m.tassi.CNY.v === 8.1 && m.tassi.HKD.v === 9.9);
  m = M.mergeOnlineRates(cur, { tassi: {} });
  check('Cambi online: risposta vuota non cancella nulla', Object.keys(m.tassi).length === 3 && m.controllato_il === cur.controllato_il);
  check('Cambi online: ogni valuta conserva data e fonte proprie', m.tassi.MOP.data === '2026-11-27' && m.tassi.CNY.data === '2026-11-28' && /ExchangeRate/.test(m.tassi.CNY.fonte));
  check('parseOnlineRates: scarta base diversa da EUR, valori non numerici e risposte senza data', M.parseOnlineRates({ result: 'success', base_code: 'USD', time_last_update_unix: 1795e6, rates: { CNY: 8 } }, ['CNY']) === null && M.parseOnlineRates({ result: 'success', base_code: 'EUR', time_last_update_unix: 1795e6, rates: { CNY: 'x' } }, ['CNY']) === null && M.parseOnlineRates({ result: 'success', base_code: 'EUR', rates: { CNY: 8 } }, ['CNY']) === null);
  const par = M.parseOnlineRates({ result: 'success', base_code: 'EUR', time_last_update_unix: 1795e6, rates: { CNY: 8.2, HKD: -1, MOP: null } }, ['CNY', 'HKD', 'MOP']);
  check('parseOnlineRates: in una risposta mista tiene solo le valute valide', par && Object.keys(par.tassi).join() === 'CNY');
  const e = []; const n = M.normalizeOnlineRates({ controllato_il: 'x', tassi: { CNY: T(8.1, '2026-11-28'), HKD: { v: 'nove', data: '2026-11-28' }, EUR: T(1, '2026-11-28'), mop: T(9, '2026-11-28'), USD: T(1.1, '2026-13-40') } }, e);
  check('normalizeOnlineRates: tiene le valute valide e segnala le altre', Object.keys(n.tassi).join() === 'CNY' && e.length === 4 && n.controllato_il === '');
  const vecchia = M.normalizeOnlineRates({ data: '2026-11-28', fonte: 'F', scaricato_il: '2026-11-28T10:00:00.000Z', tassi: { CNY: 8.1 } });
  check('normalizeOnlineRates: legge anche la forma provvisoria con numeri semplici', vecchia.tassi.CNY.v === 8.1 && vecchia.tassi.CNY.data === '2026-11-28');
  const vb = M.validateBackup({ tipo: 'backup', app: 'travel-assistant', versione_backup: 1, spese: [], cambi_online: cur });
  check('Backup con tassi online: accettato e normalizzato', vb.ok && vb.cambi_online.tassi.MOP.v === 9.3);
  check('Backup con tassi online malformati: rifiutato', !M.validateBackup({ tipo: 'backup', app: 'travel-assistant', versione_backup: 1, spese: [], cambi_online: { tassi: { CNY: { v: -3, data: '2026-11-28' } } } }).ok);
  // precedenze
  const a = valida(demo()).archivio; // tassi archivio datati 2026-11-25
  const on = { tassi: { CNY: T(8.1, '2026-11-28'), HKD: T(9.0, '2026-11-20') } };
  let r = M.rateMap(a, {}, on);
  check('Precedenza: online più recente dell\'archivio viene usato, con data e fonte', r.CNY.unita_per_1_eur === 8.1 && r.CNY.online === true && r.CNY.data_online === '2026-11-28');
  check('Precedenza: online più vecchio dell\'archivio NON viene usato', r.HKD.online !== true && r.HKD.unita_per_1_eur === a.cambi.find(c => c.valuta === 'HKD').unita_per_1_eur);
  check('Precedenza: valuta senza tasso online resta sull\'archivio', r.MOP.online !== true);
  r = M.rateMap(a, { CNY: { unita_per_1_eur: 7.5, data: '2026-11-26' } }, on);
  check('Precedenza: il manuale vince sull\'online anche se l\'online è più recente', r.CNY.unita_per_1_eur === 7.5 && r.CNY.manuale === true && r.CNY.online === false && r.CNY.onlineNonUsato.v === 8.1);
  r = M.rateMap(a, { CNY: { unita_per_1_eur: 7.5, data: '2026-11-24' } }, on);
  check('Precedenza: un manuale più vecchio dell\'archivio cede (regola invariata), e si usa l\'online', r.CNY.manuale !== true && r.CNY.manualeSuperato === true && r.CNY.unita_per_1_eur === 8.1);
  r = M.rateMap(a, { CNY: { unita_per_1_eur: 7.5, data: '2026-11-24' } }, null);
  check('Precedenza: senza online il comportamento della 0.5 è invariato', r.CNY.manuale !== true && r.CNY.manualeSuperato === true && r.CNY.unita_per_1_eur === a.cambi.find(c => c.valuta === 'CNY').unita_per_1_eur);
}

// 9. Famiglia (0.7.0): pacchetto, orologi, stato dei telefoni
{
  const a = M.validateArchive(demo()).archivio, trip = a.id_viaggio;
  check('Archivio già validato: rivalidarlo non perde la partenza (backup e pacchetti)', JSON.stringify(M.validateArchive(JSON.parse(JSON.stringify(a))).archivio) === JSON.stringify(a) && !!a.partenza);
  const sp = (id, il, extra = {}) => ({ id, id_viaggio: trip, data_locale: '2026-11-20', ora_locale: '10:00', valuta: 'EUR', importo_originale: 5, unita_per_1_eur: 1, importo_eur_stimato: 5, modificata_il: il, creata_il: il, eliminata: false, ...extra });
  const T = '2026-11-20T10:00:00.000Z', piu = m => new Date(Date.parse(T) + m * 60000).toISOString();
  const imp = { device_id: 'dev-a', partecipante_id: 'P1', dispositivo: 'Telefono A', cambi_manuali: { [trip]: { CNY: { unita_per_1_eur: 7, data: '2026-11-20' } } }, data_simulata: '2026-11-20' };
  const pk = (over = {}) => JSON.parse(JSON.stringify({ ...M.buildFamilyPackage({ arch: a, spese: [sp('s1', T, { registrata_da: 'P1' }), sp('altro', T, { id_viaggio: 'altro' })], prep: { [trip]: { bagagli: { 'BP1-1': { v: true, il: T, da: 'P1' } }, compiti: {} }, altro: { bagagli: {}, compiti: {} } }, settings: imp, famiglia: {}, ora: T, versioneApp: 't', conArchivio: false }), ...over }));
  const p = pk();
  check('Pacchetto: solo le spese e le spunte del viaggio corrente, niente impostazioni', p.spese.length === 1 && Object.keys(p.preparazione_utente).join() === trip && !JSON.stringify(p).includes('cambi_manuali') && !JSON.stringify(p).includes('data_simulata') && !('archivio' in p));
  const ok = M.validateFamilyPackage(p, { idViaggio: trip, ora: piu(1), deviceId: 'dev-b' });
  check('Pacchetto valido: accettato, con mittente e campo "chi" conservati', ok.ok && ok.mittente.partecipante_id === 'P1' && ok.spese[0].registrata_da === 'P1' && ok.preparazione_utente[trip].bagagli['BP1-1'].da === 'P1');
  check('Orologio: 9 minuti avanti tollerati, 11 minuti rifiutati', M.validateFamilyPackage(pk({ creato_il: piu(9) }), { idViaggio: trip, ora: T }).ok && !M.validateFamilyPackage(pk({ creato_il: piu(11) }), { idViaggio: trip, ora: T }).ok);
  const fut = pk(); fut.preparazione_utente[trip].bagagli['BP1-1'].il = piu(180);
  const vf = M.validateFamilyPackage(fut, { idViaggio: trip, ora: T });
  check('Orologio: anche una sola spunta con data nel futuro blocca il pacchetto, con spiegazione', !vf.ok && vf.errori.some(e => e.includes('3 ore') && e.includes('data e ora automatiche')));
  check('Pacchetto vecchio (orologio indietro o file vecchio): accettato, non può vincere su modifiche più recenti', M.validateFamilyPackage(pk({ creato_il: piu(-5000) }), { idViaggio: trip, ora: T }).ok);
  check('Senza viaggio sul telefono: serve l\'archivio nel pacchetto', !M.validateFamilyPackage(p, { idViaggio: '', ora: T }).ok && M.validateFamilyPackage(pk({ archivio: a }), { idViaggio: '', ora: T }).ok);
  check('Archivio di un altro viaggio dentro il pacchetto: rifiutato', !M.validateFamilyPackage(pk({ archivio: { ...a, id_viaggio: 'altro' } }), { idViaggio: trip, ora: T }).ok);
  check('Spesa di un altro viaggio dentro il pacchetto: rifiutata', !M.validateFamilyPackage(pk({ spese: [sp('x', T, { id_viaggio: 'altro' })] }), { idViaggio: trip, ora: T }).ok);
  check('Campo "da" non valido: scartato senza far entrare testo arbitrario', (() => { const q = pk(); q.preparazione_utente[trip].bagagli['BP1-1'].da = '<b>x</b>'; const v = M.validateFamilyPackage(q, { idViaggio: trip, ora: T }); return v.ok && v.preparazione_utente[trip].bagagli['BP1-1'].da === undefined; })());
  const d = M.familyDiff([sp('s1', piu(-10)), sp('s2', T)], { [trip]: { bagagli: {}, compiti: {} } }, M.validateFamilyPackage(pk({ spese: [sp('s1', T), sp('s2', piu(-1), { eliminata: true }), sp('s3', T)] }), { idViaggio: trip, ora: piu(1) }));
  check('Anteprima: conta nuove e modificate, ignora ciò che è più vecchio (aggiornamento obsoleto)', d.speseNuove === 1 && d.speseAggiornate === 1 && d.speseEliminate === 0 && d.spunte === 1);
  let st = M.familyAfterReceive({}, ok, piu(1), 'dev-b');
  check('Stato Famiglia: ricorda telefono, partecipante e momento', st[trip].dispositivi['dev-a'].creato_il === T && st[trip].dispositivi['dev-a'].ricevuto_il === piu(1) && st[trip].dispositivi['dev-a'].partecipante_id === 'P1');
  st = M.familyAfterReceive(st, M.validateFamilyPackage(pk({ creato_il: piu(-30) }), { idViaggio: trip, ora: piu(2) }), piu(2), 'dev-b');
  check('Stato Famiglia: un pacchetto più vecchio non porta indietro "ultimo aggiornamento"', st[trip].dispositivi['dev-a'].creato_il === T);
  const terzo = M.validateFamilyPackage(pk({ mittente: { device_id: 'dev-c', partecipante_id: 'P3', dispositivo: 'C' }, visti: { 'dev-a': { partecipante_id: 'P1', dispositivo: 'Telefono A', creato_il: piu(3) }, 'dev-b': { partecipante_id: 'P2', dispositivo: 'B', creato_il: T } }, creato_il: piu(4) }), { idViaggio: trip, ora: piu(5), deviceId: 'dev-b' });
  st = M.familyAfterReceive(st, terzo, piu(5), 'dev-b');
  check('Stato Famiglia: aggiornamenti indiretti (A arriva tramite C), mai il proprio telefono', st[trip].dispositivi['dev-a'].creato_il === piu(3) && !!st[trip].dispositivi['dev-c'] && !st[trip].dispositivi['dev-b'] && M.familyLastByParticipant(st, trip).P3.dispositivo === 'C');
  check('Stato Famiglia salvato male: normalizzato senza eccezioni', JSON.stringify(M.normalizeFamilyState({ [trip]: { dispositivi: { 'x y': {}, ok: { creato_il: 'boh' } }, in_attesa: -3 }, '<x>': 1 })) === JSON.stringify({ [trip]: { dispositivi: { ok: { partecipante_id: '', dispositivo: '', creato_il: '' } }, inviato_il: '', in_attesa: 0 } }));
}

console.log(out.join('\n'));
const f = out.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${out.length - f}/${out.length} superati`);
process.exit(f ? 1 : 0);
