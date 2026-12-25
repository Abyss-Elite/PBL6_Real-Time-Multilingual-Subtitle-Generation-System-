export function getRoomTargetLanguages(
  roomLanguageCodes: string[],
  sourceLanguageCode: string,
) {
  if (!roomLanguageCodes.includes(sourceLanguageCode)) {
    throw new Error("Source language is not configured for this room");
  }
  return roomLanguageCodes.filter(
    (languageCode) => languageCode !== sourceLanguageCode,
  );
}
