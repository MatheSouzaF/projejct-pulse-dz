export type Salary = number;

export type Project = {
  id: string;
  name: string;
  scopeHours: number;
  budgetValue: number;
  memberCount?: number;
};

export type DayEntry = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  projectId: string;      // "" se sem projeto
  projectName: string;    // nome para display (vem do join)
  calculationModelId: string;
};

export type Totals = {
  totalHours: number;
  totalValue: number;
};

export type CalculationModel = {
  id: string;
  name: string;
  multiplier: number;
};

export type UserRole = "SUPER_ADMIN" | "EMPLOYEE";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

export type EmployeeSummary = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  currentMonth: {
    month: string;
    totalHours: number;
    totalValue: number;
    salary: number;
  } | null;
};

type MonthComparison = {
  totalHours: number;
  totalValue: number;
  activeEmployees: number;
};

export type MonthHistory = {
  month: string;
  totalHours: number;
  totalValue: number;
  activeEmployees: number;
};

export type AdminStats = {
  totalEmployees: number;
  activeEmployeesThisMonth: number;
  currentMonth: string;
  totalHoursThisMonth: number;
  totalValueThisMonth: number;
  prevMonth: MonthComparison;
  avg3months: MonthComparison;
  history: MonthHistory[];
};

export type InviteCode = {
  id: string;
  code: string;
  generatedById: string;
  usedById: string | null;
  revokedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  usedBy: { name: string; email: string } | null;
};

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
  budgetValue: number;
  totalHours: number;
  totalValue: number;
  employeeCount: number;
  employees: ProjectEmployee[];
};
