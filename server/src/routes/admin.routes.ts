import { Router } from "express";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ensureAuth } from "../middlewares/ensure-auth.js";
import { ensureRole } from "../middlewares/ensure-role.js";
import type { AuthRequest } from "../types/auth.js";

const adminRoutes = Router();

adminRoutes.use(ensureAuth, ensureRole("SUPER_ADMIN"));

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/);

const getCurrentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const shiftMonth = (month: string, offset: number): string => {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const computeMonthStats = async (month: string) => {
  const records = await prisma.monthlyRecord.findMany({
    where: { month },
    include: { dayEntries: true },
  });

  let totalHours = 0;
  let totalValue = 0;
  let activeEmployees = 0;

  for (const record of records) {
    const hourlyRate = record.salary / 160;
    let recordHours = 0;
    for (const entry of record.dayEntries) {
      totalHours += entry.workedHours;
      totalValue += entry.workedHours * hourlyRate;
      recordHours += entry.workedHours;
    }
    if (recordHours > 0) activeEmployees += 1;
  }

  return {
    totalHours: Math.round(totalHours * 100) / 100,
    totalValue: Math.round(totalValue * 100) / 100,
    activeEmployees,
  };
};

const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const calculateWorkedHours = (startTime: string, endTime: string): number => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (end === start) return 0;
  const resolvedEnd = end < start ? end + 24 * 60 : end;
  return (resolvedEnd - start) / 60;
};

const saveHoursSchema = z.object({
  salary: z.number().min(0),
  calculationModels: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1),
        multiplier: z.number().positive(),
      }),
    )
    .default([]),
  days: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/),
      projectId: z.string().trim().default(""),
      calculationModelId: z.string().trim().default(""),
    }),
  ),
});

// GET /admin/stats
adminRoutes.get("/stats", async (request: AuthRequest, response) => {
  const monthParam = request.query.month;
  const currentMonth =
    typeof monthParam === "string" && monthSchema.safeParse(monthParam).success
      ? monthParam
      : getCurrentMonth();

  // Months: [M-5, M-4, M-3, M-2, M-1, M]  (oldest → current)
  const historyMonths = Array.from({ length: 6 }, (_, i) =>
    shiftMonth(currentMonth, -(5 - i)),
  );

  const [totalEmployees, ...monthStats] = await Promise.all([
    prisma.user.count({ where: { role: "EMPLOYEE" } }),
    ...historyMonths.map((m) => computeMonthStats(m)),
  ]);

  // Index 5 = current, 4 = prev, 3 = prev2, 2 = prev3
  const current = monthStats[5];
  const prev = monthStats[4];
  const prev2 = monthStats[3];
  const prev3 = monthStats[2];

  const avg3months = {
    totalHours:
      Math.round(((prev.totalHours + prev2.totalHours + prev3.totalHours) / 3) * 100) / 100,
    totalValue:
      Math.round(((prev.totalValue + prev2.totalValue + prev3.totalValue) / 3) * 100) / 100,
    activeEmployees:
      Math.round(
        ((prev.activeEmployees + prev2.activeEmployees + prev3.activeEmployees) / 3) * 10,
      ) / 10,
  };

  const history = historyMonths.map((month, i) => ({
    month,
    totalHours: monthStats[i].totalHours,
    totalValue: monthStats[i].totalValue,
    activeEmployees: monthStats[i].activeEmployees,
  }));

  return response.status(200).json({
    totalEmployees,
    activeEmployeesThisMonth: current.activeEmployees,
    currentMonth,
    totalHoursThisMonth: current.totalHours,
    totalValueThisMonth: current.totalValue,
    prevMonth: {
      totalHours: prev.totalHours,
      totalValue: prev.totalValue,
      activeEmployees: prev.activeEmployees,
    },
    avg3months,
    history,
  });
});

