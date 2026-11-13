const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4000";

function getAccessToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return localStorage.getItem("accessToken");
}

export interface HistoryItem {
  id: string;
  title: string | null;
  status: string;

  sourceLanguage: {
    code: string;
    name: string;
    nativeName: string | null;
  } | null;

  targetLanguages: Array<{
    code: string;
    name: string;
    nativeName?: string | null;
  }>;

  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;

  durationSeconds: number | null;
  segmentCount: number;
}

export async function getTranscriptHistory(): Promise<
  HistoryItem[]
> {
  const accessToken = getAccessToken();

  const response = await fetch(
    `${API_URL}/transcript-history`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message ||
        "Unable to load transcript history",
    );
  }

  return result.data;
}

export async function getTranscriptDetail(
  id: string,
) {
  const accessToken = getAccessToken();

  const response = await fetch(
    `${API_URL}/transcript-history/${id}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message ||
        "Unable to load transcript",
    );
  }

  return result.data;
}