'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/layout/AuthProvider';
import Navbar from '@/components/layout/Navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/lib/supabase';
import { Users, BookOpen, MessageSquare, Plus, ArrowRight } from 'lucide-react';

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentTeams, setRecentTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    async function loadData() {
      const { data: teams } = await supabase.from('teams').select('*').limit(3).order('created_at', { ascending: false });
      setRecentTeams(teams || []);

      const { count: teamCount } = await supabase.from('teams').select('*', { count: 'exact', head: true });
      const { count: docCount } = await supabase.from('documents').select('*', { count: 'exact', head: true });
      const { count: sessionCount } = await supabase.from('chat_sessions').select('*', { count: 'exact', head: true });

      setStats({
        teams: teamCount || 0,
        documents: docCount || 0,
        sessions: sessionCount || 0,
      });
      setLoading(false);
    }
    loadData();
  }, [user]);

  if (authLoading || loading) {
    return (
      <div>
        <Navbar />
        <div className="p-6 space-y-6">
          <Skeleton className="h-8 w-48" />
          <div className="grid gap-4 md:grid-cols-3">
            {[1,2,3].map(i => <Skeleton key={i} className="h-32" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Navbar />
      <main className="p-6 max-w-6xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <Link href="/teams/new">
            <Button className="gap-2"><Plus className="h-4 w-4" /> New Team</Button>
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Teams</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.teams}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Documents</CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.documents}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Chat Sessions</CardTitle>
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.sessions}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Recent Teams</CardTitle>
            <Link href="/teams">
              <Button variant="ghost" size="sm" className="gap-1">View All <ArrowRight className="h-3 w-3" /></Button>
            </Link>
          </CardHeader>
          <CardContent>
            {recentTeams.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No teams yet. Create your first team to get started.</p>
                <Link href="/teams/new">
                  <Button className="mt-4 gap-2"><Plus className="h-4 w-4" /> Create Team</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {recentTeams.map(team => (
                  <Link key={team.id} href={`/teams/${team.id}`} className="block">
                    <div className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent transition-colors">
                      <div>
                        <p className="font-medium">{team.name}</p>
                        <p className="text-sm text-muted-foreground">{team.research_domain} &middot; {team.collaboration_type}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Link href="/chat">
            <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
              <CardContent className="p-6 flex items-center gap-4">
                <MessageSquare className="h-8 w-8 text-primary" />
                <div>
                  <p className="font-semibold">Start a Chat</p>
                  <p className="text-sm text-muted-foreground">Query your knowledge base with multi-agent collaboration</p>
                </div>
              </CardContent>
            </Card>
          </Link>
          <Link href="/knowledge">
            <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
              <CardContent className="p-6 flex items-center gap-4">
                <BookOpen className="h-8 w-8 text-primary" />
                <div>
                  <p className="font-semibold">Upload Documents</p>
                  <p className="text-sm text-muted-foreground">Add PDFs, images, and text files to your knowledge base</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      </main>
    </div>
  );
}
