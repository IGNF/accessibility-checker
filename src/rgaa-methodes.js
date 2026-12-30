/**
 * Aides à l'audit manuel des 106 critères RGAA 4.1 : méthodes, parcours de vérification
 * et indices d'applicabilité tirés de l'inventaire des pages (`pageFeatures.inventaire`).
 *
 * Ces fiches orientent la revue ; seuls les tests officiels font foi :
 * https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/
 * Elles ne valent pas pour le RGAA 5 (numérotation et contenus différents).
 */

export const URL_TESTS_RGAA_4_1 = 'https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/';
export const lienTestsOfficiels = (critere) => `${URL_TESTS_RGAA_4_1}#${critere}`;

const LECTEUR = 'lecteur d’écran (NVDA + Firefox ou VoiceOver + Safari)';
const SANS_CSS = 'désactiver les styles (extension Web Developer ou menu Affichage > Style de la page > Aucun style)';

/** Méthode de vérification manuelle résumée, par critère. */
export const METHODES_MANUELLES = {
  '1.1': 'Lister les images (img, svg, role="img", input image, area, canvas) et vérifier que chaque image porteuse d’information a une alternative (alt, aria-label, aria-labelledby, title).',
  '1.2': 'Pour chaque image décorative : alt="" sans title, ou aria-hidden="true" (svg), ou image CSS. Vérifier au ' + LECTEUR + ' qu’elle n’est pas annoncée.',
  '1.3': 'Comparer l’alternative de chaque image informative à l’information qu’elle porte dans son contexte (lien, bouton, graphique) ; une alternative courte et équivalente suffit.',
  '1.4': 'Repérer les CAPTCHA et images-test ; leur alternative doit indiquer leur nature et leur fonction (ex. « Code de sécurité à recopier »), pas leur contenu.',
  '1.5': 'Pour chaque CAPTCHA, vérifier qu’une autre forme (audio, question logique, contact) permet d’accéder à la fonction.',
  '1.6': 'Repérer les images complexes (cartes, graphiques, schémas, infographies) et vérifier qu’une description détaillée existe : texte adjacent, lien, aria-describedby ou longdesc.',
  '1.7': 'Lire chaque description détaillée : elle doit restituer toute l’information de l’image (données, tendances, légende).',
  '1.8': 'Repérer les images contenant du texte (bannières, boutons, logos hors cas particuliers) ; un texte stylé en CSS pourrait-il les remplacer ?',
  '1.9': 'Pour chaque image légendée : figure/figcaption avec role="figure" et aria-label (ou équivalent) reliant la légende à l’image.',
  '2.1': 'Vérifier l’attribut title de chaque iframe/frame (inspecteur ou ' + LECTEUR + ').',
  '2.2': 'Comparer le title de chaque cadre à son contenu réel (ex. « Carte interactive », pas « iframe »).',
  '3.1': 'Chercher les informations données par la seule couleur (champs en erreur, liens, légendes de carte, statuts, graphiques) ; vérifier un autre moyen (texte, forme, motif). Tester en niveaux de gris.',
  '3.2': 'Mesurer les textes non testés automatiquement (sur image, dégradé, survol, focus, états révélés) avec Colour Contrast Analyser : 4,5:1, ou 3:1 pour le texte large.',
  '3.3': 'Mesurer le contraste des composants (bordures de champs, icônes, boutons, focus) et des éléments graphiques porteurs d’information avec leur fond : 3:1.',
  '4.1': 'Pour chaque média pré-enregistré, vérifier la présence d’une transcription textuelle (audio seul) ou d’une audiodescription ou transcription (vidéo).',
  '4.2': 'Lire la transcription ou écouter l’audiodescription : elle doit restituer toute l’information du média.',
  '4.3': 'Lancer chaque vidéo avec son : vérifier la présence de sous-titres synchronisés (track kind="captions" ou incrustés).',
  '4.4': 'Comparer les sous-titres aux dialogues et sons utiles : complets, synchronisés, locuteurs identifiés.',
  '4.5': 'Pour chaque vidéo dont l’image porte une information non dite, vérifier une audiodescription synchronisée ou une version audiodécrite.',
  '4.6': 'Écouter l’audiodescription : elle doit décrire les informations visuelles nécessaires.',
  '4.7': 'Vérifier qu’un texte adjacent identifie chaque média (titre, sujet).',
  '4.8': 'Pour chaque média non temporel (animation, applet, objet interactif), vérifier une alternative accessible.',
  '4.9': 'Comparer l’alternative au contenu et aux fonctions du média non temporel.',
  '4.10': 'Ouvrir la page son activé : tout son lancé automatiquement plus de 3 secondes doit pouvoir être arrêté ou coupé.',
  '4.11': 'Utiliser les contrôles de chaque lecteur au clavier seul et à la souris : lecture, pause, volume, sous-titres.',
  '4.12': 'Utiliser chaque média non temporel au clavier seul et à la souris.',
  '4.13': 'Utiliser chaque lecteur au ' + LECTEUR + ' : contrôles annoncés avec leur nom et leur état, ou alternative compatible.',
  '5.1': 'Repérer les tableaux complexes (en-têtes sur plusieurs niveaux) et vérifier un résumé (caption, aria-describedby ou texte associé).',
  '5.2': 'Lire le résumé de chaque tableau complexe : il doit expliquer sa structure.',
  '5.3': 'Désactiver les styles et vérifier que le contenu linéarisé des tableaux de mise en forme reste compréhensible.',
  '5.4': 'Pour chaque tableau de données titré, vérifier que le titre est dans caption, ou relié par aria-labelledby ou aria-label.',
  '5.5': 'Vérifier que le titre de chaque tableau de données décrit son contenu.',
  '5.6': 'Vérifier que chaque en-tête de ligne et de colonne est un th (ou role="rowheader"/"columnheader").',
  '5.7': 'Pour les tableaux complexes, vérifier scope, ou id/headers, sur les en-têtes et cellules ; écouter au ' + LECTEUR + ' l’annonce des en-têtes.',
  '5.8': 'Pour chaque tableau de mise en forme (role="presentation"), vérifier l’absence de caption, th, thead, tfoot, scope, headers, summary.',
  '6.1': 'Lire l’intitulé de chaque lien avec son contexte (phrase, titre, liste) : on doit comprendre sa destination ; repérer les « En savoir plus » ambigus.',
  '6.2': 'Vérifier que chaque lien a un nom accessible non vide (liens image, icône, SVG).',
  '7.1': 'Parcourir les composants JavaScript (menus, onglets, modales, accordéons, carte) au ' + LECTEUR + ' : rôle, nom et état annoncés et mis à jour.',
  '7.2': 'Si un composant dispose d’une alternative accessible, vérifier qu’elle offre les mêmes fonctions.',
  '7.3': 'Utiliser chaque composant au clavier seul (Tab, Maj+Tab, Entrée, Espace, flèches, Échap) et au pointeur : tout doit être atteignable et activable.',
  '7.4': 'Repérer les changements de contexte (soumission à la sélection, redirection, ouverture) déclenchés sans bouton : l’utilisateur doit être averti ou en avoir le contrôle.',
  '7.5': 'Déclencher les messages de statut (résultats de recherche, confirmation, erreurs, chargement) : ils doivent être annoncés au ' + LECTEUR + ' sans déplacer le focus (role="status", "alert", "log").',
  '8.1': 'Vérifier la présence de <!DOCTYPE html> en tête du code source.',
  '8.2': 'Valider le code source généré (validateur W3C Nu) : balises fermées, attributs valides, id uniques, imbrications correctes.',
  '8.3': 'Vérifier l’attribut lang de l’élément html.',
  '8.4': 'Vérifier que la valeur de lang correspond à la langue principale de la page (fr pour le français).',
  '8.5': 'Vérifier la présence d’un élément title non vide.',
  '8.6': 'Vérifier que le titre de la page identifie son contenu et le site (ex. « Recherche – Cartes.gouv.fr »), y compris après soumission d’un formulaire ou une erreur.',
  '8.7': 'Repérer les passages en langue étrangère (mots, citations, liens « English ») et vérifier un attribut lang sur leur conteneur.',
  '8.8': 'Vérifier que chaque code de langue est valide (ISO 639) et correspond à la langue du passage.',
  '8.9': 'Repérer les balises sémantiques détournées pour la mise en forme : br successifs, titres pour le style, listes ou tableaux pour la mise en page.',
  '8.10': 'Pour les contenus en langue de sens inverse (arabe, hébreu), vérifier l’attribut dir.',
  '9.1': 'Afficher le plan des titres (extension HeadingsMap ou ' + LECTEUR + ') : un titre h1, hiérarchie logique, titres pertinents, aucun texte visuellement titre non balisé.',
  '9.2': 'Vérifier les zones header, nav, main (unique), footer ou leurs rôles ARIA, et leur contenu.',
  '9.3': 'Repérer les contenus présentés en liste (menus, puces, étapes, fil d’Ariane) : ul/ol/dl ou role="list"/"listitem".',
  '9.4': 'Repérer les citations : blockquote pour les blocs, q pour les citations en ligne.',
  '10.1': 'Vérifier l’absence d’attributs de présentation (align, bgcolor, font, width en HTML) et de mise en forme par espaces ou br.',
  '10.2': SANS_CSS + ' : le contenu porteur d’information (images CSS, pictogrammes, contenus générés par ::before) doit rester présent.',
  '10.3': SANS_CSS + ' : l’ordre de lecture doit rester compréhensible.',
  '10.4': 'Zoomer le texte à 200 % (Firefox : Affichage > Zoom > Zoom texte seulement) : aucun texte tronqué, masqué ou superposé.',
  '10.5': 'Dans le code CSS, vérifier que chaque couleur de texte définie s’accompagne d’une couleur de fond (et inversement), pour l’héritage et les modes de contraste.',
  '10.6': 'Repérer les liens dans du texte : ils doivent se distinguer autrement que par la couleur (soulignement), ou avoir un contraste de 3:1 avec le texte et un indice au focus ou survol.',
  '10.7': 'Tabuler dans toute la page, y compris dans les modales et menus : l’indicateur de focus doit toujours être visible et suffisamment contrasté.',
  '10.8': 'Comparer le contenu masqué (display:none, aria-hidden, hors écran) et son usage : rien d’utile ne doit être caché aux technologies d’assistance par erreur.',
  '10.9': 'Chercher les informations données par la seule forme, taille ou position (« cliquez sur le bouton rond », « voir à droite ») ; vérifier un autre moyen.',
  '10.10': 'Pour chaque information donnée par la forme, taille ou position, vérifier que l’alternative est restituée aux technologies d’assistance.',
  '10.11': 'Afficher la page à 320 px de large (mode responsive) puis à 256 px de haut : pas de défilement dans les deux sens, aucune perte d’information ou de fonction.',
  '10.12': 'Appliquer le bookmarklet « Text spacing » (hauteur de ligne 1,5, paragraphes 2, lettres 0,12, mots 0,16) : aucun texte tronqué ni superposé.',
  '10.13': 'Faire apparaître les infobulles et contenus au survol ou focus : ils doivent pouvoir être masqués (Échap), survolés et rester affichés tant que nécessaire.',
  '10.14': 'Vérifier que les contenus affichés en CSS au survol (:hover) le sont aussi au focus clavier, et inversement.',
  '11.1': 'Vérifier que chaque champ a une étiquette (label, aria-label, aria-labelledby, title) ; tester les champs révélés par interaction.',
  '11.2': 'Lire chaque étiquette : elle doit indiquer la fonction et le format attendu ; le nom accessible doit contenir l’étiquette visible.',
  '11.3': 'Comparer les étiquettes des champs de même fonction sur plusieurs pages (recherche, courriel) : elles doivent être identiques.',
  '11.4': 'Vérifier visuellement, y compris au zoom, que chaque étiquette est accolée à son champ.',
  '11.5': 'Repérer les champs de même nature (adresse, date, boutons radio d’une même question) : ils doivent être regroupés (fieldset ou role="group"/"radiogroup").',
  '11.6': 'Vérifier que chaque regroupement a une légende (legend, aria-labelledby).',
  '11.7': 'Lire chaque légende : elle doit décrire le regroupement (la question posée).',
  '11.8': 'Pour les listes de choix longues (select), vérifier les optgroup avec label pertinents.',
  '11.9': 'Lire l’intitulé de chaque bouton de formulaire (texte, value, aria-label) : il doit indiquer l’action.',
  '11.10': 'Soumettre les formulaires vides ou mal remplis : champs obligatoires et formats indiqués avant la saisie, erreurs identifiées en texte et reliées aux champs.',
  '11.11': 'Pour chaque erreur de saisie, vérifier qu’un message suggère la correction (format, exemple, valeurs possibles).',
  '11.12': 'Pour les formulaires qui modifient ou suppriment des données ou ont une portée financière ou juridique : étape de vérification, confirmation ou annulation possible.',
  '11.13': 'Pour les champs sur l’utilisateur (nom, courriel, adresse, téléphone), vérifier un attribut autocomplete valide.',
  '12.1': 'Vérifier au moins deux systèmes de navigation parmi : menu, moteur de recherche, plan du site.',
  '12.2': 'Comparer plusieurs pages : menus et barres de navigation au même endroit et dans le même ordre.',
  '12.3': 'Ouvrir le plan du site : liens fonctionnels, représentatifs de l’architecture et à jour.',
  '12.4': 'Vérifier que le lien vers le plan du site est au même endroit et accessible de la même façon sur chaque page.',
  '12.5': 'Vérifier que le moteur de recherche est au même endroit et accessible de la même façon sur chaque page.',
  '12.6': 'Vérifier les régions (header, nav, main, footer, role="search") ou liens d’évitement permettant d’atteindre ou d’éviter chaque zone.',
  '12.7': 'Tabuler dès l’arrivée : un lien d’évitement vers le contenu principal doit être le premier élément, visible au focus et fonctionnel.',
  '12.8': 'Tabuler dans la page : l’ordre doit suivre l’ordre visuel et logique, y compris à l’ouverture de modales et de menus.',
  '12.9': 'Tabuler dans chaque composant (carte, lecteur, modale, iframe) : on doit pouvoir en sortir au clavier.',
  '12.10': 'Tester les raccourcis à une touche (documentation, touches des lettres sur la page) : désactivables, modifiables ou actifs seulement au focus.',
  '12.11': 'Vérifier que les contenus apparaissant au survol, focus ou activation (sous-menus, infobulles) sont atteignables au clavier.',
  '13.1': 'Repérer les limites de temps (déconnexion de session, rafraîchissement, carrousel) : arrêt, ajustement ou prolongation possible.',
  '13.2': 'Vérifier qu’aucune nouvelle fenêtre ou pop-up ne s’ouvre sans action de l’utilisateur (chargement, focus).',
  '13.3': 'Lister les documents en téléchargement (PDF, Office) et vérifier pour chacun qu’il est accessible (balisage, ordre de lecture, alternatives) ou qu’une version accessible existe.',
  '13.4': 'Comparer chaque version accessible au document d’origine : même information.',
  '13.5': 'Repérer les contenus cryptiques (émojis, art ASCII, abréviations, symboles) : une alternative doit les expliciter (title, texte, abbr).',
  '13.6': 'Vérifier que l’alternative de chaque contenu cryptique est pertinente.',
  '13.7': 'Repérer les flashs et changements brusques de luminosité : moins de 3 par seconde ou surface suffisamment petite (outil PEAT).',
  '13.8': 'Repérer les contenus en mouvement ou clignotants (carrousels, animations, GIF) : pause, arrêt ou masquage possible s’ils durent plus de 5 secondes.',
  '13.9': 'Faire pivoter l’écran (mobile ou outils de développement) : contenu consultable en portrait et en paysage.',
  '13.10': 'Repérer les gestes complexes (pincer, glisser à plusieurs doigts, tracé) : un geste simple doit offrir la même fonction (boutons de zoom de carte, flèches).',
  '13.11': 'Vérifier que les actions au pointeur se déclenchent au relâchement (mouseup/click), ou peuvent être annulées.',
  '13.12': 'Repérer les fonctions déclenchées par le mouvement de l’appareil (secouer, incliner) : alternative par l’interface et désactivation possible.'
};

