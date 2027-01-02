# Fonte & Foulée 🏋️⚡

Appli web (PWA) de suivi **musculation** et **sprint** : surcharge progressive automatique, suivi du corps (poids, IMC, mensurations), rappels de pesée et **le Big**, ton coach IA.
Pas de compte, pas de serveur pour tes données : **elles restent sur ton téléphone.**

---

## 1. Mettre en ligne gratuitement (GitHub Pages)

1. Crée un compte GitHub et **active la double authentification** (Settings → Password and authentication).
2. **New repository** → nom `fonte-foulee` → **Public** → *Create repository*.
3. Clique sur **uploading an existing file**, glisse **tout le contenu de ce dossier** (dossiers `css`, `js`, `icons`, `img`, `worker` et les fichiers `index.html`, `sw.js`, `manifest.webmanifest`…) → *Commit changes*.
4. **Settings → Pages** → Source : `Deploy from a branch` → Branch `main` / `/ (root)` → *Save*.
5. 1 à 2 minutes plus tard : `https://TON-PSEUDO.github.io/fonte-foulee/`

⚠️ `index.html` doit être **à la racine** du dépôt, pas dans un sous-dossier.

## 2. Installer sur le téléphone

- **iPhone (Safari)** : ouvre le lien → Partager → **Sur l'écran d'accueil**.
- **Android (Chrome)** : ouvre le lien → menu ⋮ → **Installer l'application**.

Chacun installe l'appli sur son propre téléphone ; les données de chacun restent séparées.

## 3. Fonctionnalités

| Onglet | Contenu |
|---|---|
| **Accueil** | Raccourcis **Fonte**, **Foulée**, **Me peser**, **Mensurations** ; bilan du Big ; **stats depuis le début** (poids soulevé, temps d'entraînement, calories, km, séries) ; activité récente |
| **Fonte** (muscu) | Séance : exo, kg, reps, ✓ par série, puis ton **ressenti**. Colonne « Préc. » (dernière séance), supersets, objectif du jour (surcharge progressive), forme du jour. Onglets Historique · Semaine · Niveau (polygone D → S) · Exos |
| **Foulée** | Carnet de sorties : **course à pied, endurance** (distance, durée → allure, D+, FC) ou **fractionné, sprint** (blocs distance × répétitions + chronos). Records : plus longue sortie, meilleure allure, meilleurs chronos par distance |
| **Corps** | **Mobilité** (programmes, séance guidée, douleur), **Poids** (tendance, IMC et métabolisme dans « Mes chiffres », rappels), **Mesures** avec tuto animé et indices WHtR / RTH / Adonis, **Assiette** (principes et eau) |
| **Le Big** | Ton coach IA (gorille tacleur et strict, ou bienveillant au choix) |

**Apparence** : design épuré façon iOS, **clair / sombre / auto** (Réglages → Apparence).

### Surcharge progressive (double progression adaptée au ressenti)
Chaque exo a une fourchette de reps (ex. 6–10 au développé couché) et un incrément (auto selon le matériel : 2,5 kg barre, 2 kg haltères, 5 kg machine…).
1. Séries toutes **Faciles/Correctes** → **+2 reps par série** (ou la charge monte directement si tu es près du haut de la fourchette).
2. Séries **Dures/Très dures** → **+1 rep**. **À fond** → tu consolides.
3. Toutes les séries au haut de la fourchette → **+incrément**, retour au bas de la fourchette.
4. 3 séances stagnantes (hors jours de fatigue) → **décharge −10 %**.

Rythme réglable dans Réglages → Progression : **Débutant / Standard / Prudent**.

### Mode Surcharge / Libre
En haut de chaque séance : **Surcharge** = séries pré-remplies avec l'objectif du jour (plan du Big, sinon l'algorithme), tu valides ✓ ou tu corriges. **Libre** = champs vides (la colonne « Préc. » reste). Mode par défaut dans Réglages.

