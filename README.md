# SNTECH — Moteur ouvert

Cours interactif 3D sur le moteur de voiture, en français, sous la marque SNTECH.
Premier chapitre : 8 leçons animées (quatre temps, deux temps, quatre cylindres, distribution variable, diesel, rotatif, refroidissement, graissage), avec pièces annotées, étapes, quiz et mode classe.

## Lancer

```bash
npm install
npm run build   # produit dist/index.html (page unique autonome)
```

Le build est une page HTML unique (three.js et styles inclus) : elle fonctionne hors ligne et se dépose telle quelle sur n’importe quel hébergement statique.

## Structure

- `src/lessons.js` — textes des leçons, pièces, étapes, quiz
- `src/parts.js` — géométrie des pièces
- `src/engine3d.js` — scène three.js, caméra, étiquettes, animation
- `src/main.js` — interface, onglets, sommaire, scores locaux
- `src/style.css` + `replica/design/tokens.json` — charte (papier quadrillé, filets, rouge brique)

## Crédits

D’après le cours « Spark to Wheels » de Dilum Sanjaya, publié sous licence MIT.
Textes français, modèles 3D et interface : SNTECH DIGITAL.
