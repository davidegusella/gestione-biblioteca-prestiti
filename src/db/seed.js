const bcrypt = require('bcrypt');
const db = require('./connection');
require('./init');

// Nel db viene salvata la password con hash bcrypt
const passwordHash = bcrypt.hashSync('Password123', 10);

// Funzione utile per evitare duplicati se eseguo più volte lo script di seed
function svuotaTabelle() {

  // Elimino le tabelle in ordine di dipendenza
  db.prepare('DELETE FROM prenotazioni').run();
  db.prepare('DELETE FROM prestiti').run();
  db.prepare('DELETE FROM copie_libro').run();
  db.prepare('DELETE FROM libri').run();
  db.prepare('DELETE FROM utenti').run();

  // Azzero l'autoincrement degli id
  db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('prenotazioni','prestiti','copie_libro','libri','utenti')").run();
}

const inserimentoUtente = db.prepare(`
  INSERT INTO utenti (email, password_hash, nome, ruolo)
  VALUES (?, ?, ?, ?)
`);

const inserimentoLibro = db.prepare(`
  INSERT INTO libri (titolo, autore, genere, anno_pubblicazione, descrizione)
  VALUES (?, ?, ?, ?, ?)
`);

const inserimentoCopiaLibro = db.prepare(`
  INSERT INTO copie_libro (libro_id, codice_inventario, stato)
  VALUES (?, ?, ?)
`);

const inserimentoPrestitoLibro = db.prepare(`
  INSERT INTO prestiti (utente_id, libro_id, copia_id, data_inizio, data_scadenza, data_restituzione, stato)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const aggiornaCopiaLibro = db.prepare(`
  UPDATE copie_libro SET stato = ? WHERE id = ?
`);

const inserisciPrenotazione = db.prepare(`
  INSERT INTO prenotazioni (utente_id, libro_id, stato, posizione_coda)
  VALUES (?, ?, ?, ?)
`);

const popolaDatabase = db.transaction(() => {

  // Se una query fallisce, SQLite annulla tutto il popolamento e il db non resta in uno stato incoerente
  svuotaTabelle();

  const bibliotecarioId = inserimentoUtente.run('bibliotecario@biblioteca.it',
      passwordHash, 'Bibliotecario Test', 'bibliotecario').lastInsertRowid;
  const utenteId = inserimentoUtente.run('utente@biblioteca.it',
      passwordHash, 'Utente Test', 'utente').lastInsertRowid;
  const utenteDueId = inserimentoUtente.run('mario.rossi@example.com',
      passwordHash, 'Mario Rossi', 'utente').lastInsertRowid;

  const libri = [
    ['Il nome della rosa', 'Umberto Eco', 'Romanzo storico', 1980, 'Un romanzo storico ambientato in un monastero medievale.'],
    ['Se questo è un uomo', 'Primo Levi', 'Memoriale', 1947, 'Testimonianza fondamentale sulla deportazione.'],
    ['Il barone rampante', 'Italo Calvino', 'Romanzo', 1957, 'La storia di Cosimo che decide di vivere sugli alberi.'],
    ['1984', 'George Orwell', 'Distopia', 1949, 'Un classico della letteratura distopica.'],
    ['Fondazione', 'Isaac Asimov', 'Fantascienza', 1951, 'Primo volume del ciclo della Fondazione.'],
    ['Orgoglio e pregiudizio', 'Jane Austen', 'Classico', 1813, 'Romanzo classico sulle relazioni sociali e familiari.'],
    ['Il signore degli anelli', 'J. R. R. Tolkien', 'Fantasy', 1954, 'Una grande avventura fantasy nella Terra di Mezzo.'],
    ['Clean Code', 'Robert C. Martin', 'Informatica', 2008, 'Libro tecnico sulla scrittura di codice leggibile.']
  ];

  // Inserisco i libri e salvo gli id generati
  const libroIds = [];

  for (const libro of libri) {
    const titolo = libro[0];
    const autore = libro[1];
    const genere = libro[2];
    const annoPubblicazione = libro[3];
    const descrizione = libro[4];

    const risultatoInserimento = inserimentoLibro.run(
        titolo,
        autore,
        genere,
        annoPubblicazione,
        descrizione
    );

    libroIds.push(risultatoInserimento.lastInsertRowid);
  }

  // Ogni libro puo' avere una o piu' copie, con codice di inventario univoco e stato "disponibile"
  const copiePerLibro = [2, 1, 3, 1, 2, 1, 2, 1];
  const copiaIdsPerLibro = new Map();

  // Scorro tutta la lista dei libri
  for (let i = 0; i < libroIds.length; i += 1) {

    const libroId = libroIds[i];
    const copieIds = [];

    // Ciclo per inserimento copie libro, con codice univoco per ogni copia
    for (let j = 1; j <= copiePerLibro[i]; j += 1) {

      // Il codice e' formato da "LIB-" + id libro + numero copia, con zeri iniziali per uniformare la lunghezza
      const codice = `LIB-${String(libroId).padStart(3, '0')}-${String(j).padStart(2, '0')}`;

      // Inserisco la copia del libro con stato di default: "disponibile"
      const infoCopia = inserimentoCopiaLibro.run(libroId, codice, 'disponibile');

      copieIds.push(infoCopia.lastInsertRowid);
    }

    // Salvo la lista delle copie per quel libro
    copiaIdsPerLibro.set(libroId, copieIds);
  }

  // Prestito attivo, per mostrare l'area personale dell'utente
  const copiaEco = copiaIdsPerLibro.get(libroIds[0])[0];
  inserimentoPrestitoLibro.run(utenteId, libroIds[0], copiaEco, '2026-06-14', '2026-07-14', null, 'attivo');
  aggiornaCopiaLibro.run('in_prestito', copiaEco);

  // Prestito scaduto e prenotazione in coda, per restituzione con assegnazione al primo prenotato
  const copiaOrwell = copiaIdsPerLibro.get(libroIds[3])[0];
  inserimentoPrestitoLibro.run(utenteDueId, libroIds[3], copiaOrwell, '2026-05-01', '2026-05-31', null, 'scaduto');
  aggiornaCopiaLibro.run('in_prestito', copiaOrwell);
  inserisciPrenotazione.run(utenteId, libroIds[3], 'in_attesa', 1);

  // Prestito gia' restituito, per mostrare lo storico
  const copiaLevi = copiaIdsPerLibro.get(libroIds[1])[0];
  inserimentoPrestitoLibro.run(utenteId, libroIds[1], copiaLevi, '2026-05-01', '2026-05-31', '2026-05-20', 'restituito');

  // Prestito scaduto, per testare lo stato dei prestiti
  const copiaCleanCode = copiaIdsPerLibro.get(libroIds[7])[0];
  inserimentoPrestitoLibro.run(utenteDueId, libroIds[7], copiaCleanCode, '2026-05-14', '2026-06-01', null, 'scaduto');
  aggiornaCopiaLibro.run('in_prestito', copiaCleanCode);

  console.log('Seed completato. Utente bibliotecario creato con id:', bibliotecarioId);
});

popolaDatabase();
