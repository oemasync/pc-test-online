// Framework-free, pure CPU/memory workloads.
// Each workload returns a checksum so the work cannot be optimized away and
// results are verifiable. No browser APIs, no DOM, no Vue, no src/core.

export const BENCHMARK_PARAMS = {
  intHashIterations: 1_000_000,
  primeSieveLimit: 100_000,
  matrixSize: 64,
  memoryElementCount: 64 * 1024 * 1024 / 8, // 64 MiB of float64 per buffer
  memoryIterations: 4,
} as const;

export const EXPECTED_CHECKSUMS = {
  intHash: 610629728,
  primeSieve: 454396537,
  matrix: 66903.63766940826,
  memory: 16777222,
} as const;

export function intHashLoop(iterations: number, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < iterations; i += 1) {
    h = (h ^ (i + 0x9e3779b9)) >>> 0;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
  }
  return h >>> 0;
}

export function primeSieve(limit: number): number {
  if (limit < 2) {
    return 0;
  }
  const sieve = new Uint8Array(limit + 1);
  sieve[0] = 1;
  sieve[1] = 1;
  for (let p = 2; p * p <= limit; p += 1) {
    if (sieve[p] === 0) {
      for (let q = p * p; q <= limit; q += p) {
        sieve[q] = 1;
      }
    }
  }
  let checksum = 0;
  for (let i = 2; i <= limit; i += 1) {
    if (sieve[i] === 0) {
      checksum = (checksum + i) >>> 0;
    }
  }
  return checksum >>> 0;
}

export function floatMatrixMultiply(size: number, seed = 1): number {
  if (size === 0) {
    return 0;
  }
  const n = size;
  const a = new Float64Array(n * n);
  const b = new Float64Array(n * n);
  for (let i = 0; i < n * n; i += 1) {
    a[i] = (((i * 37 + seed * 13) % 97) + 1) / 97;
    b[i] = (((i * 71 + seed * 19) % 89) + 1) / 89;
  }
  const c = new Float64Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < n; k += 1) {
      const aik = a[i * n + k]!;
      for (let j = 0; j < n; j += 1) {
        c[i * n + j] = c[i * n + j]! + aik * b[k * n + j]!;
      }
    }
  }
  let sum = 0;
  for (let i = 0; i < c.length; i += 1) {
    sum += c[i]!;
  }
  return sum;
}

/**
 * Allocate and fill the copy buffers. Kept separate from the timed section so
 * page-fault and allocation cost never pollutes the bandwidth figure.
 */
export function prepareCopyBuffers(elementCount: number): {
    src: Float64Array;
    dst: Float64Array;
} {
    const src = new Float64Array(elementCount);
    const dst = new Float64Array(elementCount);
    for (let i = 0; i < elementCount; i += 1) {
        src[i] = i * 0.5 + 1;
    }
    return { src, dst };
}

/** Time only the copies: `iterations` passes of `dst.set(src)`. */
export function copyBuffers(
    src: Float64Array,
    dst: Float64Array,
    iterations: number,
): number {
    let checksum = 0;
    const last = src.length - 1;
    for (let r = 0; r < iterations; r += 1) {
        dst.set(src);
        checksum += dst[0]! + dst[last]!;
    }
    return checksum;
}

export function typedArrayCopyWorkload(elementCount: number, iterations: number): number {
    if (elementCount === 0 || iterations === 0) {
        return 0;
    }
    const { src, dst } = prepareCopyBuffers(elementCount);
    return copyBuffers(src, dst, iterations);
}

// `bytes` is the number of bytes COPIED (payload), not read+write traffic
// (which is 2x). Result in MiB/s.
export function estimateCopyBandwidthMiBps(bytes: number, durationMs: number): number {
  if (durationMs <= 0) {
    return 0;
  }
  return bytes / (1024 * 1024) / (durationMs / 1000);
}

export function verifyChecksum(workload: keyof typeof EXPECTED_CHECKSUMS, value: number): boolean {
  const expected = EXPECTED_CHECKSUMS[workload];
  return expected === value;
}
