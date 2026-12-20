import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
}

export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
      className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] text-[#142019] dark:text-[#ECF2EE] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4 text-[#E0B034]" />
          {!compact && <span>الوضع النهاري</span>}
        </>
      ) : (
        <>
          <Moon className="h-4 w-4 text-[#0D4A2E]" />
          {!compact && <span>الوضع الليلي</span>}
        </>
      )}
    </button>
  );
}
