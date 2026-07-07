import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { generateEmbedding } from '../ollama';
import { createAdminClient } from '@/lib/supabase-server';
import { rerankWithBge } from '../reranker';

const EMBEDDING_MODELS = {
  bge: process.env.DEFAULT_EMBEDDING_MODEL || 'all-minilm',
  minilm: process.env.DEFAULT_EMBEDDING_MODEL_MINILM || 'all-minilm',
};

// The document_chunks table uses vector(384) columns.
// Embeddings with a different dimension must be dropped to avoid pgvector errors.
const EXPECTED_EMBEDDING_DIM = 384;

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;

let _indexCache = null;

export async function chunkText(text, chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  if (!text || text.length === 0) return [];
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize,
    chunkOverlap: overlap,
  });
  const documents = await splitter.createDocuments([text]);
  return documents.map((doc, i) => ({ text: doc.pageContent, index: i }));
}

export function extractText(content, contentType) {
  if (contentType === 'text/plain' || contentType === 'text') {
    return content;
  }
  if (contentType.startsWith('image/')) {
    return `[Image content: ${content}]`;
  }
  if (contentType === 'application/pdf') {
    return content;
  }
  return String(content);
}

export async function generateEmbeddings(text) {
  const embeddings = {};
  // If both models are the same, call Ollama once and reuse the vector
  const sameModel = EMBEDDING_MODELS.bge === EMBEDDING_MODELS.minilm;

  try {
    const vec = await generateEmbedding(EMBEDDING_MODELS.bge, text);
    if (Array.isArray(vec) && vec.length === EXPECTED_EMBEDDING_DIM) {
      embeddings.bge = vec;
      if (sameModel) embeddings.minilm = vec; // reuse, don't call Ollama again
    } else if (Array.isArray(vec)) {
      console.warn(`BGE embedding dimension mismatch: got ${vec.length}, expected ${EXPECTED_EMBEDDING_DIM}. Discarding.`);
      embeddings.bge = null;
    } else {
      embeddings.bge = null;
    }
  } catch (e) {
    console.warn('BGE embedding failed, using fallback:', e.message);
    embeddings.bge = null;
  }

  if (!sameModel) {
    try {
      const vec = await generateEmbedding(EMBEDDING_MODELS.minilm, text);
      if (Array.isArray(vec) && vec.length === EXPECTED_EMBEDDING_DIM) {
        embeddings.minilm = vec;
      } else if (Array.isArray(vec)) {
        console.warn(`MiniLM embedding dimension mismatch: got ${vec.length}, expected ${EXPECTED_EMBEDDING_DIM}. Discarding.`);
        embeddings.minilm = null;
      } else {
        embeddings.minilm = null;
      }
    } catch (e) {
      console.warn('MiniLM embedding failed, using fallback:', e.message);
      embeddings.minilm = null;
    }
  } else if (!('minilm' in embeddings)) {
    embeddings.minilm = null;
  }

  return embeddings;
}

export async function vectorSearch(queryEmbedding, options = {}) {
  const { limit = 10, model = 'bge', supabase: client, matchThreshold = 0.5 } = options;
  const column = model === 'bge' ? 'embedding_bge' : 'embedding_minilm';
  const supabase = client || createAdminClient();

  const { data, error } = await supabase.rpc('match_documents', {
    query_embedding: queryEmbedding,
    match_threshold: matchThreshold,
    match_count: limit,
    embedding_column: column,
  });

  if (error) {
    if (error.message.includes('function match_documents')) {
      return await fallbackVectorSearch(supabase, queryEmbedding, column, limit);
    }
    throw error;
  }

  return data || [];
}

async function fallbackVectorSearch(supabase, queryEmbedding, column, limit) {
  console.log('[FALLBACK] queryEmbedding length:', queryEmbedding?.length, 'column:', column);
  const { data, error } = await supabase
    .from('document_chunks')
    .select('id, chunk_text, metadata, document_id')
    .order(column, { foreignTable: null, ascending: true })
    .limit(limit);

  if (error) {
    console.log('[FALLBACK] order error:', error.message, error.code);
    const { data: fallbackData, error: fbError } = await supabase
      .from('document_chunks')
      .select('id, chunk_text, metadata, document_id')
      .limit(limit);
    if (fbError) console.log('[FALLBACK] final error:', fbError.message);
    console.log('[FALLBACK] final count:', fallbackData?.length);
    return fallbackData || [];
  }

  console.log('[FALLBACK] success count:', data?.length);
  return data || [];
}

export async function keywordSearch(query, options = {}) {
  const { limit = 10, supabase: client } = options;
  const supabase = client || createAdminClient();

  // Use full-text search first
  const { data, error } = await supabase
    .from('document_chunks')
    .select('id, chunk_text, metadata, document_id')
    .textSearch('chunk_text', query, {
      type: 'websearch',
      config: 'english',
    })
    .limit(limit);

  if (error || !data || data.length === 0) {
    // Fallback: plain ILIKE match (catches stemming differences like "describe" vs "Description")
    const terms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
    if (terms.length > 0) {
      const conditions = terms.map(t => `chunk_text.ilike.*${t}*`);
      const { data: ilikeData } = await supabase
        .from('document_chunks')
        .select('id, chunk_text, metadata, document_id')
        .or(conditions.join(','))
        .limit(limit);
      if (ilikeData && ilikeData.length > 0) return ilikeData;
    }

    const { data: fallbackData } = await supabase
      .from('document_chunks')
      .select('id, chunk_text, metadata, document_id')
      .limit(limit);
    return fallbackData || [];
  }

  return data || [];
}

