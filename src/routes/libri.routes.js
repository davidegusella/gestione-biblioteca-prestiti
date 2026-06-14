const express = require('express');
const libriRepo = require('../repositories/libri.repo');
const prestitiRepo = require('../repositories/prestiti.repo');
const enumGeneriLibri = require('../enums/enumGeneriLibri');
const { leggiInteroPositivo, leggiAnnoPubblicazione } = require('../helpers/numeriHelper');
const router = express.Router();

// Legge i filtri di ricerca dei libri dalla query string, restituendo un oggetto con i filtri validati e normalizzati
function leggiFiltri(query) {
  const filtri = {
    titolo: String(query.titolo || '').trim(),
    autore: String(query.autore || '').trim(),
    genere: String(query.genere || '').trim(),
    disponibilita: String(query.disponibilita || '').trim(),
    annoPubblicazione: leggiAnnoPubblicazione(query.annoPubblicazione),
  };

  // Se il filtro di disponibilità non è "disponibile" o "non_disponibile", lo resetta a una stringa vuota
  // per indicare nessun filtro
  if (filtri.disponibilita !== 'disponibile' && filtri.disponibilita !== 'non_disponibile') {
    filtri.disponibilita = '';
  }

  return filtri;
}

// Rotta per la home page
router.get('/', (richiesta, risposta) => {
  risposta.render('home', {
    title: 'Biblioteca',
  });
});

// Rotta per la lista dei libri, con aggiornamento dei prestiti scaduti e applicazione dei filtri di ricerca
router.get('/libri', (richiesta, risposta) => {

  // Aggiorna lo stato dei prestiti scaduti prima di cercare i libri, in modo che la disponibilità sia corretta
  prestitiRepo.aggiornaPrestitiScaduti();
  const filtri = leggiFiltri(richiesta.query);
  const libri = libriRepo.cercaLibri(filtri);

  // Renderizza la vista "libri/lista" passando i libri trovati, i filtri applicati e le liste di generi e autori
  // per i menu a tendina
  risposta.render('libri/lista', {
    title: 'Catalogo libri',
    libri,
    filtri,
    generi: enumGeneriLibri.listaGeneriLibri(),
    autori: libriRepo.listaAutori(),
  });
});

// Rotta per il dettaglio di un libro, con aggiornamento dei prestiti scaduti e
// visualizzazione dello storico dei prestiti
router.get('/libri/:id', (richiesta,
                          risposta, next) => {
  prestitiRepo.aggiornaPrestitiScaduti();

  // Legge e valida l'id del libro dalla route, se non è valido passa al middleware
  const id = leggiInteroPositivo(richiesta.params.id);
  if (!id) {
    return next();
  }

  // Trova il libro per id, se non esiste o non è visibile passa al middleware
  const libro = libriRepo.trovaLibroPerId(id);
  if (!libro || libro.stato !== 'visibile') {
    return next();
  }

  // Se l'utente è un bibliotecario, recupera lo storico dei prestiti del libro
  const utente = risposta.locals.utenteCorrente;
  let storico;
  if (utente && utente.ruolo === 'bibliotecario') {
    storico = prestitiRepo.storicoPrestitiLibro(id);
  }

  // Rendirizzo alla pagina di dettaglio del libro
  risposta.render('libri/dettaglio', {
    title: libro.titolo,
    libro,
    storico,
  });
});

module.exports = router;
