import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { formatMinor } from "@/lib/money";
import { buildLedgerReport } from "@/lib/report";
import type { Ledger } from "@/lib/types";

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 16;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
type Rgb = [number, number, number];
const COLORS = {
  ink: [31, 41, 48] as Rgb,
  muted: [105, 115, 120] as Rgb,
  rule: [224, 226, 224] as Rgb,
  teal: [20, 112, 103] as Rgb,
  tealWash: [237, 247, 245] as Rgb
};

type PdfWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function tableEndY(doc: jsPDF, fallback: number) {
  return (doc as PdfWithTable).lastAutoTable?.finalY ?? fallback;
}

function ensureRoom(doc: jsPDF, y: number, requiredHeight = 28) {
  if (y + requiredHeight <= PAGE_HEIGHT - 20) {
    return y;
  }
  doc.addPage();
  return 20;
}

function drawSectionTitle(
  doc: jsPDF,
  title: string,
  y: number,
  followingContentHeight = 0
) {
  const nextY = ensureRoom(doc, y, 14 + followingContentHeight);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.teal);
  doc.text(title.toUpperCase(), MARGIN, nextY);
  doc.setDrawColor(...COLORS.rule);
  doc.line(MARGIN, nextY + 3, PAGE_WIDTH - MARGIN, nextY + 3);
  return nextY + 9;
}

function addPageFooters(doc: jsPDF, generatedAt: Date) {
  const pageCount = doc.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    doc.setPage(pageNumber);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `Generated ${generatedAt.toLocaleString()} · splitism.`,
      MARGIN,
      PAGE_HEIGHT - 10
    );
    doc.text(
      `${pageNumber} / ${pageCount}`,
      PAGE_WIDTH - MARGIN,
      PAGE_HEIGHT - 10,
      { align: "right" }
    );
  }
}

