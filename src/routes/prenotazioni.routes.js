const express = require('express');
const libriRepo = require('../repositories/libri.repo');
const prenotazioniRepo = require('../repositories/prenotazioni.repo');
const { richiediAutenticazione } = require('../middleware/auth');
const { leggiInteroPositivo } = require('../helpers/numeriHelper');
const router = express.Router();

function leggiId(valore) {
  return leggiInteroPositivo(valore);
}

// Rotta per creare una prenotazione per un libro, accessibile solo agli utenti non bibliotecari
router.post('/libri/:id/prenota', richiediAutenticazione, (richiesta, risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  // Legge e valida l'id del libro dalla route, se non è valido reindirizza alla lista dei libri
  // con un messaggio di errore
  const libroId = leggiId(richiesta.params.id);
  if (!libroId) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non valido.' };
    return risposta.redirect(303, '/libri');
  }
  const libro = libriRepo.trovaLibroPerId(libroId);
  if (!libro || libro.stato !== 'visibile') {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non trovato.' };
    return risposta.redirect(303, '/libri');
  }

  // Crea la prenotazione, se non è possibile crea un messaggio di errore specifico in base al motivo del fallimento
  const risultato = prenotazioniRepo.creaPrenotazione(richiesta.session.utenteId, libroId);
  if (!risultato.ok) {
    let messaggio = 'Non è stato possibile creare la prenotazione.';
    if (risultato.motivo === 'prestito_attivo') {
      messaggio = 'Hai già un prestito attivo per questo libro.';
    }
    if (risultato.motivo === 'prenotazione_duplicata') {
      messaggio = 'Hai già una prenotazione in attesa per questo libro.';
    }
    if (risultato.motivo === 'copia_disponibile') {
      messaggio = 'Il libro è disponibile: puoi richiedere direttamente il prestito.';
    }
    if (risultato.motivo === 'nessuna_copia_a_catalogo') {
      messaggio = 'Questo libro non ha copie a catalogo.';
    }
    richiesta.session.flash = { tipo: 'error', messaggio };
    return risposta.redirect(303, `/libri/${libroId}`);
  }

  // Se la prenotazione è stata creata correttamente, crea un messaggio di successo con la posizione in coda
  // e reindirizza alla lista delle prenotazioni dell'utente
  richiesta.session.flash = {
    tipo: 'success',
    messaggio: `Prenotazione creata correttamente. Posizione in coda: ${risultato.posizione}.`,
  };
  return risposta.redirect(303, '/utente/prenotazioni');
});

// Rotta per visualizzare la lista delle prenotazioni dell'utente, accessibile solo agli utenti non bibliotecari
router.get('/utente/prenotazioni', richiediAutenticazione, (richiesta,
                                                            risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  risposta.render('utente/prenotazioni', {
    title: 'Le mie prenotazioni',
    prenotazioni: prenotazioniRepo.listaPrenotazioniUtente(richiesta.session.utenteId),
  });
});

// Rotta per annullare una prenotazione, accessibile solo agli utenti non bibliotecari e solo per le proprie prenotazioni
router.post('/prenotazioni/:id/annulla', richiediAutenticazione, (richiesta, risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  // Leggo e valido l'id della prenotazione dalla route, se non è valido lo reindirizzo alla lista delle prenotazioni
  // con un messaggio di errore
  const id = leggiId(richiesta.params.id);
  if (!id) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Prenotazione non valida.' };
    return risposta.redirect(303, '/utente/prenotazioni');
  }

  // Provo ad annullare la prenotazione, se non è possibile creo un messaggio di errore specifico
  // in base al motivo del fallimento
  const risultato = prenotazioniRepo.annullaPrenotazione(id, richiesta.session.utenteId);
  if (!risultato.ok) {
    let messaggio = 'Non è stato possibile annullare la prenotazione.';
    if (risultato.motivo === 'non_autorizzato') {
      messaggio = 'Non puoi annullare una prenotazione di un altro utente.';
    }
    if (risultato.motivo === 'non_annullabile') {
      messaggio = 'Questa prenotazione non può essere annullata.';
    }
    if (risultato.motivo === 'prenotazione_non_trovata') {
      messaggio = 'Prenotazione non trovata.';
    }
    richiesta.session.flash = { tipo: 'error', messaggio };
  } else {
    richiesta.session.flash = { tipo: 'success', messaggio: 'Prenotazione annullata correttamente.' };
  }

  return risposta.redirect(303, '/utente/prenotazioni');
});

module.exports = router;