/** Moyens conseillés pour préparer la revue ; un même critère peut relever de plusieurs parcours. */
export const PARCOURS_VERIFICATION = {
  observation: {
    libelle: 'Observation de la page',
    description: 'Lire et comparer les contenus ou essayer les formulaires dans le navigateur.',
    criteres: [
      '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '2.2', '3.1', '4.7', '4.8', '4.9',
      '5.2', '5.5', '6.1', '7.2', '7.4', '8.4', '8.6', '8.8', '9.1', '10.6', '10.9',
      '11.2', '11.3', '11.4', '11.7', '11.8', '11.9', '11.10', '11.11', '11.12',
      '12.1', '12.2', '12.3', '12.4', '12.5', '13.1', '13.2', '13.5', '13.6', '13.8'
    ]
  },
  code: {
    libelle: 'Inspection du code',
    description: 'Utiliser l’inspecteur HTML/CSS du navigateur ou un validateur HTML.',
    criteres: [
      '1.1', '1.2', '1.3', '1.4', '1.6', '1.9', '2.1', '2.2', '5.1', '5.4', '5.6', '5.7', '5.8',
      '6.2', '7.1', '7.5', '8.1', '8.2', '8.3', '8.4', '8.5', '8.7', '8.8', '8.9', '8.10',
      '9.1', '9.2', '9.3', '9.4', '10.1', '10.5', '10.8', '11.1', '11.2', '11.5', '11.6',
      '11.8', '11.9', '11.10', '11.13', '12.6', '13.5'
    ]
  },
  affichage: {
    libelle: 'Réglages d’affichage',
    description: 'Changer le zoom, les dimensions, les styles ou l’espacement du texte.',
    criteres: ['3.1', '5.3', '10.2', '10.3', '10.4', '10.11', '10.12', '11.4', '13.9']
  },
  clavier: {
    libelle: 'Clavier seul',
    description: 'Vérifier la navigation et l’activation sans utiliser la souris.',
    criteres: [
      '4.11', '4.12', '7.3', '10.6', '10.7', '10.13', '10.14',
      '12.6', '12.7', '12.8', '12.9', '12.10', '12.11'
    ]
  },
  pointeur: {
    libelle: 'Pointeur : souris ou tactile',
    description: 'Tester le survol à la souris, les actions au clic ou les gestes sur écran tactile, selon le cas.',
    criteres: ['4.11', '4.12', '7.3', '10.6', '10.13', '10.14', '12.11', '13.10', '13.11']
  },
  lecteur: {
    libelle: 'Lecteur d’écran',
    description: 'Vérifier ce qui est annoncé par NVDA, VoiceOver ou un autre lecteur adapté.',
    criteres: [
      '1.1', '1.2', '1.9', '2.1', '4.13', '5.7', '6.2', '7.1', '7.5', '9.1',
      '10.8', '10.10', '11.1', '11.10', '12.6', '13.3'
    ]
  },
  mesure: {
    libelle: 'Outils de mesure',
    description: 'Mesurer les contrastes ou, si nécessaire, analyser les flashs avec un outil dédié.',
    criteres: ['3.2', '3.3', '10.6', '13.7']
  },
  medias: {
    libelle: 'Audio et vidéo',
    description: 'Prévoir une sortie audio pour vérifier les sons, sous-titres ou audiodescriptions.',
    criteres: ['4.1', '4.2', '4.3', '4.4', '4.5', '4.6', '4.10', '4.11', '4.13']
  },
  mobile: {
    libelle: 'Appareil mobile',
    description: 'Utiliser un téléphone ou une tablette pour les gestes et le mouvement ; l’émulation peut suffire pour l’orientation.',
    criteres: ['13.9', '13.10', '13.11', '13.12']
  },
  documents: {
    libelle: 'Documents à télécharger',
    description: 'Ouvrir les PDF ou fichiers bureautiques et contrôler leur accessibilité ou leur version de remplacement.',
    criteres: ['13.3', '13.4']
  }
};

