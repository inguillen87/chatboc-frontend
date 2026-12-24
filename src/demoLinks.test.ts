import { describe, expect, it, vi } from 'vitest';
import { DEMOS, enlaceDemo, previaDemo, respuestaPreviaDemo, textoDemo } from './demoLinks';

const HTML = '<html><head><title>Chatboc</title><meta property="og:title" content="Chatboc" /><meta name="description" content="x" /></head><body></body></html>';
const pedir = (ruta: string, agente: string) => new Request(`https://www.chatboc.ar${ruta}`, { headers: { 'user-agent': agente } });

describe('demo links', () => {
  it('keeps only plain text, without addresses or markup', () => {
    expect(textoDemo('  San  Martín (Mendoza) ')).toBe('San Martín (Mendoza)');
    expect(textoDemo('<script>x</script> https://malo.com')).toBe('script x script https malo com');
    expect(textoDemo('a'.repeat(200))).toHaveLength(60); expect(textoDemo(null)).toBe('');
  });
  it('writes a link the demo can read back', () => {
    const url = new URL(enlaceDemo('/municipios/probar', { ciudad: 'Río Grande', provincia: 'Tierra del Fuego', departamento: '' }));
    expect(url.searchParams.get('ciudad')).toBe('Río Grande'); expect(url.searchParams.has('departamento')).toBe(false);
  });
  it('shows the client’s name in the card, always as a Chatboc demo', () => {
    const html = previaDemo(HTML, new URL('https://www.chatboc.ar/municipios/probar?ciudad=Jun%C3%ADn'))!;
    expect(html).toContain('og:title" content="Mirá Junín funcionando"'); expect(html).toContain('Demo de Chatboc con datos de ejemplo.');
    expect(html.match(/og:title/g)).toHaveLength(1);
    expect(previaDemo(HTML, new URL('https://www.chatboc.ar/comunidades/probar?nombre=%22%3E%3Cscript%3E'))).not.toContain('<script');
    expect(previaDemo(HTML, new URL('https://www.chatboc.ar/otra'))).toBeNull();
  });
  it('answers preview readers only, and never breaks the page', async () => {
    const cargar = vi.fn(async () => new Response(HTML)) as unknown as typeof fetch;
    expect(await respuestaPreviaDemo(pedir('/comercios/probar', 'Mozilla/5.0'), cargar)).toBeNull(); expect(cargar).not.toHaveBeenCalled();
    expect(await (await respuestaPreviaDemo(pedir('/comercios/probar', 'WhatsApp/2.23'), cargar))!.text()).toContain(DEMOS['/comercios/probar'].generico);
    expect(await respuestaPreviaDemo(pedir('/comercios/probar', 'WhatsApp/2.23'), vi.fn().mockRejectedValue(new Error('x')))).toBeNull();
  });
});