### Écran Fonte
Onglets **Niveau, Semaine, Historique, Exos**. Niveau s'ouvre en premier : bilan du Big sur une ligne (le jour même et le lendemain), polygone réduit (touche-le pour l'agrandir), puis ta progression par exo. Le bouton calendrier sert à ajouter une séance passée.

### Images des exercices
L'image suit le matériel et la prise : tirage vertical, tractions, tirage horizontal, T-Bar, extension triceps et curl à la poulie. Un curl biceps en prise neutre s'appelle **Curl marteau** ; tape « marteau » dans la recherche pour le trouver.

Quand tu choisis une variante que tu n'as jamais faite, l'appli te prévient et propose « Comme d'habitude », pour éviter de créer une progression à part par erreur.

Chaque exercice a son image 3D (muscle principal en rouge, muscles secondaires en orange). Les images ont été créées pour l'appli : le corps vient de MakeHuman (domaine public, CC0). **Touche la grande image** d'un exercice pour l'ouvrir en plein écran : pince pour zoomer, glisse, double-touche. Elles sont regroupées en planches dans `img/` et se téléchargent une seule fois, en arrière-plan.

### Types de série
Touche le numéro d'une série : **Normale**, **Échauffement** (É : exclu du volume, des records et de la progression) ou **Dégressive** (D : la descente compte pour une seule série effective avec celle d'avant).

### Séances types
L'appli reconnaît tes séances (Push, Pull, Jambes, Haut du corps, Full body) d'après les muscles travaillés. **Démarrer une séance → Push** : tes exos habituels sont prêts, avec leurs objectifs du jour.

### Niveaux et calibration
Le rang d'un muscle combine tes meilleurs exos. Une machine seule donne un rang « estimé », plafonné à B : le poids affiché dépend des leviers et des poulies. **Fonte → Niveau → Calibrer mes machines** : compare une série dessus avec une série en charge libre.

### Exercices et variantes
Un exercice par mouvement, puis sa **variante** : matériel (barre, EZ, haltères, machine, poulie, Smith ; poids du corps / lesté / assisté pour dips et tractions), **prise** (pronation, supination, neutre), écartement, **unilatéral**, et la **marque de la machine** (facultatif). Chaque variante a sa propre progression, regroupée sous le même exercice. Les anciennes données sont converties automatiquement.

Les exos se créent en 10 secondes (nom, muscle, matériels, prises) : reps et charges s'ajustent toutes seules. Le **crayon** à côté d'un exo (onglet Fonte → Exos) permet de le renommer ou d'ajouter des matériels / prises. Pour les machines, choisis la marque (Technogym, Matrix, Hammer Strength, Panatta, gym80…).

Pour **réordonner les séries**, glisse leur numéro vers le haut ou le bas (un simple toucher ouvre le ressenti).

### Notes
Bouton **Note** sur chaque exo pendant la séance (réglage du siège, prise, douleur…) et une note de séance en bas. La dernière note d'un exo est rappelée la fois suivante, et le Big les lit.

### Polygone Foulée
6 axes notés D → S : **Départ** (30 m), **Vitesse** (100 m), **Allonge** (400 m), **Endurance** (allure sur 5 km et plus), **Volume** (km/semaine), **Régularité** (sorties/semaine). Les temps sont estimés depuis ta distance chronométrée la plus proche. Dans l'onglet Foulée, et sur l'accueil (bascule Fonte / Foulée).

### Niveaux, XP et succès
Chaque séance rapporte de l'XP (participation, séries, records, perfs maintenues, supersets, régularité, bonus « mérite » les jours de fatigue). Les sorties Foulée aussi. Niveau + polygone de force sur l'accueil, liste des succès dans Réglages → Mes succès. Les succès débloqués et passages de niveau arrivent dans la **cloche** en haut. Bonus d'XP pour les séances **jambes**, pour un muscle retravaillé après 10 jours ou plus, et pour un retour après 3 semaines d'absence. 41 succès, qui rapportent chacun de l'XP selon leur difficulté (de +25 à +1000). Un succès gagné reste gagné, même si le rang redescend ensuite. Les stats « Depuis le début » sont dans **Succès & stats**. Fin de séance : vibration (Android), son et animation.

