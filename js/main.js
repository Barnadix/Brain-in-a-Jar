// main.js — Point d'entrée : charge la sauvegarde, affiche, relie les boutons aux règles
// et rafraîchit l'écran régulièrement (le "cycle automate").
import {
  createPet, createReport, getDiceCount, settings, MAX_BRAINS, isMorningDue,
  canAttempt, markAttempt, applySuccess,
  getCare, NO_CARE, getMorningTests, getMoodRoll, applyMoodChange, startNewDay,
} from './pet.js';
import {
  render, openDiceScreen, closeDiceScreen, renderDice,
  openMorningScreen, renderMorningResult, closeMorningScreen, toggleMorningHelp,
  showDebugTools, renderDebugClock, renderCatchUp, flashMoodGauge,
  openGameOverScreen, closeGameOverScreen, getCaretaker, setCaretaker,
  renderMenu, openMenu, closeMenu,
  openCreateScreen, getCreateChoice, closeCreateScreen,
  openAbandonScreen, closeAbandonScreen, openStoryScreen, closeStoryScreen,
  renderArchives, openArchives, closeArchives, openArchivedReport,
  renderAccount, openAccountOffer, closeAccountOffer, openLoginScreen, closeLoginScreen,
  showLoginStep, showLoginError, getLoginEmail, getLoginCode, setLoginBusy,
  renderSyncStatus, showToast, confirmLogout, chooseBrainsToKeep,
} from './ui.js';
import {
  isCloudAvailable, getAccountEmail, getUserId, onAccountChange, sendCode, verifyCode, signOut,
} from './cloud.js';
import {
  initSync, setSyncUser, syncNow, scheduleSend, sendNow, getSyncStatus,
} from './sync.js';
import { rollDice, findTwoPairs } from './dice.js';
import { clock, getGameNow, getGameDate, daysBetween } from './time.js';
import { loadGame, saveGame, clearSave, loadDebugClock, saveDebugClock } from './save.js';

// Mode test : ajouter ?debug à l'adresse → attente de 4 s au lieu d'1 h + outils de test
const DEBUG = new URLSearchParams(location.search).has('debug');
if (DEBUG) {
  settings.cooldownMs = 4 * 1000;
  clock.offsetMs = loadDebugClock();
  showDebugTools();
}

const DEFAULT_NAME = 'Brainy';

// ===== Chargement de la partie =====
// "game" = tout ce qui est sauvegardé (voir le format dans save.js).
// "pet"  = le cerveau affiché : l'un des cerveaux de game.brains, ou null s'il n'y en a aucun.
const game = loadGame() || {
  player: { caretaker: '', storySeen: false },
  brains: [],
  activeId: null,
  history: [],
};
let pet = game.brains.find((brain) => brain.id === game.activeId) || null;

setCaretaker(game.player.caretaker);

// Sauvegarde automatique (appelée à chaque rafraîchissement, donc après chaque action)
// 1) toujours sur l'appareil (local d'abord), 2) si connecté et si quelque chose a vraiment
// changé, un envoi en ligne est programmé (sync.js décide).
let saving = true;
function save() {
  if (!saving) return;
  saveGame(game);
  scheduleSend();
}

// ===== Synchro en ligne (étape 14.5) : ce que main.js prête à sync.js =====
const NOTICE_KEY = 'brain-in-a-jar/notice';   // message à afficher après un redémarrage
let restarting = false;

// Redémarrer le jeu sur une nouvelle partie (reçue en ligne, fusionnée, ou effacée).
// Plutôt que de remettre à jour chaque écran à la main, on sauvegarde puis on recharge la page :
// le démarrage normal sait déjà tout réafficher (comme un automate qu'on redémarre après
// un chargement de programme). Le message est gardé pour être affiché après le rechargement.
function restart(notice) {
  if (restarting) return;
  restarting = true;
  saveGame(game);
  saving = false;                      // plus aucune sauvegarde avant le rechargement
  sessionStorage.setItem(NOTICE_KEY, JSON.stringify(notice));
  location.reload();
}

initSync(game, {
  save,
  restart,
  chooseBrains: chooseBrainsToKeep,
  onStatus: renderSyncStatus,
});

