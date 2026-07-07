# Setup Guide

---

## macOS

### Step 1 — Install Prerequisites

```bash
# Install Homebrew (if not installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js, Python, and Ollama
brew install node python ollama

# Verify
node -v
python3 --version
ollama --version
```

### Step 2 — Install npm Dependencies

```bash
cd /path/to/hestabit
npm install --legacy-peer-deps
npm rebuild @napi-rs/canvas
```

### Step 3 — Create Python Virtual Environment (optional)

Only needed if you plan to use the Python document processor. The app falls back to system `python3` if the venv is absent.

```bash
python3 -m venv python/venv
python3/venv/bin/pip install --upgrade pip
python3/venv/bin/pip install -r python/requirements.txt
```

> **Note:** Turbopack follows symlinks and will fail to build if `python/venv/bin/python3` points outside the project root. If you hit a build error after creating the venv, remove it with `rm -rf python/venv`.

### Step 4 — Pre-cache NLTK Data (optional)

Only needed if you completed Step 3:

```bash
python3/venv/bin/python3 -c "
import nltk
nltk.download('punkt_tab')
nltk.download('averaged_perceptron_tagger_eng')
"
```

### Step 5 — Configure Environment

```bash
cp .env.example .env.local
```

Edit `.env.local` and fill in your Supabase credentials:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
OLLAMA_BASE_URL=http://localhost:11434
DEFAULT_EMBEDDING_MODEL=all-minilm
DEFAULT_RERANKER_MODEL=all-minilm
DEFAULT_VISION_MODEL=llava:7b
```

### Step 6 — Start Ollama & Pull Models

Open a **separate terminal** and run:

```bash
ollama serve
```

In the original terminal, pull the models:

```bash
# LLMs for agents (phi3:mini is the 8GB-friendly default)
ollama pull phi3:mini
ollama pull llama3.1:8b
ollama pull gemma2:9b
ollama pull mistral:7b

# Embeddings for vector search — only all-minilm (384-dim) is supported
ollama pull all-minilm

# Reranker uses all-minilm (reused from above — no separate pull needed)
# Vision (required for image upload analysis)
ollama pull llava:7b
```

### Step 7 — Run Database Migrations

1. Go to your [Supabase Dashboard](https://supabase.com) → **SQL Editor**
2. Open and run **`sql/migrations.sql`** (click Run or Cmd+Enter)
3. Then run **`sql/migrations_v2.sql`**
4. Then run **`sql/migrations_v3.sql`**

Run them **in order**. Each file is safe to re-run.

> **Important:** `migrations_v3.sql` grants table privileges to `authenticated` AND `service_role`.  
> The `service_role` grants are required for RAG document retrieval — the pipeline uses a service-role client
> inside streaming responses where cookie-based auth is unavailable.  
> If you have already run the migrations, open `migrations_v3.sql` again and re-run it to pick up the
> service_role grants.

### Step 8 — Start the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Ubuntu (22.04 / 24.04)

### Step 1 — Install Prerequisites

```bash
# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Python
sudo apt install -y python3 python3-venv python3-pip

# Ollama
curl -fsSL https://ollama.com/install.sh | sh

# Verify
node -v
python3 --version
ollama --version
```

### Step 2 — Install npm Dependencies

```bash
cd /path/to/hestabit
npm install --legacy-peer-deps
npm rebuild @napi-rs/canvas
```

### Step 3 — Create Python Virtual Environment (optional)

Only needed if you plan to use the Python document processor. The app falls back to system `python3` if the venv is absent.

```bash
python3 -m venv python/venv
python3/venv/bin/pip install --upgrade pip
python3/venv/bin/pip install -r python/requirements.txt
```

> **Note:** Turbopack follows symlinks and will fail to build if `python/venv/bin/python3` points outside the project root. If you hit a build error after creating the venv, remove it with `rm -rf python/venv`.

### Step 4 — Pre-cache NLTK Data (optional)

Only needed if you completed Step 3:

```bash
python3/venv/bin/python3 -c "
import nltk
nltk.download('punkt_tab')
nltk.download('averaged_perceptron_tagger_eng')
"
```

### Step 5 — Configure Environment

```bash
cp .env.example .env.local
```

Edit `.env.local` and fill in your Supabase credentials:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
OLLAMA_BASE_URL=http://localhost:11434
DEFAULT_EMBEDDING_MODEL=all-minilm
DEFAULT_RERANKER_MODEL=all-minilm
DEFAULT_VISION_MODEL=llava:7b
```

### Step 6 — Start Ollama & Pull Models

Open a **separate terminal** and run:

```bash
ollama serve
```

In the original terminal, pull the models:

```bash
# LLMs for agents (phi3:mini is the 8GB-friendly default)
ollama pull phi3:mini
ollama pull llama3.1:8b
ollama pull gemma2:9b
ollama pull mistral:7b

# Embeddings for vector search — only all-minilm (384-dim) is supported
ollama pull all-minilm

# Reranker uses all-minilm (reused from above — no separate pull needed)
# Vision (required for image upload analysis)
ollama pull llava:7b
```

