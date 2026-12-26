import { useCategories } from './useCategories';

export const NO_SHELF = { manuel: false, categoryId: '', subcategoryId: '', typeId: '', level: '', grade: '', subject: '', edition: '' };

export function shelfOfProduct(p) {
  if (p.isManuel) return { ...NO_SHELF, manuel: true, level: p.manuelInfo?.level || '', grade: p.manuelInfo?.grade || '', subject: p.manuelInfo?.subject || '', edition: p.manuelInfo?.edition || '' };
  return { ...NO_SHELF, categoryId: p.categoryPath?.[0] || p.categoryId || p.famille || '', subcategoryId: p.categoryPath?.[1] || '', typeId: p.categoryPath?.[2] || '' };
}

export function useShelfText() {
  const { getCategoryName } = useCategories();
  return s => (s.manuel
    ? ['Manuel', s.grade || s.level, s.subject, s.edition].filter(Boolean).join(' · ')
    : [getCategoryName(s.categoryId), getCategoryName(s.subcategoryId), getCategoryName(s.typeId)].filter(Boolean).join(' › '));
}

