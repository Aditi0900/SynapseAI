import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

const samplesDir = path.join(process.cwd(), 'public', 'samples');

async function generateSamplePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([612, 792]);
  let y = 750;

  const draw = (text, size = 12, opts = {}) => {
    page.drawText(text, { x: 50, y, size, font: opts.bold ? boldFont : font, color: opts.color || rgb(0, 0, 0) });
    y -= size + 6;
  };

  draw('Multi-Agent RAG Platform - Sample Document', 18, { bold: true });
  y -= 10;
  draw('This is a sample PDF document for testing document ingestion.', 11);
  y -= 10;
  draw('Section 1: Overview', 14, { bold: true });
  draw('The platform supports multi-agent collaboration using local LLMs.', 11);
  draw('Documents are processed, chunked, and embedded for retrieval.', 11);
  y -= 10;
  draw('Section 2: Features', 14, { bold: true });
  draw('- PDF text extraction', 11);
  draw('- Table detection and extraction', 11);
  draw('- Metadata extraction (title, author, etc.)', 11);
  draw('- Hybrid search with RRF fusion', 11);
  y -= 10;
  draw('Sample Table', 14, { bold: true });
  draw('| Agent Type    | Default Model  | Role                         |', 10);
  draw('|---------------|----------------|------------------------------|', 10);
  draw('| Researcher    | Llama 3.1 8B   | Gather and analyze info      |', 10);
  draw('| Critic        | Gemma 2 9B     | Challenge and refine         |', 10);
  draw('| Synthesizer   | Mistral 7B     | Combine into final answer    |', 10);
  draw('| Fact Checker  | Phi-3 Mini     | Verify accuracy              |', 10);

  y -= 10;
  draw('Section 3: Architecture', 14, { bold: true });
  draw('The system uses LangGraph for workflow orchestration and Supabase', 11);
  draw('PostgreSQL with pgvector for vector storage and retrieval.', 11);

  const pdfBytes = await doc.save();
  fs.writeFileSync(path.join(samplesDir, 'sample.pdf'), pdfBytes);
  console.log('Generated: public/samples/sample.pdf');
}

async function generateSampleImage() {
  // Create a simple SVG as PNG substitute (svg is text-based and lightweight)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect width="400" height="300" fill="#f0f4f8"/>
  <rect x="50" y="40" width="300" height="50" rx="8" fill="#3b82f6"/>
  <text x="200" y="70" text-anchor="middle" fill="white" font-size="16" font-family="sans-serif" font-weight="bold">Multi-Agent RAG Platform</text>
  <circle cx="100" cy="140" r="25" fill="#10b981"/>
  <text x="100" y="145" text-anchor="middle" fill="white" font-size="12" font-family="sans-serif">Agent 1</text>
  <circle cx="200" cy="140" r="25" fill="#f59e0b"/>
  <text x="200" y="145" text-anchor="middle" fill="white" font-size="12" font-family="sans-serif">Agent 2</text>
  <circle cx="300" cy="140" r="25" fill="#ef4444"/>
  <text x="300" y="145" text-anchor="middle" fill="white" font-size="12" font-family="sans-serif">Agent 3</text>
  <line x1="125" y1="140" x2="175" y2="140" stroke="#94a3b8" stroke-width="2" marker-end="url(#arrow)"/>
  <line x1="225" y1="140" x2="275" y2="140" stroke="#94a3b8" stroke-width="2" marker-end="url(#arrow)"/>
  <rect x="100" y="200" width="200" height="50" rx="8" fill="#6366f1"/>
  <text x="200" y="230" text-anchor="middle" fill="white" font-size="14" font-family="sans-serif">RAG Pipeline + Synthesis</text>
  <line x1="200" y1="165" x2="200" y2="200" stroke="#94a3b8" stroke-width="2" marker-end="url(#arrow)"/>
  <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8"/></marker></defs>
</svg>`;
  fs.writeFileSync(path.join(samplesDir, 'sample.svg'), svg);
  console.log('Generated: public/samples/sample.svg');
}

generateSamplePdf().catch(console.error);
generateSampleImage();
