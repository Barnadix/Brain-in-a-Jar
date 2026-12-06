// dice.js — Le jeu de dés : fonctions "pures" (entrées → sortie), sans état ni affichage.

// Lance "count" dés à 6 faces, renvoie un tableau, ex. [2, 5, 3, 6, 1]
export function rollDice(count) {
  const dice = [];
  for (let i = 0; i < count; i++) {
    dice.push(Math.floor(Math.random() * 6) + 1);
  }
  return dice;
}

// Cherche 4 dés formant 2 paires de même total.
// Renvoie les POSITIONS des dés, ex. [[0, 3], [1, 2]], ou null si c'est raté.
// (Les positions, pas les valeurs : avec deux "6", il faut savoir lequel allumer.)
export function findTwoPairs(dice) {
  const n = dice.length;
  // On essaie toutes les combinaisons de 4 dés (a < b < c < d)...
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      for (let c = b + 1; c < n; c++) {
        for (let d = c + 1; d < n; d++) {
          const A = dice[a], B = dice[b], C = dice[c], D = dice[d];
          // ...et les 3 façons de couper 4 dés en 2 paires
          if (A + B === C + D) return [[a, b], [c, d]];
          if (A + C === B + D) return [[a, c], [b, d]];
          if (A + D === B + C) return [[a, d], [b, c]];
        }
      }
    }
  }
  return null;
}
