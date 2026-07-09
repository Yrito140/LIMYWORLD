import { Privilege, Crate, Key, Product, User, TeamMember, FAQ } from '@/types'

export const privileges: Privilege[] = [
  {
    id: 'player',
    name: 'Игрок',
    price: 0,
    color: '#9CA3AF',
    gradient: 'from-gray-400 to-gray-600',
    icon: '⚔️',
    features: ['Доступ к серверу', 'Базовые команды', '1 дом'],
  },
  {
    id: 'vip',
    name: 'VIP',
    price: 149,
    color: '#22C55E',
    gradient: 'from-green-400 to-emerald-600',
    icon: '🌟',
    features: ['Цветной ник', '/fly в лобби', '3 дома', 'Кит VIP', 'Приоритетный вход'],
    popular: true,
  },
  {
    id: 'premium',
    name: 'PREMIUM',
    price: 299,
    color: '#3B82F6',
    gradient: 'from-blue-400 to-blue-600',
    icon: '💎',
    features: ['Все из VIP', '/fly везде', '5 домов', 'Кит Premium', '/nick', '/hat'],
  },
  {
    id: 'elite',
    name: 'ELITE',
    price: 499,
    color: '#8B5CF6',
    gradient: 'from-violet-400 to-purple-600',
    icon: '👑',
    features: ['Все из Premium', '10 домов', 'Кит Elite', '/enderchest', '/workbench', '/heal'],
    popular: true,
  },
  {
    id: 'legend',
    name: 'LEGEND',
    price: 799,
    color: '#F59E0B',
    gradient: 'from-amber-400 to-orange-600',
    icon: '🔥',
    features: ['Все из Elite', '15 домов', 'Кит Legend', '/god (5 мин)', '/ptime', '/speed'],
  },
  {
    id: 'mythic',
    name: 'MYTHIC',
    price: 1199,
    color: '#EC4899',
    gradient: 'from-pink-400 to-rose-600',
    icon: '🌸',
    features: ['Все из Legend', '20 домов', 'Кит Mythic', '/god (15 мин)', '/feed', '/repair'],
  },
  {
    id: 'titan',
    name: 'TITAN',
    price: 1799,
    color: '#06B6D4',
    gradient: 'from-cyan-400 to-teal-600',
    icon: '⚡',
    features: [
      'Все из Mythic',
      '30 домов',
      'Кит Titan',
      '/god (30 мин)',
      '/fly speed 3',
      'Доступ к тестовому серверу',
    ],
  },
  {
    id: 'imperator',
    name: 'IMPERATOR',
    price: 2999,
    color: '#EF4444',
    gradient: 'from-red-500 to-rose-700',
    icon: '🏆',
    features: [
      'Все из Titan',
      'Безлимит домов',
      'Кит Imperator',
      '/god (без лимита)',
      'Уникальный префикс',
      'Персональный варп',
    ],
  },
]

