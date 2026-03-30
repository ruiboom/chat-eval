import type { Node, Edge } from "@xyflow/react";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePipeline(
  nodes: Node[],
  edges: Edge[]
): ValidationResult {
  const errors: string[] = [];

  const startNodes = nodes.filter((n) => n.type === "start");
  const endNodes = nodes.filter((n) => n.type === "end");
  const judgeNodes = nodes.filter((n) => n.type === "judge");
  const classifyNodes = nodes.filter((n) => n.type === "classify");

  // 1. Exactly one start node
  if (startNodes.length === 0) errors.push("Pipeline must have a start node");
  if (startNodes.length > 1) errors.push("Pipeline can only have one start node");

  // 2. At least one end node
  if (endNodes.length === 0) errors.push("Pipeline must have at least one End node");

  // 3. Start node has no incoming edges
  if (startNodes.length === 1) {
    const incoming = edges.filter((e) => e.target === startNodes[0].id);
    if (incoming.length > 0) errors.push("Start node cannot have incoming edges");
  }

  // 4. End nodes have no outgoing edges
  for (const endNode of endNodes) {
    const outgoing = edges.filter((e) => e.source === endNode.id);
    if (outgoing.length > 0)
      errors.push(`End node "${endNode.data?.label || endNode.id}" cannot have outgoing edges`);
  }

  // 5. Judge nodes need incoming and outgoing edges, plus a prompt
  for (const judge of judgeNodes) {
    const incoming = edges.filter((e) => e.target === judge.id);
    const outgoing = edges.filter((e) => e.source === judge.id);

    if (incoming.length === 0)
      errors.push(`Judge node "${judge.data?.label || judge.id}" has no incoming edges`);
    if (outgoing.length === 0)
      errors.push(`Judge node "${judge.data?.label || judge.id}" has no outgoing edges`);

    // Check prompt is defined
    if (!judge.data?.judgePrompt || (judge.data.judgePrompt as string).trim().length === 0)
      errors.push(`Judge node "${judge.data?.label || judge.id}" has no prompt configured`);

    // Check at least one outgoing edge is "default"
    const hasDefault = outgoing.some((e) => {
      const cond = e.data?.condition as { operator?: string } | undefined;
      return !cond || cond.operator === "default";
    });
    if (outgoing.length > 1 && !hasDefault) {
      errors.push(
        `Judge node "${judge.data?.label || judge.id}" must have a default fallback edge`
      );
    }
  }

  // 5b. DeepEval nodes need incoming edges, outgoing edges, and at least one metric
  const deepevalNodes = nodes.filter((n) => n.type === "deepeval");
  for (const deNode of deepevalNodes) {
    const incoming = edges.filter((e) => e.target === deNode.id);
    const outgoing = edges.filter((e) => e.source === deNode.id);

    if (incoming.length === 0)
      errors.push(`DeepEval node "${deNode.data?.label || deNode.id}" has no incoming edges`);
    if (outgoing.length === 0)
      errors.push(`DeepEval node "${deNode.data?.label || deNode.id}" has no outgoing edges`);

    // Must have at least one metric configured
    const metrics = deNode.data?.metrics as Array<unknown> | undefined;
    if (!metrics || metrics.length === 0)
      errors.push(`DeepEval node "${deNode.data?.label || deNode.id}" has no metrics configured`);

    // Must have a default fallback edge if multiple outgoing
    const hasDefault = outgoing.some((e) => {
      const cond = e.data?.condition as { operator?: string } | undefined;
      return !cond || cond.operator === "default";
    });
    if (outgoing.length > 1 && !hasDefault) {
      errors.push(
        `DeepEval node "${deNode.data?.label || deNode.id}" must have a default fallback edge`
      );
    }
  }

  // 6. Classify nodes need incoming edges
  for (const classifyNode of classifyNodes) {
    const incoming = edges.filter((e) => e.target === classifyNode.id);
    if (incoming.length === 0)
      errors.push(`Classify node "${classifyNode.data?.label || classifyNode.id}" has no incoming edges`);
  }

  // 7. All nodes reachable from start (BFS)
  if (startNodes.length === 1) {
    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
      if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
      adjacency.get(edge.source)!.push(edge.target);
    }

    const visited = new Set<string>();
    const queue = [startNodes[0].id];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const neighbors = adjacency.get(current) || [];
      queue.push(...neighbors);
    }

    for (const node of nodes) {
      if (node.type !== "start" && !visited.has(node.id)) {
        errors.push(
          `Node "${node.data?.label || node.id}" is not reachable from start`
        );
      }
    }
  }

  // 8. Cycle detection (Kahn's algorithm)
  {
    const inDegree = new Map<string, number>();
    const adj = new Map<string, string[]>();
    for (const node of nodes) {
      inDegree.set(node.id, 0);
      adj.set(node.id, []);
    }
    for (const edge of edges) {
      adj.get(edge.source)?.push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    }

    const queue: string[] = [];
    for (const [id, deg] of inDegree) {
      if (deg === 0) queue.push(id);
    }

    let count = 0;
    while (queue.length > 0) {
      const current = queue.shift()!;
      count++;
      for (const neighbor of adj.get(current) || []) {
        const newDeg = (inDegree.get(neighbor) || 0) - 1;
        inDegree.set(neighbor, newDeg);
        if (newDeg === 0) queue.push(neighbor);
      }
    }

    if (count !== nodes.length) {
      errors.push("Pipeline contains a cycle — evaluation would loop forever");
    }
  }

  return { valid: errors.length === 0, errors };
}
