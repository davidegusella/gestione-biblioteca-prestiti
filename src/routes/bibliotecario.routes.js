// Gestisco le rotte per le funzionalità del bibliotecario, come la gestione dei libri, delle copie,
// dei prestiti e delle prenotazioni
const express = require('express');
const libriRepo = require('../repositories/libri.repo');
const enumGeneriLibri = require('../enums/enumGeneriLibri');
const copieRepo = require('../repositories/copie.repo');
const prestitiRepo = require('../repositories/prestiti.repo');
const prenotazioniRepo = require('../repositories/prenotazioni.repo');
const utentiRepo = require('../repositories/utenti.repo');
const { richiediBibliotecario } = require('../middleware/auth');
const { leggiInteroPositivo, leggiAnnoPubblicazione, leggiNumeroCopie } = require('../helpers/numeriHelper');
const router = express.Router();
router.use(richiediBibliotecario);

const leggiId = leggiInteroPositivo;

function generiDisponibili() {
  return enumGeneriLibri.listaGeneriLibri();
}

// Funzione di utilità per renderizzare il form di creazione/modifica libro, con i dati e gli errori passati
function renderFormLibro(risposta, stato, dati) {
  const generi = generiDisponibili();

  const datiVista = {
    title: dati.title,
    azione: dati.azione,
    libro: dati.libro,
    errori: dati.errori,
    modifica: dati.modifica,
    generi,
  };

  return risposta.status(stato).render('bibliotecario/formLibro', datiVista);
}

// Funzione di utilità per validare i dati del libro dal body della richiesta, restituendo un oggetto con i dati
// validati e gli errori
function validaLibro(body) {
  const titolo = String(body.titolo || '').trim();
  const autore = String(body.autore || '').trim();
  const genere = String(body.genere || '').trim();
  const descrizione = String(body.descrizione || '').trim();

  const annoPubblicazione = leggiAnnoPubblicazione(body.annoPubblicazione);
  const numeroCopie = leggiNumeroCopie(body.numeroCopie);

  const errori = [];
  if (!titolo) {
    errori.push('Il titolo è obbligatorio.');
  }
  if (!autore) {
    errori.push("L'autore è obbligatorio.");
  }
  if (!genere) {
    errori.push('Il genere è obbligatorio.');
  } else if (!enumGeneriLibri.genereLibroValido(genere)) {
    errori.push('Il genere selezionato non è valido.');
  }

  // Controllo che l'anno di pubblicazione sia un intero compreso tra 1000 e l'anno corrente
  if (annoPubblicazione === null) {
    errori.push("L'anno di pubblicazione deve essere tra 1000 e l'anno corrente.");
  }

  // Controllo che il numero di copie sia un intero tra 1 e 100
  if (body.numeroCopie !== undefined) {
    if (numeroCopie === null) {
      errori.push('Il numero di copie deve essere tra 1 e 100.');
    }
  }

  return {
    dati: {
      titolo,
      autore,
      genere,
      annoPubblicazione,
      descrizione,
      numeroCopie,
    },
    errori,
  };
}

// Funzione di utilità per leggere i filtri dei prestiti dalla query string, restituendo un oggetto con i filtri validi
function leggiFiltriPrestiti(query) {
  const filtri = {};
  const utenteId = leggiId(query.utenteId);
  const libroId = leggiId(query.libroId);
  const stato = String(query.stato || '').trim();

  if (utenteId) {
    filtri.utenteId = utenteId;
  }
  if (libroId) {
    filtri.libroId = libroId;
  }
  if (stato === 'attivo' || stato === 'restituito' || stato === 'scaduto') {
    filtri.stato = stato;
  }

  return filtri;
}

