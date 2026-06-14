-- Schema db
-- CHECK impedisce l'inserimento di valori non validi
-- Le date le salvo come TEXT in formato ISO (datetime('now')): SQLite non ha un tipo data nativo.

CREATE TABLE IF NOT EXISTS utenti (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  email           TEXT    NOT NULL UNIQUE,
  password_hash   TEXT    NOT NULL,
  nome            TEXT    NOT NULL,
  ruolo           TEXT    NOT NULL DEFAULT 'utente'
                          CHECK (ruolo IN ('utente','bibliotecario')),
  data_creazione  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS libri (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  titolo               TEXT    NOT NULL,
  autore               TEXT    NOT NULL,
  genere               TEXT    NOT NULL,
  anno_pubblicazione   INTEGER NOT NULL,
  descrizione          TEXT    NOT NULL DEFAULT '',
  -- soft delete: non cancello le righe, le segno come 'rimosso' così tengo storico, statistiche ed export
  stato                TEXT    NOT NULL DEFAULT 'visibile'
                               CHECK (stato IN ('visibile','rimosso')),
  data_creazione       TEXT    NOT NULL DEFAULT (datetime('now')),
  data_aggiornamento   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- DELETE RESTRICT = non posso eliminare un libro se esistono copie collegate a quel libro
CREATE TABLE IF NOT EXISTS copie_libro (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  libro_id            INTEGER NOT NULL REFERENCES libri(id) ON DELETE RESTRICT,
  codice_inventario   TEXT    NOT NULL UNIQUE,
  stato               TEXT    NOT NULL DEFAULT 'disponibile'
                             CHECK (stato IN ('disponibile','in_prestito','rimossa')),
  data_creazione      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS prestiti (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  utente_id           INTEGER NOT NULL REFERENCES utenti(id) ON DELETE RESTRICT,
  libro_id            INTEGER NOT NULL REFERENCES libri(id) ON DELETE RESTRICT,
  copia_id            INTEGER NOT NULL REFERENCES copie_libro(id) ON DELETE RESTRICT,
  data_inizio         TEXT    NOT NULL,
  data_scadenza       TEXT    NOT NULL,
  data_restituzione   TEXT,
  stato               TEXT    NOT NULL DEFAULT 'attivo'
                             CHECK (stato IN ('attivo','restituito','scaduto')),
  data_creazione      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- DELETE RESTRICT = non posso eliminare un utente / un libro se esistono collegamenti a quel utente / libro
CREATE TABLE IF NOT EXISTS prenotazioni (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  utente_id             INTEGER NOT NULL REFERENCES utenti(id) ON DELETE RESTRICT,
  libro_id              INTEGER NOT NULL REFERENCES libri(id) ON DELETE RESTRICT,
  stato                 TEXT    NOT NULL DEFAULT 'in_attesa'
                               CHECK (stato IN ('in_attesa','soddisfatta','annullata')),
  -- posizione_coda: la salvo per mostrarla subito senza ricalcolarla ogni volta; viene rigenerata quando la coda cambia
  posizione_coda        INTEGER NOT NULL,
  data_creazione        TEXT    NOT NULL DEFAULT (datetime('now')),
  data_soddisfazione    TEXT,
  data_annullamento     TEXT
);

-- Creazione di indici per velocizzare le ricerche, controllo se non esistono già.
-- Li metto sulle colonne che filtro più spesso (stato, libro_id, autore, genere).

CREATE INDEX IF NOT EXISTS idx_prestiti_utente
  ON prestiti(utente_id);

CREATE INDEX IF NOT EXISTS idx_prestiti_libro
  ON prestiti(libro_id);

CREATE INDEX IF NOT EXISTS idx_prestiti_stato
  ON prestiti(stato);

CREATE INDEX IF NOT EXISTS idx_prenotazioni_libro
  ON prenotazioni(libro_id);

CREATE INDEX IF NOT EXISTS idx_prenotazioni_stato
  ON prenotazioni(stato);

CREATE INDEX IF NOT EXISTS idx_copie_libro_stato
  ON copie_libro(libro_id, stato);

CREATE INDEX IF NOT EXISTS idx_libri_autore
  ON libri(autore);

CREATE INDEX IF NOT EXISTS idx_libri_genere
  ON libri(genere);