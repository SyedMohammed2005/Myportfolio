import { useEffect, useRef } from 'react';
import { usePortfolio } from '../context/PortfolioContext';

export default function AIStudioGrid() {
  const { theme } = usePortfolio();
  const isLight = theme === 'light';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: -1000, y: -1000, targetX: -1000, targetY: -1000, active: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const isMobileOrCoarse =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Offscreen cache for static background, ambient radial glows, and base grid lines
    const bgCacheCanvas = document.createElement('canvas');
    const bgCacheCtx = bgCacheCanvas.getContext('2d', { alpha: false });

    let animationFrameId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    const gridSize = 60;

    interface GlowingNode {
      col: number;
      row: number;
      intensity: number;
      maxIntensity: number;
      decay: number;
      color: string;
    }

    interface LightStreak {
      type: 'h' | 'v';
      lineIndex: number;
      pos: number;
      speed: number;
      length: number;
      color: string;
      alpha: number;
    }

    let streaks: LightStreak[] = [];
    const activeNodes: Map<string, GlowingNode> = new Map();

    const buildStaticBackgroundCache = () => {
      if (!bgCacheCtx || width === 0 || height === 0) return;

      bgCacheCanvas.width = Math.round(width * dpr);
      bgCacheCanvas.height = Math.round(height * dpr);
      bgCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bgCacheCtx.fillStyle = isLight ? '#ffffff' : '#07070a';
      bgCacheCtx.fillRect(0, 0, width, height);

      const glows = isLight
        ? [
            { x: width * 0.2, y: height * 0.3, r: Math.min(width, height) * 0.5, c: 'rgba(14, 165, 233, 0.05)' },
            { x: width * 0.8, y: height * 0.7, r: Math.min(width, height) * 0.6, c: 'rgba(168, 85, 247, 0.04)' },
            { x: width * 0.5, y: height * 0.5, r: Math.min(width, height) * 0.4, c: 'rgba(16, 185, 129, 0.03)' },
          ]
        : [
            { x: width * 0.2, y: height * 0.3, r: Math.min(width, height) * 0.5, c: 'rgba(0, 210, 255, 0.025)' },
            { x: width * 0.8, y: height * 0.7, r: Math.min(width, height) * 0.6, c: 'rgba(139, 92, 246, 0.02)' },
            { x: width * 0.5, y: height * 0.5, r: Math.min(width, height) * 0.4, c: 'rgba(16, 185, 129, 0.015)' },
          ];

      glows.forEach((g) => {
        const gradient = bgCacheCtx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r);
        gradient.addColorStop(0, g.c);
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        bgCacheCtx.fillStyle = gradient;
        bgCacheCtx.fillRect(0, 0, width, height);
      });

      const cols = Math.ceil(width / gridSize);
      const rows = Math.ceil(height / gridSize);

      bgCacheCtx.strokeStyle = isLight ? 'rgba(14, 165, 233, 0.08)' : 'rgba(0, 210, 255, 0.04)';
      bgCacheCtx.lineWidth = isLight ? 0.8 : 0.6;
      bgCacheCtx.beginPath();

      for (let c = 0; c <= cols; c++) {
        const x = c * gridSize;
        bgCacheCtx.moveTo(x, 0);
        bgCacheCtx.lineTo(x, height);
      }

      for (let r = 0; r <= rows; r++) {
        const y = r * gridSize;
        bgCacheCtx.moveTo(0, y);
        bgCacheCtx.lineTo(width, y);
      }

      bgCacheCtx.stroke();
    };

    const resize = (force = false) => {
      const nextWidth = window.innerWidth;
      const nextHeight = window.innerHeight;

      // Ignore minor mobile URL-bar height shifts to prevent cache rebuilds during touch scroll
      if (!force && Math.abs(nextWidth - width) < 2 && Math.abs(nextHeight - height) < 120) {
        return;
      }

      width = nextWidth;
      height = nextHeight;
      dpr = isMobileOrCoarse ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      buildStaticBackgroundCache();

      if (prefersReducedMotion) {
        ctx.drawImage(bgCacheCanvas, 0, 0, width, height);
      }
    };

    resize(true);

    if (prefersReducedMotion) {
      const handleResizeStatic = () => resize(true);
      window.addEventListener('resize', handleResizeStatic, { passive: true });
      return () => window.removeEventListener('resize', handleResizeStatic);
    }

    const maxStreaks = isMobileOrCoarse ? 5 : 14;

    const spawnStreak = () => {
      if (streaks.length >= maxStreaks) return;

      const isHorizontal = Math.random() > 0.5;
      const color = isLight
        ? Math.random() > 0.4
          ? 'rgba(2, 132, 199, 0.5)'
          : 'rgba(124, 58, 237, 0.5)'
        : Math.random() > 0.4
        ? 'rgba(0, 210, 255, 0.4)'
        : 'rgba(139, 92, 246, 0.4)';

      if (isHorizontal) {
        const totalRows = Math.floor(height / gridSize);
        if (totalRows <= 0) return;
        const row = Math.floor(Math.random() * totalRows);
        const direction = Math.random() > 0.3 ? 1 : -1;
        streaks.push({
          type: 'h',
          lineIndex: row,
          pos: direction === 1 ? -100 : width + 100,
          speed: (1.5 + Math.random() * 2.5) * direction,
          length: 80 + Math.random() * 120,
          color,
          alpha: isLight ? 0.25 + Math.random() * 0.35 : 0.15 + Math.random() * 0.25,
        });
      } else {
        const totalCols = Math.floor(width / gridSize);
        if (totalCols <= 0) return;
        const col = Math.floor(Math.random() * totalCols);
        const direction = Math.random() > 0.3 ? 1 : -1;
        streaks.push({
          type: 'v',
          lineIndex: col,
          pos: direction === 1 ? -100 : height + 100,
          speed: (1.5 + Math.random() * 2.5) * direction,
          length: 80 + Math.random() * 120,
          color,
          alpha: isLight ? 0.25 + Math.random() * 0.35 : 0.15 + Math.random() * 0.25,
        });
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.targetX = e.clientX;
      mouseRef.current.targetY = e.clientY;
      mouseRef.current.active = true;
    };

    const handleMouseLeave = () => {
      mouseRef.current.active = false;
    };

    const handleResize = () => resize(false);

    window.addEventListener('resize', handleResize, { passive: true });
    if (!isMobileOrCoarse) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      document.addEventListener('mouseleave', handleMouseLeave);
    }

    let lastFrameTime = 0;
    const minFrameInterval = isMobileOrCoarse ? 34 : 16; // ~30fps gentle ambient on mobile, 60fps desktop

    const render = (now: number) => {
      animationFrameId = requestAnimationFrame(render);

      if (document.hidden) return;
      if (now - lastFrameTime < minFrameInterval) return;
      lastFrameTime = now;

      // Blit pre-rendered static grid & radial ambient glow in a single GPU copy
      ctx.drawImage(bgCacheCanvas, 0, 0, width, height);

      const cols = Math.ceil(width / gridSize);
      const rows = Math.ceil(height / gridSize);

      if (!isMobileOrCoarse) {
        const mouse = mouseRef.current;
        if (mouse.active) {
          if (mouse.x === -1000) {
            mouse.x = mouse.targetX;
            mouse.y = mouse.targetY;
          } else {
            mouse.x += (mouse.targetX - mouse.x) * 0.12;
            mouse.y += (mouse.targetY - mouse.y) * 0.12;
          }
        } else {
          mouse.x += (-1000 - mouse.x) * 0.12;
          mouse.y += (-1000 - mouse.y) * 0.12;
        }

        if (mouse.active && mouse.x > 0 && mouse.y > 0) {
          const mouseGlow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 200);
          mouseGlow.addColorStop(0, isLight ? 'rgba(14, 165, 233, 0.12)' : 'rgba(0, 210, 255, 0.08)');
          mouseGlow.addColorStop(0.5, isLight ? 'rgba(168, 85, 247, 0.06)' : 'rgba(139, 92, 246, 0.03)');
          mouseGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = mouseGlow;
          ctx.beginPath();
          ctx.arc(mouse.x, mouse.y, 200, 0, Math.PI * 2);
          ctx.fill();

          const mouseCol = Math.round(mouse.x / gridSize);
          const mouseRow = Math.round(mouse.y / gridSize);

          for (let dc = -2; dc <= 2; dc++) {
            for (let dr = -2; dr <= 2; dr++) {
              const col = mouseCol + dc;
              const row = mouseRow + dr;
              if (col >= 0 && col <= cols && row >= 0 && row <= rows) {
                const dx = col * gridSize - mouse.x;
                const dy = row * gridSize - mouse.y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < 120) {
                  const key = `${col},${row}`;
                  const intensity = (1 - dist / 120) * 0.8;
                  const existing = activeNodes.get(key);

                  if (!existing || existing.intensity < intensity) {
                    activeNodes.set(key, {
                      col,
                      row,
                      intensity,
                      maxIntensity: intensity,
                      decay: 0.02,
                      color: isLight ? 'rgba(14, 165, 233, 0.9)' : 'rgba(0, 210, 255, 0.8)',
                    });
                  }
                }
              }
            }
          }
        }
      }

      if (Math.random() < (isMobileOrCoarse ? 0.025 : 0.03)) {
        spawnStreak();
      }

      streaks = streaks.filter((s) => {
        s.pos += s.speed;

        if (s.type === 'h') {
          if (s.speed > 0 && s.pos - s.length > width) return false;
          if (s.speed < 0 && s.pos + s.length < 0) return false;
        } else {
          if (s.speed > 0 && s.pos - s.length > height) return false;
          if (s.speed < 0 && s.pos + s.length < 0) return false;
        }

        const grad = ctx.createLinearGradient(
          s.type === 'h' ? s.pos - s.length : s.lineIndex * gridSize,
          s.type === 'v' ? s.pos - s.length : s.lineIndex * gridSize,
          s.type === 'h' ? s.pos : s.lineIndex * gridSize,
          s.type === 'v' ? s.pos : s.lineIndex * gridSize
        );

        grad.addColorStop(s.speed > 0 ? 0 : 1, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(
          s.speed > 0 ? 1 : 0,
          s.color.replace('0.4', s.alpha.toString()).replace('0.5', s.alpha.toString())
        );

        ctx.strokeStyle = grad;
        ctx.lineWidth = isLight ? 1.5 : 1.2;
        ctx.beginPath();
        if (s.type === 'h') {
          ctx.moveTo(s.pos - s.length, s.lineIndex * gridSize);
          ctx.lineTo(s.pos, s.lineIndex * gridSize);
        } else {
          ctx.moveTo(s.lineIndex * gridSize, s.pos - s.length);
          ctx.lineTo(s.lineIndex * gridSize, s.pos);
        }
        ctx.stroke();

        const currentCell = Math.round(s.pos / gridSize);
        if (
          currentCell >= 0 &&
          ((s.type === 'h' && currentCell < cols) || (s.type === 'v' && currentCell < rows))
        ) {
          const col = s.type === 'h' ? currentCell : s.lineIndex;
          const row = s.type === 'h' ? s.lineIndex : currentCell;
          const key = `${col},${row}`;
          if (!activeNodes.has(key) && activeNodes.size < 25) {
            activeNodes.set(key, {
              col,
              row,
              intensity: 0.1,
              maxIntensity: 0.5 + Math.random() * 0.4,
              decay: 0.02,
              color: s.color,
            });
          }
        }

        return true;
      });

      const mouse = mouseRef.current;
      activeNodes.forEach((node, key) => {
        const x = node.col * gridSize;
        const y = node.row * gridSize;

        ctx.fillStyle = node.color
          .replace('0.4', node.intensity.toString())
          .replace('0.5', node.intensity.toString());
        ctx.beginPath();
        ctx.arc(x, y, 2 + node.intensity * 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = node.color
          .replace('0.4', (node.intensity * 0.4).toString())
          .replace('0.5', (node.intensity * 0.4).toString());
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(x, y, 6 + node.intensity * 10, 0, Math.PI * 2);
        ctx.stroke();

        if (
          isMobileOrCoarse ||
          !mouse.active ||
          Math.hypot(x - mouse.x, y - mouse.y) >= 120
        ) {
          node.intensity -= node.decay;
          if (node.intensity <= 0) {
            activeNodes.delete(key);
          }
        }
      });
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (!isMobileOrCoarse) {
        window.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseleave', handleMouseLeave);
      }
    };
  }, [isLight]);

  return (
    <div
      className="fixed inset-0 w-full h-[100dvh] overflow-hidden select-none pointer-events-none z-0"
      id="ai-studio-grid-container"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
