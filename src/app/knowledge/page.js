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
import { Upload, FileText, Image, Trash2, BookOpen, Download, RefreshCw } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

const statusColors = {
  pending: 'warning',
  processing: 'default',
  processed: 'success',
  failed: 'destructive',
};

export default function KnowledgePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [kbs, setKbs] = useState([]);
  const [selectedKb, setSelectedKb] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    supabase.from('knowledge_bases').select('*').order('created_at', { ascending: false })
      .then(({ data }) => {
        setKbs(data || []);
        if (data?.length > 0) setSelectedKb(data[0]);
        setLoading(false);
      });
  }, [user]);

  useEffect(() => {
    if (!selectedKb) { setDocuments([]); return; }
    supabase.from('documents').select('*').eq('knowledge_base_id', selectedKb.id).order('created_at', { ascending: false })
      .then(({ data }) => setDocuments(data || []));
  }, [selectedKb]);

  // Poll every 4s to pick up status changes (pending → processing → processed/failed)
  useEffect(() => {
    if (!selectedKb) return;
    const hasPending = documents.some(d => d?.status === 'pending' || d?.status === 'processing');
    if (!hasPending) return;
    const timer = setTimeout(() => {
      supabase.from('documents').select('*').eq('knowledge_base_id', selectedKb.id).order('created_at', { ascending: false })
        .then(({ data }) => { if (data) setDocuments(data); });
    }, 4000);
    return () => clearTimeout(timer);
  }, [selectedKb, documents]);

  const handleFileUpload = async (file) => {
    const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain'];
    if (!allowedTypes.includes(file.type)) {
      toast({ title: 'Error', description: 'File type not supported. Allowed: PDF, PNG, JPG, TXT', variant: 'destructive' });
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast({ title: 'Error', description: 'File size exceeds 25MB limit', variant: 'destructive' });
      return;
    }

    setUploading(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `${user.id}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('documents')
        .getPublicUrl(filePath);

      let targetKbId = selectedKb?.id;
      if (!targetKbId) {
        const { data: kb, error: kbError } = await supabase.from('knowledge_bases').insert({
          user_id: user.id,
          name: 'Default Knowledge Base',
        }).select().single();
        if (kbError) throw kbError;
        targetKbId = kb.id;
        setKbs(prev => [kb, ...prev]);
        setSelectedKb(kb);
      }

      const { data: doc, error: docError } = await supabase.from('documents').insert({
        knowledge_base_id: targetKbId,
        user_id: user.id,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        storage_path: filePath,
        status: 'pending',
      }).select().single();
      if (docError) throw docError;
      if (!doc) throw new Error('Document was created but no data returned');

      setDocuments(prev => [doc, ...prev]);
      toast({ title: 'Uploaded', description: 'File uploaded. Processing in background...' });

      // Fire-and-forget — don't await ingest, it can take time
      fetch('/api/rag/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: doc.id }),
      }).then(async () => {
        // Poll once after a short delay to update status
        const { data: updated } = await supabase.from('documents').select('*').eq('id', doc.id).maybeSingle();
        if (updated) setDocuments(prev => prev.map(d => d?.id === updated.id ? updated : d));
      }).catch(() => {});
    } catch (err) {
      console.error('Upload error:', err);
      toast({ title: 'Upload failed', description: err.message, variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    try {
      const { data, error } = await supabase.storage
        .from('documents')
        .download(doc.storage_path);
      if (error) throw error;
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      const { data: { publicUrl } } = supabase.storage
        .from('documents')
        .getPublicUrl(doc.storage_path);
      window.open(publicUrl, '_blank');
    }
  };

  const handleRetry = async (doc) => {
    try {
      const { error } = await supabase
        .from('documents')
        .update({ status: 'pending' })
        .eq('id', doc.id);
      if (error) throw error;
      setDocuments(prev => prev.map(d => d.id === doc.id ? { ...d, status: 'pending' } : d));
      fetch('/api/rag/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: doc.id }),
      }).catch(() => {});
      toast({ title: 'Retrying', description: 'Reprocessing document...' });
    } catch (err) {
      toast({ title: 'Retry failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleDelete = async (doc) => {
    if (!confirm('Delete this document?')) return;
    await supabase.from('documents').delete().eq('id', doc.id);
    await supabase.from('document_chunks').delete().eq('document_id', doc.id);
    setDocuments(documents.filter(d => d.id !== doc.id));
    toast({ title: 'Deleted', description: 'Document removed' });
  };

  if (authLoading) return null;

  return (
    <div>
      <Navbar />
      <main className="p-6 max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Knowledge Base</h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Upload Documents</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handleFileUpload(f); }}
              className="border-2 border-dashed rounded-lg p-12 text-center hover:bg-accent/50 transition-colors cursor-pointer"
              onClick={() => document.getElementById('file-input').click()}
            >
              <Upload className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
              <p className="text-lg font-medium mb-2">Drop files here or click to upload</p>
              <p className="text-sm text-muted-foreground">PDF, PNG, JPG, TXT (max 25MB)</p>
              <input
                id="file-input"
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={(e) => { const f = e.target.files[0]; if (f) handleFileUpload(f); e.target.value = ''; }}
              />
            </div>
            {uploading && <p className="text-sm text-center mt-2 text-muted-foreground animate-pulse">Uploading...</p>}
          </CardContent>
        </Card>

        {kbs.length > 0 && (
          <div className="flex gap-2 mb-4 flex-wrap">
            {kbs.map(kb => (
              <Button
                key={kb.id}
                variant={selectedKb?.id === kb.id ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedKb(kb)}
              >
                <BookOpen className="h-3 w-3 mr-1" /> {kb.name}
              </Button>
            ))}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Documents {selectedKb ? `- ${selectedKb.name}` : ''}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[1,2,3].map(i => <Skeleton key={i} className="h-16" />)}
              </div>
            ) : documents.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground">No documents uploaded yet</p>
            ) : (
              <div className="space-y-3">
                {documents.filter(Boolean).map(doc => (
                  <div key={doc.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex items-center gap-3">
                      {doc.file_type === 'text/plain' ? <FileText className="h-8 w-8 text-blue-500" /> : <Image className="h-8 w-8 text-green-500" />}
                      <div>
                        <p className="font-medium">{doc.file_name}</p>
                        <p className="text-xs text-muted-foreground">{formatBytes(doc.file_size)} &middot; {new Date(doc.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusColors[doc.status] || 'default'}>{doc.status}</Badge>
                      {(doc.status === 'processing' || doc.status === 'failed') && (
                        <Button variant="ghost" size="icon" onClick={() => handleRetry(doc)} title="Retry processing">
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => handleDownload(doc)}>
                        <Download className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(doc)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
