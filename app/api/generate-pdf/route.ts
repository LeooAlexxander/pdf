import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";

type Segment = {
  speaker: string | null;
  text: string;
};

type ProcessedTranscript = {
  hasSpeakers: boolean;
  title: string;
  segments: Segment[];
};

// Speaker colour palette (cycles if more than 6 speakers)
const SPEAKER_COLORS: [number, number, number][] = [
  [99, 102, 241],  // indigo
  [16, 185, 129],  // emerald
  [245, 158, 11],  // amber
  [239, 68, 68],   // red
  [168, 85, 247],  // purple
  [14, 165, 233],  // sky
];

function rgb(tuple: [number, number, number]): string {
  return `#${tuple.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

async function buildPDF(processed: ProcessedTranscript): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];

    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 80, bottom: 64, left: 72, right: 72 },
      bufferPages: true, // enables retroactive page stamping
      info: {
        Title: processed.title,
        Author: "Transcript to PDF",
        Subject: "Processed Transcript",
      },
    });

    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const PW = doc.page.width;
    const MARGIN = 72;
    const CONTENT_WIDTH = PW - MARGIN * 2;
    const BODY_SIZE = 11;
    const LINE_GAP = BODY_SIZE * 0.55;

    // Build speaker → hex colour map
    const speakers = [
      ...new Set(processed.segments.map((s) => s.speaker).filter(Boolean)),
    ] as string[];
    const colorMap: Record<string, string> = {};
    speakers.forEach((name, i) => {
      colorMap[name] = rgb(SPEAKER_COLORS[i % SPEAKER_COLORS.length]);
    });

    // ── Page header (first page) ─────────────────────────────────────────
    // Header background
    doc.rect(0, 0, PW, 58).fill("#1e1b4b");

    // Title
    doc
      .fillColor("#ffffff")
      .fontSize(17)
      .font("Helvetica-Bold")
      .text(processed.title, MARGIN, 14, { width: CONTENT_WIDTH });

    // Subtitle
    const subtitle = processed.hasSpeakers
      ? `${speakers.length} speaker${speakers.length !== 1 ? "s" : ""}: ${speakers.join(", ")}`
      : "Processed transcript";
    doc
      .fillColor("#a5b4fc")
      .fontSize(9)
      .font("Helvetica")
      .text(subtitle, MARGIN, 38, { width: CONTENT_WIDTH / 2 });

    // Date (right-aligned)
    const dateStr = new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    doc
      .fillColor("#c7d2fe")
      .fontSize(9)
      .text(dateStr, MARGIN + CONTENT_WIDTH / 2, 38, {
        width: CONTENT_WIDTH / 2,
        align: "right",
      });

    doc.y = 82;
    doc.x = MARGIN;

    // ── Speaker legend ───────────────────────────────────────────────────
    if (processed.hasSpeakers && speakers.length > 0) {
      doc
        .fillColor("#6b7280")
        .fontSize(7.5)
        .font("Helvetica-Bold")
        .text("SPEAKERS", MARGIN, doc.y, { characterSpacing: 1.5 });
      doc.moveDown(0.5);

      let lx = MARGIN;
      const ly = doc.y;
      const swSize = 9;

      speakers.forEach((name) => {
        const hex = colorMap[name];
        doc.rect(lx, ly + 1, swSize, swSize).fill(hex);
        doc
          .fillColor("#111827")
          .fontSize(9)
          .font("Helvetica")
          .text(name, lx + swSize + 4, ly, { lineBreak: false });
        lx += swSize + 4 + doc.widthOfString(name) + 14;
        if (lx > PW - MARGIN - 60) {
          lx = MARGIN;
          doc.moveDown(1.1);
        }
      });

      doc.moveDown(1.3);
      doc
        .moveTo(MARGIN, doc.y)
        .lineTo(PW - MARGIN, doc.y)
        .strokeColor("#d1d5db")
        .lineWidth(0.5)
        .stroke();
      doc.moveDown(1);
    } else {
      doc.moveDown(0.6);
    }

    // ── Body segments ────────────────────────────────────────────────────
    processed.segments.forEach((seg, idx) => {
      const blockHeight = processed.hasSpeakers ? 60 : 40;
      const remaining = doc.page.height - doc.page.margins.bottom - doc.y;

      if (idx > 0 && remaining < blockHeight) {
        doc.addPage();
        doc.y = doc.page.margins.top;
        doc.x = MARGIN;
      }

      if (processed.hasSpeakers && seg.speaker) {
        const hex = colorMap[seg.speaker] ?? "#6366f1";
        doc
          .fillColor(hex)
          .fontSize(8)
          .font("Helvetica-Bold")
          .text(seg.speaker.toUpperCase(), MARGIN, doc.y, {
            characterSpacing: 1.3,
          });
        doc.moveDown(0.3);
      }

      doc
        .fillColor("#111827")
        .fontSize(BODY_SIZE)
        .font("Helvetica")
        .text(seg.text, MARGIN, doc.y, {
          width: CONTENT_WIDTH,
          align: "justify",
          lineGap: LINE_GAP,
        });

      doc.moveDown(processed.hasSpeakers ? 1.1 : 0.85);
    });

    // ── Stamp page numbers on every page ─────────────────────────────────
    const totalPages = doc.bufferedPageRange().count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 44;
      const label = `Page ${i + 1} of ${totalPages}`;

      // Footer rule
      doc
        .moveTo(MARGIN, footerY - 6)
        .lineTo(PW - MARGIN, footerY - 6)
        .strokeColor("#e5e7eb")
        .lineWidth(0.5)
        .stroke();

      // Page number text
      doc
        .fillColor("#9ca3af")
        .fontSize(8.5)
        .font("Helvetica")
        .text(label, MARGIN, footerY, {
          width: CONTENT_WIDTH,
          align: "center",
        });

      // Title watermark (left)
      doc
        .fillColor("#d1d5db")
        .fontSize(8)
        .text(processed.title, MARGIN, footerY, {
          width: CONTENT_WIDTH / 2,
          align: "left",
        });
    }

    doc.end();
  });
}

export async function POST(req: NextRequest) {
  try {
    const { processed }: { processed: ProcessedTranscript } = await req.json();

    if (!processed || !Array.isArray(processed.segments)) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const pdfBuffer = await buildPDF(processed);
    const filename = `${processed.title.replace(/[^a-z0-9\s]/gi, "").trim().replace(/\s+/g, "_") || "transcript"}.pdf`;

    return new NextResponse(pdfBuffer as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(pdfBuffer.length),
      },
    });
  } catch (err) {
    console.error("PDF generation error:", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
