// Archivio di prova per la revisione usabilità 02 (schema 1.6): tutto inventato, costruito sopra la demo 1.4.
// Uso: const a = require('./dati16.cjs').conRevisione02(demo);  const pk = require('./dati16.cjs').pacchettoConPagine(pacchettoDemo);
const PROCEDURA = `1) Aprire l'app di prova e cercare il luogo.
> 示例历史街区 | Quartiere storico (demo)
2) Scegliere data e fascia oraria.
> Sabato 28 novembre 10:00–12:00 | Data e fascia scelte
3) Indicare i biglietti.
- Adulti: 2
- Minori sopra 1,30 m: 1
4) Confermare e salvare lo screenshot.
> 400-000-0000 | Telefono assistenza (inventato)`;
const IMPOSTAZIONI = `## Impostazioni → Cellulare
Linea dati selezionata = eSIM Prova
Consenti cambio dati cellulare = OFF
## SIM principale
Attiva = ON
Roaming dati = OFF
## eSIM Prova
Attiva = ON
Roaming dati = ON
> apn.demo | APN, solo se richiesto`;
const ELENCO = `* Negozio Uno | 示例店一 | 1A005 | Ala A, vicino all'ingresso | Design e oggetti (demo)
Negozio Due || 1C071 || Collezionabili (demo)
Negozio Tre | 示例店三 | 1B010 | Ala B | Tè e dolci (demo)`;
function conRevisione02(demo) {
  const a = JSON.parse(JSON.stringify(demo));
  a.versione = '1.6';
  const att = id => a.attivita.find(x => x.attivita_id === id);
  // media: pagine dei documenti (stessi byte delle immagini demo, identificativi nuovi di tipo documento)
  a.media.push(
    { media_id: 'M20', tipo: 'documento', file: 'doc/volo-p1.png', didascalia: 'Biglietto volo DEMO — pagina 1 di 2', testo_alternativo: '', fonte: 'Documento proprio (demo)', attribuzione: '', natura: 'originale' },
    { media_id: 'M21', tipo: 'documento', file: 'doc/volo-p2.png', didascalia: 'Biglietto volo DEMO — pagina 2 di 2', testo_alternativo: '', fonte: 'Documento proprio (demo)', attribuzione: '', natura: 'originale' },
    { media_id: 'M22', tipo: 'documento', file: 'doc/hotel-d1-cn.png', didascalia: 'Voucher hotel CN (demo)', testo_alternativo: '', fonte: 'Documento proprio (demo)', attribuzione: '', natura: 'originale' },
  );
  // documenti: DOC1 con pagine (copia), DOC2 solo online (titolo valido), DOC3 voucher dell'hotel con pagina, DOC4 senza nulla
  Object.assign(a.documenti.find(d => d.documento_id === 'DOC1'), { pagine: 'M20, M21', validita: 'copia', accesso_originale: 'Il biglietto valido sta nell\'app della compagnia (demo) → Le mie prenotazioni.', stato_file_locale: '' });
  Object.assign(a.documenti.find(d => d.documento_id === 'DOC2'), { validita: 'titolo', stato_file_locale: '' });
  a.documenti.push(
    { documento_id: 'DOC3', data: '', tipo: 'hotel', titolo: 'Voucher hotel CN (DEMO)', nome_file_locale: 'hotel-d1-cn.png', url_drive: '', dettagli_fonte: '', stato_file_locale: '', pagine: 'M22', validita: 'titolo', accesso_originale: '' },
    { documento_id: 'DOC4', data: '2026-12-03', tipo: 'volo', titolo: 'Carta d\'imbarco DEMO', nome_file_locale: '', url_drive: '', dettagli_fonte: '', stato_file_locale: 'Da scaricare al check-in', pagine: '', validita: '', accesso_originale: '' },
  );
  // attività: intestazione del servizio, frasi, compiti, marcatori nel testo, sezione di destinazione, guida aggiuntiva
  Object.assign(att('A01'), { servizio: 'XY123', luogo_partenza: 'Città A', luogo_arrivo: 'Città B', ora_servizio: '13:40', ora_servizio_stato: 'da verificare',
    frasi: 'F04, F10', compiti: 'T4, T3', descrizione: 'Arrivo finale il giorno dopo alle 19:30.\n**Da chiedere:** posti vicini e pasto senza arachidi.',
    info_pratiche: '## Prima di partire\n- Passaporti a portata di mano\n- Power bank in cabina\nControllo bagaglio: 23 kg a testa.', avvertenze: 'Imbarco chiuso 20 minuti prima della partenza.', guide_extra: 'G05' });
  Object.assign(att('A04'), { sezione_id: 'GS90', frasi: 'F01', compiti: '' });
  Object.assign(att('A08'), { info_pratiche: 'Prenotazione dal sito del gestore (demo).' });
  Object.assign(att('A16'), { documenti: 'DOC4', servizio: 'ZZ9', luogo_partenza: 'Città B', luogo_arrivo: 'Sanya (demo)', ora_servizio: '09:10', ora_servizio_stato: 'verificata' });
  Object.assign(att('A02'), { luogo_partenza: 'Aeroporto', luogo_arrivo: 'Hotel Dimostrativo Fiume' });
  Object.assign(att('A13'), { guide_extra: 'G05, G99' });   // G99 inesistente: avviso, ignorata
  // collegamento con etichetta propria (va nel corpo della card) e link Drive di tipo documento
  a.collegamenti.push(
    { collegamento_id: 'L70', riferimento_tipo: 'attivita', riferimento_id: 'A08', etichetta: 'Prenota sul sito del gestore (demo)', tipo: 'prenotazione', url: 'https://example.org/prenota', richiede_rete: 'si', descrizione: '' },
    { collegamento_id: 'L71', riferimento_tipo: 'documento', riferimento_id: 'DOC1', etichetta: 'PDF originale (demo)', tipo: 'documento', url: 'https://example.org/volo.pdf', richiede_rete: 'si', descrizione: '' },
  );
  // giornata con guida in testa (Menu delle coccole, demo)
  a.giorni.find(g => g.data === '2026-12-04').guida_id = 'G03';
  a.giorni.find(g => g.data === '2026-12-05').guida_id = 'G03';
  a.guide.find(g => g.guida_id === 'G03').etichetta_accesso = 'Menu delle coccole (demo)';
  a.guide.find(g => g.guida_id === 'G03').immagine = 'M04';   // stessa immagine citata anche dall'introduzione: va mostrata una volta sola
  a.guide.find(g => g.guida_id === 'G01').etichetta_accesso = 'Guida al quartiere';
  a.guide.push({ guida_id: 'G05', titolo: 'eSIM di prova (DEMO)', immagine: '', nome_locale: '', indirizzo: '', indirizzo_locale: '', stato_indirizzo: '', coordinate: '', sistema_coordinate: '', fonti: 'Inventato', verificato_il: '', etichetta_accesso: 'Guida eSIM' });
  a.guide_sezioni.push(
    { sezione_id: 'GS90', guida_id: 'G01', ordine: 20, tipo: 'procedura', titolo: 'Prenotare la visita (demo)', testo: PROCEDURA, media: '', frasi: 'F04', compiti: 'T6' },
    { sezione_id: 'GS91', guida_id: 'G01', ordine: 0, tipo: 'accesso', titolo: 'Come si entra', testo: 'Ingresso con **passaporto** e QR della prenotazione.\n- QR dinamico: si genera nell\'app (demo) il giorno stesso\n- Mostrare la copia solo se chiesta', media: '', frasi: '', compiti: '' },
    { sezione_id: 'GS92', guida_id: 'G01', ordine: 30, tipo: 'condizioni', titolo: '', testo: 'Rimborso solo entro 24 ore. Nessun cambio data.', media: '', frasi: '', compiti: '' },
    { sezione_id: 'GS93', guida_id: 'G01', ordine: 25, tipo: 'elenco', titolo: '1F — negozi scelti (demo)', testo: ELENCO, media: '', frasi: '', compiti: '' },
    { sezione_id: 'GS94', guida_id: 'G05', ordine: 1, tipo: 'impostazioni', titolo: 'Interruttori sull\'iPhone', testo: IMPOSTAZIONI, media: '', frasi: '', compiti: 'T5' },
    { sezione_id: 'GS95', guida_id: 'G05', ordine: 2, tipo: 'procedura', titolo: 'Attivazione', testo: '1) All\'atterraggio togliere la modalità aereo.\n2) Attendere la rete.\n> apn.demo | APN', media: '', frasi: '', compiti: '' },
  );
  // hotel D1: blocco prenotazione strutturato e voucher CN come documento
  Object.assign(a.hotel.find(h => h.hotel_id === 'D1'), { documenti: 'DOC3', check_in_ora: '14:00', check_out_ora: '12:00', camera: 'Doppia con letto aggiunto (demo)', colazione: 'Due colazioni incluse', extra: 'Terza colazione: 28 CNY, da confermare',
    pagamento: 'Pagato 140,20 € (demo)', prenotazione_numero: 'DEMO-PREN-0001', conferma_numero: 'DEMO-CONF-0002', servizi_inclusi: 'Tè pomeridiano per due\nServizio maggiordomo 24h', richieste: 'Camera per tre, non fumatori\nPrenotare il ristorante per il 28', frasi: 'F04, F09', cancellazione: 'Gratuita fino al giorno prima alle 18:00; poi una notte di penale.' });
  return a;
}
// Pacchetto immagini con le pagine dei documenti: stessi byte di immagini già presenti nella demo, con identificativi nuovi.
function pacchettoConPagine(pk) {
  const p = JSON.parse(JSON.stringify(pk));
  const copia = (da, a) => { const m = { ...p.immagini.find(x => x.media_id === da), media_id: a }; p.immagini.push(m); p.manifesto.push({ media_id: a, sha256: m.sha256 }); };
  copia('M06', 'M20'); copia('M07', 'M21'); copia('M04', 'M22');
  return p;
}
module.exports = { conRevisione02, pacchettoConPagine, PROCEDURA, IMPOSTAZIONI, ELENCO };

