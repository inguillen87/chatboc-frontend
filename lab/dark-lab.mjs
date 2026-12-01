// Lab: the closed launcher on a light site when something (forced dark mode, an
// extension) paints the frame backdrop black. Only the avatar and the greeting may show.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const [name, viewport] of [['escritorio', { width: 1280, height: 800 }], ['celular', { width: 390, height: 780 }]]) {
  const ctx = await browser.newContext({ viewport, colorScheme: 'dark' });
  await ctx.addInitScript(() => {
    if (location.port !== '5199') return;
    const paint = () => { const st = document.createElement('style'); st.textContent = 'html{background:#000!important}'; (document.head || document.documentElement).appendChild(st); };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', paint) : paint();
  });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#f4f6f8;height:100vh"><h1 style="padding:24px;font-family:sans-serif">Sitio de prueba</h1>
    <script src="http://127.0.0.1:5199/widget.js" async data-tenant="tierra-del-fuego" data-iframe-path="/iframe.html"></script></body></html>`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('chatboc-widget-root')?.shadowRoot?.querySelector('iframe'), null, { timeout: 30000 });
  const shots = [];
  for (const t of [3000, 6000]) {
    await page.waitForTimeout(t === 3000 ? 3000 : 3000);
    const st = await page.evaluate(() => { const h = document.getElementById('chatboc-widget-root'); const f = h.shadowRoot.querySelector('iframe'); return { size: [h.style.width, h.style.height], clip: f.style.clipPath.slice(0, 90), filter: h.style.filter ? 'si' : 'no' }; });
    const file = `/home/claude/lab/shots/clip-${name}-${t}.png`;
    await page.screenshot({ path: file, clip: { x: viewport.width - 470, y: viewport.height - 250, width: 470, height: 250 } });
    shots.push(`${t}ms ${JSON.stringify(st)}`);
  }
  const f = page.frames().find((fr) => fr.url().includes('5199'));
  await f.getByRole('button', { name: /Abrir el asistente/ }).first().click();
  await page.waitForTimeout(1500);
  const opened = await page.evaluate(() => { const h = document.getElementById('chatboc-widget-root'); return { size: [h.style.width, h.style.height], clip: h.shadowRoot.querySelector('iframe').style.clipPath || 'ninguno' }; });
  console.log(name, shots.join(' | '), '| abierto', JSON.stringify(opened));
  await ctx.close();
}
await browser.close();
