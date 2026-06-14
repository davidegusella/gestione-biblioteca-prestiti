const db = require('../db/connection');

const contaCopieDisponibiliStmt = db.prepare(`
  SELECT COUNT(*) AS totale
  FROM copie_libro
  WHERE libro_id = ? AND stato = 'disponibile'
`);

const contaCopieTotaliStmt = db.prepare(`
  SELECT COUNT(*) AS totale
  FROM copie_libro
  WHERE libro_id = ? AND stato != 'rimossa'
`);

const trovaPrenotazioneAttesaStmt = db.prepare(`
  SELECT id
  FROM prenotazioni
  WHERE utente_id = ? AND libro_id = ? AND stato = 'in_attesa'
  LIMIT 1
`);

const trovaPrestitoAttivoStmt = db.prepare(`
  SELECT id
  FROM prestiti
  WHERE utente_id = ? AND libro_id = ? AND stato IN ('attivo','scaduto')
  LIMIT 1
`);

const prossimaPosizioneStmt = db.prepare(`
  SELECT COUNT(*) + 1 AS posizione
  FROM prenotazioni
  WHERE libro_id = ? AND stato = 'in_attesa'
`);

const creaPrenotazioneStmt = db.prepare(`
  INSERT INTO prenotazioni (utente_id, libro_id, stato, posizione_coda)
  VALUES (?, ?, 'in_attesa', ?)
`);

// JOIN per ottenere i dati del libro associato alla prenotazione,
// ordinando per data di creazione decrescente e id decrescente per mostrare prima le prenotazioni più recenti
const listaPrenotazioniUtenteStmt = db.prepare(`
  SELECT pr.id,
         pr.stato,
         pr.posizione_coda AS posizioneCoda,
         pr.data_creazione AS dataCreazione,
         pr.data_soddisfazione AS dataSoddisfazione,
         pr.data_annullamento AS dataAnnullamento,
         l.id AS libroId,
         l.titolo,
         l.autore
  FROM prenotazioni pr
  JOIN libri l ON l.id = pr.libro_id
  WHERE pr.utente_id = ?
  ORDER BY pr.data_creazione DESC, pr.id DESC
`);

// JOIN per ottenere i dati del libro e dell'utente associati alla prenotazione
const listaPrenotazioniBibliotecarioStmt = db.prepare(`
  SELECT pr.id,
         pr.stato,
         pr.data_creazione AS dataCreazione,
         pr.data_soddisfazione AS dataSoddisfazione,
         pr.data_annullamento AS dataAnnullamento,
         l.id AS libroId,
         l.titolo,
         l.autore,
         u.nome AS nomeUtente,
         u.email AS emailUtente
  FROM prenotazioni pr
  JOIN libri l ON l.id = pr.libro_id
  JOIN utenti u ON u.id = pr.utente_id
  ORDER BY pr.data_creazione DESC, pr.id DESC
`);

const trovaPrenotazionePerIdStmt = db.prepare(`
  SELECT id,
         utente_id AS utenteId,
         libro_id AS libroId,
         stato
  FROM prenotazioni
  WHERE id = ?
`);

const annullaPrenotazioneStmt = db.prepare(`
  UPDATE prenotazioni
  SET stato = 'annullata', data_annullamento = datetime('now')
  WHERE id = ? AND stato = 'in_attesa'
`);

const listaPrenotazioniAttesaPerLibroStmt = db.prepare(`
  SELECT id
  FROM prenotazioni
  WHERE libro_id = ? AND stato = 'in_attesa'
  ORDER BY data_creazione ASC, id ASC
`);

const aggiornaPosizioneCodaStmt = db.prepare(`
  UPDATE prenotazioni
  SET posizione_coda = ?
  WHERE id = ?
`);

// Riscrivo le posizioni della coda da 1 in poi ogni volta che qualcosa cambia
// (una prenotazione annullata o soddisfatta), così non restano buchi nella numerazione
function ricalcolaPosizioniCoda(libroId) {
  const prenotazioni = listaPrenotazioniAttesaPerLibroStmt.all(libroId);
  for (let i = 0; i < prenotazioni.length; i += 1) {
    aggiornaPosizioneCodaStmt.run(i + 1, prenotazioni[i].id);
  }
  return prenotazioni.length;
}

// La prenotazione e' transazionale per evitare duplicati sulla stessa coda.
const creaPrenotazione = db.transaction((utenteId, libroId) => {

  // Controllo se l'utente ha già un prestito attivo per lo stesso libro, se lo ha non può prenotare
  const prestitoAttivo = trovaPrestitoAttivoStmt.get(utenteId, libroId);
  if (prestitoAttivo) {
    return {
      ok: false, motivo: 'prestito_attivo'
    };
  }

  // Controllo se l'utente ha già una prenotazione in attesa per lo stesso libro, se si non può prenotare di nuovo
  const giaPrenotata = trovaPrenotazioneAttesaStmt.get(utenteId, libroId);
  if (giaPrenotata) {
    return {
      ok: false, motivo: 'prenotazione_duplicata'
    };
  }

  // Se il libro non ha piu' copie a catalogo (tutte rimosse) non ha senso prenotarsi:
  // non esiste una copia che potra' tornare disponibile
  const copieTotali = contaCopieTotaliStmt.get(libroId).totale;
  if (copieTotali === 0) {
    return {
      ok: false, motivo: 'nessuna_copia_a_catalogo'
    };
  }

  // Controllo se ci sono copie disponibili per quel libro, se ci sono l'utente non può prenotare.
  // L'utente prende direttamente in prestito la copia disponibile
  const copieDisponibili = contaCopieDisponibiliStmt.get(libroId).totale;
  if (copieDisponibili > 0) {
    return {
      ok: false, motivo: 'copia_disponibile'
    };
  }

  // Se non ci sono copie disponibili, l'utente può prenotare.
  // Posizione in coda è uguale al numero di prenotazioni in attesa + 1
  const posizione = prossimaPosizioneStmt.get(libroId).posizione;
  const info = creaPrenotazioneStmt.run(utenteId, libroId, posizione);
  return {
    ok: true, prenotazioneId: info.lastInsertRowid, posizione
  };
});

function listaPrenotazioniUtente(utenteId) {
  return listaPrenotazioniUtenteStmt.all(utenteId);
}

function listaPrenotazioniBibliotecario() {
  return listaPrenotazioniBibliotecarioStmt.all();
}

const annullaPrenotazione = db.transaction((id, utenteId) => {
  const prenotazione = trovaPrenotazionePerIdStmt.get(id);
  if (!prenotazione) {
    return {
      ok: false, motivo: 'prenotazione_non_trovata'
    };
  }

  if (prenotazione.utenteId !== utenteId) {
    return {
      ok: false, motivo: 'non_autorizzato'
    };
  }

  if (prenotazione.stato !== 'in_attesa') {
    return {
      ok: false, motivo: 'non_annullabile'
    };
  }

  annullaPrenotazioneStmt.run(id);
  ricalcolaPosizioniCoda(prenotazione.libroId);
  return {
    ok: true
  };
});

// Esporto solo le funzioni che servono
module.exports = {
  creaPrenotazione,
  listaPrenotazioniUtente,
  listaPrenotazioniBibliotecario,
  annullaPrenotazione,
  ricalcolaPosizioniCoda,
};
