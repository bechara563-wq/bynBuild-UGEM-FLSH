import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  IdCard,
  Loader2,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { FIXED_STUDENT_FACULTY, UGEM_BRAND } from '../utils/constants';

interface StudentCardPayload {
  fullName: string;
  universityId: string;
  faculty: string;
  major: string;
  academicLevel: string;
  isActive: boolean;
  registeredAt: string;
  verificationToken: string;
  issuedAt: string;
  isRevoked: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة'));
    img.src = src;
  });
}

export function StudentCardPage() {
  const navigate = useNavigate();
  const { studentToken, studentProfile, studentFetch, signOutStudent } = useAuth();

  const [card, setCard] = useState<StudentCardPayload | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCard = useCallback(async () => {
    if (!studentToken) return;
    try {
      setLoading(true);
      const res = await studentFetch('/api/student/card');
      if (res.status === 401) {
        signOutStudent();
        navigate('/student/login', { replace: true });
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'تعذر تحميل بطاقة الطالب.');
        return;
      }
      const cardData: StudentCardPayload = json.card;
      setCard(cardData);

      // QR contains unguessable verification URL only — never the phone number
      const verifyUrl = `${window.location.origin}/verify-card/${cardData.verificationToken}`;
      const qr = await QRCode.toDataURL(verifyUrl, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0D4A2E',
          light: '#FFFFFF',
        },
      });
      setQrDataUrl(qr);
    } catch {
      setError('تعذر إنشاء رمز الاستجابة السريعة للبطاقة.');
    } finally {
      setLoading(false);
    }
  }, [studentToken, studentFetch, signOutStudent, navigate]);

  useEffect(() => {
    if (!studentToken) {
      navigate('/student/login', { replace: true });
      return;
    }
    void loadCard();
  }, [studentToken, navigate, loadCard]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!card) return;
    setDownloadingPdf(true);
    setError(null);
    try {
      const res = await studentFetch('/api/student/card/pdf');
      if (res.status === 401) {
        signOutStudent();
        navigate('/student/login', { replace: true });
        return;
      }
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || 'تعذر تصدير البطاقة بصيغة PDF حالياً.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ugem-student-card-${card.universityId}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError('تعذر الاتصال بالخادم لتصدير البطاقة PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!card || !qrDataUrl) return;
    setDownloading(true);
    setError(null);

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const width = 1040;
      const height = 620;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Card background
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, width, height);

      // Outer golden-yellow border + inner green hairline
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, width - 24, height - 24);
      ctx.strokeStyle = '#0D4A2E';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(20, 20, width - 40, height - 40);

      // Official UGEM dark green top banner
      const headerGrad = ctx.createLinearGradient(20, 20, width - 20, 156);
      headerGrad.addColorStop(0, '#0D4A2E');
      headerGrad.addColorStop(0.65, '#15803D');
      headerGrad.addColorStop(1, '#0D4A2E');
      ctx.fillStyle = headerGrad;
      ctx.fillRect(21, 21, width - 42, 134);

      // Tricolor UGEM logo ribbon under header (Yellow-Gold + Red + Green)
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(21, 155, width - 42, 7);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(width - 280, 155, 259, 7);

      // Official UGEM logo on right side (RTL)
      let loadedLogo: HTMLImageElement | null = null;
      try {
        loadedLogo = await loadImage(UGEM_BRAND.officialLogoPath);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(width - 96, 88, 48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.drawImage(loadedLogo, width - 138, 46, 84, 84);
      } catch {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(width - 96, 88, 46, 0, Math.PI * 2);
        ctx.fill();
      }

      // Header Arabic RTL text
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px Cairo, sans-serif';
      ctx.fillText(UGEM_BRAND.fullNameAr, width - 164, 76);

      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 20px Cairo, sans-serif';
      ctx.fillText('بطاقة الطالب الرقمية المعتمدة', width - 164, 118);

      // U.G.E.M Crimson highlight in left side of header
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(46, 56, 136, 48);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 56, 136, 48);
      ctx.fillStyle = '#DC2626';
      ctx.textAlign = 'center';
      ctx.font = 'bold 24px Cairo, sans-serif';
      ctx.fillText('U.G.E.M', 114, 88);

      // Subtle watermark of official UGEM logo behind student info
      if (loadedLogo) {
        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.drawImage(loadedLogo, width - 480, 215, 250, 250);
        ctx.restore();
      }

      // QR code on left side (inside gold-bordered white box)
      const qrBoxX = 52;
      const qrBoxY = 200;
      const qrBoxSize = 250;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

      const qrImg = await loadImage(qrDataUrl);
      ctx.drawImage(qrImg, qrBoxX + 14, qrBoxY + 14, qrBoxSize - 28, qrBoxSize - 28);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#0D4A2E';
      ctx.font = '700 15px Cairo, sans-serif';
      ctx.fillText('امسح الرمز للتحقق الفوري', qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 30);

      // Student details panel on right side (RTL)
      const textX = width - 52;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#854D0E';
      ctx.font = '700 15px Cairo, sans-serif';
      ctx.fillText('البيانات الأكاديمية للطالب', textX, 206);

      ctx.fillStyle = '#0D4A2E';
      ctx.font = 'bold 34px Cairo, sans-serif';
      ctx.fillText(card.fullName, textX, 246);

      // Thin golden divider under student name
      ctx.fillStyle = '#EAB308';
      ctx.fillRect(width - 670, 264, 618, 2);

      const details = [
        { label: 'الرقم الجامعي', value: card.universityId },
        { label: 'الكلية', value: FIXED_STUDENT_FACULTY },
        { label: 'التخصص', value: card.major },
        { label: 'المستوى الدراسي', value: card.academicLevel },
        {
          label: 'حالة العضوية',
          value: card.isRevoked ? 'ملغاة' : card.isActive ? 'نشطة ومعتمدة' : 'معطّلة',
        },
        { label: 'تاريخ الإصدار', value: new Date(card.issuedAt).toLocaleDateString('ar-MR') },
      ];

      details.forEach((item, idx) => {
        const y = 304 + idx * 42;
        ctx.fillStyle = '#6B571B';
        ctx.font = '600 18px Cairo, sans-serif';
        ctx.fillText(`${item.label}:`, textX, y);

        ctx.fillStyle =
          idx === 4 ? (card.isRevoked ? '#DC2626' : '#0D4A2E') : '#142019';
        ctx.font = 'bold 21px Cairo, sans-serif';
        ctx.fillText(item.value, textX - 165, y);
      });

      // Bottom footer stripe
      ctx.fillStyle = '#F7F3E3';
      ctx.fillRect(21, height - 66, width - 42, 44);
      ctx.fillStyle = '#526158';
      ctx.font = '600 14px Cairo, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        `رمز التحقق: ${card.verificationToken.slice(0, 16)}...`,
        textX,
        height - 38
      );
      ctx.fillStyle = '#DC2626';
      ctx.textAlign = 'left';
      ctx.font = 'bold 14px Cairo, sans-serif';
      ctx.fillText('الاتحاد العام للطلبة الموريتانيين · U.G.E.M', 52, height - 38);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `ugem-student-card-${card.universityId}.png`;
      link.click();
    } catch {
      setError('تعذر تصدير البطاقة كصورة حالياً. يمكنك استخدام زر الطباعة.');
    } finally {
      setDownloading(false);
    }
  };

  if (!studentToken || !studentProfile) return null;

  return (
    <DashboardLayout role="student" pageTitle="بطاقة الطالب الرقمية">
      <section className="rounded-2xl border border-[#EAB308]/50 dark:border-[#C9971C]/40 bg-white dark:bg-[#111D17] p-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#FEF9C3] dark:bg-[#2A220B] border border-[#EAB308]/50 flex items-center justify-center shrink-0">
            <IdCard className="h-5 w-5 text-[#0D4A2E] dark:text-[#FACC15]" />
          </div>
          <div>
            <h2 className="font-display font-bold text-base">البطاقة الرقمية المعتمدة</h2>
            <p className="text-xs text-[#526158] dark:text-[#98AB9F]">
              بتصميم يحمل ألوان وشعار الاتحاد العام للطلبة الموريتانيين ورمز تحقق QR آمن دون تضمين رقم الهاتف.
            </p>
          </div>
        </div>

        {card && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/verify-card/${card.verificationToken}`}
              className="h-9 px-3.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>صفحة التحقق</span>
            </Link>

            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-3.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>طباعة البطاقة</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="h-9 px-3.5 rounded-lg border border-[#C9971C]/60 bg-[#FEF9C3]/80 hover:bg-[#FEF08A] dark:bg-[#2A220B] dark:hover:bg-[#3A2F0F] text-[#714E05] dark:text-[#FACC15] inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{downloadingPdf ? 'جارٍ تصدير PDF...' : 'تصدير PDF'}</span>
            </button>

            <button
              type="button"
              disabled={downloading || !qrDataUrl}
              onClick={handleDownloadPng}
              className="h-9 px-4 rounded-lg bg-[#0D4A2E] hover:bg-[#145C3A] text-white inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? 'جارٍ التصدير...' : 'تحميل البطاقة (PNG)'}</span>
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] p-4 flex items-center gap-2 text-sm text-[#B91C1C] dark:text-[#F87171] print:hidden">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#0D4A2E]" />
        </div>
      ) : card ? (
        <div className="flex justify-center">
          <article
            aria-label="بطاقة الطالب الرقمية للاتحاد العام للطلبة الموريتانيين"
            className="w-full max-w-3xl rounded-2xl border-2 border-[#EAB308] dark:border-[#C9971C] bg-[#FFFDF7] dark:bg-[#111D17] overflow-hidden shadow-md print:shadow-none"
          >
            {/* Official UGEM Card Header with Official Logo & Union Colors */}
            <div className="bg-gradient-to-l from-[#0D4A2E] via-[#15803D] to-[#0D4A2E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full bg-white p-1.5 flex items-center justify-center shrink-0 border-2 border-[#FACC15] shadow-sm">
                  {!logoError ? (
                    <img
                      src={UGEM_BRAND.officialLogoPath}
                      alt={`شعار ${UGEM_BRAND.fullNameAr}`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoError(true)}
                      className="h-full w-full object-contain rounded-full"
                    />
                  ) : (
                    <span className="font-display font-bold text-xs text-[#DC2626]">
                      {UGEM_BRAND.shortName}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display font-extrabold text-base sm:text-xl leading-snug">
                    {UGEM_BRAND.fullNameAr}
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-[#FDE047] mt-0.5">
                    بطاقة الطالب الرقمية المعتمدة
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden sm:flex flex-col items-end text-left text-white/90">
                  <span className="text-[11px] font-mono-num">تاريخ الإصدار</span>
                  <span className="text-sm font-bold font-mono-num text-[#FEF08A]">
                    {new Date(card.issuedAt).toLocaleDateString('ar-MR')}
                  </span>
                </div>
                <div className="rounded-lg bg-white px-3 py-1.5 border border-[#FACC15] shadow-sm">
                  <span className="font-display font-extrabold text-sm tracking-wider text-[#DC2626]">
                    {UGEM_BRAND.shortName}
                  </span>
                </div>
              </div>
            </div>

            {/* Tricolor Union Logo Accent Strip (Crimson + Yellow-Gold + Green) */}
            <div className="grid grid-cols-12 h-2" aria-hidden="true">
              <div className="col-span-3 bg-[#DC2626]" />
              <div className="col-span-5 bg-[#FACC15]" />
              <div className="col-span-4 bg-[#15803D]" />
            </div>

            {/* Card Body: Student Information (with Union Emblem) + QR Code */}
            <div className="relative p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              {/* Subtle Official UGEM Watermark behind Student Info */}
              {!logoError && (
                <img
                  src={UGEM_BRAND.officialLogoPath}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none select-none hidden md:block absolute left-1/3 top-1/2 -translate-y-1/2 h-48 w-48 object-contain opacity-[0.06] dark:opacity-[0.08]"
                />
              )}

              <div className="relative z-10 md:col-span-8 space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EAB308]/35 dark:border-[#C9971C]/30">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#854D0E] dark:text-[#FACC15]">
                      الاسم الكامل للطالب
                    </p>
                    <h3 className="font-display font-extrabold text-2xl text-[#0D4A2E] dark:text-[#ECF2EE] mt-0.5 truncate">
                      {card.fullName}
                    </h3>
                  </div>

                  {/* Secondary Union Emblem alongside Student Information */}
                  {!logoError && (
                    <div className="h-12 w-12 rounded-full bg-white p-1 border border-[#EAB308]/70 shrink-0 shadow-xs">
                      <img
                        src={UGEM_BRAND.officialLogoPath}
                        alt={`ختم ${UGEM_BRAND.shortName}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain rounded-full"
                      />
                    </div>
                  )}
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-[#FEFCE8]/75 dark:bg-[#191C10] border border-[#EAB308]/30 dark:border-[#C9971C]/25 px-3.5 py-2.5">
                    <dt className="text-[11px] font-semibold text-[#714E05] dark:text-[#FDE047]">
                      الرقم الجامعي
                    </dt>
                    <dd className="font-bold font-mono-num text-[#142019] dark:text-[#ECF2EE] mt-0.5">
                      {card.universityId}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F0FDF4]/80 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
                    <dt className="text-[11px] font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      المستوى الدراسي
                    </dt>
                    <dd className="font-semibold text-[#142019] dark:text-[#ECF2EE] mt-0.5">
                      {card.academicLevel}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F0FDF4]/80 dark:bg-[#102218] border border-[#15803D]/25 dark:border-[#28995F]/30 px-3.5 py-2.5">
                    <dt className="text-[11px] font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                      الكلية
                    </dt>
                    <dd className="font-semibold text-[#142019] dark:text-[#ECF2EE] mt-0.5">
                      {FIXED_STUDENT_FACULTY}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#FEFCE8]/75 dark:bg-[#191C10] border border-[#EAB308]/30 dark:border-[#C9971C]/25 px-3.5 py-2.5">
                    <dt className="text-[11px] font-semibold text-[#714E05] dark:text-[#FDE047]">
                      التخصص
                    </dt>
                    <dd className="font-semibold text-[#142019] dark:text-[#ECF2EE] mt-0.5">
                      {card.major}
                    </dd>
                  </div>
                </dl>

                <div className="pt-3 border-t border-[#EAB308]/30 dark:border-[#C9971C]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1.5 font-bold">
                    {card.isRevoked || !card.isActive ? (
                      <>
                        <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
                        <span className="text-[#DC2626] dark:text-[#F87171]">
                          {card.isRevoked ? 'البطاقة ملغاة من الإدارة' : 'الحساب معطّل'}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[#15803D] dark:text-[#34D399]" />
                        <span className="text-[#0D4A2E] dark:text-[#34D399]">
                          عضوية طالب نشطة ومعتمدة
                        </span>
                      </>
                    )}
                  </div>
                  <span className="font-mono-num text-[#6B571B] dark:text-[#D6C994]">
                    رمز التحقق: {card.verificationToken.slice(0, 12)}
                  </span>
                </div>
              </div>

              <div className="relative z-10 md:col-span-4 flex flex-col items-center justify-center space-y-2.5">
                <div className="p-3 rounded-xl bg-white border-2 border-[#EAB308] shadow-xs">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="رمز الاستجابة السريعة للتحقق من بطاقة الطالب"
                      className="w-44 h-44 object-contain"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-xs text-[#526158]">
                      جارٍ توليد الرمز...
                    </div>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-center text-[#0D4A2E] dark:text-[#FDE047]">
                  امسح الرمز للتحقق الرسمي من صحة البطاقة
                </p>
              </div>
            </div>

            {/* Card Footer Strip */}
            <div className="px-6 py-2.5 bg-[#FEF9C3]/65 dark:bg-[#191A0D] border-t border-[#EAB308]/30 dark:border-[#C9971C]/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#0D4A2E] dark:text-[#34D399]">
                {UGEM_BRAND.fullNameAr}
              </span>
              <span className="font-display font-bold text-[#DC2626] dark:text-[#F87171]">
                {UGEM_BRAND.shortName} · ترخيص 058 _ 2006
              </span>
            </div>
          </article>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
