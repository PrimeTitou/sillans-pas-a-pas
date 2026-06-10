/* =========================================================
   Sillans pas à pas — Logique principale (Vanilla JS)
   ========================================================= */

/* ---------- 0. Service Worker (cache hors-ligne) ---------- */

// Enregistre le service worker qui met l'app + les médias en cache.
// Permet un fonctionnement complet sans connexion sur le site.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((err) => {
      console.warn('Service worker non enregistré :', err);
    });
  });
}

/* ---------- 1. Écran de chargement ---------- */

// Durée d'affichage du loading (en ms) avant de basculer sur l'app.
// Laisse le temps d'apprécier la mascotte et de précharger les ressources.
const DUREE_LOADING = 4000;

const ecranChargement = document.getElementById('loading-screen');
const app = document.getElementById('app');

/**
 * Masque l'écran de chargement et révèle l'UI principale
 * avec l'animation d'entrée (scale + fondu).
 * Note : on ne détruit pas l'écran, il est réutilisé plus tard
 * (ex. accès direct « Je veux juste voir l'appli »).
 */
function terminerChargement() {
  // Fondu de sortie du loading
  ecranChargement.classList.add('is-hidden');

  // Affiche l'app et déclenche son animation d'apparition
  app.hidden = false;
  app.classList.add('visible');
}

/**
 * Réaffiche l'écran de chargement (gif + message), patiente,
 * puis exécute l'action de suite. Réutilisé pour l'accès direct.
 * @param {number} duree - durée d'affichage en ms
 * @param {Function} suite - fonction appelée à la fin
 */
function rejouerChargement(duree, suite) {
  ecranChargement.classList.remove('is-hidden');
  setTimeout(() => {
    ecranChargement.classList.add('is-hidden');
    suite();
  }, duree);
}

/** Sauvegarde l'écran actif pour le restaurer après rechargement. */
function sauvegarderEcran(nom) {
  sessionStorage.setItem('ecran-actif', nom);
}

/** Restaure le dernier écran visité après le loading. */
function restaurerEcran() {
  const ecran = sessionStorage.getItem('ecran-actif');
  if (!ecran) return; // première visite → on laisse la first-page

  // On a déjà passé la first-page : on la masque
  firstPage.hidden = true;
  ecranDl.hidden = true;

  if (ecran === 'carte') {
    allerVersCarte();
  } else {
    // accueil / quiz (le quiz en cours n'a pas de sens à reprendre) → page principale
    main.hidden = false;
    window.scrollTo(0, 0);
  }
}

// Lance la transition une fois la page entièrement chargée,
// avec un délai minimum pour ne pas couper l'animation trop vite.
window.addEventListener('load', () => {
  setTimeout(() => {
    terminerChargement();
    restaurerEcran();
  }, DUREE_LOADING);
});


/* ---------- 2. Première page : téléchargement hors-ligne ---------- */

// Clé de stockage : indique si le contenu a déjà été mis en cache
const CLE_CONTENU_PRET = 'silan-contenu-pret';
// Version des données — incrémenter à chaque modification du JSON
const VERSION_DONNEES = '44';
const CLE_VERSION = 'silan-version';

// Si la version stockée est différente, on vide le cache pour forcer le rechargement
if (localStorage.getItem(CLE_VERSION) !== VERSION_DONNEES) {
  localStorage.removeItem('silan-contenu');
  localStorage.removeItem(CLE_CONTENU_PRET);
  localStorage.setItem(CLE_VERSION, VERSION_DONNEES);
}

// Chemin du JSON de contenu à précharger
const FICHIER_CONTENU = 'data/points-interet.json';

const firstPage     = document.getElementById('first-page');
const ecranDl       = document.getElementById('ecran-dl');
const btnTelecharger = document.getElementById('btn-telecharger');
const lienSansDl    = document.getElementById('lien-sans-dl');

// Éléments de la barre de progression
const anneauProgress = document.querySelector('.dl-anneau-progress');
const labelPourcent  = document.getElementById('dl-pourcent');

// Périmètre du cercle de progression (doit correspondre au CSS : 2 × π × 52)
const PERIMETRE = 326.7;

/**
 * Met à jour visuellement le cercle de progression.
 * @param {number} pct - pourcentage (0 → 100)
 */
function majProgression(pct) {
  const valeur = Math.round(pct);
  labelPourcent.textContent = valeur + '%';
  // On réduit le décalage du tracé proportionnellement au pourcentage
  anneauProgress.style.strokeDashoffset = PERIMETRE * (1 - pct / 100);
}

/**
 * Précharge réellement le contenu de l'app (JSON) et le met en cache.
 * On le stocke dans le LocalStorage pour un accès hors-ligne ultérieur.
 */
/**
 * Convertit lat/lng en coordonnées de tuile (x, y) pour un zoom donné
 * (projection Web Mercator, standard des cartes en tuiles).
 */
function latLngVersTuile(lat, lng, z) {
  const n = Math.pow(2, z);
  const x = Math.floor((lng + 180) / 360 * n);
  const latRad = lat * Math.PI / 180;
  const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
  return { x, y };
}

/**
 * Génère les URLs des tuiles de carte (satellite Esri + labels CartoDB)
 * couvrant les environs de Sillans-la-Cascade, aux zooms 14 → 17.
 * Ces tuiles seront mises en cache pour un affichage hors-ligne.
 * (On s'arrête au zoom 17 : suffisant pour se repérer, et raisonnable en poids.)
 */
