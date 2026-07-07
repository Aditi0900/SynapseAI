import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';
import { validateFile } from '@/lib/validations';

export async function POST(request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const formData = await request.formData();
    const file = formData.get('file');
    const knowledge_base_id = formData.get('knowledge_base_id');

    if (!file || !knowledge_base_id) {
      return NextResponse.json({ error: 'file and knowledge_base_id are required' }, { status: 400 });
    }

    const validation = validateFile(file);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { data: kb } = await supabase
      .from('knowledge_bases')
      .select('*, teams!inner(user_id)')
      .eq('id', knowledge_base_id)
      .single();

    if (!kb) return NextResponse.json({ error: 'Knowledge base not found' }, { status: 404 });
    if (kb.teams.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${user.id}/${knowledge_base_id}/${Date.now()}_${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from('documents')
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

    const { data: doc, error: docError } = await supabase
      .from('documents')
      .insert({
        knowledge_base_id,
        user_id: user.id,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        storage_path: filePath,
        status: 'pending',
      })
      .select()
      .single();

    if (docError) {
      await supabase.storage.from('documents').remove([filePath]);
      return NextResponse.json({ error: docError.message }, { status: 500 });
    }

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
