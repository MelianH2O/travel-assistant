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
check('Schemi accettati: da 1.0 a 1.6 (non 1.7)', M.SCHEMA_SUPPORTATI.join(',') === '1.0,1.1,1.2,1.3,1.4,1.5,1.6');
{ const r = demo(); r.versione = '1.7'; check('Archivio 1.7 rifiutato con messaggio chiaro', !M.validateArchive(r).ok); }

// 5. Schema 1.2: partenza, partecipanti, bagagli, cose da fare, scadenze
{ const v = valida(demo()); check('Demo 1.4 valida, senza avvisi', v.ok && v.avvisi.length === 0 && v.archivio.versione === '1.4', v.errori.join(' ')); }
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
  check('Stato Famiglia salvato male: normalizzato senza eccezioni', JSON.stringify(M.normalizeFamilyState({ [trip]: { dispositivi: { 'x y': {}, ok: { creato_il: 'boh' } }, in_attesa: -3 }, '<x>': 1 })) === JSON.stringify({ [trip]: { dispositivi: { ok: { partecipante_id: '', dispositivo: '', creato_il: '' } }, inviato_il: '', in_attesa: 0, da_inoltrare: false } }));
}

// 10. Audit della 0.7.0: regola totale per le parità (F1), date come istanti (F2), stato che non promette ricezioni (F3)
{
  const a = M.validateArchive(demo()).archivio, trip = a.id_viaggio;
  const T = '2026-11-20T10:00:00.000Z', piu = m => new Date(Date.parse(T) + m * 60000).toISOString();
  const sp = (id, il, extra = {}) => M.normalizeSpesa({ id, id_viaggio: trip, data_locale: '2026-11-20', ora_locale: '10:00', valuta: 'EUR', importo_originale: 5, unita_per_1_eur: 1, importo_eur_stimato: 5, modificata_il: il, creata_il: T, eliminata: false, ...extra }, 0, []);
  const canon = l => JSON.stringify(l.map(x => JSON.stringify(Object.keys(x).sort().map(k => [k, x[k]]))).sort());
  const uni = (...liste) => liste.reduce((acc, l) => M.mergeSpeseList(acc, l), []);
  const X = sp('s1', T, { importo_originale: 10 }), Y = sp('s1', T, { importo_originale: 20 }), Z = sp('s1', T, { importo_originale: 30, note: 'terza' });

  // F1
  check('Parità: stessa spesa, stesso istante, contenuto diverso → stesso risultato nei due ordini (commutatività)', canon(uni([X], [Y])) === canon(uni([Y], [X])));
  check('Parità: riunire lo stesso dato non cambia nulla (idempotenza)', canon(uni([X], [Y], [Y], [X])) === canon(uni([X], [Y])) && canon(uni([X], [X])) === canon([X]));
  const perm3 = [[X, Y, Z], [X, Z, Y], [Y, X, Z], [Y, Z, X], [Z, X, Y], [Z, Y, X]].map(o => canon(uni(...o.map(v => [v]))));
  check('Parità: tre versioni allo stesso istante, sei ordini, un solo risultato (associatività)', new Set(perm3).size === 1 && canon(uni(uni([X], [Y]), [Z])) === canon(uni([X], uni([Y], [Z]))));
  const E = sp('s1', T, { eliminata: true, importo_originale: 10 });
  check('Modifica ed eliminazione allo stesso istante: vince l\'eliminazione, nei due ordini', uni([Y], [E])[0].eliminata === true && uni([E], [Y])[0].eliminata === true);
  const dopo = sp('s1', piu(1), { importo_originale: 12 });
  check('Modifica successiva a un\'eliminazione: la spesa torna, nei due ordini', uni([E], [dopo])[0].eliminata === false && uni([dopo], [E])[0].eliminata === false && uni([dopo], [E])[0].importo_originale === 12);
  check('Eliminazione successiva a una modifica: resta eliminata, nei due ordini', uni([dopo], [sp('s1', piu(2), { eliminata: true })])[0].eliminata === true && uni([sp('s1', piu(2), { eliminata: true })], [dopo])[0].eliminata === true);
  const vuoto = { [trip]: { bagagli: {}, compiti: {} } };
  const pack = (spese, prep = vuoto) => M.validateFamilyPackage(JSON.parse(JSON.stringify(M.buildFamilyPackage({ arch: a, spese, prep, settings: { device_id: 'dev-x', partecipante_id: 'P1', dispositivo: 'X' }, famiglia: {}, ora: piu(3), versioneApp: 't' }))), { idViaggio: trip, ora: piu(3), deviceId: 'dev-y' });
  const dXY = M.familyDiff([X], vuoto, pack([Y])).totale, dYX = M.familyDiff([Y], vuoto, pack([X])).totale;
  check('Parità: l\'anteprima annuncia il cambiamento proprio sul telefono che cambierà (mai zero su entrambi)', dXY + dYX === 1 && (dXY === 1) === (uni([X], [Y])[0].importo_originale === 20));
  check('Parità: anteprima di modifica contro eliminazione → "1 spesa eliminata" su chi ha la modifica, nulla sull\'altro', M.familyDiff([Y], vuoto, pack([E])).speseEliminate === 1 && M.familyDiff([E], vuoto, pack([Y])).totale === 0);
  const pS = { [trip]: { bagagli: { b1: { v: true, il: T, da: 'P1' } }, compiti: { c1: { v: 'fatto', il: T } } } }, pN = { [trip]: { bagagli: { b1: { v: false, il: T, da: 'P2' } }, compiti: { c1: { v: 'da fare', il: T } } } };
  const m1 = M.mergePrepUser(pS, pN), m2 = M.mergePrepUser(pN, pS);
  check('Parità: stessa spunta, stesso istante, valori opposti → i due telefoni arrivano allo stesso stato', JSON.stringify(m1) === JSON.stringify(m2) && JSON.stringify(M.mergePrepUser(m1, pS)) === JSON.stringify(m1));
  const dS = M.familyDiff([], pS, pack([], pN)), dN = M.familyDiff([], pN, pack([], pS));
  check('Parità: l\'anteprima conta la spunta e la cosa da fare solo sul telefono che cambierà', dS.spunte + dN.spunte === 1 && dS.compiti + dN.compiti === 1 && (dS.spunte === 1) === (m1[trip].bagagli.b1.v === false));
  // tre telefoni, ordine degli scambi diretto e inverso, con parità, eliminazioni e ritorni
  { let seme = 7; const rnd = n => (seme = (seme * 16807) % (2 ** 31 - 1)) % n;
    const mondo = () => [0, 1, 2].map(t => ['s1', 's2', 's3', 's4'].map(id => sp(id, piu(rnd(3)), { importo_originale: 1 + rnd(4), eliminata: rnd(4) === 0, note: 'tel' + t })));
    let tutti = true;
    for (let giro = 0; giro < 200 && tutti; giro++) {
      const [A, B, C] = mondo();
      const finali = [[A, B, C], [C, B, A], [B, A, C], [A, C, B]].map(o => canon(uni(...o)));
      // scambi a catena: A→B, B→C, C→A, A→B contro l'ordine inverso
      let a1 = A, b1 = B, c1 = C; b1 = uni(b1, a1); c1 = uni(c1, b1); a1 = uni(a1, c1); b1 = uni(b1, a1);
      let a2 = A, b2 = B, c2 = C; b2 = uni(b2, c2); a2 = uni(a2, b2); c2 = uni(c2, a2); b2 = uni(b2, c2);
      tutti = new Set([...finali, canon(a1), canon(b1), canon(c1), canon(a2), canon(b2), canon(c2)]).size === 1;
    }
    check('Tre telefoni, 200 situazioni casuali con parità ed eliminazioni: scambi in ordine diretto e inverso danno lo stesso stato a tutti', tutti); }

  // F2
  const conOffset = sp('s1', '2026-11-20T12:00:00+02:00', { importo_originale: 1 }), piuTardi = sp('s1', '2026-11-20T10:30:00Z', { importo_originale: 2 });
  check('Date: scritte con fuso diverso vengono portate allo stesso formato UTC', conOffset.modificata_il === T && piuTardi.modificata_il === '2026-11-20T10:30:00.000Z' && sp('s1', '2026-11-20T18:00:00.5+08:00').modificata_il === '2026-11-20T10:00:00.500Z');
  check('Date: vince l\'istante più recente, non il testo "più grande" (12:00+02:00 è prima delle 10:30Z)', uni([conOffset], [piuTardi])[0].importo_originale === 2 && uni([piuTardi], [conOffset])[0].importo_originale === 2);
  const grezza = (il, imp) => ({ id: 's1', id_viaggio: trip, data_locale: '2026-11-20', ora_locale: '10:00', valuta: 'EUR', importo_originale: imp, unita_per_1_eur: 1, importo_eur_stimato: imp, modificata_il: il, creata_il: T, eliminata: false });
  check('Date: il confronto è numerico anche su dati salvati da versioni precedenti, non normalizzati', M.spesaVince(grezza('2026-11-20T10:30:00Z', 2), grezza('2026-11-20T12:00:00+02:00', 1)) && !M.spesaVince(grezza('2026-11-20T12:00:00+02:00', 1), grezza('2026-11-20T10:30:00Z', 2)));
  check('Date: precisioni diverse dello stesso istante sono una parità (secondi, millisecondi, fuso)', !M.spesaVince(grezza('2026-11-20T10:00:00Z', 5), grezza(T, 5)) && !M.spesaVince(grezza(T, 5), grezza('2026-11-20T18:00:00+08:00', 5)) && M.spesaVince(grezza('2026-11-20T10:00:00.001Z', 5), grezza('2026-11-20T10:00:00Z', 5)));
  const bk = M.validateBackup({ tipo: 'backup', app: 'travel-assistant', versione_backup: M.VERSIONE_BACKUP ?? 1, spese: [grezza('2026-11-20T12:00:00+02:00', 1)], preparazione_utente: { [trip]: { bagagli: { b1: { v: true, il: '2026-11-20T12:00:00+02:00' } }, compiti: {} } } });
  check('Date: anche il ripristino da backup normalizza spese e spunte in UTC', bk.ok && bk.spese[0].modificata_il === T && (bk.preparazione_utente ?? bk.prep)?.[trip]?.bagagli.b1.il === T, (bk.errori || []).join(' '));
  const pOff = { [trip]: { bagagli: { b1: { v: true, il: '2026-11-20T12:00:00+02:00' } }, compiti: {} } }, pZ = { [trip]: { bagagli: { b1: { v: false, il: '2026-11-20T10:30:00Z' } }, compiti: {} } };
  check('Date: spunte con fuso diverso, vince l\'istante più recente nei due ordini', M.mergePrepUser(pOff, pZ)[trip].bagagli.b1.v === false && M.mergePrepUser(pZ, pOff)[trip].bagagli.b1.v === false);
  const rA = { controllato_il: T, tassi: { CNY: { v: 8, data: '2026-11-20', fonte: 'x', scaricato_il: '2026-11-20T12:00:00+02:00' } } }, rB = { controllato_il: T, tassi: { CNY: { v: 8.2, data: '2026-11-20', fonte: 'x', scaricato_il: '2026-11-20T10:30:00Z' } } };
  check('Date: cambi online con fuso diverso, vince lo scaricamento più recente nei due ordini', M.mergeOnlineRates(rA, rB).tassi.CNY.v === 8.2 && M.mergeOnlineRates(rB, rA).tassi.CNY.v === 8.2);
  const rC = { controllato_il: T, tassi: { CNY: { v: 8.4, data: '2026-11-20', fonte: 'x', scaricato_il: '2026-11-20T10:30:00.000Z' } } };
  check('Parità: cambi online scaricati allo stesso istante con valori diversi → stesso risultato nei due ordini', M.mergeOnlineRates(rB, rC).tassi.CNY.v === M.mergeOnlineRates(rC, rB).tassi.CNY.v);

  // F3 e identità
  const base = (over = {}) => ({ ...JSON.parse(JSON.stringify(M.buildFamilyPackage({ arch: a, spese: [], prep: vuoto, settings: { device_id: 'dev-a', partecipante_id: 'P1', dispositivo: 'A' }, famiglia: {}, ora: T, versioneApp: 't' }))), ...over });
  const ids = a.partecipanti.map(x => x.partecipante_id);
  const vA = M.validateFamilyPackage(base({ creato_il: '2026-11-20T12:00:00+02:00' }), { idViaggio: trip, ora: piu(1), deviceId: 'dev-b', partecipanti: ids });
  let st = M.familyAfterReceive({}, vA, piu(1), 'dev-b', true);
  check('Stato: pacchetto con data in altro fuso salvato in UTC; ricevuto direttamente, senza "tramite"; novità da inoltrare', st[trip].dispositivi['dev-a'].creato_il === T && !st[trip].dispositivi['dev-a'].tramite && st[trip].da_inoltrare === true);
  st = M.familyAfterReceive(st, M.validateFamilyPackage(base({ creato_il: '2026-11-20T11:59:00+02:00' }), { idViaggio: trip, ora: piu(2), partecipanti: ids }), piu(2), 'dev-b');
  check('Stato: un pacchetto più vecchio scritto con fuso diverso non porta indietro l\'ultimo ricevuto', st[trip].dispositivi['dev-a'].creato_il === T);
  const vC = M.validateFamilyPackage(base({ mittente: { device_id: 'dev-c', partecipante_id: 'P3', dispositivo: 'C' }, creato_il: piu(5), visti: { 'dev-a': { partecipante_id: 'P1', dispositivo: 'A', creato_il: piu(4) } } }), { idViaggio: trip, ora: piu(6), partecipanti: ids });
  st = M.familyAfterReceive(st, vC, piu(6), 'dev-b');
  check('Stato: ciò che arriva tramite un altro telefono è segnato come riferito, non come ricevuto direttamente', st[trip].dispositivi['dev-a'].tramite === 'dev-c' && st[trip].dispositivi['dev-a'].creato_il === piu(4) && !st[trip].dispositivi['dev-c'].tramite && st[trip].dispositivi['dev-c'].ricevuto_il === piu(6));
  st = M.familyAfterReceive(st, M.validateFamilyPackage(base({ creato_il: piu(7) }), { idViaggio: trip, ora: piu(8), partecipanti: ids }), piu(8), 'dev-b');
  check('Stato: un nuovo pacchetto diretto toglie la dicitura "tramite"', !st[trip].dispositivi['dev-a'].tramite && st[trip].dispositivi['dev-a'].ricevuto_il === piu(8));
  const vIgn = M.validateFamilyPackage(base({ mittente: { device_id: 'dev-z', partecipante_id: 'P99', dispositivo: 'Z' } }), { idViaggio: trip, ora: piu(1), partecipanti: ids });
  check('Identità: un partecipante che non è nel viaggio non viene accettato come tale (resta il nome del telefono, con avviso)', vIgn.ok && vIgn.mittente.partecipante_id === '' && vIgn.mittente.dispositivo === 'Z' && vIgn.avvisi.some(x => x.includes('non è fra i partecipanti')));
}

