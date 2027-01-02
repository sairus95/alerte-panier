# Données d’Alerte Panier

Branche mise à jour automatiquement par le workflow « Données partagées ». Ne pas modifier à la main.

- `eu/alertes.json` : alertes européennes des 12 derniers mois. Safety Gate (produits non alimentaires
  dangereux, Commission européenne, CC0 1.0) et RASFF (alertes alimentaires, Commission européenne).
- `monde/alertes.json` : rappels officiels des 12 derniers mois au Canada (gouvernement du Canada, Licence du
  gouvernement ouvert – Canada), aux États-Unis (FDA et CPSC, domaine public), au Royaume-Uni (Food
  Standards Agency, Open Government Licence v3.0), en Australie (Food Standards Australia New Zealand, CC BY 4.0,
  textes extraits des avis) et en Nouvelle-Zélande (Source :
  Ministry for Primary Industries, licence CC BY 4.0, textes extraits des avis).
- `codes/alertes.json` : index des codes-barres des alertes européennes et hors UE ci-dessus (même source,
  même licence), lu par la veille Android d’Alerte Panier application fermée.
- `off/catalogue-fr.tsv.gz` : produits vendus en France les plus scannés d'Open Food Facts (code, nom, marque,
  quantité), chaque lundi. Open Database License (ODbL) ; © les contributeurs d'Open Food Facts. Fichier
  séparé des rappels : ce n'est pas une source de rappel.
