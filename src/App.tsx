import { useEffect, useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Download } from "lucide-react";
import { AppHeader } from "./components/AppHeader";
import { AuthPanel } from "./components/AuthPanel";
import {
  createDefaultModels,
  STANDARD_MODEL_ID,
  STANDARD_MODEL_MULTIPLIER,
  STANDARD_MODEL_NAME,
} from "./components/CalculationSettings";
import { DaysList } from "./components/DaysList";
import { Summary } from "./components/Summary";
import { StatisticsPanel } from "./components/StatisticsPanel";
import { UserSession } from "./components/UserSession";
import { SetupPanel } from "./components/SetupPanel";
import { AdminDashboard } from "./components/admin/AdminDashboard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, apiRequest, refreshSession } from "./services/api";
import type {
  AuthUser,
  CalculationModel,
  DayEntry,
  Project,
  Salary,
  Totals,
} from "./types";
import { generateId } from "./utils/uuid";

import "./App.css";

const SESSION_STORAGE_KEY = "controle-mensal-horas-extras:session";
const MONTH_STORAGE_KEY = "controle-mensal-horas-extras:selected-month";

type StoredState = {
  salary: Salary;
  days: DayEntry[];
};

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type LoginResponse = {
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

type AppTab = "days" | "stats";

type AppView =
  | { kind: "loading" }
  | { kind: "setup" }
  | { kind: "auth" }
  | { kind: "employee" }
  | { kind: "admin" }
  | { kind: "admin-employee"; employeeId: string; employeeName: string };

type ProjectSummaryItem = {
  label: string;
  hours: number;
  totalValue: number;
};

const formatDateToBr = (date: string): string => {
  if (!date) {
    return "";
  }

  const [year, month, day] = date.split("-");

  if (!year || !month || !day) {
    return date;
  }

  return `${day}/${month}/${year}`;
};

const sanitizeFileNamePart = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

const formatUserName = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");

const createEmptyDay = (): DayEntry => ({
  id: generateId(),
  date: "",
  startTime: "",
  endTime: "",
  projectId: "",
  projectName: "",
  calculationModelId: "",
});

const NIGHT_START_MINUTES = 22 * 60;
const NIGHT_END_MINUTES = 8 * 60;

const toMinutes = (time: string): number => {
  if (!time) {
    return 0;
  }

  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const calculateWorkedHours = (startTime: string, endTime: string): number => {
  if (!startTime || !endTime) {
    return 0;
  }

  const start = toMinutes(startTime);
  const end = toMinutes(endTime);

  if (end === start) {
    return 0;
  }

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
  if (!day.date || !day.startTime || !day.endTime) {
    return 0;
  }

  const start = toMinutes(day.startTime);
  const end = toMinutes(day.endTime);

  if (start === end) {
    return 0;
  }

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
      isWeekend(day.date, dayOffset) || isNightMinute(minuteOfDay)
        ? 2
        : baseMultiplier;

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

  if (workedHours <= 0) {
    return 0;
  }

  const model = modelMap.get(day.calculationModelId);

  if (model?.id === STANDARD_MODEL_ID) {
    return calculateStandardModelValue(day, hourlyValue, model.multiplier);
  }

  const multiplier = model?.multiplier ?? 1;
  return workedHours * hourlyValue * multiplier;
};

const loadInitialState = (): StoredState => {
  return {
    salary: 0,
    days: [createEmptyDay()],
  };
};

const getCurrentMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const loadSelectedMonth = (): string => {
  const savedMonth = localStorage.getItem(MONTH_STORAGE_KEY);

  if (savedMonth && /^\d{4}-\d{2}$/.test(savedMonth)) {
    return savedMonth;
  }

  return getCurrentMonth();
};

const normalizeDays = (days: HoursResponse["days"]): DayEntry[] => {
  if (!days.length) {
    return [createEmptyDay()];
  }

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

const normalizeCalculationModels = (
  models: HoursResponse["calculationModels"],
): CalculationModel[] => {
  if (!models?.length) {
    return createDefaultModels();
  }

  const normalized = models
    .filter((model) => model.id && model.name.trim())
    .map((model) => ({
      ...model,
      name: model.name.trim(),
      multiplier: Number(model.multiplier) > 0 ? Number(model.multiplier) : 1,
    }));

  return normalized.length > 0
    ? ensureStandardModel(normalized)
    : createDefaultModels();
};

const isSyncableDay = (
  day: Pick<DayEntry, "date" | "startTime" | "endTime" | "calculationModelId">,
) =>
  Boolean(day.date && day.startTime && day.endTime && day.calculationModelId);

const loadSession = (): AuthSession | null => {
  const saved = localStorage.getItem(SESSION_STORAGE_KEY);

  if (!saved) {
    return null;
  }

  try {
    return JSON.parse(saved) as AuthSession;
  } catch {
    return null;
  }
};

const ensureStandardModel = (
  models: CalculationModel[],
): CalculationModel[] => {
  const standard = models.find((model) => model.id === STANDARD_MODEL_ID);
  const normalizedStandard: CalculationModel = {
    id: STANDARD_MODEL_ID,
    name: STANDARD_MODEL_NAME,
    multiplier: STANDARD_MODEL_MULTIPLIER,
  };

  if (standard) {
    return [
      normalizedStandard,
      ...models.filter((model) => model.id !== STANDARD_MODEL_ID),
    ];
  }

  return [normalizedStandard, ...models];
};

function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [view, setView] = useState<AppView>({ kind: "loading" });
  const [authError, setAuthError] = useState("");
  const [dashboardError, setDashboardError] = useState("");
  const [inviteCodeFromUrl] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite") ?? "";
    if (code) {
      window.history.replaceState({}, "", "/");
    }
    return code;
  });
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSyncReady, setIsSyncReady] = useState(false);
  const [salary, setSalary] = useState<Salary>(() => loadInitialState().salary);
  const [days, setDays] = useState<DayEntry[]>(() => loadInitialState().days);
  const [activeTab, setActiveTab] = useState<AppTab>("days");
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    loadSelectedMonth(),
  );
  const [calculationModels, setCalculationModels] = useState<
    CalculationModel[]
  >(() => createDefaultModels());
  const [projects, setProjects] = useState<Project[]>([]);

  const requestWithRefresh = async <T,>(
    path: string,
    options: {
      method?: "GET" | "POST" | "PUT" | "DELETE";
      body?: unknown;
    } = {},
  ): Promise<T> => {
    if (!session) {
      throw new ApiError("Sessão inválida.", 401);
    }

    try {
      return await apiRequest<T>(path, {
        method: options.method,
        body: options.body,
        token: session.token,
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error;
      }

      const refreshed = await refreshSession<AuthUser>(session.refreshToken);
      const newSession: AuthSession = {
        token: refreshed.token,
        refreshToken: refreshed.refreshToken,
        user: refreshed.user,
      };

      setSession(newSession);

      return apiRequest<T>(path, {
        method: options.method,
        body: options.body,
        token: newSession.token,
      });
    }
  };

  // Inicialização: verifica setup e restaura sessão
  useEffect(() => {
    const init = async () => {
      try {
        const status = await apiRequest<{ setupComplete: boolean }>(
          "/setup/status",
        );

        if (!status.setupComplete) {
          setView({ kind: "setup" });
          return;
        }

        const stored = loadSession();

        if (!stored) {
          setView({ kind: "auth" });
          return;
        }

        setSession(stored);
        setView(
          stored.user.role === "SUPER_ADMIN"
            ? { kind: "admin" }
            : { kind: "employee" },
        );
      } catch {
        setView({ kind: "auth" });
      }
    };

    void init();
  }, []);

  useEffect(() => {
    if (!session) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      setSalary(0);
      setDays([createEmptyDay()]);
      setCalculationModels(createDefaultModels());
      setProjects([]);
      setIsSyncReady(false);
      setDashboardError("");
      return;
    }

    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }, [session]);

  useEffect(() => {
    localStorage.setItem(MONTH_STORAGE_KEY, selectedMonth);
  }, [selectedMonth]);

  useEffect(() => {
    const fallbackModelId = calculationModels[0]?.id;

    if (!fallbackModelId) {
      return;
    }

    const validModelIds = new Set(calculationModels.map((model) => model.id));

    setDays((currentDays) =>
      currentDays.map((day) =>
        day.calculationModelId && validModelIds.has(day.calculationModelId)
          ? day
          : { ...day, calculationModelId: fallbackModelId },
      ),
    );
  }, [calculationModels]);

  useEffect(() => {
    const loadHours = async () => {
      if (!session) {
        return;
      }

      try {
        setIsLoadingData(true);
        const [response, projectsData] = await Promise.all([
          requestWithRefresh<HoursResponse>(`/hours?month=${selectedMonth}`),
          requestWithRefresh<{ projects: Project[] }>("/hours/projects"),
        ]);

        const normalizedDays = normalizeDays(response.days);
        const normalizedModels = normalizeCalculationModels(
          response.calculationModels,
        );

        const mergedDays = normalizedDays.map((day) => {
          const fallbackModelId = normalizedModels[0]?.id ?? "";

          return {
            ...day,
            calculationModelId: day.calculationModelId || fallbackModelId,
          };
        });

        setCalculationModels(normalizedModels);
        setSalary(response.salary);
        setDays(mergedDays);
        setProjects(projectsData.projects);
        setIsSyncReady(true);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setSession(null);
          setAuthError("Sessão expirada. Faça login novamente.");
          return;
        }
        setDashboardError("Não foi possível carregar suas horas salvas.");
      } finally {
        setIsLoadingData(false);
      }
    };

    loadHours();
  }, [session, selectedMonth]);

  useEffect(() => {
    if (!session || !isSyncReady) {
      return;
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        const completeDays = days
          .map((day) => ({
            date: day.date,
            startTime: day.startTime,
            endTime: day.endTime,
            projectId: day.projectId,
            calculationModelId:
              day.calculationModelId || calculationModels[0]?.id || "",
          }))
          .filter(isSyncableDay);

        await requestWithRefresh<{ message: string }>(
          `/hours?month=${selectedMonth}`,
          {
            method: "PUT",
            body: {
              salary,
              calculationModels,
              days: completeDays,
            },
          },
        );
        setDashboardError("");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setSession(null);
          setAuthError("Sessão expirada. Faça login novamente.");
          return;
        }

        setDashboardError("Falha ao sincronizar os dados no servidor.");
      }
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [salary, days, session, selectedMonth, isSyncReady, calculationModels]);

  const totals = useMemo<Totals>(() => {
    const totalHours = days.reduce(
      (accumulator, day) =>
        accumulator + calculateWorkedHours(day.startTime, day.endTime),
      0,
    );

    const valorHora = salary / 160;
    const modelMap = new Map(
      calculationModels.map((model) => [model.id, model]),
    );

    const totalValue = days.reduce(
      (accumulator, day) =>
        accumulator +
        getDayValue(day, modelMap, Number.isFinite(valorHora) ? valorHora : 0),
      0,
    );

    return {
      totalHours,
      totalValue,
    };
  }, [days, salary, calculationModels]);

  const dayHoursChart = useMemo(() => {
    const dateTotals = new Map<string, number>();

    days.forEach((day) => {
      if (!day.date || !day.startTime || !day.endTime) {
        return;
      }

      const workedHours = calculateWorkedHours(day.startTime, day.endTime);

      if (workedHours <= 0) {
        return;
      }

      dateTotals.set(day.date, (dateTotals.get(day.date) ?? 0) + workedHours);
    });

    return Array.from(dateTotals.entries())
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([label, hours]) => ({ label, hours }));
  }, [days]);

  const averageDailyHours = useMemo(() => {
    if (dayHoursChart.length === 0) {
      return 0;
    }

    const totalHours = dayHoursChart.reduce(
      (accumulator, dayItem) => accumulator + dayItem.hours,
      0,
    );

    return totalHours / dayHoursChart.length;
  }, [dayHoursChart]);

  const projectHoursChart = useMemo(() => {
    const map = new Map<string, number>();

    days.forEach((day) => {
      if (!day.startTime || !day.endTime) {
        return;
      }

      const workedHours = calculateWorkedHours(day.startTime, day.endTime);

      if (workedHours <= 0) {
        return;
      }

      const label = day.projectName || "Sem projeto";
      map.set(label, (map.get(label) ?? 0) + workedHours);
    });

    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, hours]) => ({ label, hours }));
  }, [days]);

  const projectSummary = useMemo<ProjectSummaryItem[]>(() => {
    const projectMap = new Map<string, { hours: number; totalValue: number }>();
    const modelMap = new Map(
      calculationModels.map((model) => [model.id, model]),
    );
    const valorHora = salary / 160;

    days.forEach((day) => {
      if (!day.startTime || !day.endTime) {
        return;
      }

      const workedHours = calculateWorkedHours(day.startTime, day.endTime);

      if (workedHours <= 0) {
        return;
      }

      const label = day.projectName || "Sem projeto";
      const current = projectMap.get(label) ?? { hours: 0, totalValue: 0 };
      const value = getDayValue(
        day,
        modelMap,
        Number.isFinite(valorHora) ? valorHora : 0,
      );

      projectMap.set(label, {
        hours: current.hours + workedHours,
        totalValue: current.totalValue + value,
      });
    });

    return Array.from(projectMap.entries())
      .sort((a, b) => b[1].hours - a[1].hours)
      .map(([label, data]) => ({
        label,
        hours: data.hours,
        totalValue: data.totalValue,
      }));
  }, [days, salary, calculationModels]);

  const monthProjection = useMemo(() => {
    const currentMonth = getCurrentMonth();

    if (selectedMonth !== currentMonth) {
      return null;
    }

    const today = new Date();
    const currentDay = today.getDate();
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();

    if (currentDay >= daysInMonth || totals.totalHours <= 0) {
      return null;
    }

    return {
      currentDay,
      daysInMonth,
      totalHoursRecorded: totals.totalHours,
      projectedHours: (totals.totalHours / currentDay) * daysInMonth,
    };
  }, [selectedMonth, totals.totalHours]);

  const projectProjections = useMemo(() => {
    const projectsWithScope = projects.filter((p) => p.scopeHours > 0);

    if (projectsWithScope.length === 0) return [];

    const statsById = new Map<string, { hours: number; days: Set<string> }>();

    days.forEach((day) => {
      if (!day.date || !day.startTime || !day.endTime || !day.projectId) return;

      const workedHours = calculateWorkedHours(day.startTime, day.endTime);

      if (workedHours <= 0) return;

      const current = statsById.get(day.projectId) ?? {
        hours: 0,
        days: new Set<string>(),
      };

      current.hours += workedHours;
      current.days.add(day.date);
      statsById.set(day.projectId, current);
    });

    return projectsWithScope.map((project) => {
      const stats = statsById.get(project.id);
      const hoursWorked = stats?.hours ?? 0;
      const workingDays = stats?.days.size ?? 0;
      const dailyAverage = workingDays > 0 ? hoursWorked / workingDays : 0;
      const hoursRemaining = Math.max(0, project.scopeHours - hoursWorked);
      const estimatedDaysToComplete =
        dailyAverage > 0 ? hoursRemaining / dailyAverage : null;
      const estimatedMonthsToComplete =
        estimatedDaysToComplete !== null && workingDays > 0
          ? estimatedDaysToComplete / workingDays
          : null;

      return {
        projectName: project.name,
        scopeHours: project.scopeHours,
        hoursWorked,
        hoursRemaining,
        dailyAverage,
        workingDays,
        estimatedDaysToComplete,
        estimatedMonthsToComplete,
      };
    });
  }, [projects, days]);

  const dayValuesById = useMemo<Record<string, number>>(() => {
    const modelMap = new Map(
      calculationModels.map((model) => [model.id, model]),
    );
    const valorHora = salary / 160;
    const hourlyValue = Number.isFinite(valorHora) ? valorHora : 0;

    return days.reduce<Record<string, number>>((accumulator, day) => {
      accumulator[day.id] = getDayValue(day, modelMap, hourlyValue);
      return accumulator;
    }, {});
  }, [days, salary, calculationModels]);

  const handleDayEdit = (updatedEntry: DayEntry) => {
    setDays((currentDays) =>
      currentDays.map((day) =>
        day.id === updatedEntry.id ? updatedEntry : day,
      ),
    );
  };

  const handleAddDay = (entry: Omit<DayEntry, "id">) => {
    setDays((currentDays) => [...currentDays, { ...entry, id: generateId() }]);
  };

  const handleRemoveDay = (id: string) => {
    setDays((currentDays) => {
      if (currentDays.length === 1) {
        return currentDays;
      }

      return currentDays.filter((day) => day.id !== id);
    });
  };

  const handleAddModel = () => {
    setCalculationModels((current) => [
      ...current,
      {
        id: generateId(),
        name: `Modelo ${current.length + 1}`,
        multiplier: 1.5,
      },
    ]);
  };

  const handleUpdateModel = (
    id: string,
    field: "name" | "multiplier",
    value: string,
  ) => {
    setCalculationModels((current) =>
      current.map((model) => {
        if (model.id !== id) {
          return model;
        }

        if (id === STANDARD_MODEL_ID) {
          return {
            ...model,
            name: STANDARD_MODEL_NAME,
            multiplier: STANDARD_MODEL_MULTIPLIER,
          };
        }

        if (field === "name") {
          return { ...model, name: value };
        }

        return {
          ...model,
          multiplier: Number(value) > 0 ? Number(value) : model.multiplier,
        };
      }),
    );
  };

  const handleRemoveModel = (id: string) => {
    if (id === STANDARD_MODEL_ID) {
      return;
    }

    setCalculationModels((current) => {
      if (current.length <= 1) {
        return current;
      }

      const fallbackModelId =
        current.find((model) => model.id !== id)?.id ?? "";

      setDays((currentDays) =>
        currentDays.map((day) =>
          day.calculationModelId === id
            ? { ...day, calculationModelId: fallbackModelId }
            : day,
        ),
      );

      return current.filter((model) => model.id !== id);
    });
  };

  const handleRegister = async (
    name: string,
    email: string,
    password: string,
    inviteCode: string,
  ) => {
    if (!name || !email || !password || !inviteCode) {
      setAuthError("Preencha todos os campos, incluindo o código de convite.");
      return;
    }

    if (password.length < 6) {
      setAuthError("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    try {
      await apiRequest<{ user: AuthUser }>("/auth/register", {
        method: "POST",
        body: {
          name,
          email,
          password,
          inviteCode,
        },
      });

      const loginResponse = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: {
          email,
          password,
        },
      });

      setSession(loginResponse);
      setView({ kind: "employee" });
      setAuthError("");
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Erro ao cadastrar.",
      );
    }
  };

  const handleLogin = async (email: string, password: string) => {
    try {
      const response = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: {
          email,
          password,
          deviceName: `Web-${navigator.platform || "unknown"}`,
        },
      });

      setSession(response);
      setView(
        response.user.role === "SUPER_ADMIN"
          ? { kind: "admin" }
          : { kind: "employee" },
      );
      setAuthError("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Erro ao entrar.");
    }
  };

  const handleLogout = async () => {
    if (session) {
      try {
        await apiRequest<{ message: string }>("/auth/logout", {
          method: "POST",
          body: {
            refreshToken: session.refreshToken,
          },
        });
      } catch {
        setAuthError("Falha ao encerrar sessão no servidor.");
      }
    }

    setSession(null);
    setView({ kind: "auth" });
  };

  const handleDownloadProjectPdf = (projectLabel: string) => {
    if (!session) {
      return;
    }

    const normalizedProject = projectLabel.trim() || "Sem projeto";

    const projectDays = days
      .filter((day) => day.date && day.startTime && day.endTime)
      .map((day) => {
        const workedHours = calculateWorkedHours(day.startTime, day.endTime);

        return {
          ...day,
          workedHours,
          normalizedProject: day.projectName || "Sem projeto",
        };
      })
      .filter(
        (day) =>
          day.workedHours > 0 && day.normalizedProject === normalizedProject,
      )
      .sort((dayA, dayB) => {
        const dateCompare = dayA.date.localeCompare(dayB.date);

        if (dateCompare !== 0) {
          return dateCompare;
        }

        return dayA.startTime.localeCompare(dayB.startTime);
      });

    if (projectDays.length === 0) {
      return;
    }

    const doc = new jsPDF({
      unit: "pt",
      format: "a4",
    });

    const userName = formatUserName(session.user.name);

    doc.setFontSize(17);
    doc.text(userName, 40, 48);

    doc.setFontSize(12);
    doc.text(`Horas trabalhadas no ${normalizedProject}`, 40, 70);

    autoTable(doc, {
      startY: 90,
      head: [["Data", "Início", "Fim", "Horas"]],
      body: projectDays.map((day) => [
        formatDateToBr(day.date),
        day.startTime,
        day.endTime,
        `${day.workedHours.toFixed(2)} h`,
      ]),
      theme: "grid",
      styles: {
        fontSize: 10,
      },
      headStyles: {
        fillColor: [31, 41, 55],
      },
    });

    const totalHours = projectDays.reduce(
      (accumulator, day) => accumulator + day.workedHours,
      0,
    );

    const lastY = (doc as jsPDF & { lastAutoTable?: { finalY: number } })
      .lastAutoTable?.finalY;

    doc.setFontSize(11);
    doc.text(
      `Total de horas: ${totalHours.toFixed(2)} h`,
      40,
      (lastY ?? 90) + 24,
    );

    const safeProject = sanitizeFileNamePart(normalizedProject) || "projeto";
    doc.save(`horas-${safeProject}-${selectedMonth}.pdf`);
  };

  const employeeDashboard = session ? (
    <div className="min-h-screen bg-background">
      <UserSession name={session.user.name} onLogout={handleLogout} />
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
        <AppHeader
          title="Controle Mensal de Horas Extras"
          description="Registre seus dias de horas extras por projeto e acompanhe o mês."
        />

        {dashboardError ? (
          <Alert variant="destructive">
            <AlertDescription>{dashboardError}</AlertDescription>
          </Alert>
        ) : null}

        {isLoadingData ? (
          <p className="text-sm text-muted-foreground">
            Carregando dados do servidor...
          </p>
        ) : null}

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as AppTab)}
          className="space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="grid w-full max-w-xs grid-cols-2">
              <TabsTrigger value="days">Calcule</TabsTrigger>
              <TabsTrigger value="stats">Estatísticas</TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              <Label htmlFor="month" className="text-sm whitespace-nowrap">
                Mês de referência
              </Label>
              <Input
                id="month"
                type="month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.target.value)}
                className="w-auto"
              />
            </div>
          </div>

          <TabsContent value="days" className="space-y-4">
            <Summary totals={totals} showValue={false} />

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Resumo por Projeto</CardTitle>
              </CardHeader>
              <CardContent>
                {projectSummary.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Adicione dias completos para ver os cálculos separados por
                    freela.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {projectSummary.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between rounded-md border p-3"
                      >
                        <div>
                          <p className="text-sm font-medium">{item.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.hours.toFixed(2)} h
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadProjectPdf(item.label)}
                          aria-label={`Baixar PDF de ${item.label}`}
                        >
                          <Download className="h-4 w-4" />
                          PDF
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <DaysList
              days={days}
              projects={projects}
              calculationModels={calculationModels}
              dayValuesById={dayValuesById}
              showDayValues={false}
              showModel={false}
              selectedMonth={selectedMonth}
              onEditDay={handleDayEdit}
              onRemoveDay={handleRemoveDay}
              onAddDay={handleAddDay}
            />
          </TabsContent>

          <TabsContent value="stats" className="space-y-4">
            <StatisticsPanel
              dayHours={dayHoursChart}
              projectHours={projectHoursChart}
              projectSummary={projectSummary}
              averageDailyHours={averageDailyHours}
              workedDaysCount={dayHoursChart.length}
              showValues={false}
              monthProjection={monthProjection}
              projectProjections={projectProjections}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  ) : null;

  return (
    <main className="min-h-screen bg-background">
      {view.kind === "loading" ? (
        <div className="flex min-h-screen items-center justify-center p-4">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      ) : null}

      {view.kind === "setup" ? (
        <SetupPanel onSetupComplete={() => setView({ kind: "auth" })} />
      ) : null}

      {view.kind === "auth" ? (
        <AuthPanel
          errorMessage={authError}
          initialInviteCode={inviteCodeFromUrl}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      ) : null}

      {view.kind === "employee" ? employeeDashboard : null}

      {view.kind === "admin" && session ? (
        <AdminDashboard
          session={session}
          onLogout={handleLogout}
          onViewEmployee={(employeeId, employeeName) =>
            setView({ kind: "admin-employee", employeeId, employeeName })
          }
        />
      ) : null}

      {view.kind === "admin-employee" && session ? (
        <AdminDashboard
          session={session}
          onLogout={handleLogout}
          onViewEmployee={(employeeId, employeeName) =>
            setView({ kind: "admin-employee", employeeId, employeeName })
          }
          viewingEmployee={{ id: view.employeeId, name: view.employeeName }}
          onBackToAdmin={() => setView({ kind: "admin" })}
        />
      ) : null}
    </main>
  );
}

export default App;
