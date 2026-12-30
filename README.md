# PhysiQuest — Bac Blanc Physique-Chimie (Terminale T1)

Application web éducative gamifiée façon Duolingo avec la mascotte **Quarky**, conçue pour réviser le **1er trimestre de Terminale spécialité Physique-Chimie** en **plein écran** et **100 % hors-ligne** (idéal en voiture).

👉 **Ouvrir l'application :** https://ovarloud.github.io/physiquest/

## 📲 Installer en vrai plein écran sur mobile
- **iPhone (Safari)** : ouvrir le lien → appuyer sur **Partager** ⬆️ → **Sur l'écran d'accueil** ➕ → ouvrir PhysiQuest depuis l'icône Quarky.
- **Android (Chrome)** : ouvrir le lien → appuyer sur **« 📲 Installer en plein écran »** (ou menu `⋮` → **Installer l'application** / **Ajouter à l'écran d'accueil**).

Ouvre l'application **une fois avec du réseau** : ensuite, les quiz, fiches et défis marchent **sans connexion** (mode avion, trajet en voiture).
Le numéro de version est affiché en bas de l'onglet **Badges** : c'est là qu'on vérifie qu'une mise à jour est arrivée.

## Contenu
- **4 mondes = 4 chapitres du T1** : 🧪 Le Labo des Potions (Acides, bases & titrages), 🔬 La Cité des Spectres (Méthodes physiques d'analyse), 🚀 Le Parc des Trajectoires (Cinématique & lois de Newton), 🪐 L'Archipel de Kepler (Lois de Kepler & satellites).
- **12 étapes, 120 questions** (10 par étape, 6/10 min pour passer à la suivante ; QCM, associations, calculs, remises en ordre) + **4 fiches « L'essentiel en 30 secondes »**.
- **4 défis** : Sprint Formules 60 s, Pièges du Bac (Vrai/Faux chronométré), Mini Bac Blanc (12 questions, 10 min, note /20) et Atelier « Zéro Erreur ».
- **Gamification** : XP, combos (×1,5 dès 3, ×2 dès 5), série quotidienne, jauge « Prête pour le Bac Blanc », 8 badges.
- **Mode Confort Voiture (`🚗`)** : texte +15 % et zéro animation (anti mal des transports). **Sons** doux synthétiques (`🔇`/`🔊`, muets par défaut).

## Fichiers
| Fichier | Rôle |
|---|---|
| `index.html` | Application complète (CSS + JS embarqués, aucun CDN) |
| `manifest.webmanifest` | Manifeste PWA (standalone / fullscreen, portrait) |
| `sw.js` | Service Worker : Network-First pour le HTML, Cache-First pour icônes/manifeste |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Icônes Quarky |
| `.nojekyll` | Publication brute sur GitHub Pages |
| `tests/verify.cjs` | Vérification automatique (syntaxe, hors-ligne, contenu, calculs, smoke test) |

## Vérifier avant publication
```bash
npm install --no-save jsdom
node tests/verify.cjs
```

## Publier une nouvelle version
1. Incrémenter `APP_VERSION` dans `index.html` **et** `CACHE_NAME` dans `sw.js` (même numéro).
2. `node tests/verify.cjs` doit afficher 0 échec.
3. `git commit -am "…" && git push` → GitHub Pages se met à jour en 1–2 minutes ; l'application se recharge seule à la prochaine ouverture avec du réseau.
