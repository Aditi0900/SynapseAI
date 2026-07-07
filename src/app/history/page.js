'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/layout/AuthProvider';
import Navbar from '@/components/layout/Navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';
import { MessageSquare, Trash2, ExternalLink, Clock } from 'lucide-react';

export default function HistoryPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    async function loadHistory() {
      const { data, error } = await supabase
        .from('chat_sessions')
        .select('*, teams(name), research_scores(*)')
        .order('created_at', { ascending: false });
      if (!error) setSessions(data || []);
      setLoading(false);
    }
    loadHistory();
  }, [user]);

  const handleDelete = async (id) => {
    if (!confirm('Delete this session?')) return;
    await supabase.from('chat_sessions').delete().eq('id', id);
    setSessions(sessions.filter(s => s.id !== id));
  };

  if (authLoading) return null;

  return (
    <div>
      <Navbar />
      <main className="p-6 max-w-6xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold">Research History</h1>

        {loading ? (
          <div className="space-y-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-20" />)}
          </div>
        ) : sessions.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg">No research history yet</p>
              <Link href="/chat"><Button className="mt-4">Start a Chat</Button></Link>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {sessions.map(session => (
              <Card key={session.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold">{session.title}</h3>
                        {session.teams && <Badge variant="outline">{session.teams.name}</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {new Date(session.created_at).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
                        })}
                      </p>
                      {session.research_scores?.[0] && (
                        <p className="text-sm">
                          Score: <Badge variant="success">{session.research_scores[0].overall_score}/10</Badge>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Link href={`/chat?session_id=${session.id}&team_id=${session.team_id}`}>
                        <Button variant="ghost" size="icon"><ExternalLink className="h-4 w-4" /></Button>
                      </Link>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(session.id)}>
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
