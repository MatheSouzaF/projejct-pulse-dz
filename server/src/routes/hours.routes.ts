import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { ensureAuth } from "../middlewares/ensure-auth.js";
import type { AuthRequest } from "../types/auth.js";

const hoursRoutes = Router();

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/);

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

const getCurrentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const calculateWorkedHours = (startTime: string, endTime: string): number => {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);

  if (end === start) {
    return 0;
  }

  const resolvedEnd = end < start ? end + 24 * 60 : end;

  return (resolvedEnd - start) / 60;
};

type StoredCalculationModel = {
  id: string;
  name: string;
  multiplier: number;
};

const parseStoredCalculationModels = (
  raw: string | null | undefined,
): StoredCalculationModel[] => {
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const validated = z
      .array(
        z.object({
          id: z.string().trim().min(1),
          name: z.string().trim().min(1),
          multiplier: z.number().positive(),
        }),
      )
      .safeParse(parsed);

    if (!validated.success) {
      return [];
    }

    return validated.data;
  } catch {
    return [];
  }
};

hoursRoutes.get(
  "/projects",
  ensureAuth,
  async (request: AuthRequest, response) => {
    const userId = request.user?.sub;

    if (!userId) {
      return response.status(401).json({ message: "Não autenticado." });
    }

    const projects = await prisma.project.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, scopeHours: true },
    });

    return response.status(200).json({ projects });
  },
);

hoursRoutes.get("/", ensureAuth, async (request: AuthRequest, response) => {
  const userId = request.user?.sub;

  if (!userId) {
    return response.status(401).json({ message: "Não autenticado." });
  }

  const monthParam = request.query.month;
  const month =
    typeof monthParam === "string" && monthSchema.safeParse(monthParam).success
      ? monthParam
      : getCurrentMonth();

  const record = await prisma.monthlyRecord.findUnique({
    where: {
      userId_month: {
        userId,
        month,
      },
    },
  });

  if (!record) {
    return response
      .status(200)
      .json({ salary: 0, month, days: [], calculationModels: [] });
  }

  const [modelRows, dayRows] = await Promise.all([
    prisma.$queryRaw<Array<{ modelsJson: string | null }>>`
      SELECT "modelsJson"
      FROM "MonthlyRecord"
      WHERE "id" = ${record.id}
      LIMIT 1
    `,
    prisma.$queryRaw<
      Array<{
        id: string;
        date: Date;
        startTime: string;
        endTime: string;
        calculationModelId: string;
        projectId: string | null;
        projectName: string | null;
      }>
    >`
      SELECT
        de.id,
        de.date,
        de."startTime",
        de."endTime",
        de."calculationModelId",
        de."projectId",
        p.name AS "projectName"
      FROM "DayEntry" de
      LEFT JOIN "Project" p ON de."projectId" = p.id
      WHERE de."monthlyRecordId" = ${record.id}
      ORDER BY de.date ASC
    `,
  ]);

  const storedModels = parseStoredCalculationModels(modelRows[0]?.modelsJson);

  return response.status(200).json({
    salary: record.salary,
    month,
    days: dayRows.map((entry) => ({
      id: entry.id,
      date: new Date(entry.date).toISOString().slice(0, 10),
      startTime: entry.startTime,
      endTime: entry.endTime,
      projectId: entry.projectId ?? null,
      projectName: entry.projectName ?? null,
      calculationModelId: entry.calculationModelId,
    })),
    calculationModels: storedModels,
  });
});

hoursRoutes.put("/", ensureAuth, async (request: AuthRequest, response) => {
  const userId = request.user?.sub;

  if (!userId) {
    return response.status(401).json({ message: "Não autenticado." });
  }

  const monthParam = request.query.month;

  if (
    typeof monthParam !== "string" ||
    !monthSchema.safeParse(monthParam).success
  ) {
    return response.status(400).json({ message: "Mês inválido. Use YYYY-MM." });
  }

  const parsed = saveHoursSchema.safeParse(request.body);

  if (!parsed.success) {
    return response.status(400).json({ message: parsed.error.flatten() });
  }

  const { salary, days, calculationModels } = parsed.data;

  const monthlyRecord = await prisma.monthlyRecord.upsert({
    where: {
      userId_month: {
        userId,
        month: monthParam,
      },
    },
    create: {
      userId,
      month: monthParam,
      salary,
    },
    update: {
      salary,
    },
  });

  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`
      UPDATE "MonthlyRecord"
      SET "modelsJson" = ${JSON.stringify(calculationModels)}
      WHERE "id" = ${monthlyRecord.id}
    `;

    await transaction.dayEntry.deleteMany({
      where: {
        monthlyRecordId: monthlyRecord.id,
      },
    });

    if (days.length > 0) {
      await transaction.dayEntry.createMany({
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
});

export { hoursRoutes };
