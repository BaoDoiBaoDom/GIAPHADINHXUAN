import React, { useMemo, useState } from 'react';
import type { Member } from '../types/genealogy';
import { resolveR2MediaUrl, upgradeGoogleDriveImageUrl } from '../utils/phase3Tools';
import { sanitizeExternalUrl } from '../utils/validation';

interface MemberAvatarProps {
  member: Pick<Member, 'fullName' | 'gender' | 'isLiving' | 'photoUrl'>;
  size?: 'sm' | 'md' | 'lg' | 'fill';
  inverted?: boolean;
  r2PublicBaseUrl?: string;
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ĐX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  member,
  size = 'md',
  inverted = false,
  r2PublicBaseUrl,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const resolvedPhotoUrl = useMemo(() => {
    const resolved = resolveR2MediaUrl(member.photoUrl, r2PublicBaseUrl);
    const safe = sanitizeExternalUrl(resolved, {
      allowDataImage: true,
      allowLocalAsset: true,
    });
    if (!safe) return '';
    return upgradeGoogleDriveImageUrl(safe, size === 'fill' || size === 'lg' ? 640 : 320);
  }, [member.photoUrl, r2PublicBaseUrl, size]);

  React.useEffect(() => {
    setImgFailed(false);
  }, [resolvedPhotoUrl]);

  const dims =
    size === 'sm'
      ? 'w-10 h-10 text-xs'
      : size === 'lg'
        ? 'w-16 h-16 text-xl'
        : size === 'fill'
          ? 'w-full h-full text-2xl'
          : 'w-12 h-12 text-sm';

  const tone = inverted
    ? 'bg-white/15 text-amber-100 border-white/25'
    : !member.isLiving
      ? 'bg-stone-200 text-stone-700 border-stone-300'
      : member.gender === 'male'
        ? 'bg-emerald-900/10 text-emerald-950 border-emerald-900/20'
        : 'bg-amber-900/10 text-amber-950 border-amber-900/20';

  if (resolvedPhotoUrl && !imgFailed) {
    return (
      <img
        src={resolvedPhotoUrl}
        alt={`Ảnh chân dung ${member.fullName}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} block aspect-square rounded-full object-cover object-top border border-[#E6E1D6] shrink-0 overflow-hidden`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dims} ${tone} aspect-square rounded-full border flex items-center justify-center font-serif font-semibold shrink-0 select-none overflow-hidden`}
    >
      {getInitials(member.fullName)}
    </div>
  );
};
