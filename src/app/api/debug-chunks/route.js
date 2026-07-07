import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-server';

export async function GET() {
  const admin = createAdminClient();

  const { data: docs, error: docError } = await admin
    .from('documents')
    .select('id, file_name, status')
    .order('created_at', { ascending: false })
    .limit(5);
  if (docError) return NextResponse.json({ error: docError.message }, { status: 500 });

  const { data: chunks, error: chError } = await admin
    .from('document_chunks')
    .select('id, document_id, chunk_text, embedding_bge, embedding_minilm')
    .limit(30);

  const chunkInfo = {};
  for (const c of (chunks || [])) {
    if (!chunkInfo[c.document_id]) chunkInfo[c.document_id] = [];
    chunkInfo[c.document_id].push({
      id: c.id,
      has_bge: !!c.embedding_bge,
      has_minilm: !!c.embedding_minilm,
      text: c.chunk_text?.substring(0, 120),
    });
  }

  const docChunks = docs.map(d => ({
    id: d.id,
    file: d.file_name,
    status: d.status,
    chunks: chunkInfo[d.id]?.length || 0,
    with_embeddings: chunkInfo[d.id]?.filter(c => c.has_bge).length || 0,
    samples: (chunkInfo[d.id] || []).slice(0, 2),
  }));

  return NextResponse.json({ docs: docChunks, totalChunks: chunks?.length });
}
