'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/layout/AuthProvider';
import Navbar from '@/components/layout/Navbar';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/lib/supabase';
import axios from 'axios';
import { Plus, Trash2, Users, ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';
import { toast } from '@/components/ui/use-toast';

const AGENT_ROLES = ['Researcher', 'Critic', 'Synthesizer', 'FactChecker', 'DomainExpert', 'Custom'];
const RESPONSE_STYLES = ['concise', 'detailed', 'analytical', 'creative'];
const DEFAULT_MODELS = {
  Researcher: 'phi3:mini',
  Critic: 'phi3:mini',
  Synthesizer: 'phi3:mini',
  FactChecker: 'phi3:mini',
  DomainExpert: 'phi3:mini',
  Custom: 'phi3:mini',
};
const DEFAULT_PROMPTS = {
  Researcher: 'You are a research specialist. Analyze the query thoroughly using ONLY the provided Context. If no Context is given, state that no relevant documents were found.',
  Critic: 'You are a critical reviewer. Evaluate responses against the provided Context for accuracy and completeness. If no Context is given, note that no source documents exist to verify against.',
  Synthesizer: 'You are a synthesis specialist. Combine multiple perspectives into a coherent final answer using the provided Context. If no Context is given, indicate that no documents were retrieved.',
  FactChecker: 'You are a fact-checker. Verify all claims strictly against the provided Context. Flag any statement not supported by Context. If no Context exists, state that verification is impossible.',
  DomainExpert: 'You are a domain expert. Base your analysis solely on the provided Context. If no Context is given, explain that no relevant documents were found.',
  Custom: 'You are a custom agent. Answer using the provided Context. If no Context is given, say you could not retrieve any relevant documents.',
};

export default function NewTeamPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [models, setModels] = useState([]);
  const [modelStatus, setModelStatus] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    research_domain: '',
    collaboration_type: 'SEQUENTIAL',
  });
  const [agents, setAgents] = useState([
    { name: '', role: 'Researcher', system_prompt: DEFAULT_PROMPTS.Researcher, assigned_model: DEFAULT_MODELS.Researcher, response_style: 'detailed' },
  ]);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    axios.get('/api/models').then(res => setModels(res.data.models || [])).catch(() => {});
    axios.get('/api/validate-models').then(res => {
      if (res.data.healthy) {
        const status = {};
        res.data.installed.forEach(m => { status[m] = 'installed'; });
        Object.values(DEFAULT_MODELS).forEach(m => {
          if (!status[m]) status[m] = 'missing';
        });
        setModelStatus(status);
      }
    }).catch(() => {});
  }, []);

  const addAgent = () => {
    setAgents([...agents, { name: '', role: 'Researcher', system_prompt: DEFAULT_PROMPTS.Researcher, assigned_model: DEFAULT_MODELS.Researcher, response_style: 'detailed' }]);
  };

  const removeAgent = (index) => {
    if (agents.length <= 1) return;
    setAgents(agents.filter((_, i) => i !== index));
  };

  const updateAgent = (index, field, value) => {
    const updated = [...agents];
    updated[index] = { ...updated[index], [field]: value };
    if (field === 'role') {
      updated[index].system_prompt = DEFAULT_PROMPTS[value] || '';
      updated[index].assigned_model = DEFAULT_MODELS[value] || DEFAULT_MODELS.Custom || 'phi3:mini';
    }
    setAgents(updated);
    if (field === 'assigned_model' && value) {
      axios.get(`/api/validate-models?models=${value}`).then(res => {
        if (res.data.healthy) {
          setModelStatus(prev => ({
            ...prev,
            [value]: res.data.missing.length === 0 ? 'installed' : 'missing',
          }));
        }
      }).catch(() => {});
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.research_domain) {
      toast({ title: 'Error', description: 'Please fill in all required fields', variant: 'destructive' });
      return;
    }

    // Validate all assigned models before saving
    const uniqueModels = [...new Set(agents.map(a => a.assigned_model))];
    try {
      const { data: validation } = await axios.get(`/api/validate-models?models=${uniqueModels.join(',')}`);
      if (validation.healthy && validation.missing.length > 0) {
        const msg = `Missing Models:\n${validation.missing.join('\n')}\n\nInstall with:\n${validation.missing.map(m => `ollama pull ${m}`).join('\n')}\n\nSave team anyway?`;
        if (!window.confirm(msg)) return;
      }
    } catch {
      // Ollama check failed — allow save to proceed
    }

    setSubmitting(true);
    try {
      const { data: team, error } = await supabase.from('teams').insert({
        user_id: user.id,
        name: form.name,
        research_domain: form.research_domain,
        collaboration_type: form.collaboration_type,
      }).select().single();
      if (error) throw error;

      const agentInserts = agents.map(a => ({
        team_id: team.id,
        name: a.name || `${a.role} Agent`,
        role: a.role,
        system_prompt: a.system_prompt,
        assigned_model: a.assigned_model,
        response_style: a.response_style,
      }));
      const { error: agentError } = await supabase.from('agents').insert(agentInserts);
      if (agentError) throw agentError;

      toast({ title: 'Success', description: 'Team created successfully' });
      router.push(`/teams/${team.id}`);
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) return null;

  return (
    <div>
      <Navbar />
      <main className="p-6 max-w-4xl mx-auto">
        <Link href="/teams" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="h-4 w-4" /> Back to Teams
        </Link>
        <h1 className="text-3xl font-bold mb-6">Create New Team</h1>

        <Card className="border-blue-200 bg-blue-50 dark:bg-blue-950 dark:border-blue-800 mb-6">
          <CardContent className="p-4 text-sm flex items-start gap-3">
            <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-blue-800 dark:text-blue-200">8GB RAM Optimized Defaults</p>
              <p className="text-blue-700 dark:text-blue-300 mt-1">
                All agents default to <strong>phi3:mini</strong> (~2.2GB), a single model that fits comfortably in 8GB RAM.
                You can assign different models per agent below — larger models like llama3.1:8b or gemma2:9b work well on 16GB+ machines.
              </p>
            </div>
          </CardContent>
        </Card>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Team Details</CardTitle>
              <CardDescription>Configure your agent team</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Team Name *</Label>
                <Input placeholder="e.g., Research Squad Alpha" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
              </div>
              <div className="space-y-2">
                <Label>Research Domain *</Label>
                <Input placeholder="e.g., Climate Science, Market Analysis" value={form.research_domain} onChange={e => setForm({...form, research_domain: e.target.value})} required />
              </div>
              <div className="space-y-2">
                <Label>Collaboration Type</Label>
                <Select value={form.collaboration_type} onValueChange={v => setForm({...form, collaboration_type: v})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SEQUENTIAL">Sequential (Chain)</SelectItem>
                    <SelectItem value="DEBATE">Debate (Challenge & Refine)</SelectItem>
                    <SelectItem value="HIERARCHICAL">Hierarchical (Coordinator)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Agents</CardTitle>
                <CardDescription>Configure team members and their models</CardDescription>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addAgent} className="gap-1">
                <Plus className="h-3 w-3" /> Add Agent
              </Button>
            </CardHeader>
            <CardContent className="space-y-6">
              {agents.map((agent, index) => (
                <div key={index} className="p-4 border rounded-lg space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium">Agent {index + 1}</h4>
                    {agents.length > 1 && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => removeAgent(index)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Name</Label>
                      <Input placeholder="Agent name" value={agent.name} onChange={e => updateAgent(index, 'name', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>Role</Label>
                      <Select value={agent.role} onValueChange={v => updateAgent(index, 'role', v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {AGENT_ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Model</Label>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <Select value={agent.assigned_model} onValueChange={v => updateAgent(index, 'assigned_model', v)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {models.length > 0 ? models.map(m => (
                                <SelectItem key={m.name} value={m.name}>{m.name}</SelectItem>
                              )) : Object.entries(DEFAULT_MODELS).filter(([k]) => k === agent.role).map(([k, v]) => (
                                <SelectItem key={v} value={v}>{v}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {modelStatus[agent.assigned_model] === 'installed' && (
                          <Badge variant="outline" className="text-green-600 border-green-300 bg-green-50 dark:bg-green-950 dark:text-green-300 dark:border-green-800 shrink-0">
                            Installed
                          </Badge>
                        )}
                        {modelStatus[agent.assigned_model] === 'missing' && (
                          <Badge variant="destructive" className="shrink-0">Missing</Badge>
                        )}
                      </div>
                      {modelStatus[agent.assigned_model] === 'missing' && (
                        <p className="text-xs text-destructive">
                          This model is not installed locally. Run: <code className="bg-muted px-1 rounded">ollama pull {agent.assigned_model}</code>
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>Response Style</Label>
                      <Select value={agent.response_style} onValueChange={v => updateAgent(index, 'response_style', v)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {RESPONSE_STYLES.map(s => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>System Prompt</Label>
                    <Textarea
                      placeholder="Agent instructions..."
                      value={agent.system_prompt}
                      onChange={e => updateAgent(index, 'system_prompt', e.target.value)}
                      className="min-h-[80px]"
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-4">
            <Link href="/teams"><Button type="button" variant="outline">Cancel</Button></Link>
            <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create Team'}</Button>
          </div>
        </form>
      </main>
    </div>
  );
}
