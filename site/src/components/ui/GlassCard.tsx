'use client';

import { useRef, ReactNode } from 'react';
import { useMouseGlow } from '@/hooks/use-mouse-glow';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: string;
}

export default function GlassCard({ children, className = '', glowColor = 'rgba(6,182,212,0.15)' }: GlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { position, isHovering } = useMouseGlow(ref);

  return (
    <div
      ref={ref}
      className={`relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm transition-all duration-300 hover:border-white/[0.12] hover:bg-white/[0.04] ${className}`}
      style={{
        background: isHovering
          ? `radial-gradient(600px circle at ${position.x}px ${position.y}px, ${glowColor}, transparent 40%)`
          : undefined,
      }}
    >
      {children}
    </div>
  );
}
