import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { AnimatedLogo } from '../components/AnimatedLogo';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { UGEM_BRAND } from '../utils/constants';

interface PublicLayoutProps {
  children: React.ReactNode;
}

const PUBLIC_LINKS = [
  { to: '/', label: 'الرئيسية' },
  { to: '/guide', label: 'دليل الطالب' },
  { to: '/about', label: 'من نحن' },
  { to: '/student/login', label: 'دخول الطالب' },
  { to: '/student/register', label: 'إنشاء حساب طالب' },
  { to: '/admin/login', label: 'دخول الإدارة' },
];

export function PublicLayout({ children }: PublicLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F2] dark:bg-[#0B1310] text-[#142019] dark:text-[#ECF2EE] transition-colors">
      <header className="sticky top-0 z-30 border-b-2 border-[#C9971C] dark:border-[#E0B034]/50 bg-gradient-to-l from-[#FDE047] via-[#FACC15] to-[#EAB308] dark:from-[#2C2409] dark:via-[#221C09] dark:to-[#1B1606] backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D4A2E] rounded-lg"
          >
            <AnimatedLogo size="sm" animated showHalo={false} />
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[#0D4A2E] dark:text-[#FEF08A]">
              U.G.E.M FLSH – نظام إدارة المداومة
            </span>
          </Link>

          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#142019]/85 dark:text-[#FEF08A]/85"
          >
            {PUBLIC_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive
                      ? 'border-[#0D4A2E] dark:border-[#FACC15] text-[#0D4A2E] dark:text-white font-bold'
                      : 'border-transparent hover:text-[#0D4A2E] dark:hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="nav" showGuideLink={false} className="hidden lg:inline-flex" />
            <ThemeToggle compact />
            <Link
              to="/student/register"
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] dark:bg-[#1F7A4C] dark:hover:bg-[#258D58] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              تسجيل طالب جديد
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] px-4 py-3 space-y-1">
            {PUBLIC_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'bg-[#0D4A2E]/10 text-[#0D4A2E] dark:bg-[#28995F]/15 dark:text-[#ECF2EE]'
                      : 'text-[#526158] dark:text-[#98AB9F]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 border-t border-[#E2DDD0] dark:border-[#23382D]">
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t-2 border-[#C9971C] dark:border-[#E0B034]/50 bg-gradient-to-l from-[#FDE047] via-[#FACC15] to-[#EAB308] dark:from-[#2C2409] dark:via-[#221C09] dark:to-[#1B1606] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-medium text-[#142019] dark:text-[#FEF08A]">
          <div className="flex items-center gap-2.5">
            <AnimatedLogo size="sm" animated={false} showHalo={false} />
            <span className="font-semibold">
              الاتحاد العام للطلاب الموريتانيين · U.G.E.M FLSH – نظام إدارة المداومة
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/install" className="hover:text-[#0D4A2E] dark:hover:text-white transition-colors">
              كيفية تثبيت التطبيق؟
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/guide" className="hover:text-[#0D4A2E] dark:hover:text-white transition-colors">
              كيف أستخدم النظام؟
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/dashboard/admin" className="hover:text-[#0D4A2E] dark:hover:text-white transition-colors">
              معاينة لوحة الرئيس
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/dashboard/student" className="hover:text-[#0D4A2E] dark:hover:text-white transition-colors">
              معاينة لوحة الطالب
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
