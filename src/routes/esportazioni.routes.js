const express = require('express');
const esportazioniRepo = require('../repositories/esportazioni.repo');
const prestitiRepo = require('../repositories/prestiti.repo');
const { creaCsvPrestiti } = require('../csv');
const { richiediAutenticazione, richiediBibliotecario } = require('../middleware/auth');
const { leggiInteroPositivo } = require('../helpers/numeriHelper');
const router = express.Router();

function leggiId(valore) {
  return leggiInteroPositivo(valore);
}

// Legge i filtri dalla query string per l'esportazione dei prestiti da parte del bibliotecario
function filtriBibliotecario(query) {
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

// Invia il CSV dei prestiti al client con le intestazioni appropriate per il download
function inviaCsv(risposta, prestiti, nomeFile) {
  const csv = creaCsvPrestiti(prestiti);
  risposta.setHeader('Content-Type', 'text/csv; charset=utf-8');
  risposta.setHeader('Content-Disposition', `attachment; filename="${nomeFile}"`);
  return risposta.send(csv);
}

// Esporta i prestiti dell'utente corrente, accessibile solo agli utenti non bibliotecari
router.get('/utente/prestiti/esporta', richiediAutenticazione, (richiesta, risposta) => {
  if (risposta.locals.utenteCorrente && risposta.locals.utenteCorrente.ruolo === 'bibliotecario') {
    return risposta.status(403).end();
  }

  // Trova i prestiti dell'utente corrente per l'esportazione
  prestitiRepo.aggiornaPrestitiScaduti();
  const prestiti = esportazioniRepo.trovaPrestitiPerEsportazione({
    utenteId: richiesta.session.utenteId,
  });

  return inviaCsv(risposta, prestiti, 'storico-prestiti.csv');
});

// Esporta i prestiti filtrati per il bibliotecario, accessibile solo agli utenti con ruolo bibliotecario
router.get('/bibliotecario/prestiti/esporta', richiediBibliotecario, (richiesta, risposta) => {
  prestitiRepo.aggiornaPrestitiScaduti();
  const prestiti = esportazioniRepo.trovaPrestitiPerEsportazione(filtriBibliotecario(richiesta.query));
  return inviaCsv(risposta, prestiti, 'storico-prestiti.csv');
});

module.exports = router;
