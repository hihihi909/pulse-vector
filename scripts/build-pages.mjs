import { copyFile, cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(project, '_site');
const version = process.env.GITHUB_SHA;
const sequence = Number(process.env.GITHUB_RUN_NUMBER);

if (!/^[a-f0-9]{40}$/i.test(version || '') || !Number.isSafeInteger(sequence) || sequence < 1) {
  throw new Error('The GitHub commit SHA and workflow run number are required.');
}

const html = await readFile(resolve(project, 'index.html'), 'utf8');
if (!html.includes('__PULSE_BUILD_ID__') || !html.includes('__PULSE_BUILD_SEQUENCE__')) {
  throw new Error('Game version markers are missing.');
}

await mkdir(output, { recursive: true });
const stampedHtml = html
  .replace('__PULSE_BUILD_ID__', version)
  .replace('__PULSE_BUILD_SEQUENCE__', String(sequence));

await Promise.all([
  writeFile(resolve(output, 'index.html'), stampedHtml),
  writeFile(resolve(output, 'version.json'), JSON.stringify({ version, sequence }) + '\n'),
  cp(resolve(project, 'sounds'), resolve(output, 'sounds'), { recursive: true }),
  cp(resolve(project, 'music'), resolve(output, 'music'), { recursive: true }),
  ...['icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'soundtrack.wav', '.nojekyll'].map(file =>
    copyFile(resolve(project, file), resolve(output, file))
  ),
]);
const audioAssets = (await Promise.all(['music','sounds'].map(async directory =>
  (await readdir(resolve(project,directory),{withFileTypes:true}))
    .filter(entry=>entry.isFile() && /\.(wav|mp3)$/i.test(entry.name))
    .map(entry=>directory+'/'+entry.name)
))).flat().sort();
const offlineAssets = ['index.html','version.json','manifest.webmanifest','icon.png','icon-192.png','icon-512.png','soundtrack.wav',...audioAssets];
const worker = (await readFile(resolve(project,'sw.js'),'utf8'))
  .replace('__PULSE_SW_VERSION__',version)
  .replace('__PULSE_SW_ASSETS__',JSON.stringify(offlineAssets));
await writeFile(resolve(output,'sw.js'),worker);
console.log('Built Pulse Vector release ' + version + ' (#' + sequence + ')');
