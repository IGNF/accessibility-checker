/**
 * Spec Cypress : audite chaque URL avec axe-core (locale fr), exécute les
 * vérifications maison (doctype, reflow 320 px…) et mappe les violations vers
 * les critères RGAA 4.1. Collecte aussi des signalements heuristiques « à
 * vérifier », les caractéristiques de page (tests inter-pages) et, si --ai est
 * actif, les extraits soumis au tier IA. Sauf --no-interactions, la page est
 * ensuite réanalysée après ouverture des contenus dépliables, de chaque modale
 * et du menu à 320 px (src/interactions.js). Sauf --no-captures, chaque élément fautif
 * visible est capturé dans l'état qui l'a révélé (src/captures.js). Les résultats sont
 * remontés au processus Node via cy.task ; le seuil d'échec est appliqué par la CLI.
 */
import { mapRule, mapIncompleteRule, BEST_PRACTICE_RULES, AXE_EXPERIMENTAL_RULES } from '../../src/rgaa-mapping.js';
import {
  runCustomChecks,
  checkReflow,
  checkTextSpacing,
  restoreTextSpacing,
  collectFindings,
  collectPageFeatures,
  collectInternalLinks,
  collectAiExtracts,
  checkFormState
} from '../../src/custom-checks.js';
import {
  findConsentRefusal,
  findTriggers,
  describeTrigger,
  closeDialogs,
  violationKeys,
  newViolations
} from '../../src/interactions.js';
import { prepareCapture, contrastData, estCibleDePage } from '../../src/captures.js';
import { normaliserRedirectionHsts } from '../../src/navigation.js';
import frLocale from 'axe-core/locales/fr.json';

// Lecture synchrone nécessaire pour déclarer les tests et préparer les règles axe.
const conf = Cypress.expose('rgaa');
let identifiants;

// Charge le reste de la configuration avant les tests, sans journaliser les secrets.
before(() => {
  const cles = conf.login ? ['rgaa', 'RGAA_LOGIN_USER', 'RGAA_LOGIN_PASSWORD'] : ['rgaa'];
  cy.env(cles, { log: false }).then((valeurs) => {
    Object.assign(conf, valeurs.rgaa);
    identifiants = valeurs;
  });
});

const SETTLE_MS = 500; // laisse les transitions d'ouverture/fermeture se terminer

const AXE_OPTIONS = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  rules: {
    // Règles « best practice » rendues normatives par le RGAA (9.1, 9.2, 12.6)
    ...Object.fromEntries(BEST_PRACTICE_RULES.map((r) => [r, { enabled: true }])),
    // Règles expérimentales : activées, mais routées vers les signalements « à vérifier »
    ...Object.fromEntries(Object.keys(AXE_EXPERIMENTAL_RULES).map((r) => [r, { enabled: true }])),
    ...Object.fromEntries((conf.ignoreRules ?? []).map((r) => [r, { enabled: false }]))
  }
};

/** Convertit une violation (axe ou vérification maison) au format du rapport. */
function toViolation(v) {
  const { rgaa, theme } = mapRule(v.id);
  return {
    rule: v.id,
    impact: v.impact ?? 'minor',
    description: v.description,
    help: v.help,
    helpUrl: v.helpUrl,
    rgaaCriteria: rgaa,
    rgaaTheme: theme,
    nodes: v.nodes.slice(0, 20).map((n) => {
      const contrast = contrastData(n);
      return {
        target: n.target.join(' '),
        html: n.html.slice(0, 300),
        failureSummary: n.failureSummary,
        ...(contrast ? { contrast } : {})
      };
    }),
    nodeCount: v.nodes.length
  };
}

// Captures d'écran des occurrences de violation (preuves visuelles des rapports)
const SEVERITES = ['critical', 'serious', 'moderate', 'minor'];
const capturesFaites = new Map(); // empreinte d'occurrence → capture, réutilisée d'une page à l'autre
const capturesTentees = new WeakSet();
const capturesParPage = new WeakMap();
const capturesRevueParPage = new WeakMap();
let numeroCapture = 0;

