import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface PatientFormData {
  id?: string;
  name: string;
  phone: string;
  email: string;
  unit_id: string;
  physiotherapist_id: string;
  treatment_plan: string;
  status: string;
}

interface Unit {
  id: string;
  name: string;
}

interface Physio {
  id: string;
  name: string;
}

interface PatientFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient?: PatientFormData | null;
  onSaved: () => void;
}

const EMPTY_FORM: PatientFormData = {
  name: "",
  phone: "",
  email: "",
  unit_id: "",
  physiotherapist_id: "",
  treatment_plan: "",
  status: "active",
};

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function PatientFormModal({ open, onOpenChange, patient, onSaved }: PatientFormModalProps) {
  const isEdit = !!patient?.id;
  const [form, setForm] = useState<PatientFormData>(EMPTY_FORM);
  const [units, setUnits] = useState<Unit[]>([]);
  const [physios, setPhysios] = useState<Physio[]>([]);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Load units & physios
  useEffect(() => {
    if (!open) return;
    Promise.all([
      supabase.from("units").select("id, name"),
      supabase.from("physiotherapists").select("id, name"),
    ]).then(([u, p]) => {
      setUnits((u.data as Unit[]) ?? []);
      setPhysios((p.data as Physio[]) ?? []);
    });
  }, [open]);

  // Populate form
  useEffect(() => {
    if (open) {
      setForm(patient ? { ...EMPTY_FORM, ...patient } : { ...EMPTY_FORM });
      setErrors({});
    }
  }, [open, patient]);

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "Nome é obrigatório";
    if (form.name.trim().length > 100) e.name = "Nome deve ter no máximo 100 caracteres";
    const phoneDigits = form.phone.replace(/\D/g, "");
    if (!phoneDigits) e.phone = "Telefone é obrigatório";
    else if (phoneDigits.length < 10) e.phone = "Telefone deve ter pelo menos 10 dígitos";
    if (!form.unit_id) e.unit_id = "Unidade é obrigatória";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      e.email = "Email inválido";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setSaving(true);

    const payload = {
      name: form.name.trim(),
      phone: form.phone || null,
      email: form.email.trim() || null,
      unit_id: form.unit_id || null,
      physiotherapist_id: form.physiotherapist_id || null,
      treatment_plan: form.treatment_plan.trim() || null,
      status: form.status,
    };

    let error;
    if (isEdit) {
      ({ error } = await supabase.from("patients").update(payload).eq("id", patient!.id!));
    } else {
      ({ error } = await supabase.from("patients").insert(payload));
    }

    setSaving(false);

    if (error) {
      console.error(error);
      toast.error("Erro ao salvar paciente", { description: error.message });
      return;
    }

    toast.success(isEdit ? "Paciente atualizado!" : "Paciente cadastrado!");
    onOpenChange(false);
    onSaved();
  }

  function update(field: keyof PatientFormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar Paciente" : "Novo Paciente"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Nome */}
          <div className="space-y-1.5">
            <Label>Nome completo *</Label>
            <Input
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="Nome do paciente"
              maxLength={100}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Telefone (WhatsApp) *</Label>
              <Input
                value={form.phone}
                onChange={(e) => update("phone", formatPhone(e.target.value))}
                placeholder="(11) 99999-9999"
              />
              {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                placeholder="email@exemplo.com"
                maxLength={255}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
            </div>
          </div>

          {/* Unit & Physio */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Unidade *</Label>
              <Select value={form.unit_id} onValueChange={(v) => update("unit_id", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {units.map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.unit_id && <p className="text-xs text-destructive">{errors.unit_id}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Fisioterapeuta</Label>
              <Select value={form.physiotherapist_id} onValueChange={(v) => update("physiotherapist_id", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {physios.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Status */}
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => update("status", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Ativo</SelectItem>
                <SelectItem value="inactive">Inativo</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Treatment plan */}
          <div className="space-y-1.5">
            <Label>Plano de tratamento</Label>
            <Textarea
              value={form.treatment_plan}
              onChange={(e) => update("treatment_plan", e.target.value)}
              placeholder="Descreva o plano de tratamento..."
              rows={3}
              maxLength={2000}
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
