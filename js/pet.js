// pet.js — L'état de l'animal (les "variables process") et les règles du jeu.
// Aucun accès à l'écran ici : ce fichier ne connaît pas le HTML.
import { getGameDate, daysBetween } from './time.js';

// Nombre maximum de cerveaux en même temps
export const MAX_BRAINS = 3;
// Les règles qui dépendent de l'heure reçoivent "now" en paramètre : on peut ainsi les tester
// avec une fausse heure (comme on simule une entrée).

// Ordre de la jauge, du pire au meilleur (l'index sert à monter/descendre)
export const MOODS = ['awakened', 'troubled', 'stable', 'content'];

// Nombre de dés selon l'humeur (règles du jeu)
export const DICE_BY_MOOD = {
  content: 6,
  stable: 5,
  troubled: 4,
  awakened: 4,
};

// Réglages modifiables (le mode ?debug raccourcit l'attente)
export const settings = {
  cooldownMs: 60 * 60 * 1000,   // 1 heure entre deux tentatives
};

// Modes de difficulté : ce qui se passe quand le joueur revient après plusieurs jours d'absence.
// (Le choix du mode par le joueur viendra avec le menu ; pour l'instant tout le monde est en 'normal'.)
//   catchUp : true  → un test du matin par jour manqué (sinon un seul test)
//   pause   : true  → le temps s'arrête pendant l'absence (le test utilise les vrais soins)
export const MODES = {
  goldfish: { catchUp: false, pause: true },    // Cerveau de poisson rouge (facile)
  normal:   { catchUp: false, pause: false },   // Normal
  einstein: { catchUp: true,  pause: false },   // Cerveau d'Einstein (hardcore)
};

// Crée un nouveau cerveau, état de départ de la partie
export function createPet(name, now, mode = 'normal') {
  return {
    // Identifiant unique (pour retrouver ce cerveau parmi plusieurs, étape 10)
    id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
    createdAt: now.getTime(),
    name: name,
    mode: mode,
    day: 1,
    mood: 'content',        // on démarre sur Content
    alive: true,
    gameDate: getGameDate(now),   // date de jeu du jour en cours ('AAAA-MM-JJ', change à 4 h 22)
    lastSeenAt: now.getTime(),    // dernier moment vu par le jeu (anti-recul de l'horloge)
    lastAttemptAt: null,    // heure (en ms) de la dernière tentative (règle des 1 h)
    // Tests du matin à passer : null, ou { tests: [...], absenceDays, total }.
    // Stockés DANS le cerveau → sauvegardés : recharger la page ne fait pas sauter un test.
    pendingTests: null,
    today: {
      meals: { breakfast: false, lunch: false, dinner: false },
      play: 0,              // 0 à 2
      fog: 0,               // brouillard restant à dissiper (0 au jour 1)
    },
  };
}

// Combien de dés lance ce cerveau ?
export function getDiceCount(pet) {
  return DICE_BY_MOOD[pet.mood];
}

// Créneau de repas en cours : avant midi / midi–18 h / après 18 h
export function getCurrentMeal(now) {
  const hour = now.getHours();
  if (hour < 12) return 'breakfast';
  if (hour < 18) return 'lunch';
  return 'dinner';
}

// Temps restant (ms) avant de pouvoir retenter une activité (0 = c'est possible)
export function getCooldownLeft(pet, now) {
  if (pet.lastAttemptAt === null) return 0;
  const left = pet.lastAttemptAt + settings.cooldownMs - now.getTime();
  return Math.max(0, left);
}

// L'activité a-t-elle encore un sens aujourd'hui ? (sans tenir compte de l'attente d'1 h)
export function isActivityAvailable(pet, activity, now) {
  if (!pet.alive) return false;
  switch (activity) {
    case 'feed': return !pet.today.meals[getCurrentMeal(now)];
    case 'play': return pet.mood !== 'awakened' && pet.today.play < 2;
    case 'fog':  return pet.today.fog > 0;
    default:     return false;
  }
}

// Peut-on lancer une tentative maintenant ? (activité disponible ET attente terminée)
export function canAttempt(pet, activity, now) {
  return isActivityAvailable(pet, activity, now) && getCooldownLeft(pet, now) === 0;
}

// Note l'heure de la tentative : c'est elle qui démarre l'attente d'1 h
export function markAttempt(pet, now) {
  pet.lastAttemptAt = now.getTime();
}

// Applique l'effet d'une réussite
export function applySuccess(pet, activity, now) {
  switch (activity) {
    case 'feed': pet.today.meals[getCurrentMeal(now)] = true; break;
    case 'play': pet.today.play += 1; break;
    case 'fog':  pet.today.fog -= 1; break;
  }
}

// ===== Contrôle d'humeur du matin =====

// Bilan de la journée écoulée : soins = repas + jeu + amour (max 3 + 2 + 1 = 6)
export function getCare(pet) {
  const meals = Object.values(pet.today.meals).filter(Boolean).length;
  const love = hasLove(pet) ? 1 : 0;
  return { meals, play: pet.today.play, love, total: meals + pet.today.play + love };
}

