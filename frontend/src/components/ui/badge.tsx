import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors',
  {
    variants: {
      variant: {
        default: 'border-cream/30 bg-cream text-cherry',
        secondary: 'border-cream/20 bg-chocolate text-cream',
        outline: 'border-cream/30 text-cream',
        success: 'border-emerald-400/30 bg-emerald-950/60 text-emerald-200',
        warning: 'border-amber-400/30 bg-amber-950/60 text-amber-200',
        destructive: 'border-red-400/30 bg-red-950/60 text-red-200',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
