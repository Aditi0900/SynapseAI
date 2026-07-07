import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { session_id, format } = body;

    if (!session_id || !format) {
      return NextResponse.json({ error: 'session_id and format are required' }, { status: 400 });
    }

    if (!['json', 'pdf'].includes(format)) {
      return NextResponse.json({ error: 'format must be json or pdf' }, { status: 400 });
    }

    const { data: session } = await supabase
      .from('chat_sessions')
      .select('*, teams!inner(user_id)')
      .eq('id', session_id)
      .single();

    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    if (session.teams.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data: messages } = await supabase
      .from('messages')
      .select('*')
      .eq('session_id', session_id)
      .order('created_at', { ascending: true });

    const { data: traces } = await supabase
      .from('agent_traces')
      .select('*')
      .eq('session_id', session_id)
      .order('created_at', { ascending: true });

    const { data: scorecard } = await supabase
      .from('research_scores')
      .select('*')
      .eq('session_id', session_id)
      .maybeSingle();

    const exportData = {
      session: {
        id: session.id,
        title: session.title,
        created_at: session.created_at,
        updated_at: session.updated_at,
      },
      messages: messages || [],
      traces: traces || [],
      scorecard: scorecard || null,
      exported_at: new Date().toISOString(),
      exported_by: user.id,
    };

    if (format === 'json') {
      return new NextResponse(JSON.stringify(exportData, null, 2), {
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': `attachment; filename="chat-${session_id}.json"`,
        },
      });
    }

    const pdfBuffer = await generatePdf(exportData);

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="chat-${session_id}.pdf"`,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

async function generatePdf(data) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageHeight = 800;
  const margin = 50;
  const maxWidth = 500;

  function addPage() {
    const page = doc.addPage([612, pageHeight]);
    let y = pageHeight - margin;
    return { page, getY: () => y, setY: (v) => { y = v; }, moveDown: (pts) => { y -= pts; } };
  }

  function drawText(ctx, text, size = 10, opts = {}) {
    const lines = text.split('\n');
    for (const line of lines) {
      if (ctx.getY() < margin + 20) { const newCtx = addPage(); Object.assign(ctx, newCtx); }
      ctx.page.drawText(line, {
        x: margin, y: ctx.getY(), size, font: opts.bold ? boldFont : font,
        color: opts.color || rgb(0, 0, 0), maxWidth,
      });
      ctx.setY(ctx.getY() - (size + 4));
    }
  }

  function drawDivider(ctx) {
    if (ctx.getY() < margin + 30) { const newCtx = addPage(); Object.assign(ctx, newCtx); }
    ctx.setY(ctx.getY() - 8);
    ctx.page.drawLine({
      start: { x: margin, y: ctx.getY() }, end: { x: 562, y: ctx.getY() },
      thickness: 1, color: rgb(0.8, 0.8, 0.8),
    });
    ctx.setY(ctx.getY() - 8);
  }

  let ctx = addPage();

  drawText(ctx, data.session.title, 20, { bold: true });
  drawText(ctx, `Exported: ${new Date(data.exported_at).toLocaleString()}`, 9, { color: rgb(0.4, 0.4, 0.4) });
  drawDivider(ctx);

  for (const msg of data.messages) {
    const label = msg.role === 'user' ? 'You' : 'Assistant';
    drawText(ctx, label, 11, { bold: true, color: msg.role === 'user' ? rgb(0.08, 0.4, 0.75) : rgb(0.26, 0.26, 0.26) });
    drawText(ctx, msg.content, 10);
    drawText(ctx, new Date(msg.created_at).toLocaleString(), 8, { color: rgb(0.6, 0.6, 0.6) });
    ctx.setY(ctx.getY() - 4);
  }

  if (data.traces && data.traces.length > 0) {
    drawDivider(ctx);
    drawText(ctx, 'Agent Traces', 14, { bold: true });
    ctx.setY(ctx.getY() - 4);
    for (const t of data.traces) {
      drawText(ctx, `${t.agent_name || t.model_used} — ${t.status}`, 10, { bold: true });
      drawText(ctx, `Model: ${t.model_used}  |  Time: ${((t.execution_time_ms || 0) / 1000).toFixed(1)}s  |  Status: ${t.status}`, 8, { color: rgb(0.4, 0.4, 0.4) });
      if (t.reasoning_summary) drawText(ctx, t.reasoning_summary, 8, { color: rgb(0.4, 0.4, 0.4) });
      ctx.setY(ctx.getY() - 2);
    }
  }

  if (data.scorecard) {
    drawDivider(ctx);
    drawText(ctx, 'Research Scorecard', 14, { bold: true });
    ctx.setY(ctx.getY() - 4);
    const scores = [
      ['Overall', data.scorecard.overall_score],
      ['Citation Accuracy', data.scorecard.citation_accuracy],
      ['Insight Depth', data.scorecard.insight_depth],
      ['Model Balance', data.scorecard.model_balance],
      ['Reasoning Quality', data.scorecard.reasoning_quality],
    ];
    for (const [label, value] of scores) {
      drawText(ctx, `${label}: ${value}/10`, 10);
    }
  }

  const pdfBytes = await doc.save();
  return Buffer.from(pdfBytes);
}
