import { defineConfig } from 'cypress';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export default defineConfig({
  allowCypressEnv: false,
  e2e: {
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    video: false,
    screenshotOnRunFailure: false,
    setupNodeEvents(on, config) {
      // Cypress 16 : expose rend ces champs disponibles dès la déclaration des tests.
      // La configuration complète et les identifiants restent accessibles via cy.env().
      const { urls, ignoreRules, login, parcours } = config.env.rgaa;
      config.expose = { ...config.expose, rgaa: { urls, ignoreRules, login, parcours } };
      on('task', {
        // Chaque page auditée est ajoutée au fichier de résultats (NDJSON)
        rgaaResult(page) {
          appendFileSync(config.env.rgaa.resultsFile, JSON.stringify(page) + '\n', 'utf8');
          return null;
        },
        // Capture d'un élément fautif (PNG en base64), rangée dans <sortie>/captures/ ;
        // retourne ses dimensions réelles, lues dans l'en-tête IHDR
        rgaaCapture({ nom, data }) {
          const dir = config.env.rgaa.captures.dir;
          const png = Buffer.from(data, 'base64');
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, `${basename(nom)}.png`), png);
          return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
        }
      });
      return config;
    }
  }
});
