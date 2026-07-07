'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/layout/AuthProvider';
import Navbar from '@/components/layout/Navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/lib/supabase';
import { Plus, Users, ArrowRight, Trash2 } from 'lucide-react';

export default function TeamsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    async function loadTeams() {
      const { data, error } = await supabase
        .from('teams')
        .select('*, agents(*)')
        .order('created_at', { ascending: false });
      if (!error) setTeams(data || []);
      setLoading(false);
    }
    loadTeams();
  }, [user]);

  const handleDelete = async (id) => {
    if (!confirm('Delete this team?')) return;
    await supabase.from('teams').delete().eq('id', id);
    setTeams(teams.filter(t => t.id !== id));
  };

  const collaborationColors = {
    SEQUENTIAL: 'default',
    DEBATE: 'warning',
    HIERARCHICAL: 'secondary',
  };

  if (authLoading) return null;

  return (
    <div>
      <Navbar />
      <main className="p-6 max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Teams</h1>
          <Link href="/teams/new">
            <Button className="gap-2"><Plus className="h-4 w-4" /> New Team</Button>
          </Link>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1,2,3].map(i => <Skeleton key={i} className="h-24" />)}
          </div>
        ) : teams.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg mb-4">No teams yet</p>
              <Link href="/teams/new">
                <Button className="gap-2"><Plus className="h-4 w-4" /> Create Your First Team</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {teams.map(team => (
              <Card key={team.id}>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <h3 className="text-lg font-semibold">{team.name}</h3>
                        <Badge variant={collaborationColors[team.collaboration_type] || 'default'}>
                          {team.collaboration_type}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{team.research_domain}</p>
                      <p className="text-sm text-muted-foreground">
                        {team.agents?.length || 0} agent{(team.agents?.length || 0) !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link href={`/teams/${team.id}`}>
                        <Button variant="ghost" size="icon"><ArrowRight className="h-4 w-4" /></Button>
                      </Link>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(team.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