function urlsTuilesSillans() {
  // Bounding box autour du circuit (un peu large pour couvrir les déplacements)
  const NORD = 43.575, SUD = 43.555, OUEST = 6.170, EST = 6.195;
  const urls = [];

  for (let z = 14; z <= 17; z++) {
    const coinNO = latLngVersTuile(NORD, OUEST, z);
    const coinSE = latLngVersTuile(SUD, EST, z);
    for (let x = coinNO.x; x <= coinSE.x; x++) {
      for (let y = coinNO.y; y <= coinSE.y; y++) {
        // Tuile satellite Esri
        urls.push(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`);
        // Tuile labels CartoDB (sous-domaine fixe 'a' pour stabilité du cache)
        urls.push(`https://a.basemaps.cartocdn.com/rastertiles/voyager_only_labels/${z}/${x}/${y}.png`);
      }
    }
  }
  return urls;
}

async function prechargerContenu() {
  try {
    const reponse = await fetch(FICHIER_CONTENU);
    const donnees = await reponse.json();
    // Mise en cache locale du JSON → accessible même sans connexion
    localStorage.setItem('silan-contenu', JSON.stringify(donnees));
    localStorage.setItem(CLE_CONTENU_PRET, 'true');
    localStorage.setItem(CLE_VERSION, VERSION_DONNEES);

    // Médias POI (photos + audios) + tuiles de la carte autour de Sillans
    const medias = [];
    donnees.poi.forEach((p) => {
      if (p.media)  medias.push(p.media);
      if (p.audio)  medias.push(p.audio);
    });
    const aMettreEnCache = medias.concat(urlsTuilesSillans());

    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'PRECACHE_MEDIAS', urls: aMettreEnCache });
    } else if (navigator.serviceWorker) {
      // Le SW n'est pas encore actif : on attend qu'il le soit
      const reg = await navigator.serviceWorker.ready;
      if (reg.active) reg.active.postMessage({ type: 'PRECACHE_MEDIAS', urls: aMettreEnCache });
    }
  } catch (erreur) {
    // En cas d'échec réseau, on continue quand même (l'app reste utilisable)
    console.warn('Préchargement du contenu impossible :', erreur);
  }
}

/**
 * Affiche l'écran de progression et anime le téléchargement.
 * La progression est simulée visuellement, mais le contenu est
 * réellement préchargé en arrière-plan (fetch + cache).
 */
function lancerTelechargement() {
  // Bascule vers l'écran de progression
  firstPage.hidden = true;
  ecranDl.hidden = false;

  // Lance le vrai préchargement en arrière-plan
  prechargerContenu();

  // Anime la progression de 0 à 100 %
  let pct = 0;
  majProgression(0);

  const intervalle = setInterval(() => {
    // Progression par paliers irréguliers (plus naturel)
    pct += Math.random() * 12 + 4;

    if (pct >= 100) {
      pct = 100;
      majProgression(100);
      clearInterval(intervalle);
      // Petite pause sur 100 % avant de passer à la suite
      setTimeout(allerVersApp, 600);
    } else {
      majProgression(pct);
    }
  }, 250);
}

const main = document.getElementById('main');

/**
 * Passe à l'application principale : affiche la page Main (accueil).
 */
function allerVersApp() {
  ecranDl.hidden = true;
  main.hidden = false;
  sauvegarderEcran('main'); // mémorise qu'on a passé la first-page
  // On remonte en haut de la page Main (au cas où on aurait scrollé avant)
  window.scrollTo(0, 0);
}

// Clic sur « Télécharger le contenu »
btnTelecharger.addEventListener('click', lancerTelechargement);

// Durée du chargement avant l'accès direct (en ms)
const DUREE_ACCES_DIRECT = 2500;

// Clic sur « Je veux juste voir l'appli » → on rejoue le loading screen du début
lienSansDl.addEventListener('click', (evenement) => {
  evenement.preventDefault();
  firstPage.hidden = true;
  // Réaffiche l'écran de chargement (gif piou) puis ouvre la page principale
  rejouerChargement(DUREE_ACCES_DIRECT, allerVersApp);
});


/* ---------- 3. Page principale : FAQ + bouton COMMENCER ---------- */

// FAQ : accordéon — chaque question s'ouvre/se ferme au clic
document.querySelectorAll('.faq-question').forEach((question) => {
  question.addEventListener('click', () => {
    question.closest('.faq-item').classList.toggle('ouvert');
  });
});

// Boutons « COMMENCER » → ouvrent la carte de la visite guidée
document.querySelectorAll('[data-action="commencer"]').forEach((btn) => {
  btn.addEventListener('click', allerVersCarte);
});


/* ---------- 4. Carte interactive (Leaflet) ---------- */

const carteEcran = document.getElementById('carte-ecran');

// Coordonnées et zoom du circuit de Sillans (source : storymap du Var)
const SILLANS_CENTRE = [43.5656, 6.1819];
const SILLANS_ZOOM = 16;

// Instance Leaflet (créée une seule fois, au premier affichage de la carte)
let carte = null;

// Données POI complètes (pour la navigation « prochain point »)
let donneesPoi = null;

// Registre des marqueurs Leaflet, indexés par id de POI (pour le surlignage)
let marqueursPoi = {};

// Numéro du point le plus avancé déjà ouvert (0 = aucun → bouton « Commencer »)
let dernierPointAtteint = 0;

/**
 * Crée une icône Leaflet personnalisée : cercle avec numéro blanc.
 * @param {number} numero - numéro du point d'intérêt
 * @param {boolean} visite - true si le point a déjà été visité
 * @param {boolean} actif - true si c'est le point actuellement sélectionné
 */
function creerIconePOI(numero, visite, actif) {
  // Le point actif ressort : turquoise vif + plus grand
  const couleur = actif ? '#3bbfb0' : (visite ? '#6a8070' : '#2d8a6e');
  const taille = actif ? 1.28 : 1; // facteur d'agrandissement
  const w = Math.round(36 * taille);
  const h = Math.round(42 * taille);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 36 42">
      <circle cx="18" cy="18" r="17" fill="${couleur}" stroke="#fff" stroke-width="2.5"/>
      <text x="18" y="23" text-anchor="middle" font-family="Figtree, sans-serif"
            font-size="14" font-weight="600" fill="#fff">${numero}</text>
      <polygon points="10,32 26,32 18,42" fill="${couleur}"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: actif ? 'marqueur-actif' : '',
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
    popupAnchor: [0, -h - 2],
  });
}

/**
 * Ajoute tous les points d'intérêt sur la carte.
 * Charge depuis le localStorage si disponible, sinon depuis le JSON.
 */
