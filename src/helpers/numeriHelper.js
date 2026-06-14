// Helper per leggere e validare valori numerici provenienti dai form.

// Limite massimo di copie di un libro aggiungibili o rimuovibili in una singola operazione
const MAX_COPIE_PER_OPERAZIONE = 100;

/* Legge e valida un intero positivo da un valore grezzo (stringa o numero)
   return del numero se valido, null altrimenti */
function leggiInteroPositivo(valore) {
  if (valore === null || valore === undefined) {
    return null;
  }

  // Accetto solo cifre, niente segni, punti o spazi interni
  const testo = String(valore).trim();
  if (!/^\d+$/.test(testo)) {
    return null;
  }

  // Rifiuto numeri oltre il limite sicuro di JavaScript (es. valori da overflow)
  const numero = Number(testo);
  if (!Number.isSafeInteger(numero) || numero <= 0) {
    return null;
  }
  return numero;
}

/* Legge e valida un anno di pubblicazione
   restituisco l'anno se valido, null altrimenti */
function leggiAnnoPubblicazione(valore) {
  const anno = leggiInteroPositivo(valore);
  const annoCorrente = new Date().getFullYear();

  // Rifiuto anni precedenti alla stampa a caratteri mobili e anni futuri
  if (anno === null || anno < 1000 || anno > annoCorrente) {
    return null;
  }

  return anno;
}

/* Legge e valida un numero di copie per un'operazione
   restituisco il numero di copie se valido, null altrimenti */
function leggiNumeroCopie(valore) {
  const numero = leggiInteroPositivo(valore);

  // Rifiuto quantità superiori al limite per evitare operazioni massive accidentali
  if (numero === null || numero > MAX_COPIE_PER_OPERAZIONE) {
    return null;
  }
  return numero;
}

module.exports = {
  leggiInteroPositivo,
  leggiAnnoPubblicazione,
  leggiNumeroCopie,
  MAX_COPIE_PER_OPERAZIONE,
};
