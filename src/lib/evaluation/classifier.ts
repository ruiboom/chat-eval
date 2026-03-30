import type { Classification } from "@/types/evaluation";

export interface ClassificationThresholds {
  good: number; // >= this = good
  neutral: number; // >= this and < good = neutral; below = poor
}

export const DEFAULT_THRESHOLDS: ClassificationThresholds = {
  good: 0.7,
  neutral: 0.4,
};

export function classify(
  normalizedScore: number,
  thresholds: ClassificationThresholds = DEFAULT_THRESHOLDS
): Classification {
  if (normalizedScore >= thresholds.good) return "good";
  if (normalizedScore >= thresholds.neutral) return "neutral";
  return "poor";
}
