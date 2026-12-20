import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { InteractiveCalendar, type CalendarDutyEvent } from '../components/InteractiveCalendar';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { adminAuthFetch } from '../lib/firebase';

export function DutyCalendarPage({ mode }: { mode: 'admin' | 'student' }) {
  const navigate = useNavigate();
  const { adminProfile, adminLoading, studentToken, studentProfile, studentFetch } = useAuth();
  const [events, setEvents] = useState<CalendarDutyEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (mode === 'admin') {
      if (!adminLoading && !adminProfile) {
        navigate('/admin/login', { replace: true });
      }
    } else if (!studentToken) {
      navigate('/student/login', { replace: true });
    }
  }, [mode, adminLoading, adminProfile, studentToken, navigate]);

  useEffect(() => {
    let active = true;
    async function loadEvents() {
      try {
        setLoading(true);
        if (mode === 'admin' && adminProfile) {
          const res = await adminAuthFetch('/api/admin/calendar');
          const json = await res.json();
          if (active && res.ok) setEvents(json.events || []);
        } else if (mode === 'student' && studentToken) {
          const res = await studentFetch('/api/student/me');
          const json = await res.json();
          if (active && res.ok) {
            const mapped: CalendarDutyEvent[] = (json.assignments || []).map(
              (a: {
                dutyId: number;
                title: string;
                dutyDate: string;
                weekdayAr: string;
                startTime: string;
                endTime: string;
                status: string;
                confirmationStatus: string | null;
                attendanceStatus: string | null;
              }) => ({
                dutyId: a.dutyId,
                title: a.title,
                dutyDate: a.dutyDate,
                weekdayAr: a.weekdayAr,
                startTime: a.startTime,
                endTime: a.endTime,
                dutyStatus: a.status,
                studentId: studentProfile?.id,
                studentName: studentProfile?.fullName,
                confirmationStatus: a.confirmationStatus,
                attendanceStatus: a.attendanceStatus,
              })
            );
            setEvents(mapped);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadEvents();
    return () => {
      active = false;
    };
  }, [mode, adminProfile, studentToken, studentProfile, studentFetch]);

  if ((mode === 'admin' && (adminLoading || !adminProfile)) || (mode === 'student' && !studentToken)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F2] dark:bg-[#0B1310]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0D4A2E]" />
      </div>
    );
  }

  return (
    <DashboardLayout role={mode} pageTitle="التقويم التفاعلي للمداومات">
      <InteractiveCalendar events={events} loading={loading} />
    </DashboardLayout>
  );
}
