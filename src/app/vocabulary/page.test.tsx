import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const { getVocabulary, deleteVocabulary, updateVocabularyMastered } =
  vi.hoisted(() => ({
    getVocabulary: vi.fn(),
    deleteVocabulary: vi.fn(),
    updateVocabularyMastered: vi.fn(),
  }));

vi.mock("@/features/vocabulary/api/vocabulary.api", () => ({
  getVocabulary,
  deleteVocabulary,
  updateVocabularyMastered,
}));

vi.mock("@/widgets/dashboard/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => children,
}));

import VocabularyPage from "./page";
import { SettingsProvider } from "@/shared/settings/SettingsProvider";

const entry = {
  id: "vocab-1",
  term: "こんにちは",
  sourceLanguageCode: "ja",
  targetLanguageCode: "en",
  sourceContext: null,
  translation: "Hello",
  definition: "A greeting",
  partOfSpeech: null,
  pronunciation: null,
  exampleSentence: null,
  collocations: [],
  relatedWords: [],
  sessionId: null,
  segmentId: null,
  notes: null,
  isMastered: false,
  createdAt: "2026-12-28T00:00:00.000Z",
};

describe("VocabularyPage delete confirmation", () => {
  beforeEach(() => {
    localStorage.setItem(
      "subtitleSettings",
      JSON.stringify({
        theme: "light",
        displayLanguage: "ja",
        fontSize: "16",
      }),
    );
    getVocabulary.mockResolvedValue([entry]);
    deleteVocabulary.mockResolvedValue({ id: entry.id });
  });

  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("shows a localized dialog and deletes only after confirmation", async () => {
    render(
      <SettingsProvider>
        <VocabularyPage />
      </SettingsProvider>,
    );

    await screen.findByText(entry.term);
    fireEvent.click(screen.getByRole("button", { name: `Xóa ${entry.term}` }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("単語を削除しますか？");
    expect(dialog).toHaveTextContent("この単語をノートから削除してもよろしいですか？");
    expect(deleteVocabulary).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "削除" }));
    await waitFor(() => expect(deleteVocabulary).toHaveBeenCalledWith(entry.id));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
