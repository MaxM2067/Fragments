import React from 'react';
import { FLAG_ICONS, THREE_D_ICONS, getIconById } from '../constants';
import type { Category } from '../types';

type Label = Pick<Category, 'name' | 'icon'>;

export function categoryName({ name, icon }: Label): string {
  if (name.trim()) return name.trim();
  if (!icon) return 'Unnamed category';
  return FLAG_ICONS.find(item => item.id === icon)?.name
    || THREE_D_ICONS.find(item => item.id === icon)?.name
    || icon.replace(/-/g, ' ');
}

export function CategoryLabel({ category }: { category: Label }) {
  return <span className="inline-flex items-center justify-center gap-1 align-middle" title={categoryName(category)}>
    {category.icon && <span aria-hidden="true">{React.cloneElement(getIconById(category.icon), { size: 16 })}</span>}
    <span className={category.icon && !category.name.trim() ? 'sr-only' : undefined}>{categoryName(category)}</span>
  </span>;
}
