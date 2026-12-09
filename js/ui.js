// ui.js — L'affichage (la "vue de supervision") : lit l'état, met à jour le HTML.
// Ne modifie jamais l'état : il se contente de l'afficher.
import { canAttempt, getCooldownLeft, getCurrentMeal, hasLove, getRank } from './pet.js';

// On récupère une seule fois les éléments du HTML dont on a besoin
const el = {
  // Écran principal
  jarZone: document.querySelector('#jar-zone'),
  name: document.querySelector('#pet-name'),
  day: document.querySelector('#day-count'),
  moodSteps: document.querySelectorAll('.mood-step'),
  mealTokens: document.querySelectorAll('[data-meal]'),
  playTokens: document.querySelectorAll('[data-play]'),
  fogCount: document.querySelector('#fog-count'),
  heart: document.querySelector('#love-heart'),
  actionButtons: {
    feed: document.querySelector('#btn-feed'),
    play: document.querySelector('#btn-play'),
    fog: document.querySelector('#btn-fog'),
  },
  cooldown: document.querySelector('#cooldown'),
  cooldownMin: document.querySelector('#cooldown-min'),
  actions: document.querySelector('#actions'),
  catchUpBar: document.querySelector('#catch-up-bar'),
  catchUpLeft: document.querySelector('#catch-up-left'),

  // Écran de dés
  diceScreen: document.querySelector('#dice-screen'),
  activityLabels: document.querySelectorAll('[data-activity]'),
  diceCount: document.querySelector('#dice-count'),
  dice: document.querySelector('#dice'),
  success: document.querySelector('#result-success'),
  fail: document.querySelector('#result-fail'),
  equation: document.querySelector('#equation'),
  rollBtn: document.querySelector('#btn-roll'),
  rerollBtn: document.querySelector('#btn-reroll'),
  cancelBtn: document.querySelector('#btn-back'),
  diceContinueBtn: document.querySelector('#btn-dice-continue'),

  // Écran du matin
  morningScreen: document.querySelector('#morning-screen'),
  morningDay: document.querySelector('#morning-day'),
  morningFormula: document.querySelector('#morning-formula'),
  morningHelpBtn: document.querySelector('#btn-morning-help'),
  rules: document.querySelectorAll('[data-rule]'),
  recapMeals: document.querySelector('#recap-meals'),
  recapPlay: document.querySelector('#recap-play'),
  recapLove: document.querySelector('#recap-love'),
  recapCare: document.querySelector('#recap-care'),
  recapCareDetail: document.querySelector('#recap-care-detail'),
  recapFog: document.querySelector('#recap-fog'),
  recapNeglected: document.querySelector('#recap-neglected'),
  absenceDays: document.querySelector('#absence-days'),
  catchUp: document.querySelector('#catch-up'),
  catchUpNumber: document.querySelector('#catch-up-number'),
  catchUpCount: document.querySelector('#catch-up-count'),
  morningDice: document.querySelector('#morning-dice'),
  naturals: document.querySelectorAll('[data-natural]'),
  morningEquation: document.querySelector('#morning-equation'),
  outcomes: document.querySelectorAll('[data-outcome]'),
  morningRollBtn: document.querySelector('#btn-morning-roll'),
  morningContinueBtn: document.querySelector('#btn-morning-continue'),

  // Fin de partie
  gameoverScreen: document.querySelector('#gameover-screen'),
  reportName: document.querySelector('#report-name'),
  reportDays: document.querySelector('#report-days'),
  ranks: document.querySelectorAll('[data-rank]'),
  reportCaretaker: document.querySelector('#report-caretaker'),
  reportModes: document.querySelectorAll('#gameover-screen [data-mode-label]'),
  reportCaretakerField: document.querySelector('#report-caretaker-field'),
  reportDateField: document.querySelector('#report-date-field'),
  reportDate: document.querySelector('#report-date'),
  reportAbandoned: document.querySelector('#report-abandoned'),
  goodbyeBtn: document.querySelector('#btn-goodbye'),
  reportBackBtn: document.querySelector('#btn-report-back'),

  // Archives
  archivesScreen: document.querySelector('#archives-screen'),
  archivesList: document.querySelector('#archives-list'),
  archiveTemplate: document.querySelector('#archive-entry-template'),
  archivesEmpty: document.querySelector('#archives-empty'),
  archivesRecord: document.querySelector('#archives-record'),
  recordName: document.querySelector('#record-name'),
  recordDays: document.querySelector('#record-days'),

  // Menu
  menuScreen: document.querySelector('#menu-screen'),
  brainList: document.querySelector('#brain-list'),
  brainTemplate: document.querySelector('#brain-card-template'),
  menuEmpty: document.querySelector('#menu-empty'),
  createBtn: document.querySelector('#btn-create'),
  menuFull: document.querySelector('#menu-full'),
  menuCloseBtn: document.querySelector('#btn-menu-close'),

  // Création, abandon, histoire
  createScreen: document.querySelector('#create-screen'),
  createName: document.querySelector('#create-name'),
  createCancelBtn: document.querySelector('#btn-create-cancel'),
  abandonScreen: document.querySelector('#abandon-screen'),
  abandonName: document.querySelector('#abandon-name'),
  storyScreen: document.querySelector('#story-screen'),

  // Outils de test
  debugOnly: document.querySelectorAll('.debug-only'),
  debugClock: document.querySelector('#debug-clock'),
};

