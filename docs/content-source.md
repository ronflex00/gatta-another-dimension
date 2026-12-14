# Source de contenu (transmise par Gatta le 2026-12-14)

Document de préparation fourni par Gatta. **Rien ici n'est validé pour publication.** Chaque rubrique marquée « à confirmer » reste un TODO dans `src/data/portfolio.ts` tant que Gatta ne l'a pas validée.

Règles retenues :
- Ne rien inventer : ni métriques, ni clients, ni dates, ni niveau RNCP.
- Pas de jauges de compétences en % ; présenter par catégories, avec un renvoi vers les projets.
- Navigation recruteur : Présentation, Projets, Expériences, Compétences, CV, Contact.
- Contenu sous forme de données, rendu par React (pas dans les composants Three.js).
- Chromafilms : autorisation de présenter le projet et ses visuels à confirmer (confidentialité).
- Le CV PDF récent manque (à placer dans `public/cv/`).
- Le téléphone n'est pas publié.

Le texte intégral du document est transcrit dans `src/data/portfolio.ts` sous forme structurée, avec un champ `status: "draft" | "confirmed"` sur chaque entrée.
