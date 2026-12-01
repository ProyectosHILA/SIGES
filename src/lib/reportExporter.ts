import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { ConsolidatedAnalytics } from './analyticsEngine';
import { SPECIALTIES } from '../types/analytics';

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('es-CO');
}

function fmtShare(n: number): string {
  return `${n.toFixed(1)}%`;
}

export function exportPresentationToPdf(
  analytics: ConsolidatedAnalytics,
  periodLabel: string,
  institutionName: string,
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const W = 297;
  const H = 210;
  const years = analytics.availableYears;
  const yearsLabel = years.length > 0 ? years.join(', ') : 'Sin años';

  const drawSlideChrome = (slideNum: number, totalSlides: number, title: string, subtitle: string) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, W, H, 'F');

    doc.setFillColor(15, 42, 86);
    doc.rect(0, 0, W, 24, 'F');

    doc.setFillColor(37, 99, 235);
    doc.rect(0, 24, W, 1, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(title, 14, 11);

    doc.setTextColor(191, 219, 254);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${institutionName} · Período: ${periodLabel} · ${subtitle}`, 14, 18);

    doc.setTextColor(226, 232, 240);
    doc.setFontSize(8);
    doc.text(`Diapositiva ${slideNum} / ${totalSlides}`, W - 14, 12, { align: 'right' });
  };

  const totalSlides = 5;

  // SLIDE 1: Cover
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, W, H, 'F');
  doc.setFillColor(255, 255, 255);
  doc.rect(14, 18, W - 28, H - 36, 'F');
  doc.setDrawColor(191, 219, 254);
  doc.rect(14, 18, W - 28, H - 36, 'S');
  doc.setFillColor(29, 78, 216);
  doc.rect(14, 18, W - 28, 6, 'F');

  doc.setTextColor(29, 78, 216);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('INFORME EJECUTIVO DE DEMANDA ASISTENCIAL', 26, 44);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(26);
  doc.text(institutionName, 26, 62, { maxWidth: 240 });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.text(
    `Consolidado por EPS, Especialidades y Evolución Mensual · Años: ${yearsLabel} · Filtro: ${periodLabel}`,
    26,
    82,
    { maxWidth: 240 },
  );

  const kpis = [
    { label: 'Total Citas Cargadas', val: fmtInt(analytics.totalAppointmentsAllYears) },
    { label: 'EPS / Pagadores', val: String(analytics.epsList.length) },
    { label: 'Filas Procesadas', val: fmtInt(analytics.totalRawRowsAllYears) },
    { label: 'Lotes Activos', val: String(analytics.enabledBatchesCount) },
  ];
  kpis.forEach((k, i) => {
    const x = 26 + i * 62;
    doc.setFillColor(239, 246, 255);
    doc.rect(x, 110, 56, 36, 'F');
    doc.setDrawColor(147, 197, 253);
    doc.rect(x, 110, 56, 36, 'S');
    doc.setTextColor(30, 64, 175);
    doc.setFontSize(9);
    doc.text(k.label, x + 5, 121);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(k.val, x + 5, 136);
  });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Documentos activos consolidados: ${analytics.enabledBatchesCount} · Años detectados (Columna L): ${yearsLabel}`,
    26,
    172,
  );

  // SLIDE 2: Consolidado por EPS
  doc.addPage();
  drawSlideChrome(2, totalSlides, 'Resumen Consolidado por EPS', `Años incluidos: ${yearsLabel}`);

  const visibleYears = years.slice(0, 4);
  const epsRowsToPrint = analytics.consolidatedAllYears.rows.slice(0, 14);
  let y = 35;

  const yearStartX = 110;
  const colStep = visibleYears.length > 0 ? Math.min(34, 110 / visibleYears.length) : 34;
  const totalX = 225;
  const shareX = 258;

  doc.setFillColor(30, 58, 138);
  doc.rect(14, y - 5, W - 28, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('EPS / Pagador', 16, y);
  visibleYears.forEach((yr, idx) => doc.text(`Año ${yr}`, yearStartX + idx * colStep, y));
  doc.text('Total Citas', totalX, y);
  doc.text('% Part.', shareX, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  epsRowsToPrint.forEach((r, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(241, 245, 249);
      doc.rect(14, y - 4.5, W - 28, 7, 'F');
    }
    const share =
      analytics.totalAppointmentsAllYears > 0
        ? (r.total / analytics.totalAppointmentsAllYears) * 100
        : 0;
    doc.setTextColor(15, 23, 42);
    doc.text(r.eps.slice(0, 36), 16, y);
    visibleYears.forEach((yr, yrIdx) => {
      const yrVal = analytics.byYearData[yr]?.rows.find((x) => x.eps === r.eps)?.total ?? 0;
      doc.text(fmtInt(yrVal), yearStartX + yrIdx * colStep, y);
    });
    doc.text(fmtInt(r.total), totalX, y);
    doc.text(fmtShare(share), shareX, y);
    y += 7.5;
  });

  doc.setFillColor(219, 234, 254);
  doc.rect(14, y - 4.5, W - 28, 8, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL GENERAL', 16, y + 0.5);
  visibleYears.forEach((yr, yrIdx) => {
    doc.text(fmtInt(analytics.byYearData[yr]?.totals.total ?? 0), yearStartX + yrIdx * colStep, y + 0.5);
  });
  doc.text(fmtInt(analytics.totalAppointmentsAllYears), totalX, y + 0.5);
  doc.text('100.0%', shareX, y + 0.5);

  // SLIDE 3: Visual Bar Comparison EPS
  doc.addPage();
  drawSlideChrome(3, totalSlides, 'Volumen Total por EPS', 'Ranking de aseguradores en los archivos cargados');
  const topEps = analytics.consolidatedAllYears.rows.slice(0, 9);
  const maxVal = Math.max(1, ...topEps.map((r) => r.total));
  let cy = 38;
  topEps.forEach((r) => {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(r.eps.slice(0, 28), 14, cy + 5);

    const barMaxW = 165;
    const wBar = (r.total / maxVal) * barMaxW;
    doc.setFillColor(37, 99, 235);
    doc.rect(82, cy + 1, Math.max(2, wBar), 6, 'F');

    const share =
      analytics.totalAppointmentsAllYears > 0
        ? (r.total / analytics.totalAppointmentsAllYears) * 100
        : 0;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`${fmtInt(r.total)} (${fmtShare(share)})`, 282, cy + 5.5, { align: 'right' });
    cy += 16;
  });

  // SLIDE 4: Distribución por Especialidad
  doc.addPage();
  drawSlideChrome(4, totalSlides, 'Distribución por Especialidad', `Años: ${yearsLabel}`);
  y = 35;

  doc.setFillColor(30, 58, 138);
  doc.rect(14, y - 5, W - 28, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Especialidad', 16, y);
  visibleYears.forEach((yr, idx) => doc.text(`Año ${yr}`, yearStartX + idx * colStep, y));
  doc.text('Total Citas', totalX, y);
  doc.text('% Part.', shareX, y);
  y += 7;

  const specRows = SPECIALTIES.map((spec) => ({
    spec,
    total: analytics.consolidatedAllYears.totals.specialties[spec] ?? 0,
  }))
    .filter((s) => s.total > 0)
    .sort((a, b) => b.total - a.total);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  specRows.slice(0, 18).forEach((s, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(241, 245, 249);
      doc.rect(14, y - 4.2, W - 28, 6.5, 'F');
    }
    const share =
      analytics.totalAppointmentsAllYears > 0
        ? (s.total / analytics.totalAppointmentsAllYears) * 100
        : 0;
    doc.setTextColor(15, 23, 42);
    doc.text(s.spec.slice(0, 36), 16, y);
    visibleYears.forEach((yr, yrIdx) => {
      doc.text(
        fmtInt(analytics.byYearData[yr]?.totals.specialties[s.spec] ?? 0),
        yearStartX + yrIdx * colStep,
        y,
      );
    });
    doc.text(fmtInt(s.total), totalX, y);
    doc.text(fmtShare(share), shareX, y);
    y += 6.8;
  });

  doc.setFillColor(219, 234, 254);
  doc.rect(14, y - 4.2, W - 28, 7.5, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL GENERAL', 16, y + 0.5);
  visibleYears.forEach((yr, yrIdx) => {
    doc.text(fmtInt(analytics.byYearData[yr]?.totals.total ?? 0), yearStartX + yrIdx * colStep, y + 0.5);
  });
  doc.text(fmtInt(analytics.totalAppointmentsAllYears), totalX, y + 0.5);
  doc.text('100.0%', shareX, y + 0.5);

  // SLIDE 5: Monthly Trajectory
  doc.addPage();
  drawSlideChrome(5, totalSlides, 'Evolución Mensual (Columna L)', `Años cargados: ${yearsLabel}`);
  y = 40;
  doc.setFillColor(30, 58, 138);
  doc.rect(14, y - 5, W - 28, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Mes', 18, y);
  visibleYears.forEach((yr, idx) => doc.text(`Citas ${yr}`, 74 + idx * 42, y));
  doc.text('Total Mes', 216, y);
  doc.text('Acumulado', 252, y);
  y += 9;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  analytics.monthlySeriesDynamic.forEach((m, idx) => {
    if (idx % 2 === 0) {
      doc.setFillColor(241, 245, 249);
      doc.rect(14, y - 4.5, W - 28, 7.5, 'F');
    }
    doc.setTextColor(15, 23, 42);
    doc.text(m.monthName, 18, y);
    visibleYears.forEach((yr, yrIdx) => {
      doc.text(fmtInt(m.byYear[yr] ?? 0), 74 + yrIdx * 42, y);
    });
    doc.text(fmtInt(m.total), 216, y);
    doc.text(fmtInt(m.acumulado), 252, y);
    y += 8.5;
  });

  doc.save(`Presentacion_Ejecutiva_EPS_${periodLabel.replace(/\s+/g, '_')}.pdf`);
}

export async function exportReportToWord(
  analytics: ConsolidatedAnalytics,
  periodLabel: string,
  institutionName: string,
): Promise<void> {
  const years = analytics.availableYears;
  const yearsLabel = years.length > 0 ? years.join(', ') : 'Sin años';

  const makeCell = (text: string, bold = false, bg = 'FFFFFF', color = '0F172A') =>
    new TableCell({
      shading: { fill: bg },
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
        right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.LEFT,
          children: [new TextRun({ text, bold, size: 18, color })],
        }),
      ],
    });

  const resumenHeaders = [
    'EPS / Pagador',
    ...years.map((yr) => `Año ${yr}`),
    'Total Citas',
    '% Participación',
  ];

  const resumenTableRows = [
    new TableRow({
      children: resumenHeaders.map((h) => makeCell(h, true, '0F2A56', 'FFFFFF')),
    }),
    ...analytics.consolidatedAllYears.rows.map((r) => {
      const share =
        analytics.totalAppointmentsAllYears > 0
          ? (r.total / analytics.totalAppointmentsAllYears) * 100
          : 0;
      return new TableRow({
        children: [
          makeCell(r.eps, true),
          ...years.map((yr) =>
            makeCell(fmtInt(analytics.byYearData[yr]?.rows.find((x) => x.eps === r.eps)?.total ?? 0)),
          ),
          makeCell(fmtInt(r.total), true),
          makeCell(fmtShare(share)),
        ],
      });
    }),
    new TableRow({
      children: [
        makeCell('TOTAL GENERAL', true, 'DBEAFE', '0F172A'),
        ...years.map((yr) =>
          makeCell(fmtInt(analytics.byYearData[yr]?.totals.total ?? 0), true, 'DBEAFE'),
        ),
        makeCell(fmtInt(analytics.totalAppointmentsAllYears), true, 'DBEAFE'),
        makeCell('100.0%', true, 'DBEAFE'),
      ],
    }),
  ];

  const specHeaders = [
    'Especialidad',
    ...years.map((yr) => `Año ${yr}`),
    'Total Citas',
    '% Participación',
  ];

  const activeSpecs = SPECIALTIES.map((spec) => ({
    spec,
    total: analytics.consolidatedAllYears.totals.specialties[spec] ?? 0,
  }))
    .filter((s) => s.total > 0)
    .sort((a, b) => b.total - a.total);

  const specTableRows = [
    new TableRow({
      children: specHeaders.map((h) => makeCell(h, true, '0F2A56', 'FFFFFF')),
    }),
    ...activeSpecs.map((s) => {
      const share =
        analytics.totalAppointmentsAllYears > 0
          ? (s.total / analytics.totalAppointmentsAllYears) * 100
          : 0;
      return new TableRow({
        children: [
          makeCell(s.spec, true),
          ...years.map((yr) =>
            makeCell(fmtInt(analytics.byYearData[yr]?.totals.specialties[s.spec] ?? 0)),
          ),
          makeCell(fmtInt(s.total), true),
          makeCell(fmtShare(share)),
        ],
      });
    }),
    new TableRow({
      children: [
        makeCell('TOTAL GENERAL', true, 'DBEAFE'),
        ...years.map((yr) =>
          makeCell(fmtInt(analytics.byYearData[yr]?.totals.total ?? 0), true, 'DBEAFE'),
        ),
        makeCell(fmtInt(analytics.totalAppointmentsAllYears), true, 'DBEAFE'),
        makeCell('100.0%', true, 'DBEAFE'),
      ],
    }),
  ];

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({
                text: `${institutionName} — Informe Gerencial EPS`,
                bold: true,
                color: '0F2A56',
                size: 32,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `Período analizado: ${periodLabel} · Años cargados: ${yearsLabel} · Documentos activos consolidados: ${analytics.enabledBatchesCount}`,
                color: '475569',
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 120 },
            children: [
              new TextRun({
                text: '1. Resumen Consolidado por EPS',
                bold: true,
                color: '1E3A8A',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: resumenTableRows,
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 320, after: 120 },
            children: [
              new TextRun({
                text: '2. Distribución por Especialidad',
                bold: true,
                color: '1E3A8A',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: specTableRows,
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Informe_Gerencial_EPS_${periodLabel.replace(/\s+/g, '_')}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}
