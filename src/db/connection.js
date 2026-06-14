// Load delle configurazioni dell'env file
require('dotenv').config();

// MODULI Node.js:
// Gestione percorsi di file e cartelle
const path = require('path');

// Leggere,scrivere,rinominare o eliminare file (fs = filesystem)
const fs = require('fs');

// Connettersi a database SQLite in Node.js.
// better-sqlite3 è sincrono, le query vengono eseguite una alla volta e non si
// accavallano. Questo semplifica parecchio la concorrenza tra le richieste
const Database = require('better-sqlite3');

// Tutti i dati persistenti verranno salvati nella cartella data, se non esiste viene creata
const dataDir = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// SQLite usa un singolo file come database
const dbPath = path.join(dataDir, 'biblioteca.sqlite');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');
const db = new Database(dbPath);

// Faccio rispettare i vincoli tra le tabelle
db.pragma('foreign_keys = ON');

// (WAL = Write-Ahead logging) protegge affidabilità in caso di crash e interruzione improvvisa, migliora letture concorrenti
db.pragma('journal_mode = WAL');

// Applico lo schema a ogni avvio, applico CREATE TABLE IF NOT EXISTS per non rompere nulla se le tabelle esistono
db.exec(fs.readFileSync(SCHEMA_FILE, 'utf8'));

// Centralizzo la connessione SQLite in un solo file, anzichè creare una connessione nuova in ogni modulo
module.exports = db;
