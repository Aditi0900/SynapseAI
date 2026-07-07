import { z } from 'zod';

export const teamSchema = z.object({
  name: z.string().min(2).max(100),
  research_domain: z.string().min(2).max(200),
  collaboration_type: z.enum(['SEQUENTIAL', 'DEBATE', 'HIERARCHICAL']),
});

export const agentSchema = z.object({
  team_id: z.string().uuid(),
  name: z.string().min(2).max(100),
  role: z.enum(['Researcher', 'Critic', 'Synthesizer', 'FactChecker', 'DomainExpert', 'Custom']),
  system_prompt: z.string().min(10).max(2000),
  assigned_model: z.string().min(1),
  response_style: z.enum(['concise', 'detailed', 'analytical', 'creative']),
});

export const chatSchema = z.object({
  session_id: z.string().uuid(),
  message: z.string().min(1).max(10000),
});

export const profileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  avatar_url: z.string().url().optional(),
});

export const knowledgeBaseSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
  team_id: z.string().uuid().optional(),
});

export const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

export const MAX_FILE_SIZE = 25 * 1024 * 1024;

export function validateFile(file) {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    return { valid: false, error: 'File type not supported. Allowed: PDF, PNG, JPG, TXT, DOCX' };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { valid: false, error: 'File size exceeds 25MB limit' };
  }
  return { valid: true, error: null };
}
