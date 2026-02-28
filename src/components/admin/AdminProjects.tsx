import { useEffect, useMemo, useState } from "react";
import { Trash2, UserPlus, ChevronDown, ChevronUp, X, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmployeeSelect } from "@/components/ui/EmployeeSelect";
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

type Employee = { id: string; name: string };

type FormState = {
  name: string;
  budget: string;
  scope: string;
  unit: "hours" | "days";
};

const EMPTY_FORM: FormState = { name: "", budget: "", scope: "", unit: "hours" };

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const applyMoneyMask = (value: string): string => {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  const num = parseInt(digits, 10) / 100;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(num);
};

const parseMaskedMoney = (value: string): number => {
  const cleaned = value.replace(/[R$\s.]/g, "").replace(",", ".");
  return parseFloat(cleaned) || 0;
};

export function AdminProjects({
  session,
  selectedMonth,
  requestWithRefresh,
}: AdminProjectsProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [breakdown, setBreakdown] = useState<ProjectBreakdown[]>([]);
  const [isBreakdownLoading, setIsBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState("");
  const [expandedProjectIds, setExpandedProjectIds] = useState<string[]>([]);
  const [managingProjectId, setManagingProjectId] = useState<string | null>(null);
  const [panelMembers, setPanelMembers] = useState<Employee[]>([]);
  const [panelAddId, setPanelAddId] = useState("");
  const [isPanelLoading, setIsPanelLoading] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ name: string; budget: string; scope: string; unit: "hours" | "days" }>({ name: "", budget: "", scope: "", unit: "hours" });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        const [projectsData, employeesData] = await Promise.all([
          requestWithRefresh<{ projects: Project[] }>("/admin/projects"),
          requestWithRefresh<{ employees: Employee[] }>("/admin/employees"),
        ]);
        setProjects(projectsData.projects);
        setEmployees(employeesData.employees);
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
    const budgetValue = parseMaskedMoney(form.budget);

    try {
      setIsSaving(true);
      const data = await requestWithRefresh<{ project: Project }>("/admin/projects", {
        method: "POST",
        body: { name: form.name.trim(), scopeHours, budgetValue, memberIds: selectedMemberIds },
      });
      const newProject = { ...data.project, memberCount: selectedMemberIds.length };
      setProjects((current) =>
        [...current, newProject].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setForm(EMPTY_FORM);
      setSelectedMemberIds([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao adicionar projeto.");
    } finally {
      setIsSaving(false);
    }
  };

  const openEdit = (project: Project) => {
    if (editingProjectId === project.id) {
      setEditingProjectId(null);
      return;
    }
    setEditingProjectId(project.id);
    setEditForm({
      name: project.name,
      budget: project.budgetValue > 0 ? applyMoneyMask(String(Math.round(project.budgetValue * 100))) : "",
      scope: String(project.scopeHours),
      unit: "hours",
    });
  };

  const handleSaveEdit = async (projectId: string) => {
    const scopeHours =
      editForm.unit === "days" ? Number(editForm.scope) * 8 : Number(editForm.scope);
    if (!editForm.name.trim() || scopeHours <= 0) return;
    const budgetValue = parseMaskedMoney(editForm.budget);

    try {
      setIsSavingEdit(true);
      const data = await requestWithRefresh<{ project: Pick<Project, "id" | "name" | "scopeHours" | "budgetValue"> }>(
        `/admin/projects/${projectId}`,
        { method: "PATCH", body: { name: editForm.name.trim(), scopeHours, budgetValue } },
      );
      setProjects((current) =>
        current
          .map((p) => (p.id === projectId ? { ...p, ...data.project } : p))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditingProjectId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao salvar projeto.");
    } finally {
      setIsSavingEdit(false);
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

  const openPanel = async (projectId: string) => {
    if (managingProjectId === projectId) {
      setManagingProjectId(null);
      return;
    }
    setManagingProjectId(projectId);
    setPanelMembers([]);
    setPanelAddId("");
    try {
      setIsPanelLoading(true);
      const data = await requestWithRefresh<{ members: Employee[] }>(
        `/admin/projects/${projectId}/members`,
      );
      setPanelMembers(data.members);
      setPanelAddId("");
    } finally {
      setIsPanelLoading(false);
    }
  };

  const syncMemberCount = (projectId: string, count: number) => {
    setProjects((current) =>
      current.map((p) => (p.id === projectId ? { ...p, memberCount: count } : p)),
    );
  };

  const handleRemoveMember = async (projectId: string, userId: string) => {
    await requestWithRefresh(`/admin/projects/${projectId}/members/${userId}`, {
      method: "DELETE",
    });
    const next = panelMembers.filter((m) => m.id !== userId);
    setPanelMembers(next);
    syncMemberCount(projectId, next.length);
  };

  const handleAddMember = async (projectId: string) => {
    if (!panelAddId) return;
    const nextIds = [...panelMembers.map((m) => m.id), panelAddId];
    await requestWithRefresh(`/admin/projects/${projectId}/members`, {
      method: "PUT",
      body: { memberIds: nextIds },
    });
    const data = await requestWithRefresh<{ members: Employee[] }>(
      `/admin/projects/${projectId}/members`,
    );
    setPanelMembers(data.members);
    setPanelAddId("");
    syncMemberCount(projectId, data.members.length);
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
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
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
                <Label htmlFor="proj-budget">Escopo financeiro</Label>
                <Input
                  id="proj-budget"
                  type="text"
                  inputMode="numeric"
                  value={form.budget}
                  onChange={(e) => setForm((c) => ({ ...c, budget: applyMoneyMask(e.target.value) }))}
                  placeholder="R$ 0,00"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="proj-scope">Escopo de horas</Label>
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
            {employees.length > 0 && (
              <div className="grid gap-2">
                <Label>Participantes</Label>
                <EmployeeSelect
                  items={employees}
                  valueIds={selectedMemberIds}
                  onChange={setSelectedMemberIds}
                  placeholder="Pesquisar e adicionar participantes..."
                />
              </div>
            )}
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
                    <TableHead>Escopo de horas</TableHead>
                    <TableHead>Membros</TableHead>
                    <TableHead className="w-24">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects.map((project) => {
                    const isManaging = managingProjectId === project.id;
                    const isEditing = editingProjectId === project.id;
                    const available = employees.filter(
                      (e) => !panelMembers.some((m) => m.id === e.id),
                    );
                    return (
                      <>
                        <TableRow key={project.id}>
                          <TableCell className="font-medium">
                            {project.name}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {project.scopeHours} h
                            {project.budgetValue > 0 && (
                              <span className="ml-2 text-xs text-muted-foreground/70">
                                · {brlFormatter.format(project.budgetValue)}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs"
                              onClick={() => void openPanel(project.id)}
                            >
                              {project.memberCount ?? 0} membros
                              {isManaging ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </Button>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title="Editar projeto"
                                onClick={() => openEdit(project)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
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
                            </div>
                          </TableCell>
                        </TableRow>
                        {isEditing && (
                          <TableRow key={`${project.id}-edit`}>
                            <TableCell colSpan={4} className="p-0">
                              <div className="border-t bg-muted/30 px-4 py-4">
                                <p className="mb-3 text-sm font-semibold">Editar projeto</p>
                                <div className="space-y-3">
                                  <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                      <Label htmlFor={`edit-name-${project.id}`}>Nome</Label>
                                      <Input
                                        id={`edit-name-${project.id}`}
                                        value={editForm.name}
                                        onChange={(e) => setEditForm((c) => ({ ...c, name: e.target.value }))}
                                      />
                                    </div>
                                    <div className="grid gap-1.5">
                                      <Label htmlFor={`edit-budget-${project.id}`}>Escopo financeiro</Label>
                                      <Input
                                        id={`edit-budget-${project.id}`}
                                        type="text"
                                        inputMode="numeric"
                                        value={editForm.budget}
                                        onChange={(e) => setEditForm((c) => ({ ...c, budget: applyMoneyMask(e.target.value) }))}
                                        placeholder="R$ 0,00"
                                      />
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                      <Label htmlFor={`edit-scope-${project.id}`}>Escopo de horas</Label>
                                      <Input
                                        id={`edit-scope-${project.id}`}
                                        type="number"
                                        min="0.5"
                                        step="0.5"
                                        value={editForm.scope}
                                        onChange={(e) => setEditForm((c) => ({ ...c, scope: e.target.value }))}
                                      />
                                    </div>
                                    <div className="grid gap-1.5">
                                      <Label htmlFor={`edit-unit-${project.id}`}>Unidade</Label>
                                      <select
                                        id={`edit-unit-${project.id}`}
                                        title="Unidade do escopo"
                                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
                                        value={editForm.unit}
                                        onChange={(e) => setEditForm((c) => ({ ...c, unit: e.target.value as "hours" | "days" }))}
                                      >
                                        <option value="hours">Horas</option>
                                        <option value="days">Dias (× 8 h)</option>
                                      </select>
                                    </div>
                                  </div>
                                  <div className="flex gap-2 border-t pt-3">
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={isSavingEdit}
                                      onClick={() => void handleSaveEdit(project.id)}
                                    >
                                      {isSavingEdit ? "Salvando..." : "Salvar"}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setEditingProjectId(null)}
                                    >
                                      Cancelar
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                        {isManaging && (
                          <TableRow key={`${project.id}-panel`}>
                            <TableCell colSpan={4} className="p-0">
                              <div className="border-t bg-muted/30 px-4 py-4">
                                <p className="mb-3 text-sm font-semibold">
                                  Membros de{" "}
                                  <span className="text-foreground">
                                    {project.name}
                                  </span>
                                </p>

                                {isPanelLoading ? (
                                  <p className="text-sm text-muted-foreground">
                                    Carregando...
                                  </p>
                                ) : (
                                  <div className="space-y-4">
                                    {panelMembers.length === 0 ? (
                                      <p className="text-sm text-muted-foreground italic">
                                        Nenhum membro ainda.
                                      </p>
                                    ) : (
                                      <div className="flex flex-wrap gap-2">
                                        {panelMembers.map((m) => (
                                          <span
                                            key={m.id}
                                            className="inline-flex items-center gap-1 rounded-full border bg-background px-3 py-1 text-sm font-medium shadow-sm"
                                          >
                                            {m.name.charAt(0).toUpperCase() +
                                              m.name.slice(1)}
                                            <button
                                              type="button"
                                              title="Remover membro"
                                              className="ml-1 rounded-full p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                              onClick={() =>
                                                void handleRemoveMember(project.id, m.id)
                                              }
                                            >
                                              <X className="h-3 w-3" />
                                            </button>
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    {available.length > 0 && (
                                      <div className="flex items-center gap-2 border-t pt-3">
                                        <EmployeeSelect
                                          items={available}
                                          valueIds={panelAddId ? [panelAddId] : []}
                                          onChange={(ids) =>
                                            setPanelAddId(ids[0] ?? "")
                                          }
                                          isMulti={false}
                                          placeholder="Adicionar funcionário..."
                                        />
                                        <Button
                                          type="button"
                                          size="sm"
                                          disabled={!panelAddId}
                                          onClick={() =>
                                            void handleAddMember(project.id)
                                          }
                                        >
                                          <UserPlus className="mr-1 h-3.5 w-3.5" />
                                          Adicionar
                                        </Button>
                                      </div>
                                    )}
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
                        <TableHead>% escopo de horas</TableHead>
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
