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

// Fabrique un dé à l'écran (value = chiffre, ou "?" avant le lancer)
function createDie(value, extraClass) {
  const die = document.createElement('div');
  die.className = 'die';
  if (extraClass) die.classList.add(extraClass);
  die.textContent = value;
  return die;
}

// Ouvre l'écran : bon titre, bon nombre de dés "vides", résultat effacé
export function openDiceScreen(activity, diceCount) {
  el.activityLabels.forEach((label) => {
    label.hidden = label.dataset.activity !== activity;
  });
  el.diceCount.textContent = diceCount;

  el.dice.innerHTML = '';
  for (let i = 0; i < diceCount; i++) {
    el.dice.appendChild(createDie('?', 'die-empty'));
  }

  el.success.hidden = true;
  el.fail.hidden = true;
  el.equation.textContent = '';
  el.rollBtn.hidden = false;
  el.rerollBtn.hidden = true;

  el.diceScreen.showModal();   // ouverture en "modal" : le reste de la page est bloqué
}

export function closeDiceScreen() {
  el.diceScreen.close();
}

// Affiche les dés lancés et met en valeur les 2 paires gagnantes.
// canReroll = true si on peut enchaîner (brouillard réussi et il en reste)
export function renderDice(dice, pairs, canReroll) {
  el.dice.innerHTML = '';
  dice.forEach((value, index) => {
    const die = createDie(value);
    if (pairs) {
      if (pairs[0].includes(index)) die.classList.add('pair-a');
      if (pairs[1].includes(index)) die.classList.add('pair-b');
    }
    el.dice.appendChild(die);
  });

  el.success.hidden = !pairs;   // pas de paires → on cache "Réussi"
  el.fail.hidden = !!pairs;     // des paires → on cache "Raté"
  el.equation.textContent = pairs
    ? `${dice[pairs[0][0]]} + ${dice[pairs[0][1]]} = ${dice[pairs[1][0]]} + ${dice[pairs[1][1]]}`
    : '';

  el.rollBtn.hidden = true;        // une tentative = un lancer...
  el.rerollBtn.hidden = !canReroll; // ...sauf la chaîne du brouillard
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

  el.morningDice.innerHTML = '';
  el.morningDice.appendChild(createDie('?', 'die-empty'));
  el.morningDice.appendChild(createDie('?', 'die-empty'));

  el.naturals.forEach((p) => { p.hidden = true; });
  el.outcomes.forEach((p) => { p.hidden = true; });
  el.morningEquation.textContent = '';
  el.morningRollBtn.hidden = false;
  el.morningContinueBtn.hidden = true;

  el.morningScreen.showModal();
}

// Affiche le jet du matin et ce qu'il a provoqué
export function renderMorningResult(die1, die2, care, fog, roll, outcome) {
  el.morningDice.innerHTML = '';
  el.morningDice.appendChild(createDie(die1));
  el.morningDice.appendChild(createDie(die2));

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
