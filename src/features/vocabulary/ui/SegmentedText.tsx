
"use client";

interface Props {
  text: string;
  languageCode: string;
  onSelect: (word: string) => void;
  className?: string;
}

export function SegmentedText({
  text,
  languageCode,
  onSelect,
  className = "",
}: Props) {
  const parts = segmentWords(text, languageCode);

  return (
    <span className={`text-slate-800 dark:text-slate-100 ${className}`}>
      {parts.map((part, index) =>
        part.word ? (
          <button
            key={`${index}-${part.text}`}
            type="button"
            lang={languageCode}
            title={`Xem nghĩa của “${part.text}”`}
            onClick={() => onSelect(part.text)}
            className="
              rounded-sm
              border-b border-dotted
              border-indigo-400/70
              text-inherit
              decoration-indigo-400
              underline-offset-4
              hover:bg-indigo-50
              hover:text-indigo-700
              dark:hover:bg-indigo-950/50
              dark:hover:text-indigo-300
              hover:underline
              focus-visible:outline
              focus-visible:outline-2
              focus-visible:outline-indigo-500
            "
          >
            {part.text}
          </button>
        ) : (
          <span key={`${index}-${part.text}`}>
            {part.text}
          </span>
        )
      )}
    </span>
  );
}

function segmentWords(
  text: string,
  languageCode: string
): Array<{ text: string; word: boolean }> {
  const locale = languageCode.toLowerCase();

  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter(locale, {
      granularity: "word",
    });

    return [...segmenter.segment(text)].map((item) => ({
      text: item.segment,
      word: Boolean(item.isWordLike),
    }));
  }

  const tokens =
    text.match(
      /[\p{Script=Han}々]+|[\p{Script=Hiragana}]+|[\p{Script=Katakana}ー]+|[\p{L}\p{M}\p{N}]+|\s+|[^\s]/gu
    ) || [];

  return tokens.map((token) => ({
    text: token,
    word: /^[\p{L}\p{M}\p{N}]/u.test(token),
  }));
}
