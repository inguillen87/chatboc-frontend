import qrcodegen from '@/vendor/qrcodegen';

/** QR modules for a text, made in the browser: the link never goes to a third-party service. */
export const qrMatrix = (text: string): boolean[][] => {
  const code = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM);
  return Array.from({ length: code.size }, (_, y) => Array.from({ length: code.size }, (_, x) => code.getModule(x, y)));
};
