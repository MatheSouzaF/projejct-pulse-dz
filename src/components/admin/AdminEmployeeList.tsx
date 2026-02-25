import { useEffect, useState } from "react";
import { Search, AlertTriangle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AuthUser, EmployeeSummary } from "../../types";
import { ApiError } from "../../services/api";

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type AdminEmployeeListProps = {
  session: AuthSession;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
  onViewEmployee: (employeeId: string, employeeName: string) => void;
};

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const getCurrentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

type SalaryDialogState = {
  employeeId: string;
  employeeName: string;
  currentSalary: number;
};

export function AdminEmployeeList({
  requestWithRefresh,
  onViewEmployee,
}: AdminEmployeeListProps) {
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [salaryDialog, setSalaryDialog] = useState<SalaryDialogState | null>(null);
  const [salaryInput, setSalaryInput] = useState("");
  const [isSavingSalary, setIsSavingSalary] = useState(false);
  const [salaryError, setSalaryError] = useState("");

  const load = async () => {
    try {
      setIsLoading(true);
      const data = await requestWithRefresh<{ employees: EmployeeSummary[] }>(
        "/admin/employees",
      );
      setEmployees(data.employees);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Erro ao carregar funcionários.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [requestWithRefresh]);

  const handleDelete = async (employeeId: string, employeeName: string) => {
    if (
      !window.confirm(
        `Tem certeza que deseja remover ${employeeName}? Todos os registros de horas serão excluídos.`,
      )
    ) {
      return;
    }

    try {
      setDeletingId(employeeId);
      await requestWithRefresh(`/admin/employees/${employeeId}`, {
        method: "DELETE",
      });
      setEmployees((current) => current.filter((e) => e.id !== employeeId));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Erro ao remover funcionário.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openSalaryDialog = (employee: EmployeeSummary) => {
    setSalaryDialog({
      employeeId: employee.id,
      employeeName: employee.name,
      currentSalary: employee.currentMonth?.salary ?? 0,
    });
    setSalaryInput(String(employee.currentMonth?.salary ?? ""));
    setSalaryError("");
  };

  const closeSalaryDialog = () => {
    setSalaryDialog(null);
    setSalaryInput("");
    setSalaryError("");
  };

  const handleSaveSalary = async () => {
    if (!salaryDialog) return;

    const value = parseFloat(salaryInput.replace(",", "."));
    if (isNaN(value) || value < 0) {
      setSalaryError("Informe um valor válido.");
      return;
    }

    try {
      setIsSavingSalary(true);
      setSalaryError("");
      await requestWithRefresh(`/admin/employees/${salaryDialog.employeeId}/salary`, {
        method: "PUT",
        body: { salary: value, month: getCurrentMonth() },
      });

      // Atualiza localmente sem recarregar tudo
      setEmployees((current) =>
        current.map((e) => {
          if (e.id !== salaryDialog.employeeId) return e;
          const month = getCurrentMonth();
          const prevMonth = e.currentMonth;
          return {
            ...e,
            currentMonth: {
              month,
              totalHours: prevMonth?.totalHours ?? 0,
              totalValue: prevMonth
                ? (prevMonth.totalHours * value) / 160
                : 0,
              salary: value,
            },
          };
        }),
      );

      closeSalaryDialog();
    } catch (err) {
      setSalaryError(
        err instanceof ApiError ? err.message : "Erro ao salvar salário.",
      );
    } finally {
      setIsSavingSalary(false);
    }
  };

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando funcionários...</p>;
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  const filtered = search
    ? employees.filter(
        (e) =>
          e.name.toLowerCase().includes(search.toLowerCase()) ||
          e.email.toLowerCase().includes(search.toLowerCase()),
      )
    : employees;

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold">Funcionários ({employees.length})</h2>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar por nome ou email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            {search ? "Nenhum funcionário encontrado." : "Nenhum funcionário cadastrado ainda."}
          </p>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Horas (mês)</TableHead>
                  <TableHead>Valor (mês)</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((employee) => {
                  const hasSalary =
                    employee.currentMonth !== null && employee.currentMonth.salary > 0;

                  return (
                    <TableRow key={employee.id}>
                      <TableCell className="font-medium">{employee.name}</TableCell>
                      <TableCell className="text-muted-foreground">{employee.email}</TableCell>
                      <TableCell>
                        {employee.currentMonth
                          ? `${employee.currentMonth.totalHours.toFixed(2)} h`
                          : "—"}
                      </TableCell>
                      <TableCell>
                        {hasSalary ? (
                          brlFormatter.format(employee.currentMonth!.totalValue)
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-600 dark:text-amber-500">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Sem salário
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            title="Configurar salário"
                            onClick={() => openSalaryDialog(employee)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onViewEmployee(employee.id, employee.name)}
                          >
                            Ver detalhes
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => handleDelete(employee.id, employee.name)}
                            disabled={deletingId === employee.id}
                          >
                            {deletingId === employee.id ? "Removendo..." : "Remover"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={salaryDialog !== null} onOpenChange={(open) => { if (!open) closeSalaryDialog(); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Configurar salário</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              Salário mensal de <span className="font-medium text-foreground">{salaryDialog?.employeeName}</span> para o mês atual.
            </p>
            <div className="space-y-1">
              <label htmlFor="salary-input" className="text-sm font-medium">
                Salário (R$)
              </label>
              <Input
                id="salary-input"
                type="number"
                min="0"
                step="0.01"
                placeholder="Ex: 5000"
                value={salaryInput}
                onChange={(e) => setSalaryInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void handleSaveSalary(); }}
              />
            </div>
            {salaryError ? (
              <p className="text-sm text-destructive">{salaryError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeSalaryDialog} disabled={isSavingSalary}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleSaveSalary()} disabled={isSavingSalary}>
              {isSavingSalary ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
