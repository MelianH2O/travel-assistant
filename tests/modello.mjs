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
check('Schemi accettati: 1.0 e 1.1 (non 1.2)', M.SCHEMA_SUPPORTATI.join(',') === '1.0,1.1');
{ const r = demo(); r.versione = '1.2'; check('Archivio 1.2 rifiutato dalla 0.4.0 con messaggio chiaro', !M.validateArchive(r).ok); }

console.log(out.join('\n'));
const f = out.filter(l => l.startsWith('FAIL')).length;
console.log(`\n${out.length - f}/${out.length} superati`);
process.exit(f ? 1 : 0);
