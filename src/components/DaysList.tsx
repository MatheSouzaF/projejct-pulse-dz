import { useEffect, useMemo, useState } from "react";
import { DayEntry } from "./DayEntry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CalculationModel, DayEntry as DayEntryType, Project } from "../types";
import { STANDARD_MODEL_ID } from "./CalculationSettings";

type DaysListProps = {
  days: DayEntryType[];
  projects: Project[];
  calculationModels: CalculationModel[];
  dayValuesById: Record<string, number>;
  showDayValues?: boolean;
  showModel?: boolean;
  disableAdding?: boolean;
  selectedMonth?: string;
  onEditDay: (entry: DayEntryType) => void;
  onRemoveDay: (id: string) => void;
  onAddDay: (entry: Omit<DayEntryType, "id">) => void;
};

type DayFormState = {
  date: string;
  startTime: string;
  endTime: string;
  projectId: string;
  calculationModelId: string;
};

const createEmptyForm = (): DayFormState => ({
  date: "",
  startTime: "",
  endTime: "",
  projectId: "",
  calculationModelId: "",
});

const getMonthRange = (month: string): { min: string; max: string } | null => {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return null;
  const [year, monthNum] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    min: `${year}-${pad(monthNum)}-01`,
    max: `${year}-${pad(monthNum)}-${pad(lastDay)}`,
  };
};

const getDefaultDate = (selectedMonth?: string): string => {
  if (!selectedMonth) return "";
  const range = getMonthRange(selectedMonth);
  if (!range) return "";
  const today = new Date().toISOString().split("T")[0];
  return today >= range.min && today <= range.max ? today : range.min;
};

export function DaysList({
  days,
  projects,
  calculationModels,
  dayValuesById,
  showDayValues = true,
  showModel = true,
  disableAdding = false,
  selectedMonth,
  onEditDay,
  onRemoveDay,
  onAddDay,
}: DaysListProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<DayFormState>(createEmptyForm());
  const [dateError, setDateError] = useState("");

  const monthRange = selectedMonth ? getMonthRange(selectedMonth) : null;

  const editingEntry = useMemo(
    () => days.find((entry) => entry.id === editingId) ?? null,
    [days, editingId],
  );

  useEffect(() => {
    if (!isModalOpen || calculationModels.length === 0) return;
    const validModelIds = new Set(calculationModels.map((model) => model.id));
    const fallbackModelId = calculationModels[0].id;
    setFormState((current) =>
      current.calculationModelId && validModelIds.has(current.calculationModelId)
        ? current
        : { ...current, calculationModelId: fallbackModelId },
    );
  }, [calculationModels, isModalOpen]);

  const openCreateModal = () => {
    setEditingId(null);
    setDateError("");
    setFormState({
      ...createEmptyForm(),
      date: getDefaultDate(selectedMonth),
      calculationModelId: calculationModels[0]?.id ?? "",
    });
    setIsModalOpen(true);
  };

  const openEditModal = (id: string) => {
    const entry = days.find((item) => item.id === id);
    if (!entry) return;
    setEditingId(entry.id);
    setFormState({
      date: entry.date,
      startTime: entry.startTime,
      endTime: entry.endTime,
      projectId: entry.projectId,
      calculationModelId: entry.calculationModelId || calculationModels[0]?.id || "",
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setDateError("");
  };

  const handleSave = () => {
    const validModelIds = new Set(calculationModels.map((model) => model.id));
    const fallbackModelId = calculationModels[0]?.id ?? "";
    const resolvedModelId =
      formState.calculationModelId && validModelIds.has(formState.calculationModelId)
        ? formState.calculationModelId
        : fallbackModelId;

    if (!formState.date || !formState.startTime || !formState.endTime || !resolvedModelId) {
      return;
    }

    if (monthRange && (formState.date < monthRange.min || formState.date > monthRange.max)) {
      setDateError(`A data deve estar dentro do mês de referência (${monthRange.min} a ${monthRange.max}).`);
      return;
    }

    setDateError("");

    const projectName = projects.find((p) => p.id === formState.projectId)?.name ?? "";

    if (editingEntry) {
      onEditDay({
        ...editingEntry,
        ...formState,
        calculationModelId: resolvedModelId,
        projectName,
      });
    } else {
      onAddDay({
        ...formState,
        calculationModelId: resolvedModelId,
        projectName,
      });
    }

    closeModal();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Dias Trabalhados</h2>
        <Button type="button" size="sm" onClick={openCreateModal} disabled={disableAdding}>
          Adicionar Dia
        </Button>
      </div>

      {disableAdding ? (
        <p className="text-sm text-muted-foreground">
          Configure seu salário na aba <strong>Configuração</strong> para começar a registrar horas.
        </p>
      ) : null}

      {days.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nenhum dia registrado ainda.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[...days].reverse().map((entry) => (
            <DayEntry
              key={entry.id}
              entry={entry}
              calculationModelName={
                calculationModels.find((model) => model.id === entry.calculationModelId)?.name ?? "-"
              }
              dayValue={dayValuesById[entry.id] ?? 0}
              showValue={showDayValues}
              showModel={showModel}
              isOutOfMonth={
                monthRange != null &&
                !!entry.date &&
                (entry.date < monthRange.min || entry.date > monthRange.max)
              }
              onEdit={openEditModal}
              onRemove={onRemoveDay}
            />
          ))}
        </div>
      )}

      <Dialog open={isModalOpen} onOpenChange={(open) => !open && closeModal()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEntry ? "Editar Dia" : "Novo Dia"}</DialogTitle>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="day-date">Data</Label>
              <Input
                id="day-date"
                type="date"
                value={formState.date}
                min={monthRange?.min}
                max={monthRange?.max}
                onChange={(e) => {
                  setDateError("");
                  setFormState((c) => ({ ...c, date: e.target.value }));
                }}
              />
              {dateError ? (
                <p className="text-xs text-destructive">{dateError}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="day-start">Hora de entrada</Label>
                <Input
                  id="day-start"
                  type="time"
                  value={formState.startTime}
                  onChange={(e) => setFormState((c) => ({ ...c, startTime: e.target.value }))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="day-end">Hora de saída</Label>
                <Input
                  id="day-end"
                  type="time"
                  value={formState.endTime}
                  onChange={(e) => setFormState((c) => ({ ...c, endTime: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="day-project">Projeto</Label>
              <select
                id="day-project"
                title="Projeto"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
                value={formState.projectId}
                onChange={(e) => setFormState((c) => ({ ...c, projectId: e.target.value }))}
              >
                <option value="">Sem projeto</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            {showModel ? (
              <div className="grid gap-2">
                <Label htmlFor="day-model">Modelo de cálculo</Label>
                <select
                  id="day-model"
                  title="Modelo de cálculo"
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
                  value={formState.calculationModelId}
                  onChange={(e) => setFormState((c) => ({ ...c, calculationModelId: e.target.value }))}
                >
                  {calculationModels.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.id === STANDARD_MODEL_ID
                        ? `${model.name} (regra automática)`
                        : `${model.name} (${model.multiplier.toFixed(2)}x)`}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeModal}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
