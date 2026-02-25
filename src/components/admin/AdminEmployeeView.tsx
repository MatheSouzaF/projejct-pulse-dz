import { useEffect, useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import {
  CalculationSettings,
  createDefaultModels,
  STANDARD_MODEL_ID,
  STANDARD_MODEL_MULTIPLIER,
  STANDARD_MODEL_NAME,
} from "../CalculationSettings";
import { DaysList } from "../DaysList";
import { Summary } from "../Summary";
import { StatisticsPanel } from "../StatisticsPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "../../services/api";
import type { AuthUser, CalculationModel, DayEntry, Project, Salary, Totals } from "../../types";
import { generateId } from "../../utils/uuid";

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type HoursResponse = {
  salary: Salary;
  month: string;
  calculationModels?: CalculationModel[];
  days: Array<{
    id?: string;
    date: string;
    startTime: string;
    endTime: string;
    projectId?: string;
    projectName?: string;
    calculationModelId?: string;
  }>;
};

type AdminEmployeeViewProps = {
  employeeId: string;
  employeeName: string;
  session: AuthSession;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
  onBack: () => void;
};

const NIGHT_START_MINUTES = 22 * 60;
const NIGHT_END_MINUTES = 8 * 60;

const toMinutes = (time: string): number => {
  if (!time) return 0;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const calculateWorkedHours = (startTime: string, endTime: string): number => {
  if (!startTime || !endTime) return 0;
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (end === start) return 0;
  const resolvedEnd = end < start ? end + 24 * 60 : end;
  return (resolvedEnd - start) / 60;
};

const getDayOfWeek = (date: string, offset = 0): number => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset)).getUTCDay();
};

const isWeekend = (date: string, offset = 0): boolean => {
  const dayOfWeek = getDayOfWeek(date, offset);
  return dayOfWeek === 0 || dayOfWeek === 6;
};

const isNightMinute = (minuteOfDay: number): boolean =>
  minuteOfDay >= NIGHT_START_MINUTES || minuteOfDay < NIGHT_END_MINUTES;

const calculateStandardModelValue = (
  day: DayEntry,
  hourlyValue: number,
  baseMultiplier: number,
): number => {
  if (!day.date || !day.startTime || !day.endTime) return 0;
  const start = toMinutes(day.startTime);
  const end = toMinutes(day.endTime);
  if (start === end) return 0;
  let cursor = start;
  const resolvedEnd = end < start ? end + 24 * 60 : end;
  let total = 0;
  while (cursor < resolvedEnd) {
    const dayOffset = Math.floor(cursor / (24 * 60));
    const minuteOfDay = cursor % (24 * 60);
    const currentDayStart = cursor - minuteOfDay;
    const nextCutoff =
      minuteOfDay < NIGHT_END_MINUTES
        ? currentDayStart + NIGHT_END_MINUTES
        : minuteOfDay < NIGHT_START_MINUTES
          ? currentDayStart + NIGHT_START_MINUTES
          : currentDayStart + 24 * 60;
    const chunkEnd = Math.min(nextCutoff, resolvedEnd);
    const chunkHours = (chunkEnd - cursor) / 60;
    const multiplier =
      isWeekend(day.date, dayOffset) || isNightMinute(minuteOfDay) ? 2 : baseMultiplier;
    total += chunkHours * hourlyValue * multiplier;
    cursor = chunkEnd;
  }
  return total;
};

const getDayValue = (
  day: DayEntry,
  modelMap: Map<string, CalculationModel>,
  hourlyValue: number,
): number => {
  const workedHours = calculateWorkedHours(day.startTime, day.endTime);
  if (workedHours <= 0) return 0;
  const model = modelMap.get(day.calculationModelId);
  if (model?.id === STANDARD_MODEL_ID) {
    return calculateStandardModelValue(day, hourlyValue, model.multiplier);
  }
  const multiplier = model?.multiplier ?? 1;
  return workedHours * hourlyValue * multiplier;
};