/**
 * Capture PNG (base64) de la zone `clip`, en coordonnées du viewport de la page auditée,
 * ou null si la capture échoue. Passe par le protocole DevTools plutôt que cy.screenshot :
 * sous Electron, après un cy.screenshot, la fenêtre ne produit quasiment plus d'images,
 * ce qui fige les transitions CSS et requestAnimationFrame (modale restée transparente,
 * contenu jamais révélé) et fausse toutes les analyses suivantes, pages suivantes comprises.
 * Le runner affiche la page auditée réduite : la zone est convertie dans ses coordonnées
 * puis agrandie d'autant, pour une image à la taille réelle.
 */
function captureZone(clip) {
  const iframe = window.top.document.querySelector('iframe.aut-iframe');
  if (!iframe?.clientWidth) return cy.wrap(null, { log: false });
  const r = iframe.getBoundingClientRect();
  const echelle = r.width / iframe.clientWidth;
  const params = {
    format: 'png',
    clip: {
      x: r.left + clip.x * echelle,
      y: r.top + clip.y * echelle,
      // Demi-pixel de marge contre l'arrondi ; la taille réelle est relue dans le PNG
      width: (clip.width + 0.5) * echelle,
      height: (clip.height + 0.5) * echelle,
      scale: 1 / echelle
    }
  };
  const capture = Cypress.automation('remote:debugger:protocol', { command: 'Page.captureScreenshot', params })
    .then((res) => res?.data ?? null, () => null);
  return cy.wrap(capture, { log: false, timeout: 30000 });
}

/**
 * Capture les occurrences de violation pas encore traitées, dans l'état courant de la
 * page : à appeler juste après une analyse, avant de refermer le panneau ou la modale
 * qui les a révélées. Les plus graves passent en premier ; au plus `conf.captures.max`
 * nouvelles captures par page. Une occurrence identique (règle, cible, HTML, message)
 * déjà capturée sur une autre page réutilise le même fichier. Les défauts globaux à la
 * page (cible `html`) partagent une vue du haut de la page dans l'état courant, hors quota.
 */
function captureNew(page) {
  if (!conf.captures) return;
  cy.window({ log: false }).then((win) => {
    const aFaire = [];
    const globaux = [];
    const violations = [...page.violations].sort((a, b) => SEVERITES.indexOf(a.impact) - SEVERITES.indexOf(b.impact));
    for (const v of violations) {
      for (const n of v.nodes) {
        if (capturesTentees.has(n)) continue;
        capturesTentees.add(n);
        if (estCibleDePage(n.target)) { globaux.push(n); continue; }
        const cle = JSON.stringify([v.rule, n.target, n.html, n.failureSummary]);
        if (capturesFaites.has(cle)) n.capture = capturesFaites.get(cle);
        else aFaire.push({ v, n, cle });
      }
    }
    // Signalements « à vérifier » : une vue du premier élément ciblé suffit à trancher
    // le plus souvent (contraste sur fond d'image…), avec un quota distinct.
    const signalements = [];
    for (const f of page.findings) {
      if (capturesTentees.has(f)) continue;
      capturesTentees.add(f);
      const cible = String(f.target ?? '').split(' ; ')[0];
      if (!cible || estCibleDePage(cible)) continue;
      const cle = JSON.stringify(['revue', f.criterion, cible, f.message]);
      if (capturesFaites.has(cle)) f.capture = capturesFaites.get(cle);
      else signalements.push({ f, cible, cle });
    }
    if (!aFaire.length && !globaux.length && !signalements.length) return;

    const defilement = [win.scrollX, win.scrollY];
    if (globaux.length) {
      cy.window({ log: false }).then((w) => {
        w.scrollTo(0, 0);
        numeroCapture += 1;
        const nom = `${String(numeroCapture).padStart(3, '0')}-vue-page`;
        captureZone({ x: 0, y: 0, width: w.innerWidth, height: w.innerHeight }).then((data) => {
          if (!data) return;
          cy.task('rgaaCapture', { nom, data }, { log: false }).then(({ width, height }) => {
            const capture = { file: `captures/${nom}.png`, width, height, page: true };
            for (const n of globaux) n.capture = capture;
          });
        });
      });
    }
    for (const { v, n, cle } of aFaire) {
      cy.window({ log: false }).then((w) => {
        if ((capturesParPage.get(page) ?? 0) >= conf.captures.max) return;
        const zone = prepareCapture(w, n.target);
        if (!zone) return;
        numeroCapture += 1;
        const nom = `${String(numeroCapture).padStart(3, '0')}-${v.rule.replace(/[^a-z0-9-]/gi, '-')}`;
        captureZone(zone.clip).then((data) => {
          zone.cleanup();
          if (!data) return;
          cy.task('rgaaCapture', { nom, data }, { log: false }).then(({ width, height }) => {
            n.capture = { file: `captures/${nom}.png`, width, height };
            capturesFaites.set(cle, n.capture);
            capturesParPage.set(page, (capturesParPage.get(page) ?? 0) + 1);
          });
        });
      });
    }
    for (const { f, cible, cle } of signalements) {
      cy.window({ log: false }).then((w) => {
        if ((capturesRevueParPage.get(page) ?? 0) >= conf.captures.max) return;
        const zone = prepareCapture(w, cible);
        if (!zone) return;
        numeroCapture += 1;
        const nom = `${String(numeroCapture).padStart(3, '0')}-revue-${String(f.criterion).replace(/[^0-9.]/g, '')}`;
        captureZone(zone.clip).then((data) => {
          zone.cleanup();
          if (!data) return;
          cy.task('rgaaCapture', { nom, data }, { log: false }).then(({ width, height }) => {
            f.capture = { file: `captures/${nom}.png`, width, height };
            capturesFaites.set(cle, f.capture);
            capturesRevueParPage.set(page, (capturesRevueParPage.get(page) ?? 0) + 1);
          });
        });
      });
    }
    cy.window({ log: false }).then((w) => w.scrollTo(...defilement));
  });
}

