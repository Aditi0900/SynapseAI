See [AGENTS.md](./AGENTS.md) for agent rules.

# Multi-Agent Multi-Model RAG Platform

A browser-based platform where users register accounts, create agent teams, assign different local LLMs to agents, upload documents, query documents, and watch agents collaborate with live traces, scorecards, and analytics.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Frontend                          │
│  Next.js (App Router) + React + Tailwind CSS        │
│  shadcn/ui Components + Recharts + Zustand          │
├─────────────────────────────────────────────────────┤
│                   API Routes                         │
│  /api/auth  /api/teams  /api/agents  /api/chat      │
│  /api/rag   /api/analytics  /api/export  /api/...   │
├─────────────────────────────────────────────────────┤
│                   Engine Layer                       │
│  LangGraph Workflows  │  RAG Pipeline               │
│  Sequential / Debate  │  Embeddings (BGE+MiniLM)    │
│  Hierarchical         │  Vector + Keyword Search    │
│                       │  Reciprocal Rank Fusion     │
├─────────────────────────────────────────────────────┤
│                   Ollama                             │
│  phi3:mini  llama3.1:8b  gemma2:9b  mistral:7b     │
├─────────────────────────────────────────────────────┤
│                   Supabase PostgreSQL                │
│  pgvector  │  Auth  │  Storage  │  RLS              │
└─────────────────────────────────────────────────────┘
```

## Database Schema

![Database Schema Diagram](/database-diagram.svg)

11 tables with pgvector indexes, Row Level Security, and automatic profile creation on signup.

## Quick Start (Local)

### Prerequisites

- Node.js 18+
- Python 3.9+ (for document processing via unstructured, pdfplumber, pymupdf)
- Ollama (for local LLMs)
- Supabase account (free tier)

### 1. Clone and Install

```bash
git clone <repo-url>
cd multi-agent-rag
npm install --legacy-peer-deps
python3 -m venv python/venv
python/venv/bin/pip install -r python/requirements.txt
```

### 2. Environment Setup

```bash
cp .env.example .env.local
```

Edit `.env.local` with your Supabase credentials:
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### 3. Database Setup

Run `sql/migrations.sql`, then `sql/migrations_v2.sql`, then `sql/migrations_v3.sql` in your Supabase SQL editor.

### 4. Install Ollama Models

```bash
ollama pull phi3:mini
ollama pull llama3.1:8b
ollama pull gemma2:9b
ollama pull mistral:7b
ollama pull bge-small-en-v1.5
ollama pull all-MiniLM-L6-v2
```

### 5. Start Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Docker Setup

```bash
docker compose up
```

This starts:
- The Next.js app on port 3000
- Ollama with model auto-installation

## Ollama Setup

### Installation

```bash
# macOS
brew install ollama