### Séance précédente & forme du jour
- Chaque série affiche ce que tu as fait **la dernière fois** sur cet exo (colonne « Préc. ») : touche-la pour recopier charge et reps.
- L'objectif du jour tient sur une ligne ; touche-le pour voir le « pourquoi ».
- Au début de chaque séance (muscu ou sprint), l'appli demande ta **forme du jour** (Épuisé → Au top) et, si tu veux, pourquoi (peu dormi, fatigue nerveuse, courbatures…). Une séance faite **fatigué** ne compte pas comme une régression : la progression se base sur ta dernière séance en forme normale, et le Big relativise.

### Supersets / bisets
Si deux exos enchaînés partagent un muscle (pompes + épaules), l'appli garde une progression « superset » séparée. Sinon (pompes + tractions), la progression est commune. Les records restent communs.

Sur la carte d'un exo : **« Superset »** → choisis l'exo à enchaîner (ou menu ••• → « Enchaîner avec l'exo suivant »). Les exos liés sont regroupés ; quand tu valides une série du premier, l'appli t'envoie directement au suivant.

### Semaine & Niveau (onglet Fonte)
- **Semaine** : séries de travail par muscle (repère 10–20 séries / muscle / semaine), séances muscu et sprint, et le **bilan de la semaine** (rangs gagnés, muscles oubliés, avis du Big). Le dimanche soir et le lundi, une bannière te le propose sur l'accueil.
- **Niveau** : ton **polygone de force** sur 7 groupes (pecs, dos, épaules, biceps, triceps, quadris, ischios/fessiers) avec un rang **D → C → B → A → S** par muscle et un rang global. Calculé sur ton meilleur 1RM estimé (120 derniers jours) rapporté à ton poids de corps, avec des barèmes de force indicatifs. Chaque muscle indique ce qu'il faut soulever pour passer au rang suivant.

### Mode vocal (bêta, éteint par défaut)
**Réglages → Séance → Mode vocal** : l'appli te fait dire une phrase d'essai et ne s'active que si elle l'a comprise. Un bouton **Vocal** apparaît alors dans la séance : touche, parle, touche à nouveau. L'ordre des mots est libre (« tractions pronation, série 1, 8 reps » ou l'inverse). L'appli montre ce qu'elle va faire, ce qui manque et ce qu'elle n'a pas compris ; rien n'est validé si la charge ou les reps manquent. Nécessite l'étape 4.g. Sans elle, tu peux l'activer avec la dictée du clavier.

### Poids du corps : lest et aide
Tractions, dips, pompes… : plus de choix « lesté / assisté ». Le bouton **+ / −** à côté des kilos : **+10** = 10 kg de lest, **−15** = 15 kg d'aide (élastique, machine), **0** = poids du corps seul. Enregistre tes élastiques (Réglages → Séance → Mes élastiques) pour les choisir sans taper de chiffre. La progression est continue : moins d'aide → poids du corps → plus de lest. Les anciennes séances « lesté » et « assisté » ont été fusionnées automatiquement.

### Séances passées et import de carnets
**Fonte → Ajouter une séance passée** : à la main (date, heure, durée), ou en important un texte, un fichier .txt/.md (Notes iPhone, Samsung Notes) ou une photo de carnet. Le Big transcrit **sans rien inventer** (valeur illisible = laissée vide et surlignée) ; tu vérifies tout avant d'enregistrer. Sans le Big, l'import texte marche avec une ligne par exo (« DC barre 3x8 60kg », « Tractions 8/7/6 », « 2x10 20kg puis 1x6 30kg »).

