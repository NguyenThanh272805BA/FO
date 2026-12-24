import type { StatusStyleConfig } from '@/config/status-maps';
import { cn } from '@/lib/cn';

interface StatusBadgeProps {
  config: StatusStyleConfig;
  className?: string;
}

export function StatusBadge({ config, className }: StatusBadgeProps) {
  const Icon = config.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        config.badgeClass,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}