// Affiche les outils de test (mode ?debug)
export function showDebugTools() {
  el.debugOnly.forEach((tool) => { tool.hidden = false; });
}

// Mode ?debug : affiche l'heure du jeu (utile quand on "voyage dans le temps")
export function renderDebugClock(now) {
  el.debugClock.textContent = now.toLocaleString();
}

// ===== Écran principal =====
export function render(pet, now) {
  el.name.textContent = pet.name;
  el.day.textContent = pet.day;

  // Éveillé : le CSS affiche l'œil, la fissure et fait trembler le cerveau
  el.jarZone.classList.toggle('awakened', pet.mood === 'awakened');

  // Jauge : active le visage dont le data-mood correspond à l'humeur actuelle
  el.moodSteps.forEach((step) => {
    step.classList.toggle('active', step.dataset.mood === pet.mood);
  });

  // Repas : jeton rempli si donné ; le créneau en cours est entouré
  const currentMeal = getCurrentMeal(now);
  el.mealTokens.forEach((token) => {
    const meal = token.dataset.meal;
    token.classList.toggle('filled', pet.today.meals[meal]);
    token.classList.toggle('current', meal === currentMeal);
  });

  // Jeu : jeton n°1 rempli si au moins 1 jeu, n°2 si 2 jeux
  el.playTokens.forEach((token) => {
    token.classList.toggle('filled', pet.today.play >= Number(token.dataset.play));
  });

  el.fogCount.textContent = pet.today.fog;
  el.heart.classList.toggle('filled', hasLove(pet));

  // Boutons : grisés si la règle ne permet pas la tentative
  for (const [activity, button] of Object.entries(el.actionButtons)) {
    button.disabled = !canAttempt(pet, activity, now);
  }

  // Compte à rebours de l'attente d'1 h (arrondi à la minute supérieure)
  const left = getCooldownLeft(pet, now);
  el.cooldown.hidden = left === 0;
  el.cooldownMin.textContent = Math.ceil(left / 60000);
}

// Tests du matin encore à passer (mode Einstein) : la barre "test suivant" remplace les actions.
// testsLeft = 0 → affichage normal.
export function renderCatchUp(testsLeft) {
  el.catchUpBar.hidden = testsLeft === 0;
  el.actions.hidden = testsLeft > 0;
  el.catchUpLeft.textContent = testsLeft;
}

// L'humeur vient de changer : on fait "sauter" le visage actif de la jauge.
// (On retire la classe et on force le navigateur à recalculer, pour pouvoir rejouer l'animation.)
export function flashMoodGauge() {
  el.moodSteps.forEach((step) => step.classList.remove('changed'));
  const active = document.querySelector('.mood-step.active');
  if (!active) return;
  void active.offsetWidth;
  active.classList.add('changed');
}

// ===== Écran de dés =====

