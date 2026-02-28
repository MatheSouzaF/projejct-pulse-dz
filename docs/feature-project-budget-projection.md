# Feature: Escopo Financeiro e Projeção de Valor por Projeto

## Visão Geral

Duas melhorias na aba **Projetos** do painel admin:

1. **Novo campo `budgetValue`** no formulário de criação de projeto (escopo financeiro), com renomeação do campo de horas para "Escopo de horas" e ajuste no layout do formulário.
2. **Nova tela de Projeção** baseada em valor monetário: quanto já foi gasto vs. o orçamento do projeto, com indicador de percentual de consumo do budget.

---

## Prompts de Implementação

Use cada prompt abaixo em sequência. Cada um é independente e pode ser executado separadamente.

---

### Prompt 1 — Banco de dados: adicionar `budgetValue` ao modelo `Project`

```
No arquivo `server/prisma/schema.prisma`, adicione o campo `budgetValue Float @default(0)` ao modelo `Project`, logo após o campo `scopeHours`. Depois, crie e aplique a migration com o nome `add_budget_value_to_project`.

Contexto do modelo atual:
model Project {
  id          String     @id @default(cuid())
  name        String
  scopeHours  Float
  createdById String?
  ...
}

Adicione:
  budgetValue Float @default(0)

Comando para criar e aplicar a migration:
  cd server && npx prisma migrate dev --name add_budget_value_to_project
```

---

### Prompt 2 — Backend: expor e aceitar `budgetValue` nas rotas de projetos

```
No arquivo `server/src/routes/admin.routes.ts`, faça as seguintes alterações:

1. **GET /admin/projects** (linha ~501): inclua `budgetValue: true` no `select` do `prisma.project.findMany` e adicione `budgetValue: project.budgetValue` no objeto de retorno do `.map`.

2. **GET /admin/projects/breakdown** (linha ~524):
   - No `select` da query de `entries`, inclua `budgetValue: true` dentro de `project: { select: { ... } }`.
   - No `projectMap`, adicione o campo `budgetValue: number` ao tipo do mapa e preencha-o com `entry.project.budgetValue` ao criar uma nova entrada.
   - No retorno final `.map`, inclua `budgetValue: proj.budgetValue`.

3. **POST /admin/projects** (linha ~614):
   - No `bodySchema` (zod), adicione `budgetValue: z.number().min(0).default(0)`.
   - Desestruture `budgetValue` do `parsed.data`.
   - Passe `budgetValue` no `prisma.project.create({ data: { ..., budgetValue } })`.
   - Inclua `budgetValue: true` no `select` do create e retorne `budgetValue` no JSON de resposta.
```

---

### Prompt 3 — Frontend: atualizar tipos TypeScript

```
No arquivo `src/types.ts`, faça as seguintes alterações:

1. No tipo `Project`, adicione o campo `budgetValue: number` após `scopeHours`:
   export type Project = {
     id: string;
     name: string;
     scopeHours: number;
     budgetValue: number;   // <-- novo
     memberCount?: number;
   };

2. No tipo `ProjectBreakdown`, adicione o campo `budgetValue: number` após `scopeHours`:
   export type ProjectBreakdown = {
     projectId: string;
     projectName: string;
     scopeHours: number;
     budgetValue: number;   // <-- novo
     totalHours: number;
     totalValue: number;
     employeeCount: number;
     employees: ProjectEmployee[];
   };
```

---

### Prompt 4 — Frontend: reformular o formulário de criação de projetos

```
No arquivo `src/components/admin/AdminProjects.tsx`, faça as seguintes alterações no formulário de criação de projeto:

1. No tipo `FormState`, adicione o campo `budget: string`:
   type FormState = {
     name: string;
     budget: string;   // <-- novo (valor monetário do projeto)
     scope: string;
     unit: "hours" | "days";
   };

2. Atualize `EMPTY_FORM` para incluir `budget: ""`.

3. Na função `handleAdd`:
   - Leia `form.budget` e converta para número: `const budgetValue = Number(form.budget.replace(",", ".")) || 0`
   - Passe `budgetValue` no body da requisição POST junto com `name`, `scopeHours` e `memberIds`.

4. **Novo layout do formulário** (substitua o grid atual de 3 colunas):

   Linha 1 — Nome (largura total):
   <div className="grid gap-2">
     <Label htmlFor="proj-name">Nome</Label>
     <Input id="proj-name" ... placeholder="Ex.: Fechamento mensal" required />
   </div>

   Linha 2 — Escopo financeiro (largura total):
   <div className="grid gap-2">
     <Label htmlFor="proj-budget">Escopo financeiro</Label>
     <Input
       id="proj-budget"
       type="number"
       min="0"
       step="0.01"
       value={form.budget}
       onChange={(e) => setForm((c) => ({ ...c, budget: e.target.value }))}
       placeholder="Ex.: 15000.00"
     />
   </div>

   Linha 3 — Duas colunas: "Escopo de horas" + "Unidade":
   <div className="grid grid-cols-2 gap-3">
     <div className="grid gap-2">
       <Label htmlFor="proj-scope">Escopo de horas</Label>
       <Input id="proj-scope" type="number" min="0.5" step="0.5" ... placeholder="Ex.: 40" required />
     </div>
     <div className="grid gap-2">
       <Label htmlFor="proj-unit">Unidade</Label>
       <select id="proj-unit" ...>
         <option value="hours">Horas</option>
         <option value="days">Dias (× 8 h)</option>
       </select>
     </div>
   </div>

   Linha 4 — Participantes (como está hoje, sem alteração).

5. Na tabela de listagem de projetos, atualize o `<TableHead>Escopo</TableHead>` para `<TableHead>Escopo de horas</TableHead>`.
   Na célula correspondente, exiba também o budget se disponível:
   <TableCell className="text-sm text-muted-foreground">
     {project.scopeHours} h
     {project.budgetValue > 0 && (
       <span className="ml-2 text-xs text-muted-foreground/70">
         · {brlFormatter.format(project.budgetValue)}
       </span>
     )}
   </TableCell>
```

