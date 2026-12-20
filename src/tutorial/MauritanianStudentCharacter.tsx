import { motion, useReducedMotion } from 'motion/react';

export type CharacterPose = 'welcome' | 'pointing' | 'happy' | 'celebrating';

interface MauritanianStudentCharacterProps {
  pose?: CharacterPose;
  className?: string;
}

export function MauritanianStudentCharacter({
  pose = 'welcome',
  className = '',
}: MauritanianStudentCharacterProps) {
  const prefersReduced = useReducedMotion();

  const armRotate =
    pose === 'welcome'
      ? [0, -18, 6, -16, 0]
      : pose === 'celebrating'
      ? [-26, -38, -24]
      : pose === 'pointing'
      ? [-10, -16, -10]
      : [0, -5, 0];

  return (
    <motion.div
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.94 }}
      animate={
        prefersReduced
          ? { opacity: 1 }
          : {
              opacity: 1,
              y: [0, -4, 0],
              scale: 1,
            }
      }
      transition={{
        opacity: { duration: 0.45 },
        scale: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
        y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
      }}
      className={`select-none ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 220 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-[0_14px_24px_rgba(13,74,46,0.18)]"
      >
        {/* Ground shadow */}
        <ellipse cx="110" cy="246" rx="58" ry="8" fill="#0D4A2E" fillOpacity="0.16" />

        {/* Mauritanian tricolor aura ring */}
        <circle
          cx="110"
          cy="118"
          r="84"
          fill="url(#ugemStudentBg)"
          stroke="#EAB308"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="6 6"
        />

        {/* Back backpack straps */}
        <rect x="64" y="136" width="92" height="78" rx="22" fill="#0A3822" />

        {/* Traditional/Modern Academic Robe / Shirt in U.G.E.M Green & Gold Trim */}
        <path
          d="M58 228C58 184 78 156 110 156C142 156 162 184 162 228H58Z"
          fill="#0D4A2E"
        />
        {/* Crisp white collar & U.G.E.M gold sash */}
        <path d="M90 156L110 182L130 156H90Z" fill="#FFFFFF" />
        <path d="M98 158L110 175L122 158" stroke="#EAB308" strokeWidth="3.5" strokeLinecap="round" />

        {/* U.G.E.M Sash ribbon with subtle crimson/gold/green accent */}
        <path d="M74 166L138 228H121L66 177L74 166Z" fill="#EAB308" />
        <path d="M71 171L130 228H125L68 174L71 171Z" fill="#DC2626" fillOpacity="0.85" />

        {/* Badge on chest */}
        <circle cx="137" cy="189" r="9" fill="#FFFFFF" stroke="#EAB308" strokeWidth="2" />
        <path d="M137 184.5L138.6 187.8L142.2 188.3L139.6 190.8L140.2 194.4L137 192.7L133.8 194.4L134.4 190.8L131.8 188.3L135.4 187.8L137 184.5Z" fill="#0D4A2E" />

        {/* Left Arm holding tablet/notebook */}
        <g>
          <path
            d="M66 172C52 180 49 196 60 205L78 195"
            stroke="#0D4A2E"
            strokeWidth="16"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="38"
            y="182"
            width="36"
            height="44"
            rx="6"
            transform="rotate(-10 38 182)"
            fill="#142019"
            stroke="#EAB308"
            strokeWidth="2.5"
          />
          <rect
            x="43"
            y="189"
            width="25"
            height="28"
            rx="3"
            transform="rotate(-10 43 189)"
            fill="#F2FBF6"
          />
          <path d="M48 196H63M49 203H61M50 210H58" stroke="#0D4A2E" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Right Animated Waving / Pointing Arm */}
        <motion.g
          style={{ transformOrigin: '152px 172px' }}
          animate={prefersReduced ? undefined : { rotate: armRotate }}
          transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path
            d="M153 172C168 164 179 148 182 132"
            stroke="#0D4A2E"
            strokeWidth="15"
            strokeLinecap="round"
          />
          <circle cx="183" cy="127" r="9.5" fill="#B97C52" />
          {/* Cuff */}
          <circle cx="177" cy="141" r="7.5" fill="#FFFFFF" stroke="#EAB308" strokeWidth="1.5" />
        </motion.g>

        {/* Neck */}
        <rect x="99" y="138" width="22" height="22" rx="9" fill="#B97C52" />

        {/* Ears */}
        <circle cx="71" cy="105" r="8" fill="#A96C44" />
        <circle cx="149" cy="105" r="8" fill="#A96C44" />

        {/* Head */}
        <rect x="73" y="62" width="74" height="84" rx="36" fill="#C4865B" />

        {/* Natural Hair + Academic Cap/Kufi Accent */}
        <path
          d="M73 95C73 68 90 54 110 54C130 54 147 68 147 95C138 82 126 78 110 78C94 78 82 82 73 95Z"
          fill="#1B1B1B"
        />
        {/* Mauritanian inspired embroidered green/gold student cap */}
        <path
          d="M77 77C77 56 91 44 110 44C129 44 143 56 143 77H77Z"
          fill="#0D4A2E"
        />
        <rect x="75" y="72" width="70" height="7" rx="3.5" fill="#EAB308" />
        <path
          d="M96 58C101 54 119 54 124 58"
          stroke="#FACC15"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Eyebrows */}
        <path d="M88 94C91 91.5 96 91.5 99 94" stroke="#1B1B1B" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M121 94C124 91.5 129 91.5 132 94" stroke="#1B1B1B" strokeWidth="2.5" strokeLinecap="round" />

        {/* Blinking Eyes */}
        <motion.g
          style={{ transformOrigin: '110px 104px' }}
          animate={prefersReduced ? undefined : { scaleY: [1, 1, 0.1, 1, 1] }}
          transition={{ duration: 4.2, times: [0, 0.9, 0.94, 0.98, 1], repeat: Infinity }}
        >
          <circle cx="94" cy="104" r="5" fill="#142019" />
          <circle cx="95.5" cy="102.2" r="1.6" fill="#FFFFFF" />
          <circle cx="126" cy="104" r="5" fill="#142019" />
          <circle cx="127.5" cy="102.2" r="1.6" fill="#FFFFFF" />
        </motion.g>

        {/* Warm smile */}
        <path
          d={
            pose === 'celebrating' || pose === 'happy'
              ? 'M97 121C103 130 117 130 123 121Z'
              : 'M98 122C104 128 116 128 122 122'
          }
          fill={pose === 'celebrating' || pose === 'happy' ? '#FFFFFF' : 'none'}
          stroke="#4A2717"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Subtle cheeks */}
        <circle cx="84" cy="115" r="4.5" fill="#DC2626" fillOpacity="0.18" />
        <circle cx="136" cy="115" r="4.5" fill="#DC2626" fillOpacity="0.18" />

        {/* Celebration sparkles when celebrating */}
        {pose === 'celebrating' && (
          <g>
            <motion.circle
              cx="40"
              cy="64"
              r="4"
              fill="#FACC15"
              animate={prefersReduced ? undefined : { scale: [0.7, 1.3, 0.7], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            />
            <motion.circle
              cx="184"
              cy="68"
              r="3.5"
              fill="#15803D"
              animate={prefersReduced ? undefined : { scale: [1.2, 0.7, 1.2], opacity: [1, 0.5, 1] }}
              transition={{ duration: 1.8, repeat: Infinity }}
            />
            <motion.path
              d="M178 46L180 51L185 53L180 55L178 60L176 55L171 53L176 51L178 46Z"
              fill="#EAB308"
              animate={prefersReduced ? undefined : { rotate: [0, 20, 0] }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          </g>
        )}

        <defs>
          <radialGradient
            id="ugemStudentBg"
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(110 118) rotate(90) scale(84)"
          >
            <stop stopColor="#FACC15" stopOpacity="0.22" />
            <stop offset="0.7" stopColor="#0D4A2E" stopOpacity="0.08" />
            <stop offset="1" stopColor="#0D4A2E" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>
    </motion.div>
  );
}
