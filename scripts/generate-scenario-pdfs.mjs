import PDFDocument from 'pdfkit';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { fileURLToPath } from 'node:url';
import { sampleConfirmation, seedState } from '../server/src/domain.js';

const folder = 'test-documents/four-cases';
const sample = sampleConfirmation();
const order = seedState().orders[0];
const cases = [
  { name: '01-On-time-lower-prices', confirmationNumber: 'AB26/001001',
    description: 'Full quantities, original delivery dates, lower net prices.',
    dates: ['2026-11-18', '2026-11-18', '2026-11-18', '2026-11-18', '2026-11-25'],
    prices: [4.25, 36.90, 82.50, 0.11, 25.90], quantities: [50, 10, 4, 500, 12] },
  { name: '02-Late-delivery-higher-prices', confirmationNumber: 'AB26/001002',
    description: 'Full quantities, later deliveries, higher net prices.',
    dates: ['2026-11-30', '2026-12-02', '2026-12-04', '2026-11-27', '2026-12-15'],
    prices: [5.10, 41.20, 94.50, 0.13, 29.20], quantities: [50, 10, 4, 500, 12] },
  { name: '03-Partial-quantities', confirmationNumber: 'AB26/001003',
    description: 'Partial confirmed quantities; unconfirmed remainder retains its existing schedule.',
    dates: ['2026-11-19', '2026-11-20', '2026-11-23', '2026-11-19', '2026-11-26'],
    prices: [4.60, 38.00, 86.50, 0.12, 27.00], quantities: [20, 4, 2, 200, 5] },
  { name: '04-Mixed-delivery-discount', confirmationNumber: 'AB26/001004',
    description: 'Mixed early/late dates; sensor net price already includes a 10% discount.',
    dates: ['2026-11-17', '2026-11-26', '2026-11-18', '2026-11-24', '2026-12-03'],
    prices: [4.50, 39.75, 84.00, 0.115, 24.66], quantities: [50, 10, 4, 500, 12] },
];
const money = n => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const date = s => s.split('-').reverse().join('.');
mkdirSync(folder, { recursive: true });
for (const scenario of cases) {
  const path = `${folder}/Auftragsbestaetigung-${scenario.name}.pdf`;
  if (existsSync(path)) throw new Error(`Refusing to overwrite existing file: ${path}`);
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks = [];
  const completed = new Promise((resolve, reject) => {
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  doc.fontSize(10).fillColor('#556b82').text('BEISPIEL INDUSTRIEBEDARF AG');
  doc.text('MUSTERDOKUMENT - FIKTIVE DATEN - IMPORTTEST');
  doc.moveDown().fontSize(22).fillColor('#131e29').text('Auftragsbestätigung');
  doc.moveDown().fontSize(10).text(`Lieferant: ${sample.supplier}\nIhre Bestellnummer: ${sample.orderReference}\nBestätigungsnr.: ${scenario.confirmationNumber}\nBelegdatum: 12.11.2026\nWährung: EUR`);
  let net = 0;
  sample.lines.forEach((line, i) => {
    const total = Math.round(scenario.quantities[i] * scenario.prices[i] * 100) / 100;
    net += total;
    doc.moveDown().fontSize(12).text(`${line.position} ${order.lines[i].description}`);
    doc.fontSize(10).text(`Art.-Nr.: ${line.supplierItemCode} | Ihre Artikelnummer: ${line.itemCode}\nMenge: ${scenario.quantities[i]} ${line.unit} | Lieferdatum: ${date(scenario.dates[i])}\nPreis netto je Einheit: ${money(scenario.prices[i])} EUR | Gesamt: ${money(total)} EUR`);
  });
  if (scenario.name.startsWith('03')) doc.moveDown().fontSize(9).text('Teilmengenbestätigung: Nur die oben aufgeführten Mengen sind bestätigt. Die übrigen offenen Mengen sind in diesem Dokument nicht bestätigt.');
  if (scenario.name.startsWith('04')) doc.moveDown().fontSize(9).text('Position 50: Listenpreis 27,40 EUR abzüglich 10 % Rabatt. Nettoeinheitspreis nach Rabatt: 24,66 EUR. Rabatt ist im Nettopreis bereits enthalten.');
  net = Math.round(net * 100) / 100;
  const tax = Math.round(net * 0.19 * 100) / 100;
  doc.moveDown().fontSize(10).text(`Nettobetrag: ${money(net)} EUR | USt 19 %: ${money(tax)} EUR | Gesamtbetrag: ${money(net + tax)} EUR`);
  doc.fontSize(9).fillColor('#556b82').text(`${scenario.confirmationNumber} | ${sample.orderReference} | Seite 1 von 1`, 40, 780);
  doc.end();
  const buffer = await completed;
  const task = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false,
    standardFontDataUrl: fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)).replaceAll('\\', '/') });
  try {
    const pdf = await task.promise;
    if (pdf.numPages !== 1) throw new Error(`${path}: expected one page`);
    const text = (await (await pdf.getPage(1)).getTextContent()).items.map(x => x.str).join(' ');
    for (const expected of [scenario.confirmationNumber, sample.orderReference, ...sample.lines.map(x => x.itemCode), ...scenario.prices.map(money)]) {
      if (!text.includes(expected)) throw new Error(`${path}: missing ${expected}`);
    }
    writeFileSync(path, buffer, { flag: 'wx' });
    console.log(`Verified ${path}: 1 page, 5 items, ${scenario.confirmationNumber}`);
  } finally { await task.destroy(); }
}
