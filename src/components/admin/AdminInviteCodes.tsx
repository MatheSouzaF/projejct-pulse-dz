import { useEffect, useState } from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AuthUser, InviteCode } from "../../types";
import { ApiError } from "../../services/api";

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type AdminInviteCodesProps = {
  session: AuthSession;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
};

const getCodeStatus = (
  code: InviteCode,
): { label: string; variant: "success" | "secondary" | "destructive" | "outline" } => {
  if (code.usedById) return { label: "Utilizado", variant: "secondary" };
  if (code.revokedAt) return { label: "Revogado", variant: "destructive" };
  if (code.expiresAt && new Date(code.expiresAt) <= new Date()) {
    return { label: "Expirado", variant: "outline" };
  }
  return { label: "Ativo", variant: "success" };
};

export function AdminInviteCodes({ requestWithRefresh }: AdminInviteCodesProps) {
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = async () => {
    try {
      setIsLoading(true);
      const data = await requestWithRefresh<{ codes: InviteCode[] }>(
        "/admin/invite-codes",
      );
      setCodes(data.codes);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Erro ao carregar códigos.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [requestWithRefresh]);

  const handleGenerate = async () => {
    try {
      setIsGenerating(true);
      const data = await requestWithRefresh<{ inviteCode: InviteCode }>(
        "/admin/invite-codes",
        { method: "POST", body: {} },
      );
      setCodes((current) => [data.inviteCode, ...current]);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Erro ao gerar código.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRevoke = async (codeId: string) => {
    if (!window.confirm("Revogar este código? Ele não poderá mais ser utilizado.")) {
      return;
    }

    try {
      await requestWithRefresh(`/admin/invite-codes/${codeId}`, {
        method: "DELETE",
      });
      setCodes((current) =>
        current.map((c) =>
          c.id === codeId ? { ...c, revokedAt: new Date().toISOString() } : c,
        ),
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Erro ao revogar código.",
      );
    }
  };

  const handleCopy = async (code: string, id: string) => {
    try {
      const inviteUrl = `${window.location.origin}/?invite=${code}`;
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Não foi possível copiar o link.");
    }
  };

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando códigos...</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Códigos de Convite</h2>
        <Button type="button" onClick={handleGenerate} disabled={isGenerating}>
          {isGenerating ? "Gerando..." : "Gerar novo código"}
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        Gere um link de convite e envie ao funcionário. Ao clicar, ele será direcionado direto para
        o cadastro.
      </p>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {codes.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">Nenhum código gerado ainda.</p>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Utilizado por</TableHead>
                <TableHead>Gerado em</TableHead>
                <TableHead>Expira em</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {codes.map((code) => {
                const status = getCodeStatus(code);
                return (
                  <TableRow key={code.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {code.code}
                        </code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Copiar link de convite"
                          onClick={() => handleCopy(code.code, code.id)}
                        >
                          {copiedId === code.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {code.usedBy ? `${code.usedBy.name} (${code.usedBy.email})` : "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {new Date(code.createdAt).toLocaleDateString("pt-BR")}
                    </TableCell>
                    <TableCell className="text-sm">
                      {code.expiresAt
                        ? new Date(code.expiresAt).toLocaleDateString("pt-BR")
                        : "Sem expiração"}
                    </TableCell>
                    <TableCell>
                      {!code.usedById && !code.revokedAt ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => handleRevoke(code.id)}
                        >
                          Revogar
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
