import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const font = (weight: string) => fileURLToPath(new URL(`../assets/fonts/IBMPlexSansDevanagari-${weight}.woff`, import.meta.url));
export const FONT_FILES = { regular: font('Regular'), medium: font('Medium'), semibold: font('SemiBold') };
export const INK = { navy: '#0b2545', green: '#0b7a55', body: '#26364d', muted: '#5b6b82', line: '#d9e0e8', soft: '#f4f7f9' };

type Doc = PDFKit.PDFDocument;
export type Brand = { name: string; address: string; phone: string; logo: Buffer | null; /** Printed on everything until the website is live. */ mark: string | null };

export function render(options: PDFKit.PDFDocumentOptions, draw: (doc: Doc) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true, ...options });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
    doc.registerFont('regular', FONT_FILES.regular).registerFont('medium', FONT_FILES.medium).registerFont('semibold', FONT_FILES.semibold);
    try {
      draw(doc.font('regular'));
      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

export const formatDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' }) : '';
export const formatDateTime = (d: Date | string) =>
  `${new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })} IST`;

/** A report with a letterhead, a title, and page footers. */
export function report(brand: Brand, title: string, subtitle: string, draw: (doc: Doc) => void, { landscape = false, demo = false } = {}) {
  const mark = demo ? 'DEMO DATA' : brand.mark;
  return render({ layout: landscape ? 'landscape' : 'portrait', margins: { top: 40, left: 40, right: 40, bottom: 56 }, info: { Title: `${title}: ${brand.name}`, Author: brand.name } }, (doc) => {
    const { left } = doc.page.margins;
    const width = doc.page.width - 80;
    let x = left;
    if (brand.logo) {
      doc.image(brand.logo, left, 40, { fit: [40, 40] });
      x += 52;
    }
    doc.font('semibold').fontSize(14).fillColor(INK.navy).text(brand.name, x, 40, { width: width - (x - left) });
    doc.font('regular').fontSize(8.5).fillColor(INK.muted).text(`${brand.address}  ·  ${brand.phone}`, { width: width - (x - left) });
    const ruleY = Math.max(doc.y, 80) + 8;
    doc.moveTo(left, ruleY).lineTo(left + width, ruleY).lineWidth(1.5).strokeColor(INK.green).stroke();
    doc.font('semibold').fontSize(18).fillColor(INK.navy).text(title, left, ruleY + 16, { width });
    if (subtitle) doc.font('regular').fontSize(9.5).fillColor(INK.muted).text(subtitle, { width });
    doc.moveDown(1);
    draw(doc);

    const { start, count } = doc.bufferedPageRange();
    const stamp = `Generated ${formatDateTime(new Date())}. Information supplied by the pharmacy; not issued or endorsed by any government authority.`;
    for (let i = start; i < start + count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;
      if (mark) {
        const [w, h] = [doc.page.width, doc.page.height];
        const size = mark.length > 10 ? 58 : 84;
        doc.save().rotate(landscape ? -30 : -52, { origin: [w / 2, h / 2] }).font('semibold').fontSize(size).fillColor('#b42318', 0.13);
        doc.text(mark, w / 2 - 500, h / 2 - size / 2, { width: 1000, align: 'center', lineBreak: false }).restore().fillOpacity(1);
      }
      const y = doc.page.height - 38;
      doc.moveTo(left, y - 8).lineTo(left + width, y - 8).lineWidth(0.5).strokeColor(INK.line).stroke();
      doc.font('regular').fontSize(7.5).fillColor(INK.muted);
      doc.text(mark ? `${mark}. ${stamp}` : stamp, left, y, { width: width - 70, lineBreak: false });
      doc.text(`Page ${i + 1} of ${count}`, left + width - 70, y, { width: 70, align: 'right', lineBreak: false });
    }
  });
}

export function heading(doc: Doc, text: string) {
  if (doc.y > doc.page.height - 160) doc.addPage();
  doc.moveDown(0.8).font('semibold').fontSize(12).fillColor(INK.navy).text(text, doc.page.margins.left).moveDown(0.4);
}

/** Label and value rows. Empty values are left out. */
export function facts(doc: Doc, rows: [string, string | null | undefined][]) {
  const left = doc.page.margins.left;
  const width = doc.page.width - left * 2;
  for (const [label, value] of rows) {
    if (!value) continue;
    doc.font('regular').fontSize(10);
    const height = Math.max(doc.heightOfString(label, { width: 160 }), doc.heightOfString(value, { width: width - 170 }), 14) + 9;
    if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage();
    const y = doc.y;
    doc.fillColor(INK.muted).text(label, left, y + 4, { width: 160 });
    doc.fillColor(INK.body).text(value, left + 170, y + 4, { width: width - 170 });
    doc.moveTo(left, y + height).lineTo(left + width, y + height).lineWidth(0.5).strokeColor(INK.line).stroke();
    doc.x = left;
    doc.y = y + height;
  }
}

export type Column = { label: string; width: number; align?: 'left' | 'right'; bold?: boolean };
/** A table whose header repeats on every page. Column widths are proportions. */
export function table(doc: Doc, columns: Column[], rows: string[][]) {
  const left = doc.page.margins.left;
  const total = doc.page.width - left * 2;
  const unit = total / columns.reduce((n, c) => n + c.width, 0);
  const pad = 5;
  const line = (cells: string[], head: boolean) => {
    const style = (c: Column) => doc.font(head || c.bold ? 'medium' : 'regular').fontSize(8);
    const height = Math.max(...cells.map((t, i) => style(columns[i]!).heightOfString(t || ' ', { width: columns[i]!.width * unit - pad * 2 }))) + pad * 2;
    if (!head && doc.y + height > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      line(columns.map((c) => c.label), true);
    }
    const y = doc.y;
    if (head) doc.rect(left, y, total, height).fill(INK.soft);
    let x = left;
    cells.forEach((t, i) => {
      const c = columns[i]!;
      style(c).fillColor(head ? INK.navy : INK.body).text(t, x + pad, y + pad, { width: c.width * unit - pad * 2, align: c.align });
      x += c.width * unit;
    });
    doc.moveTo(left, y + height).lineTo(left + total, y + height).lineWidth(0.5).strokeColor(INK.line).stroke();
    doc.x = left;
    doc.y = y + height;
  };
  line(columns.map((c) => c.label), true);
  for (const row of rows) line(row, false);
}
