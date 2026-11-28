# Travel Companion — Visione e roadmap

Stato: decisioni di prodotto approvate; le funzionalità indicate come future non sono ancora implementate.
Questo documento integra il README tecnico, non lo sostituisce. Non contiene dati reali di viaggio.

## Visione

Un assistente, una guida turistica personalizzata e un diario operativo di viaggio.

Lo strumento deve ridurre lo sforzo necessario per viaggiare, non aggiungere attività da gestire. La complessità deve restare dietro le quinte. Preferire sempre la soluzione più semplice e affidabile, valutando anche tempo, fatica, costi e manutenzione.

## Decisioni approvate per il primo viaggio pilota

- Priorità: affidabilità offline su iPhone, usabilità, programma giornaliero, hotel, documenti, traduzione, spese ed emergenze.
- Home operativa: data e destinazione, prossima attività, accessi rapidi ben visibili, hotel e SOS. Il programma di domani appartiene alla sezione Programma, non alla Home.
- Tema grafico approvato: Giada e porcellana. Sfondo `#EDEFE9`, schede `#FEFDF8`, testo `#223A35`, organizzazione `#23685B`, denaro `#617F49`, strumenti `#645D8C`, emergenze `#B03E37`. Adeguare contrasto e modalità scura senza sacrificare leggibilità. Icone lineari uniformi, niente emoji decorative.
- Schede di approfondimento per attività e luoghi: storia, cultura, curiosità, cosa vedere, informazioni pratiche, indirizzi in lingua locale, gastronomia, alternative e collegamenti pertinenti. Il testo essenziale deve essere offline. Le foto sono opzionali e da collaudare.
- Collegamenti contestuali: mappe, siti, app, biglietti e altre azioni pertinenti, solo quando disponibili e verificati. Distinguere azioni offline da quelle che richiedono connessione.
- Google Sheets è la fonte organizzativa; mantenere leggibili le schede per l'utente e nascondere quelle puramente tecniche. Concordare lo schema delle attività prima di integrare l'export. Nessun dato reale nel repository.
- Registrazione delle spese rapida, con dettagli facoltativi, persistenza e backup.

## Decisioni UX successive alle anteprime

### Durante il viaggio
- La Home mostra l'ora locale del viaggio e seleziona automaticamente l'attività prevista adesso o la prossima, in base a data, orari e fasce definite nell'archivio. Aggiornare anche al ritorno in primo piano, senza rete.
- Nessun cursore di simulazione nell'interfaccia di uso normale e nessun pulsante «Fatto» per le attività del programma. L'orario trascorso non dimostra che un'attività sia stata svolta. Conservare il programma completo consultabile con un collegamento esplicito.
- La scheda dell'hotel e il pulsante Tassista devono rimanere immediatamente raggiungibili dalla Home. Nei giorni di trasferimento distinguere hotel di partenza e destinazione, e consentire di scegliere. Compattare gli elementi e evitare barre di scorrimento visibili nella Home normale senza rendere inaccessibili contenuti più lunghi o ingranditi; rispettare safe area e accessibilità.
- Confermati la nuova direzione grafica, il tema Giada e porcellana, gli accessi rapidi e SOS.

### Prima della partenza
La schermata pre-partenza con conto alla rovescia è approvata come pannello operativo «Preparazione», distinto dalla Home viaggio. Prima della partenza entrambe sono disponibili: Home viaggio come schermata iniziale (con anteprima del programma) e collegamento ben visibile a Preparazione, raggiungibile anche da Altro. Quando l'utente entra in Preparazione, mantenerla durante la sessione, anche al ritorno in primo piano; il pulsante Indietro o Oggi torna alla Home viaggio. Un nuovo avvio dopo chiusura completa torna alla Home viaggio. Su iOS verificare i limiti del ciclo di vita della PWA: se il sistema termina l'app in background, può essere trattato come nuovo avvio. All'inizio effettivo del viaggio secondo data/ora e fuso configurati (senza anticipare sulla base del solo cambio di data nella destinazione se la partenza è altrove), mostrare la Home viaggio e nascondere Preparazione dalla navigazione ordinaria, conservando liste e spunte nei dati e nei backup. Se mancano informazioni precise sulla partenza, concordare una regola esplicita prima dell'implementazione. Testare il passaggio anche offline e al ritorno in primo piano.

