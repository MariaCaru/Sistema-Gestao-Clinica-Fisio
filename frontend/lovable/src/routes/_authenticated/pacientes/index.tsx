import { createFileRoute, Link } from "@tanstack/react-router";
import { Eye, Pencil } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PatientFormModal, type PatientFormData } from "@/components/PatientFormModal";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/pacientes/")({
  component: PacientesPage,
});

interface Patient {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
  unit_id: string | null;
  physiotherapist_id: string | null;
  treatment_plan: string | null;
  churn_risk: string | null;
  units: { name: string } | null;
  physiotherapists: { name: string } | null;
}

interface Unit {
  id: string;
  name: string;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  active: { label: "Ativo", className: "bg-green-100 text-green-700 border-green-200" },
  inactive: { label: "Inativo", className: "bg-gray-100 text-gray-600 border-gray-200" },
  pending_followup: { label: "Pendente", className: "bg-orange-100 text-orange-700 border-orange-200" },
};

type ChurnRisk = "low" | "attention" | "high" | "error";

const churnConfig: Record<ChurnRisk, { label: string; className: string }> = {
  low: { label: "Baixo risco", className: "bg-green-100 text-green-700 border-green-200" },
  attention: { label: "Atenção", className: "bg-yellow-100 text-yellow-700 border-yellow-200" },
  high: { label: "Alto risco", className: "bg-red-100 text-red-700 border-red-200" },
  error: { label: "Erro", className: "bg-gray-100 text-gray-500 border-gray-200" },
};

interface AppointmentRow {
  patient_id: string;
  scheduled_at: string;
  status: string;
}

function calcChurnRisk(patientId: string, appointments: AppointmentRow[]): ChurnRisk {
  const now = new Date();
  const sixtyDaysAgo = new Date(now);
  sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const patientAppts = appointments.filter((a) => a.patient_id === patientId);
  const recentAppts = patientAppts.filter((a) => new Date(a.scheduled_at) >= sixtyDaysAgo);

  const completed = patientAppts
    .filter((a) => a.status === "completed")
    .map((a) => new Date(a.scheduled_at).getTime());
  const lastSession = completed.length ? new Date(Math.max(...completed)) : null;

  if (!lastSession || lastSession < thirtyDaysAgo) return "high";

  if (recentAppts.length > 0) {
    const attended = recentAppts.filter((a) => a.status === "completed").length;
    if (attended / recentAppts.length < 0.5) return "attention";
  }

  return "low";
}

function computeStats(patientId: string, appointments: AppointmentRow[]) {
  const now = new Date();
  const sixtyDaysAgo = new Date(now);
  sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

  const patientAppts = appointments.filter((a) => a.patient_id === patientId);
  const recentAppts = patientAppts.filter((a) => new Date(a.scheduled_at) >= sixtyDaysAgo);

  const completed = patientAppts
    .filter((a) => a.status === "completed")
    .map((a) => new Date(a.scheduled_at).getTime());
  const lastSessionDate = completed.length ? new Date(Math.max(...completed)) : null;

  const lastSessionDaysAgo = lastSessionDate
    ? Math.floor((now.getTime() - lastSessionDate.getTime()) / (1000 * 60 * 60 * 24))
    : 999;

  const noShows = recentAppts.filter((a) => a.status === "no_show").length;
  const noShowRate = recentAppts.length > 0 ? noShows / recentAppts.length : 0;

  return { lastSessionDaysAgo, noShowRate, totalSessions: completed.length };
}

const EDGE_FN_URL = "https://glzmhpvsgqonuphkbpxv.supabase.co/functions/v1/classify-churn-risk";
const EDGE_FN_AUTH =
  "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdsem1ocHZzZ3FvbnVwaGticHh2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc1MTE5NDIsImV4cCI6MjA5MzA4Nzk0Mn0.-uwdjL_Nsi5_WegNqUl-0s5YWq225AC6D58r-TB1Ye4";

function PacientesPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // AI churn state
  const [aiChurnMap, setAiChurnMap] = useState<Record<string, ChurnRisk>>({});
  const [churnUpdating, setChurnUpdating] = useState(false);
  const [churnProgress, setChurnProgress] = useState({ current: 0, total: 0 });

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<PatientFormData | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
    const [patientsRes, unitsRes, apptsRes] = await Promise.all([
      supabase.from("patients").select("*, units(name), physiotherapists(name)"),
      supabase.from("units").select("id, name"),
      supabase.from("appointments").select("patient_id, scheduled_at, status").gte("scheduled_at", sixtyDaysAgo.toISOString()),
    ]);
    const loadedPatients = (patientsRes.data as Patient[]) ?? [];
    setPatients(loadedPatients);
    setUnits((unitsRes.data as Unit[]) ?? []);
    setAppointments((apptsRes.data as AppointmentRow[]) ?? []);

    // Initialize AI churn map from DB field
    const map: Record<string, ChurnRisk> = {};
    for (const p of loadedPatients) {
      if (p.churn_risk && (p.churn_risk === "low" || p.churn_risk === "attention" || p.churn_risk === "high")) {
        map[p.id] = p.churn_risk as ChurnRisk;
      }
    }
    setAiChurnMap(map);

    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filtered = useMemo(() => {
    let list = patients;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.email?.toLowerCase().includes(q) ||
          p.phone?.includes(q)
      );
    }
    if (unitFilter !== "all") list = list.filter((p) => p.unit_id === unitFilter);
    if (statusFilter !== "all") list = list.filter((p) => p.status === statusFilter);
    return list;
  }, [patients, search, unitFilter, statusFilter]);

  async function updateChurnRisks() {
    if (churnUpdating) return;
    setChurnUpdating(true);
    const total = patients.length;
    setChurnProgress({ current: 0, total });

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // Calls the edge function with auto-retry on rate-limit responses.
    async function callWithRetry(body: unknown, maxRetries = 4): Promise<Response> {
      let attempt = 0;
      while (true) {
        const res = await fetch(EDGE_FN_URL, {
          method: "POST",
          headers: {
            Authorization: EDGE_FN_AUTH,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });

        if (res.ok) return res;

        // Peek body to detect rate-limit (Groq returns 400 with "Rate limit reached")
        const text = await res.clone().text().catch(() => "");
        const isRateLimit =
          res.status === 429 ||
          /rate limit/i.test(text) ||
          /try again in/i.test(text);

        if (!isRateLimit || attempt >= maxRetries) return res;

        // Try to extract "try again in X.XXs" from Groq message
        const m = text.match(/try again in ([\d.]+)\s*s/i);
        const suggested = m ? Math.ceil(parseFloat(m[1]) * 1000) : 0;
        const backoff = Math.max(suggested, 1500 * Math.pow(2, attempt));
        console.warn(`[churn] rate-limited, retrying in ${backoff}ms (attempt ${attempt + 1})`);
        await sleep(backoff);
        attempt++;
      }
    }

    for (let i = 0; i < patients.length; i++) {
      const p = patients[i];
      setChurnProgress({ current: i + 1, total });

      const stats = computeStats(p.id, appointments);
      const body = {
        patients: [{ patientId: p.id, patientName: p.name, stats }],
      };

      console.log("[churn] POST", EDGE_FN_URL, body);

      try {
        const res = await callWithRetry(body);

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          console.error(`Churn fetch error: ${res.status} ${errText}`);
          setAiChurnMap((prev) => ({ ...prev, [p.id]: "error" }));
        } else {
          const json = await res.json();
          const first = Array.isArray(json?.results) ? json.results[0] : null;
          const risk = (first?.risk ?? json?.risk) as string | undefined;

          if (risk === "baixo" || risk === "low") {
            setAiChurnMap((prev) => ({ ...prev, [p.id]: "low" }));
          } else if (risk === "atenção" || risk === "atencao" || risk === "attention") {
            setAiChurnMap((prev) => ({ ...prev, [p.id]: "attention" }));
          } else if (risk === "alto" || risk === "high") {
            setAiChurnMap((prev) => ({ ...prev, [p.id]: "high" }));
          } else {
            setAiChurnMap((prev) => ({ ...prev, [p.id]: "error" }));
          }
        }
      } catch (err) {
        console.error(`Churn fetch error for ${p.name}:`, err);
        setAiChurnMap((prev) => ({ ...prev, [p.id]: "error" }));
      }

      // Throttle between patients to stay under Groq's 6000 TPM limit
      if (i < patients.length - 1) await sleep(1200);
    }

    setChurnUpdating(false);
    toast.success("Risco de churn atualizado para todos os pacientes!");
  }

  function openNew() {
    setEditingPatient(null);
    setModalOpen(true);
  }

  function openEdit(p: Patient) {
    setEditingPatient({
      id: p.id,
      name: p.name ?? "",
      phone: p.phone ?? "",
      email: p.email ?? "",
      unit_id: p.unit_id ?? "",
      physiotherapist_id: p.physiotherapist_id ?? "",
      treatment_plan: p.treatment_plan ?? "",
      status: p.status ?? "active",
    });
    setModalOpen(true);
  }

  function getChurnForPatient(p: Patient): ChurnRisk {
    if (aiChurnMap[p.id]) return aiChurnMap[p.id];
    return calcChurnRisk(p.id, appointments);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Pacientes</h1>
          <p className="mt-1 text-muted-foreground">Gerencie os pacientes da clínica.</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={updateChurnRisks}
            disabled={churnUpdating || loading}
          >
            {churnUpdating
              ? `Atualizando ${churnProgress.current}/${churnProgress.total}...`
              : "🤖 Atualizar Risco de Churn"}
          </Button>
          <Button onClick={openNew}>+ Novo Paciente</Button>
        </div>
      </div>

      {churnUpdating && (
        <Progress value={(churnProgress.current / churnProgress.total) * 100} className="h-2" />
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          placeholder="Buscar por nome, email ou telefone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <Select value={unitFilter} onValueChange={setUnitFilter}>
          <SelectTrigger className="sm:w-48">
            <SelectValue placeholder="Unidade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as unidades</SelectItem>
            {units.map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="sm:w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Ativo</SelectItem>
            <SelectItem value="inactive">Inativo</SelectItem>
            <SelectItem value="pending_followup">Pendente</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <p className="text-lg font-medium">Nenhum paciente encontrado</p>
              <p className="text-sm mt-1">Tente ajustar os filtros ou o termo de busca.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-bold text-foreground">Nome</TableHead>
                    <TableHead className="font-bold text-foreground">WhatsApp</TableHead>
                    <TableHead className="font-bold text-foreground">Unidade</TableHead>
                    <TableHead className="font-bold text-foreground">Fisioterapeuta</TableHead>
                    <TableHead className="font-bold text-foreground">Status</TableHead>
                    <TableHead className="font-bold text-foreground">Risco de Churn</TableHead>
                    <TableHead className="font-bold text-foreground text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p) => {
                    const st = statusConfig[p.status] ?? { label: p.status, className: "bg-muted text-muted-foreground" };
                    const churn = getChurnForPatient(p);
                    const churnCfg = churnConfig[churn];
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell>{p.phone || "—"}</TableCell>
                        <TableCell>{p.units?.name || "—"}</TableCell>
                        <TableCell>{p.physiotherapists?.name || "—"}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={st.className}>{st.label}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={churnCfg.className}>{churnCfg.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <Button variant="outline" size="sm" asChild>
                            <Link to="/pacientes/$id" params={{ id: p.id }}>
                              <Eye className="h-4 w-4" />
                              Ver ficha
                            </Link>
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                            <Pencil className="h-4 w-4" />
                            Editar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Patient Form Modal (create & edit) */}
      <PatientFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        patient={editingPatient}
        onSaved={loadData}
      />
    </div>
  );
}