# Linux
curl -fsSL https://ollama.ai/install.sh | sh
```

### Required Models

| Model | Size | Purpose |
|-------|------|---------|
| phi3:mini | 2.2GB | Default (all roles, 8GB optimized) |
| llama3.1:8b | 4.7GB | Optional upgrade |
| gemma2:9b | 5.5GB | Optional upgrade |
| mistral:7b | 4.1GB | Optional upgrade |
| bge-small-en-v1.5 | 133MB | Embeddings |
| all-MiniLM-L6-v2 | 80MB | Embeddings (fallback) |

> All agent roles default to `phi3:mini` for 8GB RAM compatibility.
> You can assign different models per agent during team creation.

### Health Check

```bash
curl http://localhost:11434/api/tags
```

## Application Modules

### Authentication
- Email/password registration and login
- Profile management
- Supabase Auth with RLS

### Dashboard
- Overview stats (teams, documents, sessions)
- Recent teams quick access
- Quick actions for chat and uploads

### Agent Teams
- Create teams with custom agents
- Assign different LLMs to each agent
- Three collaboration modes:
  - **Sequential**: Agents process in chain
  - **Debate**: Agents challenge and refine
  - **Hierarchical**: Coordinator delegates to specialists

### Knowledge Base
- Upload PDF, PNG, JPG, TXT files
- Automatic document processing
- Chunking and embedding pipeline
- Dual embedding (BGE + MiniLM)
- Hybrid search (vector + keyword)

### Multi-Agent Chat
- Team selection and session management
- Real-time agent traces panel
- Scorecard generation
- Streaming responses
- View citations and reasoning

### Analytics
- Query volume and response times
- Model usage distribution
- Quality scorecards
- Daily activity trends
- Recharts visualizations

### Exports
- JSON export of full sessions
- PDF report generation
- Includes answers, citations, traces, scorecards

## API Routes

| Route | Methods | Purpose |
|-------|---------|---------|
| /api/auth | GET, POST, PATCH | Authentication |
| /api/teams | GET, POST | Team management |
| /api/teams/[id] | GET, PUT, DELETE | Single team |
| /api/agents | GET, POST | Agent management |
| /api/agents/[id] | GET, PUT, DELETE | Single agent |
| /api/documents | GET, POST | Document records |
| /api/upload | POST | File upload |
| /api/chat | POST | Sessions |
| /api/chat/[sessionId] | GET, POST, PATCH, DELETE | Messages, rename session |
| /api/history | GET | Research history |
| /api/analytics | GET | Analytics data |
| /api/export | POST | Export sessions |
| /api/scorecard | GET, POST | Scorecards |
| /api/validate-models | GET | Validates installed models |
| /api/models | GET | Ollama models |
| /api/rag | POST | RAG query |
| /api/rag/ingest | POST | Document ingestion |

## Response Format

Every query returns:
```json
{
  "answer": "Final synthesized answer",
  "citations": [{"text": "...", "score": 0.95}],
  "trace": [
    {
      "agent_name": "Researcher",
      "model_used": "phi3:mini",
      "reasoning_summary": "...",
      "execution_time_ms": 1500,
      "status": "completed"
    }
  ],
  "scorecard": {
    "overall_score": 8,
    "citation_accuracy": 7,
    "insight_depth": 8,
    "model_balance": 9,
    "reasoning_quality": 8
  }
}
```

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch
```

Tests cover:
- Utility functions
- Validation schemas
- RAG pipeline (chunking, fusion)
- Model configuration

## Security

- Row Level Security (RLS) on all tables
- Input validation with Zod
- File type and size validation (25MB max)
- Authentication required for all endpoints
- Supabase session management

## Document Processing

The platform uses three Python libraries for document processing:

| Library | Purpose |
|---------|---------|
| **unstructured** | General document partitioning and text extraction |
| **pdfplumber** | Advanced PDF table extraction |
| **pymupdf** (PyMuPDF) | PDF metadata and image extraction |

Install them via:
```bash
python3 -m venv python/venv
python/venv/bin/pip install -r python/requirements.txt
```

The system falls back to JavaScript-based processing (pdf-parse, mammoth) if Python is not available.

## Troubleshooting

### Ollama not running
```bash
ollama serve
```

### Model not found
```bash
ollama pull phi3:mini
```

### Supabase connection error
Check your `.env.local` credentials and ensure the SQL migration has been applied.

### Build errors
```bash
rm -rf .next node_modules
npm install --legacy-peer-deps
npm run build
```

## Tech Stack

- **Frontend**: Next.js, React, Tailwind CSS, shadcn/ui
- **Backend**: Next.js API Routes, Node.js
- **Database**: Supabase PostgreSQL + pgvector
- **Auth**: Supabase Auth
- **AI**: LangGraph, LangChain, Ollama
- **Document Processing**: Unstructured, pdfplumber, pymupdf (Python), Florence-2, LLaVA
- **Charts**: Recharts
- **Exports**: pdf-lib
- **State**: Zustand
- **Validation**: Zod

## Future Improvements

- DOCX document support
- Streaming responses
- WebSocket for real-time updates
- Advanced RAG with graph-based retrieval
- Custom model fine-tuning
- Multi-user collaboration on teams
- Export to Markdown and HTML
- Dark mode toggle
- Mobile responsive chat view
- Advanced analytics with time range filtering
- Agent response comparison view
- Document chunk preview and editing

## Example Screenshots

| Chat Interface | Dashboard | Analytics |
|---|---|---|
| ![Chat Screenshot](/screenshots/screenshot-chat.svg) | ![Dashboard Screenshot](/screenshots/screenshot-dashboard.svg) | ![Analytics Screenshot](/screenshots/screenshot-analytics.svg) |

## Sample Documents

Sample documents for testing are available in `public/samples/`:
- `sample.txt` - Text document about AI/ML concepts
- `sample.pdf` - PDF with text, metadata, and sample tables
- `sample.svg` - Example diagram image
