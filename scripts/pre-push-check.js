#!/usr/bin/env node

import { existsSync, readFileSync } from 'fs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

let hasErrors = false;

function fail(message) {
	console.error(`FAIL: ${message}`);
	hasErrors = true;
}

function pass(message) {
	console.log(`PASS: ${message}`);
}

function readJson(path) {
	return JSON.parse(readFileSync(path, 'utf-8'));
}

const actorPath = `${ROOT}/.actor/actor.json`;
if (!existsSync(actorPath)) {
	fail('.actor/actor.json not found');
} else {
	const actor = readJson(actorPath);
	pass('.actor/actor.json exists');
	if (actor.name && actor.version) {
		pass(`actor.json has name="${actor.name}" version="${actor.version}"`);
	} else {
		fail('actor.json is missing name or version');
	}
	if (actor.input && existsSync(`${ROOT}/.actor/${actor.input.replace('./', '')}`)) {
		pass('actor.json input schema resolves');
	} else {
		fail('actor.json input schema does not resolve');
	}
	if (actor.dockerfile && existsSync(`${ROOT}/${actor.dockerfile.replace('../', '')}`)) {
		pass('actor.json Dockerfile resolves');
	} else {
		fail('actor.json Dockerfile does not resolve');
	}
}

const schemaPath = `${ROOT}/.actor/input_schema.json`;
if (!existsSync(schemaPath)) {
	fail('.actor/input_schema.json not found');
} else {
	const schema = readJson(schemaPath);
	pass('.actor/input_schema.json exists');

	const properties = schema.properties ?? {};
	for (const field of schema.required ?? []) {
		const property = properties[field];
		if (!property) {
			fail(`Required field "${field}" is not declared in properties`);
		} else if (property.default === undefined && property.prefill === undefined) {
			fail(`Required field "${field}" has no default or prefill`);
		} else {
			pass(`Required field "${field}" has a default`);
		}
	}

	for (const [key, property] of Object.entries(properties)) {
		if (property.default === undefined) continue;
		if (property.type === 'integer' && typeof property.default !== 'number') {
			fail(`Field "${key}" is an integer but its default is ${typeof property.default}`);
		}
		if (property.type === 'string' && typeof property.default !== 'string') {
			fail(`Field "${key}" is a string but its default is ${typeof property.default}`);
		}
		if (property.type === 'boolean' && typeof property.default !== 'boolean') {
			fail(`Field "${key}" is a boolean but its default is ${typeof property.default}`);
		}
		if (property.type === 'array' && !Array.isArray(property.default)) {
			fail(`Field "${key}" is an array but its default is not an array`);
		}
	}
}

for (const relative of [
	'.actor/dataset_schema.json',
	'.actor/output_schema.json',
	'Dockerfile',
	'src/main.ts',
	'package-lock.json',
]) {
	if (existsSync(`${ROOT}/${relative}`)) pass(`${relative} exists`);
	else fail(`${relative} not found`);
}

console.log('\n--- Pre-push check summary ---');
if (hasErrors) {
	console.error('Some checks failed. Fix the errors before pushing.');
	process.exit(1);
}
console.log('All pre-push checks passed.');