---

### Prompt 5 — Frontend: nova aba de Projeção baseada em valor

```
Substitua completamente o conteúdo do arquivo `src/components/admin/AdminProjection.tsx` pela implementação abaixo.

A nova projeção abandona a visão por funcionário e passa a mostrar, **por projeto**, o consumo do orçamento (budgetValue). Para cada projeto que tenha `budgetValue > 0`, exibe:
- Barra de progresso colorida: verde até 75%, amarela de 75–90%, vermelha acima de 90%
- Valor já gasto (`totalValue`) vs. orçamento (`budgetValue`)
- Percentual consumido
- Horas registradas vs. escopo de horas
- Status textual (ex.: "80% do orçamento consumido")

**Fonte de dados:** `GET /admin/projects/breakdown?month=YYYY-MM` (já retorna `totalValue`, `totalHours`, `scopeHours`, e após o Prompt 2 retornará `budgetValue`).

**Estrutura do componente:**

```tsx
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AuthUser, ProjectBreakdown } from "../../types";

const brlFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

type AdminProjectionProps = {
  session: { token: string; refreshToken: string; user: AuthUser };
  selectedMonth: string;
  requestWithRefresh: <T>(path: string, options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown }) => Promise<T>;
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
          `/admin/projects/breakdown?month=${selectedMonth}`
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

  // Resumo global
  const totalBudget = withBudget.reduce((s, p) => s + p.budgetValue, 0);
  const totalSpent = withBudget.reduce((s, p) => s + p.totalValue, 0);
  const globalPct = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  return (
    <div className="space-y-4">
      {/* Card de resumo global */}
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

      {/* Cards por projeto (com orçamento definido) */}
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
              {/* Barra de orçamento */}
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

              {/* Barra de horas */}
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

      {/* Projetos sem orçamento mas com horas */}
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
```
```

---

## Ordem de Execução Recomendada

```
Prompt 1 → Prompt 2 → Prompt 3 → Prompt 4 → Prompt 5
```

Cada prompt depende do anterior. Após o Prompt 1, rode `npx prisma generate` no diretório `server/` para atualizar o client do Prisma antes de prosseguir.

---

## Resumo das Mudanças por Arquivo

| Arquivo | O que muda |
|---|---|
| `server/prisma/schema.prisma` | Adiciona `budgetValue Float @default(0)` ao modelo `Project` |
| `server/prisma/migrations/...` | Nova migration `add_budget_value_to_project` |
| `server/src/routes/admin.routes.ts` | GET projects, GET breakdown e POST projects passam a ler/escrever `budgetValue` |
| `src/types.ts` | `Project` e `ProjectBreakdown` ganham campo `budgetValue: number` |
| `src/components/admin/AdminProjects.tsx` | Novo campo de budget no form, layout reorganizado, label "Escopo de horas" |
| `src/components/admin/AdminProjection.tsx` | Substituído por projeção financeira por projeto com barra de consumo de orçamento |

---

## Lógica de Cores da Barra de Progresso

| Percentual consumido | Cor |
|---|---|
| 0–74% | Azul (primary) — saudável |
| 75–89% | Amarelo — atenção |
| 90%+ | Vermelho (destructive) — crítico |

---

## Campos do Formulário — Layout Final

```
┌─────────────────────────────────────────┐
│ Nome                                    │
│ [________________________]              │
├─────────────────────────────────────────┤
│ Escopo financeiro                       │
│ [________________________]  (R$ valor)  │
├──────────────────────┬──────────────────┤
│ Escopo de horas      │ Unidade          │
│ [__________]         │ [Horas ▾]        │
├─────────────────────────────────────────┤
│ Participantes                           │
│ [Pesquisar e adicionar participantes…]  │
└─────────────────────────────────────────┘
```
