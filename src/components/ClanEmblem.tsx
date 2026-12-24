import React, { useState } from 'react';

interface ClanEmblemProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClanEmblemProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-12 h-12',
  lg: 'w-16 h-16 sm:w-[72px] sm:h-[72px]',
};

/**
 * Biểu trưng Ngọc Ấn Đinh Xuân Tộc Phả (Cây đa cội nguồn & Hoa sen vàng trên nền ngọc lục bảo).
 * Tự động dự phòng bằng SVG vector cùng hệ nhận diện nếu ảnh chưa tải kịp.
 */
export const ClanEmblem: React.FC<ClanEmblemProps> = ({ size = 'sm', className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dimClass = SIZE_CLASSES[size];

  return (
    <span
      aria-hidden="true"
      className={`${dimClass} relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 bg-[#065039] ring-1 ring-[#D4AF5A]/55 shadow-sm select-none ${className}`}
    >
      {!imgFailed ? (
        <img
          src="/clan-emblem.png"
          alt=""
          draggable={false}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover block"
        />
      ) : (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <circle cx="32" cy="32" r="30" fill="#065039" />
          <circle cx="32" cy="32" r="27" fill="none" stroke="#E5C574" strokeWidth="1.6" />
          <circle cx="32" cy="32" r="23.5" fill="none" stroke="#D1A64E" strokeWidth="1.2" />
          <path
            d="M32 39V22m0 9c-4-4-10-5-14-3m14 3c4-4 10-5 14-3m-14-1c-3-4-7-6-11-5m11 5c3-4 7-6 11-5"
            fill="none"
            stroke="#E8CA7E"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M32 38c-4 4-4 10 0 14 4-4 4-10 0-14zm-4 12c-5-2-8-6-7-11 4 2 7 5 7 11zm8 0c5-2 8-6 7-11-4 2-7 5-7 11z"
            fill="#E8CA7E"
          />
        </svg>
      )}
    </span>
  );
};
