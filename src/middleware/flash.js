/**
 * Flash middleware per messaggi flash (temporanei)
 * @param richiesta richiesta HTTP
 * @param risposta risposta HTTP
 * @param next middleware successivo
 */
function flashMiddleware(richiesta, risposta, next) {

  // Controllo se ci sono messaggi flash nella sessione
  if(richiesta.session && richiesta.session.flash) {

    // Inizializzo i dati locali della risposta
    risposta.locals.flash = richiesta.session.flash;

    // Rimuovo i messaggi flash dalla sessione per evitare che vengano mostrati più volte
    delete richiesta.session.flash;
  }
  next();
}

module.exports = flashMiddleware;