export function downloadLedgerPdf(ledger: Ledger, generatedAt = new Date()) {
  const report = buildLedgerReport(ledger, generatedAt);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  doc.setProperties({
    title: "Splitism settlement report",
    subject: "Expense breakdown and final settlement",
    creator: "splitism."
  });

  doc.setFillColor(...COLORS.teal);
  doc.rect(0, 0, PAGE_WIDTH, 7, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.ink);
  doc.text("splitism.", MARGIN, 25);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.muted);
  doc.text("Settlement report", MARGIN, 32);
  doc.text(`Currency  ${report.currency}`, PAGE_WIDTH - MARGIN, 25, { align: "right" });
  doc.text(
    `Updated  ${new Date(ledger.updatedAt).toLocaleDateString()}`,
    PAGE_WIDTH - MARGIN,
    32,
    { align: "right" }
  );

  autoTable(doc, {
    startY: 41,
    theme: "plain",
    margin: { left: MARGIN, right: MARGIN },
    tableWidth: CONTENT_WIDTH,
    body: [
      [
        "TOTAL SPENT",
        formatMinor(report.totalSpentMinor, report.currency),
        "PEOPLE",
        String(report.peopleCount)
      ],
      [
        "EXPENSES",
        String(report.expenseCount),
        "RECORDED PAYMENTS",
        String(report.paymentCount)
      ]
    ],
    styles: { font: "helvetica", fontSize: 9, cellPadding: 3.2 },
    columnStyles: {
      0: { textColor: COLORS.muted, fontStyle: "bold", fillColor: COLORS.tealWash },
      1: { textColor: COLORS.ink, fontStyle: "bold", fillColor: COLORS.tealWash },
      2: { textColor: COLORS.muted, fontStyle: "bold", fillColor: COLORS.tealWash },
      3: { textColor: COLORS.ink, fontStyle: "bold", fillColor: COLORS.tealWash }
    }
  });

  let y = drawSectionTitle(doc, "Balances", tableEndY(doc, 64) + 12);
  if (report.balances.length === 0) {
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.muted);
    doc.text("No people have been added yet.", MARGIN, y);
    y += 10;
  } else {
    autoTable(doc, {
      startY: y,
      theme: "plain",
      margin: { left: MARGIN, right: MARGIN, bottom: 20 },
      head: [["Person", "Paid", "Share", "Balance"]],
      body: report.balances.map((balance) => [
        balance.name,
        formatMinor(balance.paidMinor, report.currency),
        formatMinor(balance.owedMinor, report.currency),
        balance.netMinor === 0
          ? "Settled"
          : `${balance.netMinor > 0 ? "Receives" : "Owes"} ${formatMinor(
              Math.abs(balance.netMinor),
              report.currency
            )}`
      ]),
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2.7, textColor: COLORS.ink },
      headStyles: { fillColor: COLORS.teal, textColor: 255, fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 58 },
        1: { halign: "right" },
        2: { halign: "right" },
        3: { halign: "right", fontStyle: "bold" }
      }
    });
    y = tableEndY(doc, y) + 12;
  }

  y = drawSectionTitle(doc, "Expense breakdown", y);
  if (report.expenses.length === 0) {
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.muted);
    doc.text("No expenses have been added yet.", MARGIN, y);
    y += 10;
  } else {
    for (const expense of report.expenses) {
      const descriptionLines = doc.splitTextToSize(
        expense.description,
        CONTENT_WIDTH - 48
      ) as string[];
      const descriptionHeight = Math.max(descriptionLines.length, 1) * 4.5;
      y = ensureRoom(doc, y, 27 + descriptionHeight);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...COLORS.ink);
      doc.text(descriptionLines, MARGIN, y);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...COLORS.muted);
      doc.text(
        `${formatDate(expense.date)} · ${expense.splitMode} split`,
        MARGIN,
        y + descriptionHeight + 1
      );
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...COLORS.ink);
      doc.text(
        formatMinor(expense.amountMinor, report.currency),
        PAGE_WIDTH - MARGIN,
        y,
        { align: "right" }
      );

      autoTable(doc, {
        startY: y + descriptionHeight + 4,
        theme: "plain",
        margin: { left: MARGIN, right: MARGIN, bottom: 20 },
        head: [["Person", "Paid", "Share"]],
        body: expense.people.map((person) => [
          person.name,
          person.paidMinor > 0 ? formatMinor(person.paidMinor, report.currency) : "—",
          person.owedMinor > 0 ? formatMinor(person.owedMinor, report.currency) : "—"
        ]),
        styles: { font: "helvetica", fontSize: 8.5, cellPadding: 2.4, textColor: COLORS.ink },
        headStyles: { fillColor: COLORS.tealWash, textColor: COLORS.teal, fontStyle: "bold" },
        columnStyles: {
          0: { cellWidth: 92 },
          1: { halign: "right" },
          2: { halign: "right" }
        }
      });
      y = tableEndY(doc, y + descriptionHeight + 4) + 9;
    }
  }

  y = drawSectionTitle(doc, "Recorded payments", y);
  if (report.payments.length === 0) {
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.muted);
    doc.text("No payments have been recorded.", MARGIN, y);
    y += 10;
  } else {
    autoTable(doc, {
      startY: y,
      theme: "plain",
      margin: { left: MARGIN, right: MARGIN, bottom: 20 },
      head: [["Date", "From", "To", "Note", "Amount"]],
      body: report.payments.map((payment) => [
        formatDate(payment.date),
        payment.fromName,
        payment.toName,
        payment.note || "—",
        formatMinor(payment.amountMinor, report.currency)
      ]),
      styles: { font: "helvetica", fontSize: 8.2, cellPadding: 2.5, textColor: COLORS.ink },
      headStyles: { fillColor: COLORS.teal, textColor: 255, fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 31 },
        1: { cellWidth: 30 },
        2: { cellWidth: 30 },
        4: { halign: "right", cellWidth: 32 }
      }
    });
    y = tableEndY(doc, y) + 12;
  }

  y = drawSectionTitle(
    doc,
    "Final settlement",
    y,
    report.settlements.length === 0 ? 16 : 0
  );
  if (report.settlements.length === 0) {
    doc.setFillColor(...COLORS.tealWash);
    doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 14, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.teal);
    doc.text("Everyone is settled up.", MARGIN + 5, y + 9);
  } else {
    autoTable(doc, {
      startY: y,
      theme: "plain",
      margin: { left: MARGIN, right: MARGIN, bottom: 20 },
      body: report.settlements.map((settlement) => [
        settlement.fromName,
        "pays",
        settlement.toName,
        formatMinor(settlement.amountMinor, report.currency)
      ]),
      styles: { font: "helvetica", fontSize: 10, cellPadding: 3.5, textColor: COLORS.ink },
      alternateRowStyles: { fillColor: COLORS.tealWash },
      columnStyles: {
        0: { fontStyle: "bold", cellWidth: 55 },
        1: { textColor: COLORS.muted, halign: "center", cellWidth: 20 },
        2: { fontStyle: "bold", cellWidth: 55 },
        3: { textColor: COLORS.teal, fontStyle: "bold", halign: "right" }
      }
    });
  }

  addPageFooters(doc, generatedAt);
  doc.save(`splitism-settlement-${generatedAt.toISOString().slice(0, 10)}.pdf`);
}
