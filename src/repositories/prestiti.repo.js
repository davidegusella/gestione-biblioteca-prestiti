const db = require('../db/connection');
const { ricalcolaPosizioniCoda } = require('./prenotazioni.repo');

const trovaCopiaDisponibileStmt = db.prepare(`
  SELECT id
  FROM copie_libro
  WHERE libro_id = ? AND stato = 'disponibile'
  ORDER BY id ASC
  LIMIT 1
`);

const trovaPrestitoAttivoLibroUtenteStmt = db.prepare(`
  SELECT id
  FROM prestiti
  WHERE utente_id = ? AND libro_id = ? AND stato IN ('attivo','scaduto')
  LIMIT 1
`);

const trovaPrenotazioneAttesaLibroStmt = db.prepare(`
  SELECT id
  FROM prenotazioni
  WHERE libro_id = ? AND stato = 'in_attesa'
  ORDER BY data_creazione ASC, id ASC
  LIMIT 1
`);

const creaPrestitoStmt = db.prepare(`
  INSERT INTO prestiti (utente_id, libro_id, copia_id, data_inizio, data_scadenza, stato)
  VALUES (?, ?, ?, date('now'), date('now', '+30 days'), 'attivo')
`);

const aggiornaCopiaStmt = db.prepare(`
  UPDATE copie_libro
  SET stato = ?
  WHERE id = ?
`);

// JOIN per ottenere i dati del libro, della copia e dell'utente associati al prestito
const trovaPrestitoPerIdStmt = db.prepare(`
  SELECT p.id,
         p.utente_id AS utenteId,
         p.libro_id AS libroId,
         p.copia_id AS copiaId,
         p.data_inizio AS dataInizio,
         p.data_scadenza AS dataScadenza,
         p.data_restituzione AS dataRestituzione,
         p.stato,
         l.titolo,
         l.autore,
         c.codice_inventario AS codiceInventario,
         u.nome AS nomeUtente,
         u.email AS emailUtente
  FROM prestiti p
  JOIN libri l ON l.id = p.libro_id
  JOIN copie_libro c ON c.id = p.copia_id
  JOIN utenti u ON u.id = p.utente_id
  WHERE p.id = ?
`);

// UPDATE per impostare il prestito come restituito, aggiornando anche la data di restituzione
const restituisciPrestitoStmt = db.prepare(`
  UPDATE prestiti
  SET stato = 'restituito', data_restituzione = datetime('now')
  WHERE id = ? AND stato IN ('attivo','scaduto')
`);

const trovaPrimaPrenotazioneStmt = db.prepare(`
  SELECT id,
         utente_id AS utenteId,
         libro_id AS libroId
  FROM prenotazioni
  WHERE libro_id = ? AND stato = 'in_attesa'
  ORDER BY data_creazione ASC, id ASC
  LIMIT 1
`);

const soddisfaPrenotazioneStmt = db.prepare(`
  UPDATE prenotazioni
  SET stato = 'soddisfatta', data_soddisfazione = datetime('now')
  WHERE id = ?
`);

const aggiornaPrestitiScadutiStmt = db.prepare(`
  UPDATE prestiti
  SET stato = 'scaduto'
  WHERE stato = 'attivo' AND date(data_scadenza) < date('now')
`);

// JOIN per ottenere i dati del libro e della copia associati al prestito, ordinando per data di creazione decrescente
// e id decrescente per mostrare prima i prestiti più recenti
const listaPrestitiUtenteStmt = db.prepare(`
  SELECT p.id,
         p.data_inizio AS dataInizio,
         p.data_scadenza AS dataScadenza,
         p.data_restituzione AS dataRestituzione,
         p.stato,
         l.id AS libroId,
         l.titolo,
         l.autore,
         c.codice_inventario AS codiceInventario
  FROM prestiti p
  JOIN libri l ON l.id = p.libro_id
  JOIN copie_libro c ON c.id = p.copia_id
  WHERE p.utente_id = ?
  ORDER BY p.data_creazione DESC, p.id DESC
`);

function listaPrestitiBibliotecario(filtri) {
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

  // Uso JOIN perchè voglio mostrare solo prestiti completi
  const sql = `
    SELECT p.id,
           p.data_inizio AS dataInizio,
           p.data_scadenza AS dataScadenza,
           p.data_restituzione AS dataRestituzione,
           p.stato,
           l.id AS libroId,
           l.titolo,
           l.autore,
           c.codice_inventario AS codiceInventario,
           u.nome AS nomeUtente,
           u.email AS emailUtente
    FROM prestiti p
    JOIN libri l ON l.id = p.libro_id
    JOIN copie_libro c ON c.id = p.copia_id
    JOIN utenti u ON u.id = p.utente_id
    ${where}
    ORDER BY p.data_creazione DESC, p.id DESC
  `;

  return db.prepare(sql).all(parametri);
}

