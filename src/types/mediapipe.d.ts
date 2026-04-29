declare interface MediaPipeHandsOptions {
  locateFile?: (file: string) => string;
}

declare interface MediaPipeHandsSetOptions {
  maxNumHands: number;
  modelComplexity: number;
  minDetectionConfidence: number;
  minTrackingConfidence: number;
}

declare interface MediaPipeLandmark {
  x: number;
  y: number;
  z: number;
}

declare interface MediaPipeHandsResults {
  multiHandLandmarks?: MediaPipeLandmark[][];
  multiHandedness?: Array<{ label: string; score: number }>;
}

declare class Hands {
  constructor(options: MediaPipeHandsOptions);
  setOptions(options: MediaPipeHandsSetOptions): void;
  onResults(callback: (results: MediaPipeHandsResults) => void): void;
  send(input: { image: HTMLVideoElement }): Promise<void>;
  close(): void;
}

declare class Camera {
  constructor(
    video: HTMLVideoElement,
    options: {
      onFrame: () => Promise<void>;
      width?: number;
      height?: number;
    }
  );
  start(): Promise<void>;
  stop(): void;
}

interface Window {
  Hands: typeof Hands;
  Camera: typeof Camera;
}
