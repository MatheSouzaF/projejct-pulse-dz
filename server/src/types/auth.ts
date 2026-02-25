import type { Request } from "express";

export type UserRole = "SUPER_ADMIN" | "EMPLOYEE";

export type AuthTokenPayload = {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
};

export type RefreshTokenPayload = {
  sub: string;
  sid: string;
  tokenType: "refresh";
};

export type AuthRequest = Request & {
  user?: AuthTokenPayload;
};