// 11. Secondo audit della 0.7.0: fuso esplicito obbligatorio, da "tramite" a diretto a parità di istante, eliminazione di una spesa mai vista
{
  const a = M.validateArchive(demo()).archivio, trip = a.id_viaggio;
  const T = '2026-11-20T10:00:00.000Z', piu = m => new Date(Date.parse(T) + m * 60000).toISOString();
  const grezza = (il, extra = {}) => ({ id: 's1', id_viaggio: trip, data_locale: '2026-11-20', ora_locale: '10:00', valuta: 'EUR', importo_originale: 5, unita_per_1_eur: 1, importo_eur_stimato: 5, modificata_il: il, creata_il: T, eliminata: false, ...extra });
  const bkp = (spese, prep) => M.validateBackup({ tipo: 'backup', app: 'travel-assistant', versione_backup: 1, spese, preparazione_utente: prep });
  const vuoto = { [trip]: { bagagli: {}, compiti: {} } };
  const pkRaw = (over = {}) => ({ ...JSON.parse(JSON.stringify(M.buildFamilyPackage({ arch: a, spese: [], prep: vuoto, settings: { device_id: 'dev-a', partecipante_id: 'P1', dispositivo: 'A' }, famiglia: {}, ora: T, versioneApp: 't' }))), ...over });
  const pk = (over, ora = piu(1)) => M.validateFamilyPackage(pkRaw(over), { idViaggio: trip, ora, deviceId: 'dev-b' });

  // F2: senza fuso lo stesso testo è un istante diverso su ogni telefono → rifiutato, ovunque
  for (const [nome, v] of [['senza fuso', '2026-11-20T10:00:00'], ['senza fuso con millisecondi', '2026-11-20T10:00:00.000'], ['solo data', '2026-11-20'], ['con spazio al posto della T', '2026-11-20 10:00:00'], ['formato non ISO', 'Fri Nov 20 2026 10:00:00'], ['numero', 17952e8]]) {
    const b = bkp([grezza(v)]), f = pk({ spese: [grezza(v)] });
    check(`Fuso obbligatorio, spesa con data ${nome}: rifiutata nel backup e nel pacchetto`, !b.ok && !f.ok && (typeof v !== 'string' || !/^\d{4}/.test(v) || [...b.errori, ...f.errori].every(e => !e.includes('data di modifica') || e.includes('fuso orario'))), b.errori[0]);
  }
  check('Fuso obbligatorio: il messaggio spiega che manca il fuso', bkp([grezza('2026-11-20T10:00:00')]).errori.some(e => e.includes('non indica il fuso orario')) && pk({ spese: [grezza('2026-11-20T10:00:00')] }).errori.some(e => e.includes('non indica il fuso orario')));
  const prepNo = { [trip]: { bagagli: { b1: { v: true, il: '2026-11-20T10:00:00' } }, compiti: {} } };
  check('Fuso obbligatorio: spunta senza fuso rifiutata nel backup e nel pacchetto', !bkp([], prepNo).ok && !pk({ preparazione_utente: prepNo }).ok && bkp([], prepNo).errori.some(e => e.includes('fuso orario')));
  check('Fuso obbligatorio: data del pacchetto senza fuso rifiutata con spiegazione', !pk({ creato_il: '2026-11-20T10:00:00' }).ok && pk({ creato_il: '2026-11-20T10:00:00' }).errori[0].includes('fuso orario'));
  check('Fuso obbligatorio: ora o fuso impossibili rifiutati (25:00, +25:00, 30 febbraio)', [ '2026-11-20T25:00:00Z', '2026-11-20T10:00:00+25:00', '2026-02-30T10:00:00Z', '2026-13-01T10:00:00Z' ].every(v => !bkp([grezza(v)]).ok && M.istante(v) === -Infinity));
  // compatibilità: tutto ciò che l'app ha sempre scritto (toISOString) e le forme ISO con fuso restano valide
  const forme = ['2026-11-20T10:00:00.000Z', '2026-11-20T10:00:00Z', '2026-11-20T10:00Z', '2026-11-20T11:00:00+01:00', '2026-11-20T18:00:00.000+08:00', '2026-11-20T05:00:00-05:00', '2026-11-20T10:00:00.000000Z'];
  check('Compatibilità: i file precedenti validi (Z finale) e le forme ISO con fuso sono accettati e danno lo stesso istante', forme.every(v => { const b = bkp([grezza(v)]); return b.ok && b.spese[0].modificata_il === T; }) && forme.every(v => pk({ spese: [grezza(v)] }).ok));
  check('Compatibilità: backup della demo senza campi nuovi ancora valido', bkp([grezza(T)], { [trip]: { bagagli: { b1: { v: true, il: T } }, compiti: { c1: { v: 'fatto', il: T } } } }).ok);
  check('Dati già sul telefono senza fuso: mai "più recenti" di una modifica valida, nessuna eccezione', M.spesaVince(grezza(T), grezza('2026-11-20T23:00:00')) && !M.spesaVince(grezza('2026-11-20T23:00:00'), grezza(T)) && M.isoUTC('2026-11-20T23:00:00') === '');
  // stesso file, fusi diversi del dispositivo: stesso risultato (eseguito in tre processi con TZ diversi)
  { const { execFileSync } = await import('child_process');
    const codice = `import('${new URL('../docs/js/model.js', import.meta.url).href}').then(M => { const g = (id, il, imp) => ({ id, id_viaggio: 'v', data_locale: '2026-11-20', ora_locale: '10:00', valuta: 'EUR', importo_originale: imp, unita_per_1_eur: 1, importo_eur_stimato: imp, modificata_il: il, creata_il: il, eliminata: false });
      const file = { tipo: 'backup', app: 'travel-assistant', versione_backup: 1, spese: [g('a', '2026-11-20T23:30:00+08:00', 1), g('b', '2026-11-20T10:00:00Z', 2)], preparazione_utente: { v: { bagagli: { x: { v: true, il: '2026-11-20T00:30:00-05:00' } }, compiti: {} } } };
      const v = M.validateBackup(file); const locale = [g('a', '2026-11-20T15:29:59.999Z', 9), g('b', '2026-11-20T11:00:00+01:00', 9)];
      const senza = M.validateBackup({ ...file, spese: [g('a', '2026-11-20T23:30:00', 1)] });
      console.log(JSON.stringify([v.ok, v.spese, v.preparazione_utente, M.mergeSpeseList(locale, v.spese), senza.ok, senza.errori])); });`;
    const esiti = ['UTC', 'Asia/Shanghai', 'America/New_York', 'Pacific/Kiritimati'].map(TZ => execFileSync(process.execPath, ['--input-type=module', '-e', codice], { env: { ...process.env, TZ }, encoding: 'utf8' }).trim());
    const r = JSON.parse(esiti[0]);
    check('Stesso file su telefoni con fusi diversi (UTC, Shanghai, New York, Kiritimati): stesso identico risultato', new Set(esiti).size === 1 && r[0] === true && r[3].find(x => x.id === 'a').importo_originale === 1 && r[4] === false, esiti[0].slice(0, 200)); }

  // F3: la stessa notizia prima riferita, poi ricevuta direttamente con lo stesso timestamp
  const ids = a.partecipanti.map(x => x.partecipante_id);
  const daC = M.validateFamilyPackage(pkRaw({ mittente: { device_id: 'dev-c', partecipante_id: 'P3', dispositivo: 'C' }, creato_il: piu(2), visti: { 'dev-a': { partecipante_id: 'P1', dispositivo: 'A', creato_il: T } } }), { idViaggio: trip, ora: piu(3), deviceId: 'dev-b', partecipanti: ids });
  let st = M.familyAfterReceive({}, daC, piu(3), 'dev-b');
  const eraTramite = st[trip].dispositivi['dev-a'].tramite === 'dev-c' && !st[trip].dispositivi['dev-a'].ricevuto_il;
  const daA = M.validateFamilyPackage(pkRaw({ creato_il: '2026-11-20T11:00:00+01:00' }), { idViaggio: trip, ora: piu(4), deviceId: 'dev-b', partecipanti: ids });
  st = M.familyAfterReceive(st, daA, piu(4), 'dev-b');
  check('Da "tramite" a diretto con lo stesso timestamp: la dicitura "tramite" sparisce e resta la ricezione diretta', eraTramite && !('tramite' in st[trip].dispositivi['dev-a']) && st[trip].dispositivi['dev-a'].ricevuto_il === piu(4) && st[trip].dispositivi['dev-a'].creato_il === T);
  st = M.familyAfterReceive(st, daC, piu(5), 'dev-b');
  check('Dopo la ricezione diretta, la stessa notizia riferita di nuovo non la riporta a "tramite"', !st[trip].dispositivi['dev-a'].tramite && st[trip].dispositivi['dev-a'].ricevuto_il === piu(4));
  let st2 = M.familyAfterReceive({}, M.validateFamilyPackage(pkRaw({ mittente: { device_id: 'dev-c', partecipante_id: 'P3', dispositivo: 'C' }, creato_il: piu(9), visti: { 'dev-a': { partecipante_id: 'P1', dispositivo: 'A', creato_il: piu(8) } } }), { idViaggio: trip, ora: piu(10), partecipanti: ids }), piu(10), 'dev-b');
  st2 = M.familyAfterReceive(st2, daA, piu(11), 'dev-b');
  check('Pacchetto diretto più vecchio della notizia riferita: resta il dato più recente, segnato "tramite", con il momento della ricezione diretta', st2[trip].dispositivi['dev-a'].creato_il === piu(8) && st2[trip].dispositivi['dev-a'].tramite === 'dev-c' && st2[trip].dispositivi['dev-a'].ricevuto_il === piu(11));

  // Eliminazione di una spesa che questo telefono non ha mai avuto
  const tomba = M.normalizeSpesa(grezza(T, { id: 'mai-vista', eliminata: true }), 0, []);
  const pT = pk({ spese: [tomba] });
  const dT = M.familyDiff([], vuoto, pT);
  check('Eliminazione di una spesa non presente: contata nell\'anteprima come dato nuovo (non come spesa nuova)', pT.ok && dT.eliminazioniNote === 1 && dT.speseNuove === 0 && dT.speseEliminate === 0 && dT.totale === 1);
  check('Eliminazione di una spesa non presente: attiva il promemoria di inoltro', M.familyAfterReceive({}, pT, piu(1), 'dev-b', dT.totale > 0)[trip].da_inoltrare === true);
  const dopoUnione = M.mergeSpeseList([], pT.spese);
  check('Eliminazione di una spesa non presente: viene conservata e non si riconta alla seconda ricezione', dopoUnione.length === 1 && dopoUnione[0].eliminata === true && M.familyDiff(dopoUnione, vuoto, pT).totale === 0);
  const inoltro = M.validateFamilyPackage(JSON.parse(JSON.stringify(M.buildFamilyPackage({ arch: a, spese: dopoUnione, prep: vuoto, settings: { device_id: 'dev-b', partecipante_id: 'P2', dispositivo: 'B' }, famiglia: {}, ora: piu(2), versioneApp: 't' }))), { idViaggio: trip, ora: piu(3), deviceId: 'dev-c' });
  const viva = M.normalizeSpesa(grezza(piu(-5), { id: 'mai-vista' }), 0, []);
  check('Eliminazione di una spesa non presente: il telefono che l\'ha solo ricevuta la inoltra, e sul terzo la spesa viene eliminata', inoltro.spese.some(x => x.id === 'mai-vista' && x.eliminata) && M.familyDiff([viva], vuoto, inoltro).speseEliminate === 1 && M.mergeSpeseList([viva], inoltro.spese)[0].eliminata === true);
}

