// main.js — Point d'entrée : crée l'état, l'affiche, relie les boutons aux règles
// et rafraîchit l'écran régulièrement (le "cycle automate").
import {
  createPet, getDiceCount, settings,
  canAttempt, markAttempt, applySuccess,
  getCare, getMoodRoll, applyMoodChange, startNewDay,
} from './pet.js';
import {
  render, openDiceScreen, closeDiceScreen, renderDice,
  openMorningScreen, renderMorningResult, closeMorningScreen, toggleMorningHelp, showDebugTools,
  openGameOverScreen, getNewBrainName, closeGameOverScreen,
} from './ui.js';
import { rollDice, findTwoPairs } from './dice.js';

// Mode test : ajouter ?debug à l'adresse → attente de 4 s au lieu d'1 h + outils de test
const DEBUG = new URLSearchParams(location.search).has('debug');
if (DEBUG) {
  settings.cooldownMs = 4 * 1000;
  showDebugTools();
}

const DEFAULT_NAME = 'Brainy';
const pet = createPet(DEFAULT_NAME);

// Raccourci : on redessine toujours avec l'heure actuelle
function refresh() {
  render(pet, new Date());
}

// ===== Activités de la journée (jeu de dés) =====

// Activité en cours ('feed', 'play' ou 'fog')
let currentActivity = null;

// Le joueur choisit une activité → on ouvre l'écran de dés (si la règle le permet)
function startAttempt(activity) {
  if (!canAttempt(pet, activity, new Date())) return;
  currentActivity = activity;
  openDiceScreen(activity, getDiceCount(pet));
}

// Le joueur lance (ou relance) les dés
function roll() {
  const now = new Date();
  const dice = rollDice(getDiceCount(pet));
  const pairs = findTwoPairs(dice);

  markAttempt(pet, now);                 // chaque lancer redémarre l'attente d'1 h
  if (pairs) applySuccess(pet, currentActivity, now);

  // Brouillard en chaîne : après une réussite, on peut relancer s'il en reste
  const canReroll = pairs !== null && currentActivity === 'fog' && pet.today.fog > 0;

  renderDice(dice, pairs, canReroll);
  refresh();
}

// ===== Contrôle d'humeur du matin =====

// Bilan de la veille, mémorisé entre l'ouverture de l'écran et le lancer
let morning = null;
let morningRolled = false;

// Début d'un nouveau jour : on fait le bilan de la journée écoulée
function startMorning() {
  if (!pet.alive) return;
  morning = { care: getCare(pet), fog: pet.today.fog };
  morningRolled = false;
  openMorningScreen(pet.day + 1, morning.care, morning.fog);
}

function rollMorning() {
  const [die1, die2] = rollDice(2);
  const result = getMoodRoll(die1, die2, morning.care.total, morning.fog);
  const outcome = applyMoodChange(pet, result.delta);

  if (pet.alive) startNewDay(pet);       // le jour n'avance que si le cerveau a survécu
  morningRolled = true;

  renderMorningResult(die1, die2, morning.care.total, morning.fog, result, outcome);
  refresh();
}

// Après le test du matin : si le cerveau est mort, on passe au rapport de spécimen
function continueAfterMorning() {
  closeMorningScreen();
  if (!pet.alive) openGameOverScreen(pet);
}

// ===== Fin de partie =====

// Nouvelle partie : on remplace le contenu de "pet" par un cerveau tout neuf.
// (Object.assign garde le même objet : window.pet et les autres références restent valides.)
function newGame() {
  Object.assign(pet, createPet(getNewBrainName() || DEFAULT_NAME));
  currentActivity = null;
  closeGameOverScreen();
  refresh();
}

// ===== Branchements des boutons =====
document.querySelector('#btn-feed').addEventListener('click', () => startAttempt('feed'));
document.querySelector('#btn-play').addEventListener('click', () => startAttempt('play'));
document.querySelector('#btn-fog').addEventListener('click', () => startAttempt('fog'));
document.querySelector('#btn-roll').addEventListener('click', roll);
document.querySelector('#btn-reroll').addEventListener('click', roll);
document.querySelector('#btn-back').addEventListener('click', closeDiceScreen);

document.querySelector('#btn-morning-roll').addEventListener('click', rollMorning);
document.querySelector('#btn-morning-continue').addEventListener('click', continueAfterMorning);
document.querySelector('#btn-new-game').addEventListener('click', newGame);
document.querySelector('#btn-morning-help').addEventListener('click', toggleMorningHelp);
document.querySelector('#btn-next-day').addEventListener('click', startMorning);
// Test : passe directement en Éveillé (pour voir l'œil, la fissure, puis tester la mort)
document.querySelector('#btn-awaken').addEventListener('click', () => {
  if (pet.alive) { pet.mood = 'awakened'; refresh(); }
});

// Le contrôle du matin est obligatoire : si l'écran se ferme (Échap, bouton retour Android)
// avant le lancer, on le rouvre aussitôt. (Bloquer Échap ne marche qu'une fois dans Chrome.)
const morningScreen = document.querySelector('#morning-screen');
morningScreen.addEventListener('close', () => {
  if (!morningRolled) morningScreen.showModal();
});

// Même principe pour le rapport : on ne peut le quitter qu'en lançant une nouvelle partie
const gameoverScreen = document.querySelector('#gameover-screen');
gameoverScreen.addEventListener('close', () => {
  if (!pet.alive) gameoverScreen.showModal();
});

// Premier affichage, puis rafraîchissement régulier (compte à rebours, changement de créneau)
refresh();
setInterval(refresh, DEBUG ? 1000 : 30 * 1000);

// 🔧 Temporaire, pour tester depuis la console (F12)
window.pet = pet;
window.refresh = refresh;