async function ajouterPOI() {
  let donnees;

  // Priorité au cache local (hors-ligne)
  const cache = localStorage.getItem('silan-contenu');
  if (cache) {
    donnees = JSON.parse(cache);
  } else {
    try {
      const reponse = await fetch(FICHIER_CONTENU);
      donnees = await reponse.json();
    } catch {
      return; // Pas de connexion et pas de cache : on affiche la carte vide
    }
  }

  donneesPoi = donnees; // conservé pour la navigation « prochain point »

  // Tracer le chemin entre les points dans l'ordre numérique
  // Des waypoints intermédiaires sont insérés pour adoucir les virages serrés
  const WAYPOINTS = {
    // Entre point 7 (Bresque) et point 8 (Grande rue) :
    // monter tout droit vers le nord, puis virer à gauche vers le 8
    '7-8': [
      [43.5670, 6.1826],
      [43.5677, 6.1818],
      [43.5684, 6.1810],
      [43.5679, 6.1804],
    ],
  };

  const poisOrdres = [...donnees.poi].sort((a, b) => a.numero - b.numero);
  const coordsChemin = [];
  poisOrdres.forEach((poi, i) => {
    coordsChemin.push(poi.coordonnees);
    if (i < poisOrdres.length - 1) {
      const cle = `${poi.numero}-${poisOrdres[i + 1].numero}`;
      if (WAYPOINTS[cle]) coordsChemin.push(...WAYPOINTS[cle]);
    }
  });

  L.polyline(coordsChemin, {
    color: '#3bbfb0',
    weight: 3,
    opacity: 0.7,
    dashArray: '8 6',
    lineJoin: 'round',
    smoothFactor: 2,
  }).addTo(carte);

  marqueursPoi = {}; // réinitialise le registre des marqueurs

  donnees.poi.forEach((poi) => {
    const icone = creerIconePOI(poi.numero, poi.visite, false);
    const marqueur = L.marker(poi.coordonnees, { icon: icone }).addTo(carte);
    marqueursPoi[poi.id] = { marqueur, poi }; // mémorisé pour le surlignage

    // 1er clic → mini carte ; si mini déjà ouverte sur ce POI → sheet complète
    marqueur.on('click', () => {
      if (!poiSheet.hidden) return;           // sheet déjà ouverte → rien
      if (ignorerProchainClicMarqueur) return; // clic vient de la mini card → rien
      if (!poiMini.hidden && poiMiniActif === poi.id) {
        fermerPoiMini();
        ouvrirPoiSheet(poi);
      } else {
        ouvrirPoiMini(poi);
      }
    });
  });

  // Précharge les photos des POI en arrière-plan → affichage instantané au clic
  precharlerImages(donnees.poi);
}

/** Charge discrètement toutes les photos POI en mémoire (cache navigateur). */
function precharlerImages(pois) {
  pois.forEach((p) => {
    if (p.media) {
      const img = new Image();
      img.src = p.media;
    }
  });
}

/**
 * Surligne le marqueur du POI actif (turquoise + agrandi) et remet
 * tous les autres dans leur état normal.
 * @param {string|null} idActif - id du POI à surligner, ou null pour tout réinitialiser
 */
function surlignerMarqueur(idActif) {
  Object.values(marqueursPoi).forEach(({ marqueur, poi }) => {
    const actif = poi.id === idActif;
    marqueur.setIcon(creerIconePOI(poi.numero, poi.visite, actif));
    if (actif) marqueur.setZIndexOffset(500); else marqueur.setZIndexOffset(0);
  });
}

/**
 * Initialise la carte Leaflet centrée sur Sillans-la-Cascade.
 */
function initCarte() {
  carte = L.map('carte', {
    center: SILLANS_CENTRE,
    zoom: SILLANS_ZOOM,
    zoomControl: false,        // contrôle de zoom déplacé (voir ci-dessous)
    attributionControl: false,
  });

  // Attribution discrète en haut à gauche (sous le header)
  L.control.attribution({ position: 'topleft', prefix: false })
    .addAttribution('© Esri · © CARTO')
    .addTo(carte);

  // Fond : imagerie satellite Esri (comme la storymap du Var)
  // crossOrigin → requêtes CORS alignées sur celles mises en cache (hors-ligne OK)
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    crossOrigin: true,
    attribution: 'Imagerie &copy; Esri, Maxar, Earthstar Geographics',
  }).addTo(carte);

  // Couche de labels par-dessus : noms de routes et de lieux pour se repérer.
  // Sous-domaine fixe 'a' + pas de {r} retina → URLs identiques à celles
  // mises en cache, pour que les labels s'affichent hors-ligne.
  L.tileLayer('https://a.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}.png', {
    maxZoom: 19,
    crossOrigin: true,
    attribution: '&copy; CARTO',
  }).addTo(carte);

  // Pas de contrôle zoom Leaflet — on utilise nos propres boutons HTML

  // Empêche que le scroll/clic sur la mini et la sheet remonte à la carte
  L.DomEvent.disableScrollPropagation(poiMini);
  L.DomEvent.disableScrollPropagation(poiSheet);
  // Empêche Leaflet d'intercepter les clics sur le header (logo retour accueil)
  L.DomEvent.disableClickPropagation(document.querySelector('#carte-ecran .carte-header'));

  // Charge et place les points d'intérêt
  ajouterPOI();

  // Démarrer la géolocalisation
  demarrerGeolocalisation();
}

/**
 * Affiche l'écran de la carte et initialise Leaflet si besoin.
 * Affiche le tuto si c'est la première fois dans la session.
 */
function allerVersCarte() {
  main.hidden = true;
  carteEcran.hidden = false;
  sauvegarderEcran('carte');

  if (!carte) {
    initCarte();
  } else {
    carte.invalidateSize();
    carte.setView(SILLANS_CENTRE, SILLANS_ZOOM);
  }

  // Tuto : une seule fois par session
  if (!sessionStorage.getItem('tuto-vu')) {
    afficherTuto();
  }
}

/* ---------- Tuto d'introduction ---------- */

