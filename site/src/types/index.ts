export interface Privilege {
  id: string;
  name: string;
  price: number;
  color: string;
  gradient: string;
  icon: string;
  features: string[];
  popular?: boolean;
}

export interface CrateReward {
  name: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  chance: number;
}

export interface Crate {
  id: string;
  name: string;
  price: number;
  color: string;
  gradient: string;
  icon: string;
  description: string;
  rewards: CrateReward[];
}

export interface Key {
  id: string;
  name: string;
  price: number;
  color: string;
  gradient: string;
  amount: number;
  crateId: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  category: 'privilege' | 'crate' | 'key' | 'cosmetic' | 'misc';
  description: string;
  image?: string;
  color: string;
  gradient: string;
  popular?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
  nickname: string;
}

export interface User {
  nickname: string;
  avatar: string;
  privilege: string;
  joinDate: string;
  playtime: string;
  purchases: { name: string; date: string; price: number }[];
}

export interface TeamMember {
  name: string;
  role: string;
  avatar: string;
}

export interface FAQ {
  question: string;
  answer: string;
}
