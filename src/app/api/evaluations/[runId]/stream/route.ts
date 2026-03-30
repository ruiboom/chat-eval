import { getRunProgress } from "@/lib/evaluation/dag-runner";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const interval = setInterval(() => {
        const progress = getRunProgress(runId);

        if (!progress) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ status: "pending", processedChats: 0, totalChats: 0 })}\n\n`
            )
          );
          return;
        }

        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(progress)}\n\n`)
        );

        if (
          progress.status === "completed" ||
          progress.status === "failed"
        ) {
          clearInterval(interval);
          controller.close();
        }
      }, 1000);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
