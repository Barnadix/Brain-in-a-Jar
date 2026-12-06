// main.js — Point d'entrée : crée l'état, l'affiche, relie les boutons aux règles
// et rafraîchit l'écran régulièrement (le "cycle automate").
import {
  createPet, getDiceCount, settings,
  canAttempt, markAttempt, applySuccess,
  getCare, NO_CARE, getMorningTests, getMoodRoll, applyMoodChange, startNewDay,
} from './pet.js';
import {
  render, openDiceScreen, closeDiceScreen, renderDice,
  openMorningScreen, renderMorningResult, closeMorningScreen, toggleMorningHelp,
  showDebugTools, renderDebugClock, renderCatchUp, flashMoodGauge,
  openGameOverScreen, getNewBrainName, closeGameOverScreen,
} from './ui.js';
import { rollDice, findTwoPairs } from './dice.js';
import { clock, getGameNow, getGameDate, daysBetween } from './time.js';

// Mode test : ajouter ?debug à l'adresse → attente de 4 s au lieu d'1 h + outils de test
const DEBUG = new URLSearchParams(location.search).has('debug');
if (DEBUG) {
  settings.cooldownMs = 4 * 1000;
  showDebugTools();
}

const DEFAULT_NAME = 'Brainy';
const pet = createPet(DEFAULT_NAME, getGameNow(0));

// ===== Le temps du jeu =====

// Heure du jeu : celle de l'appareil, mais jamais plus tôt que le dernier moment vu.
// On mémorise ce moment à chaque lecture : c'est l'anti-recul de l'horloge.
function getNow() {
  const now = getGameNow(pet.lastSeenAt);
  pet.lastSeenAt = now.getTime();
  return now;
}

// Raccourci : on redessine toujours avec l'heure du jeu
function refresh() {
  const now = getNow();
  render(pet, now);
  renderCatchUp(morningQueue.length);
  if (DEBUG) renderDebugClock(now);
}

// ===== Activités de la journée (jeu de dés) =====

// Activité en cours ('feed', 'play' ou 'fog')
let currentActivity = null;

// Le joueur choisit une activité → on ouvre l'écran de dés (si la règle le permet)
function startAttempt(activity) {
  if (morningQueue.length > 0) return;   // d'abord rattraper les tests du matin
  if (!canAttempt(pet, activity, getNow())) return;
  currentActivity = activity;
  openDiceScreen(activity, getDiceCount(pet));
}

