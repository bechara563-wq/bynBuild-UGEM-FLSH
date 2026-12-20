import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { useMediaAssetCheck } from '../hooks/useMediaAssetCheck';

export function AssetNotice() {
  const { missingAssets, loading } = useMediaAssetCheck();
  const [expanded, setExpanded] = useState(false);

  if (loading || missingAssets.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className="rounded-xl border border-[#C9971C]/40 bg-[#FFFDF7] dark:bg-[#1A1A11] dark:border-[#E0B034]/35 px-4 py-3 text-sm text-[#4D3B09] dark:text-[#F4DE9A]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#C9971C] dark:text-[#E0B034]" />
          <p className="font-medium">
            تنبيه فحص الملفات: تعذر تحميل {missingAssets.length} من الصور الرسمية المعتمدة.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{expanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <ul className="mt-3 pt-3 border-t border-[#C9971C]/20 space-y-1.5 text-xs">
          {missingAssets.map((asset) => (
            <li key={asset.path} className="flex flex-wrap items-center justify-between gap-2">
              <span>{asset.label}</span>
              <span className="font-mono-num text-[#7A5E10] dark:text-[#E0B034]" dir="ltr">
                {asset.path}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
