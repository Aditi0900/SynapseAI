import { generateEmbedding } from './ollama';

const DEFAULT_RERANKER_MODEL = process.env.DEFAULT_RERANKER_MODEL || 'all-minilm';

function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function rerankWithBge(query, results, topK = 5) {
  if (!results || results.length === 0) return [];

  const model = DEFAULT_RERANKER_MODEL;

  try {
    const queryEmbedding = await generateEmbedding(model, query);
    if (!queryEmbedding || !Array.isArray(queryEmbedding)) {
      throw new Error('Invalid query embedding');
    }

    const docEmbeddings = await Promise.all(
      results.map(async (r) => {
        const raw = r.chunk_text ?? r.text ?? '';
        const text = typeof raw === 'string' ? raw : String(raw ?? '');
        return generateEmbedding(model, text);
      })
    );

    const scored = results.map((result, i) => ({
      ...result,
      rerank_score: docEmbeddings[i] && Array.isArray(docEmbeddings[i])
        ? cosineSimilarity(queryEmbedding, docEmbeddings[i])
        : (result.rrf_score || 0),
    }));

    return scored
      .sort((a, b) => b.rerank_score - a.rerank_score)
      .slice(0, topK);
  } catch (error) {
    console.warn('Ollama reranker failed, using RRF scores:', error.message);
    return results.slice(0, topK).map(r => ({ ...r, rerank_score: r.rrf_score || 0 }));
  }
}
