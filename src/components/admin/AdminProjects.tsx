import { useEffect, useState } from "react";
import { Trash2, UserPlus, ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmployeeSelect } from "@/components/ui/EmployeeSelect";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Project } from "../../types";
import { ApiError } from "../../services/api";

type AdminProjectsProps = {
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
};

type Employee = { id: string; name: string };

type FormState = {
  name: string;
  scope: string;
  unit: "hours" | "days";
};

const EMPTY_FORM: FormState = { name: "", scope: "", unit: "hours" };

export function AdminProjects({ requestWithRefresh }: AdminProjectsProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [managingProjectId, setManagingProjectId] = useState<string | null>(null);
  const [panelMembers, setPanelMembers] = useState<Employee[]>([]);
  const [panelAddId, setPanelAddId] = useState("");
  const [isPanelLoading, setIsPanelLoading] = useState(false);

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
        body: { name: form.name.trim(), scopeHours, memberIds: selectedMemberIds },
      });
      const newProject = { ...data.project, memberCount: selectedMemberIds.length };
      setProjects((current) => [...current, newProject].sort((a, b) => a.name.localeCompare(b.name)));
      setForm(EMPTY_FORM);
      setSelectedMemberIds([]);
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
      <h2 className="text-lg font-semibold">Projetos</h2>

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
                setForm((c) => ({ ...c, unit: e.target.value as "hours" | "days" }))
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
            <div className="flex flex-wrap gap-2">
              {employees.map((emp) => (
                <label key={emp.id} className="flex items-center gap-1 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedMemberIds.includes(emp.id)}
                    onChange={(e) =>
                      setSelectedMemberIds((ids) =>
                        e.target.checked ? [...ids, emp.id] : ids.filter((id) => id !== emp.id),
                      )
                    }
                  />
                  {emp.name.charAt(0).toUpperCase() + emp.name.slice(1)}
                </label>
              ))}
            </div>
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
                <TableHead>Escopo</TableHead>
                <TableHead>Membros</TableHead>
                <TableHead className="w-16">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((project) => {
                const isManaging = managingProjectId === project.id;
                const available = employees.filter(
                  (e) => !panelMembers.some((m) => m.id === e.id),
                );
                return (
                  <>
                    <TableRow key={project.id}>
                      <TableCell className="font-medium">{project.name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {project.scopeHours} h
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
                          {isManaging
                            ? <ChevronUp className="h-3 w-3" />
                            : <ChevronDown className="h-3 w-3" />}
                        </Button>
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
                    {isManaging && (
                      <TableRow key={`${project.id}-panel`}>
                        <TableCell colSpan={4} className="p-0">
                          <div className="border-t bg-muted/30 px-4 py-4">
                            <p className="mb-3 text-sm font-semibold">
                              Membros de{" "}
                              <span className="text-foreground">{project.name}</span>
                            </p>

                            {isPanelLoading ? (
                              <p className="text-sm text-muted-foreground">Carregando...</p>
                            ) : (
                              <div className="space-y-4">
                                {/* lista de membros atuais */}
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
                                        {m.name.charAt(0).toUpperCase() + m.name.slice(1)}
                                        <button
                                          type="button"
                                          title="Remover membro"
                                          className="ml-1 rounded-full p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                          onClick={() => void handleRemoveMember(project.id, m.id)}
                                        >
                                          <X className="h-3 w-3" />
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* seção adicionar */}
                                {available.length > 0 && (
                                  <div className="flex items-center gap-2 border-t pt-3">
                                    <select
                                      title="Selecionar funcionário"
                                      className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                                      value={panelAddId}
                                      onChange={(e) => setPanelAddId(e.target.value)}
                                    >
                                      <option value="">Adicionar funcionário...</option>
                                      {available.map((e) => (
                                        <option key={e.id} value={e.id}>
                                          {e.name.charAt(0).toUpperCase() + e.name.slice(1)}
                                        </option>
                                      ))}
                                    </select>
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={!panelAddId}
                                      onClick={() => void handleAddMember(project.id)}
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
    </div>
  );
}
