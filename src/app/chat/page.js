'use client';

import { Suspense, useEffect, useState, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/layout/AuthProvider';
import Navbar from '@/components/layout/Navbar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { supabase } from '@/lib/supabase';
import {
  Send, MessageSquare, Plus, Trash2, Users, RefreshCw, Pencil,
  ChevronDown, ChevronRight, Bot, User, Loader2, Clock,
  CheckCircle, XCircle, FileText, BookOpen, ImageUp,
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer,
} from 'recharts';

export default function ChatPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    }>
      <ChatContent />
    </Suspense>
  );
}

function StatusBar({ sending, selectedTeam, currentSession, agentStatuses }) {
  const runningAgents = agentStatuses.filter(a => a.status === 'running');
  const waitingAgents = agentStatuses.filter(a => a.status === 'waiting');

  return (
    <div className="border-b bg-muted/40 px-4 py-1.5 flex items-center gap-3 text-xs text-muted-foreground">
      <div className="flex items-center gap-1.5">
        <div className={`w-2 h-2 rounded-full ${selectedTeam ? 'bg-green-500' : 'bg-gray-400'}`} />
        <span>{selectedTeam ? selectedTeam.name : 'No team selected'}</span>
      </div>
      {currentSession && (
        <>
          <span className="text-muted-foreground/50">|</span>
          <span className="truncate max-w-[200px]">{currentSession.title}</span>
        </>
      )}
      {sending && (
        <>
          <span className="text-muted-foreground/50">|</span>
          <div className="flex items-center gap-1.5">
            <Loader2 className="h-3 w-3 animate-spin" />
            {runningAgents.length > 0 ? (
              <span>
                Running: {runningAgents.map(a => a.name).join(', ')}
                {waitingAgents.length > 0 && ` · Waiting: ${waitingAgents.map(a => a.name).join(', ')}`}
              </span>
            ) : (
              <span>Processing…</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
        <Bot className="h-4 w-4" />
      </div>
      <div className="bg-muted rounded-lg px-4 py-3 flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:0ms]" />
        <span className="w-2 h-2 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
        <span className="w-2 h-2 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
      </div>
    </div>
  );
}

function ScorecardRadar({ scorecard }) {
  if (!scorecard) return null;
  const data = [
    { metric: 'Overall', value: scorecard.overall_score || 0 },
    { metric: 'Citation', value: scorecard.citation_accuracy || 0 },
    { metric: 'Insight', value: scorecard.insight_depth || 0 },
    { metric: 'Model', value: scorecard.model_balance || 0 },
    { metric: 'Reasoning', value: scorecard.reasoning_quality || 0 },
  ];
  return (
    <ResponsiveContainer width="100%" height={180}>
      <RadarChart data={data} margin={{ top: 4, right: 20, bottom: 4, left: 20 }}>
        <PolarGrid />
        <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10 }} />
        <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
        <Radar dataKey="value" stroke="#18181b" fill="#18181b" fillOpacity={0.25} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

function ChatContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const teamIdParam = searchParams.get('team_id');
  const sessionIdParam = searchParams.get('session_id');
  const { user, loading: authLoading } = useAuth();

  const [teams, setTeams] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [traces, setTraces] = useState([]);
  const [scorecard, setScorecard] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [agentStatuses, setAgentStatuses] = useState([]);
  const [sidebarTab, setSidebarTab] = useState('sessions'); // 'sessions' | 'documents'
  const [showTrace, setShowTrace] = useState(true);
  const [renamingId, setRenamingId] = useState(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [teamAgents, setTeamAgents] = useState([]);
  const [expandedCitations, setExpandedCitations] = useState({});
  const [attachedImages, setAttachedImages] = useState([]);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, sending]);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    supabase.from('teams').select('*').order('created_at', { ascending: false })
      .then(({ data }) => {
        setTeams(data || []);
        if (teamIdParam) {
          const t = data?.find(d => d.id === teamIdParam);
          if (t) setSelectedTeam(t);
        }
        if (sessionIdParam) {
          supabase.from('chat_sessions').select('*').eq('id', sessionIdParam).maybeSingle()
            .then(({ data: sd }) => { if (sd) setCurrentSession(sd); });
        }
        setLoading(false);
      });
  }, [user, teamIdParam, sessionIdParam]);

  useEffect(() => {
    if (!selectedTeam) { setSessions([]); setDocuments([]); setTeamAgents([]); return; }
    supabase
      .from('agents')
      .select('*')
      .eq('team_id', selectedTeam.id)
      .then(({ data }) => setTeamAgents(data || []));
  }, [selectedTeam, user]);

  useEffect(() => {
    if (!selectedTeam) { setSessions([]); setDocuments([]); return; }
    supabase
      .from('chat_sessions')
      .select('*')
      .eq('team_id', selectedTeam.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setSessions(data || []));

    // Load documents for this team's knowledge bases
    supabase
      .from('knowledge_bases')
      .select('id')
      .eq('team_id', selectedTeam.id)
      .then(({ data: kbs }) => {
        if (!kbs || kbs.length === 0) {
          // Fall back to user-owned KBs
          supabase
            .from('knowledge_bases')
            .select('id')
            .eq('user_id', user.id)
            .then(({ data: userKbs }) => {
              if (!userKbs || userKbs.length === 0) { setDocuments([]); return; }
              const kbIds = userKbs.map(k => k.id);
              supabase
                .from('documents')
                .select('*')
                .in('knowledge_base_id', kbIds)
                .order('created_at', { ascending: false })
                .limit(50)
                .then(({ data: docs }) => setDocuments(docs || []));
            });
          return;
        }
        const kbIds = kbs.map(k => k.id);
        supabase
          .from('documents')
          .select('*')
          .in('knowledge_base_id', kbIds)
          .order('created_at', { ascending: false })
          .limit(50)
          .then(({ data: docs }) => setDocuments(docs || []));
      });
  }, [selectedTeam, user]);

  useEffect(() => {
    if (!currentSession) { setMessages([]); setTraces([]); setScorecard(null); return; }
    supabase.from('messages').select('*').eq('session_id', currentSession.id).order('created_at', { ascending: true })
      .then(({ data }) => setMessages(data || []));
    supabase.from('agent_traces').select('*').eq('session_id', currentSession.id).order('created_at', { ascending: true })
      .then(({ data }) => setTraces(data || []));
    supabase.from('research_scores').select('*').eq('session_id', currentSession.id).maybeSingle()
      .then(({ data }) => setScorecard(data || null));
  }, [currentSession]);

  const createSession = async () => {
    if (!selectedTeam) { toast({ title: 'Error', description: 'Please select a team', variant: 'destructive' }); return; }
    const { data, error } = await supabase.from('chat_sessions').insert({
      team_id: selectedTeam.id,
      user_id: user.id,
      title: 'New Chat',
    }).select().single();
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setSessions([data, ...sessions]);
    setCurrentSession(data);
    setMessages([]);
    setTraces([]);
    setScorecard(null);
  };

  const deleteSession = async (id) => {
    if (!confirm('Delete this chat session?')) return;
    await supabase.from('chat_sessions').delete().eq('id', id);
    setSessions(sessions.filter(s => s.id !== id));
    if (currentSession?.id === id) { setCurrentSession(null); setMessages([]); setTraces([]); setScorecard(null); }
  };

  const startRename = (session) => { setRenamingId(session.id); setRenameTitle(session.title); };

  const confirmRename = async () => {
    if (!renameTitle.trim() || !renamingId) return;
    await supabase.from('chat_sessions').update({ title: renameTitle.trim() }).eq('id', renamingId);
    setSessions(prev => prev.map(s => s.id === renamingId ? { ...s, title: renameTitle.trim() } : s));
    if (currentSession?.id === renamingId) setCurrentSession(prev => ({ ...prev, title: renameTitle.trim() }));
    setRenamingId(null);
  };

  const toggleCitations = (msgId) => setExpandedCitations(prev => ({ ...prev, [msgId]: !prev[msgId] }));

  const sendMessageWithContent = useCallback(async (content, images = []) => {
    if ((!content || !content.trim()) && images.length === 0) return;
    if (!currentSession || !selectedTeam) return;
    setSending(true);
    setAgentStatuses([]);
    setTraces([]);

    const userMsg = {
      id: `user-${Date.now()}`,
      session_id: currentSession.id,
      role: 'user',
      content: images.length > 0 ? `${content.trim() || 'Describe this image'}` : content.trim(),
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');

    try {
      const body = { message: userMsg.content, sessionId: currentSession.id, teamId: selectedTeam.id };
      if (images.length > 0) body.images = images;

      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      // Non-streaming vision response (images)
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        const assistantMsg = {
          id: `vision-${Date.now()}`,
          session_id: currentSession.id,
          role: 'assistant',
          content: data.answer || 'No response',
          citations: data.citations || [],
          created_at: new Date().toISOString(),
        };
        setMessages(prev => [...prev, assistantMsg]);
        setSending(false);
        setAttachedImages([]);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventCount = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          // CRITICAL: drain remaining buffer — the last event has no trailing \n
          if (buffer.trim()) {
            try {
              const event = JSON.parse(buffer);
              eventCount++;
              console.log('[Chat] Final buffered event:', event.type, event.type === 'result' ? `answer length: ${event.answer?.length}` : '');
              // Re-use the same switch by pushing it through the line processor
              buffer = '';
              // Process the final event inline
              if (event.type === 'result') {
                const citations = event.citations || [];
                const assistantMsg = {
                  id: `stream-${Date.now()}-a`,
                  session_id: currentSession.id,
                  role: 'assistant',
                  content: event.answer || 'No response generated',
                  citations,
                  created_at: new Date().toISOString(),
                };
                setMessages(prev => {
                  const alreadyExists = prev.some(m => m.role === 'assistant' && m.content === assistantMsg.content);
                  return alreadyExists ? prev : [...prev, assistantMsg];
                });
                if (event.traces?.length > 0) setTraces(event.traces);
                if (event.scorecard) {
                  setScorecard(event.scorecard);
                  const title = content.substring(0, 50) + (content.length > 50 ? '...' : '');
                  setSessions(prev => prev.map(s =>
                    s.id === currentSession.id && s.title === 'New Chat' ? { ...s, title } : s
                  ));
                  setCurrentSession(prev =>
                    prev?.title === 'New Chat' ? { ...prev, title } : prev
                  );
                }
                setAgentStatuses(prev => prev.map(a => ({ ...a, status: 'completed' })));
              } else if (event.type === 'error') {
                throw new Error(event.message);
              }
            } catch (e) {
              if (e.message && !e.message.includes('JSON')) throw e;
              console.warn('[Chat] Could not parse final buffer:', buffer.substring(0, 100));
            }
          }
          console.log('[Chat] Stream done, total events processed:', eventCount);
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.trim()) continue;
          let event;
          try {
            event = JSON.parse(line);
          } catch (e) {
            console.warn('Stream parse error:', e.message, 'line:', line.substring(0, 100));
            continue;
          }
          eventCount++;
          if (eventCount <= 10 || event.type === 'result' || event.type === 'error') {
            console.log('[Chat] Event', event.type, event.type === 'agent_status' ? event.agent?.name : '', event.type === 'result' ? `answer length: ${event.answer?.length}` : '');
          }
          switch (event.type) {
            case 'agent_status':
              setAgentStatuses(prev => {
                const existing = prev.find(a => a.id === event.agent.id);
                if (existing) return prev.map(a => a.id === event.agent.id ? { ...a, status: event.status } : a);
                return [...prev, { ...event.agent, status: event.status }];
              });
              if (event.status === 'waiting') {
                setTraces(prev => {
                  const exists = prev.find(t => t.id === `wait-${event.agent.id}`);
                  if (exists) return prev;
                  return [...prev, {
                    id: `wait-${event.agent.id}`,
                    agent_name: event.agent.name,
                    agent_role: event.agent.role,
                    model_used: event.agent.model,
                    status: 'waiting',
                    reasoning_summary: '',
                    execution_time_ms: null,
                  }];
                });
              }
              break;
            case 'agent_start':
              setAgentStatuses(prev => {
                const exists = prev.find(a => a.id === event.agent.id);
                if (exists) return prev.map(a => a.id === event.agent.id ? { ...a, status: 'running' } : a);
                return [...prev, { id: event.agent.id, name: event.agent.name, role: event.agent.role, model: event.agent.model, status: 'running' }];
              });
              setTraces(prev => {
                const existing = prev.find(t => t.id === `wait-${event.agent.id}`);
                if (existing) return prev.map(t => t.id === `wait-${event.agent.id}` ? { ...t, status: 'running' } : t);
                return [...prev, {
                  id: `live-${event.agent.id}-${Date.now()}`,
                  agent_name: event.agent.name,
                  agent_role: event.agent.role,
                  model_used: event.agent.model,
                  status: 'running',
                  reasoning_summary: '',
                  execution_time_ms: null,
                }];
              });
              break;
            case 'agent_done': {
              console.log('[Chat] agent_done:', event.agent_name, 'summary length:', event.summary?.length);
              setAgentStatuses(prev => prev.map(a =>
                a.name === (event.agent_name || '').split(' (')[0] ? { ...a, status: 'completed' } : a
              ));
              setTraces(prev => {
                const existing = prev.find(t => t.agent_name === event.agent_name);
                if (existing) {
                  return prev.map(t =>
                    t.agent_name === event.agent_name
                      ? { ...t, status: 'completed', reasoning_summary: event.summary || '', execution_time_ms: event.execution_time_ms }
                      : t
                  );
                }
                return [...prev, {
                  id: `done-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  agent_name: event.agent_name,
                  agent_role: event.agent_name?.includes('(') ? event.agent_name.split('(')[1].split(')')[0] : '',
                  model_used: '',
                  status: 'completed',
                  reasoning_summary: event.summary || '',
                  execution_time_ms: event.execution_time_ms,
                }];
              });
              break;
            }
            case 'result': {
              const citations = event.citations || [];
              const answerText = (event.answer || '').trim() || 'No response generated';
              console.log('[Chat] RESULT event:', { answerLength: answerText.length, citationCount: citations.length, traceCount: event.traces?.length, scorecard: !!event.scorecard });
              const assistantMsg = {
                id: `stream-${Date.now()}-a`,
                session_id: currentSession.id,
                role: 'assistant',
                content: answerText,
                citations,
                created_at: new Date().toISOString(),
              };
              setMessages(prev => {
                const alreadyExists = prev.some(m => m.role === 'assistant' && m.content === answerText && m.citations?.length === citations.length);
                return alreadyExists ? prev : [...prev, assistantMsg];
              });
              if (event.traces?.length > 0) {
                console.log('[Chat] Setting', event.traces.length, 'traces from result event');
                setTraces(event.traces);
              }
              if (event.scorecard) {
                setScorecard(event.scorecard);
                const title = content.substring(0, 50) + (content.length > 50 ? '...' : '');
                setSessions(prev => prev.map(s =>
                  s.id === currentSession.id && s.title === 'New Chat' ? { ...s, title } : s
                ));
                setCurrentSession(prev =>
                  prev?.title === 'New Chat' ? { ...prev, title } : prev
                );
              }
              setAgentStatuses(prev => prev.map(a => ({ ...a, status: 'completed' })));
              break;
            }
            case 'ollama_unreachable':
            case 'validation_error': {
              const errorMsg = {
                id: `${event.type}-${Date.now()}`,
                session_id: currentSession.id,
                role: 'system',
                content: event.message,
                created_at: new Date().toISOString(),
              };
              setMessages(prev => [...prev, errorMsg]);
              setSending(false);
              setAgentStatuses([]);
              break;
            }
            case 'error':
              throw new Error(event.message);
            default:
              break;
          }
        }
      }
    } catch (err) {
      console.log('[Chat] Error:', err.message);
      toast({ title: 'Error', description: err.message || 'Failed to get response', variant: 'destructive' });
    } finally {
      console.log('[Chat] Finally block, setting sending=false');
      setSending(false);
      setAttachedImages([]);
    }
  }, [currentSession, selectedTeam, attachedImages]);

  const regenerateMessage = async () => {
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    if (!lastUserMsg) return;
    // Remove the last assistant message before regenerating
    setMessages(prev => {
      const lastAssistantIdx = prev.map(m => m.role).lastIndexOf('assistant');
      if (lastAssistantIdx === -1) return prev;
      return [...prev.slice(0, lastAssistantIdx), ...prev.slice(lastAssistantIdx + 1)];
    });
    sendMessageWithContent(lastUserMsg.content);
  };

  const sendMessage = async () => {
    const content = input.trim() || 'Describe this image';
    if (!currentSession || !selectedTeam) return;
    if (!content && attachedImages.length === 0) return;
    const images = [...attachedImages];
    setAttachedImages([]);
    setInput('');
    sendMessageWithContent(content, images);
  };

  // Derive live trace cards from agentStatuses during sending, fall back to DB traces after
  const liveTraces = sending && agentStatuses.length > 0
    ? agentStatuses.map(a => ({
        id: `live-${a.id}`,
        agent_name: a.name,
        agent_role: a.role,
        model_used: a.model,
        status: a.status,
        reasoning_summary: '',
        execution_time_ms: null,
      }))
    : null;

  const statusIcon = (status) => {
    if (status === 'completed') return <CheckCircle className="h-3 w-3 text-green-500" />;
    if (status === 'failed') return <XCircle className="h-3 w-3 text-red-500" />;
    if (status === 'running') return <Loader2 className="h-3 w-3 animate-spin text-blue-500" />;
    // waiting
    return <Clock className="h-3 w-3 text-muted-foreground" />;
  };

  return (
    <div className="h-screen flex flex-col">
      <Navbar />

      {/* Top Status Bar */}
      <StatusBar
        sending={sending}
        selectedTeam={selectedTeam}
        currentSession={currentSession}
        agentStatuses={agentStatuses}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <div className="w-72 border-r bg-card flex flex-col">
          <div className="p-3 space-y-2">
            <div className="flex gap-2">
              <select
                className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={selectedTeam?.id || ''}
                onChange={(e) => {
                  const t = teams.find(t => t.id === e.target.value);
                  setSelectedTeam(t || null);
                  setCurrentSession(null);
                }}
              >
                <option value="">Select Team</option>
                {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={createSession} title="New chat">
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {/* Sidebar tabs: Sessions / Documents */}
            <div className="flex rounded-md border overflow-hidden text-xs">
              <button
                className={`flex-1 py-1.5 flex items-center justify-center gap-1 transition-colors ${sidebarTab === 'sessions' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}
                onClick={() => setSidebarTab('sessions')}
              >
                <MessageSquare className="h-3 w-3" /> Sessions
              </button>
              <button
                className={`flex-1 py-1.5 flex items-center justify-center gap-1 transition-colors ${sidebarTab === 'documents' ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}
                onClick={() => setSidebarTab('documents')}
              >
                <BookOpen className="h-3 w-3" /> Documents
              </button>
            </div>
          </div>

          <Separator />

          <ScrollArea className="flex-1 p-2">
            {sidebarTab === 'sessions' ? (
              <div className="space-y-1">
                {sessions.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    {selectedTeam ? 'No sessions yet' : 'Select a team'}
                  </p>
                )}
                {sessions.map(s => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between p-2 rounded-md cursor-pointer text-sm hover:bg-accent group ${currentSession?.id === s.id ? 'bg-accent' : ''}`}
                    onClick={() => setCurrentSession(s)}
                  >
                    {renamingId === s.id ? (
                      <input
                        className="flex-1 text-sm bg-background border rounded px-1 py-0.5"
                        value={renameTitle}
                        onChange={(e) => setRenameTitle(e.target.value)}
                        onBlur={confirmRename}
                        onKeyDown={(e) => { if (e.key === 'Enter') confirmRename(); if (e.key === 'Escape') setRenamingId(null); }}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <>
                        <span className="truncate flex-1 mr-1">{s.title}</span>
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 shrink-0">
                          <button
                            onClick={(e) => { e.stopPropagation(); startRename(s); }}
                            className="p-0.5 hover:bg-muted rounded"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); deleteSession(s.id); }}
                            className="p-0.5 hover:bg-muted rounded text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1">
                {documents.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    {selectedTeam ? 'No documents in knowledge base' : 'Select a team'}
                  </p>
                )}
                {documents.map(doc => (
                  <div key={doc.id} className="flex items-center gap-2 p-2 rounded-md text-sm hover:bg-accent">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-xs font-medium">{doc.file_name}</p>
                      <p className="text-xs text-muted-foreground capitalize">{doc.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>

        {/* Main Chat */}
        <div className="flex-1 flex flex-col min-w-0">
          {currentSession ? (
            <>
              <ScrollArea className="flex-1 p-4">
                <div className="max-w-3xl mx-auto space-y-4">
                  {messages.map((m) => (
                    m.role === 'system' ? (
                      <div key={m.id} className="flex justify-center">
                        <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg p-4 max-w-lg w-full">
                          <p className="font-semibold text-red-800 dark:text-red-200 mb-1">
                            {m.content.includes('Cannot connect') ? 'Ollama Unreachable' : 'Model Validation Failed'}
                          </p>
                          <pre className="text-sm text-red-700 dark:text-red-300 whitespace-pre-wrap font-sans">{m.content}</pre>
                        </div>
                      </div>
                    ) : (
                    <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
                      <div className={`flex gap-3 max-w-[80%] ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                          {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                        </div>
                        <div className={`rounded-lg px-4 py-2 ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                          <p className="text-sm whitespace-pre-wrap">{m.content}</p>

                          {/* Citations */}
                          {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                            <div className="mt-2">
                              <button
                                onClick={() => toggleCitations(m.id)}
                                className="text-xs text-muted-foreground flex items-center gap-1 hover:text-foreground"
                              >
                                {expandedCitations[m.id]
                                  ? <ChevronDown className="h-3 w-3" />
                                  : <ChevronRight className="h-3 w-3" />}
                                {m.citations.length} citation{m.citations.length !== 1 ? 's' : ''}
                              </button>
                              {expandedCitations[m.id] && (
                                <div className="mt-1 space-y-1">
                                  {m.citations.map((cit, i) => (
                                    <div key={i} className="text-xs p-2 rounded bg-muted/50 flex justify-between gap-2">
                                      <span className="truncate">{cit.text?.substring(0, 100)}</span>
                                      <span className="text-muted-foreground shrink-0">
                                        {Math.round((cit.score || 0) * 100)}%
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Regenerate */}
                          {m.role === 'assistant' && !sending && (
                            <button
                              onClick={regenerateMessage}
                              className="text-xs text-muted-foreground hover:text-foreground mt-1 flex items-center gap-1"
                            >
                              <RefreshCw className="h-3 w-3" /> Regenerate
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    )
                  ))}

                  {/* Typing indicator */}
                  {sending && <TypingIndicator />}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>

              <div className="border-t p-4">
                <div className="max-w-3xl mx-auto">
                  {attachedImages.length > 0 && (
                    <div className="flex gap-2 mb-2 flex-wrap">
                      {attachedImages.map((img, i) => (
                        <div key={i} className="relative group">
                          <img src={img} alt={`Attached ${i + 1}`} className="h-16 w-16 object-cover rounded-lg border" />
                          <button
                            onClick={() => setAttachedImages(prev => prev.filter((_, j) => j !== i))}
                            className="absolute -top-1.5 -right-1.5 bg-destructive text-destructive-foreground rounded-full w-5 h-5 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      ref={fileInputRef}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setAttachedImages(prev => [...prev, reader.result]);
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending}
                      title="Attach image"
                    >
                      <ImageUp className="h-4 w-4" />
                    </Button>
                    <Input
                      placeholder="Ask your agents a question…"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                      disabled={sending}
                      className="flex-1"
                    />
                    <Button onClick={sendMessage} disabled={sending || (!input.trim() && attachedImages.length === 0)}>
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center">
                <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium">Select a session or start a new chat</p>
                <p className="text-sm mt-1 mb-4">
                  {selectedTeam ? `Team: ${selectedTeam.name}` : 'Select a team first'}
                </p>
                <Button onClick={createSession} disabled={!selectedTeam}>
                  <Plus className="h-4 w-4 mr-2" /> New Chat
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right Panel — Agent Traces + Scorecard */}
        <div className={`${showTrace ? 'w-80' : 'w-0'} border-l bg-card transition-all duration-200 overflow-hidden flex flex-col`}>
          <div className="p-3 border-b flex items-center justify-between shrink-0">
            <h3 className="font-semibold text-sm">Live Agent Trace</h3>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setShowTrace(!showTrace)}
              title="Toggle trace panel"
            >
              <ChevronRight className="h-3 w-3" />
            </Button>
          </div>

          <ScrollArea className="flex-1 p-3">
            {traces.length === 0 && !sending ? (
              teamAgents.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground font-medium px-1">Team Agents</p>
                  {teamAgents.map(agent => (
                    <Card key={agent.id}>
                      <CardContent className="p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium text-sm leading-tight">{agent.name}</p>
                            {agent.role && (
                              <p className="text-xs text-muted-foreground">{agent.role}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span className="w-2 h-2 rounded-full bg-muted-foreground/40" />
                            idle
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Model: <span className="font-mono">{agent.assigned_model}</span>
                        </p>
                        {agent.system_prompt && (
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-1 border-t pt-1">
                            {agent.system_prompt}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No traces yet. Send a message to see agents in action.
                </p>
              )
            ) : (
              <div className="space-y-3">
                {traces.map((trace, i) => (
                  <Card key={trace.id || i}>
                    <CardContent className="p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-sm leading-tight">{trace.agent_name || trace.model_used}</p>
                          {trace.agent_role && (
                            <p className="text-xs text-muted-foreground">{trace.agent_role}</p>
                          )}
                        </div>
                        {statusIcon(trace.status)}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Model: <span className="font-mono">{trace.model_used}</span>
                      </p>
                      {trace.execution_time_ms != null && trace.execution_time_ms > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Time: {(trace.execution_time_ms / 1000).toFixed(1)}s
                        </p>
                      )}
                      {trace.reasoning_summary && (
                        <p className="text-xs text-muted-foreground line-clamp-4 mt-1 border-t pt-1">
                          {trace.reasoning_summary}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* Scorecard with radar chart */}
            {scorecard && (
              <>
                <Separator className="my-3" />
                <h3 className="font-semibold text-sm mb-1">Research Scorecard</h3>
                <ScorecardRadar scorecard={scorecard} />
                <div className="space-y-1.5 mt-2 text-xs">
                  {[
                    ['Overall Quality', scorecard.overall_score],
                    ['Citation Accuracy', scorecard.citation_accuracy],
                    ['Insight Depth', scorecard.insight_depth],
                    ['Model Balance', scorecard.model_balance],
                    ['Reasoning Quality', scorecard.reasoning_quality],
                  ].map(([label, val]) => (
                    <div key={label} className="flex justify-between items-center">
                      <span className="text-muted-foreground">{label}</span>
                      <Badge variant="outline" className="font-mono">{val}/10</Badge>
                    </div>
                  ))}
                </div>
              </>
            )}
          </ScrollArea>
        </div>

        {/* Toggle trace panel when hidden */}
        {!showTrace && (
          <button
            className="border-l px-1 bg-card hover:bg-accent transition-colors flex items-center"
            onClick={() => setShowTrace(true)}
            title="Show trace panel"
          >
            <ChevronRight className="h-3 w-3 rotate-180" />
          </button>
        )}
      </div>
    </div>
  );
}
