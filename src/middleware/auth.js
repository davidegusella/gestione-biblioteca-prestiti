/**
 * Middleware per richiedere l'autenticazione dell'utente
 * @param richiesta richiesta HTTP
 * @param risposta risposta HTTP
 * @param next middleware successivo
 */
function richiediAutenticazione(richiesta, risposta, next) {

  // Se l'utente non è autenticato, reindirizza alla pagina di accesso
  if (!richiesta.session.utenteId) {

    // Messaggio per informare l'utente che deve accedere
    richiesta.session.flash = {
      tipo: 'error',
      messaggio: 'Devi accedere per visualizzare questa pagina.',
    };

    // Salva l'URL originale per poter tornare dopo l'accesso
    richiesta.session.returnTo = richiesta.originalUrl;

    // Reindirizza alla pagina di accesso
    return risposta.redirect(303, '/accesso');
  }

  // Se l'utente è autenticato, passa al middleware successivo
  return next();
}

/**
 * Middleware per richiedere che l'utente sia un bibliotecario
 * @param richiesta richiesta HTTP
 * @param risposta risposta HTTP
 * @param next middleware successivo
 */
function richiediBibliotecario(richiesta, risposta, next) {

  // Ottieni l'utente corrente dai dati locali della risposta
  const utente = risposta.locals.utenteCorrente;

  // Se l'utente non è autenticato, reindirizza alla pagina di accesso
  if (!utente) {
    richiesta.session.flash = {
      tipo: 'error',
      messaggio: 'Devi accedere come bibliotecario.',
    };
    richiesta.session.returnTo = richiesta.originalUrl;
    return risposta.redirect(303, '/accesso');
  }

  if (utente.ruolo !== 'bibliotecario') {
    richiesta.session.flash = {
      tipo: 'error',
      messaggio: 'Non puoi accedere a questa pagina.',
    };
    return risposta.redirect(303, '/libri');
  }
  return next();
}

module.exports = {
  richiediAutenticazione,
  richiediBibliotecario,
};