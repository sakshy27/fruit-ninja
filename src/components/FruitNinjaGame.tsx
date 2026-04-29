'use client';

import { useRef, useEffect, useCallback, useState } from 'react';
import { useHandTracking } from '@/hooks/useHandTracking';
import { createInitialState, startCountdown, resetGame, updateGame } from '@/game/engine';
import { drawGame, drawPausedOverlay, drawStartScreen, drawCountdownScreen, drawGameOverScreen } from '@/game/renderer';
import { GameState, GRAVITY, SLICED_OPACITY_DECAY, PARTICLE_SHRINK_BASE, SPLASH_OPACITY_DECAY, computeScale } from '@/game/types';
import { audioManager } from '@/game/audio';

export default function FruitNinjaGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameCanvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(createInitialState());
  const animFrameRef = useRef<number>(0);
  const [status, setStatus] = useState<'start' | 'countdown' | 'playing' | 'paused' | 'gameover'>('start');
  const handReadyRef = useRef(false);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Fullscreen sizing
  useEffect(() => {
    const updateSize = () => {
      setCanvasSize({ width: window.innerWidth, height: window.innerHeight });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const { width, height } = canvasSize;

  const onHandDetected = useCallback(() => {
    const state = stateRef.current;
    if (state.status === 'start') {
      stateRef.current = startCountdown(state);
      setStatus('countdown');
    } else if (state.status === 'gameover') {
      if (!handReadyRef.current) {
        handReadyRef.current = true;
        setTimeout(() => {
          if (stateRef.current.status === 'gameover') {
            stateRef.current = startCountdown(stateRef.current);
            setStatus('countdown');
          }
          handReadyRef.current = false;
        }, 1000);
      }
    }
  }, []);

  const onPauseGesture = useCallback(() => {
    const state = stateRef.current;
    if (state.status === 'playing') {
      stateRef.current = {
        ...state,
        status: 'paused',
        bladeTrail: [],
        lastFrameTime: Date.now(),
      };
      setStatus('paused');
    } else if (state.status === 'paused') {
      stateRef.current = {
        ...state,
        status: 'playing',
        bladeTrail: [],
        lastFrameTime: Date.now(),
      };
      setStatus('playing');
    }
  }, []);

  const { fingerTipRef, pauseProgressRef, videoRef, isLoading, error } = useHandTracking({
    canvasWidth: width,
    canvasHeight: height,
    onHandDetected,
    onPauseGesture,
  });

  useEffect(() => {
    if (width === 0 || height === 0) return;

    const canvas = canvasRef.current;
    const gameCanvas = gameCanvasRef.current;
    if (!canvas || !gameCanvas) return;

    const bgCtx = canvas.getContext('2d');
    const ctx = gameCanvas.getContext('2d');
    if (!bgCtx || !ctx) return;

    const gameLoop = () => {
      // Draw webcam feed on background canvas
      if (videoRef.current && videoRef.current.readyState >= 2) {
        bgCtx.save();
        bgCtx.translate(width, 0);
        bgCtx.scale(-1, 1);
        bgCtx.drawImage(videoRef.current, 0, 0, width, height);
        bgCtx.restore();

        bgCtx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        bgCtx.fillRect(0, 0, width, height);
      }

      const state = stateRef.current;
      const scale = computeScale(width, height);

      if (state.status === 'playing') {
        stateRef.current = updateGame(state, width, height, fingerTipRef.current, scale);
        audioManager.handleEvents(stateRef.current.events);
        drawGame(ctx, stateRef.current, width, height, scale);

        if (stateRef.current.status === 'gameover') {
          setStatus('gameover');
        }
      } else if (state.status === 'paused') {
        drawGame(ctx, state, width, height, scale);
        drawPausedOverlay(ctx, width, height, pauseProgressRef.current);
      } else if (state.status === 'start') {
        ctx.clearRect(0, 0, width, height);
        drawStartScreen(ctx, width, height, scale);
      } else if (state.status === 'countdown') {
        ctx.clearRect(0, 0, width, height);
        const done = drawCountdownScreen(ctx, width, height, state.countdownStart, scale);
        if (done) {
          stateRef.current = resetGame(state);
          setStatus('playing');
        }
      } else if (state.status === 'gameover') {
        const now = Date.now();
        const goDt = Math.min((now - state.lastFrameTime) / 1000, 0.05);
        stateRef.current = {
          ...state,
          lastFrameTime: now,
          particles: state.particles
            .map((p) => ({
              ...p,
              x: p.x + p.vx * goDt,
              y: p.y + p.vy * goDt + GRAVITY * 0.3 * goDt,
              life: p.life - goDt,
              radius: p.radius * Math.pow(PARTICLE_SHRINK_BASE, 60 * goDt),
            }))
            .filter((p) => p.life > 0),
          slicedFruits: state.slicedFruits
            .map((sf) => ({ ...sf, opacity: sf.opacity - SLICED_OPACITY_DECAY * goDt }))
            .filter((sf) => sf.opacity > 0),
          splashes: state.splashes
            .map((s) => ({ ...s, opacity: s.opacity - SPLASH_OPACITY_DECAY * goDt }))
            .filter((s) => s.opacity > 0),
          hitSparks: state.hitSparks
            .map((spark) => ({ ...spark, age: spark.age + goDt }))
            .filter((spark) => spark.age < spark.maxAge),
          screenShake: state.screenShake
            ? state.screenShake.elapsed + goDt >= state.screenShake.duration
              ? null
              : { ...state.screenShake, elapsed: state.screenShake.elapsed + goDt }
            : null,
          comboFlash: Math.max(0, state.comboFlash - goDt * 2.6),
          slowMoTimer: 0,
        };
        drawGame(ctx, stateRef.current, width, height, scale);
        drawGameOverScreen(ctx, width, height, state.score, state.highScore, scale);
      }

      animFrameRef.current = requestAnimationFrame(gameLoop);
    };

    animFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
    };
  }, [fingerTipRef, pauseProgressRef, videoRef, width, height]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen" style={{ background: '#1a1c2c' }}>
        <div className="text-center p-8" style={{ background: '#262b44', border: '4px solid #3a4466', boxShadow: '4px 4px 0 rgba(0,0,0,0.4)' }}>
          <h2 className="mb-4" style={{ fontFamily: '"Press Start 2P", monospace', fontSize: '14px', color: '#b13e53' }}>CAMERA ERROR</h2>
          <p style={{ fontFamily: '"Press Start 2P", monospace', fontSize: '10px', color: '#a7b5c6', lineHeight: '1.8' }}>{error}</p>
          <p className="mt-4" style={{ fontFamily: '"Press Start 2P", monospace', fontSize: '8px', color: '#5d6a7a' }}>
            ALLOW CAMERA &amp; REFRESH
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: '#1a1c2c' }}>
      {isLoading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6">
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-4 h-4"
                style={{
                  background: '#ffcd75',
                  animation: `pulse 0.8s ${i * 0.2}s infinite alternate`,
                }}
              />
            ))}
          </div>
          <p style={{ fontFamily: '"Press Start 2P", monospace', fontSize: '12px', color: '#29adff' }}>
            LOADING...
          </p>
          <style>{`@keyframes pulse { from { opacity: 0.2; } to { opacity: 1; } }`}</style>
        </div>
      )}
      {!isLoading && !error && (status === 'playing' || status === 'paused') && (
        <div
          className="absolute left-0 right-0 top-[18px] z-20 flex justify-center"
          style={{ pointerEvents: 'none' }}
        >
          <div
            className="text-center"
            style={{ fontFamily: '"Press Start 2P", monospace', fontSize: '10px', color: '#a7b5c6', textShadow: '2px 2px 0 rgba(0,0,0,0.4)' }}
          >
            HOLD PALM TO PAUSE
          </div>
        </div>
      )}
      {width > 0 && height > 0 && (
        <>
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="absolute inset-0"
          />
          <canvas
            ref={gameCanvasRef}
            width={width}
            height={height}
            className="absolute inset-0"
          />
        </>
      )}
    </div>
  );
}