// ----- Dés en 3D -----
// Un dé = une boîte (.die) qui donne la perspective, un cube (.cube) qui tourne, et 6 faces.
// Chaque face est posée autour du centre du cube par le CSS (classes die-face-1 … die-face-6).

// Points de chaque face, sur une grille 3 × 3 numérotée comme un pavé :  1 2 3 / 4 5 6 / 7 8 9
const PIPS = {
  1: [5],
  2: [3, 7],
  3: [3, 5, 7],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

// Rotation du cube [autour de X, autour de Y] qui amène chaque face devant nous
const FACE_TURNS = {
  1: [0, 0],
  2: [-90, 0],
  3: [0, -90],
  4: [0, 90],
  5: [90, 0],
  6: [0, 180],
};

// Position d'attente : cube penché, on voit le dessus, le devant et le côté droit
const RESTING = 'rotateZ(0deg) rotateX(-20deg) rotateY(30deg)';

const ROLL_MS = 900;      // durée de la rotation d'un dé
const STAGGER_MS = 120;   // décalage entre deux dés : ils s'arrêtent l'un après l'autre

// Fabrique un dé. value = 1…6 (faces à points), ou null avant le lancer (cube pâle avec "?")
function createDie(value) {
  const die = document.createElement('div');
  die.className = 'die';
  const cube = document.createElement('div');
  cube.className = 'cube';
  cube.style.transform = RESTING;

  for (let n = 1; n <= 6; n++) {
    const face = document.createElement('div');
    face.className = `die-face die-face-${n}`;
    if (value === null) {
      if (n === 1) {                          // seule la face avant porte le "?"
        const mark = document.createElement('span');   // dans un <span> pour passer devant le panneau
        mark.textContent = '?';
        mark.style.gridArea = '2 / 2';
        face.appendChild(mark);
      }
    } else {
      PIPS[n].forEach((cell) => {
        const pip = document.createElement('span');
        pip.className = 'pip';
        pip.style.gridArea = `${Math.ceil(cell / 3)} / ${((cell - 1) % 3) + 1}`;  // ligne / colonne
        face.appendChild(pip);
      });
    }
    cube.appendChild(face);
  }

  if (value === null) die.classList.add('die-empty');
  die.appendChild(cube);
  return die;
}

// Remplit une zone avec des dés "en attente"
function showWaitingDice(container, count) {
  container.innerHTML = '';
  for (let i = 0; i < count; i++) container.appendChild(createDie(null));
}

// Lance les dés à l'écran : chaque cube part de la position d'attente, fait plusieurs tours
// et s'arrête sur sa face. Renvoie une "promesse" tenue quand le dernier dé est arrêté
// (celui qui appelle écrit .then(…) pour afficher le résultat à ce moment-là).
function animateRoll(container, values) {
  container.innerHTML = '';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  values.forEach((value, index) => {
    const die = createDie(value);
    container.appendChild(die);
    const cube = die.firstChild;

    // Tours complets en plus (360° = même face) : 2 ou 3 sur X, 1 ou 2 sur Y, pour varier
    const [x, y] = FACE_TURNS[value];
    const turnsX = 360 * (2 + Math.round(Math.random()));
    const turnsY = 360 * (1 + Math.round(Math.random()));
    const tilt = Math.round(Math.random() * 24 - 12);   // posé un peu de travers, comme à la main
    const finalPose = `rotateZ(${tilt}deg) rotateX(${x + turnsX}deg) rotateY(${y + turnsY}deg)`;

    if (!calm) {
      die.style.setProperty('--delay', `${index * STAGGER_MS}ms`);
      void cube.offsetWidth;            // le navigateur "voit" d'abord la position d'attente…
      die.classList.add('rolling');     // …puis on active la transition…
    }
    cube.style.transform = finalPose;   // …et on donne la position finale : il tourne jusqu'à elle
  });

  const totalMs = calm ? 0 : ROLL_MS + STAGGER_MS * (values.length - 1);
  return new Promise((resolve) => setTimeout(resolve, totalMs));
}

// Ouvre l'écran : bon titre, bon nombre de dés "vides", résultat effacé
export function openDiceScreen(activity, diceCount) {
  el.activityLabels.forEach((label) => {
    label.hidden = label.dataset.activity !== activity;
  });
  el.diceCount.textContent = diceCount;

  showWaitingDice(el.dice, diceCount);

  el.success.hidden = true;
  el.fail.hidden = true;
  el.equation.textContent = '';
  el.rollBtn.hidden = false;
  el.rerollBtn.hidden = true;
  el.cancelBtn.hidden = false;        // avant le lancer : on peut encore changer d'avis (✕)
  el.diceContinueBtn.hidden = true;

  el.diceScreen.showModal();   // ouverture en "modal" : le reste de la page est bloqué
}

export function closeDiceScreen() {
  el.diceScreen.close();
}

// Lance les dés, puis (une fois arrêtés) met en valeur les 2 paires gagnantes.
// canReroll = true si on peut enchaîner (brouillard réussi et il en reste)
// Renvoie une promesse tenue quand le résultat est affiché.
export function renderDice(dice, pairs, canReroll) {
  // Pendant que ça roule : plus de bouton (pas de double lancer), résultat effacé
  el.rollBtn.hidden = true;
  el.rerollBtn.hidden = true;
  el.cancelBtn.hidden = true;         // dés lancés : l'essai compte, plus d'annulation
  el.diceContinueBtn.hidden = true;
  el.success.hidden = true;
  el.fail.hidden = true;
  el.equation.textContent = '';

  return animateRoll(el.dice, dice).then(() => {
    if (pairs) {
      const dieEls = el.dice.children;
      pairs[0].forEach((index) => dieEls[index].classList.add('pair-a'));
      pairs[1].forEach((index) => dieEls[index].classList.add('pair-b'));
    }
    el.success.hidden = !pairs;   // pas de paires → on cache "Réussi"
    el.fail.hidden = !!pairs;     // des paires → on cache "Raté"
    el.equation.textContent = pairs
      ? `${dice[pairs[0][0]]} + ${dice[pairs[0][1]]} = ${dice[pairs[1][0]]} + ${dice[pairs[1][1]]}`
      : '';
    el.rerollBtn.hidden = !canReroll; // une tentative = un lancer, sauf la chaîne du brouillard
    el.diceContinueBtn.hidden = false;
  });
}

// ===== Écran du matin =====

// Ouvre l'écran avec le bilan d'hier (care = résultat de getCare, fog = brouillard restant)
// info = { neglected, absenceDays, testNumber, testCount }
//   neglected : jour où le joueur était absent (soins comptés à 0) → message rouge
//   testNumber / testCount : position dans la file (mode Einstein : plusieurs tests à rattraper)
export function openMorningScreen(newDay, care, fog, info) {
  el.morningDay.textContent = newDay;
  el.recapNeglected.hidden = !info.neglected;
  el.absenceDays.textContent = info.absenceDays;
  el.catchUp.hidden = info.testCount < 2;
  el.catchUpNumber.textContent = info.testNumber;
  el.catchUpCount.textContent = info.testCount;
  el.rules.forEach((li) => li.classList.remove('active'));
  // Rappel du calcul caché à chaque nouveau matin (celui qui en a besoin l'ouvre avec "?")
  el.morningFormula.hidden = true;
  el.morningHelpBtn.setAttribute('aria-expanded', 'false');
  el.recapMeals.textContent = care.meals;
  el.recapPlay.textContent = care.play;
  el.recapLove.textContent = care.love;
  el.recapCareDetail.textContent = `${care.meals} + ${care.play} + ${care.love} =`;
  el.recapCare.textContent = care.total;
  el.recapFog.textContent = fog;

  showWaitingDice(el.morningDice, 2);

  el.naturals.forEach((p) => { p.hidden = true; });
  el.outcomes.forEach((p) => { p.hidden = true; });
  el.morningEquation.textContent = '';
  el.morningRollBtn.hidden = false;
  el.morningContinueBtn.hidden = true;

  el.morningScreen.showModal();
}

// Lance les 2 dés du matin, puis affiche ce qu'ils ont provoqué.
// Renvoie une promesse tenue quand le résultat est affiché.
export function renderMorningResult(die1, die2, care, fog, roll, outcome) {
  el.morningRollBtn.hidden = true;   // pas de double lancer pendant que ça roule
  return animateRoll(el.morningDice, [die1, die2])
    .then(() => showMorningResult(die1, die2, care, fog, roll, outcome));
}

function showMorningResult(die1, die2, care, fog, roll, outcome) {
  el.naturals.forEach((p) => {
    p.hidden = Number(p.dataset.natural) !== roll.natural;
  });
  // Équation seulement pour un jet "normal" (les doubles ignorent les modificateurs)
  el.morningEquation.textContent = roll.natural
    ? ''
    : `${die1} + ${die2} + ${care} − ${fog} = ${roll.total}`;

  // Allume la ligne du barème qui s'est appliquée
  let rule;
  if (roll.natural === 12) rule = 'natural12';
  else if (roll.natural === 2) rule = 'natural2';
  else if (roll.delta > 0) rule = 'high';
  else if (roll.delta < 0) rule = 'low';
  else rule = 'mid';
  el.rules.forEach((li) => li.classList.toggle('active', li.dataset.rule === rule));

  el.outcomes.forEach((p) => {
    p.hidden = p.dataset.outcome !== outcome;
  });

  el.morningRollBtn.hidden = true;
  el.morningContinueBtn.hidden = false;
}

// Bouton "?" : affiche ou masque le rappel du calcul (refermé à chaque nouveau matin).
export function toggleMorningHelp() {
  const show = el.morningFormula.hidden;
  el.morningFormula.hidden = !show;
  el.morningHelpBtn.setAttribute('aria-expanded', String(show));
}

export function closeMorningScreen() {
  el.morningScreen.close();
}

// ===== Fin de partie =====

// Remplit le rapport. archived = false : mort qui vient d'arriver (soigneur modifiable,
// bouton "Dis au revoir") ; true : fiche des archives en lecture seule (bouton "Retour").
function fillReport({ name, days, mode }, archived) {
  el.reportName.textContent = name;
  el.reportDays.textContent = days;
  const rank = getRank(days);
  el.ranks.forEach((span) => {
    span.hidden = span.dataset.rank !== rank;
  });
  showOnly(el.reportModes, 'modeLabel', mode);
  el.reportCaretakerField.hidden = archived;   // pas de soigneur sur les fiches d'archive
  el.goodbyeBtn.hidden = archived;
  el.reportBackBtn.hidden = !archived;
}

// Ouvre le rapport de spécimen. Score = nombre de jours survécus (= dernier jour vécu).
// caretaker = soigneur mémorisé (pré-rempli, modifiable)
export function openGameOverScreen(pet, caretaker) {
  fillReport({ name: pet.name, days: pet.day, mode: pet.mode }, false);
  el.reportCaretaker.value = caretaker;
  el.reportDateField.hidden = true;
  el.reportAbandoned.hidden = true;
  el.gameoverScreen.showModal();
}

// Rouvre le rapport d'un cerveau des archives (lecture seule)
export function openArchivedReport(entry) {
  fillReport(entry, true);
  el.reportDateField.hidden = false;
  el.reportDate.textContent = new Date(entry.diedAt).toLocaleDateString();
  el.reportAbandoned.hidden = !entry.abandoned;
  el.gameoverScreen.showModal();
}

// ===== Les archives du Programme =====

// entries = fiches déjà triées ; record = la fiche qui a vécu le plus longtemps (ou null)
export function renderArchives(entries, record) {
  el.archivesList.innerHTML = '';
  for (const entry of entries) {
    const item = el.archiveTemplate.content.firstElementChild.cloneNode(true);
    item.querySelector('.archive-entry').dataset.id = entry.id;
    item.querySelector('.brain-card-name').textContent = entry.name;
    item.querySelector('.archive-days').textContent = entry.days;
    showPlural(item, entry.days);
    showOnly(item.querySelectorAll('[data-entry-rank]'), 'entryRank', entry.rank);
    showOnly(item.querySelectorAll('[data-mode-label]'), 'modeLabel', entry.mode);
    // toLocaleDateString : la date s'écrit à la façon de la langue de l'appareil (06/12/2026…)
    item.querySelector('.archive-date').textContent = new Date(entry.diedAt).toLocaleDateString();
    showOnly(item.querySelectorAll('[data-stamp]'), 'stamp', entry.abandoned ? 'abandoned' : 'dead');
    el.archivesList.appendChild(item);
  }
  el.archivesEmpty.hidden = entries.length > 0;
  el.archivesRecord.hidden = !record;
  if (record) {
    el.recordName.textContent = record.name;
    el.recordDays.textContent = record.days;
    showPlural(el.archivesRecord, record.days);
  }
}

export function openArchives() {
  if (!el.archivesScreen.open) el.archivesScreen.showModal();
}
export function closeArchives() {
  el.archivesScreen.close();
}

// Singulier ou pluriel : dans "container", affiche data-plural="one" (0 ou 1 en français)
// ou data-plural="many". (Les règles de pluriel changent selon les langues : à revoir avec l'i18n.)
function showPlural(container, count) {
  showOnly(container.querySelectorAll('[data-plural]'), 'plural', count <= 1 ? 'one' : 'many');
}

// Petit outil : parmi des éléments, n'affiche que celui dont data-xxx vaut "value"
function showOnly(elements, dataKey, value) {
  elements.forEach((item) => { item.hidden = item.dataset[dataKey] !== value; });
}

export function closeGameOverScreen() {
  el.gameoverScreen.close();
}

// Nom du soigneur (champ du rapport) : lu et pré-rempli depuis la sauvegarde
export function getCaretaker() {
  return el.reportCaretaker.value.trim();
}
export function setCaretaker(name) {
  el.reportCaretaker.value = name;
}

// ===== Menu : mes cerveaux =====

// cards = [{ id, name, day, mood ('dead' si mort), mode, morningAlert, active }]
// canCreate : il reste une place ; canClose : il y a un cerveau à afficher derrière le menu
export function renderMenu(cards, canCreate, canClose) {
  el.brainList.innerHTML = '';
  for (const card of cards) {
    // On copie le modèle <template> du HTML, puis on le remplit
    const item = el.brainTemplate.content.firstElementChild.cloneNode(true);
    item.dataset.id = card.id;
    item.classList.toggle('active', card.active);
    item.querySelector('.brain-card-name').textContent = card.name;
    item.querySelector('.brain-card-day').textContent = card.day;
    showOnly(item.querySelectorAll('[data-card-mood]'), 'cardMood', card.mood);
    showOnly(item.querySelectorAll('[data-mode-label]'), 'modeLabel', card.mode);
    item.querySelector('.brain-card-alert').hidden = !card.morningAlert;
    item.querySelector('.brain-abandon').hidden = card.mood === 'dead';
    el.brainList.appendChild(item);
  }
  el.menuEmpty.hidden = cards.length > 0;
  el.createBtn.disabled = !canCreate;
  el.menuFull.hidden = canCreate;
  el.menuCloseBtn.hidden = !canClose;
}

export function openMenu() {
  el.menuScreen.classList.remove('closing');   // rouvert pendant qu'il se refermait : on annule
  if (el.menuScreen.open) return;
  // Le ☰ du menu se pose pile sur celui de la page : on recopie sa position à l'écran
  // (elle change selon la taille de l'écran et la hauteur de l'en-tête, donc on la mesure à chaque fois)
  const pageBtn = document.querySelector('#btn-menu').getBoundingClientRect();
  el.menuScreen.style.setProperty('--menu-btn-top', `${pageBtn.top}px`);
  el.menuScreen.style.setProperty('--menu-btn-left', `${pageBtn.left}px`);
  el.menuScreen.showModal();
}

// Fermeture en douceur : close() ferait disparaître le menu d'un coup.
// On lance d'abord l'animation de sortie (classe "closing"), et on ne ferme vraiment qu'à sa fin.
export function closeMenu() {
  if (!el.menuScreen.open || el.menuScreen.classList.contains('closing')) return;
  // Animations désactivées par l'utilisateur : pas d'animation, donc pas de "fin" à attendre
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.menuScreen.close();
    return;
  }
  el.menuScreen.classList.add('closing');
}