// 12. Terzo audit della 0.7.0: spunta senza data nel ciclo importa → salva → esporta
{
  const a = M.validateArchive(demo()).archivio, trip = a.id_viaggio;
  const T = '2026-11-20T10:00:00.000Z', piu = m => new Date(Date.parse(T) + m * 60000).toISOString();
  // identico al file allegato dall'audit (altrove-spunta-senza-data.json); non sta nel repository perché il controllo anti-pubblicazione blocca i pacchetti
  const allegato = () => ({ tipo: 'famiglia', app: 'travel-assistant', versione_famiglia: 1, versione_app: '0.7.0', creato_il: '2026-11-20T09:00:00.000Z', id_viaggio: 'demo',
    mittente: { device_id: 'audit-demo', partecipante_id: 'P1', dispositivo: 'Telefono di prova' }, spese: [], preparazione_utente: { demo: { bagagli: { 'BP1-1': { v: true } }, compiti: {} } } });
  const vA = M.validateFamilyPackage(allegato(), { idViaggio: trip, ora: piu(1), deviceId: 'dev-b' });
  check('File dell\'audit (spunta senza "il"): pacchetto rifiutato, con la voce e il motivo', trip === 'demo' && !vA.ok && vA.errori.some(e => e.includes('BP1-1') && e.includes('mancante')), (vA.errori || []).join(' '));
  const bkp = (prep, extra = {}) => M.validateBackup({ tipo: 'backup', app: 'travel-assistant', versione_backup: 1, spese: [], preparazione_utente: prep, ...extra });
  for (const [nome, voce] of [['senza "il"', { v: true }], ['con "il" vuoto', { v: true, il: '' }], ['con "il" nullo', { v: true, il: null }], ['con "il" non valido', { v: true, il: 'ieri' }], ['con "il" senza fuso', { v: true, il: '2026-11-20T10:00:00' }], ['con "il" numerico', { v: true, il: 5 }]]) {
    const prep = { [trip]: { bagagli: { 'BP1-1': voce }, compiti: {} } }, prepC = { [trip]: { bagagli: {}, compiti: { T1: { ...voce, v: 'fatto' } } } };
    check(`Spunta ${nome}: rifiutata nel pacchetto e nel backup, anche fra le cose da fare`, !M.validateFamilyPackage({ ...allegato(), preparazione_utente: prep }, { idViaggio: trip, ora: piu(1) }).ok && !bkp(prep).ok && !bkp(prepC).ok && !M.validateFamilyPackage({ ...allegato(), preparazione_utente: prepC }, { idViaggio: trip, ora: piu(1) }).ok);
  }
  // dati già salvati sul telefono da versioni che accettavano quei file
  const sp = (id, il, extra = {}) => ({ id, id_viaggio: trip, data_locale: '2026-11-20', ora_locale: '10:00', valuta: 'EUR', importo_originale: 5, unita_per_1_eur: 1, importo_eur_stimato: 5, modificata_il: il, creata_il: T, eliminata: false, ...extra });
  const speseTel = [sp('buona', T), sp('vuota', ''), sp('senza-fuso', '2026-11-20T10:00:00', { importo_originale: 7 })];
  const prepTel = { [trip]: { bagagli: { 'BP1-1': { v: true, il: '' }, 'BP1-2': { v: true, il: T, da: 'P1' }, 'BP1-3': { v: false, il: '2026-11-20T10:00:00' } }, compiti: { T1: { v: 'fatto', il: '' }, T2: { v: 'fatto', il: T } } } };
  const esporta = (spese, prep) => { const sep = M.separaSenzaData(spese, prep); const b = { tipo: 'backup', app: 'travel-assistant', versione_backup: 1, creato_il: T, spese: sep.spese, preparazione_utente: sep.prep }; if (sep.n) b.voci_senza_data_valida = sep.senza; return JSON.parse(JSON.stringify(b)); };
  const file = esporta(speseTel, prepTel), v = M.validateBackup(file);
  check('Dati preesistenti con date non valide: il backup esportato è valido (una voce non rovina tutto il file)', v.ok && v.senzaData === 5 && v.avvisi.some(x => x.includes('data di modifica valida')), (v.errori || []).join(' '));
  check('Dati preesistenti: nel backup le voci valide stanno al loro posto, le altre in una sezione a parte', file.spese.length === 1 && file.voci_senza_data_valida.spese.length === 2 && Object.keys(file.preparazione_utente[trip].bagagli).join() === 'BP1-2' && Object.keys(file.voci_senza_data_valida.preparazione_utente[trip].bagagli).sort().join() === 'BP1-1,BP1-3');
  check('Dati preesistenti: conservati tutti, con la data com\'era (nessun fuso assegnato per ipotesi)', v.spese.length === 3 && v.spese.find(x => x.id === 'vuota').modificata_il === '' && v.spese.find(x => x.id === 'senza-fuso').modificata_il === '2026-11-20T10:00:00' && v.spese.find(x => x.id === 'senza-fuso').importo_originale === 7
    && v.preparazione_utente[trip].bagagli['BP1-1'].il === '' && v.preparazione_utente[trip].bagagli['BP1-1'].v === true && v.preparazione_utente[trip].bagagli['BP1-3'].il === '2026-11-20T10:00:00' && v.preparazione_utente[trip].compiti.T1.v === 'fatto' && v.preparazione_utente[trip].bagagli['BP1-2'].da === 'P1');
  // ripristino su telefono vuoto e su telefono che ha già dati
  const suVuoto = M.mergeSpeseList([], v.spese), prepVuoto = M.mergePrepUser({}, v.preparazione_utente);
  check('Ripristino su telefono vuoto: tutte le voci tornano, comprese quelle senza data valida', suVuoto.length === 3 && Object.keys(prepVuoto[trip].bagagli).length === 3 && prepVuoto[trip].compiti.T1.v === 'fatto');
  const telB = [sp('vuota', piu(-600), { importo_originale: 99 })], prepB = { [trip]: { bagagli: { 'BP1-1': { v: false, il: piu(-600) } }, compiti: {} } };
  check('Ripristino su telefono con dati: una voce senza data valida non sostituisce mai un dato con data valida, nemmeno vecchio', M.mergeSpeseList(telB, v.spese).find(x => x.id === 'vuota').importo_originale === 99 && M.mergePrepUser(prepB, v.preparazione_utente)[trip].bagagli['BP1-1'].v === false);
  check('Ripristino al contrario: un dato con data valida sostituisce quello senza data rimasto sul telefono', M.mergeSpeseList(speseTel, telB).find(x => x.id === 'vuota').importo_originale === 99 && M.mergePrepUser(prepTel, prepB)[trip].bagagli['BP1-1'].v === false);
  const file2 = esporta(suVuoto, prepVuoto);
  check('Ciclo completo: esporta → ripristina → esporta di nuovo dà un backup ancora valido e con gli stessi dati', M.validateBackup(file2).ok && JSON.stringify(M.validateBackup(file2).spese.map(x => x.id).sort()) === JSON.stringify(v.spese.map(x => x.id).sort()) && JSON.stringify(M.validateBackup(file2).preparazione_utente) === JSON.stringify(v.preparazione_utente));
  check('Sezione a parte usata male: una voce con data valida lì dentro, o presente due volte, fa rifiutare il backup', !M.validateBackup({ ...file, voci_senza_data_valida: { spese: [sp('x', T)] } }).ok && !M.validateBackup({ ...file, spese: [sp('vuota', T)] }).ok && !M.validateBackup({ ...file, preparazione_utente: { [trip]: { bagagli: { 'BP1-1': { v: true, il: T } }, compiti: {} } } }).ok && !M.validateBackup({ ...file, voci_senza_data_valida: 'x' }).ok);
  check('Backup senza la sezione (tutti quelli creati finora): invariato', M.validateBackup(esporta([sp('buona', T)], { [trip]: { bagagli: { 'BP1-2': { v: true, il: T } }, compiti: {} } })).senzaData === 0 && !('voci_senza_data_valida' in esporta([sp('buona', T)], {})));
  // pacchetto della famiglia creato da un telefono che ha voci senza data valida
  const pacco = M.buildFamilyPackage({ arch: a, spese: speseTel, prep: prepTel, settings: { device_id: 'dev-a', partecipante_id: 'P1', dispositivo: 'A' }, famiglia: {}, ora: piu(1), versioneApp: 't' });
  const vP = M.validateFamilyPackage(JSON.parse(JSON.stringify(pacco)), { idViaggio: trip, ora: piu(2), deviceId: 'dev-b' });
  check('Pacchetto da un telefono con date non valide: valido, porta solo le voci con data valida e dice quante ne ha escluse', vP.ok && vP.spese.length === 1 && Object.keys(vP.preparazione_utente[trip].bagagli).join() === 'BP1-2' && Object.keys(vP.preparazione_utente[trip].compiti).join() === 'T2' && pacco.escluse === 5 && !JSON.stringify(pacco).includes('escluse'), (vP.errori || []).join(' '));
  check('Il pacchetto della famiglia non accetta la sezione delle voci senza data: lì vale solo la regola stretta', (() => { const q = { ...allegato(), preparazione_utente: {}, voci_senza_data_valida: { preparazione_utente: { demo: { bagagli: { 'BP1-1': { v: true } }, compiti: {} } } } }; const r = M.validateFamilyPackage(q, { idViaggio: trip, ora: piu(1) }); return r.ok && !r.preparazione_utente[trip]; })());
}

