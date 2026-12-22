import { useState } from 'react';
import { cn } from '@/lib/utils';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackLabel?: string;
}

const FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="#300008"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#F5E8D0" fill-opacity="0.35" font-family="Striper, sans-serif" font-size="28" letter-spacing="10">NUVEE</text></svg>`
  );

export function SafeImage({
  src,
  alt,
  className,
  fallbackLabel,
  ...props
}: SafeImageProps) {
  const [errored, setErrored] = useState(false);

  return (
    <img
      src={errored || !src ? FALLBACK_SVG : src}
      alt={alt || fallbackLabel || 'NUVEE Footwear'}
      onError={() => setErrored(true)}
      className={cn('object-cover', className)}
      loading="lazy"
      decoding="async"
      {...props}
    />
  );
}
