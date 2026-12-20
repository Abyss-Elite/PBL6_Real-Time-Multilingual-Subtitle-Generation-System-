export class BE1StopClientError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "BE1StopClientError";
  }
}

export interface BE1StopNotifier {
  requestStop(sessionId: string): Promise<void>;
}

export class BE1StopClient implements BE1StopNotifier {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async requestStop(sessionId: string): Promise<void> {
    const baseUrl = process.env.BE1_BASE_URL?.trim();
    const apiKey = process.env.BE1_INTERNAL_API_KEY?.trim();

    if (!baseUrl || !apiKey) {
      throw new BE1StopClientError(
        503,
        "BE1 stop callback is not configured",
      );
    }

    let url: URL;
    try {
      url = new URL(
        `/api/internal/sessions/${encodeURIComponent(sessionId)}/stop`,
        baseUrl,
      );
    } catch {
      throw new BE1StopClientError(
        503,
        "BE1_BASE_URL is invalid",
      );
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-API-Key": apiKey,
        },
        body: JSON.stringify({
          sessionId,
          action: "stop",
        }),
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      throw new BE1StopClientError(
        502,
        "Unable to reach BE1",
      );
    }

    if (!response.ok) {
      throw new BE1StopClientError(
        502,
        `BE1 rejected the stop request (${response.status})`,
      );
    }
  }
}
