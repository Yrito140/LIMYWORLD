'use client'

import { motion } from 'framer-motion'
import { Copy, Check } from 'lucide-react'
import { useState } from 'react'
import AnimatedButton from '@/components/ui/AnimatedButton'
import Link from 'next/link'
import { useWebsocketStats } from '@/hooks/useWebsocketStats'

export default function HeroSection() {
  const [copied, setCopied] = useState(false)
  const { online } = useWebsocketStats()

  const copyIP = () => {
    navigator.clipboard.writeText('play.limyworld.ru')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden pt-16">
      {/* Floating Glowing Gradient Orbs */}
      <motion.div
        animate={{
          x: [0, 60, -30, 0],
          y: [0, -50, 40, 0],
          scale: [1, 1.1, 0.95, 1],
        }}
        transition={{
          duration: 20,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute top-1/4 left-1/4 w-[400px] sm:w-[500px] h-[400px] sm:h-[500px] bg-cyan-500/10 rounded-full blur-[128px] pointer-events-none"
      />
      <motion.div
        animate={{
          x: [0, -70, 40, 0],
          y: [0, 40, -60, 0],
          scale: [1, 0.9, 1.1, 1],
        }}
        transition={{
          duration: 25,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute bottom-1/4 right-1/4 w-[500px] sm:w-[650px] h-[500px] sm:h-[650px] bg-indigo-500/10 rounded-full blur-[140px] pointer-events-none"
      />
      <motion.div
        animate={{
          opacity: [0.3, 0.6, 0.3],
        }}
        transition={{
          duration: 8,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-purple-500/5 rounded-full blur-[100px] pointer-events-none"
      />

      <div className="relative z-10 max-w-4xl mx-auto px-4 text-center">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          whileHover={{ scale: 1.05 }}
          className="inline-block mb-8"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-semibold backdrop-blur-md shadow-lg shadow-cyan-500/5 transition-all duration-300 hover:border-cyan-400/30">
            <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse shadow-[0_0_10px_#4ade80]" />
            Онлайн: {online !== undefined && online !== null ? online : 847} игроков
          </div>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight mb-6"
        >
          <span className="bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-transparent">
            LIMY
          </span>
          <span className="bg-gradient-to-r from-cyan-400 via-teal-400 to-indigo-500 bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(6,182,212,0.25)]">
            WORLD
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="text-lg sm:text-xl text-zinc-400 max-w-2xl mx-auto mb-10 leading-relaxed font-medium"
        >
          Уникальный Minecraft сервер с невероятными возможностями, увлекательным геймплеем и
          активным сообществом
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="flex flex-col sm:flex-row items-center justify-center gap-5"
        >
          <Link href="/shop" className="w-full sm:w-auto">
            <AnimatedButton
              variant="primary"
              as="div"
              className="px-8 py-4 text-base w-full sm:w-auto font-bold shadow-lg shadow-cyan-500/20 hover:shadow-cyan-400/30"
            >
              Открыть магазин
            </AnimatedButton>
          </Link>

          <motion.button
            whileHover={{ scale: 1.03, borderColor: 'rgba(6, 182, 212, 0.3)' }}
            whileTap={{ scale: 0.97 }}
            onClick={copyIP}
            className="flex items-center justify-center gap-3 px-6 py-4 w-full sm:w-auto rounded-xl bg-white/5 border border-white/10 hover:bg-cyan-500/5 hover:border-cyan-500/20 transition-all duration-300 text-sm cursor-pointer shadow-lg hover:shadow-cyan-500/5"
          >
            <span className="text-zinc-300 font-mono font-bold tracking-wide">
              play.limyworld.ru
            </span>
            {copied ? (
              <Check className="w-4.5 h-4.5 text-green-400" />
            ) : (
              <Copy className="w-4.5 h-4.5 text-zinc-500 hover:text-cyan-400 transition-colors" />
            )}
          </motion.button>
        </motion.div>
      </div>
    </section>
  )
}