export const crates: Crate[] = [
  {
    id: 'common',
    name: 'Обычный ящик',
    price: 49,
    color: '#9CA3AF',
    gradient: 'from-gray-400 to-gray-600',
    icon: '📦',
    description: 'Базовый набор ресурсов и предметов.',
    rewards: [
      { name: 'Железная броня', rarity: 'common', chance: 30 },
      { name: 'Алмазный меч', rarity: 'uncommon', chance: 25 },
      { name: '64 изумруда', rarity: 'uncommon', chance: 20 },
      { name: 'Зачарованный лук', rarity: 'rare', chance: 15 },
      { name: 'Элитра', rarity: 'epic', chance: 8 },
      { name: 'Алмазный блок x64', rarity: 'legendary', chance: 2 },
    ],
  },
  {
    id: 'rare',
    name: 'Редкий ящик',
    price: 149,
    color: '#3B82F6',
    gradient: 'from-blue-400 to-indigo-600',
    icon: '💠',
    description: 'Улучшенные награды с повышенным шансом редких предметов.',
    rewards: [
      { name: 'Алмазная броня', rarity: 'uncommon', chance: 25 },
      { name: 'Незеритовый меч', rarity: 'rare', chance: 25 },
      { name: '3 алмазных блока', rarity: 'rare', chance: 20 },
      { name: 'Маяк', rarity: 'epic', chance: 15 },
      { name: 'Тотем бессмертия x3', rarity: 'epic', chance: 10 },
      { name: 'VIP на 30 дней', rarity: 'legendary', chance: 5 },
    ],
  },
  {
    id: 'epic',
    name: 'Эпический ящик',
    price: 299,
    color: '#8B5CF6',
    gradient: 'from-purple-400 to-violet-600',
    icon: '🔮',
    description: 'Премиальные награды включая привилегии и уникальные предметы.',
    rewards: [
      { name: 'Незеритовая броня', rarity: 'rare', chance: 25 },
      { name: 'Кастомное оружие', rarity: 'rare', chance: 20 },
      { name: 'Premium на 14 дней', rarity: 'epic', chance: 20 },
      { name: 'Набор "Эндер"', rarity: 'epic', chance: 15 },
      { name: 'Elite на 7 дней', rarity: 'epic', chance: 12 },
      { name: 'Legend на 7 дней', rarity: 'legendary', chance: 8 },
    ],
  },
  {
    id: 'legendary',
    name: 'Легендарный ящик',
    price: 599,
    color: '#F59E0B',
    gradient: 'from-amber-400 to-orange-600',
    icon: '👑',
    description: 'Лучшие награды сервера. Шанс получить высшие привилегии!',
    rewards: [
      { name: 'Набор "Титан"', rarity: 'rare', chance: 20 },
      { name: 'Mythic на 7 дней', rarity: 'epic', chance: 20 },
      { name: 'Кастомный питомец', rarity: 'epic', chance: 18 },
      { name: 'Titan на 7 дней', rarity: 'epic', chance: 17 },
      { name: '10,000 монет', rarity: 'legendary', chance: 15 },
      { name: 'IMPERATOR на 3 дня', rarity: 'legendary', chance: 10 },
    ],
  },
]

export const keys: Key[] = [
  {
    id: 'common-key-1',
    name: 'Обычный ключ',
    price: 39,
    color: '#9CA3AF',
    gradient: 'from-gray-400 to-gray-600',
    amount: 1,
    crateId: 'common',
  },
  {
    id: 'common-key-5',
    name: 'Обычный ключ x5',
    price: 179,
    color: '#9CA3AF',
    gradient: 'from-gray-400 to-gray-600',
    amount: 5,
    crateId: 'common',
  },
  {
    id: 'rare-key-1',
    name: 'Редкий ключ',
    price: 129,
    color: '#3B82F6',
    gradient: 'from-blue-400 to-indigo-600',
    amount: 1,
    crateId: 'rare',
  },
  {
    id: 'rare-key-5',
    name: 'Редкий ключ x5',
    price: 579,
    color: '#3B82F6',
    gradient: 'from-blue-400 to-indigo-600',
    amount: 5,
    crateId: 'rare',
  },
  {
    id: 'epic-key-1',
    name: 'Эпический ключ',
    price: 269,
    color: '#8B5CF6',
    gradient: 'from-purple-400 to-violet-600',
    amount: 1,
    crateId: 'epic',
  },
  {
    id: 'epic-key-5',
    name: 'Эпический ключ x5',
    price: 1199,
    color: '#8B5CF6',
    gradient: 'from-purple-400 to-violet-600',
    amount: 5,
    crateId: 'epic',
  },
  {
    id: 'legendary-key-1',
    name: 'Легендарный ключ',
    price: 549,
    color: '#F59E0B',
    gradient: 'from-amber-400 to-orange-600',
    amount: 1,
    crateId: 'legendary',
  },
  {
    id: 'legendary-key-3',
    name: 'Легендарный ключ x3',
    price: 1479,
    color: '#F59E0B',
    gradient: 'from-amber-400 to-orange-600',
    amount: 3,
    crateId: 'legendary',
  },
]

