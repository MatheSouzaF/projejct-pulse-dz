import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { CalculationModel, Salary } from "../types";

export const STANDARD_MODEL_ID = "default-standard";
export const STANDARD_MODEL_NAME = "CLT Padrão";
export const STANDARD_MODEL_MULTIPLIER = 1.5;

type CalculationSettingsProps = {
  salary: Salary;
  onSalaryChange: (value: Salary) => void;
  models: CalculationModel[];
  showSalary?: boolean;
  showModelManagement?: boolean;
  onAddModel: () => void;
  onUpdateModel: (
    id: string,
    field: "name" | "multiplier",
    value: string,
  ) => void;
  onRemoveModel: (id: string) => void;
};

export function CalculationSettings({
  salary,
  onSalaryChange,
  models,
  showSalary = true,
  showModelManagement = true,
  onAddModel,
  onUpdateModel,
  onRemoveModel,
}: CalculationSettingsProps) {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold">Configuração de Cálculo</h2>

      {showSalary ? (
        <div className="space-y-2">
          <div className="grid gap-2">
            <Label htmlFor="salary-input">Salário (R$)</Label>
            <Input
              id="salary-input"
              type="number"
              min={0}
              step="0.01"
              value={salary || ""}
              onChange={(e) => onSalaryChange(Number(e.target.value) || 0)}
              placeholder="Ex.: 3200"
              className="max-w-xs"
            />
          </div>
          <p className="text-xs text-muted-foreground">Base fixa de cálculo: 160 horas/mês</p>
        </div>
      ) : null}

      {showSalary && showModelManagement ? <Separator /> : null}

      {showModelManagement ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Modelos de cálculo</h3>
            <Button type="button" size="sm" variant="outline" onClick={onAddModel}>
              Adicionar Modelo
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {models.map((model) => (
              <Card key={model.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="grid gap-2">
                    <Label>Nome do modelo</Label>
                    <Input
                      type="text"
                      value={model.name}
                      disabled={model.id === STANDARD_MODEL_ID}
                      onChange={(e) => onUpdateModel(model.id, "name", e.target.value)}
                      placeholder="Ex.: Hora Extra 75%"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>Multiplicador</Label>
                    <Input
                      type="number"
                      min={1}
                      step="0.01"
                      value={model.multiplier || ""}
                      disabled={model.id === STANDARD_MODEL_ID}
                      onChange={(e) => onUpdateModel(model.id, "multiplier", e.target.value)}
                      placeholder="Ex.: 1.75"
                    />
                  </div>
                  {model.id !== STANDARD_MODEL_ID ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="w-full"
                      onClick={() => onRemoveModel(model.id)}
                      disabled={models.length <= 1}
                    >
                      Remover
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export const createDefaultModels = (): CalculationModel[] => [
  {
    id: STANDARD_MODEL_ID,
    name: STANDARD_MODEL_NAME,
    multiplier: STANDARD_MODEL_MULTIPLIER,
  },
  { id: "default-100", name: "Hora Extra 100%", multiplier: 2 },
];
