# Test

`bash tests/run.sh` esegue, in ordine:

1. `tools/verifica-pubblicazione.mjs`: nessun dato reale o backup nel repository.
2. `modello.mjs`: validazione degli archivi, date, cambi, commissioni, regole di unione (194 controlli).
3. `regressione.cjs`: le funzioni collaudate su iPhone (offline, riapertura, tassista, convertitore, spese, import, JSON non validi, backup, CSV, traduttore, frasi personali) (27).
4. `sicurezza.cjs`: i rilievi della revisione della 0.2.1 (import malevoli, cambi, backup, doppio salvataggio, CSV, controllo pre-pubblicazione, dalla 0.12.0 anche sulle immagini dimostrative). Usa il backup prodotto da `regressione.cjs` (33).
5. `ux.cjs`: Home viaggio, spesa rapida, archivi 1.0, tema scuro e testo grande (42).
6. `preparazione.cjs`: bagagli, cose da fare, scadenze (50).
7. `novanta.cjs`: 0.9.0, bagagli in due viste e spunte coerenti, intestazione fissa, programma, natura delle scadenze, file del calendario (46).
8. `revisione.cjs`: revisione UX, navigazione, database presenti (67).
9. `famiglia.cjs`: scambio manuale fra telefoni e regole di unione (78).
10. `sincronizzazione.cjs`: sincronizzazione con servizio simulato (35).
11. `sos.cjs`: 0.9.2, protocolli e tendine delle Emergenze (63).
12. `guide.cjs`: 0.10.0, card del Programma nelle tre varianti, associazione fra attività e hotel compresi i casi ambigui, guida interna a tendine, pacchetti immagini validi, danneggiati, di un altro viaggio, più vecchi e incrementali (114).
13. `convertitore.cjs`: 0.10.1, costo effettivo stimato: caso reale da 90 CNY, 200 e 201 CNY, esenzione WeChat, carta diretta e altra carta, altre valute, nessun ricalcolo delle spese, archivio e backup invariati, online e poi offline; 0.10.2: commissioni nelle spese nuove per metodo, correzione del metodo, spese vecchie mai ricalcolate (38).
14. `service-worker.cjs`: aggiornamento reale dalla 0.2.1 alla versione corrente con dati presenti, aggiornamento durante una spesa, installazione fallita (13).
15. `aggiornamento.cjs`: dalla 0.9.1 pubblicata alla versione corrente con spese, spunte e identità presenti; aggiornamento interrotto; vecchia finestra aperta; ritorno alla 0.9.1 (34).
16. `gastronomia.cjs`: 0.11.0, schede gastronomiche: struttura fissa, ordine e alternative separati, catalogo in tendina, piatti con e senza fotografia, dettaglio e ingrandimento, voucher senza rete, guide normali e Programma identici fra archivio 1.4 e 1.5, rifiuto del 1.5 da parte della 0.10.2, generatore con 1024 px come limite massimo per i piatti, senza ingrandimenti né ricompressioni di immagini già pronte, mappe e voucher alti e stretti non rimpiccioliti (61). L'archivio di prova è la demo più `gastro-dati.cjs`; la demo dell'app resta 1.4.

17. `revisione02.cjs`: 0.12.0, revisione usabilità 02 (schema 1.6): validazione dei campi nuovi e dei riferimenti, lettura dei campi 1.6 anche in un archivio 1.5 con avviso, rifiuto del 1.6 da parte della 0.11.0, card come tendine con riga del servizio, azioni, frasi e checklist dalla card, visore dei documenti con pagine e distinzione titolo/copia, collegamenti con etichetta, guida aperta sulla sezione collegata, sezioni accesso/procedura/impostazioni/elenco con i marcatori, guida del giorno (Menu delle coccole), blocco prenotazione dell'hotel con copia, scheda gastronomica compatta, tema scuro e testo grande, sicurezza dei marcatori, orario principale etichettato, voucher "da importare", interruttori illustrativi, nessun doppio accesso alla guida del giorno (80). L'archivio di prova è la demo più `gastro-dati.cjs` e `dati16.cjs`; la demo dell'app resta 1.4.

18. `revisione03.cjs`: 0.13.0, revisione dell'usabilità dopo il collaudo reale: etichette degli orari per natura, finestra e durata del servizio, scheda semplice della colazione, ristorante che apre il menu dalla testa della card e dal pulsante principale, "Da sapere", indirizzo non ripetuto, tour con ritrovo/inizio/fine e biglietto valido aperto direttamente (la conferma fra i Documenti), visore con "Titolo valido" e "Copia di consultazione", Tassista con la sola destinazione e "Copia destinazione", guida del treno con blocco del servizio, avvertenza, procedura aperta con immagini dentro i passi e fonte sull'immagine, immagine inesistente tolta, guida del giorno con "Come funziona" aperto, tema scuro e testo grande, sicurezza del marcatore immagine (53). Dati in `dati16.cjs` (`conRevisione03`). `anteprime-0.13.cjs` (fuori dalla suite) genera le anteprime della 0.13.0.

Totale alla 0.13.1: 994 controlli (933 alla 0.12.0). Durata: circa dieci minuti. Prima di lanciarla non devono esserci altri server sulle porte 8766 e 8767.

I file di prova (archivi malevoli, backup) vengono generati in una cartella temporanea a partire dalla demo: non stanno nel repository.
Playwright serve solo per i test e non fa parte dell'app.
I test usano un orologio fisso (28/11/2026, ore 10 a Shanghai), quindi non dipendono dal giorno in cui girano.
`anteprime.cjs` (fuori dalla suite) salva le schermate della home in chiaro e scuro.
I test girano su Chromium con profilo iPhone, non su Safari: il collaudo sul telefono resta necessario.
