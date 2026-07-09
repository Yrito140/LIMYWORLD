'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'

interface AnimatedButtonProps {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'ghost'
  className?: string
  disabled?: boolean
  as?: 'button' | 'div' | 'span'
}

export default function AnimatedButton({
  children,
  onClick,
  variant = 'primary',
  className = '',
  disabled = false,
  as = 'button',
}: AnimatedButtonProps) {
  const base =
    'relative inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-medium text-sm transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer'
  const variants = {
    primary:
      'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:from-cyan-400 hover:to-blue-500 shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40',
    secondary:
      'bg-white/5 text-white border border-white/10 hover:bg-white/10 hover:border-white/20',
    ghost: 'text-zinc-400 hover:text-white hover:bg-white/5',
  }

  const MotionComponent = as === 'div' ? motion.div : as === 'span' ? motion.span : motion.button

  return (
    <MotionComponent
      whileHover={{ scale: disabled ? 1 : 1.02 }}
      whileTap={{ scale: disabled ? 1 : 0.98 }}
      onClick={onClick}
      disabled={disabled as any}
      className={`${base} ${variants[variant]} ${className}`}
    >
      {children}
    </MotionComponent>
  )
}
