-- ==============================================
-- Clínica Vida+ — Seed completo do banco de dados (Supabase)
-- ==============================================

-- 1. Estrutura

CREATE TABLE units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE physiotherapists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT,
  specialty TEXT,
  unit_id UUID REFERENCES units(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  unit_id UUID REFERENCES units(id),
  physiotherapist_id UUID REFERENCES physiotherapists(id),
  treatment_plan TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'pending_followup')),
  churn_risk TEXT CHECK (churn_risk IN ('low', 'attention', 'high')),
  ai_summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id),
  physiotherapist_id UUID REFERENCES physiotherapists(id),
  unit_id UUID REFERENCES units(id),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'no_show', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id),
  appointment_id UUID REFERENCES appointments(id),
  physiotherapist_id UUID REFERENCES physiotherapists(id),
  session_date DATE NOT NULL,
  notes TEXT,
  evolution TEXT,
  attended BOOLEAN,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. RLS

ALTER TABLE units ENABLE ROW LEVEL SECURITY;
ALTER TABLE physiotherapists ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read units" ON units FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can read physios" ON physiotherapists FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated full access patients" ON patients FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access appointments" ON appointments FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated full access sessions" ON sessions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 3. Dados mockados

-- Unidades reais
INSERT INTO units (id, name, address) VALUES
  ('a1000000-0000-0000-0000-000000000001', 'Moema', 'Av. Moaci, 500 – Moema'),
  ('a1000000-0000-0000-0000-000000000002', 'Vila Mariana', 'Rua Domingos de Morais, 1200 – Vila Mariana'),
  ('6eb6f54f-230c-4229-93c1-dffc9ad7c799', 'Itaim Bibi', 'R. Joaquim Floriano, 800 – Itaim Bibi');

-- Fisioterapeutas (4 por unidade)
INSERT INTO physiotherapists (id, name, email, specialty, unit_id) VALUES
  ('b1000000-0000-0000-0000-000000000001', 'Dr. Felipe Andrade', 'felipe@clinica.com', 'Ortopedia', 'a1000000-0000-0000-0000-000000000001'),
  ('b1000000-0000-0000-0000-000000000002', 'Dra. Camila Rocha', 'camila@clinica.com', 'Neurologia', 'a1000000-0000-0000-0000-000000000001'),
  ('b1000000-0000-0000-0000-000000000003', 'Dr. Rafael Souza', 'rafael@clinica.com', 'Esportiva', 'a1000000-0000-0000-0000-000000000001'),
  ('b1000000-0000-0000-0000-000000000004', 'Dra. Juliana Martins', 'juliana@clinica.com', 'Traumato', 'a1000000-0000-0000-0000-000000000001'),
  ('b1000000-0000-0000-0000-000000000005', 'Dr. Antônio Nunes', 'antonio@clinica.com', 'Ortopedia', 'a1000000-0000-0000-0000-000000000002'),
  ('b1000000-0000-0000-0000-000000000006', 'Dra. Beatriz Lima', 'bia@clinica.com', 'Neurologia', 'a1000000-0000-0000-0000-000000000002'),
  ('b1000000-0000-0000-0000-000000000007', 'Dr. Thiago Almeida', 'thiago@clinica.com', 'Esportiva', 'a1000000-0000-0000-0000-000000000002'),
  ('b1000000-0000-0000-0000-000000000008', 'Dra. Fernanda Ribeiro', 'fer@clinica.com', 'Cardiorresp', 'a1000000-0000-0000-0000-000000000002'),
  ('b1000000-0000-0000-0000-000000000009', 'Dr. Pedro Costa', 'pedro.c@clinica.com', 'Ortopedia', '6eb6f54f-230c-4229-93c1-dffc9ad7c799'),
  ('b1000000-0000-0000-0000-000000000010', 'Dra. Carla Mendes', 'carla.m@clinica.com', 'Neurologia', '6eb6f54f-230c-4229-93c1-dffc9ad7c799'),
  ('b1000000-0000-0000-0000-000000000011', 'Dr. Eduardo Silva', 'eduardo@clinica.com', 'Esportiva', '6eb6f54f-230c-4229-93c1-dffc9ad7c799'),
  ('b1000000-0000-0000-0000-000000000012', 'Dra. Patrícia Gomes', 'pati@clinica.com', 'Pilates', '6eb6f54f-230c-4229-93c1-dffc9ad7c799');

