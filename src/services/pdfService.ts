import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import arabicReshaper from 'arabic-persian-reshaper';
import { FIXED_STUDENT_FACULTY } from '../utils/constants.ts';
import type { GeneratedReport } from './reportService.ts';

const FONT_REGULAR_PATH = path.resolve(process.cwd(), 'assets/fonts/DejaVuSans.ttf');
const FONT_BOLD_PATH = path.resolve(process.cwd(), 'assets/fonts/DejaVuSans-Bold.ttf');
const LOGO_PATH = path.resolve(process.cwd(), 'public/assets/aistudio/image_8c77bc58.png');

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

function containsArabic(text: string): boolean {
  return ARABIC_CHAR_RE.test(text);
}

/**
 * Shapes Arabic contextual forms (isolated/initial/medial/final + lam-alef ligatures)
 * while preserving logical order for PDFKit's built-in BiDi text engine.
 * Replace Unicode em-dash with hyphen-minus for universal font coverage.
 */
export function formatArabicPdfText(input: string): string {
  const raw = String(input ?? '').replace(/\u2014/g, '-').trim();
  if (!raw) return '';
  if (!containsArabic(raw)) return raw;

  return raw
    .split('\n')
    .map((line) => (line.trim() ? arabicReshaper.ArabicShaper.convertArabic(line) : ''))
    .join('\n');
}

function wrapVisualLines(text: string, doc: PDFKit.PDFDocument, maxWidth: number): string[] {
  const raw = String(text ?? '').replace(/\u2014/g, '-').trim() || '-';
  const fullFormatted = formatArabicPdfText(raw);
  if (doc.widthOfString(fullFormatted) <= maxWidth) {
    return [fullFormatted];
  }

  const words = raw.split(/\s+/);
  const logicalLines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (doc.widthOfString(formatArabicPdfText(candidate)) <= maxWidth) {
      current = candidate;
    } else {
      if (current) logicalLines.push(current);
      current = word;
    }
  }
  if (current) logicalLines.push(current);

  if (logicalLines.length === 0) return ['-'];
  return logicalLines.map((line) => formatArabicPdfText(line));
}

