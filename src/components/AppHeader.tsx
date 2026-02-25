import { cn } from "@/lib/utils";

type AppHeaderProps = {
  title: string;
  description: string;
  className?: string;
};

export function AppHeader({ title, description, className }: AppHeaderProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
