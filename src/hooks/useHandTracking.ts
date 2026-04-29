'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { Point } from '@/game/types';

interface UseHandTrackingOptions {
  canvasWidth: number;
  canvasHeight: number;
  onHandDetected?: () => void;
  onPauseGesture?: () => void;
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

export function useHandTracking({ canvasWidth, canvasHeight, onHandDetected, onPauseGesture }: UseHandTrackingOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fingerTipRef = useRef<Point | null>(null);
  const smoothedTipRef = useRef<Point | null>(null);
  const pauseProgressRef = useRef(0);
  const handDetectedRef = useRef(false);
  const pauseArmedRef = useRef(true);
  const pauseHoldStartRef = useRef<number | null>(null);
  const lastPauseTriggerRef = useRef(0);
  const lastPalmCenterRef = useRef<Point | null>(null);
  const handsRef = useRef<Hands | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const onHandDetectedRef = useRef(onHandDetected);
  const onPauseGestureRef = useRef<(() => void) | undefined>(undefined);
  const PAUSE_HOLD_MS = 900;
  const PAUSE_COOLDOWN_MS = 1200;

  useEffect(() => {
    onHandDetectedRef.current = onHandDetected;
  }, [onHandDetected]);

  useEffect(() => {
    onPauseGestureRef.current = onPauseGesture;
  }, [onPauseGesture]);

  const onResults = useCallback(
    (results: MediaPipeHandsResults) => {
      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        // Landmark 8 = index fingertip
        const tip = landmarks[8];
        // Mirror the x coordinate (webcam is mirrored)
        const rawX = (1 - tip.x) * canvasWidth;
        const rawY = tip.y * canvasHeight;

        // Velocity-adaptive EMA: heavy smoothing when nearly still (kills jitter),
        // near-raw passthrough when moving fast (kills lag during slices).
        const prev = smoothedTipRef.current;
        if (prev) {
          const delta = Math.hypot(rawX - prev.x, rawY - prev.y);
          const fastThreshold = canvasWidth * 0.04;
          const t = Math.min(delta / fastThreshold, 1);
          const alpha = 0.18 + (0.92 - 0.18) * t;
          smoothedTipRef.current = {
            x: prev.x + alpha * (rawX - prev.x),
            y: prev.y + alpha * (rawY - prev.y),
          };
        } else {
          smoothedTipRef.current = { x: rawX, y: rawY };
        }
        fingerTipRef.current = smoothedTipRef.current;

        const palmCenter = getPalmCenter(landmarks);
        const palmMovement = lastPalmCenterRef.current
          ? Math.hypot(palmCenter.x - lastPalmCenterRef.current.x, palmCenter.y - lastPalmCenterRef.current.y)
          : 0;
        lastPalmCenterRef.current = palmCenter;

        const isPausePose = isOpenPalmPose(landmarks) && palmMovement < 0.015;
        const now = Date.now();
        if (isPausePose && pauseArmedRef.current) {
          if (pauseHoldStartRef.current === null) {
            pauseHoldStartRef.current = now;
          }
          pauseProgressRef.current = Math.min((now - pauseHoldStartRef.current) / PAUSE_HOLD_MS, 1);
          if (pauseProgressRef.current >= 1 && now - lastPauseTriggerRef.current > PAUSE_COOLDOWN_MS) {
            lastPauseTriggerRef.current = now;
            pauseArmedRef.current = false;
            pauseHoldStartRef.current = null;
            pauseProgressRef.current = 0;
            onPauseGestureRef.current?.();
          }
        } else {
          if (!isPausePose) {
            pauseArmedRef.current = true;
          }
          pauseHoldStartRef.current = null;
          pauseProgressRef.current = 0;
        }

        if (!handDetectedRef.current) {
          handDetectedRef.current = true;
          onHandDetectedRef.current?.();
        }
      } else {
        fingerTipRef.current = null;
        smoothedTipRef.current = null;
        pauseHoldStartRef.current = null;
        pauseProgressRef.current = 0;
        pauseArmedRef.current = true;
        lastPalmCenterRef.current = null;
        handDetectedRef.current = false;
      }
    },
    [canvasWidth, canvasHeight]
  );

  useEffect(() => {
    if (canvasWidth === 0 || canvasHeight === 0) return;

    let mounted = true;

    const init = async () => {
      try {
        // Load MediaPipe scripts from CDN
        await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');
        await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js');

        if (!mounted) return;

        const video = document.createElement('video');
        video.setAttribute('playsinline', '');
        video.style.display = 'none';
        document.body.appendChild(video);
        videoRef.current = video;

        // Access from window globals loaded by CDN scripts
        const HandsClass = (window as unknown as { Hands: typeof Hands }).Hands;
        const CameraClass = (window as unknown as { Camera: typeof Camera }).Camera;

        const hands = new HandsClass({
          locateFile: (file: string) =>
            `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 0,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.5,
        });

        hands.onResults(onResults);
        handsRef.current = hands;

        const camera = new CameraClass(video, {
          onFrame: async () => {
            if (handsRef.current) {
              await handsRef.current.send({ image: video });
            }
          },
          width: 1280,
          height: 720,
        });

        cameraRef.current = camera;
        await camera.start();

        if (mounted) {
          setIsLoading(false);
        }
      } catch (err) {
        if (mounted) {
          setError('Could not access camera. Please allow camera permissions.');
          setIsLoading(false);
        }
      }
    };

    init();

    return () => {
      mounted = false;
      cameraRef.current?.stop();
      handsRef.current?.close();
      if (videoRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current.remove();
      }
    };
  }, [canvasWidth, canvasHeight, onResults]);

  return {
    fingerTipRef,
    pauseProgressRef,
    videoRef,
    isLoading,
    error,
  };
}

function getPalmCenter(landmarks: MediaPipeLandmark[]): Point {
  const indices = [0, 5, 9, 13, 17];
  const total = indices.reduce(
    (acc, index) => {
      acc.x += landmarks[index].x;
      acc.y += landmarks[index].y;
      return acc;
    },
    { x: 0, y: 0 }
  );

  return {
    x: total.x / indices.length,
    y: total.y / indices.length,
  };
}

function isOpenPalmPose(landmarks: MediaPipeLandmark[]): boolean {
  const wrist = landmarks[0];
  const indexExtended = landmarks[8].y < landmarks[6].y && landmarks[6].y < landmarks[5].y;
  const middleExtended = landmarks[12].y < landmarks[10].y && landmarks[10].y < landmarks[9].y;
  const ringExtended = landmarks[16].y < landmarks[14].y && landmarks[14].y < landmarks[13].y;
  const pinkyExtended = landmarks[20].y < landmarks[18].y && landmarks[18].y < landmarks[17].y;
  const thumbOpen = Math.hypot(landmarks[4].x - landmarks[5].x, landmarks[4].y - landmarks[5].y) > 0.12;
  const palmOpen =
    Math.hypot(landmarks[8].x - wrist.x, landmarks[8].y - wrist.y) > 0.22 &&
    Math.hypot(landmarks[12].x - wrist.x, landmarks[12].y - wrist.y) > 0.24 &&
    Math.hypot(landmarks[20].x - wrist.x, landmarks[20].y - wrist.y) > 0.2;

  return indexExtended && middleExtended && ringExtended && pinkyExtended && thumbOpen && palmOpen;
}
