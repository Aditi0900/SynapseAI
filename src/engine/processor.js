import { writeFileSync, unlinkSync, mkdirSync } from 'fs';
import path from 'path';
import os from 'os';
import { createClient } from '@/lib/supabase-server';
import { ingestDocument } from './rag/pipeline';
import { processDocumentWithPython } from './python-processor';
import { generateImageDescription } from './ollama';

// pdf-parse v2 exports a class, not a function
let PDFParseClass = null;
try {
  const pdfParseModule = require('pdf-parse');
  // v2: { PDFParse: class }
  if (pdfParseModule?.PDFParse) {
    PDFParseClass = pdfParseModule.PDFParse;
  // v1 (legacy): module itself is a function
  } else if (typeof pdfParseModule === 'function') {
    PDFParseClass = null; // handled below via legacyPdfParse
  }
} catch {
  PDFParseClass = null;
}

let legacyPdfParse = null;
try {
  const m = require('pdf-parse');
  if (typeof m === 'function') legacyPdfParse = m;
} catch { /* ignore */ }

let mammoth;
try {
  mammoth = require('mammoth');
} catch {
  mammoth = null;
}

function extractTablesFromPdfText(text) {
  const tables = [];
  const lines = text.split('\n');
  let inTable = false;
  let tableRows = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const pipeCount = (trimmed.match(/\|/g) || []).length;
    const tabCount = (trimmed.match(/\t/g) || []).length;
    const multiSpaceCount = (trimmed.match(/  +/g) || []).length;

    if (pipeCount >= 2 || tabCount >= 1 || multiSpaceCount >= 3) {
      if (!inTable) {
        inTable = true;
        tableRows = [];
      }
      tableRows.push(trimmed);
    } else {
      if (inTable && tableRows.length >= 2) {
        tables.push(tableRows.join('\n'));
      }
      inTable = false;
      tableRows = [];
    }
  }
  if (inTable && tableRows.length >= 2) {
    tables.push(tableRows.join('\n'));
  }

  return tables;
}

function extractPdfMetadata(parsed) {
  const metaParts = [];
  if (parsed.info) {
    if (parsed.info.Title) metaParts.push(`Title: ${parsed.info.Title}`);
    if (parsed.info.Author) metaParts.push(`Author: ${parsed.info.Author}`);
    if (parsed.info.Subject) metaParts.push(`Subject: ${parsed.info.Subject}`);
    if (parsed.info.Keywords) metaParts.push(`Keywords: ${parsed.info.Keywords}`);
    if (parsed.info.Creator) metaParts.push(`Creator: ${parsed.info.Creator}`);
    if (parsed.info.Producer) metaParts.push(`Producer: ${parsed.info.Producer}`);
    if (parsed.info.CreationDate) metaParts.push(`Created: ${parsed.info.CreationDate}`);
  }
  metaParts.push(`Pages: ${parsed.numpages || 'unknown'}`);
  return metaParts;
}

async function storeComponents(supabase, documentId, components) {
  const stored = [];
  for (const comp of components) {
    if (!comp.text || comp.text.trim().length === 0) continue;
    const { data } = await supabase
      .from('document_chunks')
      .insert({
        document_id: documentId,
        chunk_text: comp.text,
        metadata: {
          content_type: comp.contentType,
          source: comp.source || 'document',
        },
      })
      .select()
      .single();
    if (data) stored.push(data);
  }
  return stored;
}