// GET /admin/employees
adminRoutes.get("/employees", async (request: AuthRequest, response) => {
  const monthParam = request.query.month;
  const currentMonth =
    typeof monthParam === "string" && monthSchema.safeParse(monthParam).success
      ? monthParam
      : getCurrentMonth();

  const employees = await prisma.user.findMany({
    where: { role: "EMPLOYEE" },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
    },
    orderBy: { name: "asc" },
  });

  const monthlyRecords = await prisma.monthlyRecord.findMany({
    where: {
      month: currentMonth,
      userId: { in: employees.map((e) => e.id) },
    },
    include: { dayEntries: true },
  });

  const recordByUserId = new Map(monthlyRecords.map((r) => [r.userId, r]));

  const result = employees.map((employee) => {
    const record = recordByUserId.get(employee.id);

    if (!record) {
      return {
        ...employee,
        currentMonth: null,
      };
    }

    const hourlyRate = record.salary / 160;
    const totalHours = record.dayEntries.reduce(
      (sum, e) => sum + e.workedHours,
      0,
    );
    const totalValue = totalHours * hourlyRate;

    return {
      ...employee,
      currentMonth: {
        month: currentMonth,
        totalHours: Math.round(totalHours * 100) / 100,
        totalValue: Math.round(totalValue * 100) / 100,
        salary: record.salary,
      },
    };
  });

  return response.status(200).json({ employees: result });
});

// GET /admin/employees/:userId/hours
adminRoutes.get(
  "/employees/:userId/hours",
  async (request: AuthRequest, response) => {
    const { userId } = request.params;

    const employee = await prisma.user.findUnique({
      where: { id: userId, role: "EMPLOYEE" },
      select: { id: true },
    });

    if (!employee) {
      return response
        .status(404)
        .json({ message: "Funcionário não encontrado." });
    }

    const monthParam = request.query.month;
    const month =
      typeof monthParam === "string" &&
      monthSchema.safeParse(monthParam).success
        ? monthParam
        : getCurrentMonth();

    const record = await prisma.monthlyRecord.findUnique({
      where: { userId_month: { userId, month } },
      include: {
        dayEntries: {
          orderBy: { date: "asc" },
          include: { project: { select: { id: true, name: true } } },
        },
      },
    });

    if (!record) {
      return response
        .status(200)
        .json({ salary: 0, month, days: [], calculationModels: [] });
    }

    const modelRows = await prisma.$queryRaw<
      Array<{ modelsJson: string | null }>
    >`
      SELECT "modelsJson"
      FROM "MonthlyRecord"
      WHERE "id" = ${record.id}
      LIMIT 1
    `;

    let storedModels: Array<{ id: string; name: string; multiplier: number }> =
      [];

    try {
      const parsed = JSON.parse(modelRows[0]?.modelsJson ?? "[]") as unknown;
      if (Array.isArray(parsed)) {
        storedModels = parsed as typeof storedModels;
      }
    } catch {
      storedModels = [];
    }

    return response.status(200).json({
      salary: record.salary,
      month,
      days: record.dayEntries.map((entry) => ({
        id: entry.id,
        date: entry.date.toISOString().slice(0, 10),
        startTime: entry.startTime,
        endTime: entry.endTime,
        projectId: entry.projectId ?? "",
        projectName: entry.project?.name ?? "",
        calculationModelId: entry.calculationModelId,
      })),
      calculationModels: storedModels,
    });
  },
);

