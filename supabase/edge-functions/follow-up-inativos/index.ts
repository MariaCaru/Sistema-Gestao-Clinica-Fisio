import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // Busca pacientes ativos sem agendamento há mais de 7 dias
  const { data: patients, error } = await supabase
    .from('patients')
    .select(`
      id, name, phone, email, treatment_plan,
      physiotherapist_id(name),
      unit_id(name),
      appointments(scheduled_at)
    `)
    .eq('status', 'active')

  if (error) return new Response(JSON.stringify({ error }), { status: 500 })

  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

  // Filtra quem não tem agendamento ou último foi há +7 dias
  const inativos = patients.filter(p => {
    const agendamentos = p.appointments || []
    if (agendamentos.length === 0) return true
    const ultimo = new Date(Math.max(...agendamentos.map(a => new Date(a.scheduled_at).getTime())))
    return ultimo < sevenDaysAgo
  }).map(p => {
    const agendamentos = p.appointments || []
    const ultimoDate = agendamentos.length > 0
      ? new Date(Math.max(...agendamentos.map(a => new Date(a.scheduled_at).getTime())))
      : null
    const dias = ultimoDate
      ? Math.floor((new Date().getTime() - ultimoDate.getTime()) / (1000 * 60 * 60 * 24))
      : null

    return {
      id: p.id,
      name: p.name,
      phone: p.phone,
      email: p.email,
      treatment_plan: p.treatment_plan,
      fisioterapeuta: p.physiotherapist_id?.name || null,
      unidade: p.unit_id?.name || null,
      ultimo_agendamento: ultimoDate?.toISOString() || 'Nunca',
      dias_sem_consulta: dias || 'N/A'
    }
  })

  // Atualiza status para pending_followup
  if (inativos.length > 0) {
    const ids = inativos.map(p => p.id)
    await supabase
      .from('patients')
      .update({ status: 'pending_followup' })
      .in('id', ids)
  }

  return new Response(
    JSON.stringify({
      total: inativos.length,
      pacientes: inativos,
      gerado_em: new Date().toISOString()
    }),
    { headers: { 'Content-Type': 'application/json' } }
  )
})