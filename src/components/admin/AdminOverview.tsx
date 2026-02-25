import { useEffect, useRef, useState } from "react";
import { Users, Clock, TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AdminStats, AuthUser, EmployeeSummary, MonthHistory } from "../../types";
import { ApiError, apiRequest } from "../../services/api";

type AuthSession = {
  token: string;
  refreshToken: string;
  user: AuthUser;
};

type AdminOverviewProps = {
  session: AuthSession;
  selectedMonth: string;
  requestWithRefresh: <T>(
    path: string,
    options?: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown },
  ) => Promise<T>;
};

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const getDelta = (current: number, prev: number): { pct: number; up: boolean } | null => {
  if (prev === 0) return null;
  const pct = ((current - prev) / prev) * 100;
  return { pct, up: pct >= 0 };
};

function DeltaPill({ current, prev }: { current: number; prev: number }) {
  const delta = getDelta(current, prev);
  if (!delta) return null;
  const Icon = delta.up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
        delta.up
          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
          : "bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400"
      }`}
    >
      <Icon className="h-3 w-3" />
      {Math.abs(delta.pct).toFixed(1)}% vs mês ant.
    </span>
  );
}

// ─── History sparkline ────────────────────────────────────────────────────────

const CHART_W = 600;
const CHART_H = 100;
const PAD_X = 4;
const PAD_Y = 8;

function smooth(pts: { x: number; y: number }[]): string {
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const cx = (pts[i - 1].x + pts[i].x) / 2;
    d += ` C ${cx} ${pts[i - 1].y} ${cx} ${pts[i].y} ${pts[i].x} ${pts[i].y}`;
  }
  return d;
}

function HistoryChart({ history }: { history: MonthHistory[] }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (!history || history.length < 2) return null;

  const n = history.length;
  const plotW = CHART_W - PAD_X * 2;
  const plotH = CHART_H - PAD_Y * 2;

  const maxH = Math.max(...history.map((h) => h.totalHours), 1);
  const maxV = Math.max(...history.map((h) => h.totalValue), 1);

  const xi = (i: number) => PAD_X + (i / (n - 1)) * plotW;
  const yh = (v: number) => PAD_Y + plotH - (v / maxH) * plotH;
  const yv = (v: number) => PAD_Y + plotH - (v / maxV) * plotH;

  const hp = history.map((h, i) => ({ x: xi(i), y: yh(h.totalHours) }));
  const vp = history.map((h, i) => ({ x: xi(i), y: yv(h.totalValue) }));

  const hLine = smooth(hp);
  const vLine = smooth(vp);
  const hArea = `${hLine} L ${hp[n - 1].x} ${PAD_Y + plotH} L ${hp[0].x} ${PAD_Y + plotH} Z`;
  const baseline = PAD_Y + plotH;

  const shortLabel = (month: string) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1)
      .toLocaleDateString("pt-BR", { month: "short" })
      .replace(".", "");
  };

  const fullLabel = (month: string) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
  };

  const activeIndex = hoverIndex ?? n - 1;
  const activeData = history[activeIndex];
  const isHovering = hoverIndex !== null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * CHART_W;
    const raw = ((svgX - PAD_X) / plotW) * (n - 1);
    setHoverIndex(Math.max(0, Math.min(n - 1, Math.round(raw))));
  };

  return (
    <Card>
      <CardContent className="p-6">
        {/* Header: title left, dynamic values right */}
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="shrink-0">
            <h3 className="text-sm font-medium text-muted-foreground">Evolução histórica</h3>
            <p className="text-xs text-muted-foreground">últimos 6 meses · passe o mouse</p>
          </div>

          <div
            className={`space-y-1 text-right transition-opacity duration-100 ${
              isHovering ? "opacity-100" : "opacity-50"
            }`}
          >
            <p className="text-xs font-medium capitalize text-muted-foreground">
              {fullLabel(activeData.month)}
            </p>
            <div className="flex items-center justify-end gap-4">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="inline-block h-2 w-2 rounded-full bg-primary" />
                {activeData.totalHours.toFixed(1)} h
              </span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-chart-1">
                <span className="inline-block h-2 w-2 rounded-full bg-chart-1" />
                {brlFormatter.format(activeData.totalValue)}
              </span>
            </div>
          </div>
        </div>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          className="w-full cursor-crosshair"
          aria-hidden="true"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIndex(null)}
        >
          {/* Baseline */}
          <line
            x1={PAD_X}
            y1={baseline}
            x2={CHART_W - PAD_X}
            y2={baseline}
            className="stroke-border"
            strokeWidth="1"
          />

          {/* Hours area fill */}
          <path d={hArea} className="fill-primary/10" />

          {/* Hours line */}
          <path
            d={hLine}
            fill="none"
            className="stroke-primary"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* Value line (dashed) */}
          <path
            d={vLine}
            fill="none"
            className="stroke-chart-1"
            strokeWidth="2"
            strokeDasharray="6 3"
            strokeLinecap="round"
          />

          {/* Resting dots — hidden on active index while hovering */}
          {hp.map((p, i) => (
            <circle
              key={`h-${i}`}
              cx={p.x}
              cy={p.y}
              r={isHovering && i === hoverIndex ? 0 : 3}
              className="fill-primary"
            />
          ))}
          {vp.map((p, i) => (
            <circle
              key={`v-${i}`}
              cx={p.x}
              cy={p.y}
              r={isHovering && i === hoverIndex ? 0 : 2.5}
              className="fill-chart-1"
            />
          ))}

          {/* Hover overlay */}
          {isHovering && hoverIndex !== null && (
            <>
              {/* Vertical guideline */}
              <line
                x1={hp[hoverIndex].x}
                y1={PAD_Y}
                x2={hp[hoverIndex].x}
                y2={baseline}
                className="stroke-foreground/20"
                strokeWidth="1"
                strokeDasharray="4 2"
              />
              {/* Enlarged hours dot */}
              <circle
                cx={hp[hoverIndex].x}
                cy={hp[hoverIndex].y}
                r="5"
                className="fill-primary stroke-background"
                strokeWidth="2"
              />
              {/* Enlarged value dot */}
              <circle
                cx={vp[hoverIndex].x}
                cy={vp[hoverIndex].y}
                r="4.5"
                className="fill-chart-1 stroke-background"
                strokeWidth="2"
              />
            </>
          )}
        </svg>

        {/* Month labels — active highlighted */}
        <div className="mt-1.5 flex justify-between">
          {history.map((h, i) => (
            <span
              key={h.month}
              className={`text-xs capitalize transition-colors duration-100 ${
                i === activeIndex
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground"
              }`}
            >
              {shortLabel(h.month)}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Workload distribution ─────────────────────────────────────────────────────

function WorkloadChart({ employees }: { employees: EmployeeSummary[] }) {
  const active = employees
    .filter((e) => e.currentMonth && e.currentMonth.totalHours > 0)
    .sort((a, b) => b.currentMonth!.totalHours - a.currentMonth!.totalHours);

  const inactive = employees.filter(
    (e) => !e.currentMonth || e.currentMonth.totalHours === 0,
  );

  const maxHours = active[0]?.currentMonth?.totalHours ?? 0;
  const totalHours = active.reduce((sum, e) => sum + (e.currentMonth?.totalHours ?? 0), 0);

  if (employees.length === 0) return null;

  return (
    <Card>
      <CardContent className="p-6">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h3 className="text-sm font-medium text-muted-foreground">
              Distribuição de carga
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              horas por funcionário · ordenado por volume
            </p>
          </div>
          {active.length > 0 && (
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {active.length} ativo{active.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {active.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nenhum funcionário com horas registradas neste mês.
          </p>
        ) : (
          <div className="space-y-4">
            {active.map((employee, index) => {
              const hours = employee.currentMonth!.totalHours;
              const sharePct = totalHours > 0 ? (hours / totalHours) * 100 : 0;
              const barWidth = maxHours > 0 ? (hours / maxHours) * 100 : 0;
              const isTop = index === 0;

              return (
                <div key={employee.id} className="flex items-center gap-3">
                  <div className="w-28 min-w-0 shrink-0">
                    <p
                      className={`truncate text-sm font-medium ${isTop ? "text-foreground" : "text-muted-foreground"}`}
                      title={employee.name}
                    >
                      {employee.name}
                    </p>
                  </div>

                  <div className="flex-1">
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`bar-fill h-2 rounded-full transition-all ${isTop ? "bg-primary" : "bg-primary/50"}`}
                        style={{ "--bar-w": `${barWidth}%` } as React.CSSProperties}
                      />
                    </div>
                  </div>

                  <div className="flex w-24 shrink-0 items-center justify-end gap-2">
                    <span className="tabular-nums text-sm font-semibold">
                      {hours.toFixed(1)} h
                    </span>
                    <span className="w-9 text-right text-xs text-muted-foreground">
                      {sharePct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {inactive.length > 0 && (
          <p className="mt-4 text-xs text-muted-foreground">
            +{inactive.length} funcionário{inactive.length !== 1 ? "s" : ""} sem horas
            neste mês
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function AdminOverview({ selectedMonth, requestWithRefresh }: AdminOverviewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setStats(null);
    setEmployees([]);
    setError("");

    const load = async () => {
      try {
        const [statsData, employeesData] = await Promise.all([
          requestWithRefresh<AdminStats>(`/admin/stats?month=${selectedMonth}`),
          requestWithRefresh<{ employees: EmployeeSummary[] }>(
            `/admin/employees?month=${selectedMonth}`,
          ),
        ]);
        setStats(statsData);
        setEmployees(employeesData.employees);
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Erro ao carregar estatísticas.");
        }
      }
    };

    void load();
  }, [requestWithRefresh, selectedMonth]);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (!stats) {
    return <p className="text-sm text-muted-foreground">Carregando estatísticas...</p>;
  }

  const monthLabel = (() => {
    if (!stats.currentMonth) return stats.currentMonth;
    const [year, month] = stats.currentMonth.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    });
  })();

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold capitalize">{monthLabel}</h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Card: Funcionários ativos */}
        <Card>
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-muted-foreground">Funcionários ativos</p>
              <div className="rounded-lg bg-muted p-2.5">
                <Users className="h-5 w-5 text-muted-foreground" />
              </div>
            </div>

            <div className="mt-4">
              <p className="text-4xl font-bold tabular-nums leading-none">
                {stats.activeEmployeesThisMonth}
                <span className="ml-1.5 text-2xl font-normal text-muted-foreground">
                  / {stats.totalEmployees}
                </span>
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">cadastrados</p>
            </div>
          </CardContent>
          <div className="border-t px-6 py-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Mês ant.:{" "}
                <span className="font-semibold text-foreground">
                  {stats.prevMonth.activeEmployees} ativo
                  {stats.prevMonth.activeEmployees !== 1 ? "s" : ""}
                </span>
              </span>
              <span>
                Média 3m:{" "}
                <span className="font-semibold text-foreground">
                  {stats.avg3months.activeEmployees.toFixed(1)}
                </span>
              </span>
            </div>
          </div>
        </Card>

        {/* Card: Total de horas */}
        <Card>
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-muted-foreground">Total de horas</p>
              <div className="rounded-lg bg-muted p-2.5">
                <Clock className="h-5 w-5 text-muted-foreground" />
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-4xl font-bold tabular-nums leading-none">
                {stats.totalHoursThisMonth.toFixed(1)}
                <span className="ml-1.5 text-2xl font-normal text-muted-foreground">h</span>
              </p>
              <DeltaPill
                current={stats.totalHoursThisMonth}
                prev={stats.prevMonth.totalHours}
              />
            </div>
          </CardContent>
          <div className="border-t px-6 py-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Mês ant.:{" "}
                <span className="font-semibold text-foreground">
                  {stats.prevMonth.totalHours.toFixed(1)} h
                </span>
              </span>
              <span>
                Média 3m:{" "}
                <span className="font-semibold text-foreground">
                  {stats.avg3months.totalHours.toFixed(1)} h
                </span>
              </span>
            </div>
          </div>
        </Card>

        {/* Card: Custo total */}
        <Card>
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm font-medium text-muted-foreground">Custo em horas extras</p>
              <div className="rounded-lg bg-muted p-2.5">
                <TrendingUp className="h-5 w-5 text-muted-foreground" />
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-4xl font-bold tabular-nums leading-none">
                {brlFormatter.format(stats.totalValueThisMonth)}
              </p>
              <DeltaPill
                current={stats.totalValueThisMonth}
                prev={stats.prevMonth.totalValue}
              />
            </div>
          </CardContent>
          <div className="border-t px-6 py-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Mês ant.:{" "}
                <span className="font-semibold text-foreground">
                  {brlFormatter.format(stats.prevMonth.totalValue)}
                </span>
              </span>
              <span>
                Média 3m:{" "}
                <span className="font-semibold text-foreground">
                  {brlFormatter.format(stats.avg3months.totalValue)}
                </span>
              </span>
            </div>
          </div>
        </Card>
      </div>

      <HistoryChart history={stats.history} />

      <WorkloadChart employees={employees} />
    </div>
  );
}

export { apiRequest };
