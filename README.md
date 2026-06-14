# Gestione Biblioteca / Prestiti

Progetto per il corso **Tecnologie Informatiche per il Web (TIW)**.

Studente: **Davide Gusella**

Corso: **Tecnologie Informatiche per il Web - Politecnico di Milano**

Traccia scelta: **Traccia 4 - Gestione Biblioteca / Prestiti**

## Livello raggiunto

Il progetto implementa le funzionalità richieste per:

- **Livello 1 — Catalogo e prestiti base**;
- **Livello 2 — Copie, prenotazioni e scadenze**;
- **Livello 3 — Estensioni aggiuntive**.

Le estensioni di **Livello 3** implementate sono:

1. **esportazione CSV dello storico prestiti**;
2. **statistiche sui libri più richiesti nella dashboard del bibliotecario**.

## Tecnologie utilizzate

- **Node.js**;
- **Express.js**;
- **SQLite**;
- **better-sqlite3**;
- **express-session**;
- **bcrypt**;
- **express-handlebars**;
- **HTML, CSS e JavaScript puro**.

## Prerequisiti

È richiesta una versione di Node.js compatibile con il progetto:

```bash
node --version
```

Il progetto richiede:

```text
Node.js >= 20
```

## Installazione

Clonare il repository e spostarsi nella cartella del progetto:

```bash
git clone https://github.com/davidegusella/gestione-biblioteca-prestiti.git
cd gestione-biblioteca-prestiti
```

Installare le dipendenze:

```bash
npm install
```

## Configurazione ambiente

Creare il file `.env` partendo dal file di esempio `.env.example`.

Su macOS/Linux:

```bash
cp .env.example .env
```

Su Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Il file `.env` deve contenere almeno:

```text
SESSION_SECRET="chiave_di_sessione_segreta"
```

## Inizializzazione database

Per creare il database SQLite e applicare lo schema:

```bash
npm run db:init
```

Il database viene creato nella cartella:

```text
data/biblioteca.sqlite
```

## Popolamento dati di test

Per inserire dati dimostrativi:

```bash
npm run seed
```

Il comando `seed` svuota le tabelle principali e inserisce utenti, libri, copie, prestiti e prenotazioni di esempio.

## Avvio applicazione

Per avviare il progetto:

```bash
npm start
```

L'applicazione sarà disponibile all'indirizzo:

```text
http://localhost:3000
```

## Credenziali di test

### Bibliotecario

```text
email: bibliotecario@biblioteca.it
password: Password123
```

### Utente normale

```text
email: utente@biblioteca.it
password: Password123
```

### Altro utente di test

```text
email: mario.rossi@example.com
password: Password123
```

## Quick start (riepilogo)

```bash
git clone https://github.com/davidegusella/gestione-biblioteca-prestiti.git
cd gestione-biblioteca-prestiti
npm install
cp .env.example .env        # su Windows: Copy-Item .env.example .env
npm run db:init
npm run seed
npm start
```

Aprire `http://localhost:3000`.

## Guida rapida all'uso

### Utente normale

Un utente normale può:

- registrarsi e accedere;
- consultare il catalogo libri;
- cercare libri per titolo o autore;
- filtrare per autore, genere, disponibilità e anno;
- visualizzare il dettaglio di un libro;
- richiedere il prestito di un libro disponibile;
- prenotarsi in coda se il libro non ha copie disponibili;
- visualizzare i propri prestiti;
- restituire un libro;
- visualizzare le proprie prenotazioni;
- annullare una propria prenotazione in attesa;
- esportare il proprio storico prestiti in formato CSV.

### Bibliotecario

Il bibliotecario può:

- accedere alla dashboard amministrativa;
- visualizzare statistiche generali;
- visualizzare la classifica dei libri più richiesti;
- aggiungere nuovi libri;
- modificare libri esistenti;
- rimuovere logicamente libri dal catalogo;
- gestire più copie dello stesso libro;
- aggiungere copie;
- rimuovere copie disponibili;
- visualizzare tutti i prestiti;
- filtrare i prestiti per utente, libro e stato;
- visualizzare tutte le prenotazioni;
- esportare lo storico globale dei prestiti in formato CSV.