L'écran de vérification est le même que « Modifier la séance ». Sous chaque exo, une étiquette dit s'il rejoint une progression existante (**Déjà suivi**) ou s'il en crée une (**Nouvelle progression**). Dans ce cas, « Comme d'habitude » reprend la prise et le matériel que tu utilises normalement, et « Changer aussi les autres » applique la correction à tout l'import. Une séance que tu as déjà ce jour-là est écartée par défaut.

### Ton personnage
À la création du profil, ou dans **Réglages → Ton personnage** : homme ou femme, 5 couleurs de peau, et la coupe (dégradé, middle part, boucles, rasé ; queue de cheval, carré, chignon). Toutes les images d'exercices suivent. Chaque téléphone ne garde que les images de ses personnages.

### Ressenti, exo par exo
Sous chaque exo, le bouton **Ressenti** active ou coupe la question après ✓. Il est coupé au départ pour une séance passée. Toucher le **numéro** d'une série sert toujours à choisir échauffement ou dégressive, et à noter le ressenti.

### Rangs
Le rang global se calcule sur les muscles évalués, et reste « provisoire » tant qu'il en manque ou qu'un muscle n'a qu'une séance. Touche un muscle du polygone pour voir les exos qui comptent.

### Anciennes sorties de course et de sprint
**Foulée → Ajouter une séance passée** : à la main, en collant un texte, un fichier ou une photo. Exemple : `12/11 sprint` puis `4x60 m 7,8 7,7 7,9 7,8 repos 3 min`. Tout se vérifie avant d'enregistrer, et ce qui est douteux est signalé. Il faut le relais v1.10 pour la lecture par le Big.

### Modifier une séance déjà faite
Un **crayon** est affiché à côté de chaque séance passée : historique d'un exo, point touché sur une courbe, onglet Historique, activité récente. Depuis un exo, il ouvre seulement cet exo dans la séance ; « Voir toute la séance » déplie le reste. « Annuler » reste proposé juste après.

**Fonte → Historique → la séance → Modifier la séance** : nom, date, durée, notes, séries (charge, reps, type, ressenti, ordre), variante, exercice, ajout ou retrait. Rien ne change avant **Enregistrer**, et **Annuler** apparaît juste après. Si tu corriges une prise ou un exercice, un interrupteur propose de corriger aussi les autres séances. Records, rangs et XP se recalculent. Le bilan du Big de cette séance est signalé comme ancien ; tu peux le refaire (1 question).

### Déplacer les performances (exos en double)
**Fonte → Exos → l'exercice → Déplacer vers un autre exo** : choisis la variante de départ et l'exercice d'arrivée. Toutes les séances suivent, et un exo créé en double peut être supprimé dans la foulée. Annulable juste après.

### Ordre des exercices
Pendant une séance, touche la **poignée ⠿** d'un exercice, puis glisse les lignes. Un superset se déplace en bloc ; la flèche tournante inverse l'ordre à l'intérieur.

### Corbeille et copie lisible
Ce que tu supprimes (séances, sorties, pesées, mensurations) reste **30 jours** dans Réglages → Sauvegarde → Corbeille. 

### Carnet (.md) et copie sur l'ordinateur
**Réglages → Sauvegarde → Enregistrer ou copier mon carnet** : tout ce que tu as noté (séances, sorties, pesées, mensurations), en texte lisible partout, au choix sur la semaine, le mois ou tout. Rien n'est perdu : « Importer un texte » relit le carnet et n'ajoute que ce qui manque. Le dimanche et le lundi, l'accueil te propose d'enregistrer la semaine.

**Dossier de l'ordinateur** (Chrome ou Edge sur PC/Mac) : ouvre l'appli sur l'ordinateur avec ton lien perso, puis choisis un dossier. À chaque ouverture, l'appli y écrit un fichier par mois et une sauvegarde complète. Le navigateur peut redemander l'autorisation. Les codes et clés n'y sont jamais écrits, mais ces fichiers sont lisibles par toute personne qui utilise l'ordinateur. Safari, Firefox et les téléphones ne savent pas le faire : utilise le bouton Enregistrer.

