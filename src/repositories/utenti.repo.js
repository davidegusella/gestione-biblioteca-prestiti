const db = require('../db/connection');

const creaUtenteStmt = db.prepare(`
  INSERT INTO utenti (email, password_hash, nome, ruolo)
  VALUES (@email, @passwordHash, @nome, @ruolo)
`);

const trovaUtentePerEmailStmt = db.prepare(`
  SELECT id, email, password_hash AS passwordHash, nome, ruolo, data_creazione AS dataCreazione
  FROM utenti
  WHERE email = ?
`);

const trovaUtentePerIdStmt = db.prepare(`
  SELECT id, email, nome, ruolo, data_creazione AS dataCreazione
  FROM utenti
  WHERE id = ?
`);

const listaUtentiStmt = db.prepare(`
  SELECT id, email, nome, ruolo
  FROM utenti
  ORDER BY nome ASC
`);

function creaUtente({ email, passwordHash, nome, ruolo }) {
  const info = creaUtenteStmt.run({ email, passwordHash, nome, ruolo });
  return info.lastInsertRowid;
}

function trovaUtentePerEmail(email) {
  return trovaUtentePerEmailStmt.get(email);
}

function trovaUtentePerId(id) {
  return trovaUtentePerIdStmt.get(id);
}

function listaUtenti() {
  return listaUtentiStmt.all();
}

module.exports = {
  creaUtente,
  trovaUtentePerEmail,
  trovaUtentePerId,
  listaUtenti,
};