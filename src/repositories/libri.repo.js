/**
 * Repository per la gestione dei libri. Contiene funzioni per cercare, creare, aggiornare e rimuovere libri,
 * nonché per contare i prestiti e le prenotazioni attive su un libro e per ottenere le statistiche sui
 * libri più richiesti
 */

const db = require('../db/connection');

// La funzione accetta un oggetto di filtri per cercare i libri in base a titolo, autore, genere,
// anno di pubblicazione e disponibilità
function cercaLibri(filtri) {

  // La condizione di base è che lo stato del libro deve essere "visibile"
  const condizioni = ["l.stato = 'visibile'"];
  const parametri = {};

  if (filtri.titolo) {
    condizioni.push('LOWER(l.titolo) LIKE @titolo');
    parametri.titolo = `%${filtri.titolo.toLowerCase()}%`;
  }

  if (filtri.autore) {
    condizioni.push('LOWER(l.autore) LIKE @autore');
    parametri.autore = `%${filtri.autore.toLowerCase()}%`;
  }

  if (filtri.genere) {
    condizioni.push('l.genere = @genere');
    parametri.genere = filtri.genere;
  }

  if (filtri.annoPubblicazione) {
    condizioni.push('l.anno_pubblicazione = @annoPubblicazione');
    parametri.annoPubblicazione = filtri.annoPubblicazione;
  }

  // Filtro i risultati dopo aver raggruppato i dati
  let having = '';
  if (filtri.disponibilita === 'disponibile') {
    having = 'HAVING copieDisponibili > 0';
  }
  if (filtri.disponibilita === 'non_disponibile') {
    having = 'HAVING copieDisponibili = 0';
  }

  // LEFT JOIN perché voglio ottenere tutti i libri presenti nella tabella libri, anche quelli che non hanno ancora
  // nessuna copia associata nella tabella copie_libro
  const sql = `
    SELECT l.id,
           l.titolo,
           l.autore,
           l.genere,
           l.anno_pubblicazione AS annoPubblicazione,
           l.descrizione,
           COUNT(CASE WHEN c.stato != 'rimossa' THEN 1 END) AS copieTotali,
           COUNT(CASE WHEN c.stato = 'disponibile' THEN 1 END) AS copieDisponibili
    FROM libri l
    LEFT JOIN copie_libro c ON c.libro_id = l.id
    WHERE ${condizioni.join(' AND ')}
    GROUP BY l.id
    ${having}
    ORDER BY l.titolo ASC
  `;

  return db.prepare(sql).all(parametri);
}

// LEFT JOIN per recuperare il libro richiesto anche quando non ha nessuna copia associata
const trovaLibroPerIdStmt = db.prepare(`
  SELECT l.id,
         l.titolo,
         l.autore,
         l.genere,
         l.anno_pubblicazione AS annoPubblicazione,
         l.descrizione,
         l.stato,
         l.data_creazione AS dataCreazione,
         l.data_aggiornamento AS dataAggiornamento,
         COUNT(CASE WHEN c.stato != 'rimossa' THEN 1 END) AS copieTotali,
         COUNT(CASE WHEN c.stato = 'disponibile' THEN 1 END) AS copieDisponibili
  FROM libri l
  LEFT JOIN copie_libro c ON c.libro_id = l.id
  WHERE l.id = ?
  GROUP BY l.id
`);

const listaAutoriStmt = db.prepare(`
  SELECT DISTINCT autore
  FROM libri
  WHERE stato = 'visibile'
  ORDER BY autore ASC
`);

const creaLibroStmt = db.prepare(`
  INSERT INTO libri (titolo, autore, genere, anno_pubblicazione, descrizione)
  VALUES (@titolo, @autore, @genere, @annoPubblicazione, @descrizione)
`);

const aggiornaLibroStmt = db.prepare(`
  UPDATE libri
  SET titolo = @titolo,
      autore = @autore,
      genere = @genere,
      anno_pubblicazione = @annoPubblicazione,
      descrizione = @descrizione,
      data_aggiornamento = datetime('now')
  WHERE id = @id AND stato = 'visibile'
`);

const contaPrestitiLibroStmt = db.prepare(`
  SELECT COUNT(*) AS totale
  FROM prestiti
  WHERE libro_id = ?
`);

const contaPrenotazioniLibroStmt = db.prepare(`
  SELECT COUNT(*) AS totale
  FROM prenotazioni
  WHERE libro_id = ? AND stato = 'in_attesa'
`);

const rimuoviLibroStmt = db.prepare(`
  UPDATE libri
  SET stato = 'rimosso', data_aggiornamento = datetime('now')
  WHERE id = ?
`);

const rimuoviCopieLibroStmt = db.prepare(`
  UPDATE copie_libro
  SET stato = 'rimossa'
  WHERE libro_id = ? AND stato = 'disponibile'
`);