### Courbes de progression
Ouvre un exo : la carte **Ta progression** montre d'abord la **charge**, puis la force estimée et le volume (ou les reps au poids du corps), sur 3 mois, 1 an ou tout. Touche un point pour voir la séance, et le crayon pour la corriger. La fiche s'ouvre sur ta variante la plus faite des 3 derniers mois. **Toutes** compare tes variantes (machine, haltères, barre…) sur le même graphique, en % depuis la première séance de chacune. **Fonte → Niveau** liste l'évolution de tous tes exos. Chaque combinaison de matériel et de prise a sa propre courbe.

### Le ressenti (RPE)
Après chaque série validée, l'appli te demande comment tu te sens : **Facile** (4+ reps en réserve, « RIR »), **Correct** (3), **Dur** (2), **Très dur** (1), **À fond** (0, échec). Désactivable dans les réglages. Il sert à l'appli (un palier atteint « à fond » est consolidé avant de monter) et au Big.

### Foulée : noter ses sorties
- **Course / Endurance** : distance + durée (« 45:30 » ou « 1:05:30 ») → allure et vitesse calculées. Dénivelé et FC moyenne en option.
- **Fractionné / Sprint** : un ou plusieurs blocs « distance × répétitions », récup en option, chronos de chaque répétition en option. Les meilleurs chronos deviennent tes records par distance.
- Forme du jour, effort ressenti et notes pour chaque sortie.

### Pesée & mensurations
- À chaque pesée : **à jeun ?** et **passé aux toilettes ?** Une pesée hors conditions standard est signalée dans l'historique (et le Big en tient compte).
- Mensurations : bouton **« ? »** à côté de chaque mesure → bonhomme animé qui montre où placer le mètre ruban, avec les consignes.

### Assiette (alimentation)
**Corps → Assiette** : 6 principes à cocher par jour, plus poisson et légumes secs sur la semaine. Aucune calorie, aucun XP ; un jour vide ne compte pas contre toi. **Ton profil de départ** (7 questions) indique les nutriments à surveiller. Repères : Manger Bouger et Anses. Pas un avis médical.

### Mobilité
**Corps → Mobilité** : ce qui aide le reste, rangé en trois groupes, **Soigner**, **Débloquer** et **S'assouplir**.

- **Ajouter un programme** : quatre modèles (chevilles, hanches, pistol squat, handstand push-up), un texte à coller, ou à la main.
- **Séance guidée** : minuteur, repos, côté gauche ou droit. L'écran reste allumé si le téléphone le permet. Fermer au milieu garde ce qui est fait.
- **Douleur** (si tu fixes une limite) : notée de 0 à 10 après chaque exo, puis le lendemain matin sur l'accueil. L'appli prévient si tu dépasses ta limite.
- **Étapes** : un critère à réussir deux jours différents, ou l'accord d'un soignant quand l'étape le demande.
- **Privé** : un programme appartient à un seul profil. Le Big et le dossier de l'ordinateur ne le voient que si tu l'autorises, et il n'est jamais dans le carnet .md.

Format du texte à coller (un exo par ligne) :

```
Programme : Épaule
Type : Soigner
Douleur max : 3/10
Séances par semaine : 3
Phase 1 : Tenir
- Gainage latéral : 3 x 30 s, par côté
Phase 2 : Bouger (avec l'accord du kiné)
Critère : 3 x 10 sans gêne
- Pompes piquées : 3 x 8, 2 fois par semaine
```

Information générale, pas un avis médical : en cas de douleur qui dure, vois un médecin ou un kiné.

### Eau
**Corps → Assiette** : un verre ou une gourde en une touche. Objectif de départ : 2 L de boissons par jour (homme) ou 1,6 L (femme), d'après l'EFSA, réglable. Jusqu'à 4 rappels par jour, avec le relais **v1.11**.

