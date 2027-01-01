import * as fontkit from 'fontkit';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { getSettings } from '../db.ts';
import { FONT_FILES, INK, render } from './pdf.ts';
import { getBrand } from './reports.ts';

export const stockUrl = (siteUrl: string) => `${siteUrl}/medicines`;

/** The code as one vector path, `size` units wide without its quiet zone. */
function qrPath(url: string, size: number) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'Q' });
  const u = size / modules.size;
  let d = '';
  for (let y = 0; y < modules.size; y++)
    for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x * u} ${y * u}h${u}v${u}h${-u}z`;
  return d;
}

const face = { medium: fontkit.openSync(FONT_FILES.medium) as fontkit.Font, semibold: fontkit.openSync(FONT_FILES.semibold) as fontkit.Font };

/** Text as outlines, so the PNG looks the same on servers with no fonts installed. */
export function textPath(text: string, o: { font: keyof typeof face; size: number; cx: number; y: number; max: number; fill: string }) {
  const f = face[o.font];
  const run = f.layout(text);
  const natural = (run.advanceWidth / f.unitsPerEm) * o.size;
  const scale = (o.size / f.unitsPerEm) * Math.min(1, o.max / natural);
  let x = 0;
  const glyphs = run.glyphs.map((g, i) => {
    const p = run.positions[i]!;
    const out = `<path transform="translate(${x + p.xOffset} ${p.yOffset})" d="${g.path.toSVG()}"/>`;
    x += p.xAdvance;
    return out;
  });
  return `<g fill="${o.fill}" transform="translate(${o.cx - (x * scale) / 2} ${o.y}) scale(${scale} ${-scale})">${glyphs.join('')}</g>`;
}

const printable = (url: string) => url.replace(/^https?:\/\//, '');

export async function qrPng() {
  const [brand, settings] = await Promise.all([getBrand(), getSettings()]);
  const url = stockUrl(settings.siteUrl);
  const W = 1200;
  const H = 1560;
  const logo = brand.logo ? await sharp(brand.logo).resize(150, 150, { fit: 'contain', background: '#ffffff' }).png().toBuffer() : null;
  const top = logo ? 250 : 90;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#fff"/>
    ${logo ? `<image x="${W / 2 - 75}" y="70" width="150" height="150" xlink:href="data:image/png;base64,${logo.toString('base64')}"/>` : ''}
    ${textPath(brand.name, { font: 'semibold', size: 60, cx: W / 2, y: top + 50, max: 1040, fill: INK.navy })}
    <path transform="translate(${(W - 880) / 2} ${top + 130})" d="${qrPath(url, 880)}" fill="#000" shape-rendering="crispEdges"/>
    ${textPath('Scan to check our medicine stock', { font: 'medium', size: 46, cx: W / 2, y: top + 1130, max: 1040, fill: INK.navy })}
    ${textPath(printable(url), { font: 'medium', size: 38, cx: W / 2, y: top + 1200, max: 1040, fill: INK.green })}
    ${brand.mark ? textPath(`${brand.mark}: do not display`, { font: 'medium', size: 26, cx: W / 2, y: H - 30, max: 1040, fill: '#b42318' }) : ''}
  </svg>`;
  return sharp(Buffer.from(svg)).flatten({ background: '#ffffff' }).png().toBuffer();
}

/** `card` is an A6 counter card, `poster` a full A4 sheet. */
export async function qrPdf(kind: 'card' | 'poster') {
  const [brand, settings] = await Promise.all([getBrand(), getSettings()]);
  const url = stockUrl(settings.siteUrl);
  const poster = kind === 'poster';
  return render({ size: poster ? 'A4' : 'A6', margin: 0, info: { Title: `Medicine stock QR: ${brand.name}`, Author: brand.name } }, (doc) => {
    const W = doc.page.width;
    const k = W / 595.28;
    const side = 56 * k;
    const width = W - side * 2;
    const line = (text: string, y: number, size: number, font: string, colour: string, lines = 1) => {
      doc.font(font);
      let s = size * k;
      while (s > 6 * k && doc.fontSize(s).heightOfString(text, { width, lineGap: 0 }) > doc.currentLineHeight(true) * lines + 0.5) s -= 0.5 * k;
      doc.fillColor(colour).text(text, side, y * k, { width, align: 'center' });
    };
    if (brand.logo) doc.image(brand.logo, W / 2 - 34 * k, 48 * k, { fit: [68 * k, 68 * k], align: 'center', valign: 'center' });
    line(brand.name, 126, 27, 'semibold', INK.navy);
    if (poster) line(brand.address, 164, 11, 'regular', INK.muted, 2);
    doc.save().translate((W - 350 * k) / 2, 212 * k).path(qrPath(url, 350 * k)).fill('#000').restore();
    line('Scan to check our medicine stock', 588, 26, 'semibold', INK.navy);
    line('दवाओं का स्टॉक देखने के लिए स्कैन करें', 626, 20, 'medium', INK.navy);
    line(printable(url), 674, 18, 'medium', INK.green);
    if (poster) {
      doc.moveTo(side, 730).lineTo(W - side, 730).lineWidth(0.75).strokeColor(INK.line).stroke();
      line('The page shows our drug licence, registered pharmacist and the latest published stock. Medicines are not sold online.', 744, 10.5, 'regular', INK.muted, 2);
      line(`${brand.phone}`, 780, 12, 'medium', INK.navy);
    }
    if (brand.mark) line(`${brand.mark}: do not display`, 806, 13, 'medium', '#b42318');
  });
}
