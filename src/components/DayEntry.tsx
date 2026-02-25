import { AlertTriangle, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { DayEntry as DayEntryType } from "../types";

type DayEntryProps = {
  entry: DayEntryType;
  calculationModelName: string;
  dayValue: number;
  showValue?: boolean;
  showModel?: boolean;
  isOutOfMonth?: boolean;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
};

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function DayEntry({
  entry,
  calculationModelName,
  dayValue,
  showValue = true,
  showModel = true,
  isOutOfMonth = false,
  onEdit,
  onRemove,
}: DayEntryProps) {
  return (
    <Card className={`group${isOutOfMonth ? " border-amber-400" : ""}`}>
      <CardContent className="p-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Data</p>
            <p className="font-medium">{entry.date || "—"}</p>
          </div>
          {showValue ? (
            <div>
              <p className="text-xs text-muted-foreground">Valor ganho</p>
              <p className="font-medium">{brlFormatter.format(dayValue || 0)}</p>
            </div>
          ) : null}
          <div>
            <p className="text-xs text-muted-foreground">Entrada</p>
            <p className="font-medium">{entry.startTime || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Saída</p>
            <p className="font-medium">{entry.endTime || "—"}</p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-muted-foreground">Projeto</p>
            <p className="font-medium">{entry.projectName || "—"}</p>
          </div>
        </div>

        {isOutOfMonth ? (
          <div className="mb-2 flex items-center gap-1.5 text-xs text-amber-600">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Data fora do mês de referência</span>
          </div>
        ) : null}

        <div className="mt-3 flex items-center justify-between">
          {showModel ? (
            <Badge variant="secondary" className="text-xs">
              {calculationModelName}
            </Badge>
          ) : (
            <span />
          )}
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Editar"
              title="Editar"
              onClick={() => onEdit(entry.id)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-destructive hover:text-destructive"
              aria-label="Remover"
              title="Remover"
              onClick={() => onRemove(entry.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