// Fin d'une animation du menu : si c'est la sortie (et qu'on n'a pas rouvert entre-temps), on ferme
el.menuScreen.addEventListener('animationend', (event) => {
  if (event.animationName === 'slide-out' && el.menuScreen.classList.contains('closing')) {
    el.menuScreen.classList.remove('closing');
    el.menuScreen.close();
  }
});

// ===== Création d'un cerveau =====

// canCancel = false quand il n'y a aucun cerveau (premier lancement) : on doit en créer un
export function openCreateScreen(canCancel) {
  el.createName.value = '';
  el.createScreen.querySelector('input[value="normal"]').checked = true;
  el.createCancelBtn.hidden = !canCancel;
  el.createScreen.showModal();
}
// Ce que le joueur a choisi : { name (null si vide), mode }
export function getCreateChoice() {
  return {
    name: el.createName.value.trim() || null,
    mode: el.createScreen.querySelector('input[name="mode"]:checked').value,
  };
}
export function closeCreateScreen() {
  el.createScreen.close();
}

// ===== Abandon =====
export function openAbandonScreen(name) {
  el.abandonName.textContent = name;
  el.abandonScreen.showModal();
}
export function closeAbandonScreen() {
  el.abandonScreen.close();
}

// ===== Histoire et règles =====
export function openStoryScreen() {
  el.storyScreen.showModal();
  el.storyScreen.querySelector('.story').scrollTop = 0;   // toujours depuis le début
}
export function closeStoryScreen() {
  el.storyScreen.close();
}

