# Rapporto — Revisione UX Altrove (0.6.0)

Data: 29/11/2026. Commit di partenza: `cfb6791` (0.5.1, main). Ramo: `altrove-ux-0.6.0`, non unito a main e non pubblicato.
Solo dati dimostrativi. Nessun nome reale nel repository: i partecipanti della demo restano "Persona A/B/C".

## Legenda

- **Implementato**: il codice c'è.
- **Test automatici**: superati in Chromium con profilo iPhone 13 (390x844). Non certificano la PWA su iOS.
- **Da collaudare su iPhone**: prova ancora da fare, sul telefono, dall'icona installata.

## Stato per decisione

| ID | Stato | Che cosa è stato fatto | Da collaudare su iPhone |
|---|---|---|---|
| UX01 | Implementato, test automatici | Nome "Altrove" in titolo, manifest, schermata iniziale, con il sottotitolo. `start_url`, `scope`, nome del database, chiavi e identificativo dei backup invariati. | iOS di norma **non** rinomina l'icona già installata: verificare. Per avere il nome nuovo può servire togliere e riaggiungere l'icona, solo dopo un backup salvato e verificato. |
| UX02 | Implementato, test automatici | Icone 180, 192 e 512 generate dall'SVG approvato, senza angoli arrotondati propri (li applica iOS). | Stessa avvertenza di UX01 per l'icona già installata; resa a dimensione piccola. |
| UX03 | Implementato, **causa non confermata** | Diagnosi dagli screenshot: su iOS 26 la pagina scorreva sotto la barra di stato, che sfuma il contenuto, e la data stava nella fascia sfumata; l'altezza utile dipendeva da `100vh`. Soluzione: guscio fisso, il documento non scorre più; scorre solo il contenuto, che inizia sotto la barra di stato e finisce sopra la barra in basso (non più `position: fixed`). Margini per le aree sicure laterali. | **Decisivo**: su iPhone 17 la data si legge bene, si arriva in fondo a ogni pagina, anche con testo ingrandito, in orizzontale e dopo il ritorno da un'altra app. È un'ipotesi ragionata, non una riproduzione del difetto. |
| UX04 | Implementato, test automatici | SOS in alto a destra, allineato alla riga della data. | Con testo ingrandito. |
| UX05 | Implementato, test automatici | Ordine: Programma, Hotel, **Oggi**, Soldi, Altro. La scheda attiva ha anche una barra in alto, non solo il colore. Regole della Preparazione invariate. | |
| UX06 | Implementato, test automatici | Swipe orizzontale tra le cinque sezioni, nello stesso ordine dei pulsanti. Disattivato: nel modulo spesa, con Tassista o frase a schermo intero, sui campi, sulle strisce che scorrono in orizzontale, entro 28 px dai bordi. Richiede 80 px e un gesto nettamente orizzontale. | Conflitti reali con i gesti di iOS e sensibilità. I test usano eventi di tocco simulati. |
| UX07 | Implementato, test automatici | Tutte le azioni hanno un bordo, le schede informative no; stato premuto e focus visibili. | Leggibilità in chiaro e scuro alla luce del giorno. |
| UX08 | Implementato secondo l'immagine fornita il 29/11 | Quattro scorciatoie con un solo trattamento: fondo giada chiaro, bordo `#96B2A4`, icona giada. Vale in Preparazione e in Viaggio. | |
| UX09 | Implementato, test automatici | "IP" al posto di "App" quando l'archivio contiene il comando (tipo `controllo_ip` oppure etichetta "Controllo IP"). Se manca resta "App": nessun pulsante vuoto. Strumenti resta in Altro e spiega che serve la rete e che non prova la sicurezza di una VPN. | Apertura del Comando Rapido dal pulsante. Il foglio reale deve contenere il comando. |
| UX10 | Implementato, test automatici sul collegamento | Voce "Mappe" in Altro, con `maps://`: apre l'app senza destinazione né posizione. | **Da verificare** che `maps://` apra Mappe dalla PWA installata. |
| UX11 | Implementato nella demo | Tolti dalla demo "CINA – Travel Assistant" e "Apri Comandi Rapidi"; restano Controllo IP e Traduci viaggio. Nel codice non ci sono comandi fissi. | Nel foglio reale la rimozione va fatta nell'export. |
| UX12 | Implementato, test automatici | Pulsante "Non necessario" rimosso. Gli stati "non necessario" già salvati, o in arrivo dal foglio e dai backup, restano leggibili tra le completate e non vengono convertiti. | |
| UX13 | Implementato, test automatici | Bagagli ("Pronti") e Cose da fare ("Completate") in un gruppo richiudibile, chiuso all'inizio; ogni voce si ripristina con un tocco. | |
| UX14 | Implementato, test automatici **con servizio simulato** | Vedi sotto. | **Mai provato contro il servizio vero**: da qui la rete lo blocca. Verificare su iPhone che i tassi compaiano come "online", poi in modalità aereo che restino. Raggiungibilità dalla Cina non nota. |
| UX15 | Implementato, test automatici | Tre pulsanti distinti senza icone, bordo oliva su tutti, attivo oliva pieno, altezza minima 44 punti, nessun taglio con testo ingrandito. | |

