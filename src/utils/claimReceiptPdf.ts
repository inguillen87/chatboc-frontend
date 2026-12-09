import { qrMatrix } from '@/utils/qrMatrix';

export type ClaimReceiptPdfInput = {
  tenantName: string;
  code: string;
  pin: string;
  category: string | null;
  createdAt: string;
  trackingUrl: string;
};

const formatDate = (value: string) => {
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime()) ? date : new Date();
  return valid.toLocaleString('es-AR', { dateStyle: 'long', timeStyle: 'short' });
};

/** A one-page receipt, like a bank ticket: number, PIN, date and a QR to follow the claim. */
export async function buildClaimReceiptPdf(input: ClaimReceiptPdfInput) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const margin = 20;
  doc.setProperties({
    title: `Comprobante de reclamo ${input.code} - ${input.tenantName}`,
    subject: 'Comprobante de reclamo o pedido',
    author: input.tenantName,
    creator: 'Chatboc',
  });
  doc.setLanguage?.('es-AR');

  doc.setFillColor(17, 45, 78);
  doc.rect(0, 0, width, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(input.tenantName, margin, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text('Comprobante de reclamo o pedido', margin, 25);

  doc.setTextColor(20, 20, 20);
  let y = 52;
  doc.setFontSize(11);
  doc.setTextColor(90, 90, 90);
  doc.text('Número o referencia', margin, y);
  doc.setTextColor(20, 20, 20);
  doc.setFont('courier', 'bold');
  doc.setFontSize(26);
  doc.text(input.code, margin, y + 11);

  y += 28;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(90, 90, 90);
  doc.text('PIN de acceso', margin, y);
  doc.setTextColor(20, 20, 20);
  doc.setFont('courier', 'bold');
  doc.setFontSize(20);
  doc.text(input.pin, margin, y + 9);

  y += 22;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(90, 90, 90);
  doc.text('Fecha', margin, y);
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(13);
  doc.text(formatDate(input.createdAt), margin, y + 7);
  if (input.category) {
    y += 16;
    doc.setFontSize(11);
    doc.setTextColor(90, 90, 90);
    doc.text('Tema', margin, y);
    doc.setTextColor(20, 20, 20);
    doc.setFontSize(13);
    doc.text(doc.splitTextToSize(input.category, 95), margin, y + 7);
  }

  if (input.trackingUrl) {
    const box = 62;
    const left = width - margin - box;
    const top = 46;
    const matrix = qrMatrix(input.trackingUrl);
    const cell = box / (matrix.length + 8);
    doc.setFillColor(255, 255, 255);
    doc.rect(left, top, box, box, 'F');
    doc.setFillColor(0, 0, 0);
    matrix.forEach((row, ry) => row.forEach((on, rx) => {
      if (on) doc.rect(left + (rx + 4) * cell, top + (ry + 4) * cell, cell + 0.01, cell + 0.01, 'F');
    }));
    doc.setDrawColor(200, 200, 200);
    doc.rect(left, top, box, box, 'S');
    doc.setFontSize(10);
    doc.setTextColor(60, 60, 60);
    doc.text(['Escaneá el código con el', 'celular para ver cómo', 'avanza tu reclamo.'], left + box / 2, top + box + 6, { align: 'center' });
  }

  y = Math.max(y + 24, 140);
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y, width - margin, y);
  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 20, 20);
  doc.text('Cómo seguir tu reclamo', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const steps = [
    '1. Escaneá el código QR o entrá al enlace de seguimiento.',
    '2. Ingresá el PIN de acceso que figura arriba.',
    '3. Vas a ver el estado y las novedades. Desde ahí también podés pedir que se cancele.',
  ];
  y += 8;
  for (const step of steps) {
    const lines = doc.splitTextToSize(step, width - margin * 2);
    doc.text(lines, margin, y);
    y += lines.length * 6 + 1;
  }
  if (input.trackingUrl) {
    y += 3;
    doc.setFontSize(9);
    doc.setTextColor(17, 45, 78);
    const link = doc.splitTextToSize(input.trackingUrl, width - margin * 2);
    doc.textWithLink(link[0], margin, y, { url: input.trackingUrl });
    for (const extra of link.slice(1)) { y += 5; doc.text(extra, margin, y); }
  }

  y += 14;
  doc.setFillColor(255, 244, 229);
  doc.rect(margin, y - 6, width - margin * 2, 16, 'F');
  doc.setFontSize(10);
  doc.setTextColor(100, 60, 0);
  doc.text('Guardá este comprobante. No compartas el PIN: con el número y el PIN', margin + 4, y);
  doc.text('cualquier persona puede ver los avances de tu reclamo.', margin + 4, y + 5);

  doc.setFontSize(8);
  doc.setTextColor(140, 140, 140);
  doc.text(`Emitido el ${formatDate(new Date().toISOString())} · ${input.tenantName}`, margin, 285);
  return doc;
}