// ===== Le temps du jeu =====

// Heure du jeu : celle de l'appareil, mais jamais plus tôt que le dernier moment vu.
// On mémorise ce moment à chaque lecture : c'est l'anti-recul de l'horloge.
function getNow() {
  if (!pet) return getGameNow(0);
  const now = getGameNow(pet.lastSeenAt);
  pet.lastSeenAt = now.getTime();
  return now;
}

// Nombre de tests du matin encore à passer
function testsLeft() {
  return pet && pet.pendingTests ? pet.pendingTests.tests.length : 0;
}

// On redessine toujours avec l'heure du jeu, puis on sauvegarde
function refresh() {
  const now = getNow();
  if (pet) {
    render(pet, now);
    renderCatchUp(testsLeft());
  }
  if (DEBUG) renderDebugClock(now);
  save();
}

// ===== Activités de la journée (jeu de dés) =====

// Activité en cours ('feed', 'play' ou 'fog')
let currentActivity = null;

// Le joueur choisit une activité → on ouvre l'écran de dés (si la règle le permet)
function startAttempt(activity) {
  if (testsLeft() > 0) return;   // d'abord rattraper les tests du matin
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

  // Le résultat est déjà décidé et sauvegardé (recharger pendant que les dés roulent ne change rien).
  // On ne redessine la page qu'une fois les dés arrêtés : sinon, sur PC, on verrait le jeton
  // se remplir derrière l'écran de dés avant la fin du suspense.
  save();
  renderDice(dice, pairs, canReroll).then(refresh);
}

// ===== Contrôle d'humeur du matin =====

// Bilan du test en cours, mémorisé entre l'ouverture de l'écran et le lancer
let morning = null;
let morningRolled = true;

// Le "détecteur de nouveau jour" : appelé au démarrage, à chaque cycle et au retour sur la page.
// Si la date de jeu a changé (passage de 4 h 22), on prépare les tests du matin.
function checkTime() {
  if (!pet || !pet.alive) return;
  const now = getNow();
  if (document.querySelector('dialog[open]')) return;   // on attend que le joueur ait fini
  if (testsLeft() > 0) return;                          // des tests à rattraper attendent déjà

  const today = getGameDate(now);
  const daysPassed = daysBetween(pet.gameDate, today);
  if (daysPassed < 1) return;

  // Les tests sont rangés DANS le cerveau : ils sont sauvegardés avec lui
  pet.gameDate = today;
  const tests = getMorningTests(pet, daysPassed);
  pet.pendingTests = { tests, absenceDays: daysPassed, total: tests.length };
  save();
  openNextTest();
}

// Ouvre le prochain test (le 1er de la liste ; il n'est retiré qu'au lancer des dés,
// donc recharger la page avant de lancer… rouvre le même test)
function openNextTest() {
  const { tests, absenceDays, total } = pet.pendingTests;
  const test = tests[0];
  const care = test.neglected ? NO_CARE : getCare(pet);   // absent → aucun soin
  morning = { care, fog: pet.today.fog };
  morningRolled = false;
  openMorningScreen(pet.day + 1, care, morning.fog, {
    neglected: test.neglected,
    absenceDays,
    testNumber: total - tests.length + 1,
    testCount: total,
  });
}

function rollMorning() {
  morning.moodBefore = pet.mood;         // pour savoir, au retour, si la jauge a bougé
  const [die1, die2] = rollDice(2);
  const result = getMoodRoll(die1, die2, morning.care.total, morning.fog);
  const outcome = applyMoodChange(pet, result.delta);

  // Le test est passé : on le retire de la liste
  pet.pendingTests.tests.shift();
  if (pet.pendingTests.tests.length === 0 || !pet.alive) pet.pendingTests = null;

  if (pet.alive) startNewDay(pet);       // le jour n'avance que si le cerveau a survécu
  morningRolled = true;

  save();   // même principe que roll() : résultat sauvegardé tout de suite, affiché à l'arrêt des dés
  renderMorningResult(die1, die2, morning.care.total, morning.fog, result, outcome).then(refresh);
}

