// Gestisco le rotte per la registrazione, l'accesso e l'uscita degli utenti
const express = require('express');
const bcrypt = require('bcrypt');
const utentiRepo = require('../repositories/utenti.repo');
const router = express.Router();

// Non salvo mai la password in chiaro, salvo solo l'hash bcrypt ciclata 10 volte per sicurezza
const BCRYPT_ROUNDS = 10;

// Funzione per validare l'email con una regex semplice
function emailValida(email) {
  if (!email) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Registrazione, accesso e uscita degli utenti
router.get('/registrazione', (richiesta, risposta) => {

  // Renderizza la pagina di registrazione
  risposta.render('autenticazione/registrazione', {
    title: 'Registrazione',
    form: { email: '', nome: '' },
    errori: null,
  });
});

// Rotta per gestione della registrazione degli utenti
router.post('/registrazione', async (richiesta, risposta) => {
  const email = String(richiesta.body.email || '').trim().toLowerCase();
  const nome = String(richiesta.body.nome || '').trim();
  const password = String(richiesta.body.password || '');

  const errori = [];
  if (!emailValida(email)) {
    errori.push('Email non valida.');
  }
  if (nome.length < 2) {
    errori.push('Il nome deve avere almeno 2 caratteri.');
  }
  if (password.length < 8) {
    errori.push('La password deve avere almeno 8 caratteri.');
  }
  if (errori.length === 0 && utentiRepo.trovaUtentePerEmail(email)) {
    errori.push('Esiste gia un account con questa email.');
  }

  // Se ci sono errori di validazione, renderizzo di nuovo il form con gli errori e i dati inseriti
  if (errori.length > 0) {
    return risposta.status(400).render('autenticazione/registrazione', {
      title: 'Registrazione',
      form: { email, nome },
      errori,
    });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const utenteId = utentiRepo.creaUtente({
    email,
    passwordHash,
    nome,
    ruolo: 'utente',
  });

  richiesta.session.utenteId = utenteId;
  richiesta.session.flash = {
    tipo: 'success',
    messaggio: 'Registrazione completata correttamente.',
  };

  // Redirect in catalogo libri
  // 303 per andare a quell'url facendo una get
  return risposta.redirect(303, '/libri');
});

// Mostro la pagina di accesso
router.get('/accesso', (richiesta, risposta) => {

  // Renderizza la pagina di accesso
  risposta.render('autenticazione/accesso', {
    title: 'Accesso',
    form: { email: '' },
    errore: null,
  });
});

// Gestisco l'accesso degli utenti
router.post('/accesso', async (richiesta, risposta) => {
  const email = String(richiesta.body.email || '').trim().toLowerCase();
  const password = String(richiesta.body.password || '');

  // Trovo l'utente per email, se esiste
  let utente = null;
  if (email) {
    utente = utentiRepo.trovaUtentePerEmail(email);
  }

  // Verifico se le credenziali sono valide confrontando la password inserita con l'hash memorizzato
  let credenzialiValide = false;
  if (utente) {
    credenzialiValide = await bcrypt.compare(password, utente.passwordHash);
  }

  // Se le credenziali non sono valide, renderizzo di nuovo il form di accesso con un messaggio di errore
  if (!credenzialiValide) {
    return risposta.status(401).render('autenticazione/accesso', {
      title: 'Accesso',
      form: { email },
      errore: 'Credenziali non valide.',
    });
  }

  // Se le credenziali sono valide, salvo l'id dell'utente nella sessione e reindirizzo alla pagina di destinazione
  richiesta.session.utenteId = utente.id;
  let destinazione = '/libri';
  if (richiesta.session.returnTo) {
    destinazione = richiesta.session.returnTo;
    delete richiesta.session.returnTo;
  }
  return risposta.redirect(303, destinazione);
});

// Gestisco l'uscita degli utenti distruggendo la sessione e reindirizzando alla home page
router.post('/uscita', (richiesta, risposta) => {
  richiesta.session.destroy(() => {
    risposta.clearCookie('connect.sid');
    risposta.redirect(303, '/');
  });
});

module.exports = router;