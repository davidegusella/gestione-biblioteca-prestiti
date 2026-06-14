// Questo file definisce le rotte "API" per la gestione dei libri. Risposta in JSON anzichè html
const express = require('express');
const libriRepo = require('../repositories/libri.repo');
const { leggiInteroPositivo } = require('../helpers/numeriHelper');
const router = express.Router();

// GET /api/libri/:id/disponibilita
// Endpoint JSON chiamato in modo asincrono da public/app.js (con fetch) per aggiornare
// il numero di copie disponibili nella pagina dettaglio senza ricaricarla tutta
router.get('/api/libri/:id/disponibilita', (richiesta, risposta) => {

  const id = leggiInteroPositivo(richiesta.params.id);

  // Se l'id non è un intero positivo, restituisce un errore 400 con un messaggio JSON
  if (!id) {
    return risposta.status(400).json({ errore: 'id_non_valido' });
  }

  // Trova il libro per id, se non esiste o non è visibile, restituisce un errore 404 con un messaggio JSON
  const libro = libriRepo.trovaLibroPerId(id);
  if (!libro || libro.stato !== 'visibile') {
    return risposta.status(404).json({ errore: 'libro_non_trovato' });
  }

  // Restituisce un oggetto JSON con le informazioni sulla disponibilità del libro
  return risposta.json({
    libroId: libro.id,
    copieTotali: libro.copieTotali,
    copieDisponibili: libro.copieDisponibili,
  });
});

module.exports = router;