// Après un test : retour au cerveau pour constater les dégâts (ou rapport s'il est mort).
// S'il reste des tests à rattraper, la barre "Passer le test suivant" remplace les actions.
function continueAfterMorning() {
  closeMorningScreen();
  refresh();
  if (!pet.alive) {
    openReport();
    return;
  }
  if (pet.mood !== morning.moodBefore) flashMoodGauge();
}

// Bouton "Passer le test suivant" (mode Einstein)
function startNextTest() {
  if (testsLeft() > 0 && !document.querySelector('dialog[open]')) openNextTest();
}

// ===== Plusieurs cerveaux =====

// Affiche un cerveau : il devient "pet", celui que tout le reste du code utilise
function selectBrain(id) {
  pet = game.brains.find((brain) => brain.id === id) || null;
  game.activeId = pet ? pet.id : null;
  currentActivity = null;
  closeMenu();
  refresh();
  if (!pet) return;
  // Ce cerveau a peut-être besoin de toi : rapport, test en attente, ou nouveau jour
  if (!pet.alive) openReport();
  else if (testsLeft() > 0) openNextTest();
  else checkTime();
}

// Retire un cerveau de la liste et range sa fiche dans l'historique
function retireBrain(brain, abandoned) {
  game.player.caretaker = getCaretaker();
  game.history.push(createReport(brain, game.player.caretaker, getGameNow(brain.lastSeenAt), abandoned));
  game.brains = game.brains.filter((other) => other !== brain);
  if (brain === pet) {
    pet = null;
    game.activeId = null;
  }
  save();
}

// ===== Menu =====

// (Re)construit la liste des cerveaux du menu
function updateMenu() {
  const cards = game.brains.map((brain) => ({
    id: brain.id,
    name: brain.name,
    day: brain.day,
    mood: brain.alive ? brain.mood : 'dead',
    mode: brain.mode,
    morningAlert: isMorningDue(brain, getGameNow(brain.lastSeenAt)),
    active: brain === pet,
  }));
  renderMenu(cards, game.brains.length < MAX_BRAINS, pet !== null);
}

function showMenu() {
  updateMenu();
  renderSyncStatus(getSyncStatus());   // "à jour · il y a 2 minutes" recalculé à l'ouverture
  openMenu();
}

// Clic dans la liste : sur une carte → on affiche ce cerveau ; sur "Abandonner" → confirmation
let abandonTarget = null;
function onBrainListClick(event) {
  const card = event.target.closest('.brain-card');
  if (!card) return;
  const brain = game.brains.find((b) => b.id === card.dataset.id);
  if (!brain) return;

  if (event.target.closest('.brain-abandon')) {
    abandonTarget = brain;
    openAbandonScreen(brain.name);
  } else if (event.target.closest('.brain-pick')) {
    selectBrain(brain.id);
  }
}

function confirmAbandon() {
  if (abandonTarget) retireBrain(abandonTarget, true);
  abandonTarget = null;
  closeAbandonScreen();
  updateMenu();
  refresh();
}

// ===== Création d'un cerveau =====
function startCreate() {
  if (game.brains.length >= MAX_BRAINS) return;
  openCreateScreen(true);
}

function confirmCreate() {
  if (game.brains.length >= MAX_BRAINS) return;
  const { name, mode } = getCreateChoice();
  const brain = createPet(name || DEFAULT_NAME, getGameNow(0), mode);
  game.brains.push(brain);
  closeCreateScreen();
  selectBrain(brain.id);   // on découvre tout de suite son nouveau cerveau
}

// ===== Fin de partie =====

// Rapport du cerveau affiché qui vient de mourir (soigneur mémorisé pré-rempli)
function openReport() {
  openGameOverScreen(pet, game.player.caretaker);
}

// "Dis au revoir" : la fiche du mort part dans l'historique, la place est libérée → menu
function goodbye() {
  retireBrain(pet, false);
  closeGameOverScreen();
  showMenu();
}

// ===== Les archives du Programme =====

// Le cerveau qui a vécu le plus longtemps (à égalité : le premier arrivé garde le record)
function findRecord(history) {
  let record = null;
  for (const entry of history) {
    if (!record || entry.days > record.days) record = entry;
  }
  return record;
}

