import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  label: string;
  onOpenStandaloneGuide: () => void;
  variant?: 'header' | 'modal';
}

export function PWAInstallButton({
  label,
  onOpenStandaloneGuide,
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled && variant === 'header') {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={
          variant === 'modal'
            ? 'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1a73e8] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:text-[#041e49] dark:hover:bg-[#aecbfa]'
            : 'inline-flex items-center gap-1.5 rounded-xl bg-[#1a73e8] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1557b0] whitespace-nowrap shrink-0 dark:bg-[#8ab4f8] dark:text-[#041e49] dark:hover:bg-[#aecbfa]'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenStandaloneGuide}
      className={
        variant === 'modal'
          ? 'inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#d0d5dd] bg-[#f8fafd] px-4 py-3 text-sm font-semibold text-[#1f1f1f] transition-colors hover:bg-[#eef3fa] dark:border-[#3c4043] dark:bg-[#282a2c] dark:text-white dark:hover:bg-[#333537]'
          : 'inline-flex items-center gap-1.5 rounded-xl border border-[#d3e3fd] bg-[#eef4ff] px-3 py-1.5 text-xs font-semibold text-[#0b57d0] transition-colors hover:bg-[#d3e3fd] whitespace-nowrap shrink-0 dark:border-[#2d3b55] dark:bg-[#1e293b] dark:text-[#a8c7fa] dark:hover:bg-[#283548]'
      }
    >
      <Smartphone className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
