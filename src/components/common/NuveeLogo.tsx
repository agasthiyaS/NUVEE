import { cn } from '@/lib/utils';

interface NuveeLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'cream' | 'cherry';
}

const sizeClasses: Record<NonNullable<NuveeLogoProps['size']>, string> = {
  sm: 'text-lg tracking-[0.28em]',
  md: 'text-2xl tracking-[0.32em]',
  lg: 'text-3xl md:text-4xl tracking-[0.34em]',
  xl: 'text-5xl md:text-6xl tracking-[0.36em]',
};

const barDimensions: Record<NonNullable<NuveeLogoProps['size']>, string> = {
  sm: 'w-2.5 h-[1.5px] -top-[2px]',
  md: 'w-3 h-[1.5px] -top-[3px]',
  lg: 'w-4 h-[2px] -top-[4px]',
  xl: 'w-6 h-[2.5px] -top-[6px]',
};

/**
 * Official NUVEE wordmark: high-contrast Noire-inspired serif uppercase lettering
 * with generous tracking and a distinctive horizontal macron bar above the final E.
 */
export function NuveeLogo({
  className,
  size = 'md',
  variant = 'cream',
}: NuveeLogoProps) {
  const colorClass = variant === 'cream' ? 'text-cream' : 'text-cherry';
  const barColorClass = variant === 'cream' ? 'bg-cream' : 'bg-cherry';

  return (
    <span
      className={cn(
        'inline-flex items-baseline font-display font-normal uppercase select-none leading-none',
        sizeClasses[size],
        colorClass,
        className
      )}
      aria-label="NUVEE"
    >
      <span>NUVE</span>
      <span className="relative inline-block tracking-normal">
        E
        <span
          aria-hidden="true"
          className={cn(
            'absolute left-[46%] -translate-x-1/2 block',
            barDimensions[size],
            barColorClass
          )}
        />
      </span>
    </span>
  );
}