function showArchives() {
  // [...history] = une copie : on trie la copie, pas l'ordre d'origine de la sauvegarde
  const entries = [...game.history].sort((a, b) => b.diedAt - a.diedAt);   // plus récents en haut
  renderArchives(entries, findRecord(game.history));
  openArchives();
}

// Toucher une fiche → son rapport, en lecture seule
function onArchivesClick(event) {
  const button = event.target.closest('.archive-entry');
  if (!button) return;
  const entry = game.history.find((e) => e.id === button.dataset.id);
  if (entry) openArchivedReport(entry);
}

// ===== Histoire et règles =====

// À la fermeture (bouton ou Échap) : au tout premier lancement, on propose le compte
// (une seule fois), puis on enchaîne sur la création du premier cerveau
function onStoryClosed() {
  game.player.storySeen = true;
  save();
  const firstLaunch = game.brains.length === 0 && game.history.length === 0;
  if (firstLaunch && !game.player.accountOffered && isCloudAvailable() && !accountEmail) {
    openAccountOffer();
    return;
  }
  startFirstBrainIfNeeded();
}

// Aucun cerveau et le menu pas encore ouvert → menu + écran de création
function startFirstBrainIfNeeded() {
  if (game.brains.length === 0 && !document.querySelector('#menu-screen').open) {
    showMenu();
    openCreateScreen(true);
  }
}

// ===== Compte en ligne (14.3 : connexion ; 14.5 : synchro) =====
let accountEmail = null;          // adresse du joueur connecté, ou null
let accountUserId = null;         // son identifiant (celui de la ligne en ligne), ou null
let offerChoice = null;           // bouton choisi sur l'écran de proposition

async function updateAccount() {
  accountEmail = await getAccountEmail();
  renderAccount(isCloudAvailable(), accountEmail);
  renderSyncStatus(getSyncStatus());
}

// Un joueur vient d'être reconnu (ouverture du jeu ou connexion) : on lance la synchro
function startSyncFor(userId) {
  if (userId === accountUserId) return syncNow();   // déjà lancée : on attend la même
  accountUserId = userId;
  setSyncUser(userId);
  return syncNow();
}

// Connexion / déconnexion, même depuis un autre onglet
onAccountChange((email, userId, event) => {
  accountEmail = email;
  renderAccount(isCloudAvailable(), email);
  if (userId) {
    startSyncFor(userId);
  } else if (accountUserId) {
    accountUserId = null;
    setSyncUser(null);
    // Déconnexion faite dans un autre onglet : ici aussi, la partie quitte l'appareil
    if (event === 'SIGNED_OUT') forgetLocalGame();
  }
  renderSyncStatus(getSyncStatus());
});

// Déconnexion = la partie est retirée de cet appareil (elle reste en ligne).
// Ce qui est propre à l'appareil (histoire déjà vue, proposition déjà faite) est gardé.
function forgetLocalGame() {
  game.brains = [];
  game.history = [];
  game.player.caretaker = '';
  game.activeId = null;
  game.sync = null;
  restart({ kind: 'loggedOut' });
}

// Proposition de compte : quel que soit le choix, elle ne revient plus
function onAccountOfferClosed() {
  game.player.accountOffered = true;
  save();
  if (offerChoice === 'login') openLoginScreen();
  else startFirstBrainIfNeeded();
  offerChoice = null;
}

// Étape 1 : envoyer le code (async/await : on ATTEND la réponse du serveur sans bloquer l'écran)
async function onSendCode(event) {
  event.preventDefault();             // un <form> rechargerait la page : on l'en empêche
  setLoginBusy(true);
  showLoginError(null);
  const error = await sendCode(getLoginEmail());
  setLoginBusy(false);
  if (error) showLoginError(error);
  else showLoginStep('code');
}

// Étape 2 : vérifier le code
async function onVerifyCode(event) {
  event.preventDefault();
  setLoginBusy(true);
  showLoginError(null);
  const error = await verifyCode(getLoginEmail(), getLoginCode());
  if (error) {
    setLoginBusy(false);
    showLoginError(error);
    showLoginStep('code');            // remet le curseur dans le champ du code
    return;
  }
  // Connecté : on synchronise AVANT de fermer l'écran (bouton grisé pendant ce temps).
  // Si une partie arrive d'en ligne ou est fusionnée, le jeu redémarre tout seul dessus.
  await startSyncFor(await getUserId());
  setLoginBusy(false);
  closeLoginScreen();
  await updateAccount();
}