/**
 * Libellés des catégories de `pageFeatures.inventaire` (custom-checks.js), au singulier et au pluriel.
 */
export const CATEGORIES_INVENTAIRE = {
  images: ['image', 'images'],
  captchas: ['CAPTCHA', 'CAPTCHA'],
  cadres: ['cadre (iframe, frame)', 'cadres (iframe, frame)'],
  mediasTemporels: ['média temporel (vidéo, audio, lecteur intégré)', 'médias temporels (vidéo, audio, lecteurs intégrés)'],
  mediasNonTemporels: ['média non temporel (object, embed)', 'médias non temporels (object, embed)'],
  tableauxDonnees: ['tableau de données', 'tableaux de données'],
  tableauxMiseEnForme: ['tableau de mise en forme', 'tableaux de mise en forme'],
  liens: ['lien', 'liens'],
  champs: ['champ de formulaire', 'champs de formulaire'],
  documents: ['document bureautique en téléchargement', 'documents bureautiques en téléchargement']
};

/**
 * Catégorie d'inventaire qui conditionne l'applicabilité d'un critère : si elle est absente
 * de toutes les pages analysées, le critère est probablement non applicable (NA), sous réserve
 * des contenus révélés par interaction et des pages hors échantillon.
 */
const APPLICABILITE = {
  1: 'images', 2: 'cadres', 6: 'liens', 11: 'champs',
  '1.4': 'captchas', '1.5': 'captchas',
  '4.1': 'mediasTemporels', '4.2': 'mediasTemporels', '4.3': 'mediasTemporels', '4.4': 'mediasTemporels',
  '4.5': 'mediasTemporels', '4.6': 'mediasTemporels', '4.7': 'mediasTemporels', '4.10': 'mediasTemporels',
  '4.11': 'mediasTemporels', '4.13': 'mediasTemporels',
  '4.8': 'mediasNonTemporels', '4.9': 'mediasNonTemporels', '4.12': 'mediasNonTemporels',
  '5.1': 'tableauxDonnees', '5.2': 'tableauxDonnees', '5.4': 'tableauxDonnees', '5.5': 'tableauxDonnees',
  '5.6': 'tableauxDonnees', '5.7': 'tableauxDonnees',
  '5.3': 'tableauxMiseEnForme', '5.8': 'tableauxMiseEnForme',
  '13.3': 'documents', '13.4': 'documents'
};

