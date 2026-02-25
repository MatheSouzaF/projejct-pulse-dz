# Projetos Globais + Breakdown por Projeto

## Contexto

Funcionalidade planejada para responder: **"Quais projetos estão gerando mais horas extras?"**

### Estado atual

- `Project` tem `userId` — pertence ao funcionário individualmente
- Admin cria projeto passando `userId` no body
- Funcionário lista apenas os próprios projetos
- `DayEntry.projectId` já é FK para `Project` ✓

### Mudança central

Projeto deixa de pertencer a um funcionário e passa a pertencer à empresa (catálogo global). Funcionários apenas associam suas entradas a projetos existentes.

---

## Por que projetos globais?

Com projetos por funcionário, a pergunta "Projeto X concentra muito esforço?" não tem resposta real — "Projeto Foo" do João e "Projeto Foo" da Maria são entidades separadas, sem agregação possível.

Com projetos globais o admin consegue ver:
- Total de horas extras por projeto no mês
- Quantos funcionários estão envolvidos em cada projeto
- % do escopo (`scopeHours`) já consumido em horas extras
- Histórico mensal por projeto

---

## Etapas de implementação

### Etapa 1 — Schema: tornar Project global

**Arquivo:** `server/prisma/schema.prisma`

- Remover campo `userId` de `Project`
- Adicionar `createdById` (opcional — rastreia quem criou, sem restringir acesso)
- Remover `@@index([userId])`

```prisma
model Project {
  id          String     @id @default(cuid())
  name        String
  scopeHours  Float
  createdById String?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  createdBy   User?      @relation("CreatedProjects", fields: [createdById], references: [id], onDelete: SetNull)
  dayEntries  DayEntry[]

  @@index([createdById])
}
```

---

### Etapa 2 — Migration (checkpoint manual)

Rodar no terminal dentro de `server/`:

```bash
npx prisma migrate dev --name global-projects
npx prisma generate
```

> Pré-requisito para todas as etapas seguintes.

---

### Etapa 3 — Backend: ajustar rotas de admin/projects

**Arquivo:** `server/src/routes/admin.routes.ts`

| Endpoint | Antes | Depois |
|---|---|---|
| `GET /admin/projects` | filtra por `userId` (query param) | lista todos os projetos globais |
| `POST /admin/projects` | recebe `userId` no body | remove `userId`, usa `createdById` do token do admin |
| `DELETE /admin/projects/:id` | sem mudança | sem mudança |

---

### Etapa 4 — Backend: ajustar rota do funcionário

**Arquivo:** `server/src/routes/hours.routes.ts`

- `GET /projects`: remove `where: { userId }` — passa a listar todos os projetos globais

---

### Etapa 5 — Backend: novo endpoint de breakdown

**Arquivo:** `server/src/routes/admin.routes.ts`

Novo endpoint: `GET /admin/projects/breakdown?month=YYYY-MM`

Resposta esperada:

```json
{
  "projects": [
    {
      "projectId": "...",
      "projectName": "Projeto Alpha",
      "scopeHours": 160,
      "totalHours": 42.5,
      "totalValue": 1200.00,
      "employeeCount": 3,
      "employees": [
        { "id": "...", "name": "João", "hours": 20, "value": 600 },
        { "id": "...", "name": "Maria", "hours": 22.5, "value": 600 }
      ]
    }
  ]
}
```

---

### Etapa 6 — Frontend: atualizar tipos

**Arquivo:** `src/types.ts`

- `Project` perde `userId`
- Novo tipo `ProjectBreakdown`:

```ts
export type ProjectEmployee = {
  id: string;
  name: string;
  hours: number;
  value: number;
};

export type ProjectBreakdown = {
  projectId: string;
  projectName: string;
  scopeHours: number;
  totalHours: number;
  totalValue: number;
  employeeCount: number;
  employees: ProjectEmployee[];
};
```

---

### Etapa 7 — Frontend: gestão de projetos no Admin

Com projetos globais, a gestão sai da view de um funcionário e ganha seção própria no dashboard admin.

- Nova aba/seção "Projetos" no admin
- Lista projetos com nome e escopo (`scopeHours`)
- Criar e remover projetos

---

### Etapa 8 — Frontend: seletor de projeto no DayEntry

**Arquivo:** `src/components/DayEntry.tsx`

- Hoje busca projetos filtrados por usuário
- Após a mudança no backend (Etapa 4), passa a receber a lista global automaticamente
- Verificar se há lógica de exibição que precisa ajuste

---

### Etapa 9 — Frontend: tela de breakdown por projeto

Nova seção no admin: **"Breakdown por Projeto"**

- Tabela com: projeto, horas totais, % do escopo consumido, valor, nº de funcionários
- Expandir linha para ver detalhamento por funcionário

---

## Ordem de execução

```
Etapa 1 (schema)
    ↓
Etapa 2 (migration — manual)
    ↓
Etapas 3 + 4 (backend: rotas existentes)
    ↓
Etapa 5 (backend: endpoint de breakdown)
    ↓
Etapa 6 (frontend: tipos)
    ↓
Etapas 7 + 8 (frontend: admin projetos + seletor no DayEntry)
    ↓
Etapa 9 (frontend: tela de breakdown)
```

---

## Impactos e cuidados

| Ponto | Detalhe |
|---|---|
| Dados históricos | `DayEntry` com `projectId` que aponta para projetos antigos (por funcionário) continuam válidos após a migration — a FK não muda |
| Campo `projectWorked` legado | `DayEntry` ainda tem `projectWorked` (String). Pode ser ignorado por enquanto ou migrado em etapa futura |
| `scopeHours` | Com projetos globais, o escopo representa o contrato/projeto da empresa, não a estimativa de um funcionário — faz mais sentido semanticamente |
