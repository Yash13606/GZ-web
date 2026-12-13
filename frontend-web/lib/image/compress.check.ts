import assert from "node:assert/strict";
import { fitWithin, MAX_SIDE } from "./compress.ts";

assert.deepEqual(fitWithin(4000, 3000, MAX_SIDE.artwork), { width: 2560, height: 1920 });
assert.deepEqual(fitWithin(3000, 4000, MAX_SIDE.avatar), { width: 768, height: 1024 });
assert.deepEqual(fitWithin(800, 600, MAX_SIDE.artwork), { width: 800, height: 600 }); // never upscales
assert.deepEqual(fitWithin(10000, 1, MAX_SIDE.avatar), { width: 1024, height: 1 }); // no zero-height canvas
console.log("image compression: ok");