export const categorieApplicabilite = (critere) =>
  APPLICABILITE[critere] ?? APPLICABILITE[Number(String(critere).split('.')[0])] ?? null;

/**
 * Indice d'applicabilité d'un critère à partir des pages du rapport.
 * Retourne null si le critère ne dépend pas d'un type d'élément ou si aucune page n'a d'inventaire.
 */
export function indiceApplicabilite(critere, pages) {
  const categorie = categorieApplicabilite(critere);
  if (!categorie) return null;
  const inventaires = pages.map((p) => p.pageFeatures?.inventaire).filter(Boolean);
  if (!inventaires.length) return null;
  const total = inventaires.reduce((t, inv) => t + (inv[categorie] ?? 0), 0);
  const pagesConcernees = inventaires.filter((inv) => (inv[categorie] ?? 0) > 0).length;
  const [singulier, pluriel] = CATEGORIES_INVENTAIRE[categorie];
  if (!total) {
    return {
      naProbable: true,
      texte: `NA probable : aucun ${singulier} relevé au chargement des ${inventaires.length} page(s) — à confirmer (contenus révélés par interaction, pages hors échantillon)`
    };
  }
  return {
    naProbable: false,
    texte: `Applicable : ${total} ${total > 1 ? pluriel : singulier} sur ${pagesConcernees} page(s) sur ${inventaires.length}`
  };
}