export async function generateReportPdfBuffer(report: GeneratedReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      bufferPages: true,
      info: {
        Title: report.titleAr,
        Author: 'الاتحاد العام للطلبة الموريتانيين - U.G.E.M',
        Subject: report.subtitleAr,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const hasRegularFont = fs.existsSync(FONT_REGULAR_PATH);
    const hasBoldFont = fs.existsSync(FONT_BOLD_PATH);
    const hasLogo = fs.existsSync(LOGO_PATH);

    if (hasRegularFont) doc.registerFont('UgemRegular', FONT_REGULAR_PATH);
    if (hasBoldFont) doc.registerFont('UgemBold', FONT_BOLD_PATH);

    const regularFont = hasRegularFont ? 'UgemRegular' : 'Helvetica';
    const boldFont = hasBoldFont ? 'UgemBold' : regularFont;

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const marginX = 36;
    const contentWidth = pageWidth - marginX * 2;

    const drawHeader = () => {
      doc.rect(marginX, 26, contentWidth, 66).fill('#0D4A2E');
      doc.rect(marginX, 92, contentWidth, 4).fill('#EAB308');

      if (hasLogo) {
        doc.circle(pageWidth - marginX - 36, 59, 24).fill('#FFFFFF');
        doc.image(LOGO_PATH, pageWidth - marginX - 56, 39, { width: 40, height: 40 });
      }

      doc.fillColor('#FFFFFF').font(boldFont).fontSize(13.5);
      doc.text(
        formatArabicPdfText('الاتحاد العام للطلبة الموريتانيين'),
        marginX + 220,
        37,
        {
          width: contentWidth - (hasLogo ? 290 : 232),
          align: 'right',
          wordSpacing: 2.5,
          lineBreak: false,
        }
      );

      doc.fillColor('#FDE047').font(boldFont).fontSize(10.5);
      doc.text(formatArabicPdfText(report.titleAr), marginX + 220, 62, {
        width: contentWidth - (hasLogo ? 290 : 232),
        align: 'right',
        wordSpacing: 2.5,
        lineBreak: false,
      });

      const dateStr = new Date(report.generatedAt).toISOString().slice(0, 10);
      doc.fillColor('#E5E7EB').font(regularFont).fontSize(9);
      doc.text(formatArabicPdfText(`تاريخ الإنشاء: ${dateStr}`), marginX + 14, 40, {
        width: 210,
        align: 'left',
        wordSpacing: 2,
        lineBreak: false,
      });

      const periodText =
        report.filters.from || report.filters.to
          ? `الفترة: ${report.filters.from || 'البداية'} إلى ${report.filters.to || 'الآن'}`
          : 'الفترة: كافة السجلات';
      doc.text(formatArabicPdfText(periodText), marginX + 14, 62, {
        width: 210,
        align: 'left',
        wordSpacing: 2,
        lineBreak: false,
      });
    };

    drawHeader();

    let cursorY = 110;

    if (report.summary.length > 0) {
      const boxWidth = Math.min(200, Math.floor(contentWidth / report.summary.length) - 8);
      let boxX = pageWidth - marginX - boxWidth;
      for (const metric of report.summary) {
        doc.roundedRect(boxX, cursorY, boxWidth, 42, 6).fillAndStroke('#FFFDF4', '#EAB308');
        doc
          .fillColor('#6B571B')
          .font(regularFont)
          .fontSize(8.5)
          .text(formatArabicPdfText(metric.label), boxX + 10, cursorY + 7, {
            width: boxWidth - 20,
            align: 'right',
            wordSpacing: 2,
            lineBreak: false,
          });
        doc
          .fillColor('#0D4A2E')
          .font(boldFont)
          .fontSize(12)
          .text(formatArabicPdfText(String(metric.value)), boxX + 10, cursorY + 21, {
            width: boxWidth - 20,
            align: 'right',
            wordSpacing: 2,
            lineBreak: false,
          });
        boxX -= boxWidth + 8;
      }
      cursorY += 54;
    }

    const colsRtl = [...report.columns].reverse();
    const totalWeight = colsRtl.reduce((sum, col) => sum + (col.widthWeight || 1), 0);
    const colWidths = colsRtl.map((col) => ((col.widthWeight || 1) / totalWeight) * contentWidth);

    const drawTableHeader = (y: number) => {
      const headerHeight = 27;
      doc.rect(marginX, y, contentWidth, headerHeight).fill('#0D4A2E');
      let x = marginX;
      colsRtl.forEach((col, idx) => {
        const w = colWidths[idx];
        doc
          .fillColor('#FFFFFF')
          .font(boldFont)
          .fontSize(9)
          .text(formatArabicPdfText(col.label), x + 6, y + 7, {
            width: w - 12,
            align: 'right',
            wordSpacing: 2.5,
            lineBreak: false,
          });
        x += w;
      });
      return y + headerHeight;
    };

    cursorY = drawTableHeader(cursorY);

    if (report.rows.length === 0) {
      doc.rect(marginX, cursorY, contentWidth, 34).fillAndStroke('#FAF8F2', '#E2DDD0');
      doc
        .fillColor('#526158')
        .font(regularFont)
        .fontSize(10)
        .text(
          formatArabicPdfText('لا توجد بيانات مطابقة للفترة أو الفلاتر المحددة.'),
          marginX + 12,
          cursorY + 10,
          { width: contentWidth - 24, align: 'center', wordSpacing: 2.5, lineBreak: false }
        );
    } else {
      const bottomLimit = pageHeight - 54;
      report.rows.forEach((row, rowIdx) => {
        doc.font(regularFont).fontSize(8.5);
        const cellLines = colsRtl.map((col, idx) =>
          wrapVisualLines(String(row[col.key] ?? '-'), doc, Math.max(24, colWidths[idx] - 16))
        );
        const maxLines = Math.max(1, ...cellLines.map((lines) => lines.length));
        const rowHeight = Math.max(23, maxLines * 13.5 + 9);

        if (cursorY + rowHeight > bottomLimit) {
          doc.addPage({
            size: 'A4',
            layout: 'landscape',
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
          });
          drawHeader();
          cursorY = drawTableHeader(110);
        }

        const bgColor = rowIdx % 2 === 0 ? '#FFFFFF' : '#FAF8F2';
        doc.rect(marginX, cursorY, contentWidth, rowHeight).fillAndStroke(bgColor, '#E2DDD0');

        let x = marginX;
        colsRtl.forEach((_col, idx) => {
          const w = colWidths[idx];
          const lines = cellLines[idx];
          doc.fillColor('#142019').font(regularFont).fontSize(8.5);
          lines.forEach((line, lineIdx) => {
            doc.text(line, x + 6, cursorY + 6 + lineIdx * 13.5, {
              width: w - 12,
              align: 'right',
              wordSpacing: 2,
              lineBreak: false,
            });
          });
          x += w;
        });
        cursorY += rowHeight;
      });
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = pageHeight - 30;
      doc
        .moveTo(marginX, footerY - 6)
        .lineTo(pageWidth - marginX, footerY - 6)
        .strokeColor('#E2DDD0')
        .lineWidth(0.75)
        .stroke();

      doc.fillColor('#526158').font(regularFont).fontSize(8.5);
      doc.text(
        formatArabicPdfText(`صفحة ${i + 1} من ${range.count}`),
        marginX,
        footerY,
        { width: 160, align: 'left', wordSpacing: 2, lineBreak: false }
      );
      doc.text(
        formatArabicPdfText('نظام إدارة المداومة - الاتحاد العام للطلبة الموريتانيين'),
        marginX + 160,
        footerY,
        { width: contentWidth - 160, align: 'right', wordSpacing: 2, lineBreak: false }
      );
    }

    doc.end();
  });
}

