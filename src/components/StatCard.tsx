import type { DashboardStatItem } from '../types';

interface StatCardProps {
  item: DashboardStatItem;
}

const TONE_ACCENT: Record<DashboardStatItem['tone'], string> = {
  green: 'text-[#0D4A2E] dark:text-[#34D399]',
  gold: 'text-[#A37408] dark:text-[#E0B034]',
  neutral: 'text-[#142019] dark:text-[#ECF2EE]',
  crimson: 'text-[#B91C1C] dark:text-[#F87171]',
};

export function StatCard({ item }: StatCardProps) {
  return (
    <div className="rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-4 sm:p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-[#526158] dark:text-[#98AB9F]">
          {item.label}
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className={`text-2xl sm:text-3xl font-bold font-mono-num ${TONE_ACCENT[item.tone]}`}>
          {item.value}
        </span>
      </div>

      <p className="text-xs text-[#6B7A70] dark:text-[#7E9286] border-t border-[#F0ECE2] dark:border-[#1B2D24] pt-2.5">
        {item.subtitle}
      </p>
    </div>
  );
}