/**
 * Verse les résultats d'une exécution axe dans `page`. `seen` (empreintes des
 * occurrences déjà rapportées) permet de n'ajouter que les nouveautés révélées
 * par une interaction, annotées de `state`.
 */
function ingestAxeResults(results, page, { state = null, seen, seenFindings } = {}) {
  const violations = [];
  const findings = [];
  // Les échecs des règles expérimentales deviennent des signalements, pas des violations
  for (const v of results.violations) {
    const exp = AXE_EXPERIMENTAL_RULES[v.id];
    if (!exp) {
      violations.push(toViolation(v));
      continue;
    }
    for (const criterion of exp.rgaa) {
      findings.push({
        criterion,
        theme: exp.theme,
        source: 'axe',
        target: v.nodes.slice(0, 5).map((n) => n.target.join(' ')).join(' ; '),
        message: `${v.help} (règle axe expérimentale « ${v.id} », à confirmer manuellement).`
      });
    }
  }
  // Règles « reviewOnFail » (bypass, frame-title-unique…) : axe classe
  // leur échec en incomplete → signalement « à vérifier », jamais bloquant.
  // Idem pour les règles où axe ne peut pas conclure (color-contrast sur fond d'image…).
  for (const inc of results.incomplete) {
    const review = mapIncompleteRule(inc.id);
    if (!review) continue;
    for (const criterion of review.rgaa) {
      findings.push({
        criterion,
        theme: review.theme,
        source: 'axe',
        target: inc.nodes.slice(0, 5).map((n) => n.target.join(' ')).join(' ; '),
        message: `${inc.help} (règle axe « ${inc.id} », à confirmer manuellement).`
      });
    }
  }

  if (!seen) {
    page.passesCount = results.passes.length;
    page.incompleteCount = results.incomplete.length;
    page.violations.push(...violations);
    page.findings.push(...findings);
    return;
  }
  page.violations.push(...newViolations(violations, seen, state));
  for (const f of findings) {
    const key = `${f.criterion}|${f.target}`;
    if (seenFindings.has(key)) continue;
    seenFindings.add(key);
    page.findings.push({ ...f, state });
  }
}

/** Analyse axe + vérifications maison dans l'état courant de la page, n'ajoutant que les nouveautés. */
function analyseState(page, state, seen, seenFindings) {
  cy.window({ log: false })
    .then({ timeout: 120000 }, (win) => win.axe.run(win.document, AXE_OPTIONS))
    .then((results) => ingestAxeResults(results, page, { state, seen, seenFindings }));
  cy.window({ log: false }).then((win) => {
    page.violations.push(...newViolations(runCustomChecks(win).map(toViolation), seen, state));
  });
}