export interface StudentCardPdfInput {
  fullName: string;
  universityId: string;
  major: string;
  academicLevel: string;
  isActive: boolean;
  isRevoked: boolean;
  issuedAt: Date | string;
  verificationToken: string;
  verifyUrl: string;
}

export async function generateStudentCardPdfBuffer(card: StudentCardPdfInput): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(card.verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0D4A2E',
      light: '#FFFFFF',
    },
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      info: {
        Title: `بطاقة الطالب الرقمية - ${card.fullName}`,
        Author: 'الاتحاد العام للطلبة الموريتانيين - U.G.E.M',
        Subject: FIXED_STUDENT_FACULTY,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const hasRegularFont = fs.existsSync(FONT_REGULAR_PATH);
    const hasBoldFont = fs.existsSync(FONT_BOLD_PATH);
    const hasLogo = fs.existsSync(LOGO_PATH);

    if (hasRegularFont) doc.registerFont('UgemRegular', FONT_REGULAR_PATH);
    if (hasBoldFont) doc.registerFont('UgemBold', FONT_BOLD_PATH);

    const regularFont = hasRegularFont ? 'UgemRegular' : 'Helvetica';
    const boldFont = hasBoldFont ? 'UgemBold' : regularFont;

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const cardW = 730;
    const cardH = 440;
    const cardX = (pageWidth - cardW) / 2;
    const cardY = (pageHeight - cardH) / 2;

    // Card background & golden/green double border
    doc.roundedRect(cardX, cardY, cardW, cardH, 14).fillAndStroke('#FFFDF7', '#EAB308');
    doc
      .roundedRect(cardX + 7, cardY + 7, cardW - 14, cardH - 14, 10)
      .lineWidth(1.2)
      .strokeColor('#0D4A2E')
      .stroke();

    // Header banner
    const headerH = 92;
    doc.rect(cardX + 8, cardY + 8, cardW - 16, headerH).fill('#0D4A2E');

    // Tricolor UGEM ribbon (Gold + Crimson + Green)
    doc.rect(cardX + 8, cardY + 8 + headerH, cardW - 16, 6).fill('#FACC15');
    doc.rect(cardX + cardW - 190, cardY + 8 + headerH, 182, 6).fill('#DC2626');

    if (hasLogo) {
      const cx = cardX + cardW - 56;
      const cy = cardY + 54;
      doc.circle(cx, cy, 30).fillAndStroke('#FFFFFF', '#FACC15');
      doc.image(LOGO_PATH, cx - 24, cy - 24, { width: 48, height: 48 });
    }

    doc.fillColor('#FFFFFF').font(boldFont).fontSize(17);
    doc.text(
      formatArabicPdfText('الاتحاد العام للطلبة الموريتانيين'),
      cardX + 150,
      cardY + 26,
      {
        width: cardW - 255,
        align: 'right',
        wordSpacing: 2.5,
        lineBreak: false,
      }
    );

    doc.fillColor('#FDE047').font(boldFont).fontSize(12);
    doc.text(formatArabicPdfText('بطاقة الطالب الرقمية المعتمدة'), cardX + 150, cardY + 56, {
      width: cardW - 255,
      align: 'right',
      wordSpacing: 2.5,
      lineBreak: false,
    });

    // U.G.E.M badge on left of header
    doc.roundedRect(cardX + 26, cardY + 34, 92, 34, 6).fillAndStroke('#FFFFFF', '#FACC15');
    doc.fillColor('#DC2626').font(boldFont).fontSize(13).text('U.G.E.M', cardX + 26, cardY + 43, {
      width: 92,
      align: 'center',
      lineBreak: false,
    });

    // QR box on left side of card body
    const qrBoxX = cardX + 34;
    const qrBoxY = cardY + 132;
    const qrSize = 180;
    doc.roundedRect(qrBoxX, qrBoxY, qrSize, qrSize, 8).fillAndStroke('#FFFFFF', '#EAB308');
    doc.image(qrBuffer, qrBoxX + 12, qrBoxY + 12, { width: qrSize - 24, height: qrSize - 24 });

    doc.fillColor('#0D4A2E').font(boldFont).fontSize(10);
    doc.text(
      formatArabicPdfText('امسح الرمز للتحقق الفوري'),
      qrBoxX,
      qrBoxY + qrSize + 12,
      { width: qrSize, align: 'center', wordSpacing: 2, lineBreak: false }
    );

    // Student details on right side
    const infoLeft = cardX + 240;
    const infoWidth = cardW - 270;
    doc.fillColor('#854D0E').font(boldFont).fontSize(10);
    doc.text(formatArabicPdfText('البيانات الأكاديمية للطالب'), infoLeft, cardY + 126, {
      width: infoWidth,
      align: 'right',
      wordSpacing: 2,
      lineBreak: false,
    });

    doc.fillColor('#0D4A2E').font(boldFont).fontSize(18);
    doc.text(formatArabicPdfText(card.fullName), infoLeft, cardY + 146, {
      width: infoWidth,
      align: 'right',
      wordSpacing: 2.5,
      lineBreak: false,
    });

    doc
      .moveTo(infoLeft, cardY + 178)
      .lineTo(cardX + cardW - 30, cardY + 178)
      .strokeColor('#EAB308')
      .lineWidth(1.5)
      .stroke();

    const statusText = card.isRevoked
      ? 'ملغاة'
      : card.isActive
      ? 'نشطة ومعتمدة'
      : 'معطّلة';
    const issuedDateStr = new Date(card.issuedAt).toISOString().slice(0, 10);

    const rows: Array<{ label: string; value: string; accent?: string }> = [
      { label: 'الرقم الجامعي', value: card.universityId },
      { label: 'الكلية', value: FIXED_STUDENT_FACULTY },
      { label: 'التخصص', value: card.major },
      { label: 'المستوى الدراسي', value: card.academicLevel },
      {
        label: 'حالة العضوية',
        value: statusText,
        accent: card.isRevoked ? '#DC2626' : '#0D4A2E',
      },
      { label: 'تاريخ الإصدار', value: issuedDateStr },
    ];

    rows.forEach((item, idx) => {
      const y = cardY + 194 + idx * 31;
      doc.fillColor('#6B571B').font(boldFont).fontSize(10.5);
      doc.text(formatArabicPdfText(`${item.label}:`), cardX + cardW - 150, y, {
        width: 120,
        align: 'right',
        wordSpacing: 2,
        lineBreak: false,
      });

      doc.fillColor(item.accent || '#142019').font(boldFont).fontSize(11.5);
      doc.text(formatArabicPdfText(item.value), infoLeft, y, {
        width: infoWidth - 130,
        align: 'right',
        wordSpacing: 2,
        lineBreak: false,
      });
    });

    // Footer strip
    const footY = cardY + cardH - 40;
    doc.rect(cardX + 8, footY, cardW - 16, 32).fill('#F7F3E3');
    doc.fillColor('#526158').font(regularFont).fontSize(9.5);
    doc.text(
      formatArabicPdfText(`رمز التحقق: ${card.verificationToken.slice(0, 16)}...`),
      cardX + cardW - 260,
      footY + 9,
      { width: 230, align: 'right', wordSpacing: 2, lineBreak: false }
    );
    doc.fillColor('#DC2626').font(boldFont).fontSize(9.5);
    doc.text(
      formatArabicPdfText('الاتحاد العام للطلبة الموريتانيين · U.G.E.M'),
      cardX + 28,
      footY + 9,
      { width: 320, align: 'left', wordSpacing: 2, lineBreak: false }
    );

    doc.end();
  });
}

