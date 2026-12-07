const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
const STATUS_CODE_BY_NAME: Record<string, number> = {
  DEADLINE_EXCEEDED: 504,
  INTERNAL: 500,
  RESOURCE_EXHAUSTED: 429,
  SERVICE_UNAVAILABLE: 503,
  UNAVAILABLE: 503,
};

type RetryWait = (milliseconds: number) => Promise<void>;

export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  wait: RetryWait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
): Promise<T> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error: unknown) {
      if (attempt === maxAttempts || !isRetryableGeminiError(error)) {
        throw error;
      }
      await wait(1000 * (2 ** (attempt - 1)));
    }
  }

  throw new Error('Gemini retry attempts exhausted.');
}

function isRetryableGeminiError(error: unknown): boolean {
  const statusCode = getStatusCode(error);
  return statusCode !== undefined && RETRYABLE_STATUS_CODES.has(statusCode);
}

function getStatusCode(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const value = error as Record<string, unknown>;

  if (typeof value.status === 'number') return value.status;
  if (typeof value.code === 'number') return value.code;
  if (typeof value.status === 'string') return STATUS_CODE_BY_NAME[value.status];
  if (value.error && typeof value.error === 'object') return getStatusCode(value.error);
  return undefined;
}
