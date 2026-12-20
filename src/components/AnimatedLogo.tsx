import { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { UGEM_BRAND } from '../utils/constants';

interface AnimatedLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  showHalo?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AnimatedLogoProps['size']>, string> = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-24 w-24',
  xl: 'h-32 w-32 sm:h-36 sm:w-36',
};

export function AnimatedLogo({
  size = 'md',
  animated = true,
  showHalo = true,
  className = '',
}: AnimatedLogoProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <motion.div
      initial={animated ? { opacity: 0, scale: 0.92 } : false}
      animate={animated ? { opacity: 1, scale: 1 } : undefined}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      whileHover={animated ? { scale: 1.04 } : undefined}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {showHalo && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1 rounded-full border border-dashed border-[#C9971C]/60 dark:border-[#E0B034]/50 ${
            animated ? 'ugem-logo-ring' : ''
          }`}
        />
      )}

      <div
        className={`relative h-full w-full overflow-hidden rounded-full bg-white p-1 border border-[#E2DDD0] dark:border-[#23382D] shadow-sm flex items-center justify-center ${
          animated ? 'ugem-logo-float' : ''
        }`}
      >
        {!imageError ? (
          <img
            src={UGEM_BRAND.officialLogoPath}
            alt={`شعار ${UGEM_BRAND.fullNameAr}`}
            referrerPolicy="no-referrer"
            onError={() => {
              console.error(
                `[U.G.E.M Logo] تعذر تحميل الشعار الرسمي من المسار: ${UGEM_BRAND.officialLogoPath}`
              );
              setImageError(true);
            }}
            className="h-full w-full rounded-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-[#0D4A2E] dark:text-[#28995F] p-2 text-center">
            <ShieldCheck className="h-6 w-6" />
            <span className="text-[10px] font-bold mt-0.5">U.G.E.M</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
