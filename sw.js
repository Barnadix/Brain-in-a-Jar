// sw.js — Le "service worker" : un petit script qui se place entre le jeu et Internet.
// Stratégie "réseau d'abord" :
//   - en ligne  → on charge la dernière version du fichier ET on en garde une copie ;
//   - hors ligne → on sert la copie gardée.
// Une mise à jour publiée sur GitHub arrive donc toute seule, sans numéro de version à gérer.
// (Analogie automatisme : un mode dégradé qui bascule sur la dernière valeur mémorisée.)

const CACHE_NAME = 'brain-in-a-jar';

// Fichiers copiés dès l'installation : après une seule visite, tout le jeu marche hors ligne.
// ⚠️ Nouveau fichier dans le projet → l'ajouter ici (sinon il n'est copié qu'à sa 1re utilisation).
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/main.js',
  'js/pet.js',
  'js/ui.js',
  'js/dice.js',
  'js/time.js',
  'js/save.js',
  'js/config.js',
  'js/cloud.js',
  'js/sync.js',
  'assets/vendor/supabase-2.120.0.js',
  'assets/fonts/PatrickHand-Regular-latin.woff2',
  'assets/fonts/PatrickHand-Regular-latin-ext.woff2',
  'assets/icons/icon.svg',
  'assets/icons/icon-180.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
];

// Installation : on remplit la réserve, et on prend la main tout de suite
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES)),
  );
  self.skipWaiting();
});

// Activation : le service worker contrôle aussitôt les pages déjà ouvertes
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Chaque fichier demandé par le jeu passe par ici
self.addEventListener('fetch', (event) => {
  const request = event.request;
  // On ne s'occupe que des lectures (GET) de notre propre site.
  // Les appels à Supabase (autre site) ne passent donc JAMAIS par la réserve : aucune partie de
  // joueur n'y est copiée, et hors ligne le jeu sait qu'il est hors ligne (pas de vieille copie).
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        // En ligne : on met la copie à jour (clone = une 2e lecture de la réponse)
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        // Hors ligne : la copie (ignoreSearch : "index.html?debug" retrouve "index.html")
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // Page demandée sans copie exacte : on sert le jeu
        if (request.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      }),
  );
});