const tutoOverlay = document.getElementById('tuto-overlay');
const tutoSlides  = document.querySelectorAll('.tuto-slide');
const tutoDots    = document.querySelectorAll('.tuto-dot');
const tutoBtnSuivant = document.getElementById('tuto-btn-suivant');
const tutoBtnPasser  = document.getElementById('tuto-btn-passer');
let tutoIndex = 0;

function afficherTuto() {
  tutoIndex = 0;
  tutoOverlay.hidden = false;
  afficherSlide(0);

  // Zoomer sur le point 1 pour montrer le marqueur GPS déjà placé
  if (carte) carte.setView(COORDS_PT1, 18, { animate: false });
}

function afficherSlide(index) {
  tutoSlides.forEach((s, i) => { s.hidden = i !== index; });
  tutoDots.forEach((d, i) => {
    d.classList.toggle('tuto-dot--actif', i === index);
  });
  const derniere = index === tutoSlides.length - 1;
  tutoBtnSuivant.textContent = derniere ? 'Commencer !' : 'Suivant';
}

function fermerTuto() {
  sessionStorage.setItem('tuto-vu', '1');
  if (carte) carte.setView(SILLANS_CENTRE, SILLANS_ZOOM, { animate: true });
  tutoOverlay.style.animation = 'tuto-fondu-sortie 250ms ease forwards';
  tutoOverlay.addEventListener('animationend', () => {
    tutoOverlay.hidden = true;
    tutoOverlay.style.animation = '';
  }, { once: true });
}

tutoBtnSuivant.addEventListener('click', () => {
  if (tutoIndex < tutoSlides.length - 1) {
    tutoIndex++;
    afficherSlide(tutoIndex);
  } else {
    fermerTuto();
  }
});

tutoBtnPasser.addEventListener('click', fermerTuto);

tutoDots.forEach((dot) => {
  dot.addEventListener('click', () => {
    tutoIndex = parseInt(dot.dataset.dot);
    afficherSlide(tutoIndex);
  });
});

/* ---------- 5. Mini carte + Bottom sheet POI ---------- */

// Image placeholder tant que les vraies photos ne sont pas disponibles
const PHOTO_PLACEHOLDER = 'https://picsum.photos/seed/sillans/800/450';

const poiMini       = document.getElementById('poi-mini');
const poiMiniTitre  = document.getElementById('poi-mini-titre');
const poiMiniPhoto  = document.getElementById('poi-mini-photo');
let poiMiniActif    = null; // id du POI actuellement affiché dans la mini
let poiMiniData     = null; // objet POI complet (évite de relire le localStorage)

/** Ouvre la mini carte flottante (1er clic). */
function ouvrirPoiMini(poi) {
  poiMiniActif = poi.id;
  poiMiniData  = poi; // on garde l'objet complet pour éviter de relire le localStorage
  poiMiniTitre.textContent = `${poi.numero}. ${poi.nom}`;
  poiMiniPhoto.src = poi.media || PHOTO_PLACEHOLDER;
  poiMiniPhoto.alt = poi.nom;
  poiMini.hidden = false;
  surlignerMarqueur(poi.id); // le point ressort dès le 1er clic
}

/** Ferme la mini carte. */
function fermerPoiMini() {
  poiMini.hidden = true;
  poiMiniActif = null;
  poiMiniData  = null;
  // On ne réinitialise le surlignage que si aucune sheet n'est ouverte
  if (poiSheet.hidden) surlignerMarqueur(null);
}

// Flag pour ignorer le prochain clic sur le marqueur quand la mini ouvre la sheet
let ignorerProchainClicMarqueur = false;

// Clic sur la mini → ouvre la sheet complète
poiMini.addEventListener('click', (e) => {
  if (e.target.closest('.poi-mini-fermer')) return;
  ignorerProchainClicMarqueur = true;
  setTimeout(() => { ignorerProchainClicMarqueur = false; }, 300);
  const poiData = poiMiniData; // déjà en mémoire, pas besoin du localStorage
  fermerPoiMini();
  if (poiData) ouvrirPoiSheet(poiData);
});

// Bouton × de la mini
document.querySelector('.poi-mini-fermer').addEventListener('click', (e) => {
  e.stopPropagation();
  fermerPoiMini();
});

const poiSheet         = document.getElementById('poi-sheet');
const poiSheetTitre    = document.getElementById('poi-sheet-titre');
const poiSheetPhoto    = document.getElementById('poi-sheet-photo');

const poiAudioBtn      = document.getElementById('poi-audio-btn');
const poiAudioLabel    = document.getElementById('poi-audio-label');
const poiAudioBarre        = document.getElementById('poi-audio-barre');
const poiAudioBarreRemplie = document.getElementById('poi-audio-barre-remplie');
const poiAudioBarreTete    = document.getElementById('poi-audio-barre-tete');
const poiAudioActuel   = document.getElementById('poi-audio-actuel');
const poiAudioTotal    = document.getElementById('poi-audio-total');
const poiTranscriptionBtn  = document.getElementById('poi-transcription-btn');
const poiTranscription     = document.getElementById('poi-transcription');
const poiTranscriptionTexte = document.getElementById('poi-transcription-texte');
const poiPiouTexte     = document.getElementById('poi-piou-texte');

let audioEnCours = null; // instance Audio active

// POI actuellement affiché dans la sheet (pour le bouton "prochain point")
let poiSheetActuel = null;

/** Met l'icône du bouton audio en mode "play" (pause affichée si lecture). */
function majIconeAudio(enLecture) {
  poiAudioBtn.querySelector('.ico-play').style.display  = enLecture ? 'none' : '';
  poiAudioBtn.querySelector('.ico-pause').style.display = enLecture ? '' : 'none';
}

