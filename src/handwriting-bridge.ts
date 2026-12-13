import type { AnalyzerResult, CharacterDrawing, CharacterStroke } from "@edumedia/handwriting-number-recognition";

type AnalyzePayload = {
  strokes: CharacterStroke[];
  width: number;
  height: number;
  strokeWidth: number;
};

type AnalyzeResult = { text: string; confidence: number };

type Analyzer = {
  analyze(drawing: CharacterDrawing, numberOfCharToDetect?: number): AnalyzerResult;
};

let analyzerPromise: Promise<Analyzer> | null = null;

function loadAnalyzer(): Promise<Analyzer> {
  if (!analyzerPromise) {
    analyzerPromise = import("@edumedia/handwriting-number-recognition").then(
      (mod) => new mod.DrawingAnalyzer({ minConfidence: 0.35 }),
    );
  }
  return analyzerPromise;
}

const api = {
  warmup() {
    void loadAnalyzer();
  },
  async analyze(payload: AnalyzePayload): Promise<AnalyzeResult> {
    if (!payload.strokes.length || payload.width <= 0 || payload.height <= 0) {
      return { text: "", confidence: 0 };
    }
    const analyzer = await loadAnalyzer();
    const drawing: CharacterDrawing = {
      id: "scratch",
      strokes: payload.strokes,
      width: payload.width,
      height: payload.height,
      strokeWidth: payload.strokeWidth,
    };
    try {
      const result = analyzer.analyze(drawing);
      return { text: result.characterString, confidence: result.confidence };
    } catch {
      return { text: "", confidence: 0 };
    }
  },
};

(window as unknown as { WXZHandwriting?: typeof api }).WXZHandwriting = api;
window.dispatchEvent(new Event("wxz-handwriting-ready"));
