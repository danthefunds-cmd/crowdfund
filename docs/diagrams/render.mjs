// Renders every diagram source in src/ to PNG (and SVG for Mermaid) in this folder.
//
//   cd docs/diagrams && npm install && npm run render
//
// Mermaid sources: src/*.mmd  ->  <name>.png + <name>.svg
// Wireframes:      src/wireframes/*.html  ->  wireframe-<name>.png
//
// Needs Chromium or Chrome. Set CHROME=/path/to/browser if it isn't found.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SCALE = 2; // PNG pixel density, so text stays sharp in Word and PowerPoint
const PORT = 9555;

const browserPath =
  process.env.CHROME ||
  ['/snap/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(existsSync);
if (!browserPath) throw new Error('Chromium/Chrome not found. Set CHROME=/path/to/browser.');

const mermaidJs = readFileSync(join(here, 'node_modules/mermaid/dist/mermaid.min.js'), 'utf8');
const only = process.argv.slice(2); // optional: names to render, e.g. erd navigation

// ---- tiny DevTools-protocol client ---------------------------------------------------------
const profile = mkdtempSync(join(tmpdir(), 'diagram-render-'));
const browser = spawn(browserPath, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  target = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
}
if (!target) throw new Error('Could not start the browser.');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

async function load(html) {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  const { frameTree } = await send('Page.getFrameTree');
  await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
  await sleep(150);
}

async function screenshot(selector, file) {
  const box = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: Math.floor(r.x), y: Math.floor(r.y), width: Math.ceil(r.width), height: Math.ceil(r.height) }; })()`);
  await send('Emulation.setDeviceMetricsOverride', {
    width: Math.max(800, box.x + box.width + 40), height: Math.max(600, box.y + box.height + 40), deviceScaleFactor: SCALE, mobile: false,
  });
  await sleep(150);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 }, captureBeyondViewport: true });
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  console.log(`${basename(file)}  ${box.width}x${box.height} css px`);
}

await send('Page.enable');
await send('Runtime.enable');

// ---- Mermaid diagrams ----------------------------------------------------------------------
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; background: #fff; font-family: Arial, Helvetica, sans-serif; }
  #out { display: inline-block; padding: 12px; background: #fff; }
</style></head><body><div id="out"></div></body></html>`;

for (const file of readdirSync(join(here, 'src')).filter((f) => f.endsWith('.mmd')).sort()) {
  const name = file.replace(/\.mmd$/, '');
  if (only.length && !only.includes(name)) continue;
  const source = readFileSync(join(here, 'src', file), 'utf8');
  await send('Emulation.setDeviceMetricsOverride', { width: 2400, height: 1600, deviceScaleFactor: SCALE, mobile: false });
  await load(PAGE);
  await evaluate(mermaidJs + ';0');
  const svg = await evaluate(`(async () => {
    mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict',
      fontFamily: 'Arial, Helvetica, sans-serif', themeVariables: { fontSize: '15px' },
      flowchart: { htmlLabels: true, curve: 'basis' }, er: { layoutDirection: 'TB' },
      class: { hideEmptyMembersBox: true } });
    const { svg } = await mermaid.render('diagram', ${JSON.stringify(source)});
    const out = document.getElementById('out');
    out.innerHTML = svg;
    // Mermaid sizes the SVG to its container; draw it at its natural size instead.
    const el = out.querySelector('svg');
    const vb = el.viewBox.baseVal;
    el.style.maxWidth = 'none';
    el.setAttribute('width', vb.width);
    el.setAttribute('height', vb.height);
    return out.innerHTML;
  })()`);
  writeFileSync(join(here, `${name}.svg`), svg);
  await screenshot('#out', join(here, `${name}.png`));
}

// ---- Wireframes ----------------------------------------------------------------------------
const wfDir = join(here, 'src', 'wireframes');
const css = readFileSync(join(wfDir, 'wf.css'), 'utf8');
for (const file of readdirSync(wfDir).filter((f) => f.endsWith('.html')).sort()) {
  const name = `wireframe-${file.replace(/\.html$/, '')}`;
  if (only.length && !only.includes(name)) continue;
  const html = readFileSync(join(wfDir, file), 'utf8').replace('<link rel="stylesheet" href="wf.css">', `<style>${css}</style>`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1300, height: 1000, deviceScaleFactor: SCALE, mobile: false });
  await load(`${html}`.replace('<body>', '<body><div id="wf" style="display:inline-block">').replace('</body>', '</div></body>'));
  await screenshot('#wf', join(here, `${name}.png`));
}

ws.close();
browser.kill();
await sleep(300);
rmSync(profile, { recursive: true, force: true });
