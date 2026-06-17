# PhoneStock-Ultra

Application de gestion professionnelle de stock de téléphonie.

L'application est mono-fichier (`index.html.html`) : il suffit de l'ouvrir dans
un navigateur. Toute la logique métier (authentification, stock, ventes, dettes,
import PDF, validation) vit dans `src/logic.js` et est consommée à la fois par
l'application (via `window.PhoneStockLogic`) et par les tests unitaires.

## Tests

Les tests unitaires couvrent la logique métier de `src/logic.js` avec
[Jest](https://jestjs.io/).

```bash
npm install        # installer les dépendances (Jest)
npm test           # lancer les tests
npm run test:coverage   # lancer les tests avec le rapport de couverture
```

La couverture est verrouillée à 100 % (statements, branches, functions, lines)
via `coverageThreshold` dans `package.json` ; toute régression fait échouer la
commande de couverture.
