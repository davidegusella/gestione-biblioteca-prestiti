# Documentazione — Gestione Biblioteca / Prestiti

Per installazione, avvio e credenziali di test vedere il `README.md`.

## Livello raggiunto

Ho implementato tutti e tre i livelli della traccia.

**Livello 1**: registrazione, login/logout, catalogo con ricerca per titolo e autore, dettaglio libro, prestito, visualizzazione e restituzione dei propri prestiti, gestione lato bibliotecario (aggiunta, modifica, rimozione libri, visualizzazione tutti i prestiti).

**Livello 2**: più copie per libro con codice inventario, date di inizio e scadenza del prestito, stati del prestito (attivo, restituito, scaduto), prenotazione con coda FIFO, storico prestiti per utente e per libro, filtri per autore, genere, disponibilità e anno.

**Livello 3**: esportazione CSV dello storico prestiti (utente e bibliotecario) e statistiche dei libri più richiesti nella dashboard del bibliotecario.

## Tecnologie

- Node.js + Express 5
- SQLite con better-sqlite3
- express-handlebars (rendering lato server)
- express-session + bcrypt
- HTML, CSS, JavaScript puro (fetch per aggiornare disponibilità senza ricaricare la pagina)

## Architettura

```
Richiesta HTTP → Route Express → Repository → SQLite → View Handlebars / redirect
```

Le route gestiscono la logica HTTP, la validazione degli input e le autorizzazioni. Le query SQL sono tutte nei repository. Le view Handlebars generano l'HTML.

## Modello dati

Cinque tabelle principali:

**utenti** — `id, email (UNIQUE), password_hash, nome, ruolo (CHECK: utente/bibliotecario), data_creazione`

**libri** — `id, titolo, autore, genere, anno_pubblicazione, descrizione, stato (CHECK: visibile/rimosso), data_creazione, data_aggiornamento`

**copie_libro** — `id, libro_id, codice_inventario (UNIQUE), stato (CHECK: disponibile/in_prestito/rimossa), data_creazione`

**prestiti** — `id, utente_id, libro_id, copia_id, data_inizio, data_scadenza, data_restituzione, stato (CHECK: attivo/restituito/scaduto), data_creazione`

**prenotazioni** — `id, utente_id, libro_id, stato (CHECK: in_attesa/soddisfatta/annullata), posizione_coda, data_creazione, data_soddisfazione, data_annullamento`

Il prestito è collegato alla singola copia, non solo al libro, perché nel dominio reale si presta una copia fisica specifica.

Le date le salvo come TEXT in formato ISO (`date('now')`) perché SQLite non ha un tipo DATE nativo.

## Autenticazione e sessioni

Le password vengono salvate come hash bcrypt (10 rounds), mai in chiaro.

La sessione è gestita con `express-session`. Il cookie è configurato con `httpOnly: true` (non leggibile da JS lato client) e `sameSite: 'lax'` (aiuta contro il CSRF: il browser non allega il cookie per richieste che arrivano da domini esterni). La sessione dura 1 ora.

Ho usato il MemoryStore di default perché per un progetto didattico single-process va bene. In produzione con più processi si userebbe uno store persistente.

## Autorizzazioni

Due ruoli: `utente` e `bibliotecario`.

Ho due middleware: `richiediAutenticazione` (controlla che ci sia una sessione attiva) e `richiediBibliotecario` (controlla che il ruolo sia bibliotecario). Le route del bibliotecario usano `router.use(richiediBibliotecario)` così il controllo si applica automaticamente a tutte.

Il bibliotecario non può fare prestiti o prenotazioni; gli utenti normali non possono accedere alle funzioni amministrative. I controlli sono lato server, non solo nell'interfaccia.

## Gestione prestiti

La creazione del prestito è dentro una `db.transaction` per evitare stati incoerenti (es. due utenti che prendono la stessa copia in contemporanea). Dentro la transazione:

1. controllo che l'utente non abbia già un prestito attivo o scaduto per lo stesso libro
2. cerco la prima copia disponibile
3. controllo se esiste una coda di prenotazioni — se sì, blocco il prestito diretto perché le copie disponibili sono già "riservate" agli utenti prenotati
4. creo il prestito e aggiorno la copia a `in_prestito`

La durata del prestito è 30 giorni (`date('now', '+30 days')`).

I prestiti scaduti vengono aggiornati con `aggiornaPrestitiScaduti()` all'inizio delle pagine che mostrano prestiti. È una scelta semplice che funziona senza dipendenze aggiuntive.

## Gestione prenotazioni e coda

Un utente può prenotarsi solo se non ci sono copie disponibili. La coda è FIFO, ordinata per `data_creazione ASC, id ASC`.

Quando un libro viene restituito e c'è una coda, il sistema assegna automaticamente un nuovo prestito al primo utente in coda (dentro la stessa transazione della restituzione). L'utente prenotato non deve fare nessuna azione manuale.

Stessa logica quando il bibliotecario aggiunge nuove copie, le copie vengono assegnate subito agli utenti in coda nell'ordine corretto.

Il campo `posizione_coda` viene ricalcolato ogni volta che la coda cambia (annullamenti, soddisfazioni) per evitare buchi nella numerazione.

## Rimozione logica

Libri e copie non vengono cancellati fisicamente. I libri vengono marcati `stato = 'rimosso'` e le loro copie disponibili vengono marcate `stato = 'rimossa'`. Questo preserva lo storico dei prestiti e permette l'esportazione CSV anche per libri non più in catalogo.

Un libro non può essere rimosso se ha prestiti attivi/scaduti o prenotazioni in attesa.

## Livello 3 — CSV e statistiche

**Export CSV**: l'utente esporta solo i propri prestiti (`GET /utente/prestiti/esporta`), il bibliotecario può esportare tutto o filtrare per utente, libro e stato (`GET /bibliotecario/prestiti/esporta`). Ogni valore è racchiuso tra virgolette con escaping delle virgolette interne per rispettare il formato CSV standard.

**Statistiche**: la dashboard del bibliotecario mostra la Top 5 dei libri più richiesti. Le richieste totali si calcolano come `numero_prestiti + numero_prenotazioni`. In caso di parità, l'ordine è alfabetico per titolo.

## Validazione input

Tutti gli input vengono validati lato server. Ho centralizzato la validazione numerica in `src/helpers/numeriHelper.js` con tre funzioni: `leggiInteroPositivo`, `leggiAnnoPubblicazione` e `leggiNumeroCopie`. Valori come `12abc`, `-1`, `3.5` o stringhe vuote vengono rifiutati.

Le query usano i parametri preparati di better-sqlite3, quindi non c'è rischio di SQL injection.

## Casi limite principali

- Se un libro ha copie disponibili ma c'è una coda, il prestito diretto è bloccato (le copie sono riservate ai prenotati).
- Un libro senza copie fisiche a catalogo (tutte rimosse) non può essere prenotato, perché non c'è nessuna copia che potrà tornare disponibile.
- Un utente non può avere due prestiti attivi/scaduti per lo stesso libro, né due prenotazioni in attesa per lo stesso libro.
- Una copia in prestito non può essere rimossa.