function trovaLibroPerId(id) {
  return trovaLibroPerIdStmt.get(id);
}

function listaAutori() {
  return listaAutoriStmt.all();
}

function creaLibro(datiLibro) {
  const info = creaLibroStmt.run(datiLibro);
  return info.lastInsertRowid;
}

const creaLibroConCopie = db.transaction((datiLibro) => {
  const libroId = creaLibro(datiLibro);

  // Import locale per evitare dipendenze circolari tra repository
  const copieRepo = require('./copie.repo');
  const copie = copieRepo.aggiungiCopie(libroId, datiLibro.numeroCopie);

  return { libroId, copie };
});

function aggiornaLibro(datiLibro) {
  const info = aggiornaLibroStmt.run(datiLibro);
  return info.changes;
}

// La rimozione e' logica, il libro non compare piu' nel catalogo
// resta nel db per storico, esportazioni e statistiche
const rimuoviLibro = db.transaction((libroId) => {

  // Prima di rimuovere un libro, verifico che esista e sia visibile
  const libro = trovaLibroPerIdStmt.get(libroId);

  // Se il libro non esiste o è già rimosso, restituisco un errore specifico
  if (!libro || libro.stato !== 'visibile') {
    return {
      ok: false, motivo: 'libro_non_trovato'
    };
  }

  const prestitiAttivi = db.prepare(`
    SELECT COUNT(*) AS totale
    FROM prestiti
    WHERE libro_id = ? AND stato IN ('attivo','scaduto')
  `).get(libroId).totale;

  // Non posso rimuovere un libro se ci sono prestiti attivi o scaduti
  if (prestitiAttivi > 0) {
    return {
      ok: false, motivo: 'prestiti_attivi'
    };
  }

  // Non posso rimuovere un libro se ci sono prenotazioni in attesa
  const prenotazioniAttive = contaPrenotazioniLibroStmt.get(libroId).totale;
  if (prenotazioniAttive > 0) {
    return {
      ok: false, motivo: 'prenotazioni_attive'
    };
  }

  // Se il libro è rimosso, tutte le copie disponibili le marco come "rimossa" per evitare che vengano prestate
  rimuoviCopieLibroStmt.run(libroId);

  // Segno il libro come "rimosso"
  rimuoviLibroStmt.run(libroId);

  return {
    ok: true
  };
});

function contaPrestitiLibro(libroId) {
  return contaPrestitiLibroStmt.get(libroId).totale;
}

// COALESCE serve a trattare i casi in cui un libro non ha prestiti o prenotazioni, restituendo 0 invece di NULL
// LEFT JOIN E GROP BY permettono di ottenere tutti i libri, anche quelli senza prestiti o prenotazioni,
//  e di contare correttamente le richieste totali
// DESC ordina i libri in ordine decrescente di richieste totali
const libriPiuRichiestiStmt = db.prepare(`
  SELECT
    l.id,
    l.titolo,
    l.autore,
    COALESCE(p.numero_prestiti, 0) AS numero_prestiti,
    COALESCE(pr.numero_prenotazioni, 0) AS numero_prenotazioni,
    COALESCE(p.numero_prestiti, 0) + COALESCE(pr.numero_prenotazioni, 0) AS richieste_totali
  FROM libri l
  LEFT JOIN (
    SELECT libro_id, COUNT(*) AS numero_prestiti
    FROM prestiti
    GROUP BY libro_id
  ) p ON p.libro_id = l.id
  LEFT JOIN (
    SELECT libro_id, COUNT(*) AS numero_prenotazioni
    FROM prenotazioni
    GROUP BY libro_id
  ) pr ON pr.libro_id = l.id
  WHERE COALESCE(p.numero_prestiti, 0) + COALESCE(pr.numero_prenotazioni, 0) > 0
  ORDER BY richieste_totali DESC, l.titolo ASC
  LIMIT 5
`);

function libriPiuRichiesti() {

  // Mappo i risultati per aggiungere la posizione in classifica, partendo da 1
  return libriPiuRichiestiStmt.all().map((libro, index) => {
    return {
      id: libro.id,
      titolo: libro.titolo,
      autore: libro.autore,
      numero_prestiti: libro.numero_prestiti,
      numero_prenotazioni: libro.numero_prenotazioni,
      richieste_totali: libro.richieste_totali,
      posizione: index + 1,
    };
  });
}

// Esporto solo le funzioni che servono
module.exports = {
  cercaLibri,
  trovaLibroPerId,
  listaAutori,
  creaLibro,
  creaLibroConCopie,
  aggiornaLibro,
  rimuoviLibro,
  contaPrestitiLibro,
  libriPiuRichiesti,
};
