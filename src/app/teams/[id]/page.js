'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuth } from '@/components/layout/AuthProvider';
import Navbar from '@/components/layout/Navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';
import { ArrowLeft, MessageSquare, Trash2 } from 'lucide-react';

export default function TeamDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user, loading: authLoading } = useAuth();
  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user || !params.id) return;
    async function loadTeam() {
      const { data, error } = await supabase
        .from('teams')
        .select('*, agents(*)')
        .eq('id', params.id)
        .single();
      if (!error) setTeam(data);
      setLoading(false);
    }
    loadTeam();
  }, [user, params.id]);

  const handleDelete = async () => {
    if (!confirm('Delete this team and all its agents?')) return;
    await supabase.from('teams').delete().eq('id', params.id);
    router.push('/teams');
  };

  if (authLoading || loading) {
    return (
      <div>
        <Navbar />
        <div className="p-6 max-w-4xl mx-auto space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-48" />
        </div>
      </div>
    );
  }

  if (!team) {
    return (
      <div>
        <Navbar />
        <div className="p-6 text-center">
          <p>Team not found</p>
          <Link href="/teams"><Button variant="outline" className="mt-4">Back to Teams</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Navbar />
      <main className="p-6 max-w-4xl mx-auto space-y-6">
        <Link href="/teams" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to Teams
        </Link>

        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold">{team.name}</h1>
            <p className="text-muted-foreground mt-1">{team.research_domain}</p>
          </div>
          <div className="flex gap-2">
            <Badge variant={team.collaboration_type === 'SEQUENTIAL' ? 'default' : team.collaboration_type === 'DEBATE' ? 'warning' : 'secondary'}>
              {team.collaboration_type}
            </Badge>
            <Link href={`/chat?team_id=${team.id}`}>
              <Button size="sm" className="gap-2"><MessageSquare className="h-4 w-4" /> Chat</Button>
            </Link>
            <Button variant="ghost" size="icon" onClick={handleDelete}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </div>

        <Separator />

        <div>
          <h2 className="text-xl font-semibold mb-4">Agents ({team.agents?.length || 0})</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {team.agents?.map(agent => (
              <Card key={agent.id}>
                <CardContent className="p-6 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">{agent.name}</h3>
                      <Badge variant="outline">{agent.role}</Badge>
                    </div>
                  </div>
                  <div className="text-sm space-y-1">
                    <p><span className="text-muted-foreground">Model:</span> {agent.assigned_model}</p>
                    <p><span className="text-muted-foreground">Style:</span> {agent.response_style}</p>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2">{agent.system_prompt}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
