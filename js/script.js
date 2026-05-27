/* =========================================================
   Sillans pas à pas — Logique principale (Vanilla JS)
   ========================================================= */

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

// Lance la transition une fois la page entièrement chargée,
// avec un délai minimum pour ne pas couper l'animation trop vite.
window.addEventListener('load', () => {
  setTimeout(terminerChargement, DUREE_LOADING);
});


/* ---------- 2. Première page : téléchargement hors-ligne ---------- */

// Clé de stockage : indique si le contenu a déjà été mis en cache
const CLE_CONTENU_PRET = 'silan-contenu-pret';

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
async function prechargerContenu() {
  try {
    const reponse = await fetch(FICHIER_CONTENU);
    const donnees = await reponse.json();
    // Mise en cache locale → accessible même sans connexion
    localStorage.setItem('silan-contenu', JSON.stringify(donnees));
    localStorage.setItem(CLE_CONTENU_PRET, 'true');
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

// FAQ : ouvre/ferme chaque question au clic (accordéon)
document.querySelectorAll('.faq-question').forEach((question) => {
  question.addEventListener('click', () => {
    const item = question.closest('.faq-item');
    item.classList.toggle('ouvert');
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

/**
 * Crée une icône Leaflet personnalisée : cercle vert avec numéro blanc.
 * @param {number} numero - numéro du point d'intérêt
 * @param {boolean} visite - true si le point a déjà été visité
 */
function creerIconePOI(numero, visite) {
  const couleur = visite ? '#6a8070' : '#2d8a6e';
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="42" viewBox="0 0 36 42">
      <circle cx="18" cy="18" r="17" fill="${couleur}" stroke="#fff" stroke-width="2.5"/>
      <text x="18" y="23" text-anchor="middle" font-family="Figtree, sans-serif"
            font-size="14" font-weight="600" fill="#fff">${numero}</text>
      <polygon points="10,32 26,32 18,42" fill="${couleur}"/>
    </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [36, 42],
    iconAnchor: [18, 42],
    popupAnchor: [0, -44],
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

  donnees.poi.forEach((poi) => {
    const icone = creerIconePOI(poi.numero, poi.visite);
    const marqueur = L.marker(poi.coordonnees, { icon: icone }).addTo(carte);

    // 1er clic → mini carte ; si mini déjà ouverte sur ce POI → sheet complète
    marqueur.on('click', () => {
      if (!poiMini.hidden && poiMiniActif === poi.id) {
        // Deuxième clic sur le même point → sheet complète
        fermerPoiMini();
        ouvrirPoiSheet(poi);
      } else {
        ouvrirPoiMini(poi);
      }
    });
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
    attributionControl: true,
  });

  // Fond : imagerie satellite Esri (comme la storymap du Var)
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Imagerie &copy; Esri, Maxar, Earthstar Geographics',
  }).addTo(carte);

  // Couche de labels par-dessus : noms de routes et de lieux pour se repérer
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    attribution: '&copy; CARTO',
  }).addTo(carte);

  // Pas de contrôle zoom Leaflet — on utilise nos propres boutons HTML

  // Charge et place les points d'intérêt
  ajouterPOI();
}

/**
 * Affiche l'écran de la carte et initialise Leaflet si besoin.
 */
function allerVersCarte() {
  main.hidden = true;
  carteEcran.hidden = false;

  if (!carte) {
    initCarte();
  } else {
    // Leaflet a besoin de recalculer sa taille si le conteneur était caché
    carte.invalidateSize();
    carte.setView(SILLANS_CENTRE, SILLANS_ZOOM);
  }
}

/* ---------- 5. Mini carte + Bottom sheet POI ---------- */

// Image placeholder tant que les vraies photos ne sont pas disponibles
const PHOTO_PLACEHOLDER = 'https://picsum.photos/seed/sillans/800/450';

const poiMini       = document.getElementById('poi-mini');
const poiMiniTitre  = document.getElementById('poi-mini-titre');
const poiMiniPhoto  = document.getElementById('poi-mini-photo');
let poiMiniActif    = null; // id du POI actuellement affiché dans la mini

/** Ouvre la mini carte flottante (1er clic). */
function ouvrirPoiMini(poi) {
  poiMiniActif = poi.id;
  poiMiniTitre.textContent = `${poi.numero}. ${poi.nom}`;
  poiMiniPhoto.src = poi.media || PHOTO_PLACEHOLDER;
  poiMiniPhoto.alt = poi.nom;
  poiMini.hidden = false;
}

/** Ferme la mini carte. */
function fermerPoiMini() {
  poiMini.hidden = true;
  poiMiniActif = null;
}

// Clic sur la mini → ouvre la sheet complète
poiMini.addEventListener('click', (e) => {
  // Ignorer le clic si c'est le bouton fermer (géré séparément)
  if (e.target.closest('.poi-mini-fermer')) return;
  const poi = poiMiniActif;
  fermerPoiMini();
  // Retrouver les données du POI depuis le localStorage
  const cache = localStorage.getItem('silan-contenu');
  if (!cache) return;
  const donnees = JSON.parse(cache);
  const poiData = donnees.poi.find(p => p.id === poi);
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
const poiAudioOndes    = document.querySelector('.poi-audio-ondes');
const poiTranscriptionBtn  = document.getElementById('poi-transcription-btn');
const poiTranscription     = document.getElementById('poi-transcription');
const poiTranscriptionTexte = document.getElementById('poi-transcription-texte');
const poiPiouTexte     = document.getElementById('poi-piou-texte');

let audioEnCours = null; // instance Audio active

/**
 * Ouvre la bottom sheet pour un POI donné.
 * @param {Object} poi - objet POI du JSON
 */
function ouvrirPoiSheet(poi) {
  // Stopper l'audio précédent si besoin
  if (audioEnCours) {
    audioEnCours.pause();
    audioEnCours = null;
  }
  poiAudioOndes.classList.remove('lecture');
  poiAudioBtn.querySelector('.ico-play').style.display  = '';
  poiAudioBtn.querySelector('.ico-pause').style.display = 'none';

  // Remplir le contenu
  poiSheetTitre.textContent = `${poi.numero}. ${poi.nom}`;
  poiSheetPhoto.src = poi.media || PHOTO_PLACEHOLDER;
  poiSheetPhoto.alt = poi.nom;
  poiAudioLabel.textContent = `Audio ${poi.numero}`;

  // Transcription = description + anecdote
  const transcription = [poi.description, poi.anecdote].filter(Boolean).join('\n\n');
  poiTranscriptionTexte.textContent = transcription;
  poiTranscription.hidden = true;
  poiTranscriptionBtn.textContent = 'Afficher la transcription';

  // Conseil de Piou : anecdote ou texte générique
  poiPiouTexte.textContent = poi.anecdote
    || 'Observe bien ton environnement et respecte la nature autour de toi.';

  // Afficher la sheet
  poiSheet.hidden = false;
  // Scroller en haut du panneau
  document.querySelector('.poi-sheet-panneau').scrollTop = 0;
}

/** Ferme la bottom sheet avec animation slide-down. */
function fermerPoiSheet() {
  if (audioEnCours) {
    audioEnCours.pause();
    audioEnCours = null;
  }
  poiAudioOndes.classList.remove('lecture');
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

// ---- Swipe vertical sur la bottom sheet ----
(function() {
  const panneau = document.querySelector('.poi-sheet-panneau');
  let startY = 0;
  let currentY = 0;
  let isDragging = false;

  panneau.addEventListener('touchstart', (e) => {
    // Swipe uniquement si on est en haut du scroll
    if (panneau.scrollTop > 0) return;
    startY = e.touches[0].clientY;
    isDragging = true;
    panneau.style.transition = 'none';
  }, { passive: true });

  panneau.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    currentY = e.touches[0].clientY;
    const delta = currentY - startY;
    if (delta > 0) {
      panneau.style.transform = `translateY(${delta}px)`;
    }
  }, { passive: true });

  panneau.addEventListener('touchend', () => {
    if (!isDragging) return;
    isDragging = false;
    panneau.style.transition = '';
    const delta = currentY - startY;
    if (delta > 80) {
      panneau.style.transform = '';
      fermerPoiSheet();
    } else {
      panneau.style.transform = '';
    }
  });
})();

// Bouton play/pause audio
poiAudioBtn.addEventListener('click', () => {
  if (!audioEnCours) return; // pas encore de fichier audio

  if (audioEnCours.paused) {
    audioEnCours.play();
    poiAudioOndes.classList.add('lecture');
    poiAudioBtn.querySelector('.ico-play').style.display  = 'none';
    poiAudioBtn.querySelector('.ico-pause').style.display = '';
  } else {
    audioEnCours.pause();
    poiAudioOndes.classList.remove('lecture');
    poiAudioBtn.querySelector('.ico-play').style.display  = '';
    poiAudioBtn.querySelector('.ico-pause').style.display = 'none';
  }
});

// Bouton quiz → ouvre l'écran quiz
document.getElementById('poi-btn-quiz').addEventListener('click', () => {
  fermerPoiSheet();
  ouvrirQuiz();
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

// Bouton recentrer : ramène la carte sur le circuit
document.getElementById('btn-recentrer').addEventListener('click', () => {
  if (carte) carte.setView(SILLANS_CENTRE, SILLANS_ZOOM, { animate: true });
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
async function ouvrirQuiz(avecSlide = false) {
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
  if (!quizDonnees) {
    try {
      const rep = await fetch('data/quiz.json');
      quizDonnees = await rep.json();
    } catch {
      quizDonnees = { questions: [] };
    }
  }
}

/** Démarre le quiz (depuis l'intro). */
function demarrerQuiz() {
  quizIndex    = 0;
  quizScore    = 0;
  quizReponses = [];
  quizIntro.hidden    = true;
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

  // Arc de score animé
  const perimetre = 326.7;
  const arc = document.getElementById('quiz-score-arc');
  arc.style.strokeDashoffset = perimetre;
  setTimeout(() => {
    arc.style.strokeDashoffset = perimetre * (1 - quizScore / total);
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
document.querySelectorAll('.quiz-choix').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.quiz-choix').forEach(b => b.classList.remove('selectionne'));
    btn.classList.add('selectionne');
    quizChoixFait = parseInt(btn.dataset.idx);
    document.getElementById('quiz-btn-valider').disabled = false;
  });
});

// Valider
document.getElementById('quiz-btn-valider').addEventListener('click', () => {
  if (quizChoixFait === -1) return;
  validerQuestion();
});

// Commencer le quiz depuis l'intro
document.getElementById('quiz-btn-commencer').addEventListener('click', demarrerQuiz);

// Rejouer
document.getElementById('quiz-btn-rejouer').addEventListener('click', demarrerQuiz);

// Retour à la carte depuis le résultat
document.getElementById('quiz-btn-accueil').addEventListener('click', () => {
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
