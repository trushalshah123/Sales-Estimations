import { Injectable } from '@nestjs/common';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import PDFDocument from 'pdfkit';
import { num, ymd } from '../core/util.js';

export type ReportPdfData = {
  number: string;
  projectName: string;
  projectErpNumber: string;
  customerName: string;
  date: Date;
  teamName: string;
  submittedBy: string;
  progressPercent: number;
  actualHours: number;
  lines: { posNo: string; title: string; unit: string; quantity: number; hours: number }[];
  materials: { name: string; unit: string; quantity: number; kind: string }[];
  machines: { name: string; hours: number }[];
  wasteQty: number | null;
  wasteUnit: string | null;
  disposalNote: string | null;
  comments: string | null;
  siteConditions: string | null;
  incompleteWork: string | null;
  delayReasons: string | null;
  additionalNeeds: string | null;
  signedCustomerName: string | null;
  signatureDataUrl: string | null;
  signedAt: Date | null;
  approvedBy: string;
  approvedAt: Date;
};

const GREEN = '#1F4D3A';
const GREY = '#5b645f';

/** Writes the clean A4 work report PDF to <cwd>/<UPLOAD_DIR|uploads>/reports/<number>.pdf. */
@Injectable()
export class ReportPdfService {
  async generate(data: ReportPdfData): Promise<string> {
    const dir = resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'reports');
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${data.number}.pdf`);

    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const stream = createWriteStream(file);
    const done = new Promise<void>((resolve, reject) => {
      stream.on('finish', () => resolve());
      stream.on('error', reject);
    });
    doc.pipe(stream);
    this.render(doc, data);
    doc.end();
    await done;
    return `/uploads/reports/${data.number}.pdf`;
  }

  private render(doc: PDFKit.PDFDocument, d: ReportPdfData) {
    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const ensure = (h: number) => {
      if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
    };
    const heading = (text: string) => {
      ensure(40);
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(11).fillColor(GREEN).text(text, left, doc.y);
      doc.moveTo(left, doc.y + 1).lineTo(left + width, doc.y + 1).strokeColor(GREEN).lineWidth(0.7).stroke();
      doc.moveDown(0.4).font('Helvetica').fontSize(10).fillColor('#1E2421');
    };
    const kv = (k: string, v: string) => {
      ensure(16);
      const y = doc.y;
      doc.font('Helvetica-Bold').fontSize(10).fillColor(GREY).text(k, left, y, { width: 120 });
      doc.font('Helvetica').fillColor('#1E2421').text(v || '-', left + 125, y, { width: width - 125 });
    };
    const row = (cols: string[], widths: number[], bold = false) => {
      ensure(18);
      const y = doc.y;
      let x = left;
      let maxY = y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(bold ? GREEN : '#1E2421');
      cols.forEach((c, i) => {
        const right = i > 0 && i >= cols.length - 2 && widths[i] < 80;
        doc.text(c, x, y, { width: widths[i] - 6, align: right ? 'right' : 'left' });
        maxY = Math.max(maxY, doc.y);
        x += widths[i];
      });
      doc.y = maxY + 3;
    };
    const para = (label: string, text: string | null) => {
      if (!text) return;
      ensure(30);
      doc.font('Helvetica-Bold').fontSize(10).fillColor(GREY).text(label, left, doc.y);
      doc.font('Helvetica').fillColor('#1E2421').text(text, left, doc.y, { width });
      doc.moveDown(0.3);
    };

    // header
    doc.rect(0, 0, doc.page.width, 64).fill(GREEN);
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text(`GrünERP — Work report ${d.number}`, left, 22);
    doc.fillColor('#1E2421').font('Helvetica').fontSize(10);
    doc.y = 84;

    kv('Project', `${d.projectName} (${d.projectErpNumber})`);
    kv('Customer', d.customerName);
    kv('Date', ymd(d.date));
    kv('Team', d.teamName);
    kv('Prepared by', d.submittedBy);
    kv('Project progress', `${d.progressPercent}%`);
    kv('Recorded working hours', `${num(d.actualHours)} h`);

    heading('Service positions');
    const w1 = [60, width - 60 - 60 - 60 - 60, 60, 60, 60].map((n, i) => (i === 1 ? width - 240 : n));
    row(['Pos.', 'Service position', 'Qty', 'Unit', 'Hours'], w1, true);
    if (!d.lines.length) row(['', 'No service positions', '', '', ''], w1);
    for (const l of d.lines) row([l.posNo, l.title, String(l.quantity), l.unit, String(l.hours)], w1);

    heading('Materials');
    const w2 = [width - 190, 70, 120];
    row(['Material', 'Quantity', 'Usage'], w2, true);
    if (!d.materials.length) row(['No material recorded', '', ''], w2);
    for (const m of d.materials) row([m.name, `${m.quantity} ${m.unit}`, m.kind.toLowerCase()], w2);

    heading('Machinery');
    const w3 = [width - 90, 90];
    row(['Machine / equipment', 'Hours'], w3, true);
    if (!d.machines.length) row(['No machinery recorded', ''], w3);
    for (const m of d.machines) row([m.name, String(m.hours)], w3);

    heading('Waste and disposal');
    kv('Waste quantity', d.wasteQty !== null ? `${d.wasteQty} ${d.wasteUnit ?? ''}`.trim() : 'none recorded');
    kv('Disposal documentation', d.disposalNote ?? 'none');

    heading('Remarks');
    para('Comments', d.comments);
    para('Site conditions', d.siteConditions);
    para('Incomplete work', d.incompleteWork);
    para('Reasons for delays', d.delayReasons);
    para('Additional needs', d.additionalNeeds);
    if (!d.comments && !d.siteConditions && !d.incompleteWork && !d.delayReasons && !d.additionalNeeds) {
      doc.text('No remarks.', left, doc.y);
    }

    heading('Customer signature');
    ensure(130);
    kv('Signed by', d.signedCustomerName ?? '-');
    kv('Signed at', d.signedAt ? d.signedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : '-');
    const m = d.signatureDataUrl?.match(/^data:image\/png;base64,(.+)$/);
    if (m) {
      try {
        const y = doc.y + 6;
        doc.image(Buffer.from(m[1], 'base64'), left, y, { fit: [220, 80] });
        doc.rect(left, y, 220, 80).strokeColor('#cfd6d1').lineWidth(0.5).stroke();
        doc.y = y + 88;
      } catch {
        doc.text('(signature image could not be rendered)', left, doc.y);
      }
    }

    heading('Approval');
    kv('Approved by', d.approvedBy);
    kv('Approved at', d.approvedAt.toISOString().replace('T', ' ').slice(0, 16) + ' UTC');
    doc.moveDown(0.5).font('Helvetica-Oblique').fontSize(8.5).fillColor(GREY).text(
      'Transferred to GrünERP after approval. Customer signature is a simple drawn signature.',
      left,
      doc.y,
    );
  }
}
