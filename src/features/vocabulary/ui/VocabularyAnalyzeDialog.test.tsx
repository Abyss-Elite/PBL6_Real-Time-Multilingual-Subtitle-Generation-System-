import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsProvider } from "@/shared/settings/SettingsProvider";

const { analyzeVocabulary, saveVocabularyEntry } = vi.hoisted(() => ({
  analyzeVocabulary: vi.fn(),
  saveVocabularyEntry: vi.fn(),
}));

vi.mock("@/features/vocabulary/api/vocabulary.api", () => ({
  analyzeVocabulary,
  saveVocabularyEntry,
}));

import { VocabularyAnalyzeDialog } from "./VocabularyAnalyzeDialog";

describe("VocabularyAnalyzeDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    analyzeVocabulary.mockResolvedValue({
      translation: "communication",
      definition: "The exchange of information.",
      partOfSpeech: "noun",
      pronunciation: null,
      exampleSentence: null,
      collocations: [],
      relatedWords: [],
    });
  });

  it("waits for the user to select a target language and submit analysis", async () => {
    render(
      <SettingsProvider>
        <VocabularyAnalyzeDialog
          initialTerm="communication"
          context="Good communication matters."
          languages={[
            { code: "en", name: "English" },
            { code: "vi", name: "Vietnamese" },
            { code: "ja", name: "Japanese" },
          ]}
          initialSource="en"
          initialTarget="vi"
          onClose={vi.fn()}
        />
      </SettingsProvider>,
    );

    expect(analyzeVocabulary).not.toHaveBeenCalled();
    fireEvent.change(screen.getAllByRole("combobox")[1], {
      target: { value: "ja" },
    });
    expect(analyzeVocabulary).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "See translation and usage" }),
    );

    await waitFor(() => {
      expect(analyzeVocabulary).toHaveBeenCalledWith(
        expect.objectContaining({
          term: "communication",
          sourceLanguageCode: "en",
          targetLanguageCode: "ja",
        }),
      );
    });
  });

  it("chooses a different target when changing source to the selected target", async () => {
    render(
      <SettingsProvider>
        <VocabularyAnalyzeDialog
          initialTerm="こんにちは"
          context="こんにちは"
          languages={[
            { code: "en", name: "English" },
            { code: "ja", name: "Japanese" },
            { code: "vi", name: "Vietnamese" },
          ]}
          initialSource="en"
          initialTarget="ja"
          onClose={vi.fn()}
        />
      </SettingsProvider>,
    );

    fireEvent.change(screen.getAllByRole("combobox")[0], {
      target: { value: "ja" },
    });
    expect(screen.getAllByRole("combobox")[1]).toHaveValue("en");

    fireEvent.click(
      screen.getByRole("button", { name: "See translation and usage" }),
    );

    await waitFor(() => {
      expect(analyzeVocabulary).toHaveBeenCalledWith(
        expect.objectContaining({
          sourceLanguageCode: "ja",
          targetLanguageCode: "en",
        }),
      );
    });
  });
});
