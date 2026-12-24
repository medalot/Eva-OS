import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import type { NavSection, ShellStyle } from '../types.ts';

interface WindowFrameProps {
  id: NavSection;
  title: string;
  subtitle?: string;
  icon: ReactNode;
  isActive: boolean;
  isMaximized: boolean;
  snapMode?: 'normal' | 'left' | 'right';
  shellStyle?: ShellStyle;
  zIndex: number;
  defaultPos: { x: number; y: number };
  defaultSize: { width: number; height: number };
  onFocus: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function WindowFrame({
  title,
  subtitle,
  icon,
  isActive,
  isMaximized,
  snapMode = 'normal',
  shellStyle = 'win11',
  zIndex,
  defaultPos,
  defaultSize,
  onFocus,
  onMinimize,
  onToggleMaximize,
  onClose,
  children,
}: WindowFrameProps) {
  const isMac = shellStyle === 'macos';
  const isWin10 = shellStyle === 'win10';
  const isGaming = shellStyle === 'gaming';
  const minTop = isMac ? 34 : 8;
  const heightReserve = isMac ? 118 : isGaming ? 86 : 76;

  const [pos, setPos] = useState(() => ({
    x: defaultPos.x,
    y: Math.max(minTop, defaultPos.y),
  }));
  const [size, setSize] = useState(defaultSize);
  const dragState = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeState = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  useEffect(() => {
    setPos((prev) => ({
      x: prev.x,
      y: Math.max(minTop, Math.min(Math.max(minTop, window.innerHeight - 110), prev.y)),
    }));
  }, [minTop]);

  useEffect(() => {
    const clampToViewport = () => {
      setPos((prev) => ({
        x: Math.max(0, Math.min(Math.max(0, window.innerWidth - 180), prev.x)),
        y: Math.max(minTop, Math.min(Math.max(minTop, window.innerHeight - 110), prev.y)),
      }));
      setSize((prev) => ({
        width: Math.max(360, Math.min(Math.max(360, window.innerWidth - 24), prev.width)),
        height: Math.max(280, Math.min(Math.max(280, window.innerHeight - heightReserve), prev.height)),
      }));
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [minTop, heightReserve]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isMaximized) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus();
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState.current || isMaximized) return;
    const dx = e.clientX - dragState.current.startX;
    const dy = e.clientY - dragState.current.startY;
    const nextX = Math.max(-220, Math.min(window.innerWidth - 180, dragState.current.origX + dx));
    const nextY = Math.max(minTop, Math.min(window.innerHeight - 110, dragState.current.origY + dy));
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const handleResizeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isMaximized) return;
    e.stopPropagation();
    onFocus();
    resizeState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: size.width,
      origH: size.height,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizeState.current || isMaximized) return;
    const dw = e.clientX - resizeState.current.startX;
    const dh = e.clientY - resizeState.current.startY;
    setSize({
      width: Math.max(360, Math.min(window.innerWidth - 24, resizeState.current.origW + dw)),
      height: Math.max(280, Math.min(window.innerHeight - heightReserve, resizeState.current.origH + dh)),
    });
  };

  const handleResizeUp = () => {
    resizeState.current = null;
  };

  const borderClass = isGaming
    ? isActive
      ? 'border-emerald-500/45 shadow-[0_28px_72px_-12px_rgba(0,0,0,0.72)]'
      : 'border-emerald-500/20 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]'
    : isActive
      ? 'border-slate-300/90 dark:border-slate-600/80 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_28px_72px_-12px_rgba(0,0,0,0.65)]'
      : 'border-slate-300/60 dark:border-slate-700/60 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_18px_40px_-12px_rgba(0,0,0,0.5)]';

  const cornerClass = isWin10
    ? 'rounded-[2px]'
    : isMac
      ? 'rounded-[14px]'
      : isGaming
        ? 'rounded-[14px]'
        : 'rounded-[12px]';

  const maxCornerClass = isWin10 ? 'rounded-none' : isMac ? 'rounded-[12px]' : 'rounded-[10px]';
  const topOffsetClass = isMac ? 'top-9' : 'top-2';
  const bottomOffsetClass = isMac ? 'bottom-[82px]' : isGaming ? 'bottom-[62px]' : 'bottom-[58px]';
  const mobileTopClass = isMac ? 'max-md:top-7' : 'max-md:top-0';
  const mobileBottomClass = isMac ? 'max-md:bottom-[72px]' : isGaming ? 'max-md:bottom-[56px]' : 'max-md:bottom-[52px]';

  return (
    <div
      onPointerDown={onFocus}
      style={
        isMaximized || snapMode !== 'normal'
          ? { zIndex }
          : {
              zIndex,
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              width: `min(${size.width}px, calc(100vw - 24px))`,
              height: `min(${size.height}px, calc(100vh - ${heightReserve}px))`,
            }
      }
      className={`mica-window fixed flex flex-col overflow-hidden transition-[box-shadow,border-radius] duration-150 border ${borderClass} ${
        isMaximized
          ? `inset-x-2 ${topOffsetClass} ${bottomOffsetClass} ${maxCornerClass} max-md:inset-x-0 ${mobileTopClass} ${mobileBottomClass} max-md:rounded-none`
          : snapMode === 'left'
            ? `left-2 ${topOffsetClass} ${bottomOffsetClass} w-[calc(50vw-12px)] ${maxCornerClass} max-md:inset-x-0 max-md:w-full ${mobileTopClass} ${mobileBottomClass} max-md:rounded-none`
            : snapMode === 'right'
              ? `right-2 ${topOffsetClass} ${bottomOffsetClass} w-[calc(50vw-12px)] ${maxCornerClass} max-md:inset-x-0 max-md:w-full ${mobileTopClass} ${mobileBottomClass} max-md:rounded-none`
              : `${cornerClass} max-md:inset-x-0 max-md:!left-0 ${isMac ? 'max-md:!top-7' : 'max-md:!top-0'} max-md:!w-full ${isMac ? 'max-md:!h-[calc(100vh-100px)]' : isGaming ? 'max-md:!h-[calc(100vh-56px)]' : 'max-md:!h-[calc(100vh-52px)]'} max-md:rounded-none`
      }`}
    >
      {/* Title Bar adapted per UI Style (macOS traffic lights / Win10 flat / Win11 Mica / Gaming emerald) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={onToggleMaximize}
        className={`shrink-0 flex items-center justify-between select-none touch-none border-b ${
          isWin10
            ? 'h-9 pl-3 pr-0 bg-white/95 dark:bg-[#1A202C]/95 border-slate-300/80 dark:border-slate-700'
            : isMac
              ? 'h-10 px-3.5 bg-slate-100/75 dark:bg-slate-900/70 border-slate-300/60 dark:border-slate-700/60'
              : isGaming
                ? 'h-10 pl-3.5 pr-1 bg-slate-100/85 dark:bg-[#0D1614]/90 border-emerald-500/20'
                : 'h-10 pl-3.5 pr-1 border-slate-200/70 dark:border-slate-700/60'
        } ${isMaximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      >
        {isMac ? (
          <>
            <div className="group/lights flex items-center gap-2 shrink-0 w-[68px]">
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                title="Close"
                className="w-3 h-3 rounded-full bg-[#FF5F57] hover:bg-[#E0443E] border border-black/15 flex items-center justify-center transition-colors"
              >
                <X className="w-2 h-2 text-[#4D0000] opacity-0 group-hover/lights:opacity-100 transition-opacity" strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={onMinimize}
                aria-label={`Minimize ${title}`}
                title="Minimize"
                className="w-3 h-3 rounded-full bg-[#FEBC2E] hover:bg-[#DF9E1D] border border-black/15 flex items-center justify-center transition-colors"
              >
                <Minus className="w-2 h-2 text-[#5C3D00] opacity-0 group-hover/lights:opacity-100 transition-opacity" strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={onToggleMaximize}
                aria-label={isMaximized ? `Restore ${title}` : `Maximize ${title}`}
                title={isMaximized ? 'Restore' : 'Maximize'}
                className="hidden md:flex w-3 h-3 rounded-full bg-[#28C840] hover:bg-[#1AAB29] border border-black/15 items-center justify-center transition-colors"
              >
                {isMaximized ? (
                  <Copy className="w-[7px] h-[7px] text-[#004D0F] opacity-0 group-hover/lights:opacity-100 transition-opacity" strokeWidth={2.5} />
                ) : (
                  <Square className="w-[6px] h-[6px] text-[#004D0F] opacity-0 group-hover/lights:opacity-100 transition-opacity" strokeWidth={2.5} />
                )}
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 min-w-0 flex-1 px-2">
              <span className="text-slate-600 dark:text-slate-300 shrink-0 flex items-center">{icon}</span>
              <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                {title}
              </span>
              {subtitle && (
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                  — {subtitle}
                </span>
              )}
            </div>

            <div className="shrink-0 w-[68px]" aria-hidden="true" />
          </>
        ) : (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`shrink-0 flex items-center ${
                  isGaming
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[#0067C0] dark:text-[#60A5FA]'
                }`}
              >
                {icon}
              </span>
              <span className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                {title}
              </span>
              {subtitle && (
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                  · {subtitle}
                </span>
              )}
            </div>

            <div className="flex items-center h-full shrink-0">
              <button
                type="button"
                onClick={onMinimize}
                aria-label={`Minimize ${title}`}
                className={`eva-win-ctrl w-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors ${
                  isWin10 ? 'h-full rounded-none' : 'h-8 rounded-md'
                }`}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleMaximize}
                aria-label={isMaximized ? `Restore ${title}` : `Maximize ${title}`}
                className={`eva-win-ctrl hidden md:flex w-11 items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors ${
                  isWin10 ? 'h-full rounded-none' : 'h-8 rounded-md'
                }`}
              >
                {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className={`eva-win-ctrl w-11 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-[#C42B1C] hover:text-white transition-colors ${
                  isWin10 ? 'h-full rounded-none' : 'h-8 rounded-md'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Scrollable Window Body */}
      <div className="flex-1 overflow-auto min-h-0">{children}</div>

      {/* Unified Mouse + Touch Bottom-Right Resize Handle */}
      {!isMaximized && (
        <div
          role="separator"
          aria-label={`Resize ${title}`}
          onPointerDown={handleResizeDown}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeUp}
          onPointerCancel={handleResizeUp}
          className="hidden md:flex absolute right-0 bottom-0 w-5 h-5 cursor-nwse-resize touch-none items-end justify-end p-1 text-slate-400/70 hover:text-slate-600 dark:text-slate-500/70 dark:hover:text-slate-300"
        >
          <span className="block w-2.5 h-2.5 border-r-2 border-b-2 border-current rounded-br-[2px]" />
        </div>
      )}
    </div>
  );
}
