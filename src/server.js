// Carico la configurazione dall'env file
require('dotenv').config();

// Controllo che la variabile d'ambiente SESSION_SECRET sia definita, altrimenti esco con un messaggio di errore
if (!process.env.SESSION_SECRET) {
  console.error('Errore: SESSION_SECRET non definito nel file .env');
  process.exit(1);
}

// Inizializzo il database, creando le tabelle se non esistono già
const path = require('path');
const express = require('express');
const session = require('express-session');
const { engine } = require('express-handlebars');
const utentiRepo = require('./repositories/utenti.repo');
const flashMiddleware = require('./middleware/flash');
const libriRoutes = require('./routes/libri.routes');
const autenticazioneRoutes = require('./routes/autenticazione.routes');
const prestitiRoutes = require('./routes/prestiti.routes');
const prenotazioniRoutes = require('./routes/prenotazioni.routes');
const bibliotecarioRoutes = require('./routes/bibliotecario.routes');
const esportazioniRoutes = require('./routes/esportazioni.routes');
const apiRoutes = require('./routes/api.routes');
const app = express();

// Porta in cui il server ascolta
const PORT = process.env.PORT || 3000;

/**
 * Configuro Express di usare Handlebars (.hbs) per renderizzare le pagine HTML dell'applicazione.
 * Qui vengono definiti il layout principale, le cartelle dove trovare layout e partials,
 * e alcuni helper richiamabili direttamente nei template
 */
app.engine(
  'hbs',
  engine({
    extname: '.hbs',
    defaultLayout: 'principale',
    layoutsDir: path.join(__dirname, '..', 'views', 'layouts'),
    partialsDir: path.join(__dirname, '..', 'views', 'partials'),

    // Helper per controlli
    helpers: {

      // Verifico che due valori sono uguali
      eq(a, b) {
        return a === b;
      },

      // Verifico che due valori sono diversi
      notEq(a, b) {
        return a !== b;
      },

      // Mostro solo la parte data (aaaa-mm-gg) tagliando ai primi 10 caratteri della stringa ISO
      formattaData(valore) {
        if (!valore) {
          return '-';
        }
        return String(valore).slice(0, 10);
      },
    },
  })
);

// Imposto la cartella delle views e il motore di template da usare per renderizzare le pagine HTML
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, '..', 'views'));

// Middleware per servire i file statici (CSS, immagini, ecc.) dalla cartella public e normalizzare i dati dei form
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: false }));

// Configurazione del middleware di sessione, permetto di mantenere lo stato dell'utente tra le richieste
app.use(
  session({
    name: 'connect.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {

      // httpOnly, il cookie non è leggibile da JavaScript
      httpOnly: true,

      // sameSite 'lax': aiuta contro il CSRF.
      // Il CSRF è quando un altro sito fa partire a mia insaputa una richiesta verso la mia app sfruttando il cookie
      // di sessione che il browser allega in automatico (es. POST /libri/1/prestito).
      // Con 'lax' il browser allega il cookie solo se la richiesta parte dal mio sito, sulle
      // richieste che arrivano da un altro dominio il cookie non viene
      // mandato, quindi quella richiesta risulta non autenticata e non va a buon fine
      sameSite: 'lax',

      // La sessione dura 1 ora, dopo di che l'utente dovrà autenticarsi nuovamente
      maxAge: 1000 * 60 * 60,
    },
  })
);

// Rendo disponibile l'utente corrente (se autenticato) in tutte le view
// e route dell'applicazione tramite risposta.locals.utenteCorrente
app.use((richiesta, risposta, next) => {
  if (richiesta.session.utenteId) {
    risposta.locals.utenteCorrente = utentiRepo.trovaUtentePerId(richiesta.session.utenteId);
  } else {
    risposta.locals.utenteCorrente = null;
  }
  next();
});

// Middleware per gestire i messaggi flash, permetto di mostrare messaggi di successo o di errore dopo un redirect
app.use(flashMiddleware);

// Aggiungo le rotte dell'applicazione
app.use(libriRoutes);
app.use(autenticazioneRoutes);
app.use(prestitiRoutes);
app.use(prenotazioniRoutes);
app.use('/bibliotecario', bibliotecarioRoutes);
app.use(esportazioniRoutes);
app.use(apiRoutes);

// Handler per le rotte non trovate, reindirizzo in una pagina di errore
app.use((richiesta, risposta) => {
  risposta.status(404).render('errori/404', {
    title: 'Pagina non trovata',
    path: richiesta.originalUrl,
  });
});

// Gestore globale degli errori di Express (riconoscibile dai 4 parametri: err, richiesta, risposta, next).
// Viene invocato automaticamente quando un middleware chiama next(err).
// In development mostra lo stack trace nella pagina per facilitare il debug;
// in production nasconde i dettagli per non esporre informazioni sensibili al client.
app.use((err, richiesta,
         risposta, next) => {
  console.error('[500]', err);
  let dettagli = null;
  if (process.env.NODE_ENV !== 'production') {
    let erroreDaMostrare = err;
    if (err && err.stack) {
      erroreDaMostrare = err.stack;
    }
    dettagli = String(erroreDaMostrare);
  }

  // Mostro una pagina di errore
  if (richiesta.accepts('html')) {
    return risposta.status(500).render('errori/500', {
      title: 'Errore interno',
      dettagli,
    });
  }
  return risposta.status(500).json({ errore: 'interno' });
});

app.listen(PORT, () => {
  console.log(`Gestione Biblioteca in ascolto su http://localhost:${PORT}`);
});