// Un test du matin attend-il ce cerveau ? (déjà préparé, ou nouveau jour depuis sa dernière visite)
// Sert au menu pour signaler les cerveaux qui ont besoin de toi.
export function isMorningDue(pet, now) {
  if (!pet.alive) return false;
  if (pet.pendingTests) return true;
  return daysBetween(pet.gameDate, getGameDate(now)) >= 1;
}

// Soins d'un jour où le joueur était absent : rien n'a été fait
export const NO_CARE = { meals: 0, play: 0, love: 0, total: 0 };

// Liste des tests du matin à passer quand "daysPassed" jours de jeu se sont écoulés.
// Chaque test : { neglected } — true = jour sans soins (joueur absent), soins comptés à 0.
// Règle commune à tous les modes : 1 test survécu = 1 jour (pas de score gratuit en étant absent).
export function getMorningTests(pet, daysPassed) {
  if (daysPassed < 1) return [];
  // Une seule nuit : test normal avec les vrais soins de la veille, quel que soit le mode
  if (daysPassed === 1) return [{ neglected: false }];

  const mode = MODES[pet.mode] || MODES.normal;
  if (mode.pause) return [{ neglected: false }];          // poisson rouge : le temps était en pause
  if (!mode.catchUp) return [{ neglected: true }];        // normal : un seul test, journée sans soins
  // Einstein : un test sans soins par jour écoulé (même le premier : l'absence se paie)
  const tests = [];
  for (let i = 0; i < daysPassed; i++) tests.push({ neglected: true });
  return tests;
}

// Résultat du jet du matin (2 dés) → de combien l'humeur doit bouger.
// Double 6 / double 1 ("naturels") ignorent les modificateurs.
export function getMoodRoll(die1, die2, care, fog) {
  if (die1 === 6 && die2 === 6) return { natural: 12, total: 12, delta: +2 };
  if (die1 === 1 && die2 === 1) return { natural: 2, total: 2, delta: -2 };

  const total = die1 + die2 + care - fog;
  let delta = 0;
  if (total >= 9) delta = +1;
  else if (total <= 5) delta = -1;
  return { natural: null, total, delta };
}

// Déplace l'humeur sur la jauge et renvoie ce qui s'est passé :
// 'up2', 'up1', 'stay', 'down1', 'down2', 'max' (bon jet mais déjà Content),
// 'awakenedNoUp' (bon jet mais Éveillé), 'awakened' (1re "mort") ou 'dead'
export function applyMoodChange(pet, delta) {
  // Un cerveau Éveillé ne remonte jamais ; s'il descend encore, il meurt
  if (pet.mood === 'awakened') {
    if (delta < 0) {
      pet.alive = false;
      return 'dead';
    }
    return delta > 0 ? 'awakenedNoUp' : 'stay';
  }

  const index = MOODS.indexOf(pet.mood);
  // On ne descend pas plus bas que l'index 0 (= Éveillé), ni plus haut que Content
  const newIndex = Math.min(MOODS.length - 1, Math.max(0, index + delta));
  pet.mood = MOODS[newIndex];

  if (pet.mood === 'awakened') return 'awakened';
  if (newIndex > index) return newIndex - index === 2 ? 'up2' : 'up1';
  if (newIndex < index) return index - newIndex === 2 ? 'down2' : 'down1';
  if (delta > 0) return 'max';   // il aurait dû monter, mais il est déjà tout en haut
  return 'stay';
}

// Nouveau jour : on remet les besoins à zéro ; brouillard = tout remis + 1 (donc jour − 1)
export function startNewDay(pet) {
  pet.day += 1;
  pet.today = {
    meals: { breakfast: false, lunch: false, dinner: false },
    play: 0,
    fog: pet.day - 1,
  };
}

// ===== Fin de partie =====

// Rang du rapport de spécimen selon les jours survécus.
// (Les règles se chevauchent à 20 jours : on le compte dans "impressive".)
export function getRank(days) {
  if (days < 6) return 'poor';
  if (days <= 10) return 'adequate';
  if (days <= 20) return 'impressive';
  if (days <= 30) return 'exceptional';
  return 'unsettling';
}

// Fiche d'un cerveau mort, gardée dans l'historique (de quoi réafficher son rapport, étape 11)
// abandoned = true : le joueur l'a abandonné vivant (mention « abandonné » dans l'historique)
export function createReport(pet, caretaker, now, abandoned = false) {
  return {
    id: pet.id,
    name: pet.name,
    mode: pet.mode,
    abandoned: abandoned,
    caretaker: caretaker,
    days: pet.day,
    rank: getRank(pet.day),
    createdAt: pet.createdAt,
    diedAt: now.getTime(),
  };
}

// Amour : calculé (jamais stocké). Journée parfaite = 3 repas + 2 jeux + plus de brouillard.
export function hasLove(pet) {
  const t = pet.today;
  return pet.mood !== 'awakened'
    && t.meals.breakfast && t.meals.lunch && t.meals.dinner
    && t.play === 2
    && t.fog === 0;
}
