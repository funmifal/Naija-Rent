import { PropertyType } from '../types';

export interface CategoryItem {
  id: string;
  label: string;
  type: PropertyType | 'all';
  icon: string;
}

export const propertyCategories: CategoryItem[] = [
  { id: 'cat-all', label: 'All Homes', type: 'all', icon: 'home' },
  { id: 'cat-apt', label: 'Apartments', type: 'apartment', icon: 'building' },
  { id: 'cat-dup', label: 'Duplexes', type: 'duplex', icon: 'home' },
  { id: 'cat-ter', label: 'Terraces', type: 'terrace', icon: 'home' },
  { id: 'cat-hse', label: 'Houses', type: 'house', icon: 'building' },
  { id: 'cat-stu', label: 'Studios', type: 'studio', icon: 'zap' },
  { id: 'cat-pen', label: 'Penthouses', type: 'penthouse', icon: 'sparkles' },
];