- Bagagli: selettore del partecipante, elenco personale spuntabile e possibilità di gestire gli elementi comuni; mostrare il progresso per persona. I nominativi e gli elementi reali provengono dall'archivio privato, non dal codice pubblico. Usare identificativi stabili per partecipante e voce.
- Cose da fare: checklist distinta dal programma durante il viaggio, con attività comuni o assegnate a una persona (installare/configurare app, preparare documenti, check-in ecc.), stato, eventuale scadenza e collegamento diretto verificato. Non inventare scadenze; distinguere ciò che è ancora da definire.
- Le spunte dei bagagli e delle cose da fare devono funzionare offline, essere conservate separatamente dall'archivio importato e incluse nei backup. Non promettere sincronizzazione automatica tra dispositivi; eventuale condivisione va progettata esplicitamente.
- Scadenze importanti: prevedere integrazione con il calendario nativo e relativi avvisi, preferibilmente tramite una soluzione semplice e verificabile su iPhone (es. Comando Rapido o esportazione di eventi). Impostare date, fusi, link e anticipi reali; evitare duplicati e chiedere conferma quando si aggiungono o modificano eventi. La PWA non deve essere l'unico meccanismo per avvisi a schermo chiuso. L'integrazione e il recapito degli avvisi sono da implementare e collaudare; non considerarli già disponibili.

## Funzione approvata: Idee per migliorare l'app

Da implementare prima del viaggio pilota, dopo il consolidamento tecnico. Scopo: raccogliere osservazioni reali mentre si usa lo strumento, senza dover ricordarle al ritorno.

Requisiti:
- Accesso dalla sezione Altro, con etichetta «Idee per migliorare l'app».
- Un semplice campo di testo; inserimento rapido, senza classificazioni obbligatorie.
- Data e ora automatiche nel fuso del viaggio; associazione al viaggio, alla giornata e alla destinazione prevista (non GPS).
- Identificativo stabile per ogni annotazione; possibilità di consultare, modificare ed eliminare.
- Funzionamento integralmente offline, anche dopo chiusura e riapertura.
- Conservazione separata dall'archivio itinerario importabile, così un aggiornamento non cancella le idee.
- Inclusione nei backup, ripristino compatibile con backup precedenti e protezione dai duplicati.
- Esportazione indipendente di tutte le osservazioni in un formato leggibile, per la revisione dopo il viaggio.

Criteri minimi di accettazione: annotazione creata senza rete, conservata dopo riapertura, modificabile, esportabile e ripristinabile; aggiornamento dell'app e dell'itinerario senza perdita delle annotazioni. Verificare su iPhone reale. Nessuna trasmissione automatica di osservazioni o informazioni personali.

## Roadmap

### Prima del viaggio pilota
Consolidare la sicurezza e la persistenza; collaudare su dispositivo reale; migliorare Home e registrazione delle spese; integrare le schede di approfondimento e l'archivio reale esclusivamente in ambiente privato; predisporre la funzione Idee, il pannello pre-partenza con bagagli personali e cose da fare, e verificare l'integrazione calendario per le scadenze. Non introdurre servizi esterni o complessità non indispensabili.

### Durante il viaggio pilota
Utilizzare l'app nella vita reale. Annotare cosa funziona, cosa manca, quali passaggi sono scomodi e quali funzioni non vengono usate. Non trasformare il viaggio in un collaudo permanente: le annotazioni sono facoltative.

### Dopo il viaggio pilota
Rivedere l'usabilità sulla base delle osservazioni, non delle ipotesi. Decidere cosa aggiungere, semplificare o rimuovere. Solo allora sviluppare la gestione multi-viaggio: biblioteca dei viaggi, archivi indipendenti, spese, note, documenti e backup per viaggio o biblioteca. Conservare il viaggio pilota e rendere possibile anche il recupero retrospettivo di viaggi già conclusi, con itinerari, fotografie ed esperienze. L'ordine dei viaggi da recuperare resta nella pianificazione privata.

## Vincoli architetturali

La gestione multi-viaggio e il recupero storico sono volutamente rinviati. Non implementarli adesso. Conservare però identificativi permanenti, compatibilità degli archivi e dei backup e separazione fra dati organizzativi e dati prodotti durante il viaggio, per poter evolvere senza perdere informazioni.

L'app rimane indipendente da assistenti AI durante l'utilizzo normale. Niente credenziali, prenotazioni, archivi reali, fotografie personali o backup nel repository pubblico, neppure nella cronologia Git. Eseguire il controllo anti-pubblicazione prima dei commit e del deployment. Conservare copie indipendenti dei dati.

## Metodo di lavoro

Questo documento registra decisioni e priorità, non certifica che una funzione sia già realizzata. Consultarlo insieme al README, ai rapporti tecnici e ai test prima di sviluppare nuove funzioni. Separare consolidamento tecnico e modifiche UX, conservare i test di regressione e concordare gli aggiornamenti dello schema dati. Non modificare il codice in parallelo senza coordinamento.
