import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type FormState = {
  name: string;
  scope: string;
  unit: "hours" | "days";
};

const EMPTY_FORM: FormState = { name: "", scope: "", unit: "hours" };

export function AdminProjects({ requestWithRefresh }: AdminProjectsProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoading(true);
        const data = await requestWithRefresh<{ projects: Project[] }>("/admin/projects");
        setProjects(data.projects);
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
        body: { name: form.name.trim(), scopeHours },
      });
      setProjects((current) => [...current, data.project].sort((a, b) => a.name.localeCompare(b.name)));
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
                  <TableCell className="font-medium">{project.name}</TableCell>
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
    </div>
  );
}
