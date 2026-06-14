// Funzione per pulire e formattare i valori per il CSV.
// Se il valore è null o undefined, restituisco una stringa vuota
function pulisciValoreCsv(valore) {
  if (valore === null || valore === undefined) {
    return '';
  }

  // Risolvo problemi di formattazione del csv
  const testo = String(valore);
  const testoConVirgoletteDoppie = testo.replace(/"/g, '""');
  return `"${testoConVirgoletteDoppie}"`;
}

// Ogni valore viene racchiuso tra virgolette per evitare problemi con virgole presenti nei titoli o nei nomi
function creaCsvPrestiti(prestiti) {
  const intestazioni = [
    'id prestito',
    'nome utente',
    'email utente',
    'titolo libro',
    'autore',
    'codice copia',
    'data inizio',
    'data scadenza',
    'data restituzione',
    'stato prestito',
  ];

  // Creo un array di righe, partendo dalle intestazioni formattate per il CSV
  const righe = [intestazioni.map(pulisciValoreCsv).join(',')];

  // Aggiungo una riga per ogni prestito, con i valori formattati e puliti per il CSV
  for (const prestito of prestiti) {
    const riga = [
      prestito.id,
      prestito.nomeUtente,
      prestito.emailUtente,
      prestito.titolo,
      prestito.autore,
      prestito.codiceCopia,
      prestito.dataInizio,
      prestito.dataScadenza,
      prestito.dataRestituzione,
      prestito.statoPrestito,
    ];
    righe.push(riga.map(pulisciValoreCsv).join(','));
  }
  return righe.join('\n');
}

module.exports = {
  creaCsvPrestiti,
};