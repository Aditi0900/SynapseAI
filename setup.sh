#!/bin/bash

set -e

echo "============================================"
echo "  Multi-Agent Multi-Model RAG Platform Setup"
echo "============================================"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "ERROR: Node.js is required. Install from https://nodejs.org"
    exit 1
fi
echo "✓ Node.js $(node -v)"

# Check npm
if ! command -v npm &> /dev/null; then
    echo "ERROR: npm is required."
    exit 1
fi
echo "✓ npm $(npm -v)"

# Check Python 3 for document processing (unstructured, pdfplumber, pymupdf)
echo ""
if command -v python3 &> /dev/null; then
    echo "✓ Python 3 $(python3 --version 2>&1 | cut -d' ' -f2)"

    echo ""
    echo "Installing Python document processing libraries..."
    python3 -m venv python/venv
    python/venv/bin/pip install --upgrade pip --quiet
    python/venv/bin/pip install -r python/requirements.txt
    echo "✓ Python document processing libraries installed"
else
    echo "⚠ Python 3 not found."
    echo "  Install from https://python.org"
    echo "  Required for: unstructured, pdfplumber, pymupdf document processing"
fi

# Install npm dependencies
echo ""
echo "Installing npm dependencies..."
npm install --legacy-peer-deps
echo "✓ Dependencies installed"

# Copy env file
if [ ! -f .env.local ]; then
    echo ""
    echo "Creating .env.local from .env.example..."
    cp .env.example .env.local
    echo "✓ .env.local created"
    echo "  Edit .env.local and add your Supabase credentials"
else
    echo "✓ .env.local already exists"
fi

# Check Docker
echo ""
if command -v docker &> /dev/null; then
    echo "✓ Docker is available"
else
    echo "⚠ Docker not found. Install from https://docker.com"
fi

# Check Ollama
echo ""
if command -v ollama &> /dev/null; then
    echo "✓ Ollama is installed"
    
    echo ""
    echo "Installing required models (this may take a while)..."
    echo "Installing llama3.1:8b..."
    ollama pull llama3.1:8b 2>/dev/null || echo "  ⚠ Skipped"
    echo "Installing gemma2:9b..."
    ollama pull gemma2:9b 2>/dev/null || echo "  ⚠ Skipped"
    echo "Installing phi3:mini..."
    ollama pull phi3:mini 2>/dev/null || echo "  ⚠ Skipped"
    echo "Installing mistral:7b..."
    ollama pull mistral:7b 2>/dev/null || echo "  ⚠ Skipped"
    echo "Installing embedding models..."
    ollama pull bge-small-en-v1.5 2>/dev/null || echo "  ⚠ Skipped"
    ollama pull all-MiniLM-L6-v2 2>/dev/null || echo "  ⚠ Skipped"
    # Reranker uses all-minilm (already pulled above for embeddings)
    ollama pull llava:7b 2>/dev/null || echo "  ⚠ Skipped"
    echo "✓ Models installed"
else
    echo "⚠ Ollama not found."
    echo "  Install from https://ollama.ai"
    echo "  Or use: curl -fsSL https://ollama.ai/install.sh | sh"
fi

echo ""
echo "============================================"
echo "  Setup Complete!"
echo "============================================"
echo ""
echo "Next steps:"
echo "  1. Edit .env.local with your Supabase credentials"
echo "  2. Run Supabase migration from supabase/migrations.sql"
echo "  3. Start the dev server: npm run dev"
echo "  4. Open http://localhost:3000"
echo ""
echo "Or with Docker:"
echo "  docker compose up"
echo ""