// PUT /admin/employees/:userId/hours
adminRoutes.put(
  "/employees/:userId/hours",
  async (request: AuthRequest, response) => {
    const { userId } = request.params;

    const employee = await prisma.user.findUnique({
      where: { id: userId, role: "EMPLOYEE" },
      select: { id: true },
    });

    if (!employee) {
      return response
        .status(404)
        .json({ message: "Funcionário não encontrado." });
    }

    const monthParam = request.query.month;

    if (
      typeof monthParam !== "string" ||
      !monthSchema.safeParse(monthParam).success
    ) {
      return response
        .status(400)
        .json({ message: "Mês inválido. Use YYYY-MM." });
    }

    const parsed = saveHoursSchema.safeParse(request.body);

    if (!parsed.success) {
      return response.status(400).json({ message: parsed.error.flatten() });
    }

    const { salary, days, calculationModels } = parsed.data;

    const monthlyRecord = await prisma.monthlyRecord.upsert({
      where: { userId_month: { userId, month: monthParam } },
      create: { userId, month: monthParam, salary },
      update: { salary },
    });

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE "MonthlyRecord"
        SET "modelsJson" = ${JSON.stringify(calculationModels)}
        WHERE "id" = ${monthlyRecord.id}
      `;

      await tx.dayEntry.deleteMany({
        where: { monthlyRecordId: monthlyRecord.id },
      });

      if (days.length > 0) {
        await tx.dayEntry.createMany({
          data: days.map((entry) => ({
            monthlyRecordId: monthlyRecord.id,
            date: new Date(`${entry.date}T00:00:00.000Z`),
            startTime: entry.startTime,
            endTime: entry.endTime,
            projectId: entry.projectId || null,
            calculationModelId: entry.calculationModelId,
            workedHours: calculateWorkedHours(entry.startTime, entry.endTime),
          })),
        });
      }
    });

    return response.status(200).json({ message: "Horas salvas com sucesso." });
  },
);

// PUT /admin/employees/:userId/salary
adminRoutes.put(
  "/employees/:userId/salary",
  async (request: AuthRequest, response) => {
    const { userId } = request.params;

    const employee = await prisma.user.findUnique({
      where: { id: userId, role: "EMPLOYEE" },
      select: { id: true },
    });

    if (!employee) {
      return response.status(404).json({ message: "Funcionário não encontrado." });
    }

    const bodySchema = z.object({
      salary: z.number().min(0),
      month: z.string().regex(/^\d{4}-\d{2}$/),
    });

    const parsed = bodySchema.safeParse(request.body);

    if (!parsed.success) {
      return response.status(400).json({ message: parsed.error.flatten() });
    }

    const { salary, month } = parsed.data;

    await prisma.monthlyRecord.upsert({
      where: { userId_month: { userId, month } },
      create: { userId, month, salary },
      update: { salary },
    });

    return response.status(200).json({ message: "Salário atualizado com sucesso." });
  },
);

// DELETE /admin/employees/:userId
adminRoutes.delete(
  "/employees/:userId",
  async (request: AuthRequest, response) => {
    const { userId } = request.params;

    const employee = await prisma.user.findUnique({
      where: { id: userId, role: "EMPLOYEE" },
      select: { id: true },
    });

    if (!employee) {
      return response
        .status(404)
        .json({ message: "Funcionário não encontrado." });
    }

    await prisma.user.delete({ where: { id: userId } });

    return response
      .status(200)
      .json({ message: "Funcionário removido com sucesso." });
  },
);

// POST /admin/invite-codes
adminRoutes.post(
  "/invite-codes",
  async (request: AuthRequest, response) => {
    const adminId = request.user?.sub;

    if (!adminId) {
      return response.status(401).json({ message: "Não autenticado." });
    }

    const bodySchema = z.object({
      expiresAt: z.string().datetime().optional(),
    });

    const parsed = bodySchema.safeParse(request.body);

    if (!parsed.success) {
      return response.status(400).json({ message: parsed.error.flatten() });
    }

    const code = randomBytes(4).toString("hex").toUpperCase();

    const inviteCode = await prisma.inviteCode.create({
      data: {
        code,
        generatedById: adminId,
        expiresAt: parsed.data.expiresAt
          ? new Date(parsed.data.expiresAt)
          : null,
      },
    });

    return response.status(201).json({ inviteCode });
  },
);

// GET /admin/invite-codes
adminRoutes.get("/invite-codes", async (_request: AuthRequest, response) => {
  const codes = await prisma.inviteCode.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      usedBy: { select: { name: true, email: true } },
    },
  });

  return response.status(200).json({ codes });
});

// DELETE /admin/invite-codes/:codeId
adminRoutes.delete(
  "/invite-codes/:codeId",
  async (request: AuthRequest, response) => {
    const { codeId } = request.params;

    const code = await prisma.inviteCode.findUnique({
      where: { id: codeId },
    });

    if (!code) {
      return response.status(404).json({ message: "Código não encontrado." });
    }

    if (code.usedById) {
      return response
        .status(400)
        .json({ message: "Não é possível revogar um código já utilizado." });
    }

    await prisma.inviteCode.update({
      where: { id: codeId },
      data: { revokedAt: new Date() },
    });

    return response
      .status(200)
      .json({ message: "Código revogado com sucesso." });
  },
);

// GET /admin/projects
adminRoutes.get("/projects", async (_request: AuthRequest, response) => {
  const projects = await prisma.project.findMany({
    select: {
      id: true,
      name: true,
      scopeHours: true,
      budgetValue: true,
      createdAt: true,
      _count: { select: { members: true } },
    },
    orderBy: { name: "asc" },
  });

  return response.status(200).json({
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      scopeHours: project.scopeHours,
      budgetValue: project.budgetValue,
      createdAt: project.createdAt,
      memberCount: project._count.members,
    })),
  });
});

// GET /admin/projects/breakdown?month=YYYY-MM
adminRoutes.get("/projects/breakdown", async (request: AuthRequest, response) => {
  const monthParam = request.query.month;
  const month =
    typeof monthParam === "string" && monthSchema.safeParse(monthParam).success
      ? monthParam
      : getCurrentMonth();

  const entries = await prisma.dayEntry.findMany({
    where: {
      monthlyRecord: { month },
      projectId: { not: null },
    },
    select: {
      workedHours: true,
      projectId: true,
      project: { select: { id: true, name: true, scopeHours: true, budgetValue: true } },
      monthlyRecord: {
        select: {
          salary: true,
          user: { select: { id: true, name: true } },
        },
      },
    },
  });

  const projectMap = new Map<
    string,
    {
      projectId: string;
      projectName: string;
      scopeHours: number;
      budgetValue: number;
      totalHours: number;
      totalValue: number;
      employeeMap: Map<string, { id: string; name: string; hours: number; value: number }>;
    }
  >();

  for (const entry of entries) {
    if (!entry.project || !entry.projectId) continue;
    const hourlyRate = entry.monthlyRecord.salary / 160;
    const entryValue = entry.workedHours * hourlyRate;

    if (!projectMap.has(entry.projectId)) {
      projectMap.set(entry.projectId, {
        projectId: entry.projectId,
        projectName: entry.project.name,
        scopeHours: entry.project.scopeHours,
        budgetValue: entry.project.budgetValue,
        totalHours: 0,
        totalValue: 0,
        employeeMap: new Map(),
      });
    }

    const proj = projectMap.get(entry.projectId)!;
    proj.totalHours += entry.workedHours;
    proj.totalValue += entryValue;

    const userId = entry.monthlyRecord.user.id;
    if (!proj.employeeMap.has(userId)) {
      proj.employeeMap.set(userId, {
        id: userId,
        name: entry.monthlyRecord.user.name,
        hours: 0,
        value: 0,
      });
    }
    const emp = proj.employeeMap.get(userId)!;
    emp.hours += entry.workedHours;
    emp.value += entryValue;
  }

  const projects = Array.from(projectMap.values()).map((proj) => ({
    projectId: proj.projectId,
    projectName: proj.projectName,
    scopeHours: proj.scopeHours,
    budgetValue: proj.budgetValue,
    totalHours: Math.round(proj.totalHours * 100) / 100,
    totalValue: Math.round(proj.totalValue * 100) / 100,
    employeeCount: proj.employeeMap.size,
    employees: Array.from(proj.employeeMap.values()).map((emp) => ({
      id: emp.id,
      name: emp.name,
      hours: Math.round(emp.hours * 100) / 100,
      value: Math.round(emp.value * 100) / 100,
    })),
  }));

  return response.status(200).json({ projects });
});

// POST /admin/projects
adminRoutes.post("/projects", async (request: AuthRequest, response) => {
  const adminId = request.user?.sub;

  if (!adminId) {
    return response.status(401).json({ message: "Não autenticado." });
  }

  const bodySchema = z.object({
    name: z.string().trim().min(1),
    scopeHours: z.number().positive(),
    budgetValue: z.number().min(0).default(0),
    memberIds: z.array(z.string().trim().min(1)).default([]),
  });

  const parsed = bodySchema.safeParse(request.body);

  if (!parsed.success) {
    return response.status(400).json({ message: parsed.error.flatten() });
  }

  const { name, scopeHours, budgetValue, memberIds } = parsed.data;

  const uniqueMemberIds = Array.from(new Set(memberIds));

  const project = await prisma.project.create({
    data: {
      name,
      scopeHours,
      budgetValue,
      createdById: adminId,
      members: {
        createMany: {
          data: uniqueMemberIds.map((userId) => ({ userId })),
          skipDuplicates: true,
        },
      },
    },
    select: { id: true, name: true, scopeHours: true, budgetValue: true },
  });

  return response.status(201).json({
    project: {
      ...project,
      memberCount: uniqueMemberIds.length,
    },
  });
});

// PATCH /admin/projects/:projectId
adminRoutes.patch(
  "/projects/:projectId",
  async (request: AuthRequest, response) => {
    const { projectId } = request.params;

    const bodySchema = z.object({
      name: z.string().trim().min(1).optional(),
      scopeHours: z.number().positive().optional(),
      budgetValue: z.number().min(0).optional(),
    });

    const parsed = bodySchema.safeParse(request.body);

    if (!parsed.success) {
      return response.status(400).json({ message: parsed.error.flatten() });
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });

    if (!project) {
      return response.status(404).json({ message: "Projeto não encontrado." });
    }

    const updated = await prisma.project.update({
      where: { id: projectId },
      data: parsed.data,
      select: { id: true, name: true, scopeHours: true, budgetValue: true },
    });

    return response.status(200).json({ project: updated });
  },
);

// DELETE /admin/projects/:projectId
adminRoutes.delete(
  "/projects/:projectId",
  async (request: AuthRequest, response) => {
    const { projectId } = request.params;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });

    if (!project) {
      return response.status(404).json({ message: "Projeto não encontrado." });
    }

    await prisma.project.delete({ where: { id: projectId } });

    return response
      .status(200)
      .json({ message: "Projeto removido com sucesso." });
  },
);

// GET /admin/projects/:projectId/members
adminRoutes.get(
  "/projects/:projectId/members",
  async (request: AuthRequest, response) => {
    const { projectId } = request.params;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });

    if (!project) {
      return response.status(404).json({ message: "Projeto não encontrado." });
    }

    const members = await prisma.projectMember.findMany({
      where: { projectId },
      select: { user: { select: { id: true, name: true } } },
      orderBy: { user: { name: "asc" } },
    });

    return response
      .status(200)
      .json({ members: members.map((m) => m.user) });
  },
);

// PUT /admin/projects/:projectId/members
adminRoutes.put(
  "/projects/:projectId/members",
  async (request: AuthRequest, response) => {
    const { projectId } = request.params;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });

    if (!project) {
      return response.status(404).json({ message: "Projeto não encontrado." });
    }

    const bodySchema = z.object({
      memberIds: z.array(z.string().trim().min(1)).default([]),
    });

    const parsed = bodySchema.safeParse(request.body);

    if (!parsed.success) {
      return response.status(400).json({ message: parsed.error.flatten() });
    }

    const uniqueMemberIds = Array.from(new Set(parsed.data.memberIds));

    await prisma.$transaction(async (tx) => {
      await tx.projectMember.deleteMany({ where: { projectId } });
      if (uniqueMemberIds.length > 0) {
        await tx.projectMember.createMany({
          data: uniqueMemberIds.map((userId) => ({ projectId, userId })),
          skipDuplicates: true,
        });
      }
    });

    return response.status(200).json({ message: "Membros atualizados." });
  },
);

// DELETE /admin/projects/:projectId/members/:userId
adminRoutes.delete(
  "/projects/:projectId/members/:userId",
  async (request: AuthRequest, response) => {
    const { projectId, userId } = request.params;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });

    if (!project) {
      return response.status(404).json({ message: "Projeto não encontrado." });
    }

    await prisma.projectMember.deleteMany({
      where: { projectId, userId },
    });

    return response.status(200).json({ message: "Membro removido." });
  },
);

export { adminRoutes };
