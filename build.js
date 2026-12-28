import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// One portable file, including the font, artwork and all runtime dependencies.
const { outputFiles } = await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  write: false,
  outdir: 'out',
  minify: true,
  charset: 'utf8',
  legalComments: 'none',
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.woff2': 'dataurl', '.svg': 'dataurl' },
  plugins: [{
    name: 'modern-browser',
    setup(builder) {
      // twitter-text imports ES2015 browser polyfills unconditionally.
      builder.onResolve({ filter: /^core-js\// }, () => ({ path: 'native', namespace: 'native' }));
      builder.onLoad({ filter: /.*/, namespace: 'native' }, () => ({ contents: '' }));
    },
  }],
});

const get = ext => outputFiles.find(file => file.path.endsWith(ext)).text;
const license = await readFile('LICENSE', 'utf8');
const licenses = await Promise.all([
  'preact/LICENSE', 'twitter-text/LICENSE', 'lucide/LICENSE', 'emoji-regex/LICENSE-MIT.txt',
  'punycode/LICENSE-MIT.txt', '@fontsource-variable/inter/LICENSE', '@babel/runtime/LICENSE',
].map(async file => file + '\n' + await readFile('node_modules/' + file, 'utf8')));
const logo = await readFile('src/plane.svg', 'utf8');
const script = get('.js').replaceAll('</script', '<\\/script');
const hash = createHash('sha256').update(script).digest('base64');
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; font-src data:; base-uri 'none'; form-action 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Threadline · Thread editor</title>
  <link rel="icon" href="data:image/svg+xml,${encodeURIComponent(logo)}">
  <style>${get('.css')}</style>
</head>
<body>
  <div id="app"></div>
  <noscript>Enable JavaScript to write and save threads in this browser.</noscript>
  <script>${script}</script>
  <script type="text/plain" id="licenses">Threadline
${license}
Third-party notices
${licenses.join('\n\n').replace(/[ \t]+$/gm, '')}
  </script>
</body>
</html>\n`;
await writeFile('index.html', html);
console.log('Built index.html (' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB)');
