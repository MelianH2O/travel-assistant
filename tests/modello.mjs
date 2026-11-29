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

console.log(out.join('\n'));
const f = out.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${out.length - f}/${out.length} superati`);
process.exit(f ? 1 : 0);
