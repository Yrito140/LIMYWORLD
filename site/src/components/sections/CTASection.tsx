'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import AnimatedButton from '@/components/ui/AnimatedButton';

export default function CTASection() {
  return (
    <section className="py-32 px-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-500/5 to-transparent" />
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.7 }}
        className="relative z-10 max-w-2xl mx-auto text-center"
      >
        <h2 className="text-3xl sm:text-5xl font-bold text-white mb-6">
          Готов начать приключение?
        </h2>
        <p className="text-lg text-zinc-400 mb-10">
          Присоединяйся к LIMYWORLD прямо сейчас и получи незабываемый игровой опыт
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/shop">
            <AnimatedButton variant="primary" as="div" className="px-8 py-4 text-base">
              Перейти в магазин
            </AnimatedButton>
          </Link>
          <Link href="/about">
            <AnimatedButton variant="secondary" as="div" className="px-8 py-4 text-base">
              Узнать больше
            </AnimatedButton>
          </Link>
        </div>
      </motion.div>
    </section>
  );
}