export const products: Product[] = [
  ...privileges
    .filter((p) => p.price > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      category: 'privilege' as const,
      description: p.features.join(', '),
      color: p.color,
      gradient: p.gradient,
      popular: p.popular,
    })),
  ...crates.map((c) => ({
    id: c.id,
    name: c.name,
    price: c.price,
    category: 'crate' as const,
    description: c.description,
    color: c.color,
    gradient: c.gradient,
  })),
  ...keys.map((k) => ({
    id: k.id,
    name: k.name,
    price: k.price,
    category: 'key' as const,
    description: `Ключ для ${crates.find((c) => c.id === k.crateId)?.name || 'ящика'} x${k.amount}`,
    color: k.color,
    gradient: k.gradient,
  })),
]

export const mockUser: User = {
  nickname: 'Steve_Pro',
  avatar: 'https://mc-heads.net/avatar/Steve/128',
  privilege: 'ELITE',
  joinDate: '15.03.2024',
  playtime: '342 часа',
  purchases: [
    { name: 'ELITE привилегия', date: '20.05.2024', price: 499 },
    { name: 'Эпический ящик x3', date: '12.06.2024', price: 897 },
    { name: 'Легендарный ключ', date: '01.07.2024', price: 549 },
  ],
}

export const team: TeamMember[] = [
  { name: 'LimyOwner', role: 'Владелец', avatar: 'https://mc-heads.net/avatar/Notch/128' },
  { name: 'ModerMax', role: 'Главный модератор', avatar: 'https://mc-heads.net/avatar/jeb_/128' },
  {
    name: 'BuilderKing',
    role: 'Главный строитель',
    avatar: 'https://mc-heads.net/avatar/Dinnerbone/128',
  },
  { name: 'DevMaster', role: 'Разработчик', avatar: 'https://mc-heads.net/avatar/Grumm/128' },
]

export const faq: FAQ[] = [
  {
    question: 'Как купить привилегию?',
    answer:
      'Перейдите в раздел "Привилегии", выберите нужную, добавьте в корзину и оплатите. После оплаты привилегия будет активирована автоматически.',
  },
  {
    question: 'Как подключиться к серверу?',
    answer:
      'Запустите Minecraft Java Edition, перейдите в "Мультиплеер" и добавьте сервер play.limyworld.ru.',
  },
  {
    question: 'Что делать если потерял предметы?',
    answer:
      'Обратитесь в поддержку через Discord или Telegram. Мы поможем восстановить предметы при наличии доказательств.',
  },
  {
    question: 'Можно ли вернуть деньги?',
    answer:
      'Возврат возможен в течение 24 часов после покупки, если привилегия/предмет не были использованы.',
  },
  {
    question: 'Как открыть ящик?',
    answer:
      'Найдите ящики на спавне сервера. Подойдите к нужному ящику с ключом в руке и кликните правой кнопкой мыши.',
  },
  {
    question: 'Привилегии навсегда?',
    answer: 'Да! Все привилегии приобретаются навсегда и не имеют срока действия.',
  },
]

export const serverStats = {
  online: 847,
  maxOnline: 2341,
  totalPlayers: 125420,
  uptime: '99.8%',
}

export const serverRules = [
  {
    title: '1. Общие правила',
    rules: [
      'Запрещён мат и оскорбления',
      'Запрещена реклама сторонних ресурсов',
      'Запрещено выдавать себя за администрацию',
      'Уважайте других игроков',
    ],
  },
  {
    title: '2. Игровые правила',
    rules: [
      'Запрещено использование читов и модификаций',
      'Запрещён дюп предметов',
      'Запрещён гриферство на территории игроков',
      'Запрещены ловушки на спавне',
    ],
  },
  {
    title: '3. Правила чата',
    rules: [
      'Запрещён флуд и спам',
      'Запрещены ссылки без разрешения',
      'Запрещено попрошайничество',
      'Общение только на русском или английском',
    ],
  },
  {
    title: '4. Правила торговли',
    rules: [
      'Запрещён обман при торговле',
      'Запрещена продажа аккаунтов',
      'Запрещена продажа предметов за реальные деньги',
      'Все сделки через официальную систему',
    ],
  },
]
