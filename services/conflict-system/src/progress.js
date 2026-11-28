const progressStore = new Map();

export function updateProgress(sessionId, progress, message, details = {}) {
  progressStore.set(sessionId, {
    progress: Math.round(progress),
    message,
    ...details,
  });
}

export function completeProgress(sessionId, message, details = {}) {
  progressStore.set(sessionId, {
    progress: 100,
    message,
    completed: true,
    ...details,
  });
}

export function createProgressStream(sessionId) {
  const encoder = new TextEncoder();
  let interval;
  let closed = false;

  return new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ status: 'connected', progress: 0, message: 'Connection established' })}\n\n`,
        ),
      );

      let heartbeatCount = 0;
      interval = setInterval(() => {
        if (closed) return;

        const progress = progressStore.get(sessionId);
        if (progress) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(progress)}\n\n`));
          if (progress.completed) {
            closed = true;
            clearInterval(interval);
            setTimeout(() => {
              controller.close();
              progressStore.delete(sessionId);
            }, 2000);
          }
        } else {
          heartbeatCount++;
          if (heartbeatCount >= 6) {
            controller.enqueue(encoder.encode(':heartbeat\n\n'));
            heartbeatCount = 0;
          }
        }
      }, 500);
    },
    cancel() {
      closed = true;
      if (interval) clearInterval(interval);
      setTimeout(() => progressStore.delete(sessionId), 5000);
    },
  });
}
