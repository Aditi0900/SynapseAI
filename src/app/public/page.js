'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Brain, Users, Database, BarChart2, Shield, Zap,
  ArrowRight, CheckCircle,
} from 'lucide-react';

const features = [
  {
    icon: Brain,
    title: 'Multi-Agent Collaboration',
    description: 'Sequential, Debate, and Hierarchical workflows powered by LangGraph — watch agents reason together in real time.',
  },
  {
    icon: Database,
    title: 'Local RAG Pipeline',
    description: 'Upload PDFs, images, and text. Dual embeddings (BGE + MiniLM) with hybrid vector + keyword retrieval and RRF fusion.',
  },
  {
    icon: Users,
    title: 'Custom Agent Teams',
    description: 'Assign different Ollama models to each agent. Researcher, Critic, Synthesizer, Fact Checker, Domain Expert, or Custom.',
  },
  {
    icon: BarChart2,
    title: 'Analytics & Scorecards',
    description: 'Every answer gets a research scorecard — citation accuracy, insight depth, model balance, and reasoning quality.',
  },
  {
    icon: Shield,
    title: '100% Local & Private',
    description: 'All models run via Ollama on your machine. No OpenAI, no Anthropic, no paid APIs. Your data never leaves your environment.',
  },
  {
    icon: Zap,
    title: 'Streaming Responses',
    description: 'Live agent trace panel updates in real time as each agent works through your query.',
  },
];

const models = [
  { name: 'phi3:mini', role: 'Default (all roles)', tag: 'Default' },
  { name: 'llama3.1:8b', role: 'Researcher', tag: '' },
  { name: 'gemma2:9b', role: 'Critic', tag: '' },
  { name: 'mistral:7b', role: 'Synthesizer', tag: '' },
];

export default function PublicPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Brain className="h-6 w-6" />
            <span className="font-bold text-lg">Multi-Agent RAG</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Get Started <ArrowRight className="h-4 w-4 ml-1" /></Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-6 py-24 text-center">
        <Badge variant="outline" className="mb-4">Open Source · 100% Local · No Paid APIs</Badge>
        <h1 className="text-5xl font-bold tracking-tight mb-6">
          Multi-Agent Multi-Model<br />RAG Platform
        </h1>
        <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
          Build AI research teams with different local LLMs. Upload documents, ask questions,
          and watch your agents collaborate, debate, and synthesize answers — all running locally.
        </p>
        <div className="flex gap-4 justify-center">
          <Link href="/register">
            <Button size="lg">Start for free <ArrowRight className="h-4 w-4 ml-2" /></Button>
          </Link>
          <Link href="/login">
            <Button variant="outline" size="lg">Sign in</Button>
          </Link>
        </div>
      </section>

      {/* Models */}
      <section className="border-y bg-muted/30 py-12">
        <div className="max-w-4xl mx-auto px-6">
          <p className="text-center text-sm text-muted-foreground mb-6 font-medium uppercase tracking-wider">
            Powered by local Ollama models
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            {models.map(m => (
              <div key={m.name} className="flex items-center gap-3 bg-background rounded-lg border px-4 py-3">
                <div>
                  <p className="font-mono text-sm font-medium">{m.name}</p>
                  <p className="text-xs text-muted-foreground">{m.role}</p>
                </div>
                {m.tag && <Badge variant="secondary" className="text-xs">{m.tag}</Badge>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <h2 className="text-3xl font-bold text-center mb-12">Everything you need</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map(f => (
            <Card key={f.title}>
              <CardContent className="p-6">
                <f.icon className="h-8 w-8 mb-3 text-primary" />
                <h3 className="font-semibold mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Workflow modes */}
      <section className="border-t py-20 bg-muted/30">
        <div className="max-w-4xl mx-auto px-6">
          <h2 className="text-3xl font-bold text-center mb-4">Three collaboration modes</h2>
          <p className="text-center text-muted-foreground mb-10">
            Choose how your agents work together based on the complexity of your research.
          </p>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                name: 'Sequential',
                desc: 'Agents process the query in a chain — each building on the previous output.',
                steps: ['Agent 1 researches', 'Agent 2 critiques', 'Agent 3 synthesizes'],
              },
              {
                name: 'Debate',
                desc: 'Agents challenge each other to reach a more rigorous, balanced answer.',
                steps: ['Researcher answers', 'Critic challenges', 'Synthesizer resolves'],
              },
              {
                name: 'Hierarchical',
                desc: 'A coordinator delegates subtasks to specialist agents, then collects results.',
                steps: ['Coordinator plans', 'Delegates execute', 'Final synthesis'],
              },
            ].map(mode => (
              <Card key={mode.name}>
                <CardContent className="p-6">
                  <h3 className="font-semibold text-lg mb-2">{mode.name}</h3>
                  <p className="text-sm text-muted-foreground mb-4">{mode.desc}</p>
                  <ul className="space-y-1.5">
                    {mode.steps.map(step => (
                      <li key={step} className="flex items-center gap-2 text-sm">
                        <CheckCircle className="h-3.5 w-3.5 text-green-500 shrink-0" />
                        {step}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-2xl mx-auto px-6 py-24 text-center">
        <h2 className="text-3xl font-bold mb-4">Ready to build your research team?</h2>
        <p className="text-muted-foreground mb-8">
          Free, open source, and runs entirely on your machine. No API keys required.
        </p>
        <Link href="/register">
          <Button size="lg">Create your account <ArrowRight className="h-4 w-4 ml-2" /></Button>
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4" />
            <span>Multi-Agent Multi-Model RAG Platform</span>
          </div>
          <div className="flex gap-6">
            <Link href="/login" className="hover:text-foreground">Sign in</Link>
            <Link href="/register" className="hover:text-foreground">Register</Link>
            <Link href="/dashboard" className="hover:text-foreground">Dashboard</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
