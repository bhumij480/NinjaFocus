import { AvatarTone } from '../types';
import { AVATAR_TONE_STYLES, getInitials } from '../lib/format';

interface AvatarProps {
  name: string;
  tone?: AvatarTone;
  size?: 'sm' | 'md' | 'lg';
}

export function Avatar({ name, tone = 'indigo', size = 'md' }: AvatarProps) {
  const style = AVATAR_TONE_STYLES[tone] || AVATAR_TONE_STYLES.indigo;
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-lg'
        : 'w-9 h-9 text-xs';

  return (
    <div
      className={`${sizeClass} ${style.bg} ${style.text} rounded-full flex items-center justify-center font-semibold shrink-0 select-none`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
