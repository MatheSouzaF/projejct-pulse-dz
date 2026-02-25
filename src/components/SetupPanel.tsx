import { useState, type FormEvent } from "react";
import { apiRequest } from "../services/api";
import type { AuthUser } from "../types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

type SetupPanelProps = {
  onSetupComplete: () => void;
};

export function SetupPanel({ onSetupComplete }: SetupPanelProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!name || !email || !password) {
      setErrorMessage("Preencha todos os campos.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    try {
      setIsLoading(true);
      await apiRequest<{ user: AuthUser }>("/setup/bootstrap", {
        method: "POST",
        body: { name, email, password },
      });

      onSetupComplete();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Erro ao configurar.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Configuração Inicial</CardTitle>
          <CardDescription>
            Crie a conta de administrador do sistema. Esta etapa só ocorre uma
            vez.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <div className="grid gap-2">
              <Label htmlFor="setup-name">Nome</Label>
              <Input
                id="setup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: João Silva"
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="setup-email">Email</Label>
              <Input
                id="setup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex.: admin@empresa.com"
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="setup-password">Senha</Label>
              <Input
                id="setup-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                required
              />
            </div>

            {errorMessage ? (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" disabled={isLoading} className="w-full">
              {isLoading ? "Configurando..." : "Criar conta de administrador"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
