import { describe, it, expect } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import { setLocale } from '@/i18n';

// Every module's locales must be complete: a missing key renders the raw
// "tests.<id>.…" path instead of text, which is a visible defect.
const MODULES = ['sensors', 'battery', 'system'] as const;
const RAW_KEY = /tests\.(sensors|battery|system)\./;

describe('module locale completeness', () => {
  for (const locale of ['en', 'es']) {
    // Mounts every module twice (en + es), and under a loaded host that can
    // exceed the 5s default: benchmark's heavy tests carry the same explicit
    // budget. The assertions are unchanged.
    it(`renders no raw i18n keys in ${locale}`, async () => {
      setLocale(locale as 'en' | 'es');
      for (const id of MODULES) {
        const mod = await import(`../${id}/${id[0]!.toUpperCase()}${id.slice(1)}Test.vue`);
        const wrapper = mountWithPlugins(mod.default);
        await new Promise((r) => setTimeout(r, 0));
        const text = wrapper.text();
        expect(text, `${id} in ${locale} leaked a raw key`).not.toMatch(RAW_KEY);
        wrapper.unmount();
      }
      setLocale('en');
    }, 30000);
  }
});
