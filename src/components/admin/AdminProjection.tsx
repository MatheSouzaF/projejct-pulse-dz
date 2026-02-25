import { useEffect, useState } from "react";
import { TrendingUp, Users } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AuthUser, EmployeeSummary } from "../../types";

const getCurrentMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type AdminProjectionProps = {
  session: AuthSession;
  selectedMonth: string;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
};

type EmployeeProjection = {
  id: string;
  name: string;
  email: string;
  totalHours: number;
  projectedHours: number;
};

type EmployeesResponse = {
  employees: EmployeeSummary[];
};

export function AdminProjection({
  selectedMonth,
  requestWithRefresh,
}: AdminProjectionProps) {
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const currentMonth = getCurrentMonth();
  const isCurrentMonth = selectedMonth === currentMonth;
  const isFutureMonth = selectedMonth > currentMonth;

  const today = new Date();
  const currentDay = today.getDate();
  const daysInMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
  ).getDate();

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        setError("");
        const data = await requestWithRefresh<EmployeesResponse>(
          `/admin/employees?month=${selectedMonth}`,
        );
        setEmployees(data.employees);
      } catch {
        setError("Não foi possível carregar os dados dos funcionários.");
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [selectedMonth]);

  const activeProjections: EmployeeProjection[] = employees
    .filter((emp) => emp.currentMonth !== null && emp.currentMonth.totalHours > 0)
    .map((emp) => ({
      id: emp.id,
      name: emp.name,
      email: emp.email,
      totalHours: emp.currentMonth!.totalHours,
      projectedHours: isCurrentMonth
        ? (emp.currentMonth!.totalHours / currentDay) * daysInMonth
        : emp.currentMonth!.totalHours,
    }))
    .sort((a, b) => b.projectedHours - a.projectedHours);

  const inactiveEmployees = employees.filter(
    (emp) => !emp.currentMonth || emp.currentMonth.totalHours === 0,
  );

  const teamTotalHours = activeProjections.reduce(
    (sum, e) => sum + e.totalHours,
    0,
  );
  const teamProjectedHours = activeProjections.reduce(
    (sum, e) => sum + e.projectedHours,
    0,
  );

  const maxProjected = Math.max(
    ...activeProjections.map((e) => e.projectedHours),
    1,
  );

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground">Carregando projeções...</p>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (isFutureMonth) {
    return (
      <Alert>
        <AlertDescription>
          Selecione o mês atual ou um mês passado para ver as projeções.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      {!isCurrentMonth && (
        <Alert>
          <AlertDescription>
            Exibindo totais reais — mês {selectedMonth} já encerrado.
          </AlertDescription>
        </Alert>
      )}

      {/* Summary card */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-muted p-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {isCurrentMonth
                    ? `Projeção da equipe — dia ${currentDay} de ${daysInMonth}`
                    : "Total da equipe"}
                </p>
                <p className="text-2xl font-bold tabular-nums">
                  {isCurrentMonth
                    ? `~${Math.round(teamProjectedHours)}`
                    : teamTotalHours.toFixed(2)}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    h
                  </span>
                </p>
                {isCurrentMonth && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {teamTotalHours.toFixed(2)}h registradas até agora
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-muted p-2">
                <Users className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  Funcionários ativos
                </p>
                <p className="text-2xl font-bold tabular-nums">
                  {activeProjections.length}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    / {employees.length}
                  </span>
                </p>
                {inactiveEmployees.length > 0 && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {inactiveEmployees.length} sem horas neste mês
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-employee projections */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            {isCurrentMonth
              ? "Projeção por Funcionário"
              : "Total por Funcionário"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activeProjections.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Nenhum funcionário com horas registradas neste mês.
            </p>
          ) : (
            <div className="divide-y">
              {activeProjections.map((emp) => {
                const donePct = (emp.totalHours / maxProjected) * 100;
                const projectedPct = (emp.projectedHours / maxProjected) * 100;
                const remainingPct = projectedPct - donePct;

                return (
                  <div key={emp.id} className="space-y-1.5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {emp.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {emp.email}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold tabular-nums">
                          {isCurrentMonth
                            ? `~${Math.round(emp.projectedHours)}h`
                            : `${emp.totalHours.toFixed(2)}h`}
                        </p>
                        {isCurrentMonth && (
                          <p className="text-xs text-muted-foreground">
                            {emp.totalHours.toFixed(2)}h registradas
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Dual-tone progress bar */}
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary transition-all"
                        style={{ width: `${donePct}%` }}
                      />
                      {isCurrentMonth && remainingPct > 0 && (
                        <div
                          className="h-full bg-primary/25 transition-all"
                          style={{ width: `${remainingPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inactive employees */}
      {inactiveEmployees.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-muted-foreground">
              Sem horas neste mês ({inactiveEmployees.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {inactiveEmployees.map((emp) => (
                <div key={emp.id} className="flex items-center gap-2 py-2.5">
                  <div className="h-2 w-2 rounded-full bg-muted-foreground/30" />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-muted-foreground">
                      {emp.name}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
