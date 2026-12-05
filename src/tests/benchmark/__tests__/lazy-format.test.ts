import { describe, it, expect, vi, afterEach } from 'vitest';

/**
 * F1 (S2): the benchmark route chunk must not pay for its formatters at
 * evaluation time. `logic.ts` is evaluated as part of that chunk, so a
 * module-scope `new Intl.NumberFormat(...)` lands on the first render after
 * first paint. The formatters are therefore built on first use.
 *
 * Each test file gets a fresh module graph in Vitest, so importing `../logic`
 * here is the first evaluation of that module in this file.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

describe('benchmark module scope', () => {
  it('does not construct an Intl.NumberFormat when logic.ts is imported', async () => {
    const spy = vi.spyOn(Intl, 'NumberFormat');
    await import('../logic');
    expect(spy).not.toHaveBeenCalled();
  });

  it('constructs the formatter on first use, and reuses it', async () => {
    const { formatInt } = await import('../logic');
    const spy = vi.spyOn(Intl, 'NumberFormat');
    expect(formatInt(1234)).toBe('1,234');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(formatInt(9)).toBe('9');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});