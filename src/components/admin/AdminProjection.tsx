import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AuthUser, ProjectBreakdown } from "../../types";

const brlFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

type AdminProjectionProps = {
  session: { token: string; refreshToken: string; user: AuthUser };
  selectedMonth: string;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
};

export function AdminProjection({ selectedMonth, requestWithRefresh }: AdminProjectionProps) {
  const [projects, setProjects] = useState<ProjectBreakdown[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        setError("");
        const data = await requestWithRefresh<{ projects: ProjectBreakdown[] }>(
          `/admin/projects/breakdown?month=${selectedMonth}`,
        );
        setProjects(data.projects);
      } catch {
        setError("Não foi possível carregar os dados de projeção.");
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [selectedMonth, requestWithRefresh]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando projeções...</p>;
  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>;

  const withBudget = projects.filter((p) => p.budgetValue > 0);
  const withoutBudget = projects.filter((p) => p.budgetValue === 0 && p.totalHours > 0);

  const totalBudget = withBudget.reduce((s, p) => s + p.budgetValue, 0);
  const totalSpent = withBudget.reduce((s, p) => s + p.totalValue, 0);
  const globalPct = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  return (
    <div className="space-y-4">
      {withBudget.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground mb-1">Orçamento total — todos os projetos</p>
            <div className="flex items-end justify-between mb-2">
              <p className="text-2xl font-bold tabular-nums">{globalPct.toFixed(1)}%</p>
              <p className="text-sm text-muted-foreground">
                {brlFormatter.format(totalSpent)} / {brlFormatter.format(totalBudget)}
              </p>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full transition-all ${
                  globalPct >= 90 ? "bg-destructive" : globalPct >= 75 ? "bg-yellow-500" : "bg-primary"
                }`}
                style={{ width: `${Math.min(globalPct, 100)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {withBudget.length === 0 && withoutBudget.length === 0 && (
        <p className="text-sm text-muted-foreground py-4">Nenhum projeto com horas registradas neste mês.</p>
      )}

      {withBudget.map((project) => {
        const budgetPct = (project.totalValue / project.budgetValue) * 100;
        const hoursPct = project.scopeHours > 0 ? (project.totalHours / project.scopeHours) * 100 : 0;
        const barColor =
          budgetPct >= 90 ? "bg-destructive" : budgetPct >= 75 ? "bg-yellow-500" : "bg-primary";

        return (
          <Card key={project.projectId}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{project.projectName}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex items-end justify-between mb-1">
                  <p className="text-sm font-medium">Escopo financeiro</p>
                  <p className="text-sm tabular-nums font-bold">{budgetPct.toFixed(1)}% consumido</p>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all ${barColor}`}
                    style={{ width: `${Math.min(budgetPct, 100)}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1 text-xs text-muted-foreground">
                  <span>Gasto: {brlFormatter.format(project.totalValue)}</span>
                  <span>Orçamento: {brlFormatter.format(project.budgetValue)}</span>
                </div>
              </div>

              {project.scopeHours > 0 && (
                <div>
                  <div className="flex items-end justify-between mb-1">
                    <p className="text-sm font-medium">Escopo de horas</p>
                    <p className="text-sm tabular-nums">{hoursPct.toFixed(1)}%</p>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary/60 transition-all"
                      style={{ width: `${Math.min(hoursPct, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between mt-1 text-xs text-muted-foreground">
                    <span>{project.totalHours.toFixed(2)} h registradas</span>
                    <span>Escopo: {project.scopeHours} h</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {withoutBudget.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">
              Sem escopo financeiro definido ({withoutBudget.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y">
              {withoutBudget.map((p) => (
                <div key={p.projectId} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-muted-foreground">{p.projectName}</span>
                  <span className="tabular-nums">{p.totalHours.toFixed(2)} h · {brlFormatter.format(p.totalValue)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
