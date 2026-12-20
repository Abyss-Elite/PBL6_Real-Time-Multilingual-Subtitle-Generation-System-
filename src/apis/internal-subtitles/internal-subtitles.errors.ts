export class InternalSubtitleError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "InternalSubtitleError";
  }
}