## Funzionalità implementate

### Livello 1 — Catalogo e prestiti base

- registrazione utente;
- login e logout;
- consultazione catalogo libri;
- ricerca per titolo e autore;
- visualizzazione dettaglio libro;
- richiesta prestito se una copia è disponibile;
- visualizzazione dei propri prestiti;
- restituzione libro;
- accesso bibliotecario;
- aggiunta libro;
- modifica libro;
- rimozione logica libro;
- visualizzazione di tutti i prestiti da parte del bibliotecario.

### Livello 2 — Copie, prenotazioni e scadenze

- gestione di più copie dello stesso libro;
- stato copie: `disponibile`, `in_prestito`, `rimossa`;
- prestiti con data di inizio e data di scadenza;
- stato prestiti: `attivo`, `restituito`, `scaduto`;
- prenotazione di libri non disponibili;
- coda di prenotazione ordinata per `data_creazione` e `id`;
- storico prestiti utente;
- storico prestiti del libro visibile al bibliotecario nella pagina dettaglio;
- filtri per autore, genere, disponibilità e anno;
- aggiornamento dei prestiti scaduti nelle pagine principali.

### Livello 3 — Estensioni implementate

#### Esportazione CSV

Rotte principali:

```text
GET /utente/prestiti/esporta
GET /bibliotecario/prestiti/esporta
```

L'utente normale esporta solo il proprio storico.

Il bibliotecario può esportare lo storico globale dei prestiti, anche filtrato per:

- utente;
- libro;
- stato.

#### Statistiche libri più richiesti

La dashboard del bibliotecario mostra la **Top 5 dei libri più richiesti**. Nel caso in cui ci fossero libri con le
stesse statistiche, dato che effettuo la query con select in ordine alfabetico in base al titolo, i primi cinque libri, 
a parità di statistiche, verranno selezionati secondo il criterio della select. Ovvero in ordine alfabetico in base al 
titolo.

Le richieste totali sono calcolate come:

```text
numero prestiti + numero prenotazioni
```

## Struttura progetto

```text
src/
  server.js
  csv.js

  db/
    connection.js
    init.js
    schema.sql
    seed.js

  enums/
    enumGeneriLibri.js

  helpers/
    numeriHelper.js

  middleware/
    auth.js
    flash.js

  repositories/
    utenti.repo.js
    libri.repo.js
    copie.repo.js
    prestiti.repo.js
    prenotazioni.repo.js
    esportazioni.repo.js

  routes/
    autenticazione.routes.js
    libri.routes.js
    prestiti.routes.js
    prenotazioni.routes.js
    bibliotecario.routes.js
    esportazioni.routes.js
    api.routes.js

views/
  home.hbs

  layouts/
    principale.hbs

  partials/
    sidebar.hbs
    messaggi.hbs

  autenticazione/
  libri/
  utente/
  bibliotecario/
  errori/

public/
  styles.css
  app.js
```

## Architettura sintetica

Il progetto segue una struttura semplice:

```text
Richiesta HTTP
↓
Route Express
↓
Repository
↓
Database SQLite
↓
View Handlebars oppure redirect
```

Le route gestiscono la logica HTTP, i repository contengono le query SQL e le view Handlebars generano le pagine HTML.

## Sicurezza

Le principali misure di sicurezza adottate sono:

- **password** salvate solo come hash **bcrypt**, mai in chiaro;
- **sessioni** con cookie `httpOnly`, `sameSite=lax` (mitigazione CSRF) e scadenza dopo 1 ora;
- **validazione lato server** di tutti gli input, senza affidarsi alla sola interfaccia;
- **query parametrizzate** tramite `better-sqlite3` contro le SQL injection;
- **controllo dei ruoli** (`utente` / `bibliotecario`) sulle route protette.

I dettagli sono nel file [`DOCUMENTAZIONE.md`](docs/DOCUMENTAZIONE.md)

## Documentazione completa

Il file [`DOCUMENTAZIONE.md`](docs/DOCUMENTAZIONE.md) descrive architettura, modello dati e scelte progettuali principali.
