// Lab: the example portal in light and dark, desktop and phone, plus a host page that declares dark color-scheme.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [name, scheme, viewport] of [['claro', 'light', { width: 1366, height: 900 }], ['oscuro', 'dark', { width: 1366, height: 900 }], ['celular-oscuro', 'dark', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport, colorScheme: scheme });
  // Like the deployment rewrites: /iframe/* paths are served by iframe.html.
  const shell = await (await fetch('http://127.0.0.1:5199/iframe.html')).text();
  await ctx.route(/127\.0\.0\.1:5199\/iframe\/(ejemplo|asistente)\//, (route) => route.fulfill({ contentType: 'text/html', body: shell }));
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:5199/iframe/ejemplo/tierra-del-fuego', { waitUntil: 'load' });
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `/home/claude/lab/shots/demo-${name}.png` });
  console.log(name, await page.evaluate(() => ({ theme: document.querySelector('.demo-site')?.dataset.theme, bubble: !!document.getElementById('chatboc-widget-root') })));
  await ctx.close();
}
// Host page with :root { color-scheme: dark }
const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
const page = await ctx.newPage();
await page.setContent(`<!doctype html><html style="color-scheme:dark"><body style="margin:0;background:#f4f6f8;height:100vh">
  <script src="http://127.0.0.1:5199/widget.js" async data-tenant="tierra-del-fuego" data-iframe-path="/iframe.html"></script></body></html>`, { waitUntil: 'load' });
await page.waitForTimeout(8000);
await page.evaluate(() => { const f = document.getElementById('chatboc-widget-root').shadowRoot.querySelector('iframe'); f.style.clipPath = ''; });
await page.screenshot({ path: '/home/claude/lab/shots/host-dark-scheme.png', clip: { x: 700, y: 400, width: 200, height: 200 } });
await page.evaluate(() => { const f = document.getElementById('chatboc-widget-root').shadowRoot.querySelector('iframe'); f.style.colorScheme = ''; });
await page.waitForTimeout(300);
await page.screenshot({ path: '/home/claude/lab/shots/host-dark-scheme-sin-arreglo.png', clip: { x: 700, y: 400, width: 200, height: 200 } });
await browser.close();