// 0.13.0, revisione dell'usabilità dopo il collaudo: casi inventati per colazione, tour con tre orari, tassista di un trasferimento,
// guida di un treno con procedura illustrata e avvertenza, biglietto valido e conferma di consultazione. Sopra conRevisione02.
const PROCEDURA_TRENO = `1) Entra nella stazione
[M07]
Controllo bagagli e passaporto all'ingresso.
2) Cerca il nostro tornello
[M06]
Cerca il numero **ZZ8009** sul tabellone delle partenze.
> 请问ZZ8009次列车的检票口在哪里？ | Dov'è il tornello del treno ZZ8009?
3) Accedi al binario
Usa il passaporto. Se il tornello automatico non lo riconosce, cerca il varco assistito.
> 人工通道 | Varco con assistenza del personale`;
function conRevisione03(demo) {
  const a = JSON.parse(JSON.stringify(demo));
  const att = id => a.attivita.find(x => x.attivita_id === id);
  // colazione: scheda semplice, orario del buffet non ancora noto
  a.attivita.push({ attivita_id: 'A30', data: '2026-11-28', ora_inizio: '08:00', ora_fine: '', fascia: '', ordine: 0, titolo: 'Colazione in hotel', descrizione: '', localita: 'Guangzhou', tipo: 'ristorante', stato_prenotazione: 'non necessario', documenti: '', nome_locale: '', indirizzo_locale: '', stato_indirizzo: '', immagine: '', guida_id: '', indicazioni: '', info_pratiche: '', avvertenze: '', indirizzo: '', coordinate: '', sistema_coordinate: '', ora_servizio: '', ora_servizio_stato: 'da verificare' });
  // tour: arrivo 10:15, inizio 10:30, fine 13:00; punto d'incontro nelle indicazioni; biglietto valido + conferma di consultazione
  Object.assign(att('A08'), { titolo: 'Tour tecnologico (demo)', ora_inizio: '10:15', ora_fine: '13:00', ora_servizio: '10:30', ora_servizio_stato: 'verificata', localita: 'Guangzhou', indicazioni: 'Metro Esempio · Uscita D1 (demo)', descrizione: 'Tour in inglese con guida locale (demo).', documenti: 'DOC6, DOC5', stato_prenotazione: 'pagato', nome_locale: '示例科技园', indirizzo_locale: '广州市示例区科技路99号', stato_indirizzo: 'verificato' });
  a.media.push(
    { media_id: 'M23', tipo: 'documento', file: 'doc/tour-qr.png', didascalia: 'Voucher del tour con QR (demo)', testo_alternativo: '', fonte: 'Documento proprio (demo)', attribuzione: '', natura: 'originale' },
    { media_id: 'M24', tipo: 'foto', file: 'foto/stazione-demo.png', didascalia: 'Ingresso di una stazione (esempio generico)', testo_alternativo: '', fonte: 'Fotografia di repertorio (demo)', attribuzione: 'repertorio.demo', natura: 'illustrativa' },
  );
  a.documenti.push(
    { documento_id: 'DOC5', data: '2026-11-29', tipo: 'voucher', titolo: 'Voucher del tour (QR)', nome_file_locale: '', url_drive: '', dettagli_fonte: '', stato_file_locale: '', pagine: 'M23', validita: 'titolo', accesso_originale: '' },
    { documento_id: 'DOC6', data: '2026-11-29', tipo: 'conferma', titolo: 'Conferma della prenotazione del tour', nome_file_locale: '', url_drive: '', dettagli_fonte: '', stato_file_locale: '', pagine: 'M20', validita: 'copia', accesso_originale: 'Il titolo valido è il voucher con QR, qui accanto.' },
  );
  // trasferimento con percorso nella località: il tassista deve mostrare solo l'arrivo
  Object.assign(att('A02'), { localita: 'Aeroporto (demo) → Hotel Dimostrativo Fiume', nome_locale: '示例河畔酒店', indirizzo_locale: '广州市示例区江边路1号', stato_indirizzo: 'verificato', luogo_partenza: 'Aeroporto (demo)', luogo_arrivo: 'Hotel Dimostrativo Fiume', indicazioni: 'Taxi ufficiali all\'uscita B (demo).' });
  // treno: guida con intestazione del servizio, accesso, procedura illustrata, avvertenza e condizioni
  Object.assign(att('A10'), { guida_id: 'G06', servizio: 'ZZ8009', luogo_partenza: 'Stazione Est (demo)', luogo_arrivo: 'Città B (demo)', ora_servizio: '11:00', ora_servizio_stato: 'verificata', ora_inizio: '10:20', ora_fine: '11:57', nome_locale: '示例东站', descrizione: 'Prima classe · 3 passeggeri (demo).' });
  a.guide.push({ guida_id: 'G06', titolo: 'Il nostro treno per Città B (DEMO)', immagine: '', nome_locale: '', indirizzo: '', indirizzo_locale: '', stato_indirizzo: '', coordinate: '', sistema_coordinate: '', fonti: 'Inventato', verificato_il: '', etichetta_accesso: 'Come prendere il treno' });
  a.guide_sezioni.push(
    { sezione_id: 'GS60', guida_id: 'G06', ordine: 1, tipo: 'accesso', titolo: '', testo: '## Tornello di imbarco\nDa individuare sul tabellone cercando il treno ZZ8009.\n## Da portare\nI tre passaporti originali.', media: '', frasi: '', compiti: '' },
    { sezione_id: 'GS61', guida_id: 'G06', ordine: 2, tipo: 'procedura', titolo: 'Come prendere il treno', testo: PROCEDURA_TRENO, media: 'M07,M06,M24', frasi: '', compiti: '' },
    { sezione_id: 'GS62', guida_id: 'G06', ordine: 3, tipo: 'avvertenze', titolo: 'Prima di partire', testo: 'Il biglietto è nominativo: senza il passaporto originale non si sale (demo).', media: '', frasi: '', compiti: '' },
    { sezione_id: 'GS63', guida_id: 'G06', ordine: 4, tipo: 'condizioni', titolo: '', testo: 'Cambio data solo prima della partenza. Nessun rimborso dopo (demo).', media: '', frasi: '', compiti: '' },
    { sezione_id: 'GS64', guida_id: 'G06', ordine: 5, tipo: 'procedura', titolo: 'Immagine sconosciuta (demo)', testo: '1) Passo con immagine inesistente\n[M99]\nResta il testo.', media: '', frasi: '', compiti: '' },
    // guida della spiaggia: "come funziona" aperto sotto l'introduzione
    { sezione_id: 'GS65', guida_id: 'G03', ordine: 0, tipo: 'descrizione', titolo: '', testo: 'Una giornata senza programma, fra spiaggia e piscina (demo).', media: 'M04', frasi: '', compiti: '' },
    { sezione_id: 'GS66', guida_id: 'G03', ordine: 1, tipo: 'come_funziona', titolo: 'Come funziona', testo: 'Teli e lettini si prendono al chiosco mostrando la tessera della camera (demo).', media: '', frasi: '', compiti: '' },
  );
  return a;
}
function pacchettoConPagine03(pk) {
  const p = pacchettoConPagine(pk);
  const copia = (da, a) => { const m = { ...p.immagini.find(x => x.media_id === da), media_id: a }; p.immagini.push(m); p.manifesto.push({ media_id: a, sha256: m.sha256 }); };
  copia('M07', 'M23'); copia('M05', 'M24');
  return p;
}
module.exports = { ...module.exports, conRevisione03, pacchettoConPagine03, PROCEDURA_TRENO };
