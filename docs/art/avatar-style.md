# Fiche de style — avatar de Gatta

Établie le 2026-12-14 avec le skill `create-game-assets`, à partir de la direction donnée par Gatta pour la Phase 2. Le personnage est **entièrement original**, généré par script (Blender en ligne de commande). Il n'y a ni asset tiers, ni image générée par IA.

## 1. Cadre technique (verrouillé)

| Point | Valeur |
|---|---|
| Moteur / rendu | three.js r187 via React Three Fiber, `MeshToonMaterial` 3 tons + contour par coque inversée |
| Caméra | 3e personne, distance de 2,6 à 9 m, fov 55°. L'avatar occupe de 15 à 45 % de la hauteur de l'écran |
| Échelle | 1 unité = 1 m. Taille ≈ 1,76 m sans les locks |
| Origine / orientation | Origine entre les pieds, au sol. Le personnage regarde vers **+Z** dans le glTF (−Y dans Blender) |
| Pose de référence | A-pose (bras à environ 35° du corps) pour le rig |
| Budget | ≤ 20 k triangles au total, dont ≤ 6 k pour les locks. GLB ≤ 3 Mo |
| Textures | Aucune : couleurs plates par matériau, nommées `toon_<rôle>` |
| Format | GLB (glTF 2.0) par variante. La source est le script `tools/blender/build_avatar.py` |

## 2. Système visuel

- **Formes** : volumes ronds et lisibles pour le corps, lignes nettes pour les vêtements. Le haut est oversize, la taille marquée par l'ourlet, les jambes droites et les chaussures volumineuses. La silhouette se reconnaît à trois éléments : **la masse des locks, le haut ample et les chaussures épaisses**.
- **Proportions** : environ 7 têtes (tête ≈ 0,25 m). Tête légèrement agrandie (style anime), menton fin, épaules larges dans le vêtement, mains simplifiées.
- **Valeurs** : la peau sombre et chaude contre le vêtement clair ou saturé. Les locks sont la valeur la plus sombre du personnage, et le contour (`#111116`) sépare tout du décor.
- **Lumière** : clé chaude venant du haut et de l'avant droit, comme le soleil du jeu. La rampe toon a 3 paliers (ombre 27 %, moyen 63 %, lumière 100 %).
- **Contour** : coque inversée noire, épaisseur constante d'environ 1 à 1,5 cm en monde. Pas de contour sur les petits éléments du visage (yeux, sourcils, bouche), qui sont déjà sombres.
- **Animation** : démarche décontractée et assurée. Les locks suivent avec un léger retard (mouvement secondaire), sans rebond caricatural.
- **Exclusions** : aucun logo ni marque réelle, pas de texte sur les vêtements, pas de dreadlocks « tubes identiques », pas d'afro.

## 3. Palette (rôles)

| Rôle | Couleur |
|---|---|
| Peau (base) | `#5C3522` |
| Peau (lèvres / ombre du nez) | `#3F2216` |
| Locks | `#1B130E` |
| Cuir chevelu / racines | `#24170F` |
| Yeux : blanc · iris · pupille · reflet | `#F4EDE2` · `#3A2414` · `#0B0807` · `#FFFFFF` |
| Sourcils | `#120C09` |
| Rouge projet | `#EF3E42` |
| Encre | `#111116` |
| Crème | `#FFF4E6` |
| Jaune | `#F7C843` |
| Cyan | `#5BBEC8` |
| Métal (chaîne, bague) | `#C9C3B8` (plat, sans reflet) |

## 4. Visage

- Yeux grands et en amande, posés à mi-hauteur de la tête et légèrement espacés. Blanc + iris brun foncé + pupille + **un reflet blanc** : c'est lui qui rend le regard vivant.
- **Sourcils épais et marqués**, légèrement inclinés : l'expression est confiante.
- Nez court et discret (une petite forme d'ombre), bouche en trait fin, oreilles petites, en partie cachées par les locks.
- Clignement : les yeux s'écrasent verticalement sur environ 120 ms, toutes les 3 à 6 s (géré au runtime).

## 5. Locks freeform

- **38 locks** de longueur, d'épaisseur et de torsion variables, du menton jusqu'aux épaules. Certaines sont fines, d'autres épaisses, quelques-unes **fusionnées par paires**.
- Construction : chaque lock suit un chemin généré pas à pas (gravité + bruit + répulsion de la tête, du visage et du cou), puis devient un tube à **6 côtés** dont le rayon varie le long de la mèche (petits renflements, pointe arrondie).
- Les racines partent d'une calotte de cuir chevelu propre, découpée suivant une naissance des cheveux nette : front dégagé, tempes, nuque.
- Le visage reste dégagé : les mèches de devant tombent sur les côtés et ne descendent jamais devant les yeux.
- Mouvement secondaire (après le choix de la variante) : une valeur stockée par sommet va de 0 à la racine à 1 à la pointe, pour une oscillation pondérée côté GPU.

## 6. Variantes de tenue

| | V1 « Street Red » | V2 « Varsity Night » | V3 « Tech Cyan » |
|---|---|---|---|
| Haut | Hoodie oversize rouge, poche kangourou, cordons crème, capuche dans le dos | Bomber/varsity noir ouvert : col, poignets et ourlet crème rayés jaune. Tee crème avec graphique géométrique original (rouge et encre) | Veste technique cyan ouverte, empiècements encre, sur un hoodie noir (capuche et ourlet visibles) |
| Bas | Cargo noir : poches latérales et sangles pendantes | Jogger anthracite resserré aux chevilles | Pantalon technique noir fuselé, liseré cyan |
| Chaussures | Montantes blanches, col et talon rouges, semelle crème | Chunky crème et encre, semelle épaisse avec liseré jaune | Basses noires, semelle blanche, détail cyan |
| Accessoires | Sac bandoulière noir, chaîne fine | Chaîne fine, bague | Écouteurs autour du cou, bague |

## 7. Liste des pièces (objets Blender, nommées pour le rig)

`Head`, `Face_*` (yeux, sourcils, nez, bouche), `Ears`, `Scalp`, `Locks`, `Neck`, `Hands`, `Top_*`, `Bottom_*`, `Shoes_*`, `Acc_*`.

## 8. Contrôle qualité (avant validation)

1. Triangles comptés par le script : ≤ 20 k au total et ≤ 6 k pour les locks.
2. Rendus de face, de profil, de dos et de 3/4 dans le moteur cible (toon + contour), regardés un par un :
   - locks irrégulières, ni raides ni en pics ;
   - aucune mèche devant les yeux, rien qui traverse le visage, le cou ou les épaules ;
   - proportions d'environ 7 têtes, pieds au sol, regard vers +Z.
3. GLB ≤ 3 Mo, sans texture, matériaux `toon_*` reconnus par le chargeur.
4. Provenance consignée dans `docs/ASSETS_LICENSES.md`.
