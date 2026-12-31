// node build.js : bundles src\ into web\ and copies the Draco decoder (Google's tiles are packed with it).
import { build } from 'esbuild';
import { cpSync } from 'node:fs';
const common = { bundle: true, format: 'esm', target: 'chrome120', minify: !process.argv.includes('--dev'), logLevel: 'warning', legalComments: 'none' };
await build({ ...common, entryPoints: ['src/main.js'], outfile: 'web/app.js' });
await build({ ...common, entryPoints: ['src/bvh-worker.js'], outfile: 'web/bvh-worker.js' });
await build({ ...common, entryPoints: ['src/wreck-worker.js'], outfile: 'web/wreck-worker.js' });
await build({ ...common, entryPoints: ['src/cook-worker.js'], outfile: 'web/cook-worker.js' });
await build({ ...common, entryPoints: ['src/open-worker.js'], outfile: 'web/open-worker.js' });
await build({ ...common, entryPoints: ['src/scan-worker.js'], outfile: 'web/scan-worker.js' });
await build({ ...common, entryPoints: ['src/roads-worker.js'], outfile: 'web/roads-worker.js' });
await build({ ...common, entryPoints: ['src/voice-page.js'], outfile: 'web/voice-page.js' }); // voice.html
cpSync('node_modules/laz-perf/lib/worker/laz-perf.wasm', 'web/laz-perf.wasm'); // reads laser scans
cpSync('node_modules/three/examples/jsm/libs/draco/gltf', 'web/draco', { recursive: true });
console.log('built');
