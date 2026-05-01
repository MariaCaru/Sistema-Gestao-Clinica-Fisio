# 🏥 Clínica Vida+ — Sistema de Gestão de Pacientes e Agendamentos

> Teste Técnico — Especialista NoCode e Automação | IAplicada

![Dashboard da Clínica Vida+](assets/img_dashboard.png)

---

## 📋 Visão Geral da Solução

![Lista de Pacientes](assets/img_pacientes.png)

O sistema foi construído para resolver os principais problemas operacionais de uma clínica de fisioterapia: **alto índice de no-show, falta de follow-up com pacientes inativos e ausência de visibilidade gerencial**.

A solução entrega:

- **Painel web completo** para a recepcionista e Dra. Fernanda gerenciarem pacientes, agendamentos e sessões
- **3 automações de follow-up** que rodam automaticamente, eliminando o trabalho manual de lembretes e relatórios
- **IA integrada** para geração de resumos clínicos e classificação de risco de abandono (churn)

---

## 🏗️ Arquitetura Técnica

```
┌─────────────────────────────────────────────────────────┐
│                     FRONT-END                           │
│              Lovable (React + Tailwind)                 │
│  Dashboard │ Pacientes │ Agenda │ Ficha │ Churn         │
└──────────────────────┬──────────────────────────────────┘
                       │ Supabase JS Client
┌──────────────────────▼──────────────────────────────────┐
│                    BACK-END                             │
│                   Supabase                              │
│  PostgreSQL │ Auth │ RLS │ Edge Functions               │
│                                                         │
│  Tabelas: units, physiotherapists, patients,            │
│           appointments, sessions                        │
│                                                         │
│  Edge Functions:                                        │
│  • follow-up-inativos                                   │
│  • relatorio-semanal                                    │
│  • generate-patient-summary                             │
│  • classify-churn-risk                                  │
└──────────┬──────────────────────────┬───────────────────┘
           │                          │
┌──────────▼──────────┐   ┌──────────▼───────────────────┐
│    AUTOMAÇÕES       │   │           IA                  │
│       n8n Cloud     │   │      Groq API (Llama)         │
│                     │   │                               │
│ Fluxo 1: Lembrete   │   │ • Resumo clínico do paciente  │
│ Fluxo 2: Follow-up  │   │ • Classificação de churn      │
│ Fluxo 3: Relatório  │   │   baixo │ atenção │ alto      │
└──────────┬──────────┘   └──────────────────────────────┘
           │
┌──────────▼──────────┐
│    SIMULAÇÃO        │
│   webhook.site      │
│ (WhatsApp + Email)  │
└─────────────────────┘
```

---

## 🛠️ Stack Utilizada

| Camada | Tecnologia |
|--------|-----------|
| Front-end | Lovable (React + Tailwind) |
| Banco de dados | Supabase (PostgreSQL) |
| Autenticação | Supabase Auth |
| Automações | n8n Cloud |
| IA | Groq API (llama-3.1-8b-instant) |
| Simulação de envios | webhook.site |
| Versionamento | GitHub |

---

## 🔗 Links

| Recurso | URL |
|---------|-----|
| **Deploy (Lovable)** | https://rehab-dash.lovable.app |
| **Repositório GitHub** | https://github.com/MariaCaru/Sistema-Gestao-Clinica-Fisio |
| **Supabase Project** | https://supabase.com/dashboard/org/leeydivaybryrhglpmwg |
| **n8n Cloud** | https://mariaccunha.app.n8n.cloud |

---

## 🔐 Credenciais de Teste

Para acessar o sistema como recepcionista:

| Campo | Valor |
|-------|-------|
| **Email** | `recepcao@clinica.com` |
| **Senha** | `Clinica@2026` |

---

## 🖥️ Telas do Sistema

### 1. Login
Autenticação via Supabase Auth com email e senha. Acesso exclusivo para usuários cadastrados.

### 2. Dashboard
Visão geral da operação com cards de métricas:
- Total de pacientes ativos
- Agendamentos do dia
- Taxa de no-show
- Receita estimada do mês

### 3. Lista de Pacientes
Tabela completa com:
- Busca por nome
- Filtro por unidade e status
- Indicador de risco de churn (🟢 baixo / 🟡 atenção / 🔴 alto)
- Ação de "Ver ficha" com histórico completo

### 4. Cadastro de Paciente
Formulário com todos os campos: nome, telefone (WhatsApp), email, unidade, fisioterapeuta responsável, plano de tratamento e status.

### 5. Agenda
Visualização de agendamentos por dia/semana com filtro por unidade e fisioterapeuta. Permite criar novos agendamentos.

### 6. Ficha do Paciente
Histórico completo de sessões com notas clínicas e evolução. Inclui botão **"Gerar Resumo IA"** que aciona o Groq para produzir um resumo clínico inteligente.

---

## 🤖 Automações n8n

### Fluxo 1 — Lembrete de Consulta
**Trigger:** Schedule Trigger — todo dia às 8h

