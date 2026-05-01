import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/pacientes/$id")({
  component: PacienteDetailPage,
});

interface Patient {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
  treatment_plan: string | null;
  ai_summary: string | null;
  units: { name: string } | null;
  physiotherapists: { name: string } | null;
}

interface SessionRow {
  id: string;
  scheduled_at: string;
  status: string;
  notes: string | null;
  physiotherapist_name: string | null;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  active: { label: "Ativo", className: "bg-green-100 text-green-700 border-green-200" },
  inactive: { label: "Inativo", className: "bg-gray-100 text-gray-600 border-gray-200" },
  pending_followup: { label: "Pendente", className: "bg-orange-100 text-orange-700 border-orange-200" },
};

function PacienteDetailPage() {
  const { id } = Route.useParams();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const { data: p, error } = await supabase
      .from("patients")
      .select("*, units(name), physiotherapists(name)")
      .eq("id", id)
      .maybeSingle();

    if (error || !p) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setPatient(p as Patient);
    if ((p as Patient).ai_summary) {
      setAiResult((p as Patient).ai_summary);
    }

    // Fetch appointments for this patient in the last 3 months
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

    const { data: appts } = await supabase
      .from("appointments")
      .select("id, scheduled_at, status, notes, physiotherapists(name)")
      .eq("patient_id", id)
      .gte("scheduled_at", threeMonthsAgo.toISOString())
      .order("scheduled_at", { ascending: false });

    const mapped: SessionRow[] = (appts ?? []).map((a: any) => ({
      id: a.id,
      scheduled_at: a.scheduled_at,
      status: a.status,
      notes: a.notes,
      physiotherapist_name: a.physiotherapists?.name ?? null,
    }));

    setSessions(mapped);
    setLoading(false);
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);

  async function handleGenerateAI() {
    setAiLoading(true);
    setAiResult(null);
    setAiError(null);
    try {
      const payload = {
        patientId: id,
        patientName: patient?.name,
        sessions: sessions.map((s) => ({
          date: s.scheduled_at,
          status: s.status,
          notes: s.notes,
        })),
      };
      const res = await fetch(
        "https://glzmhpvsgqonuphkbpxv.supabase.co/functions/v1/generate-patient-summary",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();
      if (json.error) {
        setAiError(json.error);
        toast.error("Erro ao gerar resumo IA.");
      } else if (json.summary) {
        setAiResult(json.summary);
        toast.success("Resumo IA gerado!");
        // Persist to patient record
        await supabase
          .from("patients")
          .update({ ai_summary: json.summary })
          .eq("id", id);
      } else {
        setAiError("Resposta inesperada da API.");
      }
    } catch (err) {
      console.error(err);
      setAiError("Falha na comunicação com o servidor.");
      toast.error("Erro ao gerar resumo.");
    } finally {
      setAiLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (notFound || !patient) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
        <p className="text-xl font-semibold">Paciente não encontrado</p>
        <Button variant="outline" className="mt-4" asChild>
          <Link to="/pacientes">← Voltar para lista</Link>
        </Button>
      </div>
    );
  }

  const st = statusConfig[patient.status] ?? { label: patient.status, className: "bg-muted text-muted-foreground" };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link to="/pacientes">← Voltar</Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Ficha do Paciente
        </h1>
      </div>

      {/* Patient info card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle className="text-xl">{patient.name}</CardTitle>
            <Badge variant="outline" className={st.className}>{st.label}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Unidade</dt>
              <dd className="font-medium">{patient.units?.name || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Fisioterapeuta</dt>
              <dd className="font-medium">{patient.physiotherapists?.name || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">WhatsApp</dt>
              <dd className="font-medium">{patient.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium">{patient.email || "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Plano de Tratamento</dt>
              <dd className="font-medium whitespace-pre-wrap">{patient.treatment_plan || "—"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Sessions history */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle>Histórico de Sessões</CardTitle>
            <Button onClick={handleGenerateAI} disabled={aiLoading} size="sm">
              {aiLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              {aiLoading ? "Gerando resumo..." : "Gerar Resumo IA"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {aiError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p className="font-semibold mb-1">Erro</p>
              <p>{aiError}</p>
            </div>
          )}
          {aiResult && (
            <div className="rounded-lg border bg-muted/50 p-4 text-sm">
              <p className="font-semibold text-foreground mb-1">Resumo IA</p>
              <p
                className="text-muted-foreground whitespace-pre-wrap"
                dangerouslySetInnerHTML={{
                  __html: aiResult
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;")
                    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"),
                }}
              />
            </div>
          )}

          {sessions.length === 0 ? (
            <p className="text-muted-foreground text-sm py-6 text-center">
              Nenhuma sessão nos últimos 3 meses.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Fisioterapeuta</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Notas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s) => {
                    const attended = s.status === "completed";
                    return (
                      <TableRow key={s.id}>
                        <TableCell className="whitespace-nowrap">
                          {new Date(s.scheduled_at).toLocaleDateString("pt-BR")}
                        </TableCell>
                        <TableCell>{s.physiotherapist_name || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              attended
                                ? "bg-green-100 text-green-700 border-green-200"
                                : "bg-red-100 text-red-700 border-red-200"
                            }
                          >
                            {attended ? "Compareceu" : "Não compareceu"}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate">
                          {s.notes || "—"}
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
    </div>
  );
}
