# Test

`bash tests/run.sh` esegue, in ordine:

1. `tools/verifica-pubblicazione.mjs`: nessun dato reale o backup nel repository.
2. `modello.mjs`: validazione degli archivi, date, cambi, commissioni, regole di unione (194 controlli).
3. `regressione.cjs`: le funzioni collaudate su iPhone (offline, riapertura, tassista, convertitore, spese, import, JSON non validi, backup, CSV, traduttore, frasi personali) (27).
4. `sicurezza.cjs`: i rilievi della revisione della 0.2.1 (import malevoli, cambi, backup, doppio salvataggio, CSV, controllo pre-pubblicazione). Usa il backup prodotto da `regressione.cjs` (32).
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

Totale alla 0.10.0: 784 controlli. Durata: circa dieci minuti. Prima di lanciarla non devono esserci altri server sulle porte 8766 e 8767.

I file di prova (archivi malevoli, backup) vengono generati in una cartella temporanea a partire dalla demo: non stanno nel repository.
Playwright serve solo per i test e non fa parte dell'app.
I test usano un orologio fisso (28/11/2026, ore 10 a Shanghai), quindi non dipendono dal giorno in cui girano.
`anteprime.cjs` (fuori dalla suite) salva le schermate della home in chiaro e scuro.
I test girano su Chromium con profilo iPhone, non su Safari: il collaudo sul telefono resta necessario.