/**
 * Passe « après interaction » : ouvre les contenus dépliables (menus, accordéons,
 * panneaux) puis chaque modale, et réanalyse la page dans chacun de ces états.
 * Toute navigation hors de la page interrompt la passe.
 */
function runInteractionPasses(page) {
  const seen = new Set(page.violations.flatMap(violationKeys));
  const seenFindings = new Set(page.findings.map((f) => `${f.criterion}|${f.target}`));
  // Même page = même origine et même chemin : une SPA peut modifier la query string
  // (panneau ouvert, onglet actif) sans quitter la page auditée.
  const samePage = (win) => win.location.origin + win.location.pathname === page.resolvedPath;

  cy.window({ log: false }).then((win) => {
    const { disclosures, modals } = findTriggers(win.document);
    page.interactions = {
      ...(page.interactions ?? {}),
      disclosures: disclosures.map((t) => t.label),
      modals: modals.map((t) => t.label),
      aborted: null
    };
    if (!disclosures.length && !modals.length) return;

    if (disclosures.length) {
      disclosures.forEach((t) => t.el.click());
      cy.wait(SETTLE_MS, { log: false });
      cy.window({ log: false }).then((w) => {
        if (!samePage(w)) { page.interactions.aborted = 'navigation déclenchée par un contenu dépliable'; return; }
        analyseState(page, `après ouverture des contenus dépliables (${disclosures.length})`, seen, seenFindings);
        captureNew(page);
      });
    }

    modals.forEach((t) => {
      cy.window({ log: false }).then((w) => {
        if (page.interactions.aborted || !samePage(w) || !t.el.isConnected) return;
        t.el.click();
        cy.wait(SETTLE_MS, { log: false });
        cy.window({ log: false }).then((w2) => {
          if (!samePage(w2)) { page.interactions.aborted = `navigation déclenchée par « ${t.label} »`; return; }
          analyseState(page, `après ouverture de la modale « ${t.label} »`, seen, seenFindings);
          captureNew(page);
          cy.window({ log: false }).then((w3) => closeDialogs(w3.document, t.el));
          cy.wait(SETTLE_MS, { log: false });
        });
      });
    });
  });
}

/** Remplit et soumet le formulaire de connexion. Autonome : cy.origin la sérialise. */
function fillLoginForm({ user, password, usernameSelector, passwordSelector, submitSelector }) {
  cy.get(usernameSelector, { timeout: 30000 }).clear().type(user, { log: false, parseSpecialCharSequences: false });
  cy.get(passwordSelector).clear().type(password, { log: false, parseSpecialCharSequences: false });
  cy.get(submitSelector).first().click();
}

/**
 * Connexion SSO mémorisée par cy.session : le formulaire n'est rempli qu'une fois
 * (dans un test dédié, exécuté en premier), puis cookies et stockage sont restaurés
 * pour chaque page, Cypress isolant chaque test. L'origine principale d'un test est
 * celle où aboutit sa première visite : si la connexion était faite dans le test
 * d'une page, la visite du SSO deviendrait cette origine et les commandes sur la
 * page échoueraient.
 */
function restoreLoginSession() {
  // Les identifiants proviennent de cy.env(), chargé par le hook before, pas de expose.
  const creds = {
    ...conf.login,
    user: identifiants.RGAA_LOGIN_USER,
    password: identifiants.RGAA_LOGIN_PASSWORD
  };
  const loginUrl = conf.login.url ?? conf.urls[0];
  const siteOrigin = new URL(loginUrl).origin;
  cy.session(['rgaa-sso', conf.login.origin, loginUrl], () => {
    cy.visit(loginUrl, { headers: conf.httpHeaders ?? {}, auth: conf.basicAuth ?? undefined, failOnStatusCode: false });
    cy.location('origin', { log: false }).then((origin) => {
      // Redirection HTTP suivie par cy.visit : le formulaire est déjà l'origine courante.
      // Redirection côté client (SPA) : il faut basculer sur l'origine du SSO.
      if (origin === conf.login.origin) fillLoginForm(creds);
      else cy.origin(conf.login.origin, { args: creds }, fillLoginForm);
    });
    // Retour sur le site : la connexion a abouti (un échec laisserait sur le SSO)
    cy.location('origin', { timeout: 30000 }).should('eq', siteOrigin);
  });
}

