import { useEffect } from 'react';
import { X } from 'lucide-react';
import { StudentTutorialPlayer } from './StudentTutorialPlayer';
import { saveTutorialProgress } from './tutorialStorage';

interface StudentTutorialModalProps {
  open: boolean;
  onClose: () => void;
  onStartSystem?: () => void;
}

export function StudentTutorialModal({
  open,
  onClose,
  onStartSystem,
}: StudentTutorialModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        saveTutorialProgress({ skipped: true });
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleDismiss = () => {
    saveTutorialProgress({ skipped: true });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="دليل الطالب التفاعلي المتحرك"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="relative w-full max-w-4xl my-auto">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="إغلاق الدليل التفاعلي"
          className="absolute -top-2 -left-2 sm:top-3 sm:left-3 z-20 h-9 w-9 rounded-full bg-white dark:bg-[#111D17] border border-[#E2DDD0] dark:border-[#23382D] text-[#142019] dark:text-[#ECF2EE] shadow-md inline-flex items-center justify-center hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <StudentTutorialPlayer
          autoPlay
          compactHeader
          onSkip={handleDismiss}
          onStartSystem={() => {
            if (onStartSystem) {
              onStartSystem();
            } else {
              onClose();
            }
          }}
        />
      </div>
    </div>
  );
}
