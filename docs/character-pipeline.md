# Pipeline personnage

## Avatar livré depuis la phase 6, étape 2 : base MPFB (MakeHuman)

Le personnage est un jeune homme bâti sur la base MakeHuman (CC0), puis stylisé anime avec un cel-shading. Il porte :
- un varsity noir à manches crème, avec des côtes et des rayures dorées, des pressions et un écusson ;
- un cargo kaki ;
- des sneakers crème à bande rouge ;
- des locks et des lunettes.

Il a été choisi le 2026-12-17 (base A).

Le build est `tools/blender/build_avatar_human.py`. Il réutilise les fonctions de `build_avatar.py`, `base_compare.py` et `retarget.py`.

### Créer le cache de la base (une seule fois par machine)

1. Installer l'extension MPFB 2.0.18 et le pack « MakeHuman system assets » (CC0) dans un profil Blender dédié.
2. Lancer :

```bash
BLENDER_USER_RESOURCES=<profil-mpfb> blender -b -P tools/blender/build_avatar_human.py -- --make-base
# → ~/.cache/gatta-avatar/mpfb-base.blend + mpfb-base.json (articulations, sommets des lèvres)
```

Le cache est fait une fois pour toutes, avec les bras baissés de 26° (préservation du volume). Ensuite, `npm run assets:build` n'a besoin que de `blender -b --factory-startup` : MPFB n'est plus nécessaire.

### Ce que fait le build (environ 15 s)

1. **Tête et visage**
   - La tête est agrandie de 8 % (`HEAD_SCALE`).
   - Le style du visage vient de `--style 1|2|3` ; **le style 2 est retenu**.
   - Les yeux sont agrandis, avec iris, reflets et paupière pour le clignement.
   - Les sourcils et les cils sont dessinés sur la surface.
   - Le nez et les lèvres de la base sont gardés.
   - Les normales du visage sont lissées depuis le maillage pleine résolution, ce qui donne des ombres en 2 ou 3 tons.
2. **Vêtements**
   - Ils sont tirés de la surface du corps.
   - La couture des manches suit l'isoligne des poids du bras.
   - Les côtes (col, poignets, bas) sont des bandes lissées avec rayures.
   - Les plis (coudes, taille, genoux, bas du cargo) sont des traits d'encre (`*_fold`), sans contour.
   - Les sneakers sont construites autour du vrai pied et les pieds sont parallèles (`TOE_OUT_MAX` 6°).
3. **Budget**
   - Le corps caché sous les vêtements est supprimé.
   - Deux passes de décimation pondérée : les mains d'abord, puis l'arrière de la tête et le cou ; le visage est presque intact.
   - Le build échoue (`AVATAR_BUDGET_FAIL`) au-delà de **30 000 triangles ou 4 Mo**.
   - LOD lointain : `toon_locks_far` et `FAR_HIDDEN`.
4. **Animations**
   - Retargeting des clips mocap (CMU) et des clips basket, mêmes noms.
   - Les poses basket sont mises à l'échelle du nouveau corps ; le point de tir est 2,5 cm plus en avant, car la tête est plus grosse.
   - Le lâcher du ballon reste à 0,4 s.
   - `src/game/avatar/avatarClips.json` est réécrit par le build.
