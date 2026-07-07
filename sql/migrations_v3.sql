-- ============================================================
-- Migration v3 — explicit INSERT policies with WITH CHECK
-- Fixes "permission denied for table" on knowledge_bases and related tables
-- Run in Supabase SQL editor if existing policies fail INSERT
-- ============================================================

-- Fix knowledge_bases: drop FOR ALL, create per-operation policies
DROP POLICY IF EXISTS "Users can manage own knowledge bases" ON knowledge_bases;
DROP POLICY IF EXISTS "Users can view own knowledge bases" ON knowledge_bases;
DROP POLICY IF EXISTS "Users can create knowledge bases" ON knowledge_bases;
DROP POLICY IF EXISTS "Users can update own knowledge bases" ON knowledge_bases;
DROP POLICY IF EXISTS "Users can delete own knowledge bases" ON knowledge_bases;

CREATE POLICY "Users can view own knowledge bases" ON knowledge_bases
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create knowledge bases" ON knowledge_bases
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own knowledge bases" ON knowledge_bases
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own knowledge bases" ON knowledge_bases
  FOR DELETE USING (auth.uid() = user_id);

-- Fix documents: drop FOR ALL, create per-operation policies
DROP POLICY IF EXISTS "Users can manage own documents" ON documents;
DROP POLICY IF EXISTS "Users can view own documents" ON documents;
DROP POLICY IF EXISTS "Users can create documents" ON documents;
DROP POLICY IF EXISTS "Users can update own documents" ON documents;
DROP POLICY IF EXISTS "Users can delete own documents" ON documents;

CREATE POLICY "Users can view own documents" ON documents
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create documents" ON documents
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own documents" ON documents
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own documents" ON documents
  FOR DELETE USING (auth.uid() = user_id);

-- Fix document_chunks: drop old, recreate per-operation
DROP POLICY IF EXISTS "Users can manage document chunks" ON document_chunks;
DROP POLICY IF EXISTS "Users can view document chunks" ON document_chunks;
DROP POLICY IF EXISTS "Users can insert document chunks" ON document_chunks;
DROP POLICY IF EXISTS "Users can delete document chunks" ON document_chunks;

CREATE POLICY "Users can view document chunks" ON document_chunks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM documents
      JOIN knowledge_bases ON documents.knowledge_base_id = knowledge_bases.id
      WHERE documents.id = document_chunks.document_id
      AND knowledge_bases.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert document chunks" ON document_chunks
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM documents
      JOIN knowledge_bases ON documents.knowledge_base_id = knowledge_bases.id
      WHERE documents.id = document_chunks.document_id
      AND knowledge_bases.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete document chunks" ON document_chunks
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM documents
      JOIN knowledge_bases ON documents.knowledge_base_id = knowledge_bases.id
      WHERE documents.id = document_chunks.document_id
      AND knowledge_bases.user_id = auth.uid()
    )
  );

-- Fix storage policies: allow authenticated users full access to own folder
DROP POLICY IF EXISTS "Users can upload documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can view documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can view documents in own folder" ON storage.objects;

CREATE POLICY "Users can upload own documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can view documents in own folder" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can delete own documents" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Grant base table privileges to authenticated (required for RLS to work)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT USAGE ON SCHEMA storage TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_bases TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON document_chunks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON agents TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON chat_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON agent_traces TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON research_scores TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON analytics_events TO authenticated;

-- Grant sequence usage if any serial columns exist
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Grant service_role privileges for RAG pipeline (runs inside ReadableStream callbacks
-- where cookie-based auth is unavailable; service_role bypasses RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_bases TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON document_chunks TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON teams TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON agents TO service_role;
