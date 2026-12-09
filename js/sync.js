// sync.js — La synchronisation de la partie entre l'appareil et le compte en ligne (étape 14.5).
//
// Principe : LOCAL D'ABORD. Le jeu lit et écrit toujours la sauvegarde de l'appareil (save.js),
// il ne dépend jamais d'Internet. La synchro, à côté, répond à trois questions :
//   1. Qu'est-ce qui a changé ICI depuis le dernier envoi ?   → l'empreinte (fingerprint)
//   2. Qu'y a-t-il EN LIGNE, et à quelle version ?           → fetchSave (cloud.js)
//   3. Qui a raison ?                                         → numéro de version, fusion
//
// Ce que l'appareil retient de la synchro (rangé dans la sauvegarde locale, game.sync) :
//   { userId,      // à quel compte appartient cette copie
//     version,     // la version en ligne sur laquelle notre copie est basée (null = jamais synchro)
//     hash,        // l'empreinte de ce qu'on a envoyé (ou reçu) la dernière fois
//     lastSyncAt } // l'heure de la dernière synchro réussie (affichée dans le menu)

import { fetchSave, insertSave, updateSave } from './cloud.js';
import { createReport, MAX_BRAINS } from './pet.js';
import { getGameNow } from './time.js';

let game = null;      // la partie (le même objet que dans main.js)
let hooks = null;     // ce que main.js nous prête : save, restart, chooseBrains, onStatus
let userId = null;    // joueur connecté, ou null
let status = 'ok';    // 'ok' | 'pending' | 'offline' | 'error'
let running = null;   // la synchro en cours (une seule à la fois)
let timer = null;     // envoi programmé

export function initSync(theGame, theHooks) {
  game = theGame;
  hooks = theHooks;
}

// ===== 1. Ce qui voyage en ligne, et son empreinte =====

// Seulement ce qui appartient au JOUEUR. Ce qui est propre à l'appareil reste ici :
// histoire déjà vue, proposition de compte déjà faite, dernier cerveau affiché, infos de synchro.
function onlinePart(theGame) {
  return {
    brains: theGame.brains,
    history: theGame.history,
    caretaker: theGame.player.caretaker || '',
  };
}