5. **Secours**
   - Le jeu charge `gatta-avatar.glb`, puis `gatta-avatar-legacy.glb` (l'ancien avatar, `npm run assets:build -- --legacy`), puis l'avatar procédural.
   - Le secours n'utilise pas ses propres valeurs : il reprend les vitesses et le socket du ballon du nouvel avatar.

### Éclairage du visage (`toonify.ts`)

Une lumière three.js ne peut pas éclairer un seul objet. La peau et le visage reçoivent donc, dans le shader :
- une **lumière de remplissage venue de la caméra** (`fill`) ;
- un **plancher de lumière** (`floor`), pour le contre-jour des vitrines ;
- un **verrou de teinte** (`hueLock`), pour que l'ombre reste brune sous les néons violets et rouges.

Le rim de la peau est un peu plus fort. Les vêtements gardent la lumière de la scène. Le monde n'est pas modifié.

Contrôle : `node tools/capture-face-light.mjs <dossier> [--before]` (5 endroits difficiles, serveur de dev lancé).

## Ancien avatar (V2 procédural, gardé en secours)

Avatar livré jusqu'à la phase 6, étape 1 : variante **V2** (bomber noir, t-shirt graphique crème, jogger, sneakers chunky), choisie le 2026-12-14.

## Régénérer

```bash
npm run assets:build              # V2 riggée → public/models/gatta-avatar.glb
npm run assets:build -- --variants  # + les 3 variantes statiques (page de preview, non versionnées)
```

1. **Blender 5.3.1 en ligne de commande** (`tools/blender/build_avatar.py --variant v2 --rig`) :
   - modélisation procédurale ;
   - squelette de 21 os, skinning, clips `Idle` (3,0 s), `Walk` (0,767 s), `Run` (0,633 s) à 30 fps, en place, origine aux pieds, face +Z ;
   - export glTF avec les attributs custom des locks.
   - Le script échoue (`AVATAR_BUDGET_FAIL`) au-delà de 20k triangles, 6k pour les locks, ou 3 Mo.
2. **gltf-transform optimize** : meshopt + quantization, avec `--flatten/--join/--instance/--simplify/--palette/--prune-attributes false`. Ces options gardent intacts le squelette, une primitive par matériau et les attributs `_LOCKT` / `_LOCKPHASE`.
3. **`tools/measure-gait.mjs`** : mesure la vitesse au sol naturelle de chaque clip (pied d'appui). Ces valeurs vont dans `AVATAR.naturalSpeed`.

## Skinning (décisions)

| Pièce | Poids |
|---|---|
| Tête, scalp, locks, visage | Rigides sur `Head` ; yeux sur `Eye_L` / `Eye_R` (le clignement est un scale Y de l'os) |
| Bomber, sweats | Distance aux os. Au-delà de l'épaule, seule la chaîne du bras compte ; sous \|x\| < 0,17, seul le tronc compte. Les poids « heat » de Blender laissaient le dessous de la manche sur le torse, ce qui faisait une membrane une fois les bras baissés. |
| T-shirt sous le bomber | Copie les poids du sommet le plus proche du bomber (`INNER_LAYERS`). Les deux couches bougent alors ensemble, sans traversée. |
| Jambes, bassin | Heat weights filtrés par os autorisés et par côté |
| Chaussures, poignets, mains | Distance aux segments d'os du côté concerné |

Rotations des clips : ordre Euler `YXZ`, d'abord baisser le bras depuis la A-pose, puis le balancer d'avant en arrière.

## Runtime (`src/game/avatar/`)

| Fichier | Rôle |
|---|---|
| `characterConfig.ts` | Contrat : URL, noms de clips, vitesses naturelles (Walk 3,37 / Run 5,44 m/s), seuils avec hystérésis, crossfade 0,22 s |
| `locomotion.ts` | `selectLocomotion(speed, current)` et `clipTimeScale` (vitesse / vitesse naturelle, borné entre 0,5 et 1,6) |
| `blink.ts` | Clignement toutes les 3,7 s, 0,16 s |
| `lockSway.ts` | Patch shader : les pointes des locks traînent derrière le mouvement (max 5 cm) et respirent à l'arrêt. Appliqué au toon **et** à son contour. Idempotent. |
| `GltfAvatar.tsx` | Mixer, crossfades (phase conservée entre Walk et Run), clignement, balancement |
| `AvatarSlot.tsx` | Charge le GLB hors Suspense : l'avatar procédural s'affiche pendant le chargement et reste en cas d'échec |
| `AvatarBoundary.tsx` | Filet si la mise en place plante (clip manquant…) |

Pourquoi `AvatarSlot` plutôt que Suspense et `useLoader` : R3F 9 remonte même les erreurs **attrapées** par un boundary via `reportError`. Un 404 produirait une erreur globale alors que le fallback fonctionne.

## Jambes et pieds (phase 6.B, étape 3)

### Retargeting (`tools/blender/retarget.py`, réglé dans `build_avatar_human.py`)

- `TRACK` (`gain 0.4`, `min_half 0.095`) : la largeur de voie du mocap est ramenée sur les hanches de MPFB. En marche comme en course, une cheville ne s'approche jamais à moins de 6 cm de la ligne médiane.
- `KNEE_OVER_TOES` : le pôle du genou suit la pointe du pied, ce qui évite le valgus. `TOE_IN_MAX` limite les pieds rentrants.
- `clamp_foot_yaw` mesure l'ouverture des pieds par rapport à l'avant du clip (-Y) et non au bassin. Le bassin pivote pendant la marche, et le mesurer contre lui faisait tourner les pieds posés.
- `LEVEL_FEET` annule le roulis du pied hérité du mocap : une sneaker rigide ne bascule plus sur sa tranche.
- `IDLE_STANCE` :
  - pieds écartés à la largeur des hanches (demi-écart 12 cm) ;
  - pointes ouvertes de 7° ;
  - léger décalage avant-arrière (5 cm) ;
  - poids reporté de 2 cm sur une jambe ;
  - genoux un peu fléchis (`reach 0.985`).
  Le balancement en lacet du bassin est divisé par deux.
- `SOLE_POINTS` : la ligne basse de la vraie semelle (stations du `sneaker_from_foot`) remplace la cheville comme référence du sol.
  - Chaque point a son propre plancher de contact (10e centile de sa hauteur).
  - Aucun point ne passe sous z=0.
  - Le dégagement en phase aérienne se mesure sur tout le profil.
  - Une rampe de 0,1 s suit le décollement, en marche seulement.
- `HEEL` / `BALL` : le verrouillage du pied dans les clips s'appuie sur le talon et l'avant du plat de la semelle.

### Runtime (`src/game/avatar/`)

| Fichier | Rôle |
|---|---|
| `soleProbes.ts` | Mesure, dans la pose de repos, le talon et le pivot de poussée de chaque semelle (matériau `toon_shoe_sole`). Le verrouillage du pied s'appuie sur ces points, pas sur des constantes. |
| `footLock.ts` | Machine à états pure. Le point de semelle le plus bas reste où il s'est posé. Voir le détail sous ce tableau. |
| `legIk.ts` | IK à deux os qui garde l'orientation du pied. `pelvisDrop` abaisse le bassin (8 cm au plus) plutôt que de tendre la jambe au-delà de 98 % de sa longueur. |
| `leanFeet.ts` | L'inclinaison du corps (accélération, virage) se fait autour de la racine. Les pieds sont ramenés à leur pose non inclinée, et l'IK les relie aux hanches inclinées : la semelle ne s'enfonce plus dans le sol. |
| `frameOrder.ts` | Ordre des `useFrame` : physique, puis joueur (orientation), puis avatar, puis mini-jeu. Si le joueur tournait après l'avatar, les pieds posés pivotaient d'une image de retard dans les demi-tours (jusqu'à 10 cm). |

Détail de `footLock.ts` :

- **Passage talon → pointe** : il ne se fait qu'au-delà de 3 mm d'écart, pour éviter qu'une semelle à plat ne bascule à chaque image.
- **Cap tenu** : le pied posé garde son cap pendant que le corps tourne. Au-delà de 0,6 rad, il fait un pas.
- **Pas levé** : le pied décolle, voyage jusqu'à 65 % du pas, se verrouille à l'endroit atteint, puis redescend droit (`stepTravel` / `stepDown`).
- **Ancrage** : un nouvel appui garde la semelle là où elle était dessinée à l'image précédente (`catchUp`, 3 cm). Au-delà, il s'ancre là où il touche.
- **Remontée** : une semelle mélangée sous le sol est remontée dessus.

### Vitesse de marche

`tools/measure-gait.mjs` cherche la vitesse à laquelle les vraies semelles restent immobiles au sol :

- Walk : déclarée 2,18 m/s, mesurée 2,17 m/s (dérive 0,5 cm) ;
- Run : déclarée 4,54 m/s, mesurée 4,54 m/s (dérive 0,9 cm).

Les 1,96 m/s relevés plus tôt venaient d'une heuristique sur la cheville, pas des semelles.

### Courbes et vidéo

- `RAW=<fichier.json> node tools/record-avatar-motion.mjs <label> <url> <dossier>` enregistre le parcours (profil, 3/4, dos, virages, tir) et vide les échantillons de chaque image.
- `python3 tools/plot-feet.py avant.json apres.json out.png` en tire :
  - la hauteur de semelle ;
  - le glissement au sol ;
  - l'enfoncement ;
  - l'écart latéral entre les pieds.

## Vérifications

- `avatarAsset.test.ts` vérifie le fichier livré :
  - poids ≤ 3 Mo, clips présents, maillage entièrement skinné, os des yeux ;
  - ≤ 20k triangles, ≤ 6k pour les locks ;
  - attributs des locks présents, pieds au sol, face +Z ;
  - vitesses naturelles à ±10 % de la mesure. Contrôle : une valeur fausse fait bien échouer le test.
- `avatarAsset.test.ts`, jambes et pieds :
  - sur un cycle de Walk et de Run : écart entre les chevilles ≥ 0,75 × la largeur des hanches, cheville à ≥ 6 cm de la ligne médiane, genou au plus 2 cm à l'intérieur de la ligne hanche-cheville ;
  - Idle : écart de 0,9 à 1,4 × les hanches, décalage avant-arrière ≤ 8 cm, ouverture des pointes ≤ 10° ;
  - semelles à ±1 cm du sol : jamais enfoncées, jamais en l'air à l'arrêt ;
  - glissement d'un pied posé < 2 cm ;
  - talon et pivot trouvés sur le sol.
  Sur le GLB de l'étape 2, ces tests échouaient.
- `footLock.test.ts` (17), `legIk.test.ts`, `leanFeet.test.ts`, `frameOrder.test.ts` : la logique runtime des pieds.
- `e2e/phase2.spec.ts` : passage Idle → Walk → Run → Idle en jeu, captures, et fallback quand le GLB est bloqué.
- Previews : `avatar-preview.html?clip=Walk&t=0.25&view=sheet`, `&blink=0.03`, `?variant=v1` ; `node tools/render-avatar-poses.mjs <dossier> /models/gatta-avatar.glb "Walk:0.25,Run:0.5" sheet`.

## Posture et tir (phase 6.B, 2026-12-18)

- **Posture.** Le contrat est vérifié par `avatarAsset.test.ts` (« posture in the side view »), à partir de
  `src/game/avatar/posture.ts` :
  - en idle, buste entre −1° et 5°, épaules au-dessus des hanches, chevilles 1 à 8 cm derrière les hanches,
    CG au moins 5 cm à l'intérieur de l'appui ;
  - en marche, buste vertical à 0–8° ; en course, 4–15° vers l'avant, jamais en arrière ;
  - pour les 8 poses du menu, buste au-delà de −2°, avec le CG dans l'appui pour une pose statique et entre
    les pieds pour une pose en foulée.

  Le réglage se fait dans `IDLE_STANCE` (`behind`, `lean`) de `build_avatar_human.py`.

  Pour mesurer : `node tools/measure-posture.mjs [glb] [Clip:s,...]`. Pour voir la ligne d'aplomb :
  `PLUMB=1 node tools/render-avatar-poses.mjs <out> /models/gatta-avatar.glb "Idle:0.07" side`.
- **Retouches après le mixer.** L'`AnimationMixer` de three.js n'écrit pas un os dont la valeur animée n'a pas
  changé (clé tenue, clip bloqué en fin). Toute retouche procédurale de ces os (IK des jambes, descente du
  bassin, regard) doit passer par le `poseGuard` de `GltfAvatar`, qui remet la pose animée en place avant
  `mixer.update`. Sans lui, la retouche s'additionne d'image en image (voir findings.md).
- **Vérification du tir en jeu :** `RAW=<json> [VIEW=profile] node tools/record-shots.mjs <label>`. Le script
  donne, pour chaque tir : la hauteur du pied par rapport au genou, l'angle minimal du genou et le nombre
  d'images où le genou plie vers l'arrière.

## Sol visible et harmonie du corps (phase 6.B, 2026-12-18)
- **Sol visible.** Le sol physique est à y = 0 ; les dalles visibles sont plus hautes : 1 cm sur la place, 2,6 à
  3,5 cm sur le terrain et les emblèmes.
  - `world/surface.ts` (`groundSurfaceAt(x, z)`) renvoie le dessus de la dalle sous un point.
  - `City` le branche sur `playerState.surfaceAt`.
  - `GltfAvatar` monte la racine au-dessus du sol, de 8 cm au plus, avec un lissage, et verrouille chaque pied
    sur le sol sous son talon et sous son avant.
  - Si l'on ajoute une dalle au monde, il faut aussi l'ajouter dans `groundParts` ou `courtSurfaceParts`.
- **Mesurer dans le jeu :**
  - `node tools/measure-feet-ingame.mjs [out.json] [glb]`, sur un serveur de dev lancé ;
  - `ONLY=spawn,emblem` limite les endroits ;
  - `SHOTS=dossier` enregistre des gros plans des pieds ;
  - `NOFIX=1` coupe la recherche du sol, pour reproduire le défaut ;
  - le test e2e correspondant est `e2e/feet-ground.spec.ts`.
- **Harmonie haut/bas.** `node tools/measure-body.mjs [glb]` affiche la luminance des tissus et les largeurs
  épaules et cuisses. Les seuils sont testés dans `avatarAsset.test.ts` :
  - rapport manches/cargo entre 3,5 et 7 ;
  - plis du cargo/cargo entre 0,3 et 0,6 ;
  - rapport épaules/cuisses entre 1,05 et 1,18.
  - Tous les vêtements partagent `CLOTH` dans `toonify.ts`, testé dans `toonify.test.ts`.