// Le joueur lance (ou relance) les dés
function roll() {
  const now = getNow();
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

// File d'attente des tests à passer (plusieurs en mode Einstein après une absence)
let morningQueue = [];
// Infos de la série de tests en cours : jours d'absence, nombre total de tests, numéro du test
let absenceDays = 0;
let testCount = 0;
let testNumber = 0;
// Bilan du test en cours, mémorisé entre l'ouverture de l'écran et le lancer
let morning = null;
let morningRolled = false;

// Le "détecteur de nouveau jour" : appelé au démarrage, à chaque cycle et au retour sur la page.
// Si la date de jeu a changé (passage de 4 h 22), on prépare les tests du matin.
function checkTime() {
  const now = getNow();
  if (!pet.alive) return;
  if (document.querySelector('dialog[open]')) return;   // on attend que le joueur ait fini
  if (morningQueue.length > 0) return;                  // des tests à rattraper attendent déjà

  const today = getGameDate(now);
  const daysPassed = daysBetween(pet.gameDate, today);
  if (daysPassed < 1) return;

  pet.gameDate = today;
  morningQueue = getMorningTests(pet, daysPassed);
  absenceDays = daysPassed;           // jours de calendrier (de jeu) depuis la dernière visite
  testCount = morningQueue.length;
  testNumber = 0;
  nextMorningTest();
}

// Ouvre le prochain test de la file
function nextMorningTest() {
  const test = morningQueue.shift();
  testNumber += 1;
  const care = test.neglected ? NO_CARE : getCare(pet);   // absent → aucun soin
  morning = { care, fog: pet.today.fog };
  morningRolled = false;
  openMorningScreen(pet.day + 1, care, morning.fog, {
    neglected: test.neglected, absenceDays, testNumber, testCount,
  });
}

function rollMorning() {
  morning.moodBefore = pet.mood;         // pour savoir, au retour, si la jauge a bougé
  const [die1, die2] = rollDice(2);
  const result = getMoodRoll(die1, die2, morning.care.total, morning.fog);
  const outcome = applyMoodChange(pet, result.delta);

  if (pet.alive) startNewDay(pet);       // le jour n'avance que si le cerveau a survécu
  morningRolled = true;

  renderMorningResult(die1, die2, morning.care.total, morning.fog, result, outcome);
  refresh();
}

// Après un test : retour au cerveau pour constater les dégâts (ou rapport s'il est mort).
// S'il reste des tests à rattraper, la barre "Passer le test suivant" remplace les actions.
function continueAfterMorning() {
  closeMorningScreen();
  if (!pet.alive) {
    morningQueue = [];                   // plus rien à rattraper : la partie est finie
    refresh();
    openGameOverScreen(pet);
    return;
  }
  refresh();
  if (pet.mood !== morning.moodBefore) flashMoodGauge();
}

// Bouton "Passer le test suivant" (mode Einstein)
function startNextTest() {
  if (morningQueue.length > 0 && !document.querySelector('dialog[open]')) nextMorningTest();
}

// ===== Fin de partie =====

// Nouvelle partie : on remplace le contenu de "pet" par un cerveau tout neuf.
// (Object.assign garde le même objet : window.pet et les autres références restent valides.)
function newGame() {
  const now = getNow();
  Object.assign(pet, createPet(getNewBrainName() || DEFAULT_NAME, now, pet.mode));
  currentActivity = null;
  closeGameOverScreen();
  refresh();
}

// ===== Outils de test (mode ?debug) : voyage dans le temps =====
function travel(ms) {
  clock.offsetMs += ms;
  refresh();
  checkTime();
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
document.querySelector('#btn-next-test').addEventListener('click', startNextTest);
document.querySelector('#btn-morning-help').addEventListener('click', toggleMorningHelp);

const HOUR = 60 * 60 * 1000;
document.querySelector('#btn-plus-1h').addEventListener('click', () => travel(HOUR));
document.querySelector('#btn-plus-1d').addEventListener('click', () => travel(24 * HOUR));
document.querySelector('#btn-plus-3d').addEventListener('click', () => travel(3 * 24 * HOUR));
document.querySelector('#btn-minus-2h').addEventListener('click', () => travel(-2 * HOUR));
// Test : passe directement en Éveillé (pour voir l'œil, la fissure, puis tester la mort)
document.querySelector('#btn-awaken').addEventListener('click', () => {
  if (pet.alive) { pet.mood = 'awakened'; refresh(); }
});

// Le contrôle du matin est obligatoire : si l'écran se ferme (Échap, bouton retour Android)
// avant le lancer, on le rouvre aussitôt. (Bloquer Échap ne marche qu'une fois dans Chrome.)
const morningScreen = document.querySelector('#morning-screen');
morningScreen.addEventListener('close', () => {
  if (!morningRolled && !morningScreen.open) morningScreen.showModal();
});

// Même principe pour le rapport : on ne peut le quitter qu'en lançant une nouvelle partie
const gameoverScreen = document.querySelector('#gameover-screen');
gameoverScreen.addEventListener('close', () => {
  if (!pet.alive) gameoverScreen.showModal();
});

// Le cycle : on regarde l'heure, puis on redessine
function tick() {
  checkTime();
  refresh();
}

// Premier passage, puis cycle régulier (compte à rebours, créneaux, nouveau jour)
tick();
setInterval(tick, DEBUG ? 1000 : 30 * 1000);
// Retour sur l'onglet / l'appli (téléphone sorti de veille) : on vérifie tout de suite
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tick();
});

// 🔧 Temporaire, pour tester depuis la console (F12)
window.pet = pet;
window.refresh = refresh;
