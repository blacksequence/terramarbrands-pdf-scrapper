import prettier from 'eslint-config-prettier';

import apify from '@apify/eslint-config/ts.js';
import globals from 'globals';
import tsEslint from 'typescript-eslint';

export default [
	{ ignores: ['**/dist', '**/test', 'eslint.config.mjs', 'scripts/**'] },
	...apify,
	prettier,
	{
		languageOptions: {
			parser: tsEslint.parser,
			parserOptions: {
				project: 'tsconfig.json',
			},
			globals: {
				...globals.node,
			},
		},
		plugins: {
			'@typescript-eslint': tsEslint.plugin,
		},
		rules: {
			'no-console': 0,
		},
	},
];
