import { useState } from "react";
import { ApiError, apiRequest, refreshSession } from "../../services/api";
import { AdminOverview } from "./AdminOverview";
import { AdminEmployeeList } from "./AdminEmployeeList";
import { AdminEmployeeView } from "./AdminEmployeeView";
import { AdminInviteCodes } from "./AdminInviteCodes";
import { AdminProjection } from "./AdminProjection";
import { AdminProjects } from "./AdminProjects";
import { AppHeader } from "../AppHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserSession } from "../UserSession";
import type { AuthUser } from "../../types";

const getCurrentMonth = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type AdminDashboardProps = {
  session: AuthSession;
  onLogout: () => void;
  onViewEmployee: (employeeId: string, employeeName: string) => void;
  viewingEmployee?: { id: string; name: string };
  onBackToAdmin?: () => void;
};

type AdminTab = "overview" | "employees" | "projection" | "invite-codes" | "projects";

export function AdminDashboard({
  session,
  onLogout,
  onViewEmployee,
  viewingEmployee,
  onBackToAdmin,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [currentSession, setCurrentSession] = useState(session);
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonth);

  const requestWithRefresh = async <T,>(
    path: string,
    options: {
      method?: "GET" | "POST" | "PUT" | "DELETE";
      body?: unknown;
    } = {},
  ): Promise<T> => {
    try {
      return await apiRequest<T>(path, {
        method: options.method,
        body: options.body,
        token: currentSession.token,
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error;
      }

      const refreshed = await refreshSession<AuthUser>(
        currentSession.refreshToken,
      );
      const newSession: AuthSession = {
        token: refreshed.token,
        refreshToken: refreshed.refreshToken,
        user: refreshed.user,
      };

      setCurrentSession(newSession);

      return apiRequest<T>(path, {
        method: options.method,
        body: options.body,
        token: newSession.token,
      });
    }
  };

  if (viewingEmployee) {
    return (
      <div className="min-h-screen bg-background">
        <UserSession name={currentSession.user.name} onLogout={onLogout} />
        <div className="mx-auto w-full max-w-6xl px-4 py-6">
          <AdminEmployeeView
            employeeId={viewingEmployee.id}
            employeeName={viewingEmployee.name}
            session={currentSession}
            requestWithRefresh={requestWithRefresh}
            onBack={onBackToAdmin ?? (() => {})}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <UserSession name={currentSession.user.name} onLogout={onLogout} />
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
        <AppHeader
          title="Painel Administrativo"
          description="Acompanhe estatísticas, gerencie funcionários e convites."
        />

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as AdminTab)}
          className="space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="grid w-full max-w-xl grid-cols-5">
              <TabsTrigger value="overview">Visão Geral</TabsTrigger>
              <TabsTrigger value="employees">Funcionários</TabsTrigger>
              <TabsTrigger value="projection">Projeção</TabsTrigger>
              <TabsTrigger value="invite-codes">Convites</TabsTrigger>
              <TabsTrigger value="projects">Projetos</TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2">
              <Label htmlFor="admin-month" className="text-sm whitespace-nowrap">
                Mês de referência
              </Label>
              <Input
                id="admin-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-auto"
              />
            </div>
          </div>

          <TabsContent value="overview" className="space-y-4">
            <AdminOverview
              session={currentSession}
              selectedMonth={selectedMonth}
              requestWithRefresh={requestWithRefresh}
            />
          </TabsContent>

          <TabsContent value="employees" className="space-y-4">
            <AdminEmployeeList
              session={currentSession}
              requestWithRefresh={requestWithRefresh}
              onViewEmployee={(id, name) => {
                onViewEmployee(id, name);
              }}
            />
          </TabsContent>

          <TabsContent value="projection" className="space-y-4">
            <AdminProjection
              session={currentSession}
              selectedMonth={selectedMonth}
              requestWithRefresh={requestWithRefresh}
            />
          </TabsContent>

          <TabsContent value="invite-codes" className="space-y-4">
            <AdminInviteCodes
              session={currentSession}
              requestWithRefresh={requestWithRefresh}
            />
          </TabsContent>

          <TabsContent value="projects" className="space-y-4">
            <AdminProjects
              session={currentSession}
              requestWithRefresh={requestWithRefresh}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
