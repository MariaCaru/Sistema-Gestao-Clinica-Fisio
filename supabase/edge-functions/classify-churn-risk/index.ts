import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY")!;
const GROQ_MODEL = "llama-3.1-8b-instant";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { patientId, patientName, stats } = await req.json();

    const prompt = `Você é um analista de retenção de uma clínica de fisioterapia. 
Sua tarefa é classificar o risco de churn de um paciente aplicando rigorosamente os critérios abaixo.

Dados do paciente:
- Nome: ${patientName}
- Dias desde a última sessão: ${stats.lastSessionDaysAgo}
- Taxa de no-show (últimos 60 dias): ${stats.noShowRate}%
- Total de sessões realizadas: ${stats.totalSessions}

Critérios obrigatórios:
- "alto": mais de 30 dias desde a última sessão OU taxa de no-show > 50%.
- "atenção": entre 15 e 30 dias desde a última sessão OU taxa de no-show entre 25% e 50%.
- "baixo": até 14 dias desde a última sessão E taxa de no-show < 25%.

Responda EXATAMENTE com um objeto JSON contendo a chave "risk" com o valor "baixo", "atenção" ou "alto". 
Exemplo: {"risk": "alto"}. Não inclua nenhuma outra explicação.`;

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: "system", content: "Você classifica risco de churn. Responda em JSON com a chave 'risk'." },
          { role: "user", content: prompt }
        ],
        temperature: 0.0,
        max_tokens: 50,
        response_format: { type: "json_object" }
      }),
    }); // ← Aqui fecha o fetch

    const data = await groqResponse.json();

    if (data.error) {
      throw new Error(`Erro da API Groq: ${data.error.message}`);
    }

    // Parse do JSON retornado pela IA
    const content = data.choices[0].message.content;
    let risk;
    try {
      const parsed = JSON.parse(content);
      risk = parsed.risk.toLowerCase();
    } catch {
      // Fallback caso o modelo não retorne JSON válido
      risk = content.trim().toLowerCase();
    }

    // Validar se o risco está entre os valores esperados
    if (!["baixo", "atenção", "alto"].includes(risk)) {
      risk = "atenção"; // default seguro
    }

    // Salvar no banco
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );
    await supabaseAdmin.from("patients").update({ churn_risk: risk }).eq("id", patientId);

    return new Response(JSON.stringify({ risk }), {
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