// Rotte per il dashboard del bibliotecario, la gestione dei libri, delle copie, dei prestiti e delle prenotazioni
router.get('/', (richiesta, risposta) => {

  // Aggiorno lo stato dei prestiti scaduti prima di mostrare la dashboard, in modo che le statistiche siano aggiornate
  prestitiRepo.aggiornaPrestitiScaduti();
  const prestiti = prestitiRepo.listaPrestitiBibliotecario({});
  const prenotazioni = prenotazioniRepo.listaPrenotazioniBibliotecario();
  const libri = libriRepo.cercaLibri({});

  // Renderizzo la dashboard del bibliotecario con le statistiche principali e i libri più richiesti
  risposta.render('bibliotecario/dashboard', {
    title: 'Dashboard bibliotecario',
    totalePrestiti: prestiti.length,
    totalePrenotazioni: prenotazioni.length,
    totaleLibri: libri.length,
    libriPiuRichiesti: libriRepo.libriPiuRichiesti(),
  });
});

// Rotte per la gestione dei libri, con form di creazione e modifica, validazione dei dati e gestione delle copie
router.get('/libri', (richiesta, risposta) => {
  risposta.render('bibliotecario/libri', {
    title: 'Gestione libri',
    libri: libriRepo.cercaLibri({}),
  });
});

// Rotta per mostrare il form di creazione di un nuovo libro, con dati vuoti e senza errori
router.get('/libri/nuovo', (richiesta, risposta) => {
  renderFormLibro(risposta, 200, {
    title: 'Nuovo libro',
    azione: '/bibliotecario/libri',
    libro: { titolo: '', autore: '', genere: '', annoPubblicazione: '', descrizione: '', numeroCopie: 1 },
    errori: null,
    modifica: false,
  });
});

// Rotta per gestire la creazione di un nuovo libro, con validazione dei dati,
// gestione degli errori e aggiunta delle copie
router.post('/libri', (richiesta, risposta) => {

  // Validazione dei dati del libro dal body della richiesta, restituendo un oggetto con i dati validati e gli errori
  const validazione = validaLibro(richiesta.body);

  // Se ci sono errori di validazione, renderizzo di nuovo il form con gli errori e i dati inseriti
  if (validazione.errori.length > 0) {
    return renderFormLibro(risposta, 400, {
      title: 'Nuovo libro',
      azione: '/bibliotecario/libri',
      libro: validazione.dati,
      errori: validazione.errori,
      modifica: false,
    });
  }

  // Se i dati sono validi, creo il libro e le copie iniziali in un'unica transazione
  libriRepo.creaLibroConCopie(validazione.dati);

  // Reindirizzo alla lista dei libri con un messaggio di successo
  richiesta.session.flash = { tipo: 'success', messaggio: 'Libro creato correttamente.' };
  return risposta.redirect(303, '/bibliotecario/libri');
});

// Rotta per mostrare il form di modifica di un libro esistente, con i dati del libro precompilati e senza errori
router.get('/libri/:id/modifica', (richiesta, risposta, next) => {
  const id = leggiId(richiesta.params.id);
  if (!id) {
    return next();
  }

  // Trova il libro per id, se non esiste o non è visibile, restituisce un errore 404
  const libro = libriRepo.trovaLibroPerId(id);
  if (!libro || libro.stato !== 'visibile') {
    return next();
  }

  renderFormLibro(risposta, 200, {
    title: 'Modifica libro',
    azione: `/bibliotecario/libri/${id}`,
    libro,
    errori: null,
    modifica: true,
  });
});

// Gestione di modifica di un libro esistente, con validazione dei dati, gestione degli errori e aggiornamento del libro
router.post('/libri/:id', (richiesta,
                           risposta, next) => {

  // Validazione dell'id del libro dalla stringa dei parametri, restituendo null se non è valido
  const id = leggiId(richiesta.params.id);
  if (!id) {
    return next();
  }

  // Trova il libro per id, se non esiste o non è visibile, restituisce errore
  const libro = libriRepo.trovaLibroPerId(id);
  if (!libro || libro.stato !== 'visibile') {
    return next();
  }

  // Validazione dei dati del libro dal body della richiesta, restituendo un oggetto con i dati validati e gli errori
  const validazione = validaLibro(richiesta.body);
  if (validazione.errori.length > 0) {
    validazione.dati.id = id;
    return renderFormLibro(risposta, 400, {
      title: 'Modifica libro',
      azione: `/bibliotecario/libri/${id}`,
      libro: validazione.dati,
      errori: validazione.errori,
      modifica: true,
    });
  }

  // Se i dati sono validi, aggiorno il libro nel repository e reindirizzo alla lista
  // dei libri con un messaggio di successo
  validazione.dati.id = id;
  libriRepo.aggiornaLibro(validazione.dati);
  richiesta.session.flash = { tipo: 'success', messaggio: 'Libro modificato correttamente.' };
  return risposta.redirect(303, '/bibliotecario/libri');
});

