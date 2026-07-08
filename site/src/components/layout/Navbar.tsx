'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ShoppingCart, User, Gamepad2 } from 'lucide-react';
import { useCart } from '@/lib/cart-store';

const navLinks = [
  { href: '/', label: 'Главная' },
  { href: '/privileges', label: 'Привилегии' },
  { href: '/crates', label: 'Ящики' },
  { href: '/keys', label: 'Ключи' },
  { href: '/shop', label: 'Магазин' },
  { href: '/donate', label: 'Донат' },
  { href: '/about', label: 'О нас' },
  { href: '/rules', label: 'Правила' },
  { href: '/support', label: 'Поддержка' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<{ nickname: string } | null>(null);
  const { totalItems } = useCart();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const checkAuth = () => {
      const stored = localStorage.getItem('user');
      if (stored) {
        try {
          setUser(JSON.parse(stored));
          return;
        } catch {}
      }
      setUser(null);
    };

    checkAuth();

    // Always fetch details on mount to sync and verify cookie session
    fetch('/api/profile')
      .then(res => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then(data => {
        if (data?.success && data?.profile?.nickname) {
          const userData = { nickname: data.profile.nickname };
          setUser(userData);
          localStorage.setItem('user', JSON.stringify(userData));
        } else {
          setUser(null);
          localStorage.removeItem('user');
        }
      })
      .catch(() => {
        setUser(null);
        localStorage.removeItem('user');
      });

    window.addEventListener('storage', checkAuth);
    window.addEventListener('auth_change', checkAuth);
    return () => {
      window.removeEventListener('storage', checkAuth);
      window.removeEventListener('auth_change', checkAuth);
    };
  }, []);

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled ? 'bg-[#050505]/80 backdrop-blur-xl border-b border-white/5' : 'bg-transparent'}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 group">
            <Gamepad2 className="w-7 h-7 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
            <span className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
              LIMYWORLD
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map(link => (
              <Link
                key={link.href}
                href={link.href}
                className="px-3 py-2 text-sm text-zinc-400 hover:text-white transition-colors rounded-lg hover:bg-white/5"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3">
            <Link href="/cart" className="relative p-2 text-zinc-400 hover:text-white transition-colors">
              <ShoppingCart className="w-5 h-5" />
              {totalItems > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-cyan-500 text-[10px] font-bold text-white rounded-full flex items-center justify-center">
                  {totalItems}
                </span>
              )}
            </Link>
            
            {/* Dynamic User Profile / Login state */}
            {user ? (
              <Link 
                href="/profile" 
                className="flex items-center gap-2 p-1.5 px-3 rounded-xl bg-white/[0.03] border border-white/5 hover:border-white/10 transition-colors hidden sm:flex"
              >
                <img 
                  src={`https://mc-heads.net/avatar/${user.nickname}/32`}
                  className="w-5 h-5 rounded"
                  alt=""
                />
                <span className="text-xs font-semibold text-zinc-200">
                  {user.nickname}
                </span>
              </Link>
            ) : (
              <Link 
                href="/login" 
                className="px-4 py-2 text-xs font-semibold bg-white text-black hover:bg-zinc-200 rounded-xl transition-all shadow-md shadow-white/5 cursor-pointer hidden sm:block"
              >
                Войти
              </Link>
            )}

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 text-zinc-400 hover:text-white transition-colors"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden bg-[#050505]/95 backdrop-blur-xl border-b border-white/5 overflow-hidden"
          >
            <div className="px-4 py-4 space-y-1">
              {navLinks.map(link => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="block px-4 py-3 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
                >
                  {link.label}
                </Link>
              ))}
              {user ? (
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="block px-4 py-3 text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors sm:hidden"
                >
                  Профиль
                </Link>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="block px-4 py-3 text-cyan-400 hover:text-cyan-300 hover:bg-white/5 rounded-lg transition-colors sm:hidden font-medium"
                >
                  Войти
                </Link>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
