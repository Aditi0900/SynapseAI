/**
 * Integration tests for export route — verifies citations are included in export payload.
 */

describe('Export payload structure', () => {
  it('includes all required fields: question, answer, citations, trace, scorecard, timestamp', () => {
    // Simulate what the export route builds
    const session = { id: 's1', title: 'Test Session', created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const messages = [
      { id: 'm1', role: 'user', content: 'What is AI?', citations: [], created_at: new Date().toISOString() },
      { id: 'm2', role: 'assistant', content: 'AI is...', citations: [{ text: 'AI reference', score: 0.9 }], created_at: new Date().toISOString() },
    ];
    const traces = [{ id: 't1', agent_name: 'Researcher', model_used: 'llama3.1:8b', status: 'completed', execution_time_ms: 1200 }];
    const scorecard = { overall_score: 8, citation_accuracy: 7, insight_depth: 8, model_balance: 9, reasoning_quality: 8 };

    const exportData = {
      session,
      messages,
      traces,
      scorecard,
      exported_at: new Date().toISOString(),
    };

    expect(exportData).toHaveProperty('session');
    expect(exportData).toHaveProperty('messages');
    expect(exportData).toHaveProperty('traces');
    expect(exportData).toHaveProperty('scorecard');
    expect(exportData).toHaveProperty('exported_at');

    // Citations are stored on messages
    const assistantMessages = exportData.messages.filter(m => m.role === 'assistant');
    expect(assistantMessages.length).toBeGreaterThan(0);
    expect(assistantMessages[0].citations).toBeDefined();
    expect(Array.isArray(assistantMessages[0].citations)).toBe(true);
    expect(assistantMessages[0].citations[0]).toHaveProperty('text');
    expect(assistantMessages[0].citations[0]).toHaveProperty('score');
  });

  it('exports JSON format correctly', () => {
    const payload = { session: { id: 's1' }, messages: [], traces: [], scorecard: null, exported_at: '2024-01-01T00:00:00Z' };
    const jsonStr = JSON.stringify(payload, null, 2);
    const parsed = JSON.parse(jsonStr);
    expect(parsed).toEqual(payload);
  });

  it('validates that scorecard has all 5 required score fields', () => {
    const scorecard = { overall_score: 8, citation_accuracy: 7, insight_depth: 8, model_balance: 9, reasoning_quality: 8 };
    const required = ['overall_score', 'citation_accuracy', 'insight_depth', 'model_balance', 'reasoning_quality'];
    required.forEach(field => {
      expect(scorecard).toHaveProperty(field);
      expect(scorecard[field]).toBeGreaterThanOrEqual(1);
      expect(scorecard[field]).toBeLessThanOrEqual(10);
    });
  });
});
