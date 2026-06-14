/**
 * Repository per la gestione delle copie dei libri
 * - Le copie vengono identificate da un codice di inventario univoco, generato al momento dell'inserimento
 * - Le copie possono essere in stato "disponibile", "in_prestito" o "rimossa"
 * - Le copie rimosse non vengono cancellate dal database, ma segnate come "rimossa" per mantenere lo storico
 */

const db = require('../db/connection');
const { ricalcolaPosizioniCoda } = require('./prenotazioni.repo');

const listaCopiePerLibroStmt = db.prepare(`
  SELECT id,
         libro_id AS libroId,
         codice_inventario AS codiceInventario,
         stato,
         data_creazione AS dataCreazione
  FROM copie_libro
  WHERE libro_id = ?
  ORDER BY id ASC
`);

const aggiungiCopia = db.prepare(`
  INSERT INTO copie_libro (libro_id, codice_inventario, stato)
  VALUES (?, ?, ?)
`);

const trovaPrimaPrenotazioneStmt = db.prepare(`
  SELECT id,
         utente_id AS utenteId
  FROM prenotazioni
  WHERE libro_id = ? AND stato = 'in_attesa'
  ORDER BY data_creazione ASC, id ASC
  LIMIT 1
`);

const soddisfaPrenotazioneStmt = db.prepare(`
  UPDATE prenotazioni
  SET stato = 'soddisfatta', data_soddisfazione = datetime('now')
  WHERE id = ? AND stato = 'in_attesa'
`);

const creaPrestitoStmt = db.prepare(`
  INSERT INTO prestiti (utente_id, libro_id, copia_id, data_inizio, data_scadenza, stato)
  VALUES (?, ?, ?, date('now'), date('now', '+30 days'), 'attivo')
`);

const trovaCopiaPerIdStmt = db.prepare(`
  SELECT id,
         libro_id AS libroId,
         codice_inventario AS codiceInventario,
         stato
  FROM copie_libro
  WHERE id = ?
`);

const rimuoviCopiaStmt = db.prepare(`
  UPDATE copie_libro
  SET stato = 'rimossa'
  WHERE id = ? AND stato = 'disponibile'
`);

const contaCopieLibro = db.prepare(`
  SELECT COUNT(*) AS totale
  FROM copie_libro
  WHERE libro_id = ?
`);

function listaCopiePerLibro(libroId) {
  return listaCopiePerLibroStmt.all(libroId);
}

// Le copie vengono inserite in transazione per evitare inserimenti parziali
const aggiungiCopie = db.transaction((libroId, numeroCopie) => {
  const codici = [];
  const assegnazioni = [];

  // Per generare i codici di inventario, contiamo quante copie esistono già per quel libro
  const totaleEsistente = contaCopieLibro.get(libroId).totale;

  // Ciclo per generare i codice delle nuove copie, partendo da totaleEsistente + 1
  for (let i = 1; i <= numeroCopie; i += 1) {
    const progressivo = totaleEsistente + i;
    const codice = `LIB-${String(libroId).padStart(3, '0')}-${String(progressivo).padStart(2, '0')}`;

    const primaPrenotazione = trovaPrimaPrenotazioneStmt.get(libroId);
    let statoCopia;
    if (primaPrenotazione) {
      statoCopia = 'in_prestito';
    } else {
      statoCopia = 'disponibile';
    }

    // Inserisco la copia nel database, ottenendo l'id generato
    const infoCopia = aggiungiCopia.run(libroId, codice, statoCopia);
    const copiaId = infoCopia.lastInsertRowid;

    // Aggiungo il codice alla lista da restituire
    codici.push(codice);

    // Se esiste una coda, assegno subito la nuova copia al primo utente prenotato
    if (primaPrenotazione) {
      soddisfaPrenotazioneStmt.run(primaPrenotazione.id);
      const infoPrestito = creaPrestitoStmt.run(primaPrenotazione.utenteId, libroId, copiaId);
      assegnazioni.push({
        prenotazioneId: primaPrenotazione.id,
        prestitoId: infoPrestito.lastInsertRowid,
        copiaId,
        codice,
        utenteId: primaPrenotazione.utenteId,
      });
    }
  }
  if (assegnazioni.length > 0) {
    ricalcolaPosizioniCoda(libroId);
  }
  return { codici, assegnazioni };
});

function trovaCopiaPerId(id) {
  return trovaCopiaPerIdStmt.get(id);
}

function rimuoviCopia(id) {
  const copia = trovaCopiaPerIdStmt.get(id);

  // Controllo se la copia esiste
  if (!copia) {
    return {
      ok: false, motivo: 'copia_non_trovata'
    };
  }

  if (copia.stato === 'in_prestito') {
    return {
      ok: false, motivo: 'copia_in_prestito'
    };
  }

  if (copia.stato === 'rimossa') {
    return {
      ok: false, motivo: 'copia_gia_rimossa'
    };
  }

  rimuoviCopiaStmt.run(id);
  return {
    ok: true, libroId: copia.libroId
  };
}

// Esporto le funzioni che devono essere utilizzate dagli altri moduli
module.exports = {
  listaCopiePerLibro,
  aggiungiCopie,
  trovaCopiaPerId,
  rimuoviCopia,
};