### Rappels (pesée + tour de taille 3×/semaine)
Choisis les jours et l'heure dans **Corps → Poids → Rappels**, puis active les notifications (**Réglages → Notifications**, voir 4.e). Dans l'appli, une bannière te le rappelle aussi les jours de pesée.

## 4. Le Big (coach IA) : ta clé, personne d'autre

**Pourquoi la clé n'est pas dans le code :** un site GitHub Pages est public, n'importe qui pourrait lire ta clé dans les fichiers et dépenser ton argent (et Anthropic désactive automatiquement les clés trouvées sur GitHub). La solution : un petit **relais gratuit** sur Cloudflare garde la clé secrète et transmet les questions du Big. Ton pote et toi ne tapez jamais de clé, juste un code une seule fois (ou un lien d'invitation).

### a. Créer le relais (10 min, gratuit)
1. Crée un compte sur <https://dash.cloudflare.com>.
2. **Workers & Pages → Create → Create Worker** (modèle Hello World). Nom : `le-big` → **Deploy**.
3. **Edit Code** : efface tout, colle le contenu de `worker/worker.js` → **Deploy**.
4. Sur la page du worker : **Settings → Variables and Secrets → Add** :

   | Type | Nom | Valeur |
   |---|---|---|
   | Secret | `ANTHROPIC_API_KEY` | ta clé `sk-ant-…` (créée sur console.anthropic.com) |
   | Secret | `ACCESS_CODES` | un code par personne, séparés par une virgule, ex. `CODE-1,CODE-2` (jamais ces exemples) |
   | Texte | `ALLOWED_ORIGIN` | `https://TON-PSEUDO.github.io` (sans `/` à la fin) |

   → **Deploy**.
5. Copie l'adresse du worker (ex. `https://le-big.ton-sous-domaine.workers.dev`).

> Codes : 8 caractères minimum ; lettres, chiffres, `-` et `_` uniquement. Prends des codes longs tirés au hasard : **Réglages → Contrôle de sécurité → Créer un code solide**. Le code protège à la fois le Big et ta sauvegarde.

### b. Brancher le relais dans l'appli
Sur GitHub, ouvre `js/config.js` → crayon → remplace `''` par ton adresse :
```js
export const BIG_PROXY_URL = 'https://le-big.ton-sous-domaine.workers.dev';
```
→ *Commit changes*. Cette adresse n'est pas secrète : sans code valide, le relais refuse tout.

### c. Connecter les téléphones (une seule fois)
Envoie ce lien **en privé** à ton pote (il contient son code) :
```
https://TON-PSEUDO.github.io/fonte-foulee/#acces=CODE-DE-TON-POTE
```
Il l'ouvre → le Big est connecté, le code est enregistré sur son téléphone et effacé de l'adresse. Fais pareil avec ton code. (Ou tape le code dans l'onglet Le Big.)

### d. Activer la sauvegarde cloud (lien perso) — 2 min
Sur Cloudflare :
1. **Storage & Databases → Workers KV → Create** → nom `fonte-sync` → *Add*.
2. Retourne sur ton worker `le-big` → **Bindings → Add binding → KV namespace** → nom de variable **`SYNC`** → espace `fonte-sync` → **Deploy**.
3. Remplace le code du worker par la nouvelle version de `worker/worker.js` → **Deploy**.

Et c'est tout : chaque téléphone connecté avec son code se sauvegarde automatiquement (après chaque séance, et quand tu quittes l'appli).

**Ton lien perso = ton lien d'invitation** (`…/fonte-foulee/#acces=TON-CODE`). Nouveau téléphone, autre navigateur, appli effacée ? Ouvre ce lien : tes stats reviennent. Garde-le pour toi (notes, gestionnaire de mots de passe) : il donne accès à tes données et au Big.
- Les données sont **chiffrées sur le téléphone** (AES-256) avec une clé tirée de ton code avant d'être envoyées : sur Cloudflare, ce n'est qu'un bloc illisible.
- Chaque code a sa propre sauvegarde : ton pote ne voit pas tes données, et inversement.
- Réglages → Sauvegarde : état, « Sauvegarder » / « Récupérer », « Copier mon lien perso ».
- Le fichier d'export (Réglages → Exporter) reste dispo en plus : range-le dans Fichiers / iCloud Drive / Google Drive.

### e. Activer les notifications (bilan du dimanche + pesées)
Ça passe aussi par ton relais (il faut que la sauvegarde cloud, étape d, soit faite).
1. Remplace le code du worker par la nouvelle version de `worker/worker.js` → **Deploy**.
2. Sur le worker : **Settings → Triggers → Cron Triggers → Add** (parfois affiché « Trigger Events ») → expression **`* * * * *`** (toutes les minutes : rappels à la minute près, sans doublon) → **Add**. Si tu avais `*/15 * * * *`, modifie-le.
3. Sur le téléphone : **Réglages → Notifications → activer**.
   - **iPhone** : uniquement depuis l'appli **ajoutée à l'écran d'accueil** (Safari → Partager → Sur l'écran d'accueil), iOS 16.4 ou plus récent. Ouvre-la depuis son icône, puis active.
   - **Android** : marche dans Chrome, installée ou non.
4. « Envoyer une notification de test » pour vérifier. En cas de souci : **Réglages → Outils développeur → Diagnostic** (vérifie chaque maillon, avec un test « dans 1 minute » qui passe par le cron).

Tu reçois : le **bilan de la semaine** le dimanche (19 h par défaut, réglable) et les **rappels de pesée**, et si tu les actives un rappel de **mobilité** et d'**eau** (réglages dans Corps → Poids → Rappels, relais v1.11 nécessaire pour ces deux-là). Les clés de notification sont créées automatiquement par le relais et les messages sont chiffrés de bout en bout (seul ton téléphone peut les lire). La notif ne contient aucune donnée perso : le détail du bilan est calculé sur ton téléphone quand tu l'ouvres.

### f. Garder la main sur le coût
- **Fixe une limite de dépense mensuelle** sur console.anthropic.com (ex. 5 €) : c'est ton filet de sécurité.
- Le relais plafonne chaque réponse (1 600 tokens) : de l'ordre de quelques centimes par question avec Sonnet.
- Couper l'accès de quelqu'un : retire son code de `ACCESS_CODES` → Deploy.

### g. Activer le mode vocal (2 min, gratuit)
1. Remplace le code du worker par `worker/worker.js` → **Deploy**.
2. Sur le worker : **Bindings → Add → Workers AI**, nom de variable **`AI`** (en majuscules) → **Deploy**.
3. Dans l'appli : **Réglages → Séance → Mode vocal** → fais l'essai.

La voix est transcrite par Cloudflare (modèle Whisper) puis oubliée : l'appli et le relais ne la gardent pas. L'offre gratuite de Workers AI (10 000 « neurones » par jour) couvre très largement quelques séances.

### h. Activer les limites anti-abus (3 min, gratuit)
1. Sur Cloudflare : **Storage & Databases → D1 → Create** → nom `fonte-limites`. Rien à écrire dedans.
2. Worker `le-big` → **Bindings → Add → D1 database** → nom de variable **`DB`** → `fonte-limites` → **Deploy**.
3. Worker → **Settings → Domains & Routes** → **Preview URLs** (ou « Version URLs ») → **Disable** : sinon d'anciennes versions du relais, sans ces protections, peuvent rester accessibles. Garde l'adresse `workers.dev` active.
4. Dans l'appli : **Réglages → Contrôle de sécurité** → « Limites actives ».

10 mauvais codes = connexion bloquée 15 minutes. Le Big : 30 questions par personne et par jour, 80 pour tout le monde (Opus compte double, un import compte triple). Valeurs modifiables en haut de `worker/worker.js` (`LIMITS`).

### i. Changer un code
1. Exporte d'abord tes données (Réglages → Exporter).
2. **Ajoute** le nouveau code dans `ACCESS_CODES` sans enlever l'ancien → Deploy.
3. Dans l'appli : Le Big → **Déconnecter ce téléphone**, puis entre le nouveau code. La sauvegarde repart avec lui.
4. Vérifie dans Réglages → Sauvegarde, réactive les notifications, et seulement ensuite retire l'ancien code.

### Qui peut faire quoi
- Un visiteur de ton site **sans code** : refusé par le relais.
- Un autre site qui essaierait d'utiliser ton relais : refusé (contrôle de l'origine).
- La clé n'est **jamais** sur les téléphones ni sur GitHub.

