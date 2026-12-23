import { cn } from '@/lib/utils';

interface FootwearPlaceholderProps {
  category: string;
  productName?: string;
  colorName?: string;
  colorHex?: string;
  compact?: boolean;
  className?: string;
}

function CategorySilhouette({ category }: { category: string }) {
  const cat = category.toLowerCase();

  if (cat.includes('heel')) {
    return (
      <svg
        viewBox="0 0 120 80"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-20 w-28 text-cream/40"
        aria-hidden="true"
      >
        <path d="M16 24L30 58H36L32 34L66 56C76 62 94 62 106 58C108 57 108 54 104 52L74 42C60 37 46 28 34 18C28 14 18 17 16 24Z" />
        <path d="M18 58H106" strokeOpacity="0.35" />
      </svg>
    );
  }

  if (cat.includes('sandal')) {
    return (
      <svg
        viewBox="0 0 120 80"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-20 w-28 text-cream/40"
        aria-hidden="true"
      >
        <path d="M18 54C18 58 22 60 28 60H96C102 60 106 57 106 53C106 50 102 48 96 48H26C21 48 18 50 18 54Z" />
        <path d="M32 48C34 36 44 30 52 34C58 37 62 43 64 48" />
        <path d="M62 48C66 36 76 32 84 36C90 39 92 44 93 48" />
      </svg>
    );
  }

  if (cat.includes('formal') || cat.includes('school')) {
    return (
      <svg
        viewBox="0 0 120 80"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-20 w-28 text-cream/40"
        aria-hidden="true"
      >
        <path d="M16 56H42V60H16V56ZM42 56L54 58H100C106 58 108 54 106 50C103 45 92 43 78 40L58 28C54 25 48 26 44 30L36 36C30 39 22 36 18 33L16 56Z" />
        <path d="M58 30L66 38M63 33L71 40" strokeOpacity="0.55" />
      </svg>
    );
  }

  if (cat.includes('flat') || cat.includes('casual')) {
    return (
      <svg
        viewBox="0 0 120 80"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-20 w-28 text-cream/40"
        aria-hidden="true"
      >
        <path d="M16 54C16 58 20 60 26 60H96C104 60 108 56 106 51C104 46 94 44 82 43C68 42 56 44 44 44C34 44 26 39 22 35C18 39 16 47 16 54Z" />
        <path d="M40 44C48 39 62 39 74 43" strokeOpacity="0.55" />
      </svg>
    );
  }

  // Sneakers & Running Shoes
  return (
    <svg
      viewBox="0 0 120 80"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-20 w-28 text-cream/40"
      aria-hidden="true"
    >
      <path d="M14 54C14 58 18 60 24 60H98C104 60 108 56 108 51C108 46 101 43 92 41L70 35C62 33 56 28 50 20L45 15C42 12 37 13 35 17L30 27C27 32 22 34 18 31L14 54Z" />
      <path d="M16 53H106" strokeOpacity="0.45" />
      <path d="M56 27L64 31M61 31L69 35" strokeOpacity="0.55" />
    </svg>
  );
}

/**
 * Clean neutral footwear placeholder shown when a specific colour variant
 * does not yet have a verified matching photograph.
 */
export function FootwearPlaceholder({
  category,
  productName,
  colorName,
  colorHex,
  compact = false,
  className,
}: FootwearPlaceholderProps) {
  return (
    <div
      className={cn(
        'flex h-full w-full flex-col items-center justify-center border border-cream/15 bg-cherry-900/70 px-6 text-center',
        className
      )}
    >
      <CategorySilhouette category={category} />

      {colorName && (
        <div className="mt-4 inline-flex items-center gap-2 border border-cream/20 bg-chocolate/70 px-3 py-1">
          {colorHex && (
            <span
              className="h-2.5 w-2.5 rounded-full border border-cream/40"
              style={{ backgroundColor: colorHex }}
            />
          )}
          <span className="font-sans text-[10px] uppercase tracking-[0.2em] text-cream/85">
            {colorName}
          </span>
        </div>
      )}

      <p
        className={cn(
          'mt-3 font-display uppercase tracking-[0.2em] text-cream/65',
          compact ? 'text-xs' : 'text-sm'
        )}
      >
        {category}
      </p>

      {!compact && (
        <p className="mt-1.5 max-w-[260px] text-xs text-cream/50">
          Studio photography for {productName ?? 'this model'} in{' '}
          {colorName ?? 'the selected colour'} is awaiting upload.
        </p>
      )}
    </div>
  );
}
