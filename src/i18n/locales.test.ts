import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import es from './locales/es.json';

type Leaf = string;
type Tree = { [key: string]: Leaf | Tree };

const enTree = en as unknown as Tree;
const esTree = es as unknown as Tree;

/** Flatten a nested message tree into `a.b.c -> value` pairs. */
function flatten(tree: Tree, prefix = ''): Record<string, Leaf> {
    const out: Record<string, Leaf> = {};
    for (const [key, value] of Object.entries(tree)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (value !== null && typeof value === 'object') {
            Object.assign(out, flatten(value as Tree, path));
        } else {
            out[path] = value as Leaf;
        }
    }
    return out;
}

/** Every `{placeholder}` name in a string, in first-seen order. */
function placeholders(text: string): string[] {
    return [...text.matchAll(/\{\s*(\w+)\s*\}/g)].map(m => m[1]!);
}

const enFlat = flatten(enTree);
const esFlat = flatten(esTree);

describe('shell locale parity (en / es)', () => {
    it('has the identical set of keys in both locales', () => {
        const missingInEs = Object.keys(enFlat).filter(k => !(k in esFlat));
        const missingInEn = Object.keys(esFlat).filter(k => !(k in enFlat));
        expect(missingInEs, `keys missing from es: ${missingInEs.join(', ')}`).toEqual([]);
        expect(missingInEn, `keys missing from en: ${missingInEn.join(', ')}`).toEqual([]);
    });

    it('uses the identical {placeholder} set per key', () => {
        const mismatched: string[] = [];
        for (const [key, enValue] of Object.entries(enFlat)) {
            const esValue = esFlat[key];
            if (esValue === undefined) continue;
            const enNames = [...new Set(placeholders(enValue))].sort();
            const esNames = [...new Set(placeholders(esValue))].sort();
            if (enNames.join(',') !== esNames.join(',')) {
                mismatched.push(`${key}: en={${enNames.join(',')}} es={${esNames.join(',')}}`);
            }
        }
        expect(mismatched, `placeholder mismatches:\n${mismatched.join('\n')}`).toEqual([]);
    });

    it('contains no empty strings', () => {
        const emptyEn = Object.entries(enFlat)
            .filter(([, v]) => v.trim() === '')
            .map(([k]) => k);
        const emptyEs = Object.entries(esFlat)
            .filter(([, v]) => v.trim() === '')
            .map(([k]) => k);
        expect(emptyEn, `empty en values: ${emptyEn.join(', ')}`).toEqual([]);
        expect(emptyEs, `empty es values: ${emptyEs.join(', ')}`).toEqual([]);
    });

    it('has a non-trivial number of keys in both locales', () => {
        expect(Object.keys(enFlat).length).toBeGreaterThan(50);
        expect(Object.keys(esFlat).length).toBe(Object.keys(enFlat).length);
    });
});

/**
 * These key families are built at runtime (`t(`capability.help.${state}`)`), so a
 * missing member is invisible to a grep for the literal string and renders the raw
 * key in the UI. Pin every member of every dynamic family in both locales.
 */
const DYNAMIC_FAMILIES: Record<string, readonly string[]> = {
    // R11: `capability.state.unavailable` is read literally by OverviewPage.vue
    // and `unknown` by useModuleStates/TestPage, so both are pinned here even
    // though the rest of the family is reached through `capability.state.${state}`.
    'capability.state': [
        'available',
        'needs-permission',
        'denied',
        'unsupported',
        'insecure-context',
        'not-detected',
        'unknown',
        'unavailable',
    ],
    'capability.help': [
        'available',
        'needs-permission',
        'denied',
        'unsupported',
        'insecure-context',
        'not-detected',
        'unknown',
    ],
    // TestPage.vue builds `capability.problem.${state}` at runtime for the
    // unavailable block's heading, so every member has to exist in both locales.
    'capability.problem': [
        'available',
        'needs-permission',
        'denied',
        'unsupported',
        'insecure-context',
        'not-detected',
        'unknown',
    ],
    status: ['pending', 'running', 'passed', 'failed', 'skipped'],
    mediaErrors: [
        'denied',
        'not-found',
        'in-use',
        'overconstrained',
        'insecure-context',
        'unsupported',
        'unknown',
    ],
    'shell.theme': ['system', 'dark', 'light'],
};

describe('dynamic key families', () => {
    for (const [family, members] of Object.entries(DYNAMIC_FAMILIES)) {
        it(`${family}.* resolves for every member in both locales`, () => {
            for (const member of members) {
                const key = `${family}.${member}`;
                expect(enFlat[key], `en is missing ${key}`).toBeTruthy();
                expect(esFlat[key], `es is missing ${key}`).toBeTruthy();
            }
        });
    }
});
