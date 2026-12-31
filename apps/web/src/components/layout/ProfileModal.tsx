import { History, KeyRound, Loader2, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { getAuditActionLabel } from '@/config/rbac';
import { formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AuthenticatedUser } from '@/types/role';

interface ProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: AuthenticatedUser;
  onUserUpdated: (nextUser: AuthenticatedUser) => void;
}

export function ProfileModal({
  open,
  onOpenChange,
  currentUser,
  onUserUpdated,
}: ProfileModalProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'profile' | 'password' | 'history'>('profile');

  // Profile fields
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [email, setEmail] = useState(currentUser.email);
  const [phone, setPhone] = useState(currentUser.phone ?? '');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // History
  const [history, setHistory] = useState<
    ReadonlyArray<{ id: string; action: string; createdAt: string }>
  >([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFullName(currentUser.fullName);
      setEmail(currentUser.email);
      setPhone(currentUser.phone ?? '');
      setError(null);
      if (tab === 'history') {
        void foodSupplyService
          .getOwnLoginHistory()
          .then((list) => setHistory(list))
          .catch(() => setHistory([]));
      }
    }
  }, [open, tab, currentUser]);

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await foodSupplyService.updateOwnProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
      });
      onUserUpdated(res.user);
      showToast('Đã cập nhật thông tin hồ sơ cá nhân.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!currentPassword || newPassword.length < 6) {
      setError('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới tối thiểu 6 ký tự.');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Đã đổi mật khẩu thành công.');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Hồ sơ cá nhân & Bảo mật tài khoản"
      description={`@${currentUser.username} · ${currentUser.roleLabel}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 ${
              tab === 'profile' ? 'bg-white text-[#15803D] shadow-sm' : 'text-slate-600'
            }`}
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thông tin</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('password')}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 ${
              tab === 'password' ? 'bg-white text-[#15803D] shadow-sm' : 'text-slate-600'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mật khẩu</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 ${
              tab === 'history' ? 'bg-white text-[#15803D] shadow-sm' : 'text-slate-600'
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lịch sử</span>
          </button>
        </div>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
            {error}
          </div>
        ) : null}

        {tab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Họ và tên *</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Email *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Số điện thoại</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                />
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Đơn vị: <strong className="text-slate-900">{currentUser.organization}</strong>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                <span>Lưu hồ sơ</span>
              </button>
            </div>
          </form>
        ) : tab === 'password' ? (
          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Mật khẩu hiện tại *
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Mật khẩu mới *
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                <span>Lưu mật khẩu mới</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
            {history.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500">
                Chưa có bản ghi đăng nhập gần đây.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="font-semibold text-slate-900">
                      {getAuditActionLabel(h.action)}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {formatDateTimeVN(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