// ===== Compte en ligne =====
const account = {
  menuBlock: document.querySelector('#menu-account'),
  out: document.querySelector('#account-out'),
  in: document.querySelector('#account-in'),
  email: document.querySelector('#account-email'),
  offerScreen: document.querySelector('#account-offer-screen'),
  loginScreen: document.querySelector('#login-screen'),
  stepEmail: document.querySelector('#login-step-email'),
  stepCode: document.querySelector('#login-step-code'),
  emailInput: document.querySelector('#login-email'),
  emailShown: document.querySelector('#login-email-shown'),
  codeInput: document.querySelector('#login-code'),
  errors: document.querySelectorAll('[data-login-error]'),
};

// Menu : "Se connecter" ou "Connecté : adresse + Se déconnecter".
// available = false → la partie en ligne n'existe pas (config vide) : on cache tout le bloc.
export function renderAccount(available, email) {
  account.menuBlock.hidden = !available;
  account.out.hidden = email !== null;
  account.in.hidden = email === null;
  account.email.textContent = email || '';   // textContent : jamais interprété comme du HTML
}

// Proposition de compte (1re ouverture)
export function openAccountOffer() {
  account.offerScreen.showModal();
}
export function closeAccountOffer() {
  account.offerScreen.close();
}

// Écran de connexion : toujours en commençant par l'adresse e-mail
export function openLoginScreen() {
  showLoginStep('email');
  showLoginError(null);
  account.codeInput.value = '';
  account.loginScreen.showModal();
  account.emailInput.focus();
}
export function closeLoginScreen() {
  account.loginScreen.close();
}

