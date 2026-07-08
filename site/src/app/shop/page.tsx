'use client';

import { useState, useMemo, useEffect } from 'react';
import { products } from '@/lib/mock-data';
import ProductCard from '@/components/ui/ProductCard';
import PageTransition from '@/components/ui/PageTransition';
import { useCart } from '@/lib/cart-store';
import { Search } from 'lucide-react';

const categories = [
  { id: 'all', label: 'Все' },
  { id: 'privilege', label: 'Привилегии' },
  { id: 'crate', label: 'Ящики' },
  { id: 'key', label: 'Ключи' },
];

const sortOptions = [
  { id: 'default', label: 'По умолчанию' },
  { id: 'price-asc', label: 'Цена ↑' },
  { id: 'price-desc', label: 'Цена ↓' },
  { id: 'name', label: 'Название' },
];

function readNicknameFromStorage(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('user');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return typeof parsed?.nickname === 'string' ? parsed.nickname : '';
  } catch {
    return '';
  }
}

export default function ShopPage() {
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('default');
  const [search, setSearch] = useState('');
  const [nickname, setNickname] = useState('');
  const { addItem } = useCart();

  useEffect(() => {
    const stored = readNicknameFromStorage();
    if (stored) {
      setNickname(stored);
    }
    fetch('/api/profile')
      .then(res => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then(data => {
        if (data?.success && data?.profile?.nickname) {
          setNickname(data.profile.nickname);
          localStorage.setItem('user', JSON.stringify({ nickname: data.profile.nickname }));
        } else {
          setNickname('');
          localStorage.removeItem('user');
        }
      })
      .catch(() => {
        setNickname('');
        localStorage.removeItem('user');
      });
  }, []);

  const handleAdd = (product: typeof products[number]) => {
    const current = nickname || readNicknameFromStorage();
    if (!current) {
      const input = typeof window !== 'undefined'
        ? window.prompt('Введите ваш никнейм Minecraft, на который будет выдан товар:')
        : null;
      if (!input || input.trim().length === 0) return;
      const trimmed = input.trim();
      setNickname(trimmed);
      addItem(product, trimmed);
      return;
    }
    addItem(product, current);
  };

  const filtered = useMemo(() => {
    let result = [...products];
    if (category !== 'all') result = result.filter(p => p.category === category);
    if (search) result = result.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
    switch (sort) {
      case 'price-asc': result.sort((a, b) => a.price - b.price); break;
      case 'price-desc': result.sort((a, b) => b.price - a.price); break;
      case 'name': result.sort((a, b) => a.name.localeCompare(b.name)); break;
    }
    return result;
  }, [category, sort, search]);

  return (
    <PageTransition>
      <div className="pt-24 pb-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">Магазин</h1>
            <p className="text-zinc-500">Все товары в одном месте</p>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 mb-8">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Поиск товаров..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.06] text-white text-sm placeholder-zinc-600 focus:outline-none focus:border-cyan-500/30 transition-colors"
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              {categories.map(c => (
                <button
                  key={c.id}
                  onClick={() => setCategory(c.id)}
                  className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 ${category === c.id
                      ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                      : 'bg-white/[0.03] text-zinc-500 border border-white/[0.06] hover:text-zinc-300'
                    }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <select
              value={sort}
              onChange={e => setSort(e.target.value)}
              className="px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.06] text-zinc-400 text-sm focus:outline-none focus:border-cyan-500/30 transition-colors"
            >
              {sortOptions.map(s => (
                <option key={s.id} value={s.id} className="bg-[#0F1115]">{s.label}</option>
              ))}
            </select>
          </div>

          {/* Products */}
          {filtered.length === 0 ? (
            <div className="text-center py-20 text-zinc-600">
              <p className="text-lg">Ничего не найдено</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((product, i) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={i}
                  onAdd={handleAdd}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
