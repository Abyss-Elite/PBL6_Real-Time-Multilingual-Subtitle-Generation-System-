export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export const parseCode = (value: unknown): string => {
  if (
    typeof value !== "string" ||
    !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(value)
  ) {
    throw new HttpError(400, "Invalid language code");
  }

  return value.toLowerCase();
};

export const parseTargets = (body: unknown): string[] => {
  if (
    !body ||
    typeof body !== "object" ||
    !("targetLanguages" in body)
  ) {
    throw new HttpError(400, "targetLanguages is required");
  }

  const value = (body as {
    targetLanguages: unknown;
  }).targetLanguages;

  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > 20
  ) {
    throw new HttpError(
      400,
      "targetLanguages must contain 1 to 20 items",
    );
  }

  const codes = value.map(parseCode);

  if (new Set(codes).size !== codes.length) {
    throw new HttpError(400, "Duplicate target languages");
  }

  return codes;
};

export const parseSessionId = (value: unknown): string => {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new HttpError(400, "Invalid session id");
  }

  return value;
};