-- Pacientes (com physiotherapist_id e unit_id corrigidos)
INSERT INTO patients (id, name, phone, email, unit_id, physiotherapist_id, treatment_plan, status, churn_risk) VALUES
  ('c1000000-0000-0000-0000-000000000001', 'Ana Lima',        '32991110001', 'ana@email.com',     'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'Reabilitação joelho direito pós-cirurgia LCA. 3x/semana por 3 meses.', 'active', 'low'),
  ('c1000000-0000-0000-0000-000000000002', 'Bruno Carvalho',  '32991110002', 'bruno@email.com',   'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'Tratamento hérnia de disco L4-L5. 2x/semana.', 'active', 'attention'),
  ('c1000000-0000-0000-0000-000000000003', 'Carla Mendes',    '32991110003', 'carla@email.com',   'a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000006', 'Fortalecimento muscular pós-fratura tornozelo. 3x/semana.', 'active', 'low'),
  ('c1000000-0000-0000-0000-000000000004', 'Diego Ferreira',  '32991110004', 'diego@email.com',   'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'Cervicalgia crônica. Sessões semanais de manutenção.', 'active', 'high'),
  ('c1000000-0000-0000-0000-000000000005', 'Elisa Torres',    '32991110005', 'elisa@email.com',   '6eb6f54f-230c-4229-93c1-dffc9ad7c799', 'b1000000-0000-0000-0000-000000000010', 'Tendinite no ombro direito. 2x/semana por 6 semanas.', 'active', 'attention'),
  ('c1000000-0000-0000-0000-000000000006', 'Felipe Rocha',    '32991110006', 'felipe@email.com',  'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'Reabilitação pós-AVC. Sessões diárias.', 'active', 'low'),
  ('c1000000-0000-0000-0000-000000000007', 'Gabriela Nunes',  '32991110007', 'gabi@email.com',    'a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000007', 'Dor lombar crônica. 1x/semana.', 'inactive', 'high'),
  ('c1000000-0000-0000-0000-000000000008', 'Hugo Batista',    '32991110008', 'hugo@email.com',    'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'Lesão no manguito rotador. 3x/semana.', 'active', 'low'),
  ('c1000000-0000-0000-0000-000000000009', 'Isabela Costa',   '32991110009', 'isa@email.com',     'a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'Fibromialgia — protocolo de exercícios progressivos. 2x/semana.', 'pending_followup', 'high'),
  ('c1000000-0000-0000-0000-000000000010', 'João Ribeiro',    '32991110010', 'joao@email.com',    '6eb6f54f-230c-4229-93c1-dffc9ad7c799', 'b1000000-0000-0000-0000-000000000011', 'Reabilitação joelho esquerdo pós-meniscectomia. 3x/semana.', 'active', 'low'),
  ('c1000000-0000-0000-0000-000000000011', 'Karen Oliveira',  '32991110011', 'karen@email.com',   'a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000005', 'Escoliose — fortalecimento core. 2x/semana.', 'active', 'attention'),
  ('c1000000-0000-0000-0000-000000000012', 'Lucas Prado',     '32991110012', 'lucas.p@email.com', '6eb6f54f-230c-4229-93c1-dffc9ad7c799', 'b1000000-0000-0000-0000-000000000012', 'Gonartrose bilateral. Hidroterapia + exercícios. 2x/semana.', 'inactive', 'high');

-- Agendamentos (passado, presente e futuro)
INSERT INTO appointments (patient_id, physiotherapist_id, unit_id, scheduled_at, status, notes) VALUES
  -- Futuros (amanhã)
  ('c1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001', NOW() + INTERVAL '1 day' + TIME '09:00', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001', NOW() + INTERVAL '1 day' + TIME '10:00', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000003','b1000000-0000-0000-0000-000000000006','a1000000-0000-0000-0000-000000000002', NOW() + INTERVAL '1 day' + TIME '11:00', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000004','b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001', NOW() + TIME '09:00', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000005','b1000000-0000-0000-0000-000000000010','6eb6f54f-230c-4229-93c1-dffc9ad7c799', NOW() + TIME '10:30', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000006','b1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001', NOW() + TIME '14:00', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000008','b1000000-0000-0000-0000-000000000003','a1000000-0000-0000-0000-000000000001', NOW() + TIME '15:00', 'scheduled', NULL),
  ('c1000000-0000-0000-0000-000000000010','b1000000-0000-0000-0000-000000000011','6eb6f54f-230c-4229-93c1-dffc9ad7c799', NOW() + TIME '16:00', 'scheduled', NULL),
  -- Passado recente (para relatório semanal)
  ('c1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001', NOW() - INTERVAL '3 days', 'completed', 'Boa evolução na flexão'),
  ('c1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001', NOW() - INTERVAL '3 days', 'completed', 'Manteve protocolo'),
  ('c1000000-0000-0000-0000-000000000003','b1000000-0000-0000-0000-000000000006','a1000000-0000-0000-0000-000000000002', NOW() - INTERVAL '4 days', 'no_show', NULL),
  ('c1000000-0000-0000-0000-000000000004','b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001', NOW() - INTERVAL '5 days', 'no_show', NULL),
  ('c1000000-0000-0000-0000-000000000005','b1000000-0000-0000-0000-000000000010','6eb6f54f-230c-4229-93c1-dffc9ad7c799', NOW() - INTERVAL '2 days', 'completed', 'Progresso lento'),
  ('c1000000-0000-0000-0000-000000000006','b1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001', NOW() - INTERVAL '1 day', 'completed', 'Ótima sessão'),
  ('c1000000-0000-0000-0000-000000000008','b1000000-0000-0000-0000-000000000003','a1000000-0000-0000-0000-000000000001', NOW() - INTERVAL '2 days', 'completed', 'Amplitude de movimento melhorou'),
  ('c1000000-0000-0000-0000-000000000011','b1000000-0000-0000-0000-000000000005','a1000000-0000-0000-0000-000000000002', NOW() - INTERVAL '6 days', 'completed', 'Core mais estável'),
  ('c1000000-0000-0000-0000-000000000010','b1000000-0000-0000-0000-000000000011','6eb6f54f-230c-4229-93c1-dffc9ad7c799', NOW() - INTERVAL '4 days', 'completed', 'Edema reduzindo'),
  -- Agendamentos do mês atual para receita (maio de 2026)
  ('c1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001', '2026-05-03 00:00:00+00', 'completed', NULL),
  ('c1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001', '2026-05-06 00:00:00+00', 'completed', NULL),
  ('c1000000-0000-0000-0000-000000000003','b1000000-0000-0000-0000-000000000006','a1000000-0000-0000-0000-000000000002', '2026-05-09 00:00:00+00', 'completed', NULL),
  ('c1000000-0000-0000-0000-000000000004','b1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001', '2026-05-13 00:00:00+00', 'completed', NULL),
  ('c1000000-0000-0000-0000-000000000005','b1000000-0000-0000-0000-000000000010','6eb6f54f-230c-4229-93c1-dffc9ad7c799', '2026-05-16 00:00:00+00', 'completed', NULL);

-- Sessões (histórico clínico)
INSERT INTO sessions (patient_id, physiotherapist_id, session_date, notes, evolution, attended) VALUES
  ('c1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001', CURRENT_DATE - 10, 'Avaliação inicial. ADM reduzida em 40%.', 'Linha de base estabelecida', true),
  ('c1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001', CURRENT_DATE - 7,  'Exercícios isométricos + crioterapia.', 'Dor EVA 6/10 → 4/10', true),
  ('c1000000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001', CURRENT_DATE - 3,  'Cadeia cinética fechada iniciada.', 'Flexão melhorou 15 graus', true),
  ('c1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 14, 'Avaliação postural + testes neurológicos.', 'Irradiação para MID presente', true),
  ('c1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 7,  'Tração lombar + TENS.', 'Leve melhora na irradiação', true),
  ('c1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 3,  'Mobilização neural + estabilização lombar.', 'Paciente relatou menos dor ao sentar', true),
  ('c1000000-0000-0000-0000-000000000006','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 20, 'Avaliação funcional pós-AVC. Hemiplegia D.', 'Glasgow 14, colaborativo', true),
  ('c1000000-0000-0000-0000-000000000006','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 15, 'FES + treino de marcha assistido.', 'Iniciou deambulação com andador', true),
  ('c1000000-0000-0000-0000-000000000006','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 10, 'Treino de equilíbrio + coordenação fina.', 'Marcha mais segura', true),
  ('c1000000-0000-0000-0000-000000000006','b1000000-0000-0000-0000-000000000002', CURRENT_DATE - 1,  'Treino de atividades da vida diária.', 'Independente para AVDs básicas', true),
  ('c1000000-0000-0000-0000-000000000008','b1000000-0000-0000-0000-000000000003', CURRENT_DATE - 12, 'Avaliação especial do ombro. Força 3/5.', 'Sinal de Neer e Hawkins positivos', true),
  ('c1000000-0000-0000-0000-000000000008','b1000000-0000-0000-0000-000000000003', CURRENT_DATE - 8,  'US terapêutico + fortalecimento manguito.', 'Dor reduziu em abdução', true),
  ('c1000000-0000-0000-0000-000000000008','b1000000-0000-0000-0000-000000000003', CURRENT_DATE - 4,  'Carga progressiva + propriocepção.', 'Ombro estável, força 4/5', true);