/** Formate un nombre de secondes en m:ss. */
function formaterTemps(s) {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

/** Met à jour visuellement la barre de progression. */
function majBarreAudio() {
  if (!audioEnCours || !audioEnCours.duration) return;
  const ratio = audioEnCours.currentTime / audioEnCours.duration;
  // La zone remplie va de 0 à (largeur - 16px de marges) ; on raisonne en calc()
  poiAudioBarreRemplie.style.width = `calc((100% - 16px) * ${ratio})`;
  poiAudioBarreTete.style.left = `calc(8px + (100% - 16px) * ${ratio})`;
  poiAudioActuel.textContent = formaterTemps(audioEnCours.currentTime);
}

/**
 * Ouvre la bottom sheet pour un POI donné.
 * @param {Object} poi - objet POI du JSON
 */
function ouvrirPoiSheet(poi) {
  poiSheetActuel = poi;
  surlignerMarqueur(poi.id); // le point sélectionné ressort sur la carte

  // Mémorise le point le plus avancé atteint (pour le bouton « Continuer »)
  if (poi.numero > dernierPointAtteint) {
    dernierPointAtteint = poi.numero;
    majBoutonCommencer();
  }

  // Stopper l'audio précédent si besoin
  if (audioEnCours) {
    audioEnCours.pause();
    audioEnCours = null;
  }
  majIconeAudio(false);

  // Réinitialiser la barre
  poiAudioBarreRemplie.style.width = '0%';
  poiAudioBarreTete.style.left = '8px';
  poiAudioActuel.textContent = '0:00';
  poiAudioTotal.textContent = '0:00';

  // Remplir le contenu
  poiSheetTitre.textContent = `${poi.numero}. ${poi.nom}`;
  poiSheetPhoto.src = poi.media || PHOTO_PLACEHOLDER;
  poiSheetPhoto.alt = poi.nom;
  poiAudioLabel.textContent = `Audio ${poi.numero}`;

  // Charger le fichier audio du POI (livre audio)
  if (poi.audio) {
    audioEnCours = new Audio(poi.audio);
    poiAudioBtn.disabled = false;
    audioEnCours.addEventListener('loadedmetadata', () => {
      poiAudioTotal.textContent = formaterTemps(audioEnCours.duration);
    });
    audioEnCours.addEventListener('timeupdate', majBarreAudio);
    audioEnCours.addEventListener('ended', () => {
      majIconeAudio(false);
      poiAudioBarreRemplie.style.width = '0%';
      poiAudioBarreTete.style.left = '8px';
      poiAudioActuel.textContent = '0:00';
    });
  } else {
    poiAudioBtn.disabled = true; // pas d'audio pour ce point
  }

  // Transcription = texte exact de l'audio (sinon fallback description + anecdote)
  const transcription = poi.transcription
    || [poi.description, poi.anecdote].filter(Boolean).join('\n\n');
  poiTranscriptionTexte.textContent = transcription;
  poiTranscription.hidden = true;
  poiTranscriptionBtn.textContent = 'Afficher la transcription';

  // Conseil de Piou : message propre à chaque point (sinon anecdote, sinon générique)
  poiPiouTexte.textContent = poi.conseil
    || poi.anecdote
    || 'Observe bien ton environnement et respecte la nature autour de toi.';

  // Bouton d'action : "Prochain point" sauf au dernier POI → "Testez vos connaissances"
  const estDernier = poiSuivant(poi) === null;
  document.getElementById('poi-btn-action-texte').textContent =
    estDernier ? 'Testez vos connaissances' : 'Prochain point';

  // Afficher la sheet (en nettoyant tout résidu d'animation/swipe précédent)
  const panneau = document.querySelector('.poi-sheet-panneau');
  panneau.classList.remove('slide-down');
  panneau.style.transform = '';
  poiSheet.hidden = false;
  panneau.scrollTop = 0;
}

/** Renvoie le POI de numéro suivant, ou null si c'est le dernier. */
function poiSuivant(poi) {
  if (!donneesPoi) return null;
  return donneesPoi.poi.find(p => p.numero === poi.numero + 1) || null;
}

/** Ferme la bottom sheet avec animation slide-down. */
function fermerPoiSheet() {
  if (audioEnCours) {
    audioEnCours.pause();
    audioEnCours = null;
  }
  majIconeAudio(false);
  surlignerMarqueur(null);  // remet tous les marqueurs en état normal
  poiSheetActuel = null;
  const panneau = document.querySelector('.poi-sheet-panneau');
  panneau.classList.add('slide-down');
  panneau.addEventListener('animationend', () => {
    poiSheet.hidden = true;
    panneau.classList.remove('slide-down');
  }, { once: true });
}

// Fermer via le bouton ×
document.querySelector('.poi-sheet-fermer').addEventListener('click', fermerPoiSheet);
// Fermer via l'overlay
document.querySelector('.poi-sheet-overlay').addEventListener('click', fermerPoiSheet);

// ---- Swipe sur la bottom sheet ----
// Vertical (bas) → fermer ; horizontal (gauche) → point d'intérêt suivant
(function() {
  const panneau = document.querySelector('.poi-sheet-panneau');
  let startX = 0, startY = 0, currentX = 0, currentY = 0;
  let isDragging = false;
  let direction = null; // 'v' (vertical) ou 'h' (horizontal), figé après le 1er mouvement

  panneau.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    currentX = startX;
    currentY = startY;
    isDragging = true;
    direction = null;
    panneau.style.transition = 'none';
  }, { passive: true });

  panneau.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    currentX = e.touches[0].clientX;
    currentY = e.touches[0].clientY;
    const dx = currentX - startX;
    const dy = currentY - startY;

    // Détermine la direction dominante au premier mouvement significatif
    if (!direction && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      direction = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    }

    if (direction === 'v') {
      // Glissement vers le bas seulement si on est en haut du scroll
      if (panneau.scrollTop > 0) { isDragging = false; return; }
      if (dy > 0) panneau.style.transform = `translateY(${dy}px)`;
    } else if (direction === 'h') {
      // Glissement horizontal (retour visuel léger)
      panneau.style.transform = `translateX(${dx}px)`;
    }
  }, { passive: true });

  panneau.addEventListener('touchend', () => {
    if (!isDragging) return;
    isDragging = false;
    panneau.style.transition = '';
    const dx = currentX - startX;
    const dy = currentY - startY;
    panneau.style.transform = '';

    if (direction === 'v' && dy > 80) {
      fermerPoiSheet();
    } else if (direction === 'h' && dx < -70) {
      // Swipe vers la gauche → point suivant (ou quiz si dernier)
      const suivant = poiSheetActuel ? poiSuivant(poiSheetActuel) : null;
      if (suivant) {
        if (carte) carte.setView(suivant.coordonnees, carte.getZoom(), { animate: true });
        ouvrirPoiSheet(suivant);
      }
    }
  });
})();

