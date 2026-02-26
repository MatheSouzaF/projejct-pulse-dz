import { useEffect, useMemo, useState } from "react";
import { Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AuthUser, Project, ProjectBreakdown } from "../../types";
import { ApiError } from "../../services/api";
import { AdminProjection } from "./AdminProjection";

type AdminProjectsProps = {
  session: {
    token: string;
    refreshToken: string;
    user: AuthUser;
  };
  selectedMonth: string;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
};

type FormState = {
  name: string;
  scope: string;
  unit: "hours" | "days";
};

const EMPTY_FORM: FormState = { name: "", scope: "", unit: "hours" };

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function AdminProjects({
  session,
  selectedMonth,
  requestWithRefresh,
}: AdminProjectsProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [breakdown, setBreakdown] = useState<ProjectBreakdown[]>([]);
  const [isBreakdownLoading, setIsBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState("");
  const [expandedProjectIds, setExpandedProjectIds] = useState<string[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        const projectsData = await requestWithRefresh<{ projects: Project[] }>(
          "/admin/projects",
        );
        setProjects(projectsData.projects);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Erro ao carregar projetos.");
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [requestWithRefresh]);

  useEffect(() => {
    const loadBreakdown = async () => {
      try {
        setIsBreakdownLoading(true);
        setBreakdownError("");
        const data = await requestWithRefresh<{ projects: ProjectBreakdown[] }>(
          `/admin/projects/breakdown?month=${selectedMonth}`,
        );
        setBreakdown(data.projects);
      } catch (err) {
        setBreakdownError(
          err instanceof ApiError
            ? err.message
            : "Erro ao carregar o breakdown de projetos.",
        );
      } finally {
        setIsBreakdownLoading(false);
      }
    };
    void loadBreakdown();
  }, [requestWithRefresh, selectedMonth]);

  const sortedBreakdown = useMemo(
    () => [...breakdown].sort((a, b) => b.totalHours - a.totalHours),
    [breakdown],
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.scope) return;

    const scopeHours =
      form.unit === "days" ? Number(form.scope) * 8 : Number(form.scope);
    if (scopeHours <= 0) return;

    try {
      setIsSaving(true);
      const data = await requestWithRefresh<{ project: Project }>("/admin/projects", {
        method: "POST",
        body: { name: form.name.trim(), scopeHours },
      });
      setProjects((current) =>
        [...current, data.project].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao adicionar projeto.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (projectId: string, projectName: string) => {
    if (
      !window.confirm(
        `Remover o projeto "${projectName}"? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }

    try {
      await requestWithRefresh(`/admin/projects/${projectId}`, { method: "DELETE" });
      setProjects((current) => current.filter((p) => p.id !== projectId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao remover projeto.");
    }
  };

  const toggleBreakdown = (projectId: string) => {
    setExpandedProjectIds((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId],
    );
  };

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando projetos...</p>;
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="management" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Projetos</h2>
            <p className="text-sm text-muted-foreground">
              Organize projetos, acompanhe projeções e analise o breakdown.
            </p>
          </div>
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger value="management">Gestão</TabsTrigger>
            <TabsTrigger value="projection">Projeção</TabsTrigger>
            <TabsTrigger value="breakdown">Breakdown</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="management" className="space-y-6">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={handleAdd} className="space-y-4 rounded-md border p-4">
            <h3 className="text-sm font-medium">Adicionar projeto</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="grid gap-2 sm:col-span-1">
                <Label htmlFor="proj-name">Nome</Label>
                <Input
                  id="proj-name"
                  value={form.name}
                  onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
                  placeholder="Ex.: Fechamento mensal"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="proj-scope">Escopo</Label>
                <Input
                  id="proj-scope"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={form.scope}
                  onChange={(e) => setForm((c) => ({ ...c, scope: e.target.value }))}
                  placeholder="Ex.: 40"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="proj-unit">Unidade</Label>
                <select
                  id="proj-unit"
                  title="Unidade do escopo"
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
                  value={form.unit}
                  onChange={(e) =>
                    setForm((c) => ({
                      ...c,
                      unit: e.target.value as "hours" | "days",
                    }))
                  }
                >
                  <option value="hours">Horas</option>
                  <option value="days">Dias (× 8 h)</option>
                </select>
              </div>
            </div>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Salvando..." : "Adicionar"}
            </Button>
          </form>

          {projects.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Nenhum projeto cadastrado.
            </p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Escopo</TableHead>
                    <TableHead className="w-16">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects.map((project) => (
                    <TableRow key={project.id}>
                      <TableCell className="font-medium">
                        {project.name}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {project.scopeHours} h
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          title="Remover projeto"
                          onClick={() => handleDelete(project.id, project.name)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="projection" className="space-y-4">
          <AdminProjection
            session={session}
            selectedMonth={selectedMonth}
            requestWithRefresh={requestWithRefresh}
          />
        </TabsContent>

        <TabsContent value="breakdown" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Breakdown por Projeto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Quais projetos estão gerando mais horas extras? Explore o
                detalhamento por funcionário.
              </p>

              {breakdownError ? (
                <Alert variant="destructive">
                  <AlertDescription>{breakdownError}</AlertDescription>
                </Alert>
              ) : null}

              {isBreakdownLoading ? (
                <p className="text-sm text-muted-foreground">
                  Carregando breakdown...
                </p>
              ) : sortedBreakdown.length === 0 ? (
                <div className="rounded-md border bg-muted/20 p-4 text-sm text-muted-foreground">
                  Nenhum projeto com horas registradas neste mês.
                </div>
              ) : (
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12" />
                        <TableHead>Projeto</TableHead>
                        <TableHead>Horas</TableHead>
                        <TableHead>% do escopo</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Funcionários</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedBreakdown.map((project) => {
                        const isExpanded = expandedProjectIds.includes(
                          project.projectId,
                        );
                        const scopePct =
                          project.scopeHours > 0
                            ? (project.totalHours / project.scopeHours) * 100
                            : 0;
                        return (
                          <>
                            <TableRow key={project.projectId}>
                              <TableCell>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  title={
                                    isExpanded
                                      ? "Recolher detalhes"
                                      : "Expandir detalhes"
                                  }
                                  onClick={() => toggleBreakdown(project.projectId)}
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="h-4 w-4" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4" />
                                  )}
                                </Button>
                              </TableCell>
                              <TableCell className="font-medium">
                                {project.projectName}
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {project.totalHours.toFixed(2)} h
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {scopePct.toFixed(1)}%
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {brlFormatter.format(project.totalValue)}
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {project.employeeCount}
                              </TableCell>
                            </TableRow>
                            {isExpanded && (
                              <TableRow key={`${project.projectId}-details`}>
                                <TableCell colSpan={6} className="bg-muted/30">
                                  <div className="space-y-3 py-2">
                                    <div className="flex items-center justify-between text-sm">
                                      <p className="font-medium">Equipe no projeto</p>
                                      <span className="text-xs text-muted-foreground">
                                        {project.employeeCount} funcionário(s)
                                      </span>
                                    </div>
                                    {project.employees.length === 0 ? (
                                      <p className="text-sm text-muted-foreground">
                                        Nenhum funcionário alocado.
                                      </p>
                                    ) : (
                                      <div className="grid gap-2 sm:grid-cols-2">
                                        {project.employees.map((employee) => (
                                          <div
                                            key={employee.id}
                                            className="rounded-md border bg-background p-3"
                                          >
                                            <p className="text-sm font-semibold">
                                              {employee.name}
                                            </p>
                                            <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                                              <span>
                                                {employee.hours.toFixed(2)} h
                                              </span>
                                              <span>
                                                {brlFormatter.format(employee.value)}
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
