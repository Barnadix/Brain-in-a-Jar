// cloud.js — Le SEUL fichier qui parle à Supabase (le serveur en ligne).
// Étape 14.3 : la connexion (code à 6 chiffres reçu par e-mail).
// Étape 14.5 : lire / écrire la ligne de sauvegarde du joueur (table "saves").
//              La logique de synchro (quoi envoyer, conflits, fusion) est dans sync.js.
//
// La bibliothèque officielle "supabase-js" est chargée par index.html (assets/vendor/),
// avant les modules : elle se range dans la variable globale window.supabase.

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

// ----- Garde-fou : jamais de clé secrète dans le jeu -----
// Une clé secrète donnerait à N'IMPORTE QUI tous les droits sur la base (elle ignore les règles).
// Si quelqu'un se trompe de clé dans config.js, on refuse de démarrer la partie en ligne.
function looksSecret(key) {
  if (key.startsWith('sb_secret_')) return true;
  // Anciennes clés (format "JWT" : 3 morceaux séparés par des points) : on lit le rôle inscrit dedans
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (base64.length % 4) base64 += '=';
      const payload = JSON.parse(atob(base64));
      return payload.role === 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

function createCloudClient() {
  if (!window.supabase || SUPABASE_URL.startsWith('A_REMPLIR')) {
    console.warn('Partie en ligne désactivée : config.js n\'est pas rempli.');
    return null;
  }
  if (looksSecret(SUPABASE_PUBLISHABLE_KEY)) {
    console.error('⛔ config.js contient une clé SECRÈTE : partie en ligne désactivée. '
      + 'Retire-la immédiatement et remplace-la dans Supabase (elle est compromise).');
    return null;
  }
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,       // rester connecté après fermeture (jeton gardé sur l'appareil)
      autoRefreshToken: true,     // renouveler la connexion avant qu'elle n'expire
      detectSessionInUrl: false,  // on ne se connecte jamais par un lien : on ignore l'adresse
    },
  });
}

const client = createCloudClient();

// La partie en ligne est-elle disponible ? (config remplie, bibliothèque chargée)
export function isCloudAvailable() {
  return client !== null;
}

// L'adresse e-mail du joueur connecté, ou null.
// (getSession lit le jeton gardé sur l'appareil : marche aussi hors ligne)
export async function getAccountEmail() {
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ? data.session.user.email : null;
}

// L'identifiant du joueur connecté (celui de la colonne user_id), ou null
export async function getUserId() {
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session ? data.session.user.id : null;
}

// Prévenir quand on se connecte ou se déconnecte (même depuis un autre onglet).
// Le callback reçoit l'e-mail, l'identifiant (ou null, null) et l'événement
// ('INITIAL_SESSION' à l'ouverture, 'SIGNED_IN', 'SIGNED_OUT'…).
export function onAccountChange(callback) {
  if (!client) return;
  client.auth.onAuthStateChange((event, session) => {
    // setTimeout : la bibliothèque déconseille d'appeler Supabase PENDANT cet événement
    setTimeout(() => callback(session ? session.user.email : null, session ? session.user.id : null, event));
  });
}

// ===== La sauvegarde en ligne (une seule ligne par compte, protégée par la RLS) =====
// Chaque fonction renvoie un objet { ok, ... } au lieu de "planter" : le réseau peut toujours
// manquer, et le jeu doit continuer quoi qu'il arrive (local d'abord).
//   { ok: true, ... }                   → réussi
//   { ok: false, problem: 'offline' }   → pas de réseau : on réessaiera
//   { ok: false, problem: 'conflict' }  → quelqu'un (un autre appareil) a écrit avant nous
//   { ok: false, problem: 'error' }     → autre souci (noté dans la console)

function problemOf(error) {
  if (!navigator.onLine || error.name === 'TypeError' || /fetch|network/i.test(error.message || '')) {
    return 'offline';
  }
  // 40001 = notre trigger saves_guard (version pas égale à l'ancienne + 1)
  // 23505 = la ligne existe déjà (un autre appareil l'a créée juste avant nous)
  if (error.code === '40001' || error.code === '23505') return 'conflict';
  console.error('Sauvegarde en ligne :', error);
  return 'error';
}

// Lire MA sauvegarde. La RLS ne laisse voir que ma ligne : pas besoin de filtrer.
// → { ok: true, row: { data, version } } ou { ok: true, row: null } si rien en ligne
export async function fetchSave() {
  try {
    const { data, error } = await client.from('saves').select('data, version').maybeSingle();
    if (error) return { ok: false, problem: problemOf(error) };
    return { ok: true, row: data };
  } catch (error) {
    return { ok: false, problem: problemOf(error) };
  }
}

// Première écriture : crée ma ligne (le serveur la met en version 1)
export async function insertSave(data) {
  try {
    const { data: row, error } = await client.from('saves').insert({ data }).select('version').single();
    if (error) return { ok: false, problem: problemOf(error) };
    return { ok: true, version: row.version };
  } catch (error) {
    return { ok: false, problem: problemOf(error) };
  }
}

// Écritures suivantes : "remplace ma ligne SI elle est encore à la version que je connais".
// C'est le verrou anti-conflit : si un autre appareil a écrit entre-temps, la version en ligne
// a changé → aucune ligne ne correspond → conflit. (Et le trigger refuse toute version ≠ +1.)
export async function updateSave(userId, data, knownVersion) {
  try {
    const { data: row, error } = await client.from('saves')
      .update({ data, version: knownVersion + 1 })
      .eq('user_id', userId)
      .eq('version', knownVersion)
      .select('version')
      .maybeSingle();
    if (error) return { ok: false, problem: problemOf(error) };
    if (!row) return { ok: false, problem: 'conflict' };
    return { ok: true, version: row.version };
  } catch (error) {
    return { ok: false, problem: problemOf(error) };
  }
}

// Traduit une erreur de Supabase en une "sorte" d'erreur que l'écran sait afficher
function errorKind(error) {
  if (!navigator.onLine || error.name === 'AuthRetryableFetchError' || error.status === 0) return 'offline';
  switch (error.code) {
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'rateLimit';
    case 'otp_expired':
      return 'badCode';
    case 'validation_failed':
    case 'email_address_invalid':
      return 'badEmail';
    default:
      return 'generic';
  }
}

// 1) Demander un code. Renvoie null si tout va bien, sinon la sorte d'erreur.
// shouldCreateUser: false → on ne crée JAMAIS de compte ici (inscriptions sur invitation).
// Une adresse non invitée ne reçoit rien, mais on ne le dit pas : sinon, n'importe qui pourrait
// tester des adresses pour savoir qui joue (on répond pareil dans les deux cas).
export async function sendCode(email) {
  if (!client) return 'generic';
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });
  if (!error) return null;
  if (error.code === 'otp_disabled' || error.code === 'signup_disabled' || error.code === 'user_not_found') {
    return null;   // adresse non invitée : même réponse qu'une adresse invitée (voir plus haut)
  }
  console.warn('Envoi du code :', error);
  return errorKind(error);
}

// 2) Vérifier le code tapé. Renvoie null si on est connecté, sinon la sorte d'erreur.
export async function verifyCode(email, code) {
  if (!client) return 'generic';
  const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
  if (!error) return null;
  console.warn('Vérification du code :', error);
  return errorKind(error);
}

// Se déconnecter (le jeton est effacé de l'appareil)
export async function signOut() {
  if (!client) return;
  await client.auth.signOut({ scope: 'local' });   // 'local' : cet appareil seulement
}