// Se déconnecter : on essaie d'abord d'envoyer les derniers changements.
// Impossible (hors ligne) → on prévient, et le joueur décide.
async function onLogout() {
  const allSent = await sendNow();
  if (!allSent && !(await confirmLogout())) return;
  await signOut();
  forgetLocalGame();
}

// ===== Outils de test (mode ?debug) =====
function travel(ms) {
  clock.offsetMs += ms;
  saveDebugClock(clock.offsetMs);
  refresh();
  checkTime();
}

// ===== Branchements des boutons =====
const on = (selector, handler) => document.querySelector(selector).addEventListener('click', handler);

on('#btn-feed', () => startAttempt('feed'));
on('#btn-play', () => startAttempt('play'));
on('#btn-fog', () => startAttempt('fog'));
on('#btn-roll', roll);
on('#btn-reroll', roll);
on('#btn-back', closeDiceScreen);            // ✕ : annuler avant de lancer
on('#btn-dice-continue', closeDiceScreen);   // après le lancer : retour au cerveau

on('#btn-morning-roll', rollMorning);
on('#btn-morning-continue', continueAfterMorning);
on('#btn-morning-help', toggleMorningHelp);
on('#btn-next-test', startNextTest);
on('#btn-goodbye', goodbye);

on('#btn-menu', showMenu);
on('#btn-menu-close', closeMenu);

// Menu en tiroir : un clic sur la partie assombrie (à droite du tiroir) le referme, comme sur un site.
// Le fond assombri appartient au <dialog> : on regarde donc si le clic tombe à droite de son cadre.
document.querySelector('#menu-screen').addEventListener('click', (event) => {
  const box = event.currentTarget.getBoundingClientRect();
  if (event.target === event.currentTarget && event.clientX > box.right && pet) closeMenu();
});
// Échap : on remplace la fermeture brutale du navigateur par la nôtre, qui glisse
document.querySelector('#menu-screen').addEventListener('cancel', (event) => {
  event.preventDefault();
  if (pet) closeMenu();
});
on('#brain-list', onBrainListClick);
on('#btn-create', startCreate);
on('#btn-create-confirm', confirmCreate);
on('#btn-create-cancel', closeCreateScreen);
on('#btn-abandon-confirm', confirmAbandon);
on('#btn-abandon-cancel', closeAbandonScreen);
on('#btn-archives', showArchives);
on('#archives-list', onArchivesClick);
on('#btn-archives-back', closeArchives);
on('#btn-report-back', closeGameOverScreen);
on('#btn-story', openStoryScreen);
on('#btn-story-close', closeStoryScreen);
document.querySelector('#story-screen').addEventListener('close', onStoryClosed);

// Compte en ligne
on('#btn-offer-login', () => { offerChoice = 'login'; closeAccountOffer(); });
on('#btn-offer-later', closeAccountOffer);
document.querySelector('#account-offer-screen').addEventListener('close', onAccountOfferClosed);
on('#btn-login', openLoginScreen);
on('#btn-logout', onLogout);
on('#btn-login-close', closeLoginScreen);
on('#btn-login-change', () => { showLoginError(null); showLoginStep('email'); });
document.querySelector('#login-step-email').addEventListener('submit', onSendCode);
document.querySelector('#login-step-code').addEventListener('submit', onVerifyCode);
// Écran de connexion fermé au tout premier lancement : on enchaîne sur le premier cerveau
document.querySelector('#login-screen').addEventListener('close', startFirstBrainIfNeeded);

// Le soigneur est mémorisé dès qu'on le tape (profil du joueur sur cet appareil)
document.querySelector('#report-caretaker').addEventListener('input', () => {
  game.player.caretaker = getCaretaker();
  save();
});