// Étape affichée : 'email' ou 'code'
export function showLoginStep(step) {
  account.stepEmail.hidden = step !== 'email';
  account.stepCode.hidden = step !== 'code';
  account.emailShown.textContent = account.emailInput.value.trim();
  if (step === 'code') account.codeInput.focus();
}

// Message d'erreur (null = aucun)
export function showLoginError(kind) {
  account.errors.forEach((p) => { p.hidden = p.dataset.loginError !== kind; });
}

export function getLoginEmail() {
  return account.emailInput.value.trim();
}
export function getLoginCode() {
  return account.codeInput.value.replace(/\s/g, '');   // "123 456" collé depuis l'e-mail → "123456"
}

// Pendant l'attente de la réponse du serveur : boutons désactivés (pas de double envoi)
export function setLoginBusy(busy) {
  account.loginScreen.querySelectorAll('button, input').forEach((item) => { item.disabled = busy; });
}

// ===== Synchro (étape 14.5) =====
const sync = {
  status: document.querySelector('#sync-status'),
  lines: document.querySelectorAll('[data-sync]'),
  ago: document.querySelector('#sync-ago'),
  toast: document.querySelector('#toast'),
  logoutScreen: document.querySelector('#logout-screen'),
  mergeScreen: document.querySelector('#merge-screen'),
  mergeList: document.querySelector('#merge-list'),
  mergeConfirm: document.querySelector('#btn-merge-confirm'),
  mergeTemplate: document.querySelector('#merge-item-template'),
};

