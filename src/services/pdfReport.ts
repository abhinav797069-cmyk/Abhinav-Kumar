import { jsPDF } from 'jspdf';

export interface PdfReportSection {
  heading: string;
  rows: { label: string; value: string }[];
}

export interface PdfReportTable {
  headers: string[];
  rows: string[][];
}

export interface PdfReportPayload {
  title: string;
  subtitle: string;
  businessName: string;
  generatedBy: string;
  sections: PdfReportSection[];
  table?: PdfReportTable;
}

function pdfCurrency(val: string): string {
  // jsPDF built-in Helvetica font does not carry U+20B9 glyph; normalize to Rs. inside PDF binary
  return val.replace(/₹/g, 'Rs. ');
}

export function downloadRealPdfReport(report: PdfReportPayload, filename: string): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  // Blue header bar
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(pdfCurrency(report.businessName), 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(pdfCurrency(`${report.title}  |  ${report.subtitle}`), 40, 58);

  y = 110;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(9);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-IN')}  |  Prepared by: ${report.generatedBy}`,
    40,
    y
  );
  y += 22;

  for (const section of report.sections) {
    if (y > 740) {
      doc.addPage();
      y = 48;
    }
    doc.setFillColor(241, 245, 249);
    doc.rect(40, y - 14, pageWidth - 80, 22, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(pdfCurrency(section.heading), 48, y + 1);
    y += 20;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    for (const row of section.rows) {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      doc.setTextColor(71, 85, 105);
      doc.text(pdfCurrency(row.label), 48, y);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(pdfCurrency(row.value), pageWidth - 48, y, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 17;
    }
    y += 10;
  }

  if (report.table && report.table.rows.length > 0) {
    if (y > 700) {
      doc.addPage();
      y = 48;
    }
    const cols = report.table.headers.length;
    const colWidth = (pageWidth - 80) / cols;

    doc.setFillColor(29, 78, 216);
    doc.rect(40, y - 12, pageWidth - 80, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    report.table.headers.forEach((h, idx) => {
      doc.text(pdfCurrency(h).slice(0, 22), 44 + idx * colWidth, y + 1);
    });
    y += 18;

    doc.setFont('helvetica', 'normal');
    report.table.rows.forEach((row, rIdx) => {
      if (y > 770) {
        doc.addPage();
        y = 48;
      }
      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(40, y - 11, pageWidth - 80, 16, 'F');
      }
      doc.setTextColor(15, 23, 42);
      row.forEach((cell, idx) => {
        doc.text(pdfCurrency(cell).slice(0, 22), 44 + idx * colWidth, y);
      });
      y += 16;
    });
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
