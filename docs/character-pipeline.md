# Pipeline personnage

Avatar livré : variante **V2** (bomber noir, t-shirt graphique crème, jogger, sneakers chunky), choisie le 2026-12-14.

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
