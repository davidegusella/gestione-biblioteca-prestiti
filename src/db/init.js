const fs = require('fs');
const path = require('path');

// Importo ./connection per applicare lo schema
const db = require('./connection');

// Schema SQL contiene tutte le CREATE TABLE, i vincoli CHECK e gli indici
const schemaPath = path.join(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');

// db.exec esegue l'intero schema in una volta sola, creando tutte le tabelle e i vincoli definiti in schema.sql
db.exec(schema);
console.log('Database inizializzato correttamente.');