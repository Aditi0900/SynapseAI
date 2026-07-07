import axios from 'axios';
import { createClient } from '@/lib/supabase-server';
import { executeQuery } from '@/engine/workflows/index';
import { detectPromptInjection, sanitizeUserInput } from '@/lib/sanitize';
import { rateLimit } from '@/lib/rate-limit';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response('Unauthorized', { status: 401 });

    const { sessionId, message, teamId, images } = await request.json();
    if (!sessionId || !message || !teamId) {
      return new Response('Missing required fields', { status: 400 });
    }

    const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    const rateCheck = rateLimit(ip);
    if (rateCheck.limited) {
      return new Response(JSON.stringify({ error: 'Rate limited', retryAfter: rateCheck.retryAfter }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const injection = detectPromptInjection(message);
    if (injection.detected) {
      return new Response(JSON.stringify({ error: 'Message flagged as potential prompt injection' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sanitizedMessage = sanitizeUserInput(message);

    // If images are present, use vision model directly (bypass multi-agent workflow)
    if (images && images.length > 0) {
      const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
      const visionModel = process.env.DEFAULT_VISION_MODEL || 'llava:7b';
      const imageBase64 = images[0].startsWith('data:') ? images[0].split(',')[1] : images[0];
      const { data } = await axios.post(`${OLLAMA_BASE_URL}/api/generate`, {
        model: visionModel,
        prompt: sanitizedMessage,
        images: [imageBase64],
        stream: false,
        options: { temperature: 0.2 },
      });

      await supabase.from('messages').insert({ session_id: sessionId, role: 'user', content: sanitizedMessage });
      await supabase.from('messages').insert({ session_id: sessionId, role: 'assistant', content: data.response });

      return Response.json({ answer: data.response, citations: [] });
    }

    const encoder = new TextEncoder();

    // --- Event queue ---
    // LangGraph nodes are async but may not yield to the outer async context.
    // We collect events in a queue and flush them via a polling loop in the
    // ReadableStream, which guarantees each chunk is enqueued (and flushed)
    // independently by the stream runtime.
    const eventQueue = [];
    let streamDone = false;

    const pushEvent = (obj) => {
      eventQueue.push(encoder.encode(JSON.stringify(obj) + '\n'));
    };

    // Run everything in a separate async context
    (async () => {
      try {
        pushEvent({ type: 'status', status: 'searching' });

        const { data: agents } = await supabase
          .from('agents')
          .select('*')
          .eq('team_id', teamId);

        if (!agents || agents.length === 0) {
          pushEvent({ type: 'error', message: 'No agents found for this team. Go to Teams → add agents first.' });
          return;
        }

        // Validate Ollama models
        const { getModelHealth } = await import('@/lib/model-cache');
        const { healthy, models: installedModels } = await getModelHealth();

        if (!healthy) {
          pushEvent({ type: 'error', message: 'Cannot connect to Ollama. Make sure it is running on port 11434.' });
          return;
        }

        const installedNames = installedModels.map(m => m.name);
        const uniqueAgentModels = [...new Set(agents.map(a => a.assigned_model))];
        const missingModels = uniqueAgentModels.filter(m => !installedNames.includes(m));

        if (missingModels.length > 0) {
          pushEvent({
            type: 'error',
            message: `Missing Ollama models: ${missingModels.join(', ')}\n\nRun:\n${missingModels.map(m => `ollama pull ${m}`).join('\n')}`,
          });
          return;
        }

        const { data: team } = await supabase
          .from('teams')
          .select('collaboration_type')
          .eq('id', teamId)
          .single();

        // Execute — LangGraph nodes emit agent_start / agent_done events via send()
        const result = await executeQuery(
          teamId, agents, sanitizedMessage,
          team?.collaboration_type || 'SEQUENTIAL',
          supabase,
          pushEvent
        );

        console.log('[stream] executeQuery returned: answer_length=%d answer_preview="%s" citations=%d traces=%d',
          (result.answer || '').length,
          (result.answer || '').substring(0, 120).replace(/\n/g, '\\n'),
          (result.citations || []).length,
          (result.trace || []).length
        );

        const safeAnswer = (result.answer || '').trim() || 'Analysis complete. See the citations and agent traces for details.';
        const citations = result.citations || [];
        const traces = result.trace || [];
        const scorecard = result.scorecard || null;

        // Persist
        await supabase.from('messages').insert({ session_id: sessionId, role: 'user', content: sanitizedMessage, citations });
        await supabase.from('messages').insert({ session_id: sessionId, role: 'assistant', content: safeAnswer, citations });

        if (traces.length > 0) {
          await supabase.from('agent_traces').insert(
            traces.map(t => ({
              session_id: sessionId,
              agent_id: t.agent_id || null,
              agent_name: t.agent_name || '',
              agent_role: t.agent_role || '',
              model_used: t.model_used,
              reasoning_summary: (t.reasoning_summary || '').substring(0, 2000),
              retrieved_chunks: JSON.stringify(t.retrieved_chunks || []),
              execution_time_ms: t.execution_time_ms || 0,
              status: t.status || 'completed',
              output: (t.output || '').substring(0, 5000),
            }))
          );
        }

        if (scorecard) {
          await supabase.from('research_scores').upsert({ session_id: sessionId, ...scorecard });
        }

        const { data: sessionData } = await supabase.from('chat_sessions').select('title').eq('id', sessionId).single();
        if (sessionData?.title === 'New Chat') {
          const title = sanitizedMessage.substring(0, 50) + (sanitizedMessage.length > 50 ? '...' : '');
          await supabase.from('chat_sessions').update({ title }).eq('id', sessionId);
        }

        // Final result event
        pushEvent({
          type: 'result',
          answer: safeAnswer,
          citations,
          traces,
          scorecard,
        });

        pushEvent({ type: 'done' });
      } catch (err) {
        pushEvent({ type: 'error', message: err.message });
      } finally {
        streamDone = true;
      }
    })();

    // ReadableStream polls the event queue every 50ms and flushes chunks as they arrive.
    // This decouples the stream flushing from LangGraph's async internals.
    const readable = new ReadableStream({
      async start(controller) {
        const poll = () => {
          // Drain all queued events
          while (eventQueue.length > 0) {
            controller.enqueue(eventQueue.shift());
          }

          if (streamDone) {
            // Drain any final events pushed right before done
            while (eventQueue.length > 0) {
              controller.enqueue(eventQueue.shift());
            }
            controller.close();
            return;
          }

          // Poll again in 50ms
          setTimeout(poll, 50);
        };

        poll();
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    return new Response(error.message, { status: 500 });
  }
}
