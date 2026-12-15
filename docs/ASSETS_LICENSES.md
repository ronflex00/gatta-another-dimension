# Assets et licences

| Asset | Source | Auteur | Licence | Notes |
|---|---|---|---|---|
| `public/models/gatta-avatar.glb` (V2 riggée et animée) ; variantes `public/models/variants/*` (locales, non versionnées) | Générés par `npm run assets:build` (`tools/blender/build_avatar.py`, Blender 5.3.1 en ligne de commande, puis gltf-transform) | Code écrit pour ce projet (Gatta + Claude Code) | Même licence que le dépôt | Aucun asset tiers, aucune image ni mesh générés par IA. Personnage, vêtements, graphiques et animations originaux (clips construits par code), sans marque réelle. |
| Polices Barlow Condensed, Space Grotesk, IBM Plex Mono | Paquets npm `@fontsource/*` (auto-hébergées) | Jeremy Tribby / Florian Karsten / IBM | SIL Open Font License 1.1 | Servies depuis le bundle, sans CDN Google. |
| Avatar procédural provisoire, décor de test | Code (`src/game/`) | Projet | Même licence que le dépôt | Primitives three.js. |
| Quartier « Urban Rebellion » : bâtiments, sol, mobilier, câbles, terrain (placeholder), pigeons, passants, nuages, fumée, feuilles | Code (`src/game/world/*.ts`, géométrie et couleurs générées au chargement) | Projet | Même licence que le dépôt | Aucun asset tiers ni généré par IA ; formes primitives (boîtes, cylindres, icosaèdres) et textures canvas dessinées par le code. |
| Enseignes néon (noms de rubriques, noms de boutiques inventés, « GATTA STREETBALL ») et street art (tags, motifs) | Canvas 2D procédural (`Decals.tsx`, `signs.ts`, `streetArt.ts`) | Projet | Même licence que le dépôt | Noms originaux ; une liste de marques réelles interdites est vérifiée par les tests. Typographies : les polices OFL ci-dessus. |
