import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'fs';
import path from 'path';

const sourceDir = path.resolve(process.cwd(), 'src', 'data');
const targetDir = path.resolve(process.cwd(), 'dist', 'data');

if (!existsSync(sourceDir)) {
  throw new Error('Source data directory does not exist');
}

mkdirSync(targetDir, { recursive: true });

for (const file of readdirSync(sourceDir)) {
  if (file.endsWith('.json')) {
    copyFileSync(path.join(sourceDir, file), path.join(targetDir, file));
  }
}

console.log('Copied normalized geo data to dist/data.');
