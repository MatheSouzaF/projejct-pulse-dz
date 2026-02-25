const API_BASE_URL = import.meta.env.VITE_API_URL ?? "/api";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  token?: string;
  body?: unknown;
};

type RefreshResponse<TUser> = {
  token: string;
  refreshToken: string;
  user: TUser;
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json().catch(() => ({}))) as {
    message?: string;
  };

  if (!response.ok) {
    throw new ApiError(data.message ?? "Erro na requisição", response.status);
  }

  return data as T;
}

export async function refreshSession<TUser>(
  refreshToken: string,
): Promise<RefreshResponse<TUser>> {
  return apiRequest<RefreshResponse<TUser>>("/auth/refresh", {
    method: "POST",
    body: { refreshToken },
  });
}

// Projects — Employee
export async function fetchProjects(token: string) {
  return apiRequest<{ id: string; name: string }[]>("/hours/projects", { token });
}

// Projects — Admin
export async function fetchAdminProjects(token: string) {
  return apiRequest<{ id: string; name: string; scopeHours: number; createdAt: string }[]>(
    "/admin/projects",
    { token },
  );
}

export async function createAdminProject(
  token: string,
  data: { name: string; scopeHours: number },
) {
  return apiRequest<{ id: string; name: string; scopeHours: number }>(
    "/admin/projects",
    { method: "POST", token, body: data },
  );
}

export async function deleteAdminProject(token: string, projectId: string) {
  return apiRequest<{ message: string }>(`/admin/projects/${projectId}`, {
    method: "DELETE",
    token,
  });
}
