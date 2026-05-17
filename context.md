Objectif : crée une app offline, de collecte de donnée terrain 
Nom de l'app : Zamar Field
- Initialsier un splashscreen system (image et texte, on aura un logo svg)
Features :
- Caméra/vidéo : mode photo, vidéo et interview (enregistrement audio + video possible en meme temps (facultatif))
- enregitrer des données terrains tres rapidement, gps loc auto, ajout dimage, quelques champs, notes etc.

Stack :
- RN paper
- Sqlite local database
- Maplibre gl mobile ?
- react-native-safe-area-context et insets pour le header top ou la barre d'onglet en bas

J'imagine bien un layout en mode sombre deja (bleu nuit ?), en mode la page principale c'est une map, et ona 2 autres onglets, un pour les données terrain et un pour la caméra mode.

sur la map en mode, on aurait a chaque ajout d'interview/formulaire un lmarqueur puis en cliqant on a un zoom (satellite mode qui sactive) + panel auto open qui montre les data (avec edition/suppresion possible aussi)

