import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { FIXED_STUDENT_FACULTY } from '../utils/constants';
import { adminAuthFetch } from '../lib/firebase';
import type { StudentRecord } from '../types';
import { formatMauritanianPhone } from '../utils/validation';

interface StudentFormState {
  fullName: string;
  phone: string;
  universityId: string;
  faculty: string;
  major: string;
  academicLevel: string;
}

const EMPTY_FORM: StudentFormState = {
  fullName: '',
  phone: '',
  universityId: '',
  faculty: FIXED_STUDENT_FACULTY,
  major: '',
  academicLevel: '',
};

export function AdminStudentsPage() {
  const navigate = useNavigate();
  const { adminProfile, adminLoading } = useAuth();

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [majorFilter, setMajorFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState<StudentFormState>(EMPTY_FORM);
  const [savingAdd, setSavingAdd] = useState(false);

  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [editForm, setEditForm] = useState<StudentFormState>(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const canManage =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('manage_students');
  const canEdit =
    adminProfile?.isSuperAdmin || adminProfile?.permissions.includes('edit_students');

  useEffect(() => {
    if (!adminLoading) {
      if (!adminProfile) navigate('/admin/login', { replace: true });
      else if (!canManage && !canEdit) navigate('/forbidden', { replace: true });
    }
  }, [adminLoading, adminProfile, canManage, canEdit, navigate]);

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (facultyFilter.trim()) params.set('faculty', facultyFilter.trim());
      if (majorFilter.trim()) params.set('major', majorFilter.trim());
      if (levelFilter.trim()) params.set('level', levelFilter.trim());

      const res = await adminAuthFetch(`/api/admin/students?${params.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setStudents(json.students || []);
      } else {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحميل قائمة الطلبة.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'تعذر الاتصال بالخادم.' });
    } finally {
      setLoading(false);
    }
  }, [searchQuery, facultyFilter, majorFilter, levelFilter]);

  useEffect(() => {
    if (adminProfile && (canManage || canEdit)) {
      void fetchStudents();
    }
  }, [adminProfile, canManage, canEdit, fetchStudents]);

  const handleAddStudent = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setSavingAdd(true);
    try {
      const res = await adminAuthFetch('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify(addForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر إضافة الطالب.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setAddForm(EMPTY_FORM);
      setShowAddForm(false);
      await fetchStudents();
    } finally {
      setSavingAdd(false);
    }
  };

  const openEditModal = (student: StudentRecord) => {
    setEditingStudent(student);
    setEditForm({
      fullName: student.fullName,
      phone: student.phone.replace(/^\+222/, ''),
      universityId: student.universityId,
      faculty: student.faculty,
      major: student.major,
      academicLevel: student.academicLevel,
    });
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingStudent) return;
    setFeedback(null);
    setSavingEdit(true);
    try {
      const res = await adminAuthFetch(`/api/admin/students/${editingStudent.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'تعذر تحديث الطالب.' });
        return;
      }
      setFeedback({ type: 'ok', text: json.message });
      setEditingStudent(null);
      await fetchStudents();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStudentActive = async (student: StudentRecord) => {
    setFeedback(null);
    const res = await adminAuthFetch(`/api/admin/students/${student.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !student.isActive }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: json.error || 'تعذر تغيير حالة الحساب.' });
      return;
    }
    setFeedback({
      type: 'ok',
      text: student.isActive ? 'تم تعطيل حساب الطالب.' : 'تمت إعادة تفعيل حساب الطالب.',
    });
    await fetchStudents();
  };

  const handleDeleteStudent = async (id: number) => {
    setFeedback(null);
    const res = await adminAuthFetch(`/api/admin/students/${id}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: json.error || 'تعذر حذف الطالب.' });
      return;
    }
    setFeedback({ type: 'ok', text: json.message });
    setConfirmDeleteId(null);
    await fetchStudents();
  };

  if (adminLoading || !adminProfile) return null;

  return (
    <DashboardLayout role="admin" pageTitle="إدارة الطلبة">
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border p-4 flex items-center gap-2.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#1F7A4C]/40 bg-[#F2FBF6] dark:bg-[#11261B] text-[#0D4A2E] dark:text-[#34D399]'
              : 'border-[#B91C1C]/35 bg-[#FEF2F2] dark:bg-[#2A1215] text-[#B91C1C] dark:text-[#F87171]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-lg">البحث والتصفية</h2>
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D4A2E] text-white text-xs font-semibold hover:bg-[#145C3A] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{showAddForm ? 'إغلاق نموذج الإضافة' : 'إضافة طالب يدوياً'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 absolute right-3 top-3 text-[#526158]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم، الرقم الجامعي، أو الهاتف"
              className="w-full min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] pr-9 pl-3 py-2 text-xs"
            />
          </div>
          <input
            type="text"
            value={facultyFilter}
            onChange={(e) => setFacultyFilter(e.target.value)}
            placeholder="تصفية حسب الكلية"
            className="w-full min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={majorFilter}
            onChange={(e) => setMajorFilter(e.target.value)}
            placeholder="تصفية حسب التخصص"
            className="w-full min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            placeholder="تصفية حسب المستوى"
            className="w-full min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
          />
        </div>

        {showAddForm && canEdit && (
          <form
            onSubmit={handleAddStudent}
            className="pt-4 border-t border-[#F0ECE2] dark:border-[#1B2D24] space-y-4"
          >
            <h3 className="font-display font-bold text-sm">إضافة طالب جديد من الإدارة</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="الاسم الكامل"
                value={addForm.fullName}
                onChange={(e) => setAddForm((p) => ({ ...p, fullName: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
              />
              <input
                type="tel"
                required
                dir="ltr"
                maxLength={8}
                placeholder="رقم الهاتف (8 أرقام بعد +222)"
                value={addForm.phone}
                onChange={(e) =>
                  setAddForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))
                }
                className="min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs font-mono-num"
              />
              <input
                type="text"
                required
                placeholder="الرقم الجامعي"
                value={addForm.universityId}
                onChange={(e) => setAddForm((p) => ({ ...p, universityId: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs font-mono-num"
              />
              <input
                type="text"
                required
                placeholder="الكلية"
                value={addForm.faculty}
                onChange={(e) => setAddForm((p) => ({ ...p, faculty: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="التخصص"
                value={addForm.major}
                onChange={(e) => setAddForm((p) => ({ ...p, major: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="المستوى الدراسي"
                value={addForm.academicLevel}
                onChange={(e) => setAddForm((p) => ({ ...p, academicLevel: e.target.value }))}
                className="min-h-[40px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingAdd}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] text-white text-xs font-semibold hover:bg-[#145C3A] cursor-pointer"
            >
              {savingAdd ? 'جارٍ الحفظ...' : 'حفظ وإضافة الطالب'}
            </button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] overflow-hidden">
        <div className="p-5 border-b border-[#F0ECE2] dark:border-[#1B2D24] flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">سجل الطلبة ({students.length})</h2>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0D4A2E]" />
          </div>
        ) : students.length === 0 ? (
          <p className="py-12 text-center text-xs text-[#526158] dark:text-[#98AB9F]">
            لا توجد سجلات طلبة مطابقة لمعايير البحث الحالية.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F2] dark:bg-[#0B1310] text-[#526158] dark:text-[#98AB9F] border-b border-[#E2DDD0] dark:border-[#23382D]">
                <tr>
                  <th className="py-3 px-4 font-semibold">الاسم الكامل</th>
                  <th className="py-3 px-4 font-semibold">الرقم الجامعي</th>
                  <th className="py-3 px-4 font-semibold">رقم الهاتف</th>
                  <th className="py-3 px-4 font-semibold">الكلية</th>
                  <th className="py-3 px-4 font-semibold">التخصص</th>
                  <th className="py-3 px-4 font-semibold">المستوى</th>
                  <th className="py-3 px-4 font-semibold">تاريخ التسجيل</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE2] dark:divide-[#1B2D24]">
                {students.map((student) => (
                  <tr key={student.id} className="hover:bg-[#FAF8F2]/60 dark:hover:bg-[#17271F]/50">
                    <td className="py-3 px-4 font-semibold whitespace-nowrap">{student.fullName}</td>
                    <td className="py-3 px-4 font-mono-num whitespace-nowrap">{student.universityId}</td>
                    <td className="py-3 px-4 font-mono-num whitespace-nowrap" dir="ltr">
                      {formatMauritanianPhone(student.phone)}
                    </td>
                    <td className="py-3 px-4">{student.faculty}</td>
                    <td className="py-3 px-4">{student.major}</td>
                    <td className="py-3 px-4">{student.academicLevel}</td>
                    <td className="py-3 px-4 font-mono-num whitespace-nowrap">
                      {new Date(student.registeredAt).toLocaleDateString('ar-MR')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          student.isActive
                            ? 'text-[#0D4A2E] dark:text-[#34D399]'
                            : 'text-[#B91C1C] dark:text-[#F87171]'
                        }`}
                      >
                        {student.isActive ? 'نشط' : 'معطّل'}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(student)}
                              title="تعديل البيانات"
                              className="h-8 px-2.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1 hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStudentActive(student)}
                              className="h-8 px-2.5 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center gap-1 hover:bg-[#F2EFE6] dark:hover:bg-[#17271F] cursor-pointer"
                            >
                              {student.isActive ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-[#B91C1C]" />
                                  <span>تعطيل</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 text-[#0D4A2E]" />
                                  <span>تفعيل</span>
                                </>
                              )}
                            </button>
                          </>
                        )}
                        {canManage &&
                          (confirmDeleteId === student.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteStudent(student.id)}
                                className="h-8 px-2.5 rounded-lg bg-[#B91C1C] text-white font-semibold cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 px-2 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(student.id)}
                              title="حذف آمن"
                              className="h-8 w-8 rounded-lg border border-[#B91C1C]/30 text-[#B91C1C] dark:text-[#F87171] inline-flex items-center justify-center hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E2DDD0] dark:border-[#23382D] bg-white dark:bg-[#111D17] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0ECE2] dark:border-[#1B2D24]">
              <h3 className="font-display font-bold text-base">تعديل بيانات الطالب</h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="h-8 w-8 rounded-lg border border-[#E2DDD0] dark:border-[#23382D] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="الاسم الكامل"
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="tel"
                  required
                  dir="ltr"
                  maxLength={8}
                  value={editForm.phone}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))
                  }
                  placeholder="رقم الهاتف"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm font-mono-num"
                />
                <input
                  type="text"
                  required
                  value={editForm.universityId}
                  onChange={(e) => setEditForm((p) => ({ ...p, universityId: e.target.value }))}
                  placeholder="الرقم الجامعي"
                  className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <input
                type="text"
                required
                value={editForm.faculty}
                onChange={(e) => setEditForm((p) => ({ ...p, faculty: e.target.value }))}
                placeholder="الكلية"
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={editForm.major}
                onChange={(e) => setEditForm((p) => ({ ...p, major: e.target.value }))}
                placeholder="التخصص"
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={editForm.academicLevel}
                onChange={(e) => setEditForm((p) => ({ ...p, academicLevel: e.target.value }))}
                placeholder="المستوى الدراسي"
                className="w-full min-h-[42px] rounded-xl border border-[#E2DDD0] dark:border-[#23382D] bg-[#FAF8F2] dark:bg-[#0B1310] px-3 py-2 text-sm"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E2DDD0] dark:border-[#23382D] text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0D4A2E] text-white text-xs font-semibold hover:bg-[#145C3A] cursor-pointer"
                >
                  {savingEdit ? 'جارٍ التحديث...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
