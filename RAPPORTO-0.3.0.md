# Rapporto di consolidamento 0.3.0

Revisione di partenza: 0.2.1, commit `9a107de`. Ramo: `consolidamento-0.3.0`, **non ancora pubblicato**.
Solo dati dimostrativi. Nessun backend, nessun servizio o dipendenza nuova a runtime.

## Esito in breve

Tutti gli 11 rilievi sono **fondati**: 9 riprodotti con un test automatico che falliva sulla 0.2.1, il rilievo 11 confermato per costruzione e il rilievo 8 in parte. Dopo le correzioni passano **70 controlli su 70**:
- 27 di regressione (quelli della 0.2.1);
- 31 nuovi, uno o più per ogni rilievo;
- 12 sul service worker, compreso l'aggiornamento reale dalla 0.2.1 alla 0.3.0 con dati presenti.

## Rilievi

| # | Rilievo | Esito sulla 0.2.1 | Correzione |
|---|---|---|---|
| 1 | Ripristino da backup su telefono nuovo | **Confermato**: il pulsante non c'era nella schermata iniziale | Pulsante nella schermata iniziale; su telefono vuoto propone "Ripristina tutto" (archivio, spese, frasi personali, tassi manuali) |
| 2 | Sicurezza dei JSON importati | **Confermato**: `lang` non filtrato (un attributo iniettato compariva nel DOM); URL `javascript:` accettato e reso cliccabile; elemento `null` in `documenti` accettato | Normalizzazione completa: solo campi noti, convertiti in testo. Allowlist dei protocolli `https: shortcuts: tel: mailto:`, controllata in validazione e di nuovo al momento di mostrare il link. Codici lingua validati (BCP 47 semplificato), anche alla lettura. Nomi dei campi lingua validati. Struttura di documenti, contatti, collegamenti, lingue, frasi e traduttore validata, con duplicati di `frase_id` rifiutati |
| 3 | Tassi manuali e coerenza dei cambi | **Confermato**: il tasso manuale del viaggio demo si applicava al nuovo viaggio; EUR=2, valuta doppia e "Infinity" erano accettati | Tassi manuali salvati per `id_viaggio`. Precedenza: il manuale vale finché l'archivio non porta un tasso con data uguale o più recente, e l'interfaccia lo segnala. EUR deve valere 1; valute doppie, valori non finiti e date non valide sono rifiutati. I tassi manuali della 0.2 vengono assegnati al viaggio attivo al momento dell'aggiornamento (testato) |
| 4 | Backup segnato come fatto troppo presto | **Confermato**: download annullato, ma il backup risultava fatto | "Esportazione avviata" e "backup confermato" sono distinti; conta solo dopo "Sì, salvato". L'avviso delle spese non salvate si basa sul backup confermato |
| 5 | Doppio tocco su "Salva" | **Confermato**: due tocchi creavano due spese | Identificativo fissato all'apertura del modulo, scrittura idempotente, blocco durante il salvataggio. Test: tre tocchi danno una sola spesa |
| 6 | `validateBackup` debole | **Confermato**: accettava data "banana", valuta "xx" e id duplicati | Verifica di `app`, `versione_backup`, id univoci, date reali, ore, valute ISO, importi e tassi finiti, tipo di spesa, `modificata_il`, frasi personali e tassi manuali. Il ripristino avviene in **una sola transazione IndexedDB** su entrambi gli archivi: o tutto o niente. I backup della 0.2 restano compatibili (testato) |
| 7 | Avviso in modalità tassista | **Confermato** | Banner rosso "Indirizzo NON verificato" se lo stato non dice esplicitamente verificato o confermato |
| 8 | Validazione delle date e data nel fuso | **Confermato in parte**: "2026-02-30" era accettata. Il formato `en-CA` non ha mai sbagliato nei test, ma è una dipendenza fragile | Date validate come date reali ovunque: archivio, hotel, documenti, cambi, backup. Data e ora nel fuso calcolate con `formatToParts`, con `hourCycle: 'h23'`: corregge anche il rischio di un'ora "24:xx" |
| 9 | Formule nel CSV | **Confermato**: `=HYPERLINK(…)` restava una formula anche tra virgolette | Apostrofo davanti ai testi che iniziano con `= + - @` o con tab/a capo |
| 10 | Service worker | **Confermato un difetto**: al primo avvio la pagina si ricaricava da sola, perché `clients.claim` faceva scattare `controllerchange`, anche durante il primo inserimento. Gli altri scenari erano già corretti: con un file mancante l'installazione fallisce senza lasciare cache a metà, e la riapertura offline conserva i dati | Ricarica solo dopo "Aggiorna". "Aggiorna" è bloccato se c'è una spesa non salvata. Nuova voce "Pronta offline: sì/no" in Archivio e backup |
| 11 | Pubblicazione accidentale di dati reali | **Confermato per costruzione**: `.gitignore` non ferma un file rinominato | `tools/verifica-pubblicazione.mjs`, senza dipendenze. Blocca backup e archivi non dimostrativi anche rinominati, CSV, PDF, XLSX, email, numeri di 9 o più cifre, PIN, IBAN e termini privati (dal secret `TERMINI_PRIVATI` o da un file locale escluso da git). Il workflow `pages.yml` pubblica `docs/` solo se il controllo passa |

