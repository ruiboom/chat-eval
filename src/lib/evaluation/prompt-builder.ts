import type { JudgeNode, ScoringCriteria } from "@/types/pipeline";

export function buildJudgePrompt(
  nodeData: JudgeNode["data"],
  chatMessages: string,
  metadata: string | null
): string {
  let prompt = nodeData.judgePrompt;
  prompt = prompt.replace(/\{\{chat_transcript\}\}/g, chatMessages);

  // Extract expected_output from metadata if present
  let expectedOutput = "No expected output provided";
  let metadataStr = metadata || "No metadata available";
  if (metadata) {
    try {
      const metaObj = JSON.parse(metadata);
      if (metaObj.expected_output) {
        expectedOutput = metaObj.expected_output;
      }
      metadataStr = JSON.stringify(metaObj, null, 2);
    } catch {
      metadataStr = metadata;
    }
  }

  prompt = prompt.replace(/\{\{expected_output\}\}/g, expectedOutput);
  prompt = prompt.replace(/\{\{metadata\}\}/g, metadataStr);

  prompt += `\n\n---\nPlease provide your evaluation in the following format:\nSCORE: [number between ${nodeData.scoringCriteria.scaleMin} and ${nodeData.scoringCriteria.scaleMax}]\nCOMMENTARY: [Your detailed reasoning for this score]`;

  return prompt;
}

export function buildSystemPrompt(criteria: ScoringCriteria): string {
  let system = `You are an expert chat quality evaluator. Evaluate the provided chat transcript according to the scoring criteria below.

SCORING SCALE: ${criteria.scaleDescription} (${criteria.scaleMin} to ${criteria.scaleMax})

RUBRIC:
`;
  for (const item of criteria.rubric) {
    system += `- ${item.scoreRange} (${item.label}): ${item.description}\n`;
  }

  system +=
    "\nBe precise and consistent. Always provide both a numeric SCORE and detailed COMMENTARY.";

  return system;
}
