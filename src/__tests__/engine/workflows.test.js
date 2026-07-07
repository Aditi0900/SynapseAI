import { describe, it, expect, jest, beforeEach } from '@jest/globals';

describe('Workflow Engine', () => {
  let workflows;

  beforeEach(async () => {
    jest.resetModules();
    jest.mock('../../engine/rag/pipeline', () => ({
      retrieveContext: jest.fn().mockResolvedValue([
        { id: '1', text: 'Context about AI', score: 0.95 },
        { id: '2', text: 'More context about ML', score: 0.85 },
      ]),
    }));
    jest.mock('../../engine/workflows/sequential', () => ({
      runSequentialWorkflow: jest.fn().mockResolvedValue({
        answer: 'Sequential answer',
        traces: [
          { agent_name: 'Agent1', model_used: 'llama3.1:8b', status: 'completed', reasoning_summary: 'test', execution_time_ms: 1000 },
        ],
      }),
    }));
    jest.mock('../../engine/workflows/debate', () => ({
      runDebateWorkflow: jest.fn().mockResolvedValue({
        answer: 'Debate answer',
        traces: [
          { agent_name: 'Researcher', model_used: 'llama3.1:8b', status: 'completed', reasoning_summary: 'research', execution_time_ms: 500 },
          { agent_name: 'Critic', model_used: 'gemma2:9b', status: 'completed', reasoning_summary: 'critique', execution_time_ms: 300 },
        ],
      }),
    }));
    jest.mock('../../engine/workflows/hierarchical', () => ({
      runHierarchicalWorkflow: jest.fn().mockResolvedValue({
        answer: 'Hierarchical answer',
        traces: [
          { agent_name: 'Coordinator', model_used: 'llama3.1:8b', status: 'completed', reasoning_summary: 'planning', execution_time_ms: 200 },
        ],
      }),
    }));
    workflows = await import('../../engine/workflows/index');
  });

  const sampleAgents = [
    { id: 'a1', name: 'Agent1', role: 'Researcher', assigned_model: 'llama3.1:8b', system_prompt: 'You research', response_style: 'detailed' },
  ];

  it('should export executeQuery function', () => {
    expect(typeof workflows.executeQuery).toBe('function');
  });

  it('should run SEQUENTIAL workflow', async () => {
    const result = await workflows.executeQuery('team-1', sampleAgents, 'Test query', 'SEQUENTIAL');
    expect(result.answer).toBe('Sequential answer');
    expect(result.citations).toBeDefined();
    expect(result.trace).toBeDefined();
    expect(result.scorecard).toBeDefined();
  });

  it('should run DEBATE workflow with 2+ agents', async () => {
    const multiAgent = [
      ...sampleAgents,
      { id: 'a2', name: 'Agent2', role: 'Critic', assigned_model: 'gemma2:9b', system_prompt: 'You critique', response_style: 'analytical' },
    ];
    const result = await workflows.executeQuery('team-1', multiAgent, 'Test query', 'DEBATE');
    expect(result.answer).toBe('Debate answer');
    expect(result.scorecard).toBeDefined();
  });

  it('should run HIERARCHICAL workflow with 2+ agents', async () => {
    const multiAgent = [
      ...sampleAgents,
      { id: 'a2', name: 'Agent2', role: 'DomainExpert', assigned_model: 'gemma2:9b', system_prompt: 'You advise', response_style: 'detailed' },
    ];
    const result = await workflows.executeQuery('team-1', multiAgent, 'Test query', 'HIERARCHICAL');
    expect(result.answer).toBe('Hierarchical answer');
    expect(result.scorecard).toBeDefined();
  });

  it('should fallback DEBATE to SEQUENTIAL with only 1 agent', async () => {
    const result = await workflows.executeQuery('team-1', sampleAgents, 'Test query', 'DEBATE');
    expect(result.answer).toBe('Sequential answer');
  });

  it('should fallback HIERARCHICAL to SEQUENTIAL with only 1 agent', async () => {
    const result = await workflows.executeQuery('team-1', sampleAgents, 'Test query', 'HIERARCHICAL');
    expect(result.answer).toBe('Sequential answer');
  });

  it('should default to SEQUENTIAL for unknown collaboration type', async () => {
    const result = await workflows.executeQuery('team-1', sampleAgents, 'Test query', 'UNKNOWN');
    expect(result.answer).toBe('Sequential answer');
  });

  it('should generate valid scorecard', async () => {
    const result = await workflows.executeQuery('team-1', sampleAgents, 'Test query', 'SEQUENTIAL');
    const s = result.scorecard;
    expect(s.overall_score).toBeGreaterThanOrEqual(1);
    expect(s.overall_score).toBeLessThanOrEqual(10);
    expect(s.citation_accuracy).toBeGreaterThanOrEqual(1);
    expect(s.citation_accuracy).toBeLessThanOrEqual(10);
    expect(s.insight_depth).toBeGreaterThanOrEqual(1);
    expect(s.insight_depth).toBeLessThanOrEqual(10);
    expect(s.model_balance).toBeGreaterThanOrEqual(1);
    expect(s.model_balance).toBeLessThanOrEqual(10);
    expect(s.reasoning_quality).toBeGreaterThanOrEqual(1);
    expect(s.reasoning_quality).toBeLessThanOrEqual(10);
  });

  it('should return citations from context', async () => {
    const result = await workflows.executeQuery('team-1', sampleAgents, 'Test query', 'SEQUENTIAL');
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.citations[0].text).toBeDefined();
    expect(result.citations[0].score).toBeDefined();
  });
});