// 0.9.0 — verifiche mirate prima della pubblicazione: contatori generali coerenti fra le due viste, pezzi non assegnati
{
  const a = valida(demo()).archivio; let seme = 12345; const caso = () => (seme = (seme * 75 + 74) % 65537) / 65537;
  const chiavi = [...a.bagagli.map(b => b.voce_id), ...a.bagagli_ripartizione.map(r => r.riga_id)], persone = M.participantsWithCommon(a).map(p => p.id);
  let somma = true, pronte = true, resto = true, righeOk = true, pezzi = true;
  for (let n = 0; n < 400; n++) {
    const sp = {}; for (const k of chiavi) if (caso() < 0.6) sp[k] = { v: caso() < 0.6, il: new Date(Date.UTC(2026, 10, 20, 0, Math.floor(caso() * 600))).toISOString() };
    const tot = M.luggageTotals(a, sp), per = persone.map(id => M.luggageProgress(a, id, sp));
    if (per.reduce((x, q) => x + q.fatti, 0) !== tot.fatti || per.reduce((x, q) => x + q.parziali, 0) !== tot.parziali || per.reduce((x, q) => x + q.totale, 0) !== tot.totale) somma = false;
    const cont = a.contenitori.map(c => M.containerProgress(a, c.contenitore_id, sp));
    if (cont.reduce((x, q) => x + q.totale, 0) !== a.bagagli_ripartizione.length || cont.reduce((x, q) => x + q.fatti, 0) !== a.bagagli_ripartizione.filter(r => M.rowReady(sp, r)).length) righeOk = false;
    for (const b of a.bagagli) { const st = M.voceState(a, b, sp), rr = M.rowsOf(a, b.voce_id), tutteRighe = rr.every(r => M.rowReady(sp, r)), propria = sp[b.voce_id]?.v === true;
      if ((st.stato === 'pronta') !== (rr.length ? tutteRighe && (st.daAssegnare === 0 || propria) : propria)) pronte = false;
      if (st.daAssegnare > 0 && st.stato === 'pronta' && !propria) resto = false;
      if (st.pezziPronti > st.pezzi || (st.stato === 'pronta') !== (st.pezziPronti === st.pezzi) || (st.stato === 'da fare') !== (st.pezziPronti === 0)) pezzi = false; }
  }
  check('Contatori generali: la somma delle persone coincide sempre con il totale (400 combinazioni di spunte)', somma);
  check('Contatori per bagaglio: la somma dei contenitori coincide sempre con le righe pronte e totali', righeOk);
  check('Voce pronta se e solo se tutte le sue righe sono pronte e non resta nulla da assegnare (o è spuntata la voce intera)', pronte);
  check('Pezzi da assegnare: senza la spunta della voce intera, la voce non risulta mai pronta', resto);
  check('Pezzi pronti: pronta = tutti i pezzi, da fare = nessuno, parziale = una parte, mai più del totale', pezzi);
}

