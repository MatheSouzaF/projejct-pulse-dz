import { useState, type FormEvent } from "react";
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

type AuthPanelProps = {
  errorMessage: string;
  initialInviteCode?: string;
  onLogin: (email: string, password: string) => void;
  onRegister: (
    name: string,
    email: string,
    password: string,
    inviteCode: string,
  ) => void;
};

export function AuthPanel({
  errorMessage,
  initialInviteCode = "",
  onLogin,
  onRegister,
}: AuthPanelProps) {
  const [mode, setMode] = useState<"login" | "register">(
    initialInviteCode ? "register" : "login",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState(initialInviteCode);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mode === "login") {
      onLogin(email.trim().toLowerCase(), password);
      return;
    }

    onRegister(
      name.trim(),
      email.trim().toLowerCase(),
      password,
      inviteCode.trim().toUpperCase(),
    );
  };

  const isLogin = mode === "login";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{isLogin ? "Entrar" : "Criar conta"}</CardTitle>
          <CardDescription>
            {isLogin
              ? "Acesse sua conta de horas extras"
              : "Use seu código de convite para começar"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={handleSubmit}>
            {!isLogin ? (
              <div className="grid gap-2">
                <Label htmlFor="auth-name">Nome</Label>
                <Input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Matheus"
                  required={!isLogin}
                />
              </div>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex.: matheus@email.com"
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="auth-password">Senha</Label>
              <Input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                required
              />
            </div>

            {!isLogin ? (
              <div className="grid gap-2">
                <Label htmlFor="auth-invite">Código de convite</Label>
                <Input
                  id="auth-invite"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Ex.: A1B2C3D4"
                  required={!isLogin}
                />
              </div>
            ) : null}

            {errorMessage ? (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex gap-2">
              <Button type="submit" className="flex-1">
                {isLogin ? "Entrar" : "Cadastrar"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMode(isLogin ? "register" : "login");
                  setInviteCode("");
                }}
              >
                {isLogin ? "Criar conta" : "Já tenho conta"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
