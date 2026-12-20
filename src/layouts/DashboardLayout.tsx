import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  DatabaseBackup,
  FileText,
  History,
  Home,
  IdCard,
  Info,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  PlayCircle,
  Search,
  Settings,
  Shield,
  Smartphone,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../contexts/AuthContext';
import { adminAuthFetch } from '../lib/firebase';
import { UGEM_BRAND } from '../utils/constants';

interface DashboardLayoutProps {
  role: 'admin' | 'student';
  pageTitle: string;
  children: React.ReactNode;
}

interface SidebarNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  superAdminOnly?: boolean;
  requiredPerm?: string;
  requiredAnyPerms?: string[];
}

interface HeaderNotification {
  id: number;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

const ADMIN_NAV_ITEMS: SidebarNavItem[] = [
  { to: '/dashboard/admin', label: 'لوحة تحكم الرئيس', icon: LayoutDashboard },
  { to: '/admin/students', label: 'إدارة الطلبة', icon: Users, requiredPerm: 'manage_students' },
  { to: '/admin/duties', label: 'إدارة المداومات', icon: ClipboardCheck },
  { to: '/admin/calendar', label: 'التقويم التفاعلي', icon: Calendar },
  {
    to: '/admin/attendance',
    label: 'الحضور والغياب',
    icon: UserCheck,
    requiredAnyPerms: ['record_attendance', 'record_absence'],
  },
  { to: '/admin/excuses', label: 'طلبات الأعذار', icon: FileText, requiredPerm: 'review_excuses' },
  {
    to: '/admin/swaps',
    label: 'طلبات التبديل',
    icon: ArrowLeftRight,
    requiredPerm: 'review_swaps',
  },
  { to: '/admin/notifications', label: 'مركز الإشعارات', icon: Bell },
  {
    to: '/admin/announcements',
    label: 'الإعلانات العامة',
    icon: Megaphone,
    requiredPerm: 'publish_announcements',
  },
  {
    to: '/admin/messages',
    label: 'الرسائل الداخلية',
    icon: Mail,
    requiredPerm: 'manage_messages',
  },
  {
    to: '/admin/reports',
    label: 'التقارير والإحصائيات',
    icon: BarChart3,
    requiredPerm: 'view_reports',
  },
  { to: '/admin/search', label: 'البحث المتقدم', icon: Search },
  {
    to: '/admin/audit-logs',
    label: 'سجل النشاطات',
    icon: History,
    requiredPerm: 'view_reports',
  },
  { to: '/admin/admins', label: 'المسؤولون والصلاحيات', icon: Shield, superAdminOnly: true },
  { to: '/admin/security', label: 'إعدادات الأمان', icon: KeyRound, superAdminOnly: true },
  { to: '/admin/backup', label: 'النسخ الاحتياطي', icon: DatabaseBackup, superAdminOnly: true },
  { to: '/admin/settings', label: 'إعدادات النظام', icon: Settings, superAdminOnly: true },
  { to: '/about', label: 'من نحن', icon: Info },
];

const STUDENT_NAV_ITEMS: SidebarNavItem[] = [
  { to: '/dashboard/student', label: 'لوحة تحكم الطالب', icon: LayoutDashboard },
  { to: '/student/card', label: 'بطاقة الطالب الرقمية', icon: IdCard },
  { to: '/student/calendar', label: 'التقويم التفاعلي', icon: Calendar },
  { to: '/student/excuses', label: 'تقديم اعتذار', icon: FileText },
  { to: '/student/swaps', label: 'تبديل المداومة', icon: ArrowLeftRight },
  { to: '/student/announcements', label: 'الإعلانات', icon: Megaphone },
  { to: '/student/messages', label: 'الرسائل الداخلية', icon: Mail },
  { to: '/student/notifications', label: 'مركز الإشعارات', icon: Bell },
  { to: '/student/guide', label: 'دليل الطالب', icon: PlayCircle },
  { to: '/install', label: 'تثبيت التطبيق', icon: Smartphone },
  { to: '/about', label: 'من نحن', icon: Info },
];

export function DashboardLayout({ role, pageTitle, children }: DashboardLayoutProps) {
  const navigate = useNavigate();
  const { adminProfile, studentProfile, studentToken, studentFetch, signOutAdmin, signOutStudent } =
    useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState<HeaderNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadHeaderNotifications = useCallback(async () => {
    try {
      if (role === 'admin' && adminProfile) {
        const res = await adminAuthFetch('/api/admin/notifications');
        if (res.ok) {
          const json = await res.json();
          setRecentNotifications((json.notifications || []).slice(0, 5));
          setUnreadCount(Number(json.unreadCount || 0));
        }
      } else if (role === 'student' && studentToken) {
        const res = await studentFetch('/api/student/notifications');
        if (res.ok) {
          const json = await res.json();
          setRecentNotifications((json.notifications || []).slice(0, 5));
          setUnreadCount(Number(json.unreadCount || 0));
        }
      }
    } catch {
      // Keep header clean if background notification fetch fails
    }
  }, [role, adminProfile, studentToken, studentFetch]);

  useEffect(() => {
    void loadHeaderNotifications();
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void loadHeaderNotifications();
    }, 15000);
    const onFocus = () => {
      void loadHeaderNotifications();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadHeaderNotifications]);