// 0.9.0 — Schema 1.3: bagagli in due viste, natura delle scadenze, calendario
{
  const a = valida(demo()).archivio; const T1 = '2026-11-20T10:00:00.000Z', T2 = '2026-11-20T11:00:00.000Z', T3 = '2026-11-20T12:00:00.000Z';
  const voce = id => a.bagagli.find(b => b.voce_id === id), righe = id => M.rowsOf(a, id);
  check('1.3: contenitori e ripartizione letti, booleano e quantità normalizzati', a.contenitori.length === 6 && a.contenitori.find(c => c.contenitore_id === 'V2').riservato_acquisti === true && a.bagagli_ripartizione.length === 24 && righe('BP1-2').map(r => r.quantita).join() === '4,1');
  check('1.3: natura delle scadenze conservata', a.scadenze.find(x => x.scadenza_id === 'S4').natura === 'interno' && a.scadenze.find(x => x.scadenza_id === 'S1').natura === 'ufficiale');
  check('1.3: riconvalidare l\'archivio già letto non cambia nulla', JSON.stringify(valida(JSON.parse(JSON.stringify(a))).archivio) === JSON.stringify(a));
  { const r = demo(); r.versione = '1.2'; delete r.contenitori; delete r.bagagli_ripartizione; const v = valida(r); check('1.2 senza schede nuove: ancora valido, una sola vista', v.ok && !M.hasContainers(v.archivio)); }
  { const r = demo(); r.bagagli_ripartizione[0].riga_id = 'BP1-2'; check('riga_id uguale a un voce_id: rifiutato', !valida(r).ok); }
  { const r = demo(); r.bagagli_ripartizione[1].riga_id = r.bagagli_ripartizione[0].riga_id; check('riga_id duplicato: rifiutato', !valida(r).ok); }
  { const r = demo(); r.bagagli_ripartizione[0].voce_id = 'NON-ESISTE'; check('Ripartizione di una voce inesistente: rifiutata', !valida(r).ok); }
  { const r = demo(); r.bagagli_ripartizione[0].contenitore_id = 'X9'; check('Ripartizione in un contenitore inesistente: rifiutata', !valida(r).ok); }
  { const r = demo(); r.bagagli_ripartizione[2].contenitore_id = r.bagagli_ripartizione[1].contenitore_id; check('Stessa voce due volte nello stesso contenitore: rifiutata', !valida(r).ok); }
  { const r = demo(); r.bagagli_ripartizione[1].quantita = 2.5; check('Quantità non intera: rifiutata', !valida(r).ok); }
  { const r = demo(); r.bagagli_ripartizione[1].quantita = 9; const v = valida(r); check('Somma oltre la quantità della voce: avviso, l\'archivio resta leggibile', v.ok && v.avvisi.length === 1, v.errori.join(' ')); }
  { const r = demo(); r.contenitori[0].tipo = 'baule'; check('Tipo di contenitore sconosciuto: rifiutato', !valida(r).ok); }
  { const r = demo(); r.scadenze[0].natura = 'boh'; const v = valida(r); check('Natura sconosciuta: ignorata con un avviso', v.ok && v.avvisi.length === 1 && v.archivio.scadenze[0].natura === ''); }

  // spunte: voce_id (vista per persona) e riga_id (vista per bagaglio) nella stessa mappa
  const [rV, rI] = righe('BP1-2'); // Magliette × 5: 4 in valigia, 1 indossata
  check('Spunta esistente sulla voce: pronta in tutti i contenitori, nessuna conversione', M.voceState(a, voce('BP1-2'), { 'BP1-2': { v: true, il: T1 } }).stato === 'pronta' && M.rowReady({ 'BP1-2': { v: true, il: T1 } }, rV) && M.rowReady({ 'BP1-2': { v: true, il: T1 } }, rI));
  { const st = M.voceState(a, voce('BP1-2'), { [rV.riga_id]: { v: true, il: T1 } }); check('Solo una riga pronta: voce parziale con i pezzi contati', st.stato === 'parziale' && st.pezziPronti === 4 && st.pezzi === 5); }
  check('Tutte le righe pronte: voce pronta', M.voceState(a, voce('BP1-2'), { [rV.riga_id]: { v: true, il: T1 }, [rI.riga_id]: { v: true, il: T2 } }).stato === 'pronta');
  { const sp = { 'BP1-2': { v: true, il: T1 }, [rV.riga_id]: { v: false, il: T2 } }; check('Spunta tolta dopo in un bagaglio: cambia solo quella riga', !M.rowReady(sp, rV) && M.rowReady(sp, rI) && M.voceState(a, voce('BP1-2'), sp).stato === 'parziale'); }
  { const sp = { [rV.riga_id]: { v: false, il: T2 }, 'BP1-2': { v: true, il: T3 } }; check('Spunta più recente sulla voce: vince su quella della riga', M.rowReady(sp, rV) && M.voceState(a, voce('BP1-2'), sp).stato === 'pronta'); }
  { const sp = { 'BP1-2': { v: false, il: T3 }, [rV.riga_id]: { v: true, il: T1 }, [rI.riga_id]: { v: true, il: T2 } }; check('Voce rimessa da fare: tutte le righe tornano da fare', M.voceState(a, voce('BP1-2'), sp).stato === 'da fare'); }
  // quantità ancora da assegnare (richiesta del 30/11): BP3-2 ha 5 pezzi, 3 in valigia + 1 indossato, 1 da assegnare
  const [r3a, r3b] = righe('BP3-2');
  { const st = M.voceState(a, voce('BP3-2'), { [r3a.riga_id]: { v: true, il: T1 }, [r3b.riga_id]: { v: true, il: T1 } });
    check('Pezzi da assegnare: righe tutte pronte ma voce solo parziale', st.stato === 'parziale' && st.daAssegnare === 1 && st.pezziPronti === 4 && st.pezzi === 5); }
  check('Pezzi da assegnare: pronta solo con la spunta della voce intera', M.voceState(a, voce('BP3-2'), { 'BP3-2': { v: true, il: T2 } }).stato === 'pronta');
  { const st = M.voceState(a, voce('BCOM-6'), {}); check('Voce senza righe: tutta da assegnare, usa la propria spunta', st.daAssegnare === 1 && st.righe === 0 && st.stato === 'da fare' && M.voceState(a, voce('BCOM-6'), { 'BCOM-6': { v: true, il: T1 } }).stato === 'pronta'); }
  { const t = M.luggageTotals(a, { [rV.riga_id]: { v: true, il: T1 }, 'BP1-1': { v: true, il: T1 } }), c = M.containerProgress(a, 'V1', { [rV.riga_id]: { v: true, il: T1 } });
    check('Contatori: voci nella vista per persona, righe nella vista per bagaglio', t.fatti === 1 && t.parziali === 1 && t.totale === 21 && c.fatti === 1 && c.totale === 9, JSON.stringify([t, c])); }
  { const cur = { demo: { bagagli: { [rV.riga_id]: { v: true, il: T1 } }, compiti: {} } }, inc = { demo: { bagagli: { [rV.riga_id]: { v: false, il: T2 }, 'BP1-2': { v: true, il: T1 } }, compiti: {} } };
    const m = M.mergePrepUser(cur, inc); check('Unione fra telefoni: le spunte di riga viaggiano come quelle di voce, vince la più recente', m.demo.bagagli[rV.riga_id].v === false && m.demo.bagagli['BP1-2'].v === true); }

  // calendario
  const s1 = a.scadenze.find(x => x.scadenza_id === 'S1'), s4 = a.scadenze.find(x => x.scadenza_id === 'S4');
  const e1 = M.deadlineEvent(a, s1, a.preparazione.filter(c => c.scadenza_id === 'S1')), e4 = M.deadlineEvent(a, s4, [], '18:30');
  const ics = M.buildICS([e1, e4], Date.UTC(2026, 10, 20, 9, 0, 0)), piano = ics.replace(/\r\n /g, '');
  check('Calendario: identificativo stabile per scadenza (reimportare aggiorna, non duplica)', e1.uid === 'demo.S1@altrove' && M.deadlineEvent(a, s1, []).uid === e1.uid && (piano.match(/UID:demo\.S1@altrove/g) || []).length === 1);
  check('Calendario: orario come istante assoluto, dal fuso della scadenza (03:30 ora italiana = 02:30 UTC)', piano.includes('DTSTART:20261125T023000Z'));
  check('Calendario: scadenza senza orario, usa quello scelto e lo dichiara', piano.includes('DTSTART:20261124T103000Z') && e4.descrizione.includes('orario scelto da te') && M.buildICS([M.deadlineEvent(a, s4, [])], 0).includes('DTSTART:20261124T010000Z'));
  check('Calendario: struttura valida, righe CRLF e mai oltre 75 caratteri, un avviso per evento', ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n') && ics.split('\r\n').every(l => l.length <= 75) && (ics.match(/BEGIN:VEVENT/g) || []).length === 2 && (ics.match(/BEGIN:VALARM/g) || []).length === 2 && piano.includes('Da fare:\\n- Fare il check-in online del volo'));
  { const x = { ...s1, titolo: 'Uno, due; tre\\quattro', avvisi_minuti: [1440, 60, 60] }; const t = M.buildICS([M.deadlineEvent(a, x, [])], 0).replace(/\r\n /g, '');
    check('Calendario: virgole e punti e virgola protetti, avvisi dall\'archivio senza doppioni', t.includes('SUMMARY:Uno\\, due\\; tre\\\\quattro') && t.includes('TRIGGER:-PT1440M') && (t.match(/BEGIN:VALARM/g) || []).length === 2); }
}

// 0.10.1: costo effettivo stimato con commissioni (caso reale verificato da Giulia il 2/12/2026)
{ const R = 7.2697, st = (importo, o = {}) => M.stimaCosto({ importo, valuta: 'CNY', unita_per_1_eur: R, carta_pct: 2.5, wechat: true, ...o });
  const a = st(90);
  check('Costo: caso reale 90 CNY a 7,2697, WeChat zero: 12,38 + 0,31 = 12,69 EUR', a.controvalore === 12.38 && a.wechat.eur === 0 && a.carta.eur === 0.31 && a.totale === 12.69, JSON.stringify(a));
  const b = st(90, { wechat: false });
  check('Costo: 90 CNY pagati con la carta direttamente, stesso risultato e nessuna voce WeChat', b.wechat === null && b.totale === 12.69);
  const c = st(200);
  check('Costo: 200 CNY, soglia inclusa: WeChat 0%, carta 2,5% su 27,51 = 0,69, totale 28,20', c.wechat.pct === 0 && c.wechat.cny === 0 && c.controvalore === 27.51 && c.carta.eur === 0.69 && c.totale === 28.2, JSON.stringify(c));
  const d = st(201);
  check('Costo: 201 CNY, oltre soglia: WeChat 3% sull\'intero importo = 6,03 CNY = 0,83 EUR', d.wechat.pct === 3 && d.wechat.cny === 6.03 && d.wechat.eur === 0.83 && d.controvalore === 27.65, JSON.stringify(d));
  check('Costo: 201 CNY, la carta si calcola sul totale compresa la commissione WeChat (2,5% di 28,48 = 0,71), totale 29,19', d.carta.base === 28.48 && d.carta.eur === 0.71 && d.totale === 29.19 && Math.round((d.controvalore + d.wechat.eur + d.carta.eur) * 100) === Math.round(d.totale * 100));
  check('Costo: 200,01 CNY è già oltre la soglia', st(200.01).wechat.pct === 3 && st(200.004).wechat.pct === 0);
  const e = st(201, { wechat_esente: true });
  check('Costo: 201 CNY con esenzione promozionale: WeChat 0, solo carta (0,69), totale 28,34', e.wechat.esente && e.wechat.eur === 0 && e.carta.eur === 0.69 && e.totale === 28.34, JSON.stringify(e));
  check('Costo: 1000 CNY con esenzione = carta diretta', st(1000, { wechat_esente: true }).totale === st(1000, { wechat: false }).totale);
  const f = M.stimaCosto({ importo: 300, valuta: 'MOP', unita_per_1_eur: 9, carta_pct: 2.5, wechat: true });
  check('Costo: la regola WeChat dei 200 vale solo in CNY (in MOP non si applica, lo dice)', f.wechat.applicabile === false && f.wechat.eur === 0 && f.totale === 34.16, JSON.stringify(f));
  check('Costo: commissione carta configurabile (0% e 1,75%)', st(90, { carta_pct: 0 }).totale === 12.38 && st(90, { carta_pct: 1.75 }).carta.eur === 0.22);
  check('Costo: senza tasso, importo non valido, in EUR o percentuale assurda: nessuna stima', [st(NaN), st(-1), st(90, { unita_per_1_eur: 0 }), st(90, { carta_pct: -1 }), st(90, { carta_pct: 'x' }), M.stimaCosto({ importo: 10, valuta: 'EUR', unita_per_1_eur: 1 })].every(x => x === null)); }

// ---------- 1.5: schede gastronomiche ----------
import { createRequire } from 'module';
const { conGastronomia } = createRequire(import.meta.url)('./gastro-dati.cjs');
const demoG = () => conGastronomia(demo());
check('1.5: la demo dell\'app resta 1.4, senza piatti', demo().versione === '1.4' && !('piatti' in demo()));
{
  const v = valida(demoG());
  check('1.5: archivio di prova con la scheda gastronomica valido, senza avvisi', v.ok && v.avvisi.length === 0, (v.errori || []).concat(v.avvisi || []).join(' | '));
  const a = v.archivio, p = M.guideDishes(a, 'G04');
  check('1.5: i piatti sono divisi per ruolo, mai mescolati', p.ordine.map(d => d.piatto_id).join() === 'D01,D02,D03,D04,D05' && p.alternative.map(d => d.piatto_id).join() === 'D06' && p.catalogo.map(d => d.piatto_id).join() === 'D07,D08,D09');
  check('1.5: prezzi e importi diventano numeri', p.ordine[0].prezzo === 68 && p.ordine[3].prezzo === null && M.guideOf(a, 'G04').voucher_importo === 178 && M.guideOf(a, 'G04').budget_importo === 216);
  check('1.5: le guide normali non hanno formato e non hanno piatti', ['G01', 'G02', 'G03'].every(id => !M.isGastro(M.guideOf(a, id)) && M.guideDishes(a, id).ordine.length === 0));
  check('1.5: foto dei piatti e voucher fra le immagini richieste dal pacchetto', ['M08', 'M09', 'M10', 'M11', 'M12', 'M13'].every(id => M.mediaRequired(a).some(m => m.media_id === id)));
  check('1.5: prezzo formattato con il simbolo', M.fmtPrezzo(68, 'CNY') === '¥68' && M.fmtPrezzo(9.5, 'MOP') === 'MOP$9,50' && M.fmtPrezzo(5, 'THB') === '5 THB' && M.fmtPrezzo(null, 'CNY') === '');
  { const v2 = valida(JSON.parse(JSON.stringify(a))); check('1.5: l\'archivio già normalizzato (backup, sincronizzazione) si rilegge identico', v2.ok && v2.avvisi.length === 0 && JSON.stringify(v2.archivio) === JSON.stringify(a)); }
  const err = (mod, testo) => { const r = demoG(); mod(r); const x = valida(r); return !x.ok && !x.eccezione && x.errori.some(e => e.includes(testo)); };
  check('1.5: piatto senza piatto_id rifiutato', err(r => { r.piatti[0].piatto_id = ''; }, 'manca piatto_id'));
  check('1.5: piatto_id duplicato rifiutato', err(r => { r.piatti[1].piatto_id = 'D01'; }, 'duplicato'));
  check('1.5: piatto con guida inesistente rifiutato', err(r => { r.piatti[0].guida_id = 'G99'; }, 'inesistente'));
  check('1.5: ruolo vuoto o sbagliato rifiutato (mai nella lista sbagliata)', err(r => { r.piatti[0].ruolo = ''; }, 'ruolo') && err(r => { r.piatti[0].ruolo = 'consigliato'; }, 'ruolo'));
  check('1.5: piatto senza nome originale rifiutato', err(r => { r.piatti[0].nome_originale = ''; }, 'nome_originale'));
  check('1.5: ordine non numerico rifiutato', err(r => { r.piatti[0].ordine = 'primo'; }, 'non numerico'));
  check('1.5: "piatti" non elenco rifiutato senza eccezioni', err(r => { r.piatti = { a: 1 }; }, '"piatti" deve essere un elenco'));
  const avv = (mod, testo) => { const r = demoG(); mod(r); const x = valida(r); return x.ok && x.avvisi.some(e => e.includes(testo)) ? x.archivio : null; };
  { const x = avv(r => { r.piatti[0].prezzo = 'sessantotto'; }, 'non numerico'); check('1.5: prezzo non numerico: avviso, prezzo ignorato', !!x && x.piatti[0].prezzo === null); }
  { const x = avv(r => { r.piatti[0].valuta = ''; }, 'senza valuta'); check('1.5: prezzo senza valuta: avviso, non mostrato', !!x && x.piatti[0].prezzo === null); }
  { const x = avv(r => { r.piatti[0].prezzo = '68,5'; }, 'x') || valida((() => { const r = demoG(); r.piatti[0].prezzo = '68,5'; return r; })()).archivio; check('1.5: prezzo con la virgola accettato', x.piatti[0].prezzo === 68.5); }
  { const x = avv(r => { r.piatti[0].immagine = 'M99'; }, 'inesistente'); check('1.5: immagine del piatto inesistente: avviso, riga senza foto', !!x && x.piatti[0].immagine === ''); }
  { const x = avv(r => { r.piatti[0].voucher = 'gratis'; }, 'non riconosciuto'); check('1.5: voucher del piatto sconosciuto: avviso, ignorato', !!x && x.piatti[0].voucher === ''); }
  { const x = avv(r => { r.piatti[5].sostituisce = 'D99'; }, 'sostituisce'); check('1.5: "sostituisce" inesistente: avviso, ignorato', !!x && x.piatti[5].sostituisce === ''); }
  { const x = avv(r => { r.guide[3].formato = 'bar'; }, 'formato'); check('1.5: formato sconosciuto: avviso, guida normale', !!x && x.guide[3].formato === ''); }
  { const x = avv(r => { r.guide[3].formato = ''; }, 'non verranno mostrati'); check('1.5: piatti su una guida non gastronomica: avviso', !!x); }
  { const x = avv(r => { r.guide[3].voucher_immagine = 'M99'; }, 'voucher'); check('1.5: immagine del voucher inesistente: avviso, ignorata', !!x && x.guide[3].voucher_immagine === ''); }
  { const x = avv(r => { r.media[7].natura = 'vera'; }, 'natura'); check('1.5: natura del media sconosciuta: avviso, ignorata', !!x && x.media[7].natura === ''); }
  { const x = avv(r => { r.versione = '1.4'; }, 'precedente alla 1.5'); check('1.5: piatti in un archivio 1.4: avviso esplicito', !!x); }
  { const r = demoG(); r.versione = '1.4'; delete r.piatti; r.guide = r.guide.filter(g => g.guida_id !== 'G04'); r.guide_sezioni = r.guide_sezioni.filter(z => z.guida_id !== 'G04'); r.collegamenti = r.collegamenti.filter(l => l.riferimento_id !== 'G04'); r.attivita.find(a => a.attivita_id === 'A05').guida_id = '';
    const x = valida(r); check('1.5: un archivio 1.4 senza novità resta valido e senza piatti', x.ok && x.archivio.piatti.length === 0 && x.archivio.guide.every(g => g.formato === '' && g.voucher_importo === null)); }
  { const r = demoG(); r.piatti[0].nome_it = '<img src=x onerror=alert(1)>'; r.piatti[0].extra = { a: 1 }; const x = valida(r); check('1.5: campi sconosciuti dei piatti scartati, testo tenuto come testo', x.ok && !('extra' in x.archivio.piatti[0]) && typeof x.archivio.piatti[0].nome_it === 'string'); }
}

console.log(out.join('\n'));
const f = out.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${out.length - f}/${out.length} superati`);
process.exit(f ? 1 : 0);
