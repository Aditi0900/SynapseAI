import { checkOllamaHealth, pullModel, DEFAULT_MODELS } from './ollama';

export const REQUIRED_MODELS = [
  'llama3.1:8b',
  'gemma2:9b',
  'phi3:mini',
  'mistral:7b',
  'all-minilm',
  'llava:7b',
];

export async function verifyModels() {
  const { healthy, models } = await checkOllamaHealth();
  if (!healthy) {
    return { healthy: false, installed: [], missing: REQUIRED_MODELS, error: 'Ollama not running' };
  }

  const installedModels = models.map(m => m.name);
  const missing = REQUIRED_MODELS.filter(m => !installedModels.includes(m));

  return { healthy: true, installed: installedModels, missing };
}

export async function installRequiredModels() {
  const { missing } = await verifyModels();
  const results = [];

  for (const model of missing) {
    try {
      await pullModel(model);
      results.push({ model, success: true });
    } catch (error) {
      results.push({ model, success: false, error: error.message });
    }
  }

  return results;
}

export const MODEL_METADATA = {
  'phi3:mini':          { name: 'phi3:mini',          size: '2.2GB', recommendedRam: '8GB' },
  'llama3.1:8b':        { name: 'llama3.1:8b',        size: '4.7GB', recommendedRam: '16GB' },
  'gemma2:9b':          { name: 'gemma2:9b',          size: '5.5GB', recommendedRam: '16GB' },
  'mistral:7b':         { name: 'mistral:7b',         size: '4.1GB', recommendedRam: '16GB' },
  'all-minilm':         { name: 'all-minilm',         size: '46MB',  recommendedRam: '4GB' },
  'llava:7b':           { name: 'llava:7b',           size: '4.0GB', recommendedRam: '8GB' },
};

export function getDefaultModelForRole(role) {
  const key = role.charAt(0).toLowerCase() + role.slice(1);
  return DEFAULT_MODELS[key] || DEFAULT_MODELS.custom || 'phi3:mini';
}
