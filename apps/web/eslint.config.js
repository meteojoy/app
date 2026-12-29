// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'mj',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'mj',
          style: 'kebab-case',
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      // Beégetett felületi szöveg nem lehet: minden szöveg fordítási kulcsból (Transloco) jön.
      '@angular-eslint/template/i18n': [
        'error',
        {
          checkId: false,
          checkText: true,
          checkAttributes: true,
          requireDescription: false,
          // nem felületi szöveg: SVG-útvonal, linkkapcsolat, csúszka lépésköze, beviteli módok, popover,
          // táblázatfejléc hatóköre
          ignoreAttributes: [
            'd',
            'rel',
            'step',
            'aria-autocomplete',
            'enterkeyhint',
            'inputmode',
            'popovertarget',
            'popovertargetaction',
            'scope',
          ],
        },
      ],
    },
  },
]);
