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

## Vérifications

- `avatarAsset.test.ts` vérifie le fichier livré :
  - poids ≤ 3 Mo, clips présents, maillage entièrement skinné, os des yeux ;
  - ≤ 20k triangles, ≤ 6k pour les locks ;
  - attributs des locks présents, pieds au sol, face +Z ;
  - vitesses naturelles à ±10 % de la mesure. Contrôle : une valeur fausse fait bien échouer le test.
- `e2e/phase2.spec.ts` : passage Idle → Walk → Run → Idle en jeu, captures, et fallback quand le GLB est bloqué.
- Previews : `avatar-preview.html?clip=Walk&t=0.25&view=sheet`, `&blink=0.03`, `?variant=v1` ; `node tools/render-avatar-poses.mjs <dossier> /models/gatta-avatar.glb "Walk:0.25,Run:0.5" sheet`.