// "il y a 2 minutes", "à l'instant"… dans la langue de la page (Intl = outils de langue du navigateur)
function timeAgo(timestamp) {
  const formatter = new Intl.RelativeTimeFormat(document.documentElement.lang, { numeric: 'auto' });
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  if (seconds > -60) return formatter.format(0, 'second');                 // "maintenant"
  if (seconds > -3600) return formatter.format(Math.round(seconds / 60), 'minute');
  if (seconds > -86400) return formatter.format(Math.round(seconds / 3600), 'hour');
  return formatter.format(Math.round(seconds / 86400), 'day');
}

// Ligne d'état sous l'e-mail dans le menu. info = null (pas connecté) ou { state, lastSyncAt }
export function renderSyncStatus(info) {
  sync.status.hidden = info === null;
  if (!info) return;
  sync.lines.forEach((line) => { line.hidden = line.dataset.sync !== info.state; });
  sync.ago.textContent = info.lastSyncAt ? timeAgo(info.lastSyncAt) : '';
}

// Petit message en haut pendant 5 s. notice = { kind, local, online } (local/online : fusion)
export function showToast(notice) {
  sync.toast.querySelectorAll('[data-toast]').forEach((span) => {
    span.hidden = span.dataset.toast !== notice.kind;
  });
  if (notice.kind === 'merged') {
    sync.toast.querySelector('.toast-local').textContent = notice.local;
    sync.toast.querySelector('.toast-online').textContent = notice.online;
  }
  if (!sync.toast.matches(':popover-open')) sync.toast.showPopover();
  setTimeout(() => { if (sync.toast.matches(':popover-open')) sync.toast.hidePopover(); }, 5000);
}

