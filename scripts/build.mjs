import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
const extensions = new Set(['.html', '.css', '.js', '.mjs', '.jpg']);
const directories = new Set(['media', 'saved', 'vendor', 'bfs', 'incidents']);

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
let count = 0;
for (const entry of await readdir(root, { withFileTypes: true })) {
  if ((entry.isFile() && extensions.has(path.extname(entry.name))) ||
      (entry.isDirectory() && directories.has(entry.name))) {
    await cp(path.join(root, entry.name), path.join(output, entry.name), { recursive: true });
    count++;
  }
}
console.log(`Prepared ${count} site files/directories in dist/`);
