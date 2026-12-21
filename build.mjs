// يبني ملف index.html واحد فيه كل شي (بدون إنترنت وبدون سيرفر)
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const out = await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020', loader: { '.png': 'dataurl' },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const uri = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const html = readFileSync('src/template.html', 'utf8')
  .split('__MARK__').join(uri('assets/mark.png'))
  .split('__WORDMARK__').join(uri('assets/wordmark.png'))
  .split('/*__BUNDLE__*/').join(js);
writeFileSync('index.html', html);
console.log('index.html built:', (html.length / 1024).toFixed(0), 'KB');
