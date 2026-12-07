// save.js — La sauvegarde sur l'appareil (localStorage).
// C'est le SEUL fichier qui sait OÙ on sauvegarde : pour passer plus tard à une sauvegarde
// en ligne (Firebase, Supabase…), on ne changera que ce fichier.
//
// Format de la sauvegarde (prévu dès maintenant pour plusieurs cerveaux et l'historique) :
// {
//   version: 1,
//   savedAt: 1765000000000,
//   player:   { caretaker: 'Raph' },     // profil du joueur sur cet appareil
//   brains:   [ { ...cerveau }, ... ],    // cerveaux en cours (1 pour l'instant, 3 max à l'étape 10)
//   activeId: 'abc123',                   // cerveau affiché
//   history:  [ { ...fiche }, ... ],      // cerveaux morts (rapports de spécimen, étape 11)
// }

const SAVE_KEY = 'brain-in-a-jar/save';
export const SAVE_VERSION = 1;

// Lit la sauvegarde. Renvoie null s'il n'y en a pas (premier lancement) ou si elle est illisible.
export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw === null) return null;
    const data = JSON.parse(raw);
    if (data.version !== SAVE_VERSION) {
      // Plus tard : ici on "migrera" les anciennes versions vers la nouvelle
      console.warn('Sauvegarde dans une version inconnue :', data.version);
      return null;
    }
    return data;
  } catch (error) {
    // Sauvegarde abîmée : on en garde une copie pour pouvoir enquêter, et on repart de zéro
    console.error('Sauvegarde illisible, copie gardée sous "' + SAVE_KEY + '/broken"', error);
    localStorage.setItem(SAVE_KEY + '/broken', localStorage.getItem(SAVE_KEY));
    return null;
  }
}

// Écrit la sauvegarde (texte JSON). Échoue sans planter le jeu (navigation privée, mémoire pleine…).
export function saveGame(game) {
  try {
    const data = { ...game, version: SAVE_VERSION, savedAt: Date.now() };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error('Impossible de sauvegarder', error);
  }
}

// Efface tout (outil de test)
export function clearSave() {
  localStorage.removeItem(SAVE_KEY);
  localStorage.removeItem(DEBUG_CLOCK_KEY);
}

// Mode ?debug : le décalage d'horloge du "voyage dans le temps" est gardé aussi.
// Sinon, après un rechargement, l'anti-recul figerait le jeu dans le futur pendant des jours.
const DEBUG_CLOCK_KEY = 'brain-in-a-jar/debug-clock';
export function loadDebugClock() {
  return Number(localStorage.getItem(DEBUG_CLOCK_KEY)) || 0;
}
export function saveDebugClock(offsetMs) {
  localStorage.setItem(DEBUG_CLOCK_KEY, String(offsetMs));
}
