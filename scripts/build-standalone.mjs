import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const rootDir = path.resolve(import.meta.dirname, '..');
const distAssetsDir = path.join(rootDir, 'dist', 'assets');
const outputHtmlPath = path.join(rootDir, 'PIM_InterBand_Analyzer.html');

// 1. Run standard Vite production build so Tailwind CSS v4 is freshly compiled
execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

// 2. Collect compiled CSS from dist/assets
const cssFiles = fs
  .readdirSync(distAssetsDir)
  .filter((f) => f.endsWith('.css'))
  .sort();

if (cssFiles.length === 0) {
  throw new Error('No compiled CSS found in dist/assets.');
}

const cssBundle = cssFiles
  .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
  .join('\n');

// 3. Bundle React + TypeScript app into a single self-contained IIFE script (works via file:// with zero CORS/module issues)
const esbuildResult = await build({
  entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020', 'chrome90', 'firefox90', 'safari15'],
  jsx: 'automatic',
  write: false,
  loader: {
    '.css': 'empty',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.url': '"https://localhost/"',
  },
});

const jsBundle = esbuildResult.outputFiles[0].text
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--');

const escapedCss = cssBundle.replace(/<\/style/gi, '<\\/style');

// 4. Assemble standalone HTML document
const html = `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>PIM &amp; Inter-Band Interference Analyzer (Standalone)</title>
    <meta
      name="description"
      content="Standalone RF engineering tool for calculating Passive Intermodulation (PIM), harmonics (1st to Nth order), PRB-level uplink interference, and receiver desensitization across 3G UMTS, 4G LTE, and 5G NR bands."
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
    <style>
${escapedCss}
    </style>
  </head>
  <body class="bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100 antialiased">
    <div id="root"></div>
    <script>window.__STANDALONE_HTML__ = true;</script>
    <script>${jsBundle}</script>
  </body>
</html>
`;

fs.writeFileSync(outputHtmlPath, html, 'utf8');
const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Generated standalone HTML: ${outputHtmlPath} (${sizeKb} KB)`);