function jouerAction(etape, num) {
  const timeout = 15000;
  if (etape.cliquer) {
    cy.get(etape.cliquer, { timeout }).first().click();
    return `cliquer « ${etape.cliquer} »`;
  }
  if (etape.saisir) {
    cy.get(etape.saisir, { timeout }).first().clear().type(String(etape.valeur ?? ''), { parseSpecialCharSequences: false });
    return `saisir dans « ${etape.saisir} »`;
  }
  if (etape.soumettre) {
    cy.get(etape.soumettre, { timeout }).first().then(($f) => {
      const form = $f[0].tagName === 'FORM' ? $f[0] : $f[0].closest('form') ?? $f[0].querySelector('form');
      const bouton = form?.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
      if (bouton) cy.wrap(bouton, { log: false }).click();
      else if (form) form.requestSubmit ? form.requestSubmit() : form.submit();
      else throw new Error(`étape ${num} : aucun formulaire trouvé pour « ${etape.soumettre} »`);
    });
    return `soumettre « ${etape.soumettre} »`;
  }
  if (etape.attendre !== undefined) {
    if (typeof etape.attendre === 'number') cy.wait(etape.attendre);
    else cy.get(etape.attendre, { timeout: 30000 });
    return `attendre ${typeof etape.attendre === 'number' ? `${etape.attendre} ms` : `« ${etape.attendre} »`}`;
  }
  return null;
}

/**
 * Ouvre une page prête à être analysée : neutralisation de la CSP, restauration de la
 * session SSO, visite, attente du rendu (SPA) et injection d'axe-core.
 */