// L'empreinte : un petit code calculé à partir du contenu. Même contenu → même code.
// On ignore lastSeenAt (l'anti-recul de l'horloge, qui bouge à chaque seconde) :
// sinon on enverrait la partie toutes les 30 s sans que rien ne se soit passé.
function fingerprint(theGame) {
  const text = JSON.stringify(onlinePart(theGame), (key, value) => (key === 'lastSeenAt' ? undefined : value));
  let hash = 2166136261;                       // algorithme FNV-1a (32 bits) : simple et rapide
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

// Y a-t-il des changements pas encore envoyés ?
export function hasChanges() {
  return game.sync != null && fingerprint(game) !== game.sync.hash;
}

// ===== État affiché dans le menu =====

function setStatus(newStatus) {
  status = newStatus;
  hooks.onStatus(getSyncStatus());
}

export function getSyncStatus() {
  if (!userId || !game.sync) return null;
  const shown = status === 'ok' && hasChanges() ? 'pending' : status;
  return { state: shown, lastSyncAt: game.sync.lastSyncAt };
}

// ===== Le compte =====

// Appelé par main.js à la connexion (userId) et à la déconnexion (null)
export function setSyncUser(id) {
  userId = id;
  if (!id) clearTimeout(timer);
}

// ===== 2 et 3. Synchroniser : lire ce qui est en ligne, puis décider =====
// Appelé à l'ouverture du jeu, à la connexion, au retour sur l'appli et au retour du réseau.
// Si une synchro tourne déjà, on renvoie la même (pas deux discussions en même temps).
export function syncNow() {
  if (!userId) return Promise.resolve();
  if (!running) running = doSync().finally(() => { running = null; });
  return running;
}

async function doSync() {
  // Copie d'un autre compte, ou jamais synchronisée : on repart de "version inconnue"
  if (!game.sync || game.sync.userId !== userId) {
    game.sync = { userId, version: null, hash: null, lastSyncAt: null };
  }
  const result = await fetchSave();
  if (!result.ok) return setStatus(result.problem);
  const row = result.row;

  if (!row) return send();                                 // rien en ligne : on envoie la nôtre
  if (game.sync.version === null) return mergeWith(row);   // 1re rencontre : on fusionne
  if (row.version === game.sync.version) {                 // personne d'autre n'a écrit
    return hasChanges() ? send() : synced();
  }
  // Un autre appareil a écrit depuis notre dernière synchro : la version en ligne gagne.
  return applyOnline(row, 'updated');
}

// ===== Envoyer =====

// Après chaque changement, main.js appelle scheduleSend : on attend 2 s (les dés en chaîne
// ne font ainsi qu'un seul envoi). Après un échec (hors ligne…), on réessaie toutes les 30 s.
export function scheduleSend() {
  if (!userId || timer || !hasChanges()) return;
  const delay = status === 'ok' ? 2 * 1000 : 30 * 1000;
  timer = setTimeout(() => {
    timer = null;
    sendNow();
  }, delay);
}

// Envoyer tout de suite (aussi avant la déconnexion). Renvoie true si tout est en ligne.
export async function sendNow() {
  if (!userId) return false;
  if (running) await running;
  if (!hasChanges()) return true;
  running = send().finally(() => { running = null; });
  await running;
  return !hasChanges();
}

async function send() {
  const data = onlinePart(game);
  const hash = fingerprint(game);
  const result = game.sync.version === null
    ? await insertSave(data)                                  // 1re fois : on crée la ligne
    : await updateSave(userId, data, game.sync.version);      // ensuite : "si toujours en version N"
  if (result.ok) {
    game.sync.version = result.version;
    game.sync.hash = hash;
    return synced();
  }
  if (result.problem !== 'conflict') return setStatus(result.problem);

  // Conflit : un autre appareil a écrit juste avant nous. On relit, et la version en ligne gagne
  // (ou, si la ligne vient d'être créée ailleurs à l'instant, on fusionne comme à la 1re rencontre).
  const again = await fetchSave();
  if (!again.ok) return setStatus(again.problem);
  if (!again.row) return setStatus('error');
  if (game.sync.version === null) return mergeWith(again.row);
  return applyOnline(again.row, 'updated');
}

function synced() {
  game.sync.lastSyncAt = Date.now();
  hooks.save();
  setStatus('ok');
}

// ===== Recevoir : la version en ligne remplace la nôtre =====
function applyOnline(row, reason) {
  const online = row.data || {};
  game.brains = online.brains || [];
  game.history = online.history || [];
  game.player.caretaker = online.caretaker || '';
  if (!game.brains.some((brain) => brain.id === game.activeId)) {
    game.activeId = game.brains.length > 0 ? game.brains[0].id : null;
  }
  game.sync.version = row.version;
  game.sync.hash = fingerprint(game);
  game.sync.lastSyncAt = Date.now();
  hooks.restart({ kind: reason });   // main.js sauvegarde et redémarre le jeu sur la nouvelle partie
}

// ===== Fusion (1re connexion : une partie ici ET une partie en ligne) =====

// Réunit deux listes d'objets qui ont un "id", sans doublon. Refaire la fusion ne change rien.
function unionById(list1, list2) {
  const byId = new Map();
  for (const item of [...list1, ...list2]) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()];
}

async function mergeWith(row) {
  const online = row.data || {};
  const onlineBrains = online.brains || [];
  const localCount = game.brains.length;

  // Rien sur l'appareil : on récupère simplement la partie en ligne
  if (game.brains.length === 0 && game.history.length === 0) return applyOnline(row, 'restored');

  let history = unionById(game.history, online.history || []);
  // Un cerveau déjà dans les archives d'un côté ne peut pas être vivant de l'autre
  const archived = new Set(history.map((entry) => entry.id));
  let brains = unionById(game.brains, onlineBrains).filter((brain) => !archived.has(brain.id));
  const caretaker = game.player.caretaker || online.caretaker || '';

  // Trop de cerveaux : le joueur choisit lesquels garder, les autres partent aux archives
  if (brains.length > MAX_BRAINS) {
    const keptIds = await hooks.chooseBrains(brains, MAX_BRAINS);
    const leaving = brains.filter((brain) => !keptIds.includes(brain.id));
    for (const brain of leaving) {
      history.push(createReport(brain, caretaker, getGameNow(brain.lastSeenAt), brain.alive));
    }
    brains = brains.filter((brain) => keptIds.includes(brain.id));
  }

  game.brains = brains;
  game.history = history;
  game.player.caretaker = caretaker;
  if (!brains.some((brain) => brain.id === game.activeId)) game.activeId = brains[0] ? brains[0].id : null;

  // La fusion est basée sur la version en ligne qu'on vient de lire : on l'envoie en version + 1.
  // (Si l'envoi échoue maintenant, la partie fusionnée est gardée ici et repartira plus tard.)
  game.sync.version = row.version;
  game.sync.hash = null;
  await send();
  hooks.restart({ kind: 'merged', local: localCount, online: onlineBrains.length });
}
