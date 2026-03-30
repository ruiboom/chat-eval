export interface ParsedJudgeResponse {
  score: number;
  rawScore: string;
  commentary: string;
}

export function parseJudgeResponse(rawContent: string): ParsedJudgeResponse {
  const scoreMatch = rawContent.match(/SCORE:\s*([\d.]+)/i);
  const commentaryMatch = rawContent.match(/COMMENTARY:\s*([\s\S]*?)$/im);

  if (scoreMatch) {
    return {
      score: parseFloat(scoreMatch[1]),
      rawScore: scoreMatch[1],
      commentary: commentaryMatch
        ? commentaryMatch[1].trim()
        : rawContent.replace(/SCORE:\s*[\d.]+/i, "").trim(),
    };
  }

  // Fallback: extract any number
  const numberMatch = rawContent.match(/(\d+(?:\.\d+)?)/);
  return {
    score: numberMatch ? parseFloat(numberMatch[1]) : 0,
    rawScore: numberMatch ? numberMatch[1] : "N/A",
    commentary: rawContent,
  };
}

export function normalizeScore(
  score: number,
  min: number,
  max: number
): number {
  if (max === min) return 0.5;
  return Math.max(0, Math.min(1, (score - min) / (max - min)));
}
