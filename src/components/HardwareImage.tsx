import { useState } from 'react';
import { Cpu } from 'lucide-react';

interface HardwareImageProps {
  src?: string;
  alt: string;
  label: string;
  className?: string;
  aspectClass?: string;
}

export function HardwareImage({
  src,
  alt,
  label,
  className = '',
  aspectClass = 'aspect-[16/9]',
}: HardwareImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200 dark:from-[#151E2C] dark:via-[#101722] dark:to-[#182233] text-slate-500 dark:text-slate-400 ${aspectClass} ${className}`}
      >
        <Cpu className="w-8 h-8 mb-2 opacity-60" strokeWidth={1.5} />
        <span className="text-xs font-medium tracking-wide">{label}</span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-900 ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
