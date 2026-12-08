import React, { useId, useMemo } from 'react';

interface MotionCardProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  hoverLift?: boolean;
}

export const MotionCard: React.FC<MotionCardProps> = ({
  children,
  className = '',
}) => {
  return <div className={className}>{children}</div>;
};

interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) => {
  const formatted = useMemo(() => {
    if (decimals > 0) return value.toFixed(decimals);
    return Math.round(value).toLocaleString();
  }, [value, decimals]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface AnimatedMatchRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  tone?: 'cyan' | 'violet' | 'emerald' | 'amber';
  className?: string;
}

export const AnimatedMatchRing: React.FC<AnimatedMatchRingProps> = ({
  value,
  size = 76,
  strokeWidth = 6,
  label,
  tone = 'cyan',
  className = '',
}) => {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const palette = {
    cyan: ['#22D3EE', '#3B82F6'],
    violet: ['#A78BFA', '#22D3EE'],
    emerald: ['#34D399', '#06B6D4'],
    amber: ['#FBBF24', '#F59E0B'],
  }[tone];

  return (
    <div className={`inline-flex flex-col items-center gap-1 ${className}`}>
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette[0]} />
              <stop offset="100%" stopColor={palette[1]} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={targetOffset}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-xs font-semibold text-slate-100 tabular-nums">
            {clamped.toFixed(0)}%
          </span>
        </div>
      </div>
      {label && <span className="text-[11px] text-slate-400">{label}</span>}
    </div>
  );
};