function reciprocalRankFusion(vectorResults, keywordResults, k = 60) {
  const scores = {};
  vectorResults.forEach((result, index) => {
    scores[result.id] = (scores[result.id] || 0) + 1 / (k + index + 1);
  });
  keywordResults.forEach((result, index) => {
    scores[result.id] = (scores[result.id] || 0) + 1 / (k + index + 1);
  });

  const allResults = [...vectorResults, ...keywordResults];
  const uniqueResults = {};
  allResults.forEach(r => {
    if (!uniqueResults[r.id]) {
      uniqueResults[r.id] = r;
      uniqueResults[r.id].rrf_score = 0;
    }
    uniqueResults[r.id].rrf_score = scores[r.id];
  });

  return Object.values(uniqueResults).sort((a, b) => b.rrf_score - a.rrf_score);
}

export async function rerankResults(query, results, topK = 5) {
  if (!results || results.length === 0) return [];

  try {
    return await rerankWithBge(query, results, topK);
  } catch {
    return results.slice(0, topK).map(r => ({ ...r, rerank_score: r.rrf_score || 0 }));
  }
}

export async function retrieveContext(query, options = {}) {
  const topK = options.topK || 5;

  const [queryEmbeddings, keywordResults] = await Promise.all([
    generateEmbeddings(query),
    keywordSearch(query, { ...options, limit: topK * 2 }),
  ]);

  let vectorResults = [];
  if (queryEmbeddings.bge) {
    vectorResults = await vectorSearch(queryEmbeddings.bge, { ...options, model: 'bge', limit: topK * 2 });
  }

  const fusedResults = reciprocalRankFusion(vectorResults, keywordResults);

  const safeResults = fusedResults.map(r => ({
    ...r,
    chunk_text: typeof r.chunk_text === 'string' ? r.chunk_text : String(r.chunk_text ?? ''),
  }));

  const finalResults = safeResults.slice(0, topK).map(r => ({ ...r, rerank_score: r.rrf_score || 0 }));

  return finalResults.map(r => ({
    id: r.id,
    text: String(r.chunk_text ?? ''),
    metadata: r.metadata,
    score: r.rerank_score || r.rrf_score || 0,
  }));
}

export async function createIndex(documents) {
  const { Document, VectorStoreIndex, SimpleDocumentStore, SimpleVectorStore, SimpleNodeParser } = await import('llamaindex');

  const llamaindexDocs = documents.map(d => new Document({
    text: d.text,
    id_: d.id,
    metadata: d.metadata || {},
  }));

  const nodeParser = new SimpleNodeParser({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
  });

  const nodes = nodeParser.getNodesFromDocuments(llamaindexDocs);

  const docStore = new SimpleDocumentStore();
  for (const node of nodes) {
    await docStore.addDocument(node);
  }

  const vectorStore = new SimpleVectorStore();
  const index = await VectorStoreIndex.fromDocuments(llamaindexDocs, {
    vectorStore,
    docStore,
  });

  _indexCache = { index, vectorStore, docStore, nodes };
  return index;
}

export async function queryIndex(query, topK = 5) {
  if (!_indexCache) {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from('document_chunks')
      .select('chunk_text, metadata, document_id')
      .limit(100);

    if (data && data.length > 0) {
      const docs = data.map((r, i) => ({
        text: r.chunk_text,
        id: `chunk_${i}`,
        metadata: r.metadata,
      }));
      await createIndex(docs);
    } else {
      return [];
    }
  }

  const retriever = _indexCache.index.asRetriever({ similarityTopK: topK });
  const results = await retriever.retrieve(query);

  return results.map(r => ({
    id: r.node.id_,
    text: r.node.text,
    metadata: r.node.metadata,
    score: r.score || 0,
  }));
}

export async function ingestDocument(documentId, text, contentType, options = {}) {
  const supabase = options.supabase || createAdminClient();

  const extractedText = extractText(text, contentType);
  const chunks = await chunkText(extractedText);
  if (chunks.length === 0) return [];

  // Cap at 50 chunks per document — enough for RAG, avoids runaway embedding time
  const cappedChunks = chunks.slice(0, 50);

  // Embed in parallel batches of 10 — one Ollama call per chunk (deduped if same model)
  const BATCH_SIZE = 10;
  const chunksWithEmbeddings = [];

  for (let i = 0; i < cappedChunks.length; i += BATCH_SIZE) {
    const batch = cappedChunks.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (chunk) => ({
        chunk,
        embeddings: await generateEmbeddings(chunk.text),
      }))
    );
    chunksWithEmbeddings.push(...results);
  }

  // Single bulk insert instead of one insert per chunk
  const rows = chunksWithEmbeddings.map(({ chunk, embeddings }) => ({
    document_id: documentId,
    chunk_text: chunk.text,
    embedding_bge: embeddings.bge,
    embedding_minilm: embeddings.minilm,
    metadata: { chunk_index: chunk.index, content_type: contentType },
  }));

  const { data, error } = await supabase
    .from('document_chunks')
    .insert(rows)
    .select();

  if (error) {
    console.error('Error storing chunks:', error);
  }

  await supabase
    .from('documents')
    .update({ status: 'processed' })
    .eq('id', documentId);

  _indexCache = null;

  return data || [];
}