const ensureStandardModel = (models: CalculationModel[]): CalculationModel[] => {
  const standard = models.find((m) => m.id === STANDARD_MODEL_ID);
  const normalizedStandard: CalculationModel = {
    id: STANDARD_MODEL_ID,
    name: STANDARD_MODEL_NAME,
    multiplier: STANDARD_MODEL_MULTIPLIER,
  };
  if (standard) {
    return [normalizedStandard, ...models.filter((m) => m.id !== STANDARD_MODEL_ID)];
  }
  return [normalizedStandard, ...models];
};

const normalizeDays = (days: HoursResponse["days"]): DayEntry[] => {
  if (!days.length)
    return [
      { id: generateId(), date: "", startTime: "", endTime: "", projectId: "", projectName: "", calculationModelId: "" },
    ];
  return days.map((day) => ({
    id: day.id ?? generateId(),
    date: day.date,
    startTime: day.startTime,
    endTime: day.endTime,
    projectId: day.projectId ?? "",
    projectName: day.projectName ?? "",
    calculationModelId: day.calculationModelId ?? "",
  }));
};

const getCurrentMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const isSyncableDay = (
  day: Pick<DayEntry, "date" | "startTime" | "endTime" | "calculationModelId">,
) => Boolean(day.date && day.startTime && day.endTime && day.calculationModelId);

const brlFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function AdminEmployeeView({
  employeeId,
  employeeName,
  requestWithRefresh,
  onBack,
}: AdminEmployeeViewProps) {
  const [salary, setSalary] = useState<Salary>(0);
  const [days, setDays] = useState<DayEntry[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [calculationModels, setCalculationModels] = useState<CalculationModel[]>(() =>
    createDefaultModels(),
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonth());
  const [activeTab, setActiveTab] = useState<"days" | "stats" | "config">("days");
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncReady, setIsSyncReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        setIsSyncReady(false);
        const [response, projectsData] = await Promise.all([
          requestWithRefresh<HoursResponse>(
            `/admin/employees/${employeeId}/hours?month=${selectedMonth}`,
          ),
          requestWithRefresh<{ projects: Project[] }>("/admin/projects"),
        ]);

        const normalizedDays = normalizeDays(response.days);
        let normalizedModels: CalculationModel[] = [];

        if (response.calculationModels?.length) {
          const filtered = response.calculationModels
            .filter((m) => m.id && m.name.trim())
            .map((m) => ({
              ...m,
              name: m.name.trim(),
              multiplier: Number(m.multiplier) > 0 ? Number(m.multiplier) : 1,
            }));
          normalizedModels =
            filtered.length > 0 ? ensureStandardModel(filtered) : createDefaultModels();
        } else {
          normalizedModels = createDefaultModels();
        }

        const fallbackModelId = normalizedModels[0]?.id ?? "";
        const mergedDays = normalizedDays.map((day) => ({
          ...day,
          calculationModelId: day.calculationModelId || fallbackModelId,
        }));

        setSalary(response.salary);
        setDays(mergedDays);
        setProjects(projectsData.projects);
        setCalculationModels(normalizedModels);
        setIsSyncReady(true);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Erro ao carregar dados.");
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [employeeId, selectedMonth, requestWithRefresh]);

  useEffect(() => {
    if (!isSyncReady) return;

    const timeoutId = window.setTimeout(async () => {
      try {
        const completeDays = days
          .map((day) => ({
            date: day.date,
            startTime: day.startTime,
            endTime: day.endTime,
            projectId: day.projectId,
            calculationModelId: day.calculationModelId || calculationModels[0]?.id || "",
          }))
          .filter(isSyncableDay);

        await requestWithRefresh<{ message: string }>(
          `/admin/employees/${employeeId}/hours?month=${selectedMonth}`,
          { method: "PUT", body: { salary, calculationModels, days: completeDays } },
        );
      } catch {
        // silent fail - admin edits are best-effort
      }
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [salary, days, selectedMonth, isSyncReady, calculationModels, employeeId, requestWithRefresh]);

  const totals = useMemo<Totals>(() => {
    const totalHours = days.reduce(
      (acc, day) => acc + calculateWorkedHours(day.startTime, day.endTime),
      0,
    );
    const valorHora = salary / 160;
    const modelMap = new Map(calculationModels.map((m) => [m.id, m]));
    const totalValue = days.reduce(
      (acc, day) =>
        acc + getDayValue(day, modelMap, Number.isFinite(valorHora) ? valorHora : 0),
      0,
    );
    return { totalHours, totalValue };
  }, [days, salary, calculationModels]);

  const dayHoursChart = useMemo(() => {
    const dateTotals = new Map<string, number>();
    days.forEach((day) => {
      if (!day.date || !day.startTime || !day.endTime) return;
      const h = calculateWorkedHours(day.startTime, day.endTime);
      if (h > 0) dateTotals.set(day.date, (dateTotals.get(day.date) ?? 0) + h);
    });
    return Array.from(dateTotals.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, hours]) => ({ label, hours }));
  }, [days]);

  const averageDailyHours = useMemo(() => {
    if (!dayHoursChart.length) return 0;
    return dayHoursChart.reduce((acc, d) => acc + d.hours, 0) / dayHoursChart.length;
  }, [dayHoursChart]);

  const projectHoursChart = useMemo(() => {
    const map = new Map<string, number>();
    days.forEach((day) => {
      if (!day.startTime || !day.endTime) return;
      const h = calculateWorkedHours(day.startTime, day.endTime);
      if (h > 0) {
        const label = (day.projectName ?? "").trim() || "Sem projeto";
        map.set(label, (map.get(label) ?? 0) + h);
      }
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, hours]) => ({ label, hours }));
  }, [days]);

  const projectSummary = useMemo(() => {
    const projectMap = new Map<string, { hours: number; totalValue: number }>();
    const modelMap = new Map(calculationModels.map((m) => [m.id, m]));
    const valorHora = salary / 160;
    days.forEach((day) => {
      if (!day.startTime || !day.endTime) return;
      const h = calculateWorkedHours(day.startTime, day.endTime);
      if (h <= 0) return;
      const label = (day.projectName ?? "").trim() || "Sem projeto";
      const current = projectMap.get(label) ?? { hours: 0, totalValue: 0 };
      const value = getDayValue(day, modelMap, Number.isFinite(valorHora) ? valorHora : 0);
      projectMap.set(label, { hours: current.hours + h, totalValue: current.totalValue + value });
    });
    return Array.from(projectMap.entries())
      .sort((a, b) => b[1].hours - a[1].hours)
      .map(([label, data]) => ({ label, ...data }));
  }, [days, salary, calculationModels]);

  const dayValuesById = useMemo<Record<string, number>>(() => {
    const modelMap = new Map(calculationModels.map((m) => [m.id, m]));
    const valorHora = salary / 160;
    const hourlyValue = Number.isFinite(valorHora) ? valorHora : 0;
    return days.reduce<Record<string, number>>((acc, day) => {
      acc[day.id] = getDayValue(day, modelMap, hourlyValue);
      return acc;
    }, {});
  }, [days, salary, calculationModels]);

  const projectModelMap = useMemo(() => {
    const map = new Map<string, string>();
    days.forEach((day) => {
      const label = (day.projectName ?? "").trim() || "Sem projeto";
      if (!map.has(label) && day.calculationModelId) {
        map.set(label, day.calculationModelId);
      }
    });
    return map;
  }, [days]);

  const handleDayEdit = (updated: DayEntry) => {
    setDays((curr) => curr.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleAddDay = (entry: Omit<DayEntry, "id">) => {
    setDays((curr) => [...curr, { ...entry, id: generateId() }]);
  };

  const handleRemoveDay = (id: string) => {
    setDays((curr) => {
      if (curr.length === 1) return curr;
      return curr.filter((d) => d.id !== id);
    });
  };

  const handleProjectModelChange = (projectName: string, modelId: string) => {
    setDays((curr) =>
      curr.map((day) => {
        const label = (day.projectName ?? "").trim() || "Sem projeto";
        return label === projectName ? { ...day, calculationModelId: modelId } : day;
      }),
    );
  };

  const handleAddModel = () => {
    setCalculationModels((curr) => [
      ...curr,
      { id: generateId(), name: `Modelo ${curr.length + 1}`, multiplier: 1.5 },
    ]);
  };

  const handleUpdateModel = (id: string, field: "name" | "multiplier", value: string) => {
    setCalculationModels((curr) =>
      curr.map((m) => {
        if (m.id !== id) return m;
        if (id === STANDARD_MODEL_ID)
          return { ...m, name: STANDARD_MODEL_NAME, multiplier: STANDARD_MODEL_MULTIPLIER };
        if (field === "name") return { ...m, name: value };
        return { ...m, multiplier: Number(value) > 0 ? Number(value) : m.multiplier };
      }),
    );
  };

  const handleRemoveModel = (id: string) => {
    if (id === STANDARD_MODEL_ID) return;
    setCalculationModels((curr) => {
      if (curr.length <= 1) return curr;
      const fallbackModelId = curr.find((m) => m.id !== id)?.id ?? "";
      setDays((curr) =>
        curr.map((d) =>
          d.calculationModelId === id ? { ...d, calculationModelId: fallbackModelId } : d,
        ),
      );
      return curr.filter((m) => m.id !== id);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={onBack}>
          <ChevronLeft className="mr-1 h-4 w-4" />
          Voltar
        </Button>
        <h2 className="text-lg font-semibold">Horas de {employeeName}</h2>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando dados...</p>
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as typeof activeTab)}
      >
        <TabsList>
          <TabsTrigger value="days">Dias</TabsTrigger>
          <TabsTrigger value="stats">Estatísticas</TabsTrigger>
          <TabsTrigger value="config">Configuração</TabsTrigger>
        </TabsList>

        <TabsContent value="days" className="mt-6 space-y-4">
          <div className="flex items-center gap-3">
            <Label htmlFor="emp-month">Mês de referência</Label>
            <Input
              id="emp-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-auto"
            />
          </div>

          <Summary totals={totals} />

          {projectSummary.length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Resumo por Projeto</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-y">
                  {projectSummary.map((item) => (
                    <div key={item.label} className="space-y-2 py-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">{item.label}</p>
                        <span className="text-sm text-muted-foreground">
                          {item.hours.toFixed(2)} h
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-muted-foreground">Total calculado</p>
                        <p className="text-sm font-semibold tabular-nums">
                          {brlFormatter.format(item.totalValue)}
                        </p>
                      </div>
                      <div className="grid gap-1.5">
                        <Label>Modelo de cálculo</Label>
                        <select
                          title="Modelo de cálculo"
                          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
                          value={projectModelMap.get(item.label) ?? calculationModels[0]?.id ?? ""}
                          onChange={(e) => handleProjectModelChange(item.label, e.target.value)}
                        >
                          {calculationModels.map((model) => (
                            <option key={model.id} value={model.id}>
                              {model.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          <DaysList
            days={days}
            projects={projects}
            calculationModels={calculationModels}
            dayValuesById={dayValuesById}
            onEditDay={handleDayEdit}
            onRemoveDay={handleRemoveDay}
            onAddDay={handleAddDay}
          />
        </TabsContent>

        <TabsContent value="stats" className="mt-6">
          <StatisticsPanel
            dayHours={dayHoursChart}
            projectHours={projectHoursChart}
            projectSummary={projectSummary}
            averageDailyHours={averageDailyHours}
            workedDaysCount={dayHoursChart.length}
          />
        </TabsContent>

        <TabsContent value="config" className="mt-6">
          <CalculationSettings
            salary={salary}
            onSalaryChange={setSalary}
            models={calculationModels}
            onAddModel={handleAddModel}
            onUpdateModel={handleUpdateModel}
            onRemoveModel={handleRemoveModel}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
