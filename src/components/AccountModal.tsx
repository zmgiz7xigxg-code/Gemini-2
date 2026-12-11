import { useState } from 'react';
import { X } from 'lucide-react';
import type { LocalProfile } from '../types/chat';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: LocalProfile;
  onSaveProfile: (next: LocalProfile) => void;
}

export function AccountModal({ isOpen, onClose, profile, onSaveProfile }: AccountModalProps) {
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      name: name.trim() || 'زيكو',
      email: email.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        className="w-full max-w-md rounded-2xl border border-[#e0e3e7] bg-white p-6 shadow-xl dark:border-[#333537] dark:bg-[#1e1f20]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="account-modal-title" className="text-lg font-bold text-[#1f1f1f] dark:text-white">
            حساب المستخدم المحلي
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الحساب"
            className="rounded-lg p-1.5 text-[#5f6368] hover:bg-[#f0f4f9] dark:text-[#9aa0a6] dark:hover:bg-[#2d2f31]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 rounded-xl border border-[#e0e3e7] bg-[#f8fafd] p-3 text-xs leading-5 text-[#444746] dark:border-[#2d2f31] dark:bg-[#131314] dark:text-[#c4c7c5]">
          تم تعطيل تسجيل الدخول السحابي بحساب Google لعدم تفعيل إعداد Firebase. تُحفظ بياناتك
          ومحادثاتك وإعدادات محفظتك محلياً على هذا المتصفح فقط.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-[#444746] dark:text-[#c4c7c5]"
            >
              الاسم المعروض
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="زيكو"
              className="w-full rounded-xl border border-[#d0d5dd] bg-white px-3.5 py-2.5 text-sm text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-[#444746] dark:text-[#c4c7c5]"
            >
              البريد الإلكتروني (اختياري)
            </label>
            <input
              id="profile-email"
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[#d0d5dd] bg-white px-3.5 py-2.5 text-sm text-[#1f1f1f] focus:border-[#1a73e8] focus:outline-none dark:border-[#3c4043] dark:bg-[#131314] dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-[#444746] hover:bg-[#f0f4f9] dark:text-[#c4c7c5] dark:hover:bg-[#2d2f31]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#1a73e8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49]"
            >
              حفظ
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
