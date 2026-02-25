import { Clock, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { Totals } from "../types";

type SummaryProps = {
  totals: Totals;
  showValue?: boolean;
};

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function Summary({ totals, showValue = true }: SummaryProps) {
  return (
    <div className={`grid gap-4 ${showValue ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}>
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-muted p-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total de horas</p>
              <p className="text-2xl font-bold tabular-nums">
                {totals.totalHours.toFixed(2)}{" "}
                <span className="text-sm font-normal text-muted-foreground">h</span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {showValue ? (
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-muted p-2">
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total calculado</p>
                <p className="text-2xl font-bold tabular-nums">
                  {currencyFormatter.format(totals.totalValue)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
