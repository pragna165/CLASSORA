import React from 'react';
import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { AvailabilityStatus } from '../types';

interface StatusIndicatorProps {
  status: AvailabilityStatus;
  compact?: boolean;
}

const STATUS_META: Record<
  AvailabilityStatus,
  {
    label: string;
    shortLabel: string;
    textClass: string;
    dotClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  AVAILABLE: {
    label: 'Available',
    shortLabel: 'Available',
    textClass: 'text-[#16A34A]',
    dotClass: 'bg-[#16A34A]',
    Icon: CheckCircle2,
  },
  OCCUPIED: {
    label: 'Occupied',
    shortLabel: 'Occupied',
    textClass: 'text-[#DC2626]',
    dotClass: 'bg-[#DC2626]',
    Icon: XCircle,
  },
  NOT_CONFIGURED: {
    label: 'Timetable Not Configured',
    shortLabel: 'Not Configured',
    textClass: 'text-[#D97706]',
    dotClass: 'bg-[#D97706]',
    Icon: AlertTriangle,
  },
  INACTIVE: {
    label: 'Inactive Room',
    shortLabel: 'Inactive',
    textClass: 'text-slate-500',
    dotClass: 'bg-slate-400',
    Icon: MinusCircle,
  },
};

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const meta = STATUS_META[status];
  const Icon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${meta.textClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