const storicoPrestitiLibroStmt = db.prepare(`
  SELECT p.id,
         p.data_inizio AS dataInizio,
         p.data_scadenza AS dataScadenza,
         p.data_restituzione AS dataRestituzione,
         p.stato,
         u.nome AS nomeUtente,
         u.email AS emailUtente,
         c.codice_inventario AS codiceInventario
  FROM prestiti p
  JOIN utenti u ON u.id = p.utente_id
  JOIN copie_libro c ON c.id = p.copia_id
  WHERE p.libro_id = ?
  ORDER BY p.data_creazione DESC, p.id DESC
`);

// Aggiorno i prestiti scaduti all'inizio delle pagine che li mostrano, così lo stato è sempre giusto senza dover
// far girare un processo a parte
function aggiornaPrestitiScaduti() {
  return aggiornaPrestitiScadutiStmt.run().changes;
}

// Una transazione atomica, o tutto o niente.
// Controllo disponibilità/duplicati, creo il prestito e aggiorno la copia
// Altrimenti si rischiano stati incoerenti, tipo due utenti
// che prendono la stessa copia
const creaPrestito = db.transaction((utenteId, libroId) => {

  // Controllo se l'utente ha già un prestito attivo per lo stesso libro, se lo ha non può prendere in prestito di nuovo
  const prestitoGiaAttivo = trovaPrestitoAttivoLibroUtenteStmt.get(utenteId, libroId);
  if (prestitoGiaAttivo) {
    return {
      ok: false, motivo: 'prestito_duplicato'
    };
  }

  // Controllo se ci sono copie disponibili per quel libro, se non ci sono l'utente non può prendere in prestito
  const copia = trovaCopiaDisponibileStmt.get(libroId);
  if (!copia) {
    return { ok: false, motivo: 'nessuna_copia_disponibile' };
  }

  // Se esiste una coda, nessun utente puo' saltarla prendendo direttamente una copia disponibile
  const prenotazioneInAttesa = trovaPrenotazioneAttesaLibroStmt.get(libroId);
  if (prenotazioneInAttesa) {
    return {
      ok: false, motivo: 'prenotazioni_in_attesa'
    };
  }

  // Se ci sono copie disponibili, creo il prestito e aggiorno lo stato della copia a "in_prestito"
  const info = creaPrestitoStmt.run(utenteId, libroId, copia.id);
  aggiornaCopiaStmt.run('in_prestito', copia.id);

  return {
    ok: true, prestitoId: info.lastInsertRowid
  };
});

// transaction perchè è un'operazione che deve avvenire insieme, per non lasciare stati incoerenti
const restituisciPrestito = db.transaction((prestitoId, utenteIdRichiedente, utenteBibliotecario) => {

  // Controllo se il prestito esiste
  const prestito = trovaPrestitoPerIdStmt.get(prestitoId);
  if (!prestito) {
    return {
      ok: false, motivo: 'prestito_non_trovato'
    };
  }

  if (!utenteBibliotecario && prestito.utenteId !== utenteIdRichiedente) {
    return { ok: false, motivo: 'non_autorizzato' };
  }

  if (prestito.stato === 'restituito') {
    return {
      ok: false, motivo: 'gia_restituito'
    };
  }

  restituisciPrestitoStmt.run(prestito.id);

  // Dopo aver restituito il prestito, controllo se ci sono prenotazioni in attesa per lo stesso libro
  const primaPrenotazione = trovaPrimaPrenotazioneStmt.get(prestito.libroId);
  if (!primaPrenotazione) {

    // Se non ci sono prenotazioni in attesa, aggiorno lo stato della copia a "disponibile"
    aggiornaCopiaStmt.run('disponibile', prestito.copiaId);
    return {
      ok: true, assegnatoInCoda: false
    };
  }

  // Se c'è una prenotazione in attesa, la soddisfo assegnando la copia restituita al primo utente in coda
  soddisfaPrenotazioneStmt.run(primaPrenotazione.id);

  // Creo un nuovo prestito per l'utente della prenotazione, assegnando la copia restituita
  creaPrestitoStmt.run(primaPrenotazione.utenteId, prestito.libroId, prestito.copiaId);

  // Aggiorno lo stato della copia a "in_prestito" per assegnarla al nuovo prestito
  aggiornaCopiaStmt.run('in_prestito', prestito.copiaId);
  ricalcolaPosizioniCoda(prestito.libroId);

  return {
    ok: true, assegnatoInCoda: true, prenotazioneId: primaPrenotazione.id
  };
});

function trovaPrestitoPerId(id) {
  return trovaPrestitoPerIdStmt.get(id);
}

function listaPrestitiUtente(utenteId) {
  return listaPrestitiUtenteStmt.all(utenteId);
}

function storicoPrestitiLibro(libroId) {
  return storicoPrestitiLibroStmt.all(libroId);
}

module.exports = {
  aggiornaPrestitiScaduti,
  creaPrestito,
  restituisciPrestito,
  trovaPrestitoPerId,
  listaPrestitiUtente,
  listaPrestitiBibliotecario,
  storicoPrestitiLibro,
};