Sans relais, en dépannage : l'onglet Le Big permet aussi de copier la question avec tes données pour la coller dans Claude ou ChatGPT.

## 5. Sécurité

- Sans code, tes données restent sur ton téléphone. Avec la sauvegarde cloud, une copie **chiffrée** est stockée sur Cloudflare ; il faut ton code pour la lire. GitHub n'héberge que le code de l'appli.
- **Double authentification obligatoire** sur GitHub, Cloudflare, Anthropic et ta boîte mail : qui contrôle ces comptes contrôle l'appli.
- **CSP stricte** : aucun script externe, aucun CDN ; connexions autorisées seulement vers le site, l'API Claude et ton relais `workers.dev`.
- **Protection XSS** : rien de ce que tu tapes n'est interprété comme du code.
- **Imports validés** champ par champ.
- **Verrouillage par code** (Réglages) : chiffrement **AES-256-GCM**, clé dérivée **PBKDF2-SHA256, 600 000 itérations**. ⚠️ Code oublié = données perdues.
- Aucun traceur, aucune statistique.

Avec la sauvegarde cloud activée (4.d), effacer Safari/Chrome ou changer de téléphone ne fait rien perdre : ton lien perso restaure tout. Sans elle, exporte régulièrement (Réglages → Exporter). Les codes et clés ne sont jamais exportés ni envoyés dans le cloud.