## Difetto trovato durante la revisione

Il validatore della 0.2 scartava il campo `lingue` dell'archivio, quindi un frasario con lingue personalizzate non funzionava. Ora è conservato e validato.

## Test aggiunti

- `new.js`, 31 controlli: rilievi 1–9 e 11, compresi i casi d'attacco (`javascript:`, `lang` con virgolette, `null`, `Infinity`, date inesistenti, backup malformati e vecchio formato 0.2).
- `swtest.js`, 12 controlli:
  - aggiornamento reale 0.2.1 → 0.3.0 con spesa e tasso manuale presenti;
  - aggiornamento mentre si compila una spesa;
  - riapertura offline dopo l'aggiornamento;
  - installazione fallita per un file mancante, e recupero.
- `e2e2.js`, 27 controlli di regressione.

Esito: 70 controlli su 70 superati, nessun errore JavaScript.

## Limiti residui

- I test girano su Chromium con profilo iPhone, non su Safari/WebKit. Il collaudo sul telefono resta necessario.
- Il workflow protegge il **sito pubblicato**, non il repository: un file committato resta visibile nel repository pubblico. Per questo il controllo va eseguito anche prima di ogni commit. Il workflow entra in funzione solo dopo aver impostato la Source di Pages su "GitHub Actions".
- La cronologia del repository contiene ancora i nomi rimossi dal README nella 0.2.x. Ripulirla richiede una riscrittura della cronologia, da decidere.
- Nel ripristino, per ogni spesa vince la modifica più recente. Una spesa eliminata dopo il backup resta eliminata: è voluto.
- Se l'archivio ha un tasso con la stessa data del tasso manuale, vince l'archivio.
- iOS può ancora liberare spazio in condizioni estreme. La difesa è il backup confermato.

## Verifica su iPhone senza perdita di dati

1. Sulla versione attuale (0.2.1): Archivio e backup › **Esporta backup** e salvalo in File. Annota quante spese ci sono.
2. Pubblicazione: in Settings › Pages imposta Source su **GitHub Actions**, poi il ramo viene unito a `main`. Si può pubblicare anche senza Actions, ma senza il controllo.
3. Apri l'app dall'icona, **non** mentre stai inserendo una spesa. Aspetta il banner e tocca **Aggiorna**.
4. Controlla:
   - Impostazioni mostra **0.3.0**;
   - stesso numero di spese;
   - "Le mie frasi" presenti;
   - Archivio e backup mostra "Pronta offline: sì".
5. Modalità aereo: chiudi e riapri l'app, poi apri spese, tassista e convertitore.
6. Prova "Esporta backup", poi "Sì, salvato": l'ultimo backup confermato si aggiorna.
7. Facoltativo, con un secondo telefono: installa l'app, scegli "Ripristina da backup" dalla schermata iniziale e verifica che tutto venga ripristinato.

## Integrazioni dopo la seconda revisione (ChatGPT)

| Punto | Esito | Modifica |
|---|---|---|
| Controllo anti-pubblicazione anche prima dei commit | Fondato | Hook `.githooks/pre-commit` (si attiva con `git config core.hooksPath .githooks`, già attivo nella mia copia di lavoro). Il workflow esegue il controllo su **ogni** push e pull request, di qualsiasi ramo, e pubblica solo da `main` se passa. Limite: GitHub non può impedire un push a livello di server sul piano gratuito: hook e workflow segnalano, ma non bloccano un push fatto da altrove |
| `addressVerified` con stati espliciti | **Confermato il difetto**: "non ancora verificato" risultava verificato | Valori ammessi `verificato` / `da verificare` / `mancante`; conta come verificato solo `verificato`, ignorando maiuscole, accenti e spazi esterni. Qualsiasi altro testo vale come non verificato |
| Esportazioni 0.2.x non sono backup confermati | Fondato | Alla prima apertura della 0.3.0 l'ultimo backup della 0.2.x viene declassato a "esportazione non confermata": l'app chiede un nuovo backup. Testato nell'aggiornamento reale 0.2.1 → 0.3.0 |
| Test nel repository | Fatto | `tests/` con `run.sh`, che esegue il controllo, la regressione, la sicurezza e il service worker. I file di prova vengono generati al volo dalla demo |

Esito: **72 controlli su 72** (27 di regressione, 32 di sicurezza, 13 sul service worker).