**Passos:**
1. Busca no Supabase todos os agendamentos com status `scheduled` para o dia seguinte (filtro por `scheduled_at` entre início e fim do dia seguinte)
2. Para cada agendamento retornado, envia uma mensagem simulada via POST para o webhook.site

**Saída esperada (webhook.site):**
```json
{
  "para": "32991110001",
  "paciente": "Ana Lima",
  "fisioterapeuta": "Dr. Lucas Menezes",
  "unidade": "Unidade Centro",
  "data_hora": "2026-05-02T09:00:00-03:00",
  "mensagem": "Olá Ana Lima! Lembramos que você tem consulta amanhã com Dr. Lucas Menezes na Unidade Centro. Qualquer dúvida entre em contato. Clínica FisioVida 💙",
  "canal": "whatsapp_simulado"
}
```

---

### Fluxo 2 — Follow-up de Pacientes Inativos
**Trigger:** Schedule Trigger — todo dia às 8h

**Passos:**
1. Chama a Edge Function `follow-up-inativos` no Supabase via POST
2. A função identifica pacientes com status `active` sem agendamento há mais de 7 dias
3. Atualiza o status desses pacientes para `pending_followup` no banco automaticamente
4. Retorna a lista de inativos para o n8n, que envia um alerta para a recepcionista via webhook.site

**Saída esperada (webhook.site):**
```json
{
  "para": "recepcao@clinica.com",
  "assunto": "Pacientes para follow-up hoje",
  "total_pacientes": 2,
  "mensagem": "Olá! Hoje você tem 2 paciente(s) para ligar. Verifique a lista e realize o contato para reagendar. Clínica FisioVida 💙",
  "pacientes": [...],
  "canal": "email_simulado"
}
```

---

### Fluxo 3 — Relatório Semanal
**Trigger:** Schedule Trigger — toda segunda-feira às 8h

**Passos:**
1. Chama a Edge Function `relatorio-semanal` no Supabase via POST
2. A função agrega os dados da semana anterior: total de sessões, sessões concluídas, no-shows, receita estimada e pacientes novos
3. Retorna o relatório para o n8n, que envia para a Dra. Fernanda via webhook.site

**Saída esperada (webhook.site):**
```json
{
  "para": "dra.fernanda@clinica.com",
  "assunto": "Relatório Semanal — 20/04/2026 a 26/04/2026",
  "periodo": "20/04/2026 a 26/04/2026",
  "total_sessoes": 4,
  "sessoes_concluidas": 2,
  "no_shows": 2,
  "taxa_no_show": "50%",
  "receita_estimada": "R$ 300",
  "pacientes_novos": 0,
  "canal": "email_simulado"
}
```

---

## 🧠 Integração IA (Groq + Llama)

Modelo utilizado: `llama-3.1-8b-instant` via Groq API, implementado em Supabase Edge Functions para proteger a chave da API no backend.

### Funcionalidade 1 — Resumo Clínico do Paciente

Acionado pelo botão **"Gerar Resumo IA"** na ficha do paciente. O sistema envia o histórico de sessões para o Groq e recebe um resumo estruturado. O resultado é exibido na tela e salvo no campo `ai_summary` da tabela `patients`.

**Edge Function:** `generate-patient-summary`

**Entrada:**
```json
{
  "patientId": "uuid",
  "patientName": "Ana Lima",
  "sessions": [
    { "date": "2026-04-27", "attended": true, "notes": "Boa evolução na flexão" }
  ]
}
```

**Prompt utilizado:**
```
Você é um assistente de uma clínica de fisioterapia. Analise o histórico
de sessões do paciente e gere um resumo clínico em linguagem simples.

Dados do paciente: {patientName}
Histórico (últimas {n} sessões):
{sessionText}

Instruções:
- Escreva um resumo com no máximo 300 palavras.
- Inclua: evolução do tratamento, frequência de comparecimento,
  pontos de atenção, e sugestão de próximos passos.
- Seja objetivo e evite termos técnicos complexos.
- Responda APENAS com o resumo, sem introduções.
```

---

### Funcionalidade 2 — Classificação de Risco de Churn (Bônus)

Acionado pelo botão **"Atualizar Risco de Churn"** na lista de pacientes. Analisa todos os pacientes em lote (uma única chamada à API) e classifica cada um. O resultado é salvo no campo `churn_risk` da tabela `patients` e exibido como badge colorida.

**Edge Function:** `classify-churn-risk`

**Classificações:**
- 🟢 `baixo` — até 14 dias desde a última sessão e no-show abaixo de 25%
- 🟡 `atenção` — entre 15 e 30 dias ou no-show entre 25% e 50%
- 🔴 `alto` — mais de 30 dias desde a última sessão ou no-show acima de 50%

