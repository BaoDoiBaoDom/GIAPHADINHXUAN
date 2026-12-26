export type BorderStyleId =
  | 'none'
  | 'thin-single'
  | 'woodblock-notched'
  | 'meander-seal'
  | 'dragon-phoenix'
  | 'lotus-four-seasons'
  | 'ink-bamboo-plum';

export type WatermarkStyleId =
  | 'none'
  | 'dong-son-drum'
  | 'vietnam-lotus'
  | 'cranes-pine'
  | 'longevity-five-bats'
  | 'ly-tran-clouds'
  | 'bamboo-grove'
  | 'landscape-ink';

export interface BorderOverlayProps {
  styleId: BorderStyleId;
  /** Thanh trượt: Độ dày & cỡ hoa văn góc (VD: 60 - 150, mặc định 100) */
  cornerScale?: number;
  /** Thanh trượt: Độ đậm nhạt khung viền (VD: 10 - 100, mặc định 80) */
  opacity?: number;
  /** Màu khung (nếu bỏ trống sẽ lấy currentColor từ thẻ cha) */
  color?: string;
}

export interface WatermarkLayerProps {
  styleId: WatermarkStyleId;
  /** Thanh trượt: Độ mờ họa tiết 2% - 40% (mặc định 15) */
  opacity?: number;
  /** Thanh trượt: Kích thước họa tiết giữa trang 40% - 140% (mặc định 95) */
  scale?: number;
  /** Màu họa tiết chìm */
  color?: string;
}
