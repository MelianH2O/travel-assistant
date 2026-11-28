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
Consolidare la sicurezza e la persistenza; collaudare su dispositivo reale; migliorare Home e registrazione delle spese; integrare le schede di approfondimento e l'archivio reale esclusivamente in ambiente privato; predisporre la funzione Idee. Non introdurre servizi esterni o complessità non indispensabili.

### Durante il viaggio pilota
Utilizzare l'app nella vita reale. Annotare cosa funziona, cosa manca, quali passaggi sono scomodi e quali funzioni non vengono usate. Non trasformare il viaggio in un collaudo permanente: le annotazioni sono facoltative.

### Dopo il viaggio pilota
Rivedere l'usabilità sulla base delle osservazioni, non delle ipotesi. Decidere cosa aggiungere, semplificare o rimuovere. Solo allora sviluppare la gestione multi-viaggio: biblioteca dei viaggi, archivi indipendenti, spese, note, documenti e backup per viaggio o biblioteca. Conservare il viaggio pilota e rendere possibile anche il recupero retrospettivo di viaggi già conclusi, con itinerari, fotografie ed esperienze. L'ordine dei viaggi da recuperare resta nella pianificazione privata.

## Vincoli architetturali

La gestione multi-viaggio e il recupero storico sono volutamente rinviati. Non implementarli adesso. Conservare però identificativi permanenti, compatibilità degli archivi e dei backup e separazione fra dati organizzativi e dati prodotti durante il viaggio, per poter evolvere senza perdere informazioni.

L'app rimane indipendente da assistenti AI durante l'utilizzo normale. Niente credenziali, prenotazioni, archivi reali, fotografie personali o backup nel repository pubblico, neppure nella cronologia Git. Eseguire il controllo anti-pubblicazione prima dei commit e del deployment. Conservare copie indipendenti dei dati.

## Metodo di lavoro

Questo documento registra decisioni e priorità, non certifica che una funzione sia già realizzata. Consultarlo insieme al README, ai rapporti tecnici e ai test prima di sviluppare nuove funzioni. Separare consolidamento tecnico e modifiche UX, conservare i test di regressione e concordare gli aggiornamenti dello schema dati. Non modificare il codice in parallelo senza coordinamento.