  const handleMarkHeaderNotificationRead = async (id: number) => {
    try {
      const res =
        role === 'admin'
          ? await adminAuthFetch(`/api/admin/notifications/${id}/read`, { method: 'PATCH' })
          : await studentFetch(`/api/student/notifications/${id}/read`, { method: 'PATCH' });
      if (res.ok) {
        setRecentNotifications((prev) =>
          prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      // ignore
    }
  };

  const visibleAdminItems = ADMIN_NAV_ITEMS.filter((item) => {
    if (!adminProfile) return false;
    if (adminProfile.isSuperAdmin) return true;
    if (item.superAdminOnly) return false;
    if (item.requiredPerm && !adminProfile.permissions.includes(item.requiredPerm)) {
      return false;
    }
    if (
      item.requiredAnyPerms &&
      !item.requiredAnyPerms.some((perm) => adminProfile.permissions.includes(perm))
    ) {
      return false;
    }
    return true;
  });

  const navItems = role === 'admin' ? visibleAdminItems : STUDENT_NAV_ITEMS;
  const displayName =
    role === 'admin'
      ? adminProfile?.fullName || 'الإدارة'
      : studentProfile?.fullName || 'الطالب';
  const displaySub =
    role === 'admin'
      ? adminProfile?.email || ''
      : studentProfile?.universityId
      ? `الرقم الجامعي: ${studentProfile.universityId}`
      : '';
  const notificationsPagePath =
    role === 'admin' ? '/admin/notifications' : '/student/notifications';

  const handleSignOut = async () => {
    if (role === 'admin') {
      await signOutAdmin();
      navigate('/admin/login');
    } else {
      signOutStudent();
      navigate('/student/login');
    }
  };

  const renderNavContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2DDD0] dark:border-[#23382D]">
        <Link to="/" className="flex items-center gap-3 overflow-hidden">
          <AnimatedLogo size="sm" animated showHalo={false} />
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-[#0D4A2E] dark:text-[#ECF2EE] truncate">
                {UGEM_BRAND.shortName}
              </p>
              <p className="text-[11px] text-[#526158] dark:text-[#98AB9F] truncate">
                إدارة المداومة
              </p>
            </div>
          )}
        </Link>

        {!isMobile ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            className="hidden lg:inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] text-[#526158] dark:text-[#98AB9F] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="إغلاق القائمة"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="قائمة لوحة التحكم">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={!item.to.includes('#')}
              onClick={() => {
                if (isMobile) setMobileOpen(false);
              }}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                  isActive && !item.to.includes('#')
                    ? 'bg-[#0D4A2E] text-white dark:bg-[#1F7A4C]'
                    : 'text-[#526158] dark:text-[#98AB9F] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] hover:text-[#142019] dark:hover:text-white'
                }`
              }
              title={sidebarCollapsed && !isMobile ? item.label : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!sidebarCollapsed || isMobile) && (
                <span className="truncate font-medium">{item.label}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E2DDD0] dark:border-[#23382D] space-y-1">
        <Link
          to="/"
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#526158] dark:text-[#98AB9F] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] transition-colors"
        >
          <Home className="h-4 w-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>الصفحة الرئيسية</span>}
        </Link>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!sidebarCollapsed || isMobile) && <span>تسجيل الخروج</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF8F2] dark:bg-[#0B1310] text-[#142019] dark:text-[#ECF2EE]">
      <aside
        className={`hidden lg:block shrink-0 border-l border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] transition-all duration-200 print:hidden ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] h-full bg-white dark:bg-[#111D17] border-l border-[#E2DDD0] dark:border-[#23382D]">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 border-b border-[#E2DDD0] dark:border-[#23382D] bg-white/95 dark:bg-[#111D17]/95 backdrop-blur-sm flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="فتح القائمة الجانبية"
              className="lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#526158] dark:text-[#98AB9F]">
                <span>{UGEM_BRAND.shortName}</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{pageTitle}</span>
              </div>
              <h1 className="font-display font-bold text-base sm:text-lg truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <ThemeToggle compact />

            <button
              type="button"
              onClick={() => {
                setNotificationsOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label="مركز الإشعارات"
              className="relative inline-flex items-center justify-center h-10 w-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold font-mono-num flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotificationsOpen(false);
              }}
              className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] text-xs font-medium cursor-pointer"
            >
              <span className="h-6 w-6 rounded-full bg-[#0D4A2E] text-white inline-flex items-center justify-center font-bold text-[11px]">
                {displayName.slice(0, 1)}
              </span>
              <span className="hidden sm:inline max-w-[140px] truncate">{displayName}</span>
            </button>

            {notificationsOpen && (
              <div className="absolute left-0 top-12 w-80 max-w-[90vw] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] shadow-lg p-4 z-30 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
                  <span className="text-sm font-bold">الإشعارات</span>
                  <span className="text-xs font-mono-num text-[#526158] dark:text-[#98AB9F]">
                    {unreadCount} غير مقروء
                  </span>
                </div>
                {recentNotifications.length === 0 ? (
                  <p className="text-xs text-[#526158] dark:text-[#98AB9F] py-3 text-center">
                    لا توجد إشعارات حالياً.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-64 overflow-y-auto">
                    {recentNotifications.map((n) => (
                      <li
                        key={n.id}
                        className={`p-2 rounded-lg text-xs border ${
                          n.isRead
                            ? 'border-[#F0ECE2] dark:border-[#1B2D24]'
                            : 'border-[#0D4A2E]/30 bg-[#F2FBF6] dark:bg-[#12241B]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold">{n.title}</p>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => handleMarkHeaderNotificationRead(n.id)}
                              className="text-[10px] font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline shrink-0 cursor-pointer"
                            >
                              مقروء
                            </button>
                          )}
                        </div>
                        <p className="text-[#526158] dark:text-[#98AB9F] mt-0.5 line-clamp-2">
                          {n.body}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="pt-2 border-t border-[#F0ECE2] dark:border-[#1B2D24] text-center">
                  <Link
                    to={notificationsPagePath}
                    onClick={() => setNotificationsOpen(false)}
                    className="text-xs font-semibold text-[#0D4A2E] dark:text-[#34D399] hover:underline"
                  >
                    عرض جميع الإشعارات
                  </Link>
                </div>
              </div>
            )}

            {profileOpen && (
              <div className="absolute left-0 top-12 w-64 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] shadow-lg p-4 z-30 space-y-3">
                <div>
                  <p className="text-sm font-bold">{displayName}</p>
                  <p className="text-xs text-[#526158] dark:text-[#98AB9F] mt-0.5 break-all">
                    {displaySub}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#F0ECE2] dark:border-[#1B2D24]">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full text-right py-1.5 px-2 rounded-md text-xs font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] cursor-pointer"
                  >
                    تسجيل الخروج
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