// Déconnexion impossible à envoyer : on demande confirmation.
// Renvoie une promesse : true = se déconnecter quand même, false = annuler.
export function confirmLogout() {
  return new Promise((resolve) => {
    const confirmBtn = document.querySelector('#btn-logout-confirm');
    const cancelBtn = document.querySelector('#btn-logout-cancel');
    const answer = (value) => {
      sync.logoutScreen.close();
      resolve(value);
    };
    confirmBtn.onclick = () => answer(true);
    cancelBtn.onclick = () => answer(false);
    sync.logoutScreen.oncancel = (event) => { event.preventDefault(); answer(false); };   // Échap = annuler
    sync.logoutScreen.showModal();
  });
}

// Fusion avec trop de cerveaux : le joueur coche ceux à garder (exactement "max").
// Renvoie une promesse qui donne la liste des identifiants gardés.
export function chooseBrainsToKeep(brains, max) {
  return new Promise((resolve) => {
    sync.mergeList.replaceChildren();
    for (const brain of brains) {
      const item = sync.mergeTemplate.content.cloneNode(true);
      item.querySelector('input').value = brain.id;
      item.querySelector('.merge-name').textContent = brain.name;
      item.querySelector('.merge-day-number').textContent = brain.day;
      sync.mergeList.append(item);
    }
    const boxes = [...sync.mergeList.querySelectorAll('input')];
    const checked = () => boxes.filter((box) => box.checked);
    sync.mergeConfirm.disabled = true;
    sync.mergeList.onchange = () => { sync.mergeConfirm.disabled = checked().length !== max; };
    sync.mergeConfirm.onclick = () => {
      if (checked().length !== max) return;
      sync.mergeScreen.close();
      resolve(checked().map((box) => box.value));
    };
    // Choix obligatoire : Échap ne ferme pas cet écran
    sync.mergeScreen.oncancel = (event) => event.preventDefault();
    sync.mergeScreen.showModal();
  });
}
