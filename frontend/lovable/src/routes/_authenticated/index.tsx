import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const Route = createFileRoute("/_authenticated/")({
  component: DashboardPage,
});

interface DashboardData {
  activePatientsCount: number;
  todayAppointmentsCount: number;
  noShowRate: number;
  monthRevenue: number;
}

function useDashboardData() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const now = new Date();
        const todayStart = now.toISOString().split("T")[0] + "T00:00:00";
        const todayEnd = now.toISOString().split("T")[0] + "T23:59:59";
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const firstDayNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();

        // 1) Active patients
        const { count: activePatientsCount } = await supabase
          .from("patients")
          .select("*", { count: "exact", head: true })
          .eq("status", "active");

        // 2) Today's appointments (scheduled_at is timestamptz)
        const { count: todayAppointmentsCount } = await supabase
          .from("appointments")
          .select("*", { count: "exact", head: true })
          .gte("scheduled_at", todayStart)
          .lte("scheduled_at", todayEnd);

        // 3) No-show rate (last 30 days)
        const { count: noShowCount } = await supabase
          .from("appointments")
          .select("*", { count: "exact", head: true })
          .eq("status", "no_show")
          .gte("scheduled_at", thirtyDaysAgo);

        const { count: totalRecentCount } = await supabase
          .from("appointments")
          .select("*", { count: "exact", head: true })
          .gte("scheduled_at", thirtyDaysAgo);

        const noShowRate =
          totalRecentCount && totalRecentCount > 0
            ? ((noShowCount ?? 0) / totalRecentCount) * 100
            : 0;

        // 4) Month revenue — completed appointments in current month × R$ 180
        const { count: completedCount, data: completedData } = await supabase
          .from("appointments")
          .select("*", { count: "exact" })
          .eq("status", "completed")
          .gte("scheduled_at", firstDayOfMonth)
          .lt("scheduled_at", firstDayNextMonth);

        console.log("[Dashboard] Receita do mês — completed appointments:", {
          count: completedCount,
          data: completedData,
          range: { firstDayOfMonth, firstDayNextMonth },
        });

        const monthRevenue = (completedCount ?? 0) * 180;

        setData({
          activePatientsCount: activePatientsCount ?? 0,
          todayAppointmentsCount: todayAppointmentsCount ?? 0,
          noShowRate,
          monthRevenue,
        });
      } catch (err) {
        console.error("Erro ao carregar dashboard:", err);
        setData({
          activePatientsCount: 0,
          todayAppointmentsCount: 0,
          noShowRate: 0,
          monthRevenue: 0,
        });
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  return { data, loading };
}

interface MonthlyByUnitRow {
  month: string;
  [unitName: string]: string | number;
}

const BAR_COLORS = [
  "#2563eb", // azul
  "#16a34a", // verde
  "#ea580c", // laranja
  "#9333ea", // roxo
  "#dc2626", // vermelho
  "#0891b2", // ciano
];

const MONTH_LABELS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

function useMonthlyAppointmentsByUnit() {
  const [rows, setRows] = useState<MonthlyByUnitRow[]>([]);
  const [units, setUnits] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const now = new Date();
        // Last 3 months: current month + 2 previous
        const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
        // End of current month (exclusive upper bound = first day of next month)
        const endExclusive = new Date(now.getFullYear(), now.getMonth() + 1, 1);

        const { data, error } = await supabase
          .from("appointments")
          .select("scheduled_at, units(name)")
          .gte("scheduled_at", start.toISOString())
          .lt("scheduled_at", endExclusive.toISOString());

        if (error) throw error;

        // Build skeleton of last 3 months in order
        const months: { key: string; label: string }[] = [];
        for (let i = 2; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          const label = `${MONTH_LABELS[d.getMonth()]} ${d.getFullYear()}`;
          months.push({ key, label });
        }

        const unitSet = new Set<string>();
        const counts: Record<string, Record<string, number>> = {};
        months.forEach((m) => (counts[m.key] = {}));

        for (const a of (data ?? []) as any[]) {
          const d = new Date(a.scheduled_at);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          if (!counts[key]) continue;
          const unitName = a.units?.name ?? "Sem unidade";
          unitSet.add(unitName);
          counts[key][unitName] = (counts[key][unitName] ?? 0) + 1;
        }

        const unitList = Array.from(unitSet).sort();
        const result: MonthlyByUnitRow[] = months.map((m) => {
          const row: MonthlyByUnitRow = { month: m.label };
          unitList.forEach((u) => {
            row[u] = counts[m.key][u] ?? 0;
          });
          return row;
        });

        setUnits(unitList);
        setRows(result);
      } catch (err) {
        console.error("Erro ao carregar gráfico:", err);
        setRows([]);
        setUnits([]);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return { rows, units, loading };
}

function DashboardPage() {
  const { data, loading } = useDashboardData();
  const { rows: chartRows, units: chartUnits, loading: chartLoading } =
    useMonthlyAppointmentsByUnit();

  const hasChartData = useMemo(
    () =>
      chartUnits.length > 0 &&
      chartRows.some((r) => chartUnits.some((u) => Number(r[u]) > 0)),
    [chartRows, chartUnits],
  );

  const cards = [
    {
      label: "Pacientes Ativos",
      value: data ? String(data.activePatientsCount) : "0",
      desc: "Com status ativo",
      color: "text-blue-600",
    },
    {
      label: "Agendamentos Hoje",
      value: data ? String(data.todayAppointmentsCount) : "0",
      desc: "Sessões do dia",
      color: "text-green-600",
    },
    {
      label: "Taxa de No-Show",
      value: data ? `${data.noShowRate.toFixed(1)}%` : "0%",
      desc: "Últimos 30 dias",
      color: "text-orange-600",
    },
    {
      label: "Receita do Mês",
      value: data
        ? `R$ ${data.monthRevenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
        : "R$ 0,00",
      desc: "Sessões realizadas × R$ 180",
      color: "text-emerald-600",
    },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-foreground">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">
        Bem-vindo ao painel de gestão da clínica.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">{card.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Gráfico: agendamentos mensais por unidade */}
      <div className="mt-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Agendamentos por mês e unidade (últimos 3 meses)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {chartLoading ? (
              <Skeleton className="h-72 w-full" />
            ) : !hasChartData ? (
              <div className="flex h-72 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                Sem dados disponíveis
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--background))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {chartUnits.map((unit, i) => (
                      <Bar
                        key={unit}
                        dataKey={unit}
                        fill={BAR_COLORS[i % BAR_COLORS.length]}
                        radius={[4, 4, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
