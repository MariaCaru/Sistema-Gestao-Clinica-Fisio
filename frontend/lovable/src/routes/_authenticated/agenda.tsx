import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  format,
  addDays,
  subDays,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarIcon, Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export const Route = createFileRoute("/_authenticated/agenda")({
  component: AgendaPage,
});

// ── Types ──────────────────────────────────────────────
interface Appointment {
  id: string;
  scheduled_at: string;
  status: string;
  patient_id: string;
  physiotherapist_id: string | null;
  unit_id: string | null;
  notes: string | null;
  patients: { name: string } | null;
  physiotherapists: { name: string } | null;
}

interface Unit { id: string; name: string; }
interface Physio { id: string; name: string; unit_id?: string | null; units?: { name: string } | null; }
interface PatientOption { id: string; name: string; }

const WORK_HOURS = Array.from({ length: 11 }, (_, i) => i + 8); // 08–18

const statusCfg: Record<string, { label: string; cls: string }> = {
  scheduled:  { label: "Agendado",      cls: "bg-blue-100 text-blue-700 border-blue-200" },
  completed:  { label: "✅ Compareceu", cls: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  no_show:    { label: "❌ Faltou",     cls: "bg-red-100 text-red-700 border-red-200" },
  cancelled:  { label: "Cancelado",     cls: "bg-gray-100 text-gray-500 border-gray-200" },
};

// ── Helpers ────────────────────────────────────────────
function fmtDate(d: Date) {
  return format(d, "EEEE, dd 'de' MMMM", { locale: ptBR });
}
function toIsoDate(d: Date) {
  return format(d, "yyyy-MM-dd");
}
/** Extract HH from a timestamptz string */
function getHour(scheduled_at: string): string {
  const d = new Date(scheduled_at);
  return String(d.getHours()).padStart(2, "0");
}
/** Extract HH:mm from a timestamptz string */
function getTime(scheduled_at: string): string {
  const d = new Date(scheduled_at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
/** Check if a timestamptz falls on a given date (local time) */
function isOnDate(scheduled_at: string, date: Date): boolean {
  const d = new Date(scheduled_at);
  return d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth() && d.getDate() === date.getDate();
}

// ── Main Component ────────────────────────────────────
function AgendaPage() {
  const [view, setView] = useState<"day" | "week" | "month">("day");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<Unit[]>([]);
  const [physios, setPhysios] = useState<Physio[]>([]);
  const [unitFilter, setUnitFilter] = useState("all");
  const [physioFilter, setPhysioFilter] = useState("all");

  // New appointment modal
  const [modalOpen, setModalOpen] = useState(false);

  // Load reference data once
  useEffect(() => {
    Promise.all([
      supabase.from("units").select("id, name").order("name"),
      supabase.from("physiotherapists").select("*, units(name)").order("name"),
    ]).then(([u, p]) => {
      if (u.error) console.error("Erro ao carregar unidades:", u.error);
      if (p.error) console.error("Erro ao carregar fisioterapeutas:", p.error);
      setUnits((u.data as Unit[]) ?? []);
      setPhysios((p.data as Physio[]) ?? []);
    });
  }, []);

  // Load appointments for the visible range
  const dateRange = useMemo(() => {
    if (view === "day") {
      const dayStart = toIsoDate(currentDate) + "T00:00:00";
      const dayEnd = toIsoDate(currentDate) + "T23:59:59";
      return { start: dayStart, end: dayEnd };
    }
    if (view === "month") {
      const ms = startOfMonth(currentDate);
      const me = endOfMonth(currentDate);
      // expand to full visible grid (Mon-Sun)
      const gs = startOfWeek(ms, { weekStartsOn: 1 });
      const ge = endOfWeek(me, { weekStartsOn: 1 });
      return { start: toIsoDate(gs) + "T00:00:00", end: toIsoDate(ge) + "T23:59:59" };
    }
    const ws = startOfWeek(currentDate, { weekStartsOn: 1 });
    const we = endOfWeek(currentDate, { weekStartsOn: 1 });
    return { start: toIsoDate(ws) + "T00:00:00", end: toIsoDate(we) + "T23:59:59" };
  }, [view, currentDate]);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("appointments")
      .select("*, patients(name), physiotherapists(name)")
      .gte("scheduled_at", dateRange.start)
      .lte("scheduled_at", dateRange.end)
      .order("scheduled_at", { ascending: true });
    setAppointments((data as Appointment[]) ?? []);
    setLoading(false);
  }, [dateRange]);

  useEffect(() => { loadAppointments(); }, [loadAppointments]);

  // Filtered
  const filtered = useMemo(() => {
    let list = appointments;
    if (unitFilter !== "all") list = list.filter((a) => a.unit_id === unitFilter);
    if (physioFilter !== "all") list = list.filter((a) => a.physiotherapist_id === physioFilter);
    return list;
  }, [appointments, unitFilter, physioFilter]);

  // Navigate
  function prev() {
    setCurrentDate((d) => view === "day" ? subDays(d, 1) : view === "week" ? subDays(d, 7) : subMonths(d, 1));
  }
  function next() {
    setCurrentDate((d) => view === "day" ? addDays(d, 1) : view === "week" ? addDays(d, 7) : addMonths(d, 1));
  }
  function goToday() { setCurrentDate(new Date()); }

  // Update a single appointment in local state (after marking attendance)
  const updateAppointmentLocal = useCallback((id: string, status: string) => {
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
  }, []);


  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Agenda</h1>
          <p className="mt-1 text-muted-foreground capitalize">{fmtDate(currentDate)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setModalOpen(true)}>+ Novo Agendamento</Button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={prev}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={goToday}>Hoje</Button>
          <Button variant="outline" size="icon" onClick={next}><ChevronRight className="h-4 w-4" /></Button>

          <Tabs value={view} onValueChange={(v) => setView(v as "day" | "week" | "month")} className="ml-2">
            <TabsList>
              <TabsTrigger value="day">Dia</TabsTrigger>
              <TabsTrigger value="week">Semana</TabsTrigger>
              <TabsTrigger value="month">Mês</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="flex gap-2">
          <Select value={unitFilter} onValueChange={setUnitFilter}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Unidade" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas unidades</SelectItem>
              {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={physioFilter} onValueChange={setPhysioFilter}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Fisioterapeuta" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {physios.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      ) : view === "day" ? (
        <DayView appointments={filtered} date={currentDate} onUpdate={updateAppointmentLocal} />
      ) : view === "week" ? (
        <WeekView appointments={filtered} date={currentDate} onUpdate={updateAppointmentLocal} />
      ) : (
        <MonthView
          appointments={filtered}
          date={currentDate}
          onSelectDay={(d) => { setCurrentDate(d); setView("day"); }}
        />
      )}

      {/* New Appointment Modal */}
      <NewAppointmentModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        units={units}
        physios={physios}
        defaultDate={currentDate}
        onSaved={loadAppointments}
      />
    </div>
  );
}

