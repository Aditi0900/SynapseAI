const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function seed() {
  if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase credentials. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  console.log('Seeding database...');

  // Create test user
  const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
    email: 'test@example.com',
    password: 'password123',
    email_confirm: true,
    user_metadata: { full_name: 'Test User' },
  });

  if (authError && !authError.message.includes('already exists')) {
    console.error('Error creating user:', authError.message);
  }

  const userId = authUser?.user?.id;
  if (!userId) {
    const { data: existingUser } = await supabase.auth.admin.listUsers();
    const testUser = existingUser?.users?.find(u => u.email === 'test@example.com');
    if (testUser) {
      console.log('Test user already exists');
      return;
    }
    console.log('Skipping seed - user setup requires manual intervention');
    return;
  }

  console.log('Created test user:', userId);

  // Create profile
  await supabase.from('profiles').upsert({
    user_id: userId,
    name: 'Test User',
  });

  // Create knowledge base
  const { data: kb } = await supabase.from('knowledge_bases').insert({
    user_id: userId,
    name: 'Sample Knowledge Base',
    description: 'A sample knowledge base for testing',
  }).select().single();

  console.log('Created knowledge base:', kb?.id);

  // Create team
  const { data: team } = await supabase.from('teams').insert({
    user_id: userId,
    name: 'Research Squad Alpha',
    research_domain: 'General Knowledge',
    collaboration_type: 'SEQUENTIAL',
  }).select().single();

  console.log('Created team:', team?.id);

  // Create agents
  const agents = [
    {
      team_id: team.id,
      name: 'Lead Researcher',
      role: 'Researcher',
      system_prompt: 'You are a research specialist. Analyze queries thoroughly and provide comprehensive, well-sourced responses.',
      assigned_model: 'phi3:mini',
      response_style: 'detailed',
    },
    {
      team_id: team.id,
      name: 'Quality Critic',
      role: 'Critic',
      system_prompt: 'You are a critical reviewer. Evaluate responses for accuracy, completeness, and logical consistency.',
      assigned_model: 'phi3:mini',
      response_style: 'analytical',
    },
    {
      team_id: team.id,
      name: 'Final Synthesizer',
      role: 'Synthesizer',
      system_prompt: 'You synthesize multiple perspectives into a coherent, well-structured final answer.',
      assigned_model: 'phi3:mini',
      response_style: 'concise',
    },
  ];

  for (const agent of agents) {
    const { data: a } = await supabase.from('agents').insert(agent).select().single();
    console.log('Created agent:', a?.name);
  }

  // Create a sample document
  const { data: doc } = await supabase.from('documents').insert({
    knowledge_base_id: kb.id,
    user_id: userId,
    file_name: 'sample.txt',
    file_type: 'text/plain',
    file_size: 1234,
    storage_path: '/samples/sample.txt',
    status: 'processed',
  }).select().single();

  console.log('Created sample document:', doc?.id);

  // Create sample chunks — use zero-vector placeholders so RLS/schema constraints pass.
  // Real embeddings are generated when documents are ingested via /api/rag/ingest.
  const zeroVec = JSON.stringify(new Array(384).fill(0));
  const chunks = [
    {
      document_id: doc.id,
      chunk_text: 'Artificial intelligence (AI) is the simulation of human intelligence in machines that are programmed to think and learn. AI systems can perform tasks that typically require human intelligence, such as visual perception, speech recognition, decision-making, and language translation.',
      embedding_bge: zeroVec,
      embedding_minilm: zeroVec,
      metadata: JSON.stringify({ chunk_index: 0 }),
    },
    {
      document_id: doc.id,
      chunk_text: 'Machine learning is a subset of AI that focuses on the development of algorithms that allow computers to learn from and make predictions or decisions based on data. Deep learning is a further subset that uses neural networks with multiple layers.',
      embedding_bge: zeroVec,
      embedding_minilm: zeroVec,
      metadata: JSON.stringify({ chunk_index: 1 }),
    },
    {
      document_id: doc.id,
      chunk_text: 'Natural language processing (NLP) is a branch of AI concerned with the interaction between computers and human language. It involves enabling computers to understand, interpret, and generate human language in a valuable way.',
      embedding_bge: zeroVec,
      embedding_minilm: zeroVec,
      metadata: JSON.stringify({ chunk_index: 2 }),
    },
  ];

  for (const chunk of chunks) {
    await supabase.from('document_chunks').insert(chunk);
  }

  console.log('Created sample chunks');
  console.log('');
  console.log('Seed complete!');
  console.log('Login with: test@example.com / password123');
}

seed().catch(console.error);
