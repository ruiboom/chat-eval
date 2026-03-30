"use client";

import { cn } from "@/lib/utils";

interface BatchSummaryProps {
  total: number;
  good: number;
  neutral: number;
  poor: number;
}

export function BatchSummary({ total, good, neutral, poor }: BatchSummaryProps) {
  const pctGood = total > 0 ? ((good / total) * 100).toFixed(1) : "0";
  const pctNeutral = total > 0 ? ((neutral / total) * 100).toFixed(1) : "0";
  const pctPoor = total > 0 ? ((poor / total) * 100).toFixed(1) : "0";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-4">
        <MetricCard label="Total" value={total} className="border-border" />
        <MetricCard
          label="Good"
          value={good}
          percentage={pctGood}
          className="border-green-500/50 bg-green-500/5"
          textColor="text-green-600"
        />
        <MetricCard
          label="Neutral"
          value={neutral}
          percentage={pctNeutral}
          className="border-amber-500/50 bg-amber-500/5"
          textColor="text-amber-600"
        />
        <MetricCard
          label="Poor"
          value={poor}
          percentage={pctPoor}
          className="border-red-500/50 bg-red-500/5"
          textColor="text-red-600"
        />
      </div>

      {/* Score distribution bar */}
      {total > 0 && (
        <div className="h-4 overflow-hidden rounded-full bg-muted">
          <div className="flex h-full">
            {good > 0 && (
              <div
                className="bg-green-500 transition-all"
                style={{ width: `${(good / total) * 100}%` }}
              />
            )}
            {neutral > 0 && (
              <div
                className="bg-amber-500 transition-all"
                style={{ width: `${(neutral / total) * 100}%` }}
              />
            )}
            {poor > 0 && (
              <div
                className="bg-red-500 transition-all"
                style={{ width: `${(poor / total) * 100}%` }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  percentage,
  className,
  textColor,
}: {
  label: string;
  value: number;
  percentage?: string;
  className?: string;
  textColor?: string;
}) {
  return (
    <div className={cn("rounded-lg border p-4", className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={cn("text-2xl font-bold", textColor)}>{value}</p>
      {percentage && (
        <p className={cn("text-sm", textColor)}>{percentage}%</p>
      )}
    </div>
  );
}