const HOUR = 60 * 60 * 1000;
on('#btn-plus-1h', () => travel(HOUR));
on('#btn-plus-1d', () => travel(24 * HOUR));
on('#btn-plus-3d', () => travel(3 * 24 * HOUR));
on('#btn-minus-2h', () => travel(-2 * HOUR));
// Test : passe directement en Éveillé (pour voir l'œil, la fissure, puis tester la mort)
on('#btn-awaken', () => {
  if (pet && pet.alive) { pet.mood = 'awakened'; refresh(); }
});
// Test : vide les archives (volontairement absent de la version officielle)
on('#btn-clear-archives', () => {
  game.history = [];
  save();
  showArchives();
});
// Test : efface la sauvegarde et recharge (= retour au tout premier lancement)
on('#btn-clear-save', () => {
  saving = false;                        // empêche une dernière sauvegarde avant le rechargement
  clearSave();
  location.reload();
});

// Écrans obligatoires : s'ils se ferment trop tôt (Échap, bouton retour Android), on les rouvre.
// (Bloquer Échap ne marche qu'une fois dans Chrome.)
function keepOpen(selector, mustStayOpen) {
  const dialog = document.querySelector(selector);
  dialog.addEventListener('close', () => {
    if (mustStayOpen() && !dialog.open) dialog.showModal();
  });
}
keepOpen('#morning-screen', () => !morningRolled);             // test : tant qu'on n'a pas lancé
keepOpen('#gameover-screen', () => pet !== null && !pet.alive); // rapport : jusqu'au revoir
keepOpen('#menu-screen', () => pet === null);                 // menu : tant qu'aucun cerveau n'est affiché

// Le cycle : on regarde l'heure, puis on redessine (et on sauvegarde)
function tick() {
  checkTime();
  refresh();
}

// ===== Démarrage =====
updateAccount();   // connecté ou non ? (lu sur l'appareil, sans attendre Internet)
// La synchro démarre toute seule si on est connecté (événement INITIAL_SESSION, voir onAccountChange)

// Message laissé avant un redémarrage (partie reçue, fusionnée, déconnexion)
const notice = sessionStorage.getItem(NOTICE_KEY);
if (notice) {
  sessionStorage.removeItem(NOTICE_KEY);
  showToast(JSON.parse(notice));
}
tick();   // un nouveau jour depuis la dernière visite ? → le test du matin s'ouvre
if (!game.player.storySeen) openStoryScreen();          // tout premier lancement : l'histoire
else if (!pet) showMenu();                              // aucun cerveau affiché : le menu
else if (!pet.alive) openReport();           // jeu fermé sur le rapport de mort
else if (testsLeft() > 0 && !document.querySelector('dialog[open]')) openNextTest();  // test en attente

setInterval(tick, DEBUG ? 1000 : 30 * 1000);
// Retour sur l'onglet / l'appli (téléphone sorti de veille) : on vérifie tout de suite
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    tick();
    syncNow();     // as-tu joué sur un autre appareil entre-temps ?
  } else {
    save();        // l'appli passe en arrière-plan : on sauvegarde (elle peut être fermée)
    sendNow();     // et on tente d'envoyer tout de suite
  }
});
// Le réseau revient : on rattrape ce qui n'a pas pu partir
window.addEventListener('online', () => syncNow());

// ===== Appli installable et hors ligne (PWA) =====

// Le service worker garde une copie du jeu pour jouer sans réseau (voir sw.js)
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}

// Installation : le navigateur annonce qu'il peut installer l'appli → on montre le lien du menu.
// (Chrome / Edge / Android ; Safari sur iPhone ne le fait pas : là, menu Partager → "Sur l'écran d'accueil".)
let installPrompt = null;
const installBtn = document.querySelector('#btn-install');
window.addEventListener('beforeinstallprompt', (event) => {
  installPrompt = event;          // on garde l'événement pour s'en servir au clic
  installBtn.hidden = false;
});
installBtn.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();         // la fenêtre "Installer l'appli ?" du navigateur
  await installPrompt.userChoice;
  installPrompt = null;           // un événement ne sert qu'une fois
  installBtn.hidden = true;
});
window.addEventListener('appinstalled', () => { installBtn.hidden = true; });

// 🔧 Temporaire, pour tester depuis la console (F12) : "pet" suit le cerveau affiché
Object.defineProperty(window, 'pet', { get: () => pet });
window.game = game;
window.refresh = refresh;
