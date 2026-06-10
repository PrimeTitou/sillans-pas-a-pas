/* =========================================================
   Service Worker — Sillans pas à pas
   Met en cache l'app + les médias (photos, audios) pour un
   fonctionnement hors-ligne complet au cœur du vallon.
   ========================================================= */

// Incrémenter à chaque modification des fichiers mis en cache
const CACHE = 'sillans-v44';

// Ressources de base de l'app (toujours mises en cache à l'installation)
const FICHIERS_APP = [
  './',
  './index.html',
  './css/style.css',
  './js/script.js',
  './data/points-interet.json',
  './data/quiz.json',
];

// Installation : on précache la coquille de l'app
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FICHIERS_APP))
  );
  self.skipWaiting();
});

// Activation : on nettoie les anciens caches
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((cles) =>
      Promise.all(cles.filter((c) => c !== CACHE).map((c) => caches.delete(c)))
    )
  );
  self.clients.claim();
});

// Message « PRECACHE_MEDIAS » envoyé par le bouton Télécharger :
// on télécharge et stocke photos, audios ET tuiles de la carte.
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'PRECACHE_MEDIAS' && Array.isArray(e.data.urls)) {
    e.waitUntil(
      caches.open(CACHE).then((cache) =>
        // best-effort par URL : une tuile manquante ne bloque pas les autres.
        // Les tuiles (cross-origin) sont récupérées en CORS pour matcher Leaflet.
        Promise.all(
          e.data.urls.map((url) => {
            const estTuile = url.startsWith('http');
            const requete = estTuile
              ? new Request(url, { mode: 'cors', credentials: 'omit' })
              : url;
            return fetch(requete)
              .then((rep) => cache.put(url, rep))
              .catch(() => { /* ressource indisponible : on ignore */ });
          })
        )
      )
    );
  }
});

// Stratégie de réponse : cache d'abord, réseau en secours (offline-first)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreVary: true }).then((reponse) => {
      if (reponse) return reponse;
      return fetch(e.request).then((reseau) => {
        // On met en cache au passage (tuiles/médias visités sans téléchargement explicite)
        const copie = reseau.clone();
        caches.open(CACHE).then((cache) => cache.put(e.request, copie)).catch(() => {});
        return reseau;
      }).catch(() => reponse); // hors-ligne et pas en cache : on renvoie ce qu'on a
    })
  );
});
