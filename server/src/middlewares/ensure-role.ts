import type { NextFunction, Response } from "express";
import type { AuthRequest, UserRole } from "../types/auth.js";

export function ensureRole(...roles: UserRole[]) {
  return function (
    request: AuthRequest,
    response: Response,
    next: NextFunction,
  ) {
    const userRole = request.user?.role;

    if (!userRole || !roles.includes(userRole)) {
      return response.status(403).json({ message: "Acesso negado." });
    }

    next();
  };
}
