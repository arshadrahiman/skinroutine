import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-3xl bg-white dark:bg-[#1E2523] border border-[#193E35]/10 dark:border-[#A8BBA5]/15 shadow-[0_6px_24px_-12px_rgba(25,62,53,0.12)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'sand' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      'bg-[#193E35] text-[#F6F5F0] hover:bg-[#14332B] dark:bg-[#A8BBA5] dark:text-[#161B1A] dark:hover:bg-[#95AC92]',
    secondary:
      'bg-[#EFEDE6] text-[#161B1A] hover:bg-[#E4E0D5] dark:bg-[#252E2C] dark:text-[#F6F5F0] dark:hover:bg-[#2E3936]',
    sand: 'bg-[#D9BE98]/35 text-[#193E35] hover:bg-[#D9BE98]/50 dark:bg-[#D9BE98]/20 dark:text-[#D9BE98]',
    ghost:
      'bg-transparent text-[#53605C] hover:bg-[#193E35]/6 dark:text-[#B8C4BF] dark:hover:bg-white/6',
    danger:
      'bg-rose-600/10 text-rose-700 hover:bg-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs rounded-xl',
    md: 'h-10 px-4 text-sm rounded-2xl',
    lg: 'h-12 px-5 text-sm rounded-2xl',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({
  variant = 'sage',
  className,
  children,
}: {
  variant?: 'sage' | 'forest' | 'sand' | 'muted' | 'amber';
  className?: string;
  children: React.ReactNode;
}) {
  const variants = {
    sage: 'bg-[#A8BBA5]/25 text-[#193E35] dark:bg-[#A8BBA5]/15 dark:text-[#A8BBA5]',
    forest: 'bg-[#193E35] text-[#F6F5F0] dark:bg-[#24574B] dark:text-[#F6F5F0]',
    sand: 'bg-[#D9BE98]/35 text-[#5D4728] dark:bg-[#D9BE98]/20 dark:text-[#E8D4B7]',
    muted: 'bg-[#193E35]/6 text-[#53605C] dark:bg-white/8 dark:text-[#B8C4BF]',
    amber: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#193E35] disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-[#193E35] dark:bg-[#A8BBA5]' : 'bg-[#193E35]/18 dark:bg-white/15',
      )}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'pointer-events-none block h-5 w-5 rounded-full bg-white dark:bg-[#161B1A] shadow-sm transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#161B1A]/50 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-[#F6F5F0] dark:bg-[#1E2523] p-6 shadow-2xl border border-[#193E35]/15 dark:border-[#A8BBA5]/20 max-h-[88vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-bold text-[#161B1A] dark:text-[#F6F5F0]">
                {title}
              </DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-xs text-[#53605C] dark:text-[#B8C4BF] mt-1">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close className="rounded-full p-1.5 text-[#53605C] hover:bg-[#193E35]/10 dark:text-[#B8C4BF] cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function CircularProgressRing({
  percentage,
  size = 86,
  strokeWidth = 8,
  trackColor = 'rgba(246,245,240,0.2)',
  indicatorColor = '#D9BE98',
  labelClassName,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  indicatorColor?: string;
  labelClassName?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={indicatorColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span className={cn('absolute text-base font-bold tabular-nums', labelClassName)}>
        {clamped}%
      </span>
    </div>
  );
}
