const express = require('express');
const libriRepo = require('../repositories/libri.repo');
const prestitiRepo = require('../repositories/prestiti.repo');
const { richiediAutenticazione } = require('../middleware/auth');
const { leggiInteroPositivo } = require('../helpers/numeriHelper');
const router = express.Router();

function leggiId(valore) {
  return leggiInteroPositivo(valore);
}

// Rotta per creare un prestito per un libro, accessibile solo agli utenti non bibliotecari
router.post('/libri/:id/prestito', richiediAutenticazione, (richiesta,
                                                            risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  // Legge e valida l'id del libro dalla route, se non è valido reindirizzo alla lista dei libri
  // con un messaggio di errore
  const libroId = leggiId(richiesta.params.id);
  if (!libroId) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non valido.' };
    return risposta.redirect(303, '/libri');
  }

  // Trova il libro per id, se non esiste o non è visibile reindirizzo alla lista dei libri con un messaggio di errore
  const libro = libriRepo.trovaLibroPerId(libroId);
  if (!libro || libro.stato !== 'visibile') {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non trovato.' };
    return risposta.redirect(303, '/libri');
  }

  // Crea il prestito, se non è possibile creo un messaggio di errore specifico in base al motivo del fallimento
  const risultato = prestitiRepo.creaPrestito(richiesta.session.utenteId, libroId);
  if (!risultato.ok) {
    let messaggio = 'Non è stato possibile creare il prestito.';
    if (risultato.motivo === 'prestito_duplicato') {
      messaggio = 'Hai già un prestito attivo per questo libro.';
    }
    if (risultato.motivo === 'nessuna_copia_disponibile') {
      messaggio = 'Nessuna copia disponibile. Puoi prenotarti in coda.';
    }
    if (risultato.motivo === 'prenotazioni_in_attesa') {
      messaggio = 'Questo libro ha prenotazioni in coda: le copie disponibili sono riservate agli utenti prenotati.';
    }
    richiesta.session.flash = { tipo: 'error', messaggio };
    return risposta.redirect(303, `/libri/${libroId}`);
  }

  richiesta.session.flash = { tipo: 'success', messaggio: 'Prestito creato correttamente.' };
  return risposta.redirect(303, '/utente/prestiti');
});

// Rotta per visualizzare la lista dei prestiti dell'utente, accessibile solo agli utenti non bibliotecari
router.get('/utente/prestiti', richiediAutenticazione, (richiesta, risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  // Aggiorna lo stato dei prestiti scaduti prima di cercare i prestiti dell'utente, in modo che lo stato sia corretto
  prestitiRepo.aggiornaPrestitiScaduti();
  risposta.render('utente/prestiti', {
    title: 'I miei prestiti',
    prestiti: prestitiRepo.listaPrestitiUtente(richiesta.session.utenteId),
  });
});

// Rotta per restituire un prestito, accessibile solo agli utenti non bibliotecari e solo per i propri prestiti
router.post('/prestiti/:id/restituisci', richiediAutenticazione, (richiesta, risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  // Leggo e controllo l'id del prestito dalla route, se non è valido reindirizzo alla lista dei prestiti
  // dell'utente con un messaggio di errore
  const prestitoId = leggiId(richiesta.params.id);
  if (!prestitoId) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Prestito non valido.' };
    return risposta.redirect(303, '/utente/prestiti');
  }

  // Restituisce il prestito, se non è possibile farlo, creo un messaggio di errore specifico in base al motivo
  const risultato = prestitiRepo.restituisciPrestito(prestitoId, richiesta.session.utenteId, false);
  if (!risultato.ok) {
    let messaggio = 'Non è stato possibile restituire il libro.';
    if (risultato.motivo === 'non_autorizzato') {
      messaggio = 'Non puoi restituire un prestito di un altro utente.';
    }
    if (risultato.motivo === 'gia_restituito') {
      messaggio = 'Questo prestito è già stato restituito.';
    }
    if (risultato.motivo === 'prestito_non_trovato') {
      messaggio = 'Prestito non trovato.';
    }
    richiesta.session.flash = { tipo: 'error', messaggio };
  } else {
    let messaggio = 'Libro restituito correttamente.';
    if (risultato.assegnatoInCoda) {
      messaggio = 'Libro restituito correttamente e assegnato al primo utente in coda.';
    }
    richiesta.session.flash = { tipo: 'success', messaggio };
  }

  // Reindirizzo alla lista dei prestiti dell'utente
  return risposta.redirect(303, '/utente/prestiti');
});

module.exports = router;
