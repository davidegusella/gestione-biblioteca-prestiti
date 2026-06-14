/**
 * Repository per gestire l'esportazione dei dati dei prestiti in formato CSV
 */

const db = require('../db/connection');

// La funzione accetta un oggetto di filtri per filtrare i risultati
function trovaPrestitiPerEsportazione(filtri) {

  const condizioni = [];
  const parametri = {};

  if (filtri.utenteId) {
    condizioni.push('p.utente_id = @utenteId');
    parametri.utenteId = filtri.utenteId;
  }

  if (filtri.libroId) {
    condizioni.push('p.libro_id = @libroId');
    parametri.libroId = filtri.libroId;
  }

  if (filtri.stato) {
    condizioni.push('p.stato = @stato');
    parametri.stato = filtri.stato;
  }

  // Se sono stati specificati dei filtri, li uniamo con AND per costruire la clausola WHERE
  let where;
  if (condizioni.length > 0) {
    where = `WHERE ${condizioni.join(' AND ')}`;
  } else {
    where = '';
  }

  const sql = `
    SELECT p.id,
           u.nome AS nomeUtente,
           u.email AS emailUtente,
           l.titolo,
           l.autore,
           c.codice_inventario AS codiceCopia,
           p.data_inizio AS dataInizio,
           p.data_scadenza AS dataScadenza,
           p.data_restituzione AS dataRestituzione,
           p.stato AS statoPrestito
    FROM prestiti p
    JOIN utenti u ON u.id = p.utente_id
    JOIN libri l ON l.id = p.libro_id
    JOIN copie_libro c ON c.id = p.copia_id
    ${where}
    ORDER BY p.data_creazione DESC, p.id DESC
  `;

  return db.prepare(sql).all(parametri);
}

// Esporto solo la funzione che serve
module.exports = {
  trovaPrestitiPerEsportazione,
};