**Prompt utilizado:**
```
Você é um analista de retenção de uma clínica de fisioterapia.
Sua tarefa é classificar o risco de churn de um paciente aplicando
rigorosamente os critérios abaixo.

Dados do paciente:
- Nome: {patientName}
- Dias desde a última sessão: {lastSessionDaysAgo}
- Taxa de no-show (últimos 60 dias): {noShowRate}%
- Total de sessões realizadas: {totalSessions}

Critérios obrigatórios:
- "alto": mais de 30 dias desde a última sessão OU taxa de no-show > 50%
- "atenção": entre 15 e 30 dias OU taxa de no-show entre 25% e 50%
- "baixo": até 14 dias E taxa de no-show < 25%

Responda EXATAMENTE com um objeto JSON: {"risk": "baixo"|"atenção"|"alto"}
```

---

## 🗄️ Schema do Banco de Dados

```sql
units              -- Unidades da clínica (id, name, address)
physiotherapists   -- Fisioterapeutas (id, name, email, specialty, unit_id)
patients           -- Pacientes (id, name, phone, email, unit_id, physiotherapist_id,
                   --           treatment_plan, status, churn_risk, ai_summary)
appointments       -- Agendamentos (id, patient_id, physiotherapist_id, unit_id,
                   --              scheduled_at, status, notes)
sessions           -- Histórico clínico (id, patient_id, appointment_id,
                   --                   physiotherapist_id, session_date, notes, evolution)
```

**Status de pacientes:** `active` | `inactive` | `pending_followup`

**Status de agendamentos:** `scheduled` | `completed` | `no_show` | `cancelled`

**Risco de churn:** `low` | `attention` | `high`

---

## 📁 Estrutura do Repositório
 
```
/
├── README.md
├── frontend/                          ← código exportado do Lovable (React + Tailwind)
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
├── automations/
│   ├── README.md
│   ├── fluxo1-lembrete-consulta.json
│   ├── fluxo2-followup-inativos.json
│   └── fluxo3-relatorio-semanal.json
├── supabase/
│   ├── schema.sql
│   ├── seed.sql
│   └── edge-functions/
│       ├── follow-up-inativos/
│       │   └── index.ts
│       ├── relatorio-semanal/
│       │   └── index.ts
│       ├── generate-patient-summary/
│       │   └── index.ts
│       └── classify-churn-risk/
│           └── index.ts
└── assets/
    ├── img_dashboard.png
    └── img_pacientes.png
```

---

## ⚙️ Como Configurar o Projeto

### 1. Supabase
```bash
# 1. Criar projeto em supabase.com
# 2. Executar supabase/schema.sql no SQL Editor
# 3. Executar supabase/seed.sql no SQL Editor
# 4. Criar usuário em Authentication > Users:
#    recepcao@clinica.com / Clinica@2026
# 5. Adicionar secret nas Edge Functions:
#    GROQ_API_KEY = sua_chave_groq
# 6. Deploy das 4 Edge Functions
```

### 2. n8n
```bash
# 1. Criar conta em n8n.io (Cloud)
# 2. Adicionar credencial Supabase (service_role key)
# 3. Importar os 3 JSONs da pasta /automations
# 4. Ativar os 3 workflows
```

### 3. Variáveis de ambiente necessárias

| Variável | Onde usar |
|----------|-----------|
| `SUPABASE_URL` | Lovable + n8n |
| `SUPABASE_ANON_KEY` | Lovable |
| `SUPABASE_SERVICE_ROLE_KEY` | n8n + Edge Functions |
| `GROQ_API_KEY` | Supabase Edge Functions |

---

## 🚧 Decisões Técnicas

**Por que Groq em vez de Claude/OpenAI?** O Groq oferece API gratuita com o modelo `llama-3.1-8b-instant`, suficiente para as tarefas de resumo e classificação. Para produção, o ideal seria migrar para Claude API pela qualidade superior dos resumos clínicos.

**Por que Edge Functions para a IA?** Mantém a chave da API segura no backend, evita expor credenciais no front-end e centraliza a lógica de negócio no Supabase.

**Por que Edge Functions também para as automações (Fluxos 2 e 3)?** Reduz a complexidade do n8n — cada workflow fica com apenas 2 nós (trigger + webhook), enquanto toda a lógica SQL e de negócio fica encapsulada na Edge Function, facilitando manutenção futura.

---

## ⚠️ O que ficou de fora

| Item | Motivo | O que faria com mais tempo |
|------|--------|---------------------------|
| WhatsApp real | Fora do escopo do teste | Integrar Twilio ou Z-API para envio real |
| Notificações push | Complexidade de infra | PWA com service workers |
| Relatório em PDF | Tempo | Gerar PDF com Edge Function + Supabase Storage |
| Testes automatizados | Tempo | Vitest para front-end, pgTAP para banco |
| App mobile | Escopo | React Native com mesma API Supabase |
| Integração com prontuário eletrônico | Complexidade | API CFM ou sistema TISS |
| Histórico de auditoria | Tempo | Trigger PostgreSQL para log de alterações |
| Modelo de IA mais robusto | Custo | Migrar para Claude API para resumos mais precisos |

---

## 👩‍💻 Desenvolvido por

Maria Cunha — Teste Técnico IAplicada