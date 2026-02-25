import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

const setupRoutes = Router();

const bootstrapSchema = z.object({
  name: z.string().min(2, "Nome obrigatório"),
  email: z.email("Email inválido").toLowerCase(),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
});

// GET /setup/status
// Retorna se o primeiro Super Admin já foi criado
setupRoutes.get("/status", async (_request, response) => {
  const adminExists = await prisma.user.findFirst({
    where: { role: "SUPER_ADMIN" },
    select: { id: true },
  });

  return response.status(200).json({ setupComplete: Boolean(adminExists) });
});

// POST /setup/bootstrap
// Cria o primeiro Super Admin. Retorna 409 se já existe um.
setupRoutes.post("/bootstrap", async (request, response) => {
  const parsed = bootstrapSchema.safeParse(request.body);

  if (!parsed.success) {
    return response.status(400).json({ message: parsed.error.flatten() });
  }

  const { name, email, password } = parsed.data;

  const existingAdmin = await prisma.user.findFirst({
    where: { role: "SUPER_ADMIN" },
    select: { id: true },
  });

  if (existingAdmin) {
    return response.status(409).json({
      message: "Setup já realizado. Este endpoint foi desabilitado.",
    });
  }

  const existingEmail = await prisma.user.findUnique({ where: { email } });

  if (existingEmail) {
    return response.status(409).json({ message: "Email já cadastrado." });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.user.create({
    data: { name, email, passwordHash, role: "SUPER_ADMIN" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  return response.status(201).json({ user: admin });
});

export { setupRoutes };
