import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getDiscountedPrice(price: number, discountPercent?: number): number {
  if (!discountPercent || discountPercent <= 0) return price;
  return Math.round(price * (1 - discountPercent / 100));
}

export function getColorImages(
  color?: { images?: string[] }
): string[] {
  return (color?.images ?? []).filter((url) => Boolean(url && url.trim()));
}

export function getPhotographedColors<T extends { images?: string[] }>(
  colors: T[]
): T[] {
  return colors.filter((c) => getColorImages(c).length > 0);
}