// Rotta per gestire la rimozione di un libro, con validazione dell'id, gestione degli errori e rimozione del libro
router.post('/libri/:id/elimina', (richiesta, risposta) => {
  const id = leggiId(richiesta.params.id);

  // Se l'id non è valido, reindirizza alla lista dei libri con un messaggio di errore
  if (!id) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non valido.' };
    return risposta.redirect(303, '/bibliotecario/libri');
  }

  // Rimuove il libro dal repository, se non è possibile rimuoverlo, reindirizza alla lista dei libri
  // con un messaggio di errore specifico
  const risultato = libriRepo.rimuoviLibro(id);
  if (!risultato.ok) {
    let messaggio = 'Non è stato possibile rimuovere il libro.';
    if (risultato.motivo === 'prestiti_attivi') {
      messaggio = 'Non puoi rimuovere un libro con prestiti attivi o scaduti.';
    }
    if (risultato.motivo === 'prenotazioni_attive') {
      messaggio = 'Non puoi rimuovere un libro con prenotazioni in attesa.';
    }
    if (risultato.motivo === 'libro_non_trovato') {
      messaggio = 'Libro non trovato.';
    }
    richiesta.session.flash = { tipo: 'error', messaggio };
  } else {
    richiesta.session.flash = { tipo: 'success', messaggio: 'Libro rimosso dal catalogo correttamente.' };
  }
  return risposta.redirect(303, '/bibliotecario/libri');
});

// Rotta per mostrare la gestione delle copie di un libro, con validazione dell'id del libro,
// gestione degli errori e visualizzazione delle copie
router.get('/libri/:id/copie', (richiesta, risposta, next) => {
  const id = leggiId(richiesta.params.id);
  if (!id) {
    return next();
  }

  // Trova il libro per id, se non esiste o non è visibile, restituisce errore
  const libro = libriRepo.trovaLibroPerId(id);
  if (!libro || libro.stato !== 'visibile') {
    return next();
  }

  // Renderizza la pagina di gestione delle copie del libro, passando il libro e la lista delle copie per quel libro
  risposta.render('bibliotecario/copie', {
    title: 'Gestione copie',
    libro,
    copie: copieRepo.listaCopiePerLibro(id),
  });
});

// Rotta per gestire l'aggiunta di copie a un libro, con validazione dell'id del libro,
// validazione del numero di copie, gestione degli errori e aggiunta delle copie
router.post('/libri/:id/copie', (richiesta, risposta) => {
  const id = leggiId(richiesta.params.id);
  const numeroCopie = leggiNumeroCopie(richiesta.body.numeroCopie);

  if (!id) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non valido.' };
    return risposta.redirect(303, '/bibliotecario/libri');
  }

  // Se il numero di copie non è un intero positivo, reindirizza alla pagina di gestione delle copie
  // con un messaggio di errore
  if (numeroCopie === null) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Il numero di copie deve essere tra 1 e 100.' };
    return risposta.redirect(303, `/bibliotecario/libri/${id}/copie`);
  }

  // Trova il libro per id, se non esiste o non è visibile, restituisce errore
  const libro = libriRepo.trovaLibroPerId(id);
  if (!libro || libro.stato !== 'visibile') {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Libro non trovato.' };
    return risposta.redirect(303, '/bibliotecario/libri');
  }

  // Aggiunge le copie al libro nel repository e reindirizza alla pagina di gestione delle
  // copie con un messaggio di successo
  const risultato = copieRepo.aggiungiCopie(id, numeroCopie);
  let messaggio = 'Copie aggiunte correttamente.';
  if (risultato.assegnazioni.length > 0) {
    const copieAssegnate = risultato.assegnazioni.length;
    let testoCopie;
    if (copieAssegnate === 1) {
      testoCopie = 'copia assegnata';
    } else {
      testoCopie = 'copie assegnate';
    }
    messaggio = `Copie aggiunte correttamente. ${copieAssegnate} ${testoCopie} agli utenti in coda.`;
  }
  richiesta.session.flash = { tipo: 'success', messaggio };
  return risposta.redirect(303, `/bibliotecario/libri/${id}/copie`);
});

