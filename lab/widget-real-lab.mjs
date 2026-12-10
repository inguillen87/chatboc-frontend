// Lab: real widget.js + real chat frame (local), open it like a person and measure.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const out = [];
for (const [name, viewport] of [['escritorio', { width: 1280, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#f4f6f8"><h1 style="padding:24px;font-family:sans-serif">Sitio de prueba</h1>
    <script src="http://127.0.0.1:5199/widget.js" async data-tenant="tierra-del-fuego" data-iframe-path="/iframe.html"></script></body></html>`,
    { waitUntil: 'load' });
  const frameEl = await page.waitForFunction(() => document.getElementById('chatboc-widget-root')?.shadowRoot?.querySelector('iframe'), null, { timeout: 30000 });
  const frame = await (await frameEl.asElement()).contentFrame();
  const open = frame.getByRole('button', { name: /Abrir el asistente|Abrir chat|Abrir/i }).first();
  await open.waitFor({ timeout: 30000 });
  await open.click();
  await page.waitForTimeout(1500);
  const host = await page.evaluate(() => { const r = document.getElementById('chatboc-widget-root').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  const panel = await frame.evaluate(() => { const d = document.querySelector('[role=dialog]'); const r = d?.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height)] : null; });
  await page.screenshot({ path: `/home/claude/lab/shots/widget-real-${name}.png` });
  out.push(`${name}: marco=${host.join('x')} panel=${panel ? panel.join('x') : 'sin panel'}`);
  await page.close();
}
await browser.close();
console.log(out.join('\n'));
