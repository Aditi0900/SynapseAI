#!/bin/sh

# When running in Docker, OLLAMA_HOST points to the ollama service.
# When running locally, it defaults to http://localhost:11434.
export OLLAMA_HOST="${OLLAMA_HOST:-http://localhost:11434}"

echo "Waiting for Ollama to be ready at $OLLAMA_HOST ..."
for i in $(seq 1 30); do
  if curl -sf "$OLLAMA_HOST/api/tags" > /dev/null 2>&1; then
    echo "Ollama is ready."
    break
  fi
  echo "  Attempt $i/30 — retrying in 5s..."
  sleep 5
done

echo "Installing llama3.1:8b ..."
ollama pull llama3.1:8b

echo "Installing gemma2:9b ..."
ollama pull gemma2:9b

echo "Installing phi3:mini ..."
ollama pull phi3:mini

echo "Installing mistral:7b ..."
ollama pull mistral:7b

echo "Installing all-minilm (embedding model) ..."
ollama pull all-minilm

echo "Installing llava:7b (vision model — Florence-2 substitute) ..."
ollama pull llava:7b

echo "All models installed successfully."