export async function processDocument(documentId) {
  const supabase = await createClient();

  const { data: doc, error } = await supabase
    .from('documents')
    .select('*')
    .eq('id', documentId)
    .single();

  if (error || !doc) throw new Error('Document not found');

  await supabase
    .from('documents')
    .update({ status: 'processing' })
    .eq('id', documentId);

  try {
    let text = '';
    let contentType = doc.file_type;

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('documents')
      .download(doc.storage_path);

    if (downloadError) {
      throw new Error(`Failed to download document: ${downloadError.message}`);
    }

    const tmpDir = path.join(os.tmpdir(), 'hestabit');
    mkdirSync(tmpDir, { recursive: true });
    const tmpPath = path.join(tmpDir, `${doc.id}_${doc.file_name}`);
    const buffer = Buffer.from(await fileData.arrayBuffer());

    writeFileSync(tmpPath, buffer);

    const pythonResult = await processDocumentWithPython(tmpPath, doc.file_name, doc.file_type);

    const components = [];

    if (doc.file_type === 'application/pdf') {
      if (pythonResult.used) {
        components.push({
          text: `[Document Metadata]\n${JSON.stringify(pythonResult.metadata || {}, null, 2)}`,
          contentType: 'pdf/metadata',
          source: 'pymupdf',
        });

        if (pythonResult.text) {
          components.push({
            text: pythonResult.text,
            contentType: 'pdf/text',
            source: 'unstructured',
          });
        }

        for (const tableText of (pythonResult.tables || [])) {
          if (tableText.trim()) {
            components.push({
              text: `[Extracted Table]\n${tableText}`,
              contentType: 'pdf/table',
              source: 'pdfplumber',
            });
          }
        }

        for (const img of (pythonResult.images || [])) {
          // Skip AI image processing during ingest (Florence-2 downloads ~1GB on first run,
          // LLaVA may not be installed). Store metadata text only — fast and reliable.
          components.push({
            text: `[PDF Image - Page ${img.page}, format: ${img.format}, size: ${img.size} bytes]`,
            contentType: 'pdf/image',
            source: 'pymupdf',
          });
        }

        await storeComponents(supabase, doc.id, components);

        const combinedText = components.map(c => c.text).join('\n\n');
        const chunks = await ingestDocument(doc.id, combinedText, contentType, { supabase });

        for (const img of (pythonResult.images || [])) {
          try { unlinkSync(img.path); } catch { /* cleanup best-effort */ }
        }

        return { success: true, chunksCount: chunks.length };
      }

      if (!PDFParseClass && !legacyPdfParse) throw new Error('pdf-parse is not available');

      let textContent = '';
      let numpages = 0;
      let info = {};

      if (PDFParseClass) {
        // pdf-parse v2: class-based API
        const parser = new PDFParseClass({ data: buffer, verbosity: 0 });
        const result = await parser.getText();
        textContent = result?.text || '';
        const infoResult = await parser.getInfo().catch(() => ({}));
        numpages = infoResult?.total || 0;
        info = infoResult?.info || {};
        await parser.destroy().catch(() => {});
      } else {
        // pdf-parse v1: legacy function API
        const parsed = await legacyPdfParse(buffer);
        textContent = parsed.text || '';
        numpages = parsed.numpages || 0;
        info = parsed.info || {};
      }

      // Build a parsed-like object for downstream helpers
      const parsed = { text: textContent, numpages, info };

      const metaParts = extractPdfMetadata(parsed);
      const tables = extractTablesFromPdfText(parsed.text || '');

      const metadataSection = `[Document Metadata]\n${metaParts.join('\n')}`;
      components.push({
        text: metadataSection,
        contentType: 'pdf/metadata',
        source: 'pdf-parse',
      });

      if ((parsed.text || '').trim()) {
        components.push({
          text: parsed.text,
          contentType: 'pdf/text',
          source: 'pdf-parse',
        });
      }

      for (const tableText of tables) {
        components.push({
          text: `[Extracted Table]\n${tableText}`,
          contentType: 'pdf/table',
          source: 'heuristic',
        });
      }

      await storeComponents(supabase, doc.id, components);

      const tablesSection = tables.length > 0
        ? `\n\n[Extracted Tables]\n${tables.join('\n---\n')}`
        : '';
      text = `${metadataSection}\n\n[Document Content]\n${parsed.text || ''}${tablesSection}`;

    } else if (doc.file_type === 'text/plain') {
      text = buffer.toString('utf-8');
    } else if (doc.file_type.startsWith('image/')) {
      const result = await generateImageDescription(buffer, 'llava:7b', true);
      const description = result;
      const parts = [
        `[File: ${doc.file_name}, type: ${doc.file_type}, size: ${doc.file_size} bytes]`,
        `[Image Description]\n${description}`,
      ];
      text = parts.join('\n\n');
      contentType = 'image/processed';
    } else if (
      doc.file_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      if (mammoth) {
        try {
          const result = await mammoth.extractRawText({ buffer });
          text = result.value || `[DOCX Document: ${doc.file_name} - empty]`;
          if (result.messages && result.messages.length > 0) {
            const warnings = result.messages.filter(m => m.type === 'warning').map(m => m.message);
            if (warnings.length > 0) {
              text += `\n\n[Processing Notes]\n${warnings.join('\n')}`;
            }
          }
        } catch (mammothError) {
          text = `[DOCX Document: ${doc.file_name} - extraction error: ${mammothError.message}]`;
        }
      } else {
        text = `[DOCX Document: ${doc.file_name}]\n\nThis document requires the mammoth library for full extraction. Install it with: npm install mammoth`;
      }
    } else {
      text = `[File: ${doc.file_name} (${doc.file_type})]`;
    }

    try { unlinkSync(tmpPath); } catch { /* cleanup best-effort */ }

    const chunks = await ingestDocument(documentId, text, contentType, { supabase });
    return { success: true, chunksCount: chunks.length };

  } catch (error) {
    await supabase
      .from('documents')
      .update({ status: 'failed' })
      .eq('id', documentId);

    throw error;
  }
}
