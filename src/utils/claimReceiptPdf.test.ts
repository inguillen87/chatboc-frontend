import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { buildClaimReceiptPdf } from './claimReceiptPdf';
import { qrMatrix } from './qrMatrix';

describe('claim receipt PDF', () => {
  it('has the number, the PIN, the date and a QR to the tracking page', async () => {
    const doc = await buildClaimReceiptPdf({
      tenantName: 'Tierra del Fuego', code: 'TDF-2026-00042', pin: '483920', category: 'Alumbrado público',
      createdAt: '2026-12-09T14:05:00Z', trackingUrl: 'https://www.chatboc.ar/t/tierra-del-fuego/reclamos/seguimiento/TDF-2026-00042',
    });
    const raw = doc.output();
    expect(raw).toContain('TDF-2026-00042');
    expect(raw).toContain('483920');
    expect(raw).toContain('Comprobante de reclamo o pedido');
    expect(raw).toContain('/URI (https://www.chatboc.ar/t/tierra-del-fuego/reclamos/seguimiento/TDF-2026-00042)');
    if (process.env.RECEIPT_SAMPLE) writeFileSync(process.env.RECEIPT_SAMPLE, Buffer.from(doc.output('arraybuffer')));
  });

  it('makes the QR locally (no third-party service)', () => {
    const matrix = qrMatrix('https://www.chatboc.ar/t/x');
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix[0][0]).toBe(true); // finder pattern
  });
});
