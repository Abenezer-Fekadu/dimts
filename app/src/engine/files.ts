/** One relaxed-SIMD instruction (i8x16.relaxed_swizzle): only validates where the browser has them. */
const RELAXED = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]);

/** Which build of the engine this browser runs: "-relaxed" is about 40% faster. */
export const SIMD = WebAssembly.validate(RELAXED) ? "-relaxed" : "";
/** What has to be cached for this browser to work offline (with threads, and without). */
export const ENGINE_FILES = [`engine/tinyasr-mt${SIMD}.wasm`, `engine/tinyasr${SIMD}.wasm`];