## UX14 in dettaglio

- Fonte: ExchangeRate-API, accesso libero, `https://open.er-api.com/v6/latest/EUR`. Nessuna chiave, nessun account, nessun costo. Attribuzione visibile in Soldi › Converti, come chiede il servizio.
- La richiesta è una GET senza parametri, corpo, cookie o referrer. Il servizio vede comunque l'indirizzo IP, come ogni sito.
- Quando: all'avvio, al ritorno in primo piano e al ritorno della rete, ma solo se l'ultimo aggiornamento riuscito ha più di 12 ore; dopo un errore riprova non prima di 15 minuti. C'è anche "Aggiorna i cambi adesso".
- La risposta è accettata solo se ha base EUR e numeri validi; altrimenti viene scartata e non cambia nulla.
- Le spese già salvate conservano il loro tasso: nessun ricalcolo.

### Correzioni del 29/11/2026 (richieste dopo la revisione del codice)

- **Un tasso per valuta.** `cambi_online = { controllato_il, tassi: { VALUTA: { v, data, fonte, scaricato_il } } }`. Ogni valuta conserva l'ultimo tasso valido con la sua data e la sua fonte. L'unione è valuta per valuta: vince la data più recente, a parità di data l'ultimo scarico. Una risposta parziale aggiorna solo le valute valide; una risposta non valida o più vecchia non cancella e non sovrascrive nulla. Il formato provvisorio usato sul ramo prima di questa correzione viene letto e convertito.
- **Nel backup.** `cambi_online` entra nel backup ed è ripristinato nella stessa transazione del resto, con la stessa unione: un backup più vecchio non sovrascrive tassi più recenti, dal backup entrano solo le valute mancanti o più aggiornate. Dopo il ripristino i tassi sono utilizzabili subito, anche senza rete. Un backup con tassi online non validi viene rifiutato per intero; un backup della 0.5, che non li contiene, si ripristina come prima.
- **Precedenza, scritta anche nell'app** (Soldi › Converti, "Quale tasso viene usato"):
  1. manuale, se inserito: il tasso online non lo sostituisce mai. Cede solo a un archivio importato con data uguale o più recente, come nelle versioni precedenti, e la riga lo dice;
  2. online, se non è più vecchio di quello dell'archivio;
  3. archivio.
  Quando vale il manuale e c'è un tasso online, la riga mostra anche il tasso online non usato. Il pulsante per tornare indietro si chiama "Togli il tasso manuale".
- Ogni tasso mostra se è dimostrativo, manuale o online, con fonte e data propria.

## Test automatici eseguiti

`bash tests/run.sh`: controllo anti-pubblicazione superato; 289 controlli su 289 (modello 71, regressione 27, sicurezza 32, ux 42, preparazione 42, revisione 62, service worker 13).
Il service worker è provato nell'aggiornamento alla versione corrente con spese e tasso manuale conservati dalla 0.2.1 (13 su 13). La stessa prova rifatta partendo dalla 0.5.1, cioè dalla versione oggi sui telefoni, dà 12 su 13: l'unico controllo non superato verifica una migrazione propria della 0.2 (esportazione non ancora confermata come backup) e non si applica alla 0.5.1. Banner, aggiornamento, spese, tasso manuale e riapertura offline passano.
I controlli nuovi sui cambi: risposta più vecchia, parziale, non valida; data per valuta; backup con i tassi; ripristino senza rete su un profilo nuovo; backup più vecchio dei tassi locali; backup non valido; backup senza tassi; precedenza del manuale visibile; ritorno all'online togliendo il manuale.

## Non eseguito

- Nessuna prova su iPhone reale di questa versione.
- Nessuna chiamata al servizio cambi vero.
- Rotazione dello schermo: solo i margini delle aree sicure, nessun test automatico.

## Dati e ripristino

Non sono cambiati nome del database, chiavi, identificativo del backup né regole di unione. Chiave nuova: `cambi_online`, presente anche nel backup come campo facoltativo. I test di regressione su import, backup, ripristino, frasi, tassi manuali, spunte e passaggio alla partenza passano tutti.
