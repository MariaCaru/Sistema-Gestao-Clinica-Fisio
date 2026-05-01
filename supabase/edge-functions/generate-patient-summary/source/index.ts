import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY")!;
const GROQ_MODEL = "llama-3.1-8b-instant"; // pode trocar para "mixtral-8x7b-32768" se quiser

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Responder ao preflight CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ✅ Corrigido: desestruturação com chaves
    const { patientId, patientName, sessions } = await req.json();

    if (!patientId || !sessions || !Array.isArray(sessions)) {
      throw new Error("Dados incompletos: patientId e sessions são obrigatórios.");
    }

    // ✅ Corrigido: criar uma string única com os dados das sessões
    const sessionText = sessions
      .map((s, i) =>
        `Sessão ${i + 1}: ${s.date} - Compareceu: ${s.attended ? "Sim" : "Não"} - Notas: ${s.notes || "Nenhuma"}`
      )
      .join("\n");

    // ✅ Prompt detalhado e estruturado
    const prompt = `Você é um assistente de uma clínica de fisioterapia. Analise o histórico de sessões do paciente e gere um resumo clínico em linguagem simples.

Dados do paciente: ${patientName}
Histórico (últimas ${sessions.length} sessões):
${sessionText}

Instruções:
- Escreva um resumo com no máximo 300 palavras.
- Inclua: evolução do tratamento, frequência de comparecimento, pontos de atenção, e sugestão de próximos passos.
- Seja objetivo e evite termos técnicos complexos.
- Responda APENAS com o resumo, sem introduções.`;

    // ✅ Chamada correta para a API do Groq
    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: "Você é um assistente médico que escreve resumos clínicos claros." },
          { role: "user", content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 500,
      }),
    });

    const data = await groqResponse.json();

    if (data.error) {
      throw new Error(`Erro da API Groq: ${data.error.message}`);
    }

    const summary = data.choices[0].message.content.trim();

    // ✅ (Opcional) Salvar no banco usando a service role key
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    await supabaseAdmin
      .from("patients")
      .update({ ai_summary: summary })
      .eq("id", patientId);

    // ✅ Retornar o resumo em JSON
    return new Response(JSON.stringify({ summary }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});