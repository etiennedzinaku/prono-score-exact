# Prono score exact

Site statique (HTML + CSS + JavaScript pur, aucun framework) qui prédit le score exact d'un match de foot.

**Entrées** pour chaque équipe : nom, matchs joués, victoires, nuls, défaites, buts marqués, buts encaissés (saison de championnat), et les 5 derniers matchs (buts marqués / encaissés).

**Sortie** : les 3 scores exacts les plus probables, 1N2, +/- 2,5 buts, les deux marquent, et la grille complète des scores.

## Les modèles
Mode **FIFA virtuel (RNG)** : un 11e modèle « Tirage RNG » (chaque match = tirage indépendant, probabilités estimées sur toute la saison) pèse le plus, la forme récente compte peu.

1. Poisson (Maher) – saison
2. Dixon-Coles – correction des petits scores
3. Poisson bivariée – corrélation entre les buts des deux équipes
4. Binomiale négative – surdispersion (gros scores)
5. Conway-Maxwell-Poisson – dispersion libre
6. Gamma-Poisson bayésien – saison en a priori, forme en mise à jour
7. Forme pondérée (EWMA) – 5 derniers matchs
8. Supériorité / total – points, différence de buts, forme
9. Mélange empirique – chaque score récent = un scénario
10. Monte-Carlo – 40 000 matchs simulés avec effet du score

Les grilles des 10 modèles sont moyennées (pondérées) pour donner le consensus.

## Mise en ligne sur GitHub Pages
1. Créer un dépôt et y mettre `index.html`, `style.css`, `models.js`, `app.js`.
2. Settings → Pages → Source : branche `main`, dossier `/ (root)`.
3. Le site est disponible à `https://etiennedzinaku.github.io/prono-score-exact/`.
