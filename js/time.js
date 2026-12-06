// time.js — Le temps du jeu : heure de l'appareil, "jour de jeu" qui commence à 4 h 22,
// et horloge qui ne recule jamais (anti-triche).

// Un nouveau jour de jeu commence à 4 h 22 (clin d'œil à 42)
export const DAY_START_MINUTES = 4 * 60 + 22;

// Décalage d'horloge pour les tests (mode ?debug) : permet de "voyager dans le temps"
export const clock = {
  offsetMs: 0,
};

// Heure "brute" : celle de l'appareil (+ décalage de test éventuel)
export function getDeviceNow() {
  return new Date(Date.now() + clock.offsetMs);
}

// Heure utilisée par le jeu : jamais plus tôt que le dernier moment déjà vu.
// Si l'horloge de l'appareil recule, le jeu reste figé jusqu'à ce qu'elle le rattrape.
export function getGameNow(lastSeenAt) {
  return new Date(Math.max(getDeviceNow().getTime(), lastSeenAt || 0));
}

// "Date de jeu" d'un instant, sous forme 'AAAA-MM-JJ'.
// On recule de 4 h 22 : à 3 h du matin on est encore sur le jour d'hier.
export function getGameDate(date) {
  const shifted = new Date(date.getTime() - DAY_START_MINUTES * 60 * 1000);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Nombre de jours de jeu entre deux dates 'AAAA-MM-JJ' (b − a).
// On passe par Date.UTC : pas de piège avec les changements d'heure été/hiver.
export function daysBetween(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}