// Rotta per gestire la rimozione di una copia, con validazione dell'id della copia, gestione degli errori
// e rimozione della copia
router.post('/copie/:id/rimuovi', (richiesta, risposta) => {
  const id = leggiId(richiesta.params.id);

  // Se l'id della copia non è valido, reindirizza alla lista dei libri con un messaggio di errore
  if (!id) {
    richiesta.session.flash = { tipo: 'error', messaggio: 'Copia non valida.' };
    return risposta.redirect(303, '/bibliotecario/libri');
  }

  // Rimuove la copia dal repository, se non è possibile rimuoverla, reindirizza alla pagina
  // di gestione delle copie del libro con un messaggio di errore specifico
  const risultato = copieRepo.rimuoviCopia(id);
  if (!risultato.ok) {
    let messaggio = 'Non è stato possibile rimuovere la copia.';
    if (risultato.motivo === 'copia_in_prestito') {
      messaggio = 'Non puoi rimuovere una copia attualmente in prestito.';
    }
    if (risultato.motivo === 'copia_gia_rimossa') {
      messaggio = 'Questa copia è già stata rimossa.';
    }
    richiesta.session.flash = { tipo: 'error', messaggio };

    // Se la copia non è stata trovata, reindirizza alla lista dei libri, altrimenti reindirizza alla pagina
    // di gestione delle copie del libro
    const copia = copieRepo.trovaCopiaPerId(id);
    if (copia) {
      return risposta.redirect(303, `/bibliotecario/libri/${copia.libroId}/copie`);
    }
    return risposta.redirect(303, '/bibliotecario/libri');
  }

  richiesta.session.flash = { tipo: 'success', messaggio: 'Copia rimossa correttamente.' };
  return risposta.redirect(303, `/bibliotecario/libri/${risultato.libroId}/copie`);
});

// Rotta per mostrare la lista di tutti i prestiti, con aggiornamento dello stato dei prestiti scaduti, lettura
// dei filtri dalla query string e visualizzazione dei prestiti filtrati
router.get('/prestiti', (richiesta, risposta) => {
  prestitiRepo.aggiornaPrestitiScaduti();
  const filtri = leggiFiltriPrestiti(richiesta.query);

  // Renderizza la pagina dei prestiti del bibliotecario, passando la lista dei prestiti filtrati,
  // la lista degli utenti e la lista dei libri per i filtri
  risposta.render('bibliotecario/prestiti', {
    title: 'Tutti i prestiti',
    prestiti: prestitiRepo.listaPrestitiBibliotecario(filtri),
    utenti: utentiRepo.listaUtenti(),
    libri: libriRepo.cercaLibri({}),
    filtri,
  });
});

// Rotta per mostrare la lista di tutte le prenotazioni, con visualizzazione delle prenotazioni e dei libri associati
router.get('/prenotazioni', (richiesta, risposta) => {
  risposta.render('bibliotecario/prenotazioni', {
    title: 'Tutte le prenotazioni',
    prenotazioni: prenotazioniRepo.listaPrenotazioniBibliotecario(),
  });
});

module.exports = router;
