# Test

`bash tests/run.sh` esegue, in ordine:

1. `tools/verifica-pubblicazione.mjs`: nessun dato reale o backup nel repository.
2. `regressione.cjs`: le funzioni collaudate su iPhone (offline, riapertura, tassista, convertitore, spese, import, JSON non validi, backup, CSV, traduttore, frasi personali).
3. `sicurezza.cjs`: i rilievi della revisione della 0.2.1 (import malevoli, cambi, backup, doppio salvataggio, CSV, controllo pre-pubblicazione).
4. `ux.cjs`: Home viaggio (attività scelta dall'ora, aggiornamento automatico, fasce, giornata libera, trasferimenti, prima e dopo il viaggio, niente scorrimento su iPhone 13/14), spesa rapida, archivi 1.0, tema scuro e testo grande.
6. `novanta.cjs`: 0.9.0, bagagli in due viste e spunte coerenti, intestazione fissa, programma, natura delle scadenze, cose da fare per giorno, file del calendario.
7. `guide.cjs`: 0.10.0, card del Programma nelle tre varianti, guida interna, pacchetti immagini validi, danneggiati, di un altro viaggio, più vecchi e incrementali.
8. `aggiornamento.cjs`: dalla 0.9.1 pubblicata alla versione corrente con spese, spunte e identità presenti; aggiornamento interrotto; vecchia finestra aperta; ritorno alla 0.9.1.
5. `service-worker.cjs`: aggiornamento reale dalla 0.2.1 alla versione corrente con dati presenti, aggiornamento durante una spesa, installazione fallita.

I file di prova (archivi malevoli, backup) vengono generati in una cartella temporanea a partire dalla demo: non stanno nel repository.
Playwright serve solo per i test e non fa parte dell'app.
I test usano un orologio fisso (28/11/2026, ore 10 a Shanghai), quindi non dipendono dal giorno in cui girano.
`anteprime.cjs` (fuori dalla suite) salva le schermate della home in chiaro e scuro.
I test girano su Chromium con profilo iPhone, non su Safari: il collaudo sul telefono resta necessario.