// ── Day View ────────────────────────────────────────
function DayView({
  appointments,
  date,
  onUpdate,
}: {
  appointments: Appointment[];
  date: Date;
  onUpdate: (id: string, status: string) => void;
}) {
  const dayAppts = appointments.filter((a) => isOnDate(a.scheduled_at, date));

  return (
    <Card>
      <CardContent className="p-0 divide-y">
        {WORK_HOURS.map((hour) => {
          const hourStr = String(hour).padStart(2, "0");
          const items = dayAppts.filter((a) => getHour(a.scheduled_at) === hourStr);
          return (
            <div key={hour} className="flex min-h-[3.5rem]">
              <div className="w-16 shrink-0 border-r bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground">
                {hourStr}:00
              </div>
              <div className="flex-1 px-3 py-2 space-y-1">
                {items.length === 0 ? (
                  <span className="text-xs text-muted-foreground/40">—</span>
                ) : (
                  items.map((a) => (
                    <AppointmentCard key={a.id} appointment={a} onUpdate={onUpdate} />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

// ── Week View ────────────────────────────────────────
function WeekView({
  appointments,
  date,
  onUpdate,
}: {
  appointments: Appointment[];
  date: Date;
  onUpdate: (id: string, status: string) => void;
}) {
  const ws = startOfWeek(date, { weekStartsOn: 1 });
  const we = endOfWeek(date, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: ws, end: we });

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {days.map((day) => {
        const dayAppts = appointments
          .filter((a) => isOnDate(a.scheduled_at, day))
          .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
        const isToday = isSameDay(day, new Date());
        return (
          <Card key={toIsoDate(day)} className={cn(isToday && "ring-2 ring-primary/30")}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium capitalize">
                {format(day, "EEEE dd/MM", { locale: ptBR })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {dayAppts.length === 0 ? (
                <p className="text-xs text-muted-foreground">Sem agendamentos</p>
              ) : (
                dayAppts.map((a) => (
                  <AppointmentCard key={a.id} appointment={a} compact onUpdate={onUpdate} />
                ))
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ── Month View ────────────────────────────────────────
function MonthView({
  appointments,
  date,
  onSelectDay,
}: {
  appointments: Appointment[];
  date: Date;
  onSelectDay: (d: Date) => void;
}) {
  const ms = startOfMonth(date);
  const me = endOfMonth(date);
  const gridStart = startOfWeek(ms, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(me, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const weekdayLabels = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  return (
    <Card>
      <CardContent className="p-3">
        <div className="grid grid-cols-7 gap-1 mb-2">
          {weekdayLabels.map((w) => (
            <div key={w} className="text-center text-xs font-semibold text-muted-foreground py-1">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((day) => {
            const dayAppts = appointments
              .filter((a) => isOnDate(a.scheduled_at, day))
              .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
            const inMonth = isSameMonth(day, date);
            const isToday = isSameDay(day, new Date());
            const visible = dayAppts.slice(0, 3);
            const more = dayAppts.length - visible.length;
            return (
              <button
                key={toIsoDate(day)}
                type="button"
                onClick={() => onSelectDay(day)}
                className={cn(
                  "min-h-[6.5rem] rounded-md border p-1.5 text-left transition-colors hover:bg-accent/40 focus:outline-none focus:ring-2 focus:ring-primary/40",
                  !inMonth && "bg-muted/30 text-muted-foreground/60",
                  isToday && "ring-2 ring-primary/50",
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={cn("text-xs font-medium", isToday && "text-primary")}>
                    {format(day, "d")}
                  </span>
                  {dayAppts.length > 0 && (
                    <span className="text-[10px] text-muted-foreground">
                      {dayAppts.length}
                    </span>
                  )}
                </div>
                <div className="space-y-0.5">
                  {visible.map((a) => {
                    const st = statusCfg[a.status];
                    return (
                      <div
                        key={a.id}
                        className={cn(
                          "truncate rounded px-1 py-0.5 text-[10px] border",
                          st?.cls ?? "bg-muted text-muted-foreground border-muted",
                        )}
                        title={`${getTime(a.scheduled_at)} ${a.patients?.name ?? ""}`}
                      >
                        <span className="font-mono mr-1">{getTime(a.scheduled_at)}</span>
                        {a.patients?.name ?? "Paciente"}
                      </div>
                    );
                  })}
                  {more > 0 && (
                    <div className="text-[10px] text-muted-foreground pl-1">+{more} mais</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Appointment Card ────────────────────────────────

function AppointmentCard({
  appointment: a,
  compact,
  onUpdate,
}: {
  appointment: Appointment;
  compact?: boolean;
  onUpdate: (id: string, status: string) => void;
}) {
  const st = statusCfg[a.status] ?? { label: a.status, cls: "bg-muted text-muted-foreground" };
  const time = getTime(a.scheduled_at);
  const [busy, setBusy] = useState<null | "completed" | "no_show">(null);

  const isAttended = a.status === "completed";
  const isNoShow = a.status === "no_show";
  const showActions = !isAttended && !isNoShow;

  async function mark(next: "completed" | "no_show") {
    setBusy(next);
    const patientName = a.patients?.name ?? "paciente";
    try {
      const { error: updErr } = await supabase
        .from("appointments")
        .update({ status: next })
        .eq("id", a.id);
      if (updErr) throw updErr;

      // Update local state immediately so buttons disappear and badge/colors swap.
      onUpdate(a.id, next);

      if (next === "completed") {
        toast.success(`Comparecimento confirmado para ${patientName}`);
      } else {
        toast.success(`Falta registrada para ${patientName}`);
      }

      // Session insert is best-effort and must not block the UI update.
      const { error: sessErr } = await supabase.from("sessions").insert({
        patient_id: a.patient_id,
        appointment_id: a.id,
        attended: next === "completed",
        session_date: new Date().toISOString(),
        notes:
          next === "completed"
            ? "Confirmado pela recepcionista"
            : "Falta registrada automaticamente",
      });
      if (sessErr) {
        console.error("Falha ao registrar sessão:", sessErr);
        toast.error("Status atualizado, mas falhou ao registrar sessão", {
          description: sessErr.message,
        });
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Erro ao atualizar agendamento", { description: err?.message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md border px-3 py-1.5",
        compact ? "text-xs" : "text-sm",
        isAttended && "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900",
        isNoShow && "bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-900",
      )}
    >
      <span className="font-mono text-muted-foreground shrink-0">{time}</span>
      <span className="font-medium truncate">{a.patients?.name ?? "Paciente"}</span>
      {!compact && (
        <span className="text-muted-foreground truncate hidden sm:inline">
          • {a.physiotherapists?.name ?? "—"}
        </span>
      )}

      <div className="ml-auto flex items-center gap-1.5 shrink-0">
        {showActions ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
              disabled={busy !== null}
              onClick={() => mark("completed")}
              title="Confirmar Comparecimento"
            >
              <Check className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Confirmar</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[11px] border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/40"
              disabled={busy !== null}
              onClick={() => mark("no_show")}
              title="Marcar como Falta"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Falta</span>
            </Button>
          </>
        ) : (
          <Badge variant="outline" className={cn("text-[10px]", st.cls)}>
            {st.label}
          </Badge>
        )}
      </div>
    </div>
  );
}

// ── New Appointment Modal ────────────────────────────
function NewAppointmentModal({
  open,
  onOpenChange,
  units,
  physios,
  defaultDate,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  units: Unit[];
  physios: Physio[];
  defaultDate: Date;
  onSaved: () => void;
}) {
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [patientSearch, setPatientSearch] = useState("");
  const [selectedPatient, setSelectedPatient] = useState("");
  const [selectedPhysio, setSelectedPhysio] = useState("");
  const [selectedUnit, setSelectedUnit] = useState("");
  const [date, setDate] = useState<Date>(defaultDate);
  const [time, setTime] = useState("09:00");
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Load patients for search
  useEffect(() => {
    if (!open) return;
    supabase.from("patients").select("id, name").order("name").then(({ data }) => {
      setPatients((data as PatientOption[]) ?? []);
    });
    setSelectedPatient("");
    setSelectedPhysio("");
    setSelectedUnit("");
    setDate(defaultDate);
    setTime("09:00");
    setErrors({});
  }, [open, defaultDate]);

  const filteredPatients = useMemo(() => {
    if (!patientSearch) return patients;
    const q = patientSearch.toLowerCase();
    return patients.filter((p) => p.name.toLowerCase().includes(q));
  }, [patients, patientSearch]);

  // Filter physios by unit (fallback to all if filter yields none)
  const filteredPhysios = useMemo(() => {
    if (!selectedUnit || selectedUnit === "all") return physios;
    const matched = physios.filter((p) => p.unit_id === selectedUnit);
    return matched.length > 0 ? matched : physios;
  }, [physios, selectedUnit]);

  function validate() {
    const e: Record<string, string> = {};
    if (!selectedPatient) e.patient = "Selecione um paciente";
    if (!selectedPhysio) e.physio = "Selecione um fisioterapeuta";
    if (!date) e.date = "Selecione uma data";
    if (!time) e.time = "Informe o horário";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true);

    // Build ISO 8601 timestamptz for scheduled_at
    const dateStr = toIsoDate(date);
    const scheduled_at = `${dateStr}T${time}:00-03:00`;

    const { error } = await supabase.from("appointments").insert({
      patient_id: selectedPatient,
      physiotherapist_id: selectedPhysio || null,
      unit_id: selectedUnit || null,
      scheduled_at,
      status: "scheduled",
      notes: null,
    });
    setSaving(false);
    if (error) {
      console.error(error);
      toast.error("Erro ao agendar", { description: error.message });
      return;
    }
    toast.success("Agendamento criado!");
    onOpenChange(false);
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo Agendamento</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          {/* Patient with search */}
          <div className="space-y-1.5">
            <Label>Paciente *</Label>
            <Select value={selectedPatient} onValueChange={setSelectedPatient}>
              <SelectTrigger><SelectValue placeholder="Selecione o paciente" /></SelectTrigger>
              <SelectContent>
                <div className="px-2 pb-1.5">
                  <Input
                    placeholder="Buscar paciente..."
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                    className="h-8"
                  />
                </div>
                {filteredPatients.length === 0 ? (
                  <div className="px-2 py-4 text-center text-sm text-muted-foreground">Nenhum paciente encontrado</div>
                ) : (
                  filteredPatients.slice(0, 50).map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {errors.patient && <p className="text-xs text-destructive">{errors.patient}</p>}
          </div>

          {/* Unit & Physio */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Unidade</Label>
              <Select value={selectedUnit} onValueChange={setSelectedUnit}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Fisioterapeuta *</Label>
              <Select value={selectedPhysio} onValueChange={setSelectedPhysio}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {filteredPhysios.length === 0 ? (
                    <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                      Nenhum fisioterapeuta cadastrado
                    </div>
                  ) : (
                    filteredPhysios.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}{p.units?.name ? ` — ${p.units.name}` : ""}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {errors.physio && <p className="text-xs text-destructive">{errors.physio}</p>}
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Data *</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "dd/MM/yyyy") : "Selecione"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => d && setDate(d)}
                    initialFocus
                    className="p-3 pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              {errors.date && <p className="text-xs text-destructive">{errors.date}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Horário *</Label>
              <Select value={time} onValueChange={setTime}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {WORK_HOURS.flatMap((h) =>
                    [0, 30].map((m) => {
                      const v = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
                      return <SelectItem key={v} value={v}>{v}</SelectItem>;
                    })
                  )}
                </SelectContent>
              </Select>
              {errors.time && <p className="text-xs text-destructive">{errors.time}</p>}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Salvando..." : "Agendar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