// Bouton play/pause audio
poiAudioBtn.addEventListener('click', () => {
  if (!audioEnCours) return; // pas encore de fichier audio
  if (audioEnCours.paused) {
    audioEnCours.play();
    majIconeAudio(true);
  } else {
    audioEnCours.pause();
    majIconeAudio(false);
  }
});

// ---- Scrub de la barre de progression (clic + glisser au doigt) ----
(function() {
  let drag = false;

  // Calcule la position 0→1 d'un événement par rapport à la zone utile (hors marges 8px)
  function positionDepuisEvent(e) {
    const rect = poiAudioBarre.getBoundingClientRect();
    const marge = 8;
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left - marge;
    const utile = rect.width - marge * 2;
    return Math.min(1, Math.max(0, x / utile));
  }

  function appliquer(e) {
    if (!audioEnCours || !audioEnCours.duration) return;
    const ratio = positionDepuisEvent(e);
    audioEnCours.currentTime = ratio * audioEnCours.duration;
    majBarreAudio();
  }

  // Souris
  poiAudioBarre.addEventListener('mousedown', (e) => { drag = true; appliquer(e); });
  window.addEventListener('mousemove', (e) => { if (drag) appliquer(e); });
  window.addEventListener('mouseup', () => { drag = false; });

  // Tactile
  poiAudioBarre.addEventListener('touchstart', (e) => { drag = true; appliquer(e); }, { passive: true });
  poiAudioBarre.addEventListener('touchmove', (e) => { if (drag) appliquer(e); }, { passive: true });
  poiAudioBarre.addEventListener('touchend', () => { drag = false; });
})();

// Bouton d'action : « Prochain point » ou « Testez vos connaissances » au dernier
document.getElementById('poi-btn-action').addEventListener('click', () => {
  const suivant = poiSheetActuel ? poiSuivant(poiSheetActuel) : null;
  if (suivant) {
    // Recentre la carte et remplace directement le contenu de la sheet
    // (pas de fermeture/réouverture animée pour éviter tout conflit de timing)
    if (carte) carte.setView(suivant.coordonnees, carte.getZoom(), { animate: true });
    ouvrirPoiSheet(suivant);
    document.querySelector('.poi-sheet-panneau').scrollTop = 0;
  } else {
    // Dernier point → quiz
    fermerPoiSheet();
    ouvrirQuiz();
  }
});

// Afficher / masquer la transcription
poiTranscriptionBtn.addEventListener('click', () => {
  const ouvert = !poiTranscription.hidden;
  poiTranscription.hidden = ouvert;
  poiTranscriptionBtn.textContent = ouvert ? 'Afficher la transcription' : 'Masquer la transcription';
});

// Boutons zoom custom
document.getElementById('btn-zoom-in').addEventListener('click', () => {
  if (carte) carte.zoomIn();
});
document.getElementById('btn-zoom-out').addEventListener('click', () => {
  if (carte) carte.zoomOut();
});

// ---- Géolocalisation ----

/* INTERRUPTEUR :
   true  → vraie position GPS du visiteur (usage réel sur le terrain)
   false → point fixe sur le point 1 (pratique pour les présentations hors site) */
const GEOLOCALISATION_ACTIVE = true;

const COORDS_PT1 = [43.5669, 6.1803];

let positionGPS  = COORDS_PT1; // dernière position connue (pour le bouton recentrer)
let marqueurGPS  = null;       // marqueur du point bleu

