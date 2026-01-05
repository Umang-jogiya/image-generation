
export interface AnalysisResult {
  clothesPrompt: string;
  backgroundPrompt: string;
  mergedPrompt: string;
  clothesDescription: string;
}

export interface FashionItem {
  id: string;
  sourceImage: string; // The single source for both clothes and background
  analysis: AnalysisResult | null;
  thumbnailUrl: string | null;
  tryOnUrl: string | null;
  isProcessing: boolean;
  error: string | null;
}

export interface AppState {
  items: FashionItem[];
  targetPersonImage: string | null;
  customPromptInstruction: string;
  globalStatus: {
    isAnalyzingAll: boolean;
    isThumbnailingAll: boolean;
    isTryingOnAll: boolean;
  };
}
