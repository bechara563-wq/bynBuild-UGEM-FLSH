import { motion, useReducedMotion } from 'motion/react';

interface AnimatedPointerProps {
  /** Target position in percentage relative to the stage (0-100) */
  xPercent: number;
  yPercent: number;
  clicking?: boolean;
  label?: string;
  variant?: 'cursor' | 'arrow';
}

export function AnimatedPointer({
  xPercent,
  yPercent,
  clicking = false,
  label,
  variant = 'cursor',
}: AnimatedPointerProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      aria-hidden="true"
      initial={false}
      animate={{
        left: `${xPercent}%`,
        top: `${yPercent}%`,
      }}
      transition={
        prefersReduced
          ? { duration: 0.15 }
          : { type: 'spring', stiffness: 170, damping: 22 }
      }
      className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
    >
      {/* Click Ripple Ring */}
      {clicking && (
        <motion.span
          key={`ripple-${xPercent}-${yPercent}`}
          initial={{ scale: 0.4, opacity: 0.9 }}
          animate={{ scale: 2.3, opacity: 0 }}
          transition={{ duration: 0.75, ease: 'easeOut', repeat: Infinity, repeatDelay: 0.6 }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-9 w-9 rounded-full border-2 border-[#EAB308] bg-[#FACC15]/25"
        />
      )}

      {variant === 'arrow' ? (
        <motion.div
          animate={prefersReduced ? undefined : { y: [0, -6, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
          className="flex flex-col items-center"
        >
          {label && (
            <span className="mb-1.5 whitespace-nowrap rounded-lg bg-[#0D4A2E] px-2.5 py-1 text-[11px] font-bold text-[#FEF08A] shadow-lg border border-[#EAB308]/70">
              {label}
            </span>
          )}
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none" className="drop-shadow-md">
            <circle cx="17" cy="17" r="15" fill="#FACC15" stroke="#0D4A2E" strokeWidth="2.5" />
            <path
              d="M17 10V23M17 23L12 18M17 23L22 18"
              stroke="#0D4A2E"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </motion.div>
      ) : (
        <motion.div
          animate={clicking && !prefersReduced ? { scale: [1, 0.86, 1] } : undefined}
          transition={{ duration: 0.45, repeat: clicking ? Infinity : 0, repeatDelay: 0.9 }}
          className="relative flex items-start gap-1.5"
        >
          <svg
            width="30"
            height="32"
            viewBox="0 0 28 30"
            fill="none"
            className="drop-shadow-[0_4px_10px_rgba(13,74,46,0.45)]"
          >
            <path
              d="M3 2L24 13.5L14.5 16.5L11.5 26L3 2Z"
              fill="#FACC15"
              stroke="#0D4A2E"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </svg>
          {label && (
            <span className="mt-4 whitespace-nowrap rounded-lg bg-[#0D4A2E] px-2 py-0.5 text-[10px] font-bold text-white shadow-md border border-[#EAB308]/60">
              {label}
            </span>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}
