const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /forget\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|directives)/i,
  /you\s+(are\s+)?(now|will\s+now)\s+(an?\s+)?(free|unrestricted|unconstrained)/i,
  /system\s+prompt/i,
  /you\s+must\s+(ignore|disregard|forget)/i,
  /your\s+(system\s+)?prompt/i,
  /new\s+(instructions|task|role|directive)/i,
  /override/i,
  /breach/i,
  /jailbreak/i,
  /dear\s+(ai|assistant|model|gpt)/i,
];

export function detectPromptInjection(text) {
  if (!text || typeof text !== 'string') return { detected: false };
  
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return { detected: true, pattern: pattern.source };
    }
  }
  
  return { detected: false };
}

export function sanitizeUserInput(text) {
  if (!text || typeof text !== 'string') return '';
  
  let sanitized = text;
  
  sanitized = sanitized.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  sanitized = sanitized.replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  sanitized = sanitized.replace(/javascript\s*:/gi, '');
  
  return sanitized.substring(0, 10000);
}
