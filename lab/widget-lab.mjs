// Lab: the host script sizes the chat with the real page viewport.
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const results = [];
for (const [name, viewport] of [['escritorio', { width: 1280, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  await page.route('**/iframe**', r => r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }));
  await page.goto('http://127.0.0.1:5199/lab/widget-lab.html');
  await page.waitForFunction(() => document.getElementById('chatboc-widget-root')?.shadowRoot?.querySelector('iframe'));
  const size = () => page.evaluate(() => { const r = document.getElementById('chatboc-widget-root').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  const send = (dims, isOpen) => page.evaluate(([dims, isOpen]) => {
    const f = document.getElementById('chatboc-widget-root').shadowRoot.querySelector('iframe');
    f.contentWindow.eval(`parent.postMessage(${JSON.stringify({ type: 'chatboc-state-change', widgetId: f.id, dimensions: dims, isOpen })}, '*')`);
  }, [dims, isOpen]);
  await send({ width: '56px', height: '100dvh' }, true); await page.waitForTimeout(400);
  const open = await size();
  await send({ width: '72px', height: '72px' }, false); await page.waitForTimeout(400);
  const closed = await size();
  results.push(`${name}: abierto=${open.join('x')} cerrado=${closed.join('x')}`);
  await page.close();
}
await browser.close();
console.log(results.join('\n'));
