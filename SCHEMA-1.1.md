# Schema archivio 1.1: attività e collegamenti contestuali

Proposta per la struttura del foglio. Riguarda due schede nuove, `APP_ATTIVITA` e `APP_COLLEGAMENTI`.
La 1.1 è **retrocompatibile**: l'app 0.4.0 legge anche gli archivi 1.0, e le schede e i campi esistenti non cambiano.
I nomi delle colonne coincidono con i campi del JSON esportato.

## Principi

- Una riga è un'attività: niente testo libero da interpretare. La home sceglie la "prossima attività" con regole fisse, descritte più sotto.
- I collegamenti vengono dai dati: l'app non costruisce link da sola e non mostra pulsanti senza una destinazione reale.
- "Fatto" non sta nel foglio. È un'informazione del telefono, salvata a parte e inclusa nei backup, e un nuovo import non la cancella.

## Scheda APP_ATTIVITA

| Colonna | Obbligatoria | Valori | Note |
|---|---|---|---|
| `attivita_id` | sì | testo univoco, es. `A001` | Non va mai riusato: "Fatto" e i collegamenti si agganciano qui |
| `data` | sì | `AAAA-MM-GG` | Deve essere una delle giornate di `APP_GIORNI` (altrimenti avviso) |
| `ora_inizio` | no | `HH:MM` (24 h) | Ora locale del viaggio (`fuso_orario`) |
| `ora_fine` | no | `HH:MM` | Se manca, l'attività vale solo all'ora di inizio |
| `fascia` | no | `mattina` `pranzo` `pomeriggio` `sera` `notte` `giornata` | Usata quando manca l'orario |
| `ordine` | no | numero | Forza l'ordine nella giornata. Vince su orario e fascia |
| `titolo` | sì | testo breve | Es. "Treno per Shenzhen" |
| `descrizione` | no | testo | Nella home ne mostro 2 righe |
| `localita` | no | testo | Proposta anche come "Località prevista" nelle spese |
| `tipo` | no | `volo` `treno` `traghetto` `trasferimento` `hotel` `attrazione` `ristorante` `escursione` `evento` `libero` `altro` | Sceglie l'icona e la categoria di spesa suggerita. Un valore sconosciuto vale `altro` (con avviso) |
| `stato_prenotazione` | no | `confermato` `pagato` `da confermare` `da prenotare` `facoltativo` `non necessario` | Maiuscole e accenti non contano |
| `documenti` | no | id di `APP_DOCUMENTI` separati da virgola | Es. `DOC2, DOC5` |
| `nome_locale` | no | testo in cinese | Per la modalità tassista |
| `indirizzo_locale` | no | testo in cinese | Se presente, compare il pulsante "Tassista" |
| `stato_indirizzo` | no | `verificato` `da verificare` `mancante` | Solo `verificato` toglie l'avviso rosso |

### Come l'app sceglie la "prossima attività"

1. Ordina le attività del giorno per `ordine`, poi per `ora_inizio`, poi per `fascia`, poi per posizione nel foglio.
2. Scarta quelle segnate "Fatto" sul telefono.
3. Mostra la prima rimasta, con l'etichetta "Prossima", "Adesso" (tra inizio e fine) oppure "Orario passato".
   Un'attività non si chiude da sola perché l'orario è passato: la chiude solo "Fatto".
4. Casi particolari:
   - nessuna attività nel giorno: "Giornata libera";
   - tutte fatte: "Tutto fatto";
   - prima della partenza: conto alla rovescia e prima attività del viaggio, con l'etichetta "Anteprima";
   - dopo il rientro: "Viaggio concluso", senza attività vecchie.

## Scheda APP_COLLEGAMENTI

| Colonna | Obbligatoria | Valori | Note |
|---|---|---|---|
| `collegamento_id` | no | testo univoco | Se manca, lo genera l'app |
| `riferimento_tipo` | no | `attivita` `hotel` `documento` `giorno`, oppure vuoto | Vuoto = collegamento generico, nella sezione App |
| `riferimento_id` | se c'è il tipo | id della riga collegata | Un id inesistente genera un avviso |
| `etichetta` | sì | testo breve, es. "Mappa", "Biglietto" | È il testo del pulsante |
| `tipo` | no | `mappa` `sito` `biglietto` `voucher` `checkin` `telefono` `comando` `app` `menu` `prenotazione` `altro` | Sceglie l'icona |
| `url` | sì | solo `https:` `shortcuts:` `tel:` `mailto:` | Qualsiasi altro protocollo rifiuta l'intero file |
| `richiede_rete` | no | `sì` / `no` | Se vuoto: `no` per `tel:` e `shortcuts:`, `sì` per il resto. Mostro la scritta "online" |
| `descrizione` | no | testo | Solo per i collegamenti generici |

Nella home compaiono al massimo i collegamenti della prossima attività e la mappa dell'hotel. Gli altri restano in Programma, Hotel e App.

## Link alle app native su iPhone

| Destinazione | Link consigliato | Stato |
|---|---|---|
| Apple Mappe | `https://maps.apple.com/?q=…` oppure `?ll=lat,lon&q=nome` | Link universale Apple. Da collaudare dall'app installata |
| Siti di biglietti e check-in | l'`https://` ufficiale della compagnia | Apre l'app della compagnia se è installata e supporta i link universali, altrimenti il sito |
| PDF di biglietti e voucher | comando rapido, es. `shortcuts://run-shortcut?name=Apri%20biglietto&input=text&text=DOC2` | La PWA non può leggere i file di File. Il comando sì |
| App senza link universale (Amap, Didi, Alipay…) | comando rapido con l'azione "Apri app" | Schemi come `iosamap://` sono esclusi di proposito: non sono documentati in modo stabile e allargherebbero l'allowlist |
| Telefono | `tel:+86…` | Funziona offline |

Per i biglietti propongo un solo comando, "Apri documento viaggio": riceve l'id del documento (`DOC2`) e apre il PDF dalla cartella del viaggio in File.
Così il foglio contiene solo id, e mai percorsi o nomi di file personali.

## Retrocompatibilità

- Archivi **1.0**:
  - funzionano senza modifiche;
  - in mancanza di attività, la home mostra le prime 3 righe del programma testuale e il Programma mostra il testo completo;
  - i vecchi collegamenti `{titolo, url, descrizione}` diventano collegamenti generici.
- Archivi **1.1** senza attività: stesso comportamento della 1.0.
- Backup:
  - il nuovo campo `attivita_completate` è facoltativo;
  - i backup 0.2 e 0.3 si ripristinano come prima;
  - le spese registrate da un'attività hanno il campo in più `attivita_id`, che le versioni precedenti ignorano.
- `versione` dell'archivio: `"1.1"`. L'app accetta `1.0` e `1.1`.
