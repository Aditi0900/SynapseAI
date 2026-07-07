import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { getModelHealth } from '@/lib/model-cache';
import { MODEL_METADATA } from '@/engine/models';

export async function GET(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const checkModels = searchParams.get('models')?.split(',').map(m => m.trim()).filter(Boolean) || [];

    const { healthy, models } = await getModelHealth();

    if (!healthy) {
      return NextResponse.json({
        healthy: false,
        installed: [],
        missing: checkModels,
        models: [],
        error: 'Ollama not reachable',
      }, { status: 504 });
    }

    const installedNames = models.map(m => m.name);
    const missing = checkModels.filter(m => !installedNames.includes(m));

    const modelDetails = Object.entries(MODEL_METADATA).map(([name, meta]) => ({
      ...meta,
      installed: installedNames.includes(name),
    }));

    const unknownInstalled = installedNames
      .filter(name => !MODEL_METADATA[name])
      .map(name => ({ name, size: 'unknown', recommendedRam: 'unknown', installed: true }));

    return NextResponse.json({
      healthy: true,
      installed: installedNames,
      missing,
      models: [...modelDetails, ...unknownInstalled],
    });
  } catch (error) {
    return NextResponse.json({
      healthy: false, installed: [], missing: [], models: [], error: error.message,
    }, { status: 500 });
  }
}
