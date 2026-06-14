/* Esegue il codice solo quando la struttura HTML della pagina e' pronta
   DOM = struttura pagina html */
document.addEventListener('DOMContentLoaded', () => {

  /* Cerco i form marcati con .js-confirm e intercetto il submit
     per mostrare una finestra di dialogo di conferma prima di procedere */
  const formConferma = document.querySelectorAll('.js-confirm');

  for (const form of formConferma) {

    // Intercetto l'evento submit del form per mostrare una finestra di dialogo di conferma
    form.addEventListener('submit', (event) => {

      const messaggio = form.dataset.confirm || 'Confermi l operazione?';
      const confermato = window.confirm(messaggio);
      if (!confermato) {

        // L'utente ha annullato, blocco l'invio del form
        event.preventDefault();
      }
    });
  }

  /* Se la pagina contiene un elemento con data-libro-id (pagina dettaglio libro),
     interrogo l'API per aggiornare in tempo reale il contatore delle copie disponibili
     senza ricaricare l'intera pagina html */
  const dettaglioLibro = document.querySelector('[data-libro-id]');
  if (dettaglioLibro) {

    // Leggo l'id del libro dall'attributo data-libro-id e faccio una richiesta
    const libroId = dettaglioLibro.dataset.libroId;
    fetch(`/api/libri/${libroId}/disponibilita`)
      .then((response) => response.json())
      .then((dati) => {

        // Aggiorna il contatore solo se l'elemento esiste e la risposta contiene il campo atteso
        const elemento = document.getElementById('copie-disponibili');

        // Controllo se l'elemento esiste e la risposta contiene il campo
        if (elemento && dati.copieDisponibili !== undefined) {

          // aggioro il testo dell'elemento con il numero di copie disponibili
          elemento.textContent = dati.copieDisponibili;
        }
      })
      .catch(() => {
      });
  }
});