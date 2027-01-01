import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';

// A single file that also works when opened directly via file://.
const { output } = await build({
  configFile: false, publicDir: false,
  build: { write: false, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
const script = output.find(file => file.isEntry).code;
const css = output.find(file => file.fileName.endsWith('.css')).source;
const icon = await readFile('public/favicon.svg', 'base64');
const html = output.find(file => file.fileName === 'index.html').source
  .replace(/<script [^>]*src="[^"]+"[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace('/favicon.svg', `data:image/svg+xml;base64,${icon}`)
  .replace('</body>', () => `<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script></body>`);
await writeFile('SkyLarp.html', html);
