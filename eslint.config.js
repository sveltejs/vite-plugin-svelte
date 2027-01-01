import markdown from '@eslint/markdown';
import { defineConfig } from 'eslint/config';
import svelteOrgEslintConfig from '@sveltejs/eslint-config';
import n from 'eslint-plugin-n';
import globals from 'globals';

export default defineConfig([
	{
		name: 'local/ignores',
		ignores: [
			'**/temp/**',
			'**/dist/**',
			'**/build/**',
			'**/.svelte-kit/**',
			'**/.svelte/**',
			'packages/playground/big/src/pages/**', // lots of generated files
			'packages/*/types/index.d.ts',
			'packages/*/types/index.d.ts.map',
			'packages/*/CHANGELOG.md',
			'packages/e2e-tests/**/logs/**',
			'packages/vite-plugin-svelte/__tests__/fixtures/**',
			'**/.vite-inspect/**'
		]
	},
	...svelteOrgEslintConfig, // contains setup for svelte and typescript
	{
		name: 'local/typescript-parser-options',
		files: ['docs/*.md/*.svelte'],
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: ['docs/*.md/*.svelte']
				}
			}
		}
	},
	n.configs['flat/recommended-module'],
	{
		name: 'local/markdown',
		files: ['**/*.md'],
		plugins: {
			markdown: /** @type {any} */ (markdown)
		},
		// markdown content is linted by eslint.config-content.js
		extends: ['markdown/processor']
	},
	{
		name: 'local/language-options',
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'module'
		}
	},
	{
		name: 'local/generic-rules',
		rules: {
			'n/no-unsupported-features/es-builtins': 'error',
			'n/no-unsupported-features/es-syntax': 'error',
			'n/no-unsupported-features/node-builtins': [
				'error',
				{
					version: '>=20.19.0'
				}
			],

			'no-console': 'off',
			'no-debugger': 'error',

			'n/no-extraneous-import': [
				'error',
				{
					allowModules: ['vite', 'vitest']
				}
			],

			'no-restricted-properties': [
				'error',
				{
					property: 'substr',
					message: 'Use .slice instead of .substr.'
				}
			],

			'n/no-unpublished-import': 'off',
			'n/no-unpublished-require': 'off',
			'no-process-exit': 'off',

			'prefer-const': [
				'error',
				{
					destructuring: 'all'
				}
			],

			quotes: [
				'error',
				'single',
				{
					avoidEscape: true
				}
			]
		}
	},
	{
		name: 'local/packages-src',
		files: ['packages/*/src/**'],
		rules: {
			'no-console': 'error'
		}
	},
	{
		name: 'local/inspector-extras',
		files: [
			'packages/vite-plugin-svelte/src/plugins/inspector/runtime/load-inspector.js',
			'packages/vite-plugin-svelte/src/plugins/inspector/runtime/Inspector.svelte'
		],

		languageOptions: {
			globals: {
				...globals.browser
			}
		},
		rules: {
			'n/no-unsupported-features/node-builtins': 'off'
		}
	},
	{
		name: 'local/tests-and-playground-rules',
		files: ['packages/e2e-tests/**', 'packages/playground/**'],

		rules: {
			'n/no-extraneous-import': 'off'
		}
	},
	{
		name: 'local/svelte-files',
		files: ['**/*.svelte'],

		languageOptions: {
			globals: {
				...globals.browser
			},
			parserOptions: {
				parser: '@typescript-eslint/parser'
			}
		},

		rules: {
			'n/no-missing-import': 'off', // n doesn't know some vite specifics or monorepo imports.
			'prefer-const': 'off' // this turns let foo = $derived into a const otherwise
		}
	},
	{
		name: 'local/markdown-codefences',
		files: ['**/*.md/*.js', '**/*.md/*.ts', '**/*.md/*.svelte'],
		rules: {
			'n/no-missing-import': 'off',
			'@typescript-eslint/no-unused-vars': 'off',
			'no-undef': 'off'
		}
	},
	{
		name: 'local/markdown-codefences/allow-require',
		files: ['**/docs/faq.md/*.js'],
		rules: {
			'@typescript-eslint/no-require-imports': 'off'
		}
	},
	{
		name: 'local/spec-files',
		files: ['**/__tests__/**/*.spec.ts'],

		languageOptions: {
			globals: {
				...globals.jest,
				...globals.node,
				...globals.browser
			}
		},
		rules: {
			'n/no-missing-import': 'off'
		}
	},
	{
		name: 'local/allow-unused-vars',
		files: ['**/vite.config.*', 'packages/e2e-tests/**', '**/*.d.ts'],
		rules: {
			'no-unused-vars': 'off',
			'@typescript-eslint/no-unused-vars': 'off'
		}
	},
	{
		name: 'local/declaration-imports',
		files: ['**/*.d.ts'],
		rules: {
			// workaround for a bug in eslint-plugin-n that errors when a .ts file imports a .js file
			'n/no-missing-import': [
				'error',
				{
					resolverConfig: {
						extensionAlias: { '.js': ['.ts', '.js'] }
					}
				}
			]
		}
	}
]);
