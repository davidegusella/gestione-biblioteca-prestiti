// Enum applicativo per i generi dei libri.
// Centralizza i valori ammessi, evitando generi duplicati o scritti in modo diverso
const ENUM_GENERI_LIBRI = Object.freeze([
  'Romanzo',
  'Romanzo storico',
  'Classico',
  'Distopia',
  'Fantascienza',
  'Fantasy',
  'Informatica',
  'Memoriale',
  'Giallo',
  'Saggio',
  'Biografia',
  'Horror',
  'Avventura'
]);

function listaGeneriLibri() {
  return ENUM_GENERI_LIBRI.map(function (genere) {
    return { genere };
  });
}

function genereLibroValido(genere) {
  return ENUM_GENERI_LIBRI.includes(genere);
}

module.exports = {
  ENUM_GENERI_LIBRI,
  listaGeneriLibri,
  genereLibroValido,
};
