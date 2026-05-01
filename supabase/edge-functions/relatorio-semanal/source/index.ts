import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // Define intervalo da semana anterior
  const hoje = new Date()
  const inicioSemana = new Date(hoje)
  inicioSemana.setDate(hoje.getDate() - hoje.getDay() - 6) // Segunda passada
  inicioSemana.setHours(0, 0, 0, 0)

  const fimSemana = new Date(hoje)
  fimSemana.setDate(hoje.getDate() - hoje.getDay()) // Domingo passado
  fimSemana.setHours(23, 59, 59, 999)

  // 1. Total de sessões na semana
  const { data: sessoes, error: erroSessoes } = await supabase
    .from('appointments')
    .select('id, status, patient_id, unit_id(name)')
    .gte('scheduled_at', inicioSemana.toISOString())
    .lte('scheduled_at', fimSemana.toISOString())

  if (erroSessoes) return new Response(JSON.stringify({ error: erroSessoes }), { status: 500 })

  const totalSessoes = sessoes.length
  const concluidas = sessoes.filter(s => s.status === 'completed').length
  const noShows = sessoes.filter(s => s.status === 'no_show').length
  const taxaNoShow = totalSessoes > 0
    ? Math.round((noShows / totalSessoes) * 100)
    : 0

  // 2. Receita estimada (R$150 por sessão concluída)
  const valorPorSessao = 150
  const receitaEstimada = concluidas * valorPorSessao

  // 3. Pacientes novos na semana
  const { data: pacientesNovos, error: erroNovos } = await supabase
    .from('patients')
    .select('id, name, unit_id(name)')
    .gte('created_at', inicioSemana.toISOString())
    .lte('created_at', fimSemana.toISOString())

  if (erroNovos) return new Response(JSON.stringify({ error: erroNovos }), { status: 500 })

  // 4. Sessões por unidade
  const porUnidade: Record<string, number> = {}
  for (const s of sessoes) {
    const unidade = s.unit_id?.name || 'Sem unidade'
    porUnidade[unidade] = (porUnidade[unidade] || 0) + 1
  }

  // 5. Pacientes em pending_followup
  const { data: pendentes, error: erroPendentes } = await supabase
    .from('patients')
    .select('id, name, phone')
    .eq('status', 'pending_followup')

  if (erroPendentes) return new Response(JSON.stringify({ error: erroPendentes }), { status: 500 })

  const relatorio = {
    periodo: {
      inicio: inicioSemana.toISOString(),
      fim: fimSemana.toISOString(),
      semana: `${inicioSemana.toLocaleDateString('pt-BR')} a ${fimSemana.toLocaleDateString('pt-BR')}`
    },
    resumo: {
      total_sessoes: totalSessoes,
      sessoes_concluidas: concluidas,
      no_shows: noShows,
      taxa_no_show_percent: taxaNoShow,
      receita_estimada_reais: receitaEstimada,
      pacientes_novos: pacientesNovos.length,
      pendentes_followup: pendentes.length
    },
    detalhes: {
      sessoes_por_unidade: porUnidade,
      novos_pacientes: pacientesNovos.map(p => ({
        nome: p.name,
        unidade: p.unit_id?.name || 'N/A'
      })),
      pacientes_para_followup: pendentes.map(p => ({
        nome: p.name,
        telefone: p.phone
      }))
    },
    gerado_em: new Date().toISOString()
  }

  return new Response(
    JSON.stringify(relatorio),
    { headers: { 'Content-Type': 'application/json' } }
  )
})