## 6. Personnaliser et mettre à jour

**Mises à jour automatiques** : l'appli installée sur l'écran d'accueil vérifie s'il y a une nouvelle version à chaque fois que tu la rouvres, et se recharge toute seule (si une fenêtre est ouverte, elle attend que tu quittes l'appli). Le numéro de version est en bas des Réglages.


- **Nom de l'appli** : `APP_NAME` en haut de `js/app.js`, `<title>` dans `index.html`, `manifest.webmanifest`.
- **Couleurs** : variables en haut de `css/app.css`.
- **Exercices** : liste `PRESETS` dans `js/exercises.js` (ou crée-les dans l'appli).
- Après chaque modification, change le numéro dans `sw.js` (`fonte-v2.5.0` → `fonte-v2.5.1`) pour que les téléphones récupèrent la mise à jour.

## Structure
```
index.html            page d'entrée + CSP
css/app.css           design
js/app.js             écrans & navigation
js/logic.js           IMC, mensurations, Foulée
js/exercises.js       exercices, variantes, surcharge progressive, rangs
js/game.js            XP, niveaux, succès
js/carnet.js          carnet .md (écriture, relecture) et dossier de l'ordinateur
js/voice.js           compréhension des phrases (vocal, import de carnets)
js/mic.js             micro → texte (enregistrement, envoi au relais)
js/nutri.js           alimentation : principes et profil de départ
js/mobil.js           mobilité : exos, modèles, programmes en texte, suivi ; eau
js/mobui.js           mobilité : écrans et séance guidée
js/store.js           stockage local, chiffrement, validation
js/coach.js           le Big (contexte + appel)
js/config.js          adresse du relais du Big
js/sync.js            sauvegarde cloud chiffrée
js/push.js            notifications
js/charts.js          graphiques SVG
js/util.js            DOM, icônes, formats
worker/worker.js      relais Cloudflare (cache la clé API)
sw.js                 hors-ligne
manifest.webmanifest  appli installable
```
