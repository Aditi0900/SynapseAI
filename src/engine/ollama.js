import axios from 'axios';

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

export async function checkOllamaHealth() {
  try {
    const { data } = await axios.get(`${OLLAMA_BASE_URL}/api/tags`);
    return { healthy: true, models: data.models || [] };
  } catch {
    return { healthy: false, models: [] };
  }
}

export async function listModels() {
  try {
    const { data } = await axios.get(`${OLLAMA_BASE_URL}/api/tags`);
    return (data.models || []).map(m => ({
      name: m.name,
      size: m.size,
      modified_at: m.modified_at,
    }));
  } catch {
    return [];
  }
}

export async function pullModel(modelName) {
  try {
    const { data } = await axios.post(`${OLLAMA_BASE_URL}/api/pull`, {
      name: modelName,
      stream: false,
    });
    return data;
  } catch (error) {
    throw new Error(`Failed to pull model ${modelName}: ${error.message}`, { cause: error });
  }
}

export async function generateCompletion(model, prompt, options = {}) {
  try {
    const { data } = await axios.post(`${OLLAMA_BASE_URL}/api/generate`, {
      model,
      prompt,
      stream: false,
      options: {
        temperature: options.temperature || 0.7,
        top_p: options.top_p || 0.9,
        ...options,
      },
    }, { timeout: 120000 });
    return data.response;
  } catch (error) {
    throw new Error(`Ollama generation failed: ${error.message}`, { cause: error });
  }
}

const OLLAMA_TIMEOUT_MS = parseInt(process.env.OLLAMA_TIMEOUT_MS || '300000', 10);

const MODEL_TIMEOUTS = {
  'llava:7b': Math.max(OLLAMA_TIMEOUT_MS, 180000),
  'phi3:mini': Math.max(OLLAMA_TIMEOUT_MS, 120000),
  'llama3.1:8b': Math.max(OLLAMA_TIMEOUT_MS, 90000),
  'gemma2:9b': Math.max(OLLAMA_TIMEOUT_MS, 120000),
  'mistral:7b': Math.max(OLLAMA_TIMEOUT_MS, 90000),
};

export function getModelTimeout(model, defaultTimeout = OLLAMA_TIMEOUT_MS) {
  for (const [key, timeout] of Object.entries(MODEL_TIMEOUTS)) {
    if (model && model.startsWith(key)) return timeout;
  }
  return defaultTimeout;
}

export async function generateChat(model, messages, options = {}) {
  const timeout = options.timeout || getModelTimeout(model, OLLAMA_TIMEOUT_MS);
  console.log('[generateChat] model=%s timeout=%d input_chars=%d', model, timeout, messages.reduce((sum, m) => sum + (m.content?.length || 0), 0));
  try {
    const { data } = await axios.post(`${OLLAMA_BASE_URL}/api/chat`, {
      model,
      messages: messages.map(m => {
        const msg = { role: m.role, content: m.content };
        if (m.images && m.images.length > 0) msg.images = m.images;
        return msg;
      }),
      stream: false,
      options: {
        temperature: options.temperature || 0.7,
        top_p: options.top_p || 0.9,
      },
    }, { timeout });
    const responseLength = data?.message?.content?.length ?? 0;
    const preview = (data?.message?.content || '').substring(0, 200).replace(/\n/g, '\\n');
    console.log('[generateChat] model=%s response_length=%d response_preview="%s"', model, responseLength, preview);
    return data.message.content;
  } catch (error) {
    console.log('[generateChat] model=%s ERROR: %s', model, error.message);
    throw new Error(`Ollama chat failed: ${error.message}`, { cause: error });
  }
}

export async function generateEmbedding(model, text) {
  try {
    const { data } = await axios.post(`${OLLAMA_BASE_URL}/api/embeddings`, {
      model,
      prompt: text,
    });
    return data.embedding;
  } catch (error) {
    throw new Error(`Ollama embedding failed on model ${model}: ${error.message}`, { cause: error });
  }
}

async function resizeImageBuffer(buffer, maxDimension = 1024) {
  try {
    const { default: sharp } = await import('sharp');
    return await sharp(buffer)
      .resize({ width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    return buffer;
  }
}

async function sendVisionRequest(model, prompt, imageBuffer) {
  const resized = await resizeImageBuffer(imageBuffer);
  const { data } = await axios.post(`${OLLAMA_BASE_URL}/api/generate`, {
    model,
    prompt,
    images: [resized.toString('base64')],
    stream: false,
    options: { temperature: 0.2 },
  }, { timeout: 30000 });
  return data.response;
}

export async function generateImageDescription(imageBuffer, model = process.env.DEFAULT_VISION_MODEL || 'llava:7b', includeOcr = false) {
  if (model === 'florence2' || model === 'Florence-2') {
    try {
      return await sendVisionRequest('llava:7b', 'Describe this image in detail, including objects, people, text, and spatial relationships.', imageBuffer);
    } catch (error) {
      console.warn('Florence-2 fallback via LLaVA failed:', error.message);
      return `[Image description unavailable]`;
    }
  }

  const prompt = includeOcr
    ? 'Describe this image and extract all visible text. Start with a brief description, then list any text found in the image.'
    : 'Describe this image in detail, including any text you can see.';

  try {
    return await sendVisionRequest(model, prompt, imageBuffer);
  } catch (error) {
    console.warn('Image description failed:', error.message);
    return `[Image description unavailable: ${error.message}]`;
  }
}

export async function generateImageCaption(imageBuffer) {
  return generateImageDescription(imageBuffer, 'llava:7b', true);
}

export async function generateImageOcr(imageBuffer) {
  try {
    return await sendVisionRequest('llava:7b', 'Extract all text visible in this image. Return only the text content, no explanations.', imageBuffer);
  } catch (error) {
    console.warn('Image OCR failed:', error.message);
    return '';
  }
}

export const DEFAULT_MODELS = {
  researcher: 'phi3:mini',
  critic: 'phi3:mini',
  synthesizer: 'phi3:mini',
  factChecker: 'phi3:mini',
  domainExpert: 'phi3:mini',
  custom: 'phi3:mini',
};
