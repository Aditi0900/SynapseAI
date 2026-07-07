'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/layout/AuthProvider';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { MessageSquare, Users, BookOpen, BarChart3, ArrowRight } from 'lucide-react';

export default function Home() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user) router.push('/dashboard');
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse text-lg">Loading...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
        <div className="flex h-16 items-center justify-between px-6">
          <div className="flex items-center gap-2 font-semibold text-lg">
            <MessageSquare className="h-5 w-5" />
            Multi-Agent RAG
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login">
              <Button variant="ghost">Log in</Button>
            </Link>
            <Link href="/register">
              <Button>Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="py-24 px-6 text-center">
          <h1 className="text-5xl font-bold tracking-tight mb-6">
            Multi-Agent Multi-Model <span className="text-primary/80">RAG Platform</span>
          </h1>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            Collaborate with multiple AI agents powered by local LLMs. Upload documents, ask questions, and watch agents work together.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/register">
              <Button size="lg" className="gap-2">
                Get Started <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="lg">Log In</Button>
            </Link>
          </div>
        </section>

        <section className="py-16 px-6 border-t">
          <div className="max-w-5xl mx-auto grid md:grid-cols-3 gap-8">
            <div className="text-center p-6">
              <Users className="h-10 w-10 mx-auto mb-4 text-primary" />
              <h3 className="text-lg font-semibold mb-2">Agent Teams</h3>
              <p className="text-muted-foreground">Create teams of AI agents with different roles and models</p>
            </div>
            <div className="text-center p-6">
              <BookOpen className="h-10 w-10 mx-auto mb-4 text-primary" />
              <h3 className="text-lg font-semibold mb-2">Knowledge Base</h3>
              <p className="text-muted-foreground">Upload documents and build a searchable knowledge base</p>
            </div>
            <div className="text-center p-6">
              <BarChart3 className="h-10 w-10 mx-auto mb-4 text-primary" />
              <h3 className="text-lg font-semibold mb-2">Analytics</h3>
              <p className="text-muted-foreground">Track performance with detailed analytics and scorecards</p>
            </div>
          </div>
        </section>

        <section className="py-16 px-6 border-t text-center text-muted-foreground">
          <p>Powered by Ollama &middot; LangChain &middot; LangGraph &middot; Supabase</p>
        </section>
      </main>
    </div>
  );
}