### Step 7 — Run Database Migrations

1. Go to your [Supabase Dashboard](https://supabase.com) → **SQL Editor**
2. Open and run **`sql/migrations.sql`**
3. Then run **`sql/migrations_v2.sql`**
4. Then run **`sql/migrations_v3.sql`**

> **Important:** The `service_role` grants in `migrations_v3.sql` are required for RAG document retrieval.
> Re-run `migrations_v3.sql` if you had already applied it before the service_role lines were added.

### Step 8 — Start the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Windows (10 / 11)

### Step 1 — Install Prerequisites

| Software | Download |
|----------|----------|
| **Node.js 22** | [nodejs.org](https://nodejs.org) — download the LTS `.msi` installer |
| **Python 3.12+** | [python.org](https://python.org) — download the `.exe` installer. **Check "Add Python to PATH"** during install |
| **Ollama** | [ollama.com](https://ollama.com) — download the Windows installer |
| **Git** | [git-scm.com](https://git-scm.com) — required if cloning from a repo |

### Step 2 — Install npm Dependencies

Open **PowerShell** (not CMD) in the project folder:

```powershell
npm install --legacy-peer-deps
npm rebuild @napi-rs/canvas
```

### Step 3 — Create Python Virtual Environment (optional)

Only needed if you plan to use the Python document processor. The app falls back to system `python3` if the venv is absent.

```powershell
python -m venv python\venv
python\venv\Scripts\pip install --upgrade pip
python\venv\Scripts\pip install -r python\requirements.txt
```

### Step 4 — Pre-cache NLTK Data (optional)

Only needed if you completed Step 3:

```powershell
python\venv\Scripts\python -c "import nltk; nltk.download('punkt_tab'); nltk.download('averaged_perceptron_tagger_eng')"
```

### Step 5 — Configure Environment

```powershell
copy .env.example .env.local
```

Edit `.env.local` (right-click → Open with Notepad) and fill in:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
OLLAMA_BASE_URL=http://localhost:11434
DEFAULT_EMBEDDING_MODEL=all-minilm
DEFAULT_RERANKER_MODEL=all-minilm
DEFAULT_VISION_MODEL=llava:7b
```

### Step 6 — Start Ollama & Pull Models

Start Ollama from the **Start Menu** (or run `ollama.exe serve` in a terminal).

Open a **new PowerShell** window and pull the models:

```powershell
# LLMs for agents (phi3:mini is the 8GB-friendly default)
ollama pull phi3:mini
ollama pull llama3.1:8b
ollama pull gemma2:9b
ollama pull mistral:7b

# Embeddings for vector search — only all-minilm (384-dim) is supported
ollama pull all-minilm

# Reranker uses all-minilm (reused from above — no separate pull needed)
# Vision (required for image upload analysis)
ollama pull llava:7b
```

### Step 7 — Run Database Migrations

1. Go to your [Supabase Dashboard](https://supabase.com) → **SQL Editor**
2. Open and run **`sql/migrations.sql`**
3. Then run **`sql/migrations_v2.sql`**
4. Then run **`sql/migrations_v3.sql`**

> **Important:** The `service_role` grants in `migrations_v3.sql` are required for RAG document retrieval.
> Re-run `migrations_v3.sql` if you had already applied it before the service_role lines were added.

### Step 8 — Start the App

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## First-Time Usage

After the app starts:

1. Click **Sign Up** and create an account
2. Go to **Teams** → **Create Team** → give it a name and research domain
3. Add agents to your team (assign different LLM models to each)
4. Go to **Knowledge** → upload a PDF or TXT file
5. Go to **Chat** → select your team → type a question

---

## Common Issues

| Problem | Fix |
|---------|-----|
| `permission denied for table` (42501) | Re-run `sql/migrations_v3.sql` in Supabase SQL Editor (adds `service_role` grants required by the RAG pipeline) |
| `match_documents` permission denied | Re-run `sql/migrations.sql` — the function now uses `SECURITY DEFINER` to bypass table-level restrictions |
| `policy already exists` (42710) | Safe to ignore — all DROP IF EXISTS guards are in place |
| PDF shows "failed" status | Check Ollama is running (`ollama serve`). Ensure `npm rebuild @napi-rs/canvas` completed. |
| `@napi-rs/canvas` warnings | Run `npm rebuild @napi-rs/canvas` |
| Ollama connection refused | Start Ollama first, then the app. Default URL is `http://localhost:11434`. |
| Python processor timeout (120s+) | Run the NLTK pre-cache step (Step 4). First run downloads model data. |
| RAG returns "no context" for uploaded PDF | Re-upload the document — embeddings are generated at ingestion time. If using an existing document ingested before the supabase client fix, delete and re-upload from the Knowledge page. |
| Image upload succeeds but summary says "cannot analyze" | Pull `llava:7b` with `ollama pull llava:7b` then re-upload the image. Vision processing runs during ingestion. |
| Build fails: `Symlink is invalid, it points out of the filesystem root` | Remove the Python venv: `rm -rf python/venv`. The app falls back to system `python3`. |
