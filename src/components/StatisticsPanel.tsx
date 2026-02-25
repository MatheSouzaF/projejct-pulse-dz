import React, { useMemo, useState } from "react";
import { Clock, Calendar, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

type ChartItem = {
  label: string;
  hours: number;
};

type ProjectSummaryItem = {
  label: string;
  hours: number;
  totalValue: number;
};

type MonthProjection = {
  currentDay: number;
  daysInMonth: number;
  totalHoursRecorded: number;
  projectedHours: number;
};

type ProjectProjection = {
  projectName: string;
  scopeHours: number;
  hoursWorked: number;
  hoursRemaining: number;
  dailyAverage: number;
  workingDays: number;
  estimatedDaysToComplete: number | null;
  estimatedMonthsToComplete: number | null;
};

type StatisticsPanelProps = {
  dayHours: ChartItem[];
  projectHours: ChartItem[];
  projectSummary: ProjectSummaryItem[];
  averageDailyHours: number;
  workedDaysCount: number;
  showValues?: boolean;
  monthProjection?: MonthProjection | null;
  projectProjections?: ProjectProjection[];
};

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const getColorFromLabel = (label: string) => {
  const hash = Array.from(label).reduce(
    (accumulator, char) => accumulator + char.charCodeAt(0),
    0,
  );
  const hue = hash % 360;
  return `hsl(${hue} 70% 45%)`;
};

const dayChartConfig: ChartConfig = {
  hours: { label: "Horas", color: "var(--chart-1)" },
  trend: { label: "Tendência", color: "var(--chart-2)" },
};

const projectChartConfig: ChartConfig = {
  hours: { label: "Horas", color: "var(--chart-2)" },
};

export function StatisticsPanel({
  dayHours,
  projectHours,
  projectSummary,
  averageDailyHours,
  workedDaysCount,
  showValues = true,
  monthProjection,
  projectProjections = [],
}: StatisticsPanelProps) {
  const [period, setPeriod] = useState<"7d" | "30d" | "90d">("7d");

  const dayChartData = useMemo(() => {
    const withTrend = dayHours.map((item, index, array) => {
      const previous = array[index - 1]?.hours ?? item.hours;
      const next = array[index + 1]?.hours ?? item.hours;
      const trend = (previous + item.hours + next) / 3;

      return {
        ...item,
        trend,
      };
    });

    const limit = period === "7d" ? 7 : period === "30d" ? 30 : 90;
    return withTrend.slice(-limit);
  }, [dayHours, period]);

  const formatDayLabel = (value: string) => {
    const [year, month, day] = value.split("-");
    if (!year || !month || !day) {
      return value;
    }
    return `${day}/${month}`;
  };

  return (
    <div className="space-y-4">
      {monthProjection ? (
        <Card>
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-muted p-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">Projeção do mês</p>
                <p className="text-2xl font-bold tabular-nums">
                  ~{Math.round(monthProjection.projectedHours)}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    h
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Dia {monthProjection.currentDay} de{" "}
                  {monthProjection.daysInMonth} · {monthProjection.totalHoursRecorded.toFixed(2)}h
                  registradas
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {projectProjections.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Projeção por Projeto</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {projectProjections.map((proj) => {
              const pct = Math.min(100, proj.scopeHours > 0 ? (proj.hoursWorked / proj.scopeHours) * 100 : 0);
              const done = proj.hoursRemaining === 0;

              return (
                <div key={proj.projectName} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium truncate">{proj.projectName}</p>
                    <span className="text-xs text-muted-foreground tabular-nums ml-2 shrink-0">
                      {proj.hoursWorked.toFixed(1)}h / {proj.scopeHours}h
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full w-(--progress-width) rounded-full transition-all ${done ? "bg-green-500" : "bg-primary"}`}
                      style={{ "--progress-width": `${pct}%` } as React.CSSProperties}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{pct.toFixed(0)}% concluído</span>
                    {done ? (
                      <span className="text-green-600 font-medium">Escopo concluído</span>
                    ) : proj.estimatedMonthsToComplete !== null ? (
                      <span>
                        ~{proj.estimatedDaysToComplete!.toFixed(0)} dias úteis restantes
                        {proj.estimatedMonthsToComplete >= 0.5
                          ? ` (≈${proj.estimatedMonthsToComplete.toFixed(1)} meses)`
                          : null}
                      </span>
                    ) : (
                      <span>Sem atividade neste período</span>
                    )}
                  </div>

                  {!done && proj.dailyAverage > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Ritmo atual: {proj.dailyAverage.toFixed(1)}h/dia · {proj.hoursRemaining.toFixed(1)}h restantes
                    </p>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-muted p-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Média diária</p>
                {workedDaysCount === 0 ? (
                  <p className="text-sm text-muted-foreground">—</p>
                ) : (
                  <p className="text-2xl font-bold tabular-nums">
                    {averageDailyHours.toFixed(2)}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      h
                    </span>
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-muted p-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Dias completos</p>
                <p className="text-2xl font-bold tabular-nums">
                  {workedDaysCount}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {workedDaysCount === 1 ? "dia" : "dias"}
                  </span>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Horas por Dia</CardTitle>
            <p className="text-sm text-muted-foreground">
              Total no período selecionado: {dayChartData.length} dia(s)
            </p>
          </div>
          <Tabs
            value={period}
            onValueChange={(value) => setPeriod(value as "7d" | "30d" | "90d")}
          >
            <TabsList>
              <TabsTrigger value="90d">Últimos 90</TabsTrigger>
              <TabsTrigger value="30d">Últimos 30</TabsTrigger>
              <TabsTrigger value="7d">Últimos 7</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {dayChartData.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Sem dias completos para exibir.
            </p>
          ) : (
            <ChartContainer config={dayChartConfig} className="h-70 w-full">
              <AreaChart
                data={dayChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
              >
                <defs>
                  <linearGradient id="fillHours" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--color-hours)"
                      stopOpacity={0.4}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--color-hours)"
                      stopOpacity={0.05}
                    />
                  </linearGradient>
                  <linearGradient id="fillTrend" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--color-trend)"
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--color-trend)"
                      stopOpacity={0.04}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={24}
                  tickFormatter={formatDayLabel}
                />
                <YAxis tick={{ fontSize: 11 }} unit=" h" />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      labelFormatter={(value) => formatDayLabel(String(value))}
                    />
                  }
                />
                <Area
                  dataKey="trend"
                  type="natural"
                  fill="url(#fillTrend)"
                  stroke="var(--color-trend)"
                  strokeWidth={1.5}
                  dot={false}
                />
                <Area
                  dataKey="hours"
                  type="natural"
                  fill="url(#fillHours)"
                  stroke="var(--color-hours)"
                  strokeWidth={2}
                  dot={false}
                />
              </AreaChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Horas por Projeto</CardTitle>
        </CardHeader>
        <CardContent>
          {projectHours.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Sem projetos completos para exibir.
            </p>
          ) : (
            <ChartContainer config={projectChartConfig} className="h-70 w-full">
              <BarChart
                data={projectHours}
                margin={{ top: 4, right: 4, left: -24, bottom: 48 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="label"
                  angle={-45}
                  textAnchor="end"
                  tick={{ fontSize: 11 }}
                  interval={0}
                />
                <YAxis tick={{ fontSize: 11 }} unit=" h" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                  {projectHours.map((item) => (
                    <Cell
                      key={item.label}
                      fill={getColorFromLabel(item.label)}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Resumo por Projeto</CardTitle>
        </CardHeader>
        <CardContent>
          {projectSummary.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Preencha dias completos para comparar os projetos.
            </p>
          ) : (
            <div className="divide-y">
              {projectSummary.map((item, index) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between py-3"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">
                      {index + 1}. {item.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.hours.toFixed(2)} h
                    </p>
                  </div>
                  {showValues ? (
                    <p className="text-sm font-semibold tabular-nums">
                      {currencyFormatter.format(item.totalValue)}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