function openPage(url, page) {
  // Neutralise la CSP (en-tête et balise meta) qui bloquerait l'injection d'axe-core
  cy.intercept({ resourceType: 'document' }, (req) => {
    req.continue((res) => {
      // Applique HSTS avant la réécriture Cypress pour éviter une URL malformée
      // lorsqu'un serveur HTTPS redirige vers HTTP sur le même hôte.
      if (res.headers.location) {
        res.headers.location = normaliserRedirectionHsts(req.url, res.headers.location, res.headers['strict-transport-security']);
      }
      delete res.headers['content-security-policy'];
      delete res.headers['content-security-policy-report-only'];
      if (typeof res.body === 'string') {
        res.body = res.body.replace(
          /<meta[^>]*http-equiv=["']?content-security-policy["']?[^>]*>/gi,
          ''
        );
      }
    });
  });

  if (conf.login) restoreLoginSession();

  cy.visit(url, {
    headers: conf.httpHeaders ?? {},
    auth: conf.basicAuth ?? undefined,
    failOnStatusCode: false
  });

  // Session restaurée : un éventuel aller-retour silencieux vers le SSO (cookie de
  // session) doit être terminé avant toute commande sur le DOM ; cy.location
  // patiente tant que l'application est sur une autre origine.
  if (conf.login) {
    const pageOrigin = new URL(url).origin;
    cy.wait(conf.waitAfterLoad || 1000);
    cy.location('origin', { timeout: 30000 }).should('eq', pageOrigin);
    cy.wait(500);
    cy.location('origin', { timeout: 30000 }).should('eq', pageOrigin);
  }

  // Attend le rendu effectif (SPA) : le DOM doit contenir un contenu significatif
  // (un shell SPA non rendu n'a ni éléments nombreux ni texte)
  cy.get('body', { timeout: 30000 }).should(($b) => {
    const significatif = $b.find('*').length > 10 || $b.text().trim().length > 0;
    expect(significatif, 'contenu significatif dans <body>').to.be.true;
  });
  if (conf.waitAfterLoad) cy.wait(conf.waitAfterLoad);

  page.interactions = {
    ...(page.interactions ?? {}),
    consentDismissal: { status: conf.dismissConsent ? 'no-refusal-found' : 'disabled' }
  };
  if (conf.dismissConsent) {
    cy.window({ log: false }).then((win) => {
      const refusal = findConsentRefusal(win.document);
      if (!refusal) return;
      refusal.el.click();
      page.interactions = {
        ...page.interactions,
        consentDismissal: { status: 'refusal-clicked', button: refusal.label }
      };
      return cy.wait(SETTLE_MS, { log: false });
    });
  }

  for (const [i, etape] of (conf.avantAnalyse ?? []).entries()) {
    const action = jouerAction(etape, i + 1);
    if (!action) throw new Error(`Préparation de la page : action inconnue à l’étape ${i + 1}.`);
    cy.log(`Préparation ${i + 1} : ${action}`);
  }

  cy.injectAxe();
  cy.configureAxe({ locale: frLocale });
}

/**
 * Mode parcours : rejoue une suite d'actions (cliquer, saisir, soumettre, attendre) puis
 * analyse la page dans l'état obtenu. Seules les occurrences absentes de l'état initial
 * sont rapportées, annotées du libellé de l'étape « analyser ». Avec « formulaire: true »,
 * l'étape vérifie en plus l'état du formulaire soumis (11.10, 12.8, 8.6, 7.5).
 */
function runParcours(pc) {
  const page = {
    url: pc.url,
    parcours: pc.nom,
    etapes: [],
    timestamp: new Date().toISOString(),
    passesCount: 0,
    incompleteCount: 0,
    violations: [],
    findings: [],
    interactions: null,
    pageFeatures: null,
    links: [],
    aiExtracts: null
  };
  openPage(pc.url, page);
  const seen = new Set();
  const seenFindings = new Set();
  let titleBefore = '';

  // État initial : sert de référence, n'est pas rapporté (ajouter l'URL aux « urls » pour l'auditer)
  cy.window({ log: false })
    .then({ timeout: 120000 }, (win) => {
      titleBefore = win.document.title;
      return win.axe.run(win.document, AXE_OPTIONS);
    })
    .then((results) => {
      const ref = { violations: [], findings: [] };
      ingestAxeResults(results, ref);
      page.passesCount = results.passes.length;
      page.incompleteCount = results.incomplete.length;
      for (const v of ref.violations) violationKeys(v).forEach((k) => seen.add(k));
      for (const f of ref.findings) seenFindings.add(`${f.criterion}|${f.target}`);
    });
  cy.window({ log: false }).then((win) => {
    for (const v of runCustomChecks(win).map(toViolation)) violationKeys(v).forEach((k) => seen.add(k));
  });

  for (const [i, etape] of (pc.etapes ?? []).entries()) {
    const num = i + 1;
    const action = jouerAction(etape, num);
    if (action) {
      page.etapes.push(`${num}. ${action}`);
    } else if (etape.analyser) {
      const state = String(etape.analyser);
      page.etapes.push(`${num}. analyser (${state})`);
      cy.wait(SETTLE_MS, { log: false });
      // Une étape a pu provoquer une navigation : axe doit alors être réinjecté
      cy.window({ log: false }).then((win) => {
        if (!win.axe) {
          cy.injectAxe();
          cy.configureAxe({ locale: frLocale });
        }
      });
      analyseState(page, state, seen, seenFindings);
      captureNew(page);
      if (etape.formulaire) {
        cy.window({ log: false }).then((win) => {
          for (const f of checkFormState(win, { titleBefore })) {
            const key = `${f.criterion}|${f.target}`;
            if (seenFindings.has(key)) continue;
            seenFindings.add(key);
            page.findings.push({ ...f, state });
          }
        });
      }
    } else {
      throw new Error(`parcours « ${pc.nom} », étape ${num} : action inconnue (${Object.keys(etape).join(', ')})`);
    }
  }

  cy.then(() => {
    cy.task('rgaaResult', page);
    cy.log(`parcours « ${pc.nom} » : ${page.violations.length} règle(s) en échec, ${page.findings.length} signalement(s)`);
  });
}

describe('Audit RGAA (critères automatisables)', () => {
  // Le formulaire SSO peut tarder ou ne pas s'afficher : on rejoue la connexion avant d'y renoncer
  if (conf.login) it(`connexion SSO via ${conf.login.origin}`, { retries: 2 }, restoreLoginSession);

  conf.urls.forEach((url) => {
    it(`analyse ${url}`, () => {
      const page = {
        url,
        timestamp: new Date().toISOString(),
        passesCount: 0,
        incompleteCount: 0,
        violations: [],
        findings: [],
        interactions: null,
        pageFeatures: null,
        links: [],
        aiExtracts: null
      };
      openPage(url, page);

      cy.window({ log: false })
        .then({ timeout: 120000 }, (win) => {
          page.resolvedUrl = win.location.href.split('#')[0];
          page.resolvedPath = win.location.origin + win.location.pathname;
          return win.axe.run(win.document, AXE_OPTIONS);
        })
        .then((results) => ingestAxeResults(results, page));

      // Vérifications maison, signalements heuristiques et collectes complémentaires
      cy.window({ log: false }).then((win) => {
        page.violations.push(...runCustomChecks(win).map(toViolation));
        page.findings.push(...collectFindings(win));
        page.pageFeatures = collectPageFeatures(win);
        page.links = collectInternalLinks(win);
        if (conf.ai) page.aiExtracts = collectAiExtracts(win, conf.ai.maxItemsPerPage);
      });
      captureNew(page);

      // RGAA 10.12 : l'augmentation des espacements de texte ne doit rien tronquer
      cy.window({ log: false }).then((win) => {
        const v = checkTextSpacing(win);
        if (v) page.violations.push({ ...toViolation(v), state: 'espacements de texte augmentés' });
      });
      captureNew(page); // texte tronqué, capturé avec les espacements encore appliqués
      cy.window({ log: false }).then((win) => restoreTextSpacing(win));

      // RGAA 10.11 : absence de défilement horizontal à 320 px de large
      cy.viewport(320, 660);
      cy.wait(300); // laisse le relayout et les media queries s'appliquer
      cy.window({ log: false }).then((win) => {
        const r = checkReflow(win);
        if (r?.violation) page.violations.push(toViolation(r.violation));
        else if (r?.finding) page.findings.push(r.finding);
      });
      captureNew(page); // éléments qui débordent, capturés à 320 px

      // 10.11 avec le menu ouvert : à 320 px, la navigation est généralement repliée derrière
      // un bouton ; on ouvre les déclencheurs de l'en-tête (menu, puis ses sous-menus) et on
      // revérifie le défilement horizontal. Seul un défaut nouveau est rapporté.
      if (conf.interactions) {
        cy.window({ log: false }).then((win) => {
          const doc = win.document;
          const header = doc.querySelector('header, [role="banner"]') ?? doc.body;
          const opened = [];
          const openHeaderTriggers = () => {
            const { disclosures, modals } = findTriggers(doc, header, { disclosures: 5, modals: 1 }, { inDialogs: true });
            const triggers = [...modals, ...disclosures].filter((t) => !opened.includes(t.el));
            triggers.forEach((t) => { opened.push(t.el); t.el.click(); });
            return triggers.length;
          };
          if (!openHeaderTriggers()) return;
          cy.wait(SETTLE_MS, { log: false });
          cy.then(() => { openHeaderTriggers(); }); // sous-menus devenus visibles
          cy.wait(SETTLE_MS, { log: false });
          cy.window({ log: false }).then((w) => {
            page.interactions = { ...(page.interactions ?? {}), menu320: opened.map(describeTrigger) };
            if (w.location.origin + w.location.pathname !== page.resolvedPath) return;
            const already = page.violations.some((v) => v.rule === 'rgaa-reflow-320');
            const r = checkReflow(w);
            const state = 'à 320 px, menu ouvert';
            if (r?.violation && !already) page.violations.push({ ...toViolation(r.violation), state });
            else if (r?.finding && !already && !page.findings.some((f) => f.criterion === '10.11')) page.findings.push({ ...r.finding, state });
            captureNew(page);
            cy.window({ log: false }).then((w2) => closeDialogs(w2.document));
          });
        });
      }

      // Contenus révélés par interaction (menus, panneaux, modales), au viewport demandé
      if (conf.interactions) {
        cy.viewport(Cypress.config('viewportWidth'), Cypress.config('viewportHeight'));
        cy.wait(300);
        cy.then(() => runInteractionPasses(page));
      }

      cy.then(() => {
        cy.task('rgaaResult', page);
        cy.log(`${page.violations.length} règle(s) en échec, ${page.findings.length} signalement(s) à vérifier`);
      });
    });
  });

  (conf.parcours ?? []).forEach((pc) => {
    it(`parcours « ${pc.nom} »`, () => runParcours(pc));
  });
});
