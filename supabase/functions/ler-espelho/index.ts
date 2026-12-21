// Lê a foto do espelho de ponto do RH com a IA do Lovable Cloud e devolve os números
// em formato estruturado. A foto não é guardada: só passa por aqui e volta como dados,
// que o colaborador revisa antes de salvar.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// ~6 MB de imagem em base64. O app já reduz a foto antes de enviar.
const MAX_IMAGE_CHARS = 8_000_000;

const PROMPT = `Você recebe a foto de um espelho de ponto (cartão ponto) emitido pelo RH de uma empresa brasileira.
Extraia SOMENTE o que está escrito, sem inventar nada. Horários no formato HH:MM (24h).
- period_start / period_end: o período do espelho (AAAA-MM-DD).
- days: uma entrada por dia da tabela, com a data (AAAA-MM-DD), as marcações (batidas) na ordem em que aparecem,
  o total trabalhado no dia em minutos (se houver coluna de total; senão null) e uma observação curta
  (ex.: "Atestado", "Feriado", "Compensação", "Falta"), ou "" se não houver.
- Banco de horas, em minutos (negativo quando o saldo é devedor, ex.: "-25:29" = -1529):
  opening_balance (saldo anterior), closing_balance (saldo atual), compensated (horas compensadas).
- normal / overtime: totais de horas normais e de hora extra 50% do período, em minutos.
Use null para qualquer valor que não esteja legível ou não exista no espelho.
Não inclua nome, CPF, PIS, matrícula ou outros dados pessoais.`;

const tool = {
  type: 'function',
  function: {
    name: 'registrar_espelho',
    description: 'Registra os dados lidos do espelho de ponto.',
    parameters: {
      type: 'object',
      properties: {
        period_start: { type: ['string', 'null'] },
        period_end: { type: ['string', 'null'] },
        opening_balance: { type: ['integer', 'null'] },
        closing_balance: { type: ['integer', 'null'] },
        compensated: { type: ['integer', 'null'] },
        normal: { type: ['integer', 'null'] },
        overtime: { type: ['integer', 'null'] },
        days: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              date: { type: 'string' },
              punches: { type: 'array', items: { type: 'string' } },
              worked_minutes: { type: ['integer', 'null'] },
              note: { type: 'string' },
            },
            required: ['date', 'punches', 'worked_minutes', 'note'],
          },
        },
      },
      required: ['period_start', 'period_end', 'opening_balance', 'closing_balance', 'compensated', 'normal', 'overtime', 'days'],
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  // Só colaboradores aprovados usam (a leitura por IA tem custo).
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: 'Faça login novamente.' }, 401);
  const { data: profile } = await supabase.from('profiles').select('approval_status, active').eq('user_id', user.id).maybeSingle();
  if (profile?.approval_status !== 'aprovado' || !profile.active) return json({ error: 'Seu cadastro não está ativo e aprovado.' }, 403);

  const { image } = await req.json().catch(() => ({ image: null }));
  if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(image)) {
    return json({ error: 'Envie uma foto (JPG, PNG ou WEBP).' }, 400);
  }
  if (image.length > MAX_IMAGE_CHARS) return json({ error: 'A foto é grande demais.' }, 413);

  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  if (!apiKey) return json({ error: 'A IA do Lovable Cloud não está ativada neste projeto.' }, 500);

  const ai = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash',
      messages: [
        { role: 'system', content: PROMPT },
        { role: 'user', content: [{ type: 'text', text: 'Leia este espelho de ponto.' }, { type: 'image_url', image_url: { url: image } }] },
      ],
      tools: [tool],
      tool_choice: { type: 'function', function: { name: 'registrar_espelho' } },
    }),
  });

  if (ai.status === 429) return json({ error: 'Muitas leituras seguidas. Tente de novo em alguns minutos.' }, 429);
  if (ai.status === 402) return json({ error: 'Os créditos de IA do projeto acabaram. Avise o administrador.' }, 402);
  if (!ai.ok) {
    console.error('Falha na IA', ai.status, await ai.text());
    return json({ error: 'Não foi possível ler a foto agora.' }, 502);
  }

  const result = await ai.json();
  const args = result?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  try {
    return json({ mirror: JSON.parse(args) });
  } catch {
    return json({ error: 'A IA não conseguiu ler o espelho. Tente uma foto mais nítida e reta.' }, 422);
  }
});
