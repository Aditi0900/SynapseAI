-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users view (mirrors auth.users for convenience)
CREATE OR REPLACE VIEW users AS
  SELECT id, email, created_at, raw_user_meta_data AS user_metadata
  FROM auth.users;

-- Profiles table
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_profiles_user_id ON profiles(user_id);

-- Teams table
CREATE TYPE collaboration_type AS ENUM ('SEQUENTIAL', 'DEBATE', 'HIERARCHICAL');

CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  research_domain TEXT NOT NULL,
  collaboration_type collaboration_type DEFAULT 'SEQUENTIAL',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_teams_user_id ON teams(user_id);

-- Knowledge bases table
CREATE TABLE knowledge_bases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_knowledge_bases_user_id ON knowledge_bases(user_id);
CREATE INDEX idx_knowledge_bases_team_id ON knowledge_bases(team_id);

-- Agents table
CREATE TABLE agents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  team_id UUID REFERENCES teams(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Researcher', 'Critic', 'Synthesizer', 'FactChecker', 'DomainExpert', 'Custom')),
  system_prompt TEXT NOT NULL,
  assigned_model TEXT NOT NULL,
  response_style TEXT NOT NULL DEFAULT 'detailed' CHECK (response_style IN ('concise', 'detailed', 'analytical', 'creative')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- NOTE: updated_at trigger for agents is defined further below

CREATE INDEX idx_agents_team_id ON agents(team_id);

-- Documents table
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  knowledge_base_id UUID REFERENCES knowledge_bases(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  storage_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_documents_kb_id ON documents(knowledge_base_id);
CREATE INDEX idx_documents_user_id ON documents(user_id);

-- Document chunks with vector embeddings
CREATE TABLE document_chunks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE NOT NULL,
  chunk_text TEXT NOT NULL,
  embedding_bge vector(384),
  embedding_minilm vector(384),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_document_chunks_document_id ON document_chunks(document_id);
CREATE INDEX idx_document_chunks_bge ON document_chunks USING ivfflat (embedding_bge vector_cosine_ops);
CREATE INDEX idx_document_chunks_minilm ON document_chunks USING ivfflat (embedding_minilm vector_cosine_ops);

-- Chat sessions
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  team_id UUID REFERENCES teams(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL DEFAULT 'New Chat',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_chat_sessions_team_id ON chat_sessions(team_id);
CREATE INDEX idx_chat_sessions_user_id ON chat_sessions(user_id);

-- Messages
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'agent')),
  content TEXT NOT NULL,
  citations JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_messages_session_id ON messages(session_id);

-- Agent traces
CREATE TABLE agent_traces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE NOT NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  agent_name TEXT,
  agent_role TEXT,
  model_used TEXT NOT NULL,
  reasoning_summary TEXT,
  retrieved_chunks JSONB DEFAULT '[]',
  execution_time_ms INTEGER,
  status TEXT DEFAULT 'completed',
  output TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_agent_traces_session_id ON agent_traces(session_id);

-- Research scores
CREATE TABLE research_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE NOT NULL,
  overall_score INTEGER CHECK (overall_score >= 1 AND overall_score <= 10),
  citation_accuracy INTEGER CHECK (citation_accuracy >= 1 AND citation_accuracy <= 10),
  insight_depth INTEGER CHECK (insight_depth >= 1 AND insight_depth <= 10),
  model_balance INTEGER CHECK (model_balance >= 1 AND model_balance <= 10),
  reasoning_quality INTEGER CHECK (reasoning_quality >= 1 AND reasoning_quality <= 10),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(session_id)
);

CREATE INDEX idx_research_scores_session_id ON research_scores(session_id);

-- Analytics events
CREATE TABLE analytics_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  event_type TEXT NOT NULL,
  event_data JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_analytics_events_user_id ON analytics_events(user_id);
CREATE INDEX idx_analytics_events_type ON analytics_events(event_type);
CREATE INDEX idx_analytics_events_created ON analytics_events(created_at);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_bases ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_traces ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can manage own profile" ON profiles
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own teams" ON teams
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own knowledge bases" ON knowledge_bases
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage team agents" ON agents
  FOR ALL USING (EXISTS (SELECT 1 FROM teams WHERE teams.id = agents.team_id AND teams.user_id = auth.uid()));

CREATE POLICY "Users can manage own documents" ON documents
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage document chunks" ON document_chunks
  FOR ALL USING (EXISTS (SELECT 1 FROM documents JOIN knowledge_bases ON documents.knowledge_base_id = knowledge_bases.id WHERE documents.id = document_chunks.document_id AND knowledge_bases.user_id = auth.uid()));

CREATE POLICY "Users can manage own chat sessions" ON chat_sessions
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage session messages" ON messages
  FOR ALL USING (EXISTS (SELECT 1 FROM chat_sessions WHERE chat_sessions.id = messages.session_id AND chat_sessions.user_id = auth.uid()));

CREATE POLICY "Users can view session traces" ON agent_traces
  FOR ALL USING (EXISTS (SELECT 1 FROM chat_sessions WHERE chat_sessions.id = agent_traces.session_id AND chat_sessions.user_id = auth.uid()));

CREATE POLICY "Users can view own scores" ON research_scores
  FOR ALL USING (EXISTS (SELECT 1 FROM chat_sessions WHERE chat_sessions.id = research_scores.session_id AND chat_sessions.user_id = auth.uid()));

CREATE POLICY "Users can view own analytics" ON analytics_events
  FOR ALL USING (auth.uid() = user_id);

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, name, avatar_url)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Update updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_teams_updated_at
  BEFORE UPDATE ON teams FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_agents_updated_at
  BEFORE UPDATE ON agents FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_knowledge_bases_updated_at
  BEFORE UPDATE ON knowledge_bases FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_chat_sessions_updated_at
  BEFORE UPDATE ON chat_sessions FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- match_documents RPC for vector similarity search
CREATE OR REPLACE FUNCTION match_documents(
  query_embedding vector(384),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 10,
  embedding_column text DEFAULT 'embedding_bge'
)
RETURNS TABLE (
  id uuid,
  chunk_text text,
  metadata jsonb,
  document_id uuid,
  similarity float
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY EXECUTE format(
    'SELECT
       dc.id,
       dc.chunk_text,
       dc.metadata,
       dc.document_id,
       1 - (dc.%I <=> $1) AS similarity
     FROM document_chunks dc
     WHERE dc.%I IS NOT NULL
       AND 1 - (dc.%I <=> $1) > $2
     ORDER BY dc.%I <=> $1
     LIMIT $3',
    embedding_column, embedding_column, embedding_column, embedding_column
  )
  USING query_embedding, match_threshold, match_count;
END;
$$;

-- Grant execute permission so the service_role RAG pipeline can call it
GRANT EXECUTE ON FUNCTION match_documents(vector(384), float, int, text) TO service_role, authenticated;

-- Create storage bucket for documents
INSERT INTO storage.buckets (id, name, public, avif_autodetection, file_size_limit, allowed_mime_types)
VALUES ('documents', 'documents', true, false, 26214400, ARRAY['application/pdf', 'image/png', 'image/jpeg', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to manage documents
CREATE POLICY "Users can upload documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND auth.role() = 'authenticated');

CREATE POLICY "Users can view documents" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents');

CREATE POLICY "Users can delete own documents" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);