/** Crée l'icône du point GPS (cercle turquoise pulsant). */
function creerIconeGPS() {
  return L.divIcon({
    html: `<div class="gps-point"><div class="gps-pulse"></div></div>`,
    className: '',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

/** Place ou déplace le marqueur de position. */
function placerMarqueurGPS(coords) {
  positionGPS = coords;
  if (!marqueurGPS) {
    marqueurGPS = L.marker(coords, { icon: creerIconeGPS(), zIndexOffset: 1000 }).addTo(carte);
  } else {
    marqueurGPS.setLatLng(coords);
  }
  document.getElementById('btn-recentrer').classList.add('gps-actif');
}

/** Démarre le suivi de position : GPS réel si activé, sinon point fixe sur le point 1. */
function demarrerGeolocalisation() {
  // Point de départ : toujours le point 1 (visible immédiatement)
  placerMarqueurGPS(COORDS_PT1);

  if (!GEOLOCALISATION_ACTIVE || !('geolocation' in navigator)) return;

  // Suit la vraie position du visiteur et déplace le point bleu en temps réel
  navigator.geolocation.watchPosition(
    (pos) => {
      placerMarqueurGPS([pos.coords.latitude, pos.coords.longitude]);
    },
    () => { /* permission refusée ou erreur : on garde le point 1 */ },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
  );
}

// Bouton recentrer : centre sur la position connue (réelle ou point 1)
document.getElementById('btn-recentrer').addEventListener('click', () => {
  if (!carte) return;
  carte.setView(positionGPS, SILLANS_ZOOM, { animate: true });
});

/** Met à jour le libellé du bouton : « Commencer » au départ, « Continuer » ensuite. */
function majBoutonCommencer() {
  const span = document.querySelector('#btn-commencer-parcours .btn-commencer-texte');
  if (span) span.textContent = dernierPointAtteint >= 1 ? 'Continuer' : 'Commencer';
}

// Bouton « Commencer / Continuer » : ouvre le point 1, ou le dernier point atteint
document.getElementById('btn-commencer-parcours').addEventListener('click', () => {
  if (!donneesPoi) return;
  const numCible = dernierPointAtteint >= 1 ? dernierPointAtteint : 1;
  const cible = donneesPoi.poi.find(p => p.numero === numCible);
  if (!cible) return;
  if (carte) carte.setView(cible.coordonnees, carte.getZoom(), { animate: true });
  ouvrirPoiSheet(cible);
});

// Logo empreinte (header carte) → retour à l'écran d'accueil
document.querySelector('#carte-ecran .carte-header-empreinte').addEventListener('click', () => {
  sauvegarderEcran('main');
  carteEcran.hidden = true;
  main.hidden = false;
  window.scrollTo(0, 0);
});

// ---- Helpers de transition d'écrans ----

/**
 * Slide Accueil → Quiz : l'écran principal sort à gauche,
 * le quiz entre par la droite.
 */
function allerAuQuiz(depuisMain) {
  if (depuisMain) {
    main.classList.add('slide-sortir');
    main.addEventListener('animationend', () => {
      main.classList.remove('slide-sortir');
      main.hidden = true;
    }, { once: true });
  } else {
    main.hidden = true;
  }
  quizEcran.hidden = false;
  quizEcran.classList.add('slide-entrer');
  quizEcran.addEventListener('animationend', () => {
    quizEcran.classList.remove('slide-entrer');
  }, { once: true });
}

/**
 * Slide Quiz → Accueil : le quiz sort à droite,
 * l'accueil entre par la gauche.
 */
function retourAuMain() {
  sauvegarderEcran('main');
  quizEcran.classList.add('slide-sortir');
  quizEcran.addEventListener('animationend', () => {
    quizEcran.classList.remove('slide-sortir');
    quizEcran.hidden = true;
  }, { once: true });
  main.hidden = false;
  main.classList.add('slide-entrer');
  main.addEventListener('animationend', () => {
    main.classList.remove('slide-entrer');
    window.scrollTo(0, 0);
  }, { once: true });
}

// Barre de navigation basse carte : retour à l'accueil / carte / quiz
document.querySelectorAll('.bottom-nav .nav-item').forEach((item) => {
  item.addEventListener('click', () => {
    const vue = item.dataset.vue;
    if (vue === 'accueil') {
      carteEcran.hidden = true;
      main.hidden = false;
      window.scrollTo(0, 0);
    } else if (vue === 'checklist') {
      ouvrirQuiz(false);
    }
  });
});


/* ---------- 6. Quiz ---------- */

const quizEcran   = document.getElementById('quiz-ecran');
const quizIntro   = document.getElementById('quiz-intro');
const quizQuestion = document.getElementById('quiz-question');
const quizResult  = document.getElementById('quiz-result');

let quizDonnees   = null; // questions chargées depuis quiz.json
let quizIndex     = 0;    // question actuelle (0-based)
let quizScore     = 0;
let quizChoixFait = -1;   // index du choix sélectionné
let quizReponses  = [];   // réponses données par le joueur (index ou -1 si timeout)
let quizTimerInterval = null;
let quizTempsRestant  = 30; // secondes par question

const PERIMETRE_TIMER = 276.5; // 2 × π × 44

/**
 * Charge le JSON du quiz et ouvre l'écran intro.
 * @param {boolean} avecSlide - true si on vient de l'accueil (slide), false si depuis la carte ou le POI sheet
 */
/** Charge le JSON du quiz (une seule fois). */
async function chargerQuiz() {
  if (quizDonnees) return;
  try {
    const rep = await fetch('data/quiz.json');
    quizDonnees = await rep.json();
  } catch {
    quizDonnees = { questions: [] };
  }
}

async function ouvrirQuiz(avecSlide = false) {
  sauvegarderEcran('quiz');
  // Réinitialiser les sous-écrans
  quizIntro.hidden    = false;
  quizQuestion.hidden = true;
  quizResult.hidden   = true;

  // Transition selon l'origine
  if (avecSlide) {
    allerAuQuiz(true);
  } else {
    carteEcran.hidden = true;
    main.hidden = true;
    quizEcran.hidden = false;
  }

  // Charger les questions si pas encore fait
  await chargerQuiz();
}

/** Démarre le quiz (depuis l'intro ou en rejouant). */
async function demarrerQuiz() {
  // Si les questions ne sont pas encore chargées (réseau lent), on attend
  if (!quizDonnees || !quizDonnees.questions || quizDonnees.questions.length === 0) {
    await chargerQuiz();
    if (!quizDonnees.questions || quizDonnees.questions.length === 0) return;
  }
  quizIndex    = 0;
  quizScore    = 0;
  quizReponses = [];
  quizIntro.hidden    = true;
  quizResult.hidden   = true;
  quizQuestion.hidden = false;
  afficherQuestion();
}

/** Affiche la question courante. */
function afficherQuestion() {
  const q = quizDonnees.questions[quizIndex];
  quizChoixFait = -1;

  // Compteur
  document.getElementById('quiz-compteur').textContent =
    `Question ${quizIndex + 1}/${quizDonnees.questions.length}`;

  // Texte question
  document.getElementById('quiz-question-texte').textContent = q.question;

  // Choix
  document.querySelectorAll('.quiz-choix').forEach((btn, i) => {
    btn.textContent = `${i + 1}. ${q.choix[i]}`;
    btn.className = 'quiz-choix';
    btn.disabled = false;
  });

  // Bouton valider
  const btnValider = document.getElementById('quiz-btn-valider');
  btnValider.disabled = true;
  btnValider.textContent = 'Valider';

  // Timer
  lancerTimer();
}

/** Lance le timer circulaire. */
function lancerTimer() {
  clearInterval(quizTimerInterval);
  quizTempsRestant = 30;
  const arc = document.getElementById('quiz-timer-arc');
  arc.classList.remove('urgent');
  arc.style.strokeDashoffset = 0;

  quizTimerInterval = setInterval(() => {
    quizTempsRestant--;
    const pct = quizTempsRestant / 30;
    arc.style.strokeDashoffset = PERIMETRE_TIMER * (1 - pct);

    if (quizTempsRestant <= 8) arc.classList.add('urgent');

    if (quizTempsRestant <= 0) {
      clearInterval(quizTimerInterval);
      // Temps écoulé → passer à la suivante sans point
      validerQuestion(true);
    }
  }, 1000);
}

/** Valide la réponse et passe à la suivante sans donner de feedback. */
function validerQuestion(timeout = false) {
  clearInterval(quizTimerInterval);
  const q = quizDonnees.questions[quizIndex];

  // Stocker la réponse (-1 si timeout)
  const repDonnee = timeout ? -1 : quizChoixFait;
  quizReponses.push(repDonnee);

  if (repDonnee === q.bonne) quizScore++;

  // Désactiver les boutons brièvement avant de passer
  document.querySelectorAll('.quiz-choix').forEach(b => b.disabled = true);
  document.getElementById('quiz-btn-valider').disabled = true;

  // Passer à la suivante rapidement (pas de feedback)
  setTimeout(() => {
    quizIndex++;
    if (quizIndex < quizDonnees.questions.length) {
      afficherQuestion();
    } else {
      afficherResultat();
    }
  }, 400);
}

/** Affiche l'écran résultat avec le récap détaillé. */
function afficherResultat() {
  quizQuestion.hidden = true;
  quizResult.hidden   = false;

  const total = quizDonnees.questions.length;
  document.getElementById('quiz-score-valeur').textContent = `${quizScore}/${total}`;

  // Message selon le score
  const pct = quizScore / total;
  let msg = 'Bravo, Piou est fier de toi !';
  if (pct < 0.4) msg = 'Retente ta chance, tu vas y arriver !';
  else if (pct < 0.7) msg = 'Pas mal ! Tu progresses bien.';
  document.getElementById('quiz-result-message').textContent = msg;

  // Arc de score animé (même périmètre que le cercle de téléchargement : 2 × π × 52)
  const arc = document.getElementById('quiz-score-arc');
  arc.style.strokeDashoffset = PERIMETRE;
  setTimeout(() => {
    arc.style.strokeDashoffset = PERIMETRE * (1 - quizScore / total);
  }, 100);

  // Récap question par question
  const recap = document.getElementById('quiz-recap');
  recap.innerHTML = '';

  quizDonnees.questions.forEach((q, i) => {
    const repDonnee = quizReponses[i];
    const correct   = repDonnee === q.bonne;
    const timeout   = repDonnee === -1;

    const statut = timeout ? 'timeout' : correct ? 'correct' : 'incorrect';
    const icone  = timeout ? '⏱️' : correct ? '✅' : '❌';

    // Texte de la réponse donnée
    let ligneReponse = '';
    if (timeout) {
      ligneReponse = `<p class="quiz-recap-reponses">⏱️ Temps écoulé — <span class="quiz-recap-bonne">Bonne réponse : ${q.choix[q.bonne]}</span></p>`;
    } else if (correct) {
      ligneReponse = `<p class="quiz-recap-reponses"><span class="quiz-recap-bonne">✓ ${q.choix[q.bonne]}</span></p>`;
    } else {
      ligneReponse = `<p class="quiz-recap-reponses">
        <span class="quiz-recap-mauvaise">✗ ${q.choix[repDonnee]}</span><br>
        <span class="quiz-recap-bonne">✓ ${q.choix[q.bonne]}</span>
      </p>`;
    }

    const li = document.createElement('li');
    li.className = `quiz-recap-item ${statut}`;
    li.innerHTML = `
      <div class="quiz-recap-header">
        <span class="quiz-recap-icone">${icone}</span>
        <span class="quiz-recap-question">Q${i + 1}. ${q.question}</span>
      </div>
      ${ligneReponse}
      <p class="quiz-recap-explication">${q.explication}</p>`;
    recap.appendChild(li);
  });

  // Remonter en haut de la page résultat
  document.getElementById('quiz-result').scrollTop = 0;
  quizResult.parentElement.scrollTop = 0;
}

// Sélection d'un choix
function selectionnerChoix(btn) {
  if (btn.disabled) return;
  document.querySelectorAll('.quiz-choix').forEach(b => b.classList.remove('selectionne'));
  btn.classList.add('selectionne');
  quizChoixFait = parseInt(btn.dataset.idx);
  document.getElementById('quiz-btn-valider').disabled = false;
}

document.querySelectorAll('.quiz-choix').forEach((btn) => {
  btn.addEventListener('click', () => selectionnerChoix(btn));
  btn.addEventListener('touchend', (e) => { e.preventDefault(); selectionnerChoix(btn); });
});

// Valider — protégé contre le double déclenchement touch + click
let validationEnCours = false;
function declencherValidation() {
  if (validationEnCours || quizChoixFait === -1) return;
  validationEnCours = true;
  validerQuestion();
  // Délai court (anti double-tap), libéré bien avant l'affichage de la question suivante
  setTimeout(() => { validationEnCours = false; }, 350);
}
const btnValiderEl = document.getElementById('quiz-btn-valider');
btnValiderEl.addEventListener('click', declencherValidation);
btnValiderEl.addEventListener('touchend', (e) => { e.preventDefault(); declencherValidation(); });

// Commencer le quiz depuis l'intro
document.getElementById('quiz-btn-commencer').addEventListener('click', demarrerQuiz);

// Rejouer
document.getElementById('quiz-btn-rejouer').addEventListener('click', demarrerQuiz);

// Retour à la carte depuis le résultat
document.getElementById('quiz-btn-accueil').addEventListener('click', () => {
  clearInterval(quizTimerInterval);
  sauvegarderEcran('carte');
  quizEcran.hidden = true;
  carteEcran.hidden = false;
  if (carte) carte.invalidateSize();
});

// Nav du quiz
document.querySelectorAll('[data-quiz-vue]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const vue = btn.dataset.quizVue;
    if (vue === 'carte') {
      clearInterval(quizTimerInterval);
      quizEcran.hidden = true;
      carteEcran.hidden = false;
      if (carte) carte.invalidateSize();
    } else if (vue === 'accueil') {
      clearInterval(quizTimerInterval);
      retourAuMain();
    }
  });
});
