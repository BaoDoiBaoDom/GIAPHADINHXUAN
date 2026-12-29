import type { LineageInfo, Member } from '../types/genealogy';
import { LIMITS } from './validation';
import { formatLunarDateLabel, makeBurialGroupKey, splitBurialLocation } from './x4Tools';
import { stripVietnameseDiacritics } from './v54Tools';

export type AdminDivisionStandard = 'vn_2025' | 'legacy_63';
export type GeoMacroRegion = 'bac' | 'trung' | 'nam' | 'nuoc_ngoai';

export interface GeoUnit {
  key: string;
  label: string;
  shortLabel: string;
  macroRegion: GeoMacroRegion;
  lat: number;
  lng: number;
  /** For 2025 units: pre-merger province names included in this administrative unit */
  mergedFromLabels?: string[];
  /** For legacy 63 units: key of the 2025 unit this legacy province belongs to */
  mergedInto2025Key?: string;
  /** Optional ISO / flag emoji or short code for overseas countries */
  countryCode?: string;
  aliases: string[];
}

/**
 * 34 Official Provinces & Centrally Governed Cities of Vietnam
 * per National Assembly Resolution 202/2025/QH15 (effective July 1, 2025).
 * Coordinates represent accurate administrative centroids for interactive Leaflet rendering.
 */
export const VIETNAM_34_PROVINCES_2025: GeoUnit[] = [
  // === 6 THÀNH PHỐ TRỰC THUỘC TRUNG ƯƠNG ===
  {
    key: 'vn25_ha_noi',
    label: 'TP. Hà Nội',
    shortLabel: 'Hà Nội',
    macroRegion: 'bac',
    lat: 21.0285,
    lng: 105.8542,
    aliases: ['ha noi', 'hanoi', 'son tay', 'ha tay', 'ba vi', 'dong anh', 'soc son', 'gia lam', 'ha dong', 'cau giay', 'hoan kiem', 'ba dinh', 'thanh xuan', 'hoang mai', 'long bien', 'nam tu liem', 'bac tu liem', 'tay ho', 'hai ba trung', 'dong da'],
  },
  {
    key: 'vn25_hai_phong',
    label: 'TP. Hải Phòng',
    shortLabel: 'Hải Phòng',
    macroRegion: 'bac',
    lat: 20.8449,
    lng: 106.6881,
    mergedFromLabels: ['TP. Hải Phòng', 'Hải Dương'],
    aliases: ['hai phong', 'haiphong', 'do son', 'cat ba', 'thuy nguyen', 'hai duong', 'chi linh', 'kinh mon', 'tu ky', 'cam giang', 'nam sach'],
  },
  {
    key: 'vn25_hue',
    label: 'TP. Huế',
    shortLabel: 'TP. Huế',
    macroRegion: 'trung',
    lat: 16.4637,
    lng: 107.5909,
    mergedFromLabels: ['Thừa Thiên Huế'],
    aliases: ['thua thien hue', 'tp hue', 'thanh pho hue', 'tinh hue', 'co do hue', 'hue', 'phu bai', 'huong thuy', 'huong tra', 'phu loc', 'phong dien', 'quang dien', 'a luoi'],
  },
  {
    key: 'vn25_da_nang',
    label: 'TP. Đà Nẵng',
    shortLabel: 'Đà Nẵng',
    macroRegion: 'trung',
    lat: 16.0544,
    lng: 108.2022,
    mergedFromLabels: ['TP. Đà Nẵng', 'Quảng Nam'],
    aliases: ['da nang', 'danang', 'hai chau', 'son tra', 'ngu hanh son', 'lien chieu', 'hoa vang', 'hoang sa', 'quang nam', 'hoi an', 'tam ky', 'dien ban', 'duy xuyen', 'thang binh', 'nui thanh', 'dai loc'],
  },
  {
    key: 'vn25_tp_hcm',
    label: 'TP. Hồ Chí Minh',
    shortLabel: 'TP.HCM',
    macroRegion: 'nam',
    lat: 10.7769,
    lng: 106.7009,
    mergedFromLabels: ['TP. Hồ Chí Minh', 'Bình Dương', 'Bà Rịa – Vũng Tàu'],
    aliases: [
      'ho chi minh', 'tp hcm', 'tphcm', 'tp.hcm', 'sai gon', 'saigon', 'hcm', 'thu duc', 'binh thanh', 'go vap', 'tan binh', 'tan phu', 'phu nhuan', 'binh tan', 'cu chi', 'hoc mon', 'binh chanh', 'nha be', 'can gio',
      'binh duong', 'thu dau mot', 'di an', 'thuan an', 'ben cat', 'tan uyen', 'bau bang', 'dau tieng', 'phu giao',
      'ba ria', 'vung tau', 'ba ria vung tau', 'brvt', 'br-vt', 'long dien', 'dat do', 'chau duc', 'xuyen moc', 'phu my', 'con dao',
    ],
  },
  {
    key: 'vn25_can_tho',
    label: 'TP. Cần Thơ',
    shortLabel: 'Cần Thơ',
    macroRegion: 'nam',
    lat: 10.0452,
    lng: 105.7469,
    mergedFromLabels: ['TP. Cần Thơ', 'Hậu Giang', 'Sóc Trăng'],
    aliases: ['can tho', 'ninh kieu', 'cai rang', 'binh thuy', 'o mon', 'thot not', 'hau giang', 'vi thanh', 'nga bay', 'soc trang', 'vinh chau', 'nga nam'],
  },

  // === 28 TỈNH (11 GIỮ NGUYÊN + 17 SÁP NHẬP) ===
  {
    key: 'vn25_quang_ninh',
    label: 'Quảng Ninh',
    shortLabel: 'Quảng Ninh',
    macroRegion: 'bac',
    lat: 21.0064,
    lng: 107.2925,
    aliases: ['quang ninh', 'ha long', 'cam pha', 'uong bi', 'mong cai', 'dong trieu', 'van don', 'quang yen'],
  },
  {
    key: 'vn25_cao_bang',
    label: 'Cao Bằng',
    shortLabel: 'Cao Bằng',
    macroRegion: 'bac',
    lat: 22.6657,
    lng: 106.2579,
    aliases: ['cao bang', 'trung khanh', 'hoa an'],
  },
  {
    key: 'vn25_lang_son',
    label: 'Lạng Sơn',
    shortLabel: 'Lạng Sơn',
    macroRegion: 'bac',
    lat: 21.8537,
    lng: 106.7615,
    aliases: ['lang son', 'dong dang', 'huu lung'],
  },
  {
    key: 'vn25_tuyen_quang',
    label: 'Tuyên Quang',
    shortLabel: 'Tuyên Quang',
    macroRegion: 'bac',
    lat: 22.1268,
    lng: 105.2182,
    mergedFromLabels: ['Tuyên Quang', 'Hà Giang'],
    aliases: ['tuyen quang', 'son duong', 'chiem hoa', 'ha giang', 'dong van', 'meo vac', 'vi xuyen'],
  },
  {
    key: 'vn25_lao_cai',
    label: 'Lào Cai',
    shortLabel: 'Lào Cai',
    macroRegion: 'bac',
    lat: 22.0256,
    lng: 104.3422,
    mergedFromLabels: ['Lào Cai', 'Yên Bái'],
    aliases: ['lao cai', 'sa pa', 'sapa', 'bao thang', 'yen bai', 'nghia lo', 'luc yen', 'van yen'],
  },
  {
    key: 'vn25_dien_bien',
    label: 'Điện Biên',
    shortLabel: 'Điện Biên',
    macroRegion: 'bac',
    lat: 21.386,
    lng: 103.023,
    aliases: ['dien bien', 'dien bien phu', 'muong lay'],
  },
  {
    key: 'vn25_lai_chau',
    label: 'Lai Châu',
    shortLabel: 'Lai Châu',
    macroRegion: 'bac',
    lat: 22.3964,
    lng: 103.4582,
    aliases: ['lai chau', 'phong tho', 'tan uyen lai chau'],
  },
  {
    key: 'vn25_son_la',
    label: 'Sơn La',
    shortLabel: 'Sơn La',
    macroRegion: 'bac',
    lat: 21.3256,
    lng: 103.9188,
    aliases: ['son la', 'moc chau', 'mai son', 'thuan chau'],
  },
  {
    key: 'vn25_thai_nguyen',
    label: 'Thái Nguyên',
    shortLabel: 'Thái Nguyên',
    macroRegion: 'bac',
    lat: 21.5942,
    lng: 105.8482,
    mergedFromLabels: ['Thái Nguyên', 'Bắc Kạn'],
    aliases: ['thai nguyen', 'song cong', 'pho yen', 'dai tu', 'bac kan', 'bac can', 'ba be'],
  },
  {
    key: 'vn25_phu_tho',
    label: 'Phú Thọ',
    shortLabel: 'Phú Thọ',
    macroRegion: 'bac',
    lat: 21.309,
    lng: 105.2315,
    mergedFromLabels: ['Phú Thọ', 'Vĩnh Phúc', 'Hòa Bình'],
    aliases: ['phu tho', 'viet tri', 'lam thao', 'thanh son', 'vinh phuc', 'vinh yen', 'phuc yen', 'tam dao', 'hoa binh', 'luong son', 'mai chau', 'kim boi'],
  },
  {
    key: 'vn25_bac_ninh',
    label: 'Bắc Ninh',
    shortLabel: 'Bắc Ninh',
    macroRegion: 'bac',
    lat: 21.1861,
    lng: 106.0763,
    mergedFromLabels: ['Bắc Ninh', 'Bắc Giang'],
    aliases: ['bac ninh', 'tu son', 'que vo', 'yen phong', 'thuan thanh', 'bac giang', 'viet yen', 'luc ngan', 'hiep hoa', 'lang giang'],
  },
  {
    key: 'vn25_hung_yen',
    label: 'Hưng Yên',
    shortLabel: 'Hưng Yên',
    macroRegion: 'bac',
    lat: 20.6464,
    lng: 106.0511,
    mergedFromLabels: ['Hưng Yên', 'Thái Bình'],
    aliases: ['hung yen', 'my hao', 'van giang', 'van lam', 'khoai chau', 'thai binh', 'kien xuong', 'thai thuy', 'dong hung', 'quynh phu', 'tien hai', 'vu thu'],
  },
  {
    key: 'vn25_ninh_binh',
    label: 'Ninh Bình',
    shortLabel: 'Ninh Bình',
    macroRegion: 'bac',
    lat: 20.2506,
    lng: 105.9745,
    mergedFromLabels: ['Ninh Bình', 'Hà Nam', 'Nam Định'],
    aliases: ['ninh binh', 'tam diep', 'hoa lu', 'gia vien', 'kim son', 'yen mo', 'ha nam', 'phu ly', 'duy tien', 'kim bang', 'nam dinh', 'hai hau', 'giao thuy', 'xuan truong', 'truc ninh', 'nghia hung', 'y yen', 'vu ban', 'nam truc'],
  },
  {
    key: 'vn25_thanh_hoa',
    label: 'Thanh Hóa',
    shortLabel: 'Thanh Hóa',
    macroRegion: 'trung',
    lat: 19.8067,
    lng: 105.7852,
    aliases: ['thanh hoa', 'sam son', 'bim son', 'nghi son', 'tho xuan', 'hoang hoa', 'quang xuong', 'tinh gia', 'yen dinh', 'trieu son', 'nong cong'],
  },
  {
    key: 'vn25_nghe_an',
    label: 'Nghệ An',
    shortLabel: 'Nghệ An',
    macroRegion: 'trung',
    lat: 18.6796,
    lng: 105.6813,
    aliases: ['nghe an', 'tp vinh', 'thanh pho vinh', 'vinh', 'nam dan', 'van an', 'xuan hoa', 'do luong', 'dien chau', 'quynh luu', 'cua lo', 'thai hoa', 'hoang mai', 'hung nguyen', 'nghi loc', 'yen thanh', 'thanh chuong', 'anh son', 'tan ky', 'nghia dan', 'con cuong', 'quy hop', 'quy chau', 'que phong', 'tuong duong', 'ky son'],
  },
  {
    key: 'vn25_ha_tinh',
    label: 'Hà Tĩnh',
    shortLabel: 'Hà Tĩnh',
    macroRegion: 'trung',
    lat: 18.3428,
    lng: 105.9057,
    aliases: ['ha tinh', 'hong linh', 'ky anh', 'huong son', 'duc tho', 'can loc', 'nghi xuan', 'thach ha', 'cam xuyen', 'huong khe', 'loc ha', 'vu quang'],
  },
  {
    key: 'vn25_quang_tri',
    label: 'Quảng Trị',
    shortLabel: 'Quảng Trị',
    macroRegion: 'trung',
    lat: 17.1528,
    lng: 106.8855,
    mergedFromLabels: ['Quảng Trị', 'Quảng Bình'],
    aliases: ['quang tri', 'dong ha', 'vinh linh', 'gio linh', 'trieu phong', 'hai lang', 'cam lo', 'huong hoa', 'quang binh', 'dong hoi', 'ba don', 'bo trach', 'quang trach', 'le thuy', 'quang ninh quang binh', 'tuyen hoa', 'minh hoa'],
  },
  {
    key: 'vn25_quang_ngai',
    label: 'Quảng Ngãi',
    shortLabel: 'Quảng Ngãi',
    macroRegion: 'trung',
    lat: 15.1214,
    lng: 108.8044,
    mergedFromLabels: ['Quảng Ngãi', 'Kon Tum'],
    aliases: ['quang ngai', 'duc pho', 'binh son', 'son tinh', 'mo duc', 'tu nghia', 'ly son', 'kon tum', 'kontum', 'ngoc hoi', 'dak ha', 'mang den'],
  },
  {
    key: 'vn25_gia_lai',
    label: 'Gia Lai',
    shortLabel: 'Gia Lai',
    macroRegion: 'trung',
    lat: 13.9833,
    lng: 108.0005,
    mergedFromLabels: ['Gia Lai', 'Bình Định'],
    aliases: ['gia lai', 'pleiku', 'an khe', 'ayun pa', 'chu se', 'chu prong', 'binh dinh', 'quy nhon', 'an nhon', 'hoai nhon', 'phu cat', 'phu my binh dinh', 'tay son', 'tuy phuoc'],
  },
  {
    key: 'vn25_dak_lak',
    label: 'Đắk Lắk',
    shortLabel: 'Đắk Lắk',
    macroRegion: 'trung',
    lat: 12.6667,
    lng: 108.05,
    mergedFromLabels: ['Đắk Lắk', 'Phú Yên'],
    aliases: ['dak lak', 'daklak', 'dac lac', 'buon ma thuot', 'bmt', 'buon ho', 'krong pac', 'krong ana', 'krong buk', 'krong bong', 'krong nang', 'cu mgar', 'ea kar', 'ea hleo', 'ea sup', 'cu kuin', 'hoa dong', 'phu yen', 'tuy hoa', 'song cau', 'dong hoa', 'tuy an', 'son hoa'],
  },
  {
    key: 'vn25_khanh_hoa',
    label: 'Khánh Hòa',
    shortLabel: 'Khánh Hòa',
    macroRegion: 'trung',
    lat: 12.2388,
    lng: 109.1967,
    mergedFromLabels: ['Khánh Hòa', 'Ninh Thuận'],
    aliases: ['khanh hoa', 'nha trang', 'cam ranh', 'ninh hoa', 'dien khanh', 'van ninh', 'cam lam', 'truong sa', 'ninh thuan', 'phan rang', 'thap cham', 'ninh hai', 'ninh phuoc'],
  },
  {
    key: 'vn25_lam_dong',
    label: 'Lâm Đồng',
    shortLabel: 'Lâm Đồng',
    macroRegion: 'trung',
    lat: 11.9404,
    lng: 108.4583,
    mergedFromLabels: ['Lâm Đồng', 'Đắk Nông', 'Bình Thuận'],
    aliases: ['lam dong', 'da lat', 'dalat', 'bao loc', 'duc trong', 'di linh', 'lam ha', 'don duong', 'da huoai', 'dak nong', 'gia nghia', 'dak mil', 'cu jut', 'krong no', 'dak rlap', 'binh thuan', 'phan thiet', 'la gi', 'ham thuan', 'tuy phong', 'bac binh', 'tánh linh', 'tanh linh', 'duc linh', 'phu quy'],
  },
  {
    key: 'vn25_dong_nai',
    label: 'Đồng Nai',
    shortLabel: 'Đồng Nai',
    macroRegion: 'nam',
    lat: 10.9574,
    lng: 106.8427,
    mergedFromLabels: ['Đồng Nai', 'Bình Phước'],
    aliases: ['dong nai', 'bien hoa', 'long khanh', 'long thanh', 'nhon trach', 'trang bom', 'xuan loc', 'dinh quan', 'tan phu dong nai', 'vinh cuu', 'cam my', 'binh phuoc', 'dong xoai', 'phuoc long', 'binh long', 'chon thanh', 'loc ninh', 'bu dang', 'bu dop', 'dong phu'],
  },
  {
    key: 'vn25_tay_ninh',
    label: 'Tây Ninh',
    shortLabel: 'Tây Ninh',
    macroRegion: 'nam',
    lat: 11.310,
    lng: 106.0983,
    mergedFromLabels: ['Tây Ninh', 'Long An'],
    aliases: ['tay ninh', 'hoa thanh', 'trang bang', 'go dau', 'ben cau', 'duong minh chau', 'tan bien', 'tan chau tay ninh', 'long an', 'tan an', 'kien tuong', 'ben luc', 'duc hoa', 'can giuoc', 'can duoc', 'chau thanh long an'],
  },
  {
    key: 'vn25_dong_thap',
    label: 'Đồng Tháp',
    shortLabel: 'Đồng Tháp',
    macroRegion: 'nam',
    lat: 10.457,
    lng: 105.636,
    mergedFromLabels: ['Đồng Tháp', 'Tiền Giang'],
    aliases: ['dong thap', 'cao lanh', 'sa dec', 'hong ngu', 'lap vo', 'lai vung', 'tien giang', 'my tho', 'go cong', 'cai lay', 'cai be', 'chau thanh tien giang'],
  },
  {
    key: 'vn25_vinh_long',
    label: 'Vĩnh Long',
    shortLabel: 'Vĩnh Long',
    macroRegion: 'nam',
    lat: 10.2537,
    lng: 105.9722,
    mergedFromLabels: ['Vĩnh Long', 'Bến Tre', 'Trà Vinh'],
    aliases: ['vinh long', 'binh minh', 'long ho', 'ben tre', 'ba tri', 'mo cay', 'giong trom', 'cho lach', 'tra vinh', 'duyen hai', 'cang long', 'cau ke'],
  },
  {
    key: 'vn25_an_giang',
    label: 'An Giang',
    shortLabel: 'An Giang',
    macroRegion: 'nam',
    lat: 10.3864,
    lng: 105.4352,
    mergedFromLabels: ['An Giang', 'Kiên Giang'],
    aliases: ['an giang', 'long xuyen', 'chau doc', 'tan chau an giang', 'thoai son', 'tinh bien', 'tri ton', 'kien giang', 'rach gia', 'ha tien', 'phu quoc', 'giong rieng', 'go quao', 'an bien'],
  },
  {
    key: 'vn25_ca_mau',
    label: 'Cà Mau',
    shortLabel: 'Cà Mau',
    macroRegion: 'nam',
    lat: 9.1768,
    lng: 105.1524,
    mergedFromLabels: ['Cà Mau', 'Bạc Liêu'],
    aliases: ['ca mau', 'nam can', 'ngoc hien', 'dam doi', 'cai nuoc', 'u minh', 'bac lieu', 'gia rai', 'hoa binh bac lieu', 'phuoc long bac lieu'],
  },
];

/**
 * Legacy 63 Pre-Merger Provinces/Cities (before July 1, 2025)
 * Used both for accurate matching of historical hometowns and for the
 * "Địa danh gốc (63 tỉnh cũ)" toggle view.
 */
export const VIETNAM_63_LEGACY_PROVINCES: GeoUnit[] = [
  { key: 'leg_ha_noi', label: 'Hà Nội', shortLabel: 'Hà Nội', macroRegion: 'bac', lat: 21.0285, lng: 105.8542, mergedInto2025Key: 'vn25_ha_noi', aliases: ['ha noi', 'hanoi', 'son tay', 'ha tay', 'ba vi', 'dong anh', 'soc son', 'gia lam', 'ha dong', 'cau giay', 'hoan kiem', 'ba dinh', 'thanh xuan', 'hoang mai', 'long bien', 'nam tu liem', 'bac tu liem', 'tay ho', 'hai ba trung', 'dong da'] },
  { key: 'leg_hai_phong', label: 'Hải Phòng', shortLabel: 'Hải Phòng', macroRegion: 'bac', lat: 20.8449, lng: 106.6881, mergedInto2025Key: 'vn25_hai_phong', aliases: ['hai phong', 'haiphong', 'do son', 'cat ba', 'thuy nguyen'] },
  { key: 'leg_hai_duong', label: 'Hải Dương', shortLabel: 'Hải Dương', macroRegion: 'bac', lat: 20.9373, lng: 106.3146, mergedInto2025Key: 'vn25_hai_phong', aliases: ['hai duong', 'chi linh', 'kinh mon', 'tu ky', 'cam giang', 'nam sach'] },
  { key: 'leg_quang_ninh', label: 'Quảng Ninh', shortLabel: 'Quảng Ninh', macroRegion: 'bac', lat: 21.0064, lng: 107.2925, mergedInto2025Key: 'vn25_quang_ninh', aliases: ['quang ninh', 'ha long', 'cam pha', 'uong bi', 'mong cai', 'dong trieu', 'van don', 'quang yen'] },
  { key: 'leg_cao_bang', label: 'Cao Bằng', shortLabel: 'Cao Bằng', macroRegion: 'bac', lat: 22.6657, lng: 106.2579, mergedInto2025Key: 'vn25_cao_bang', aliases: ['cao bang', 'trung khanh', 'hoa an'] },
  { key: 'leg_lang_son', label: 'Lạng Sơn', shortLabel: 'Lạng Sơn', macroRegion: 'bac', lat: 21.8537, lng: 106.7615, mergedInto2025Key: 'vn25_lang_son', aliases: ['lang son', 'dong dang', 'huu lung'] },
  { key: 'leg_ha_giang', label: 'Hà Giang', shortLabel: 'Hà Giang', macroRegion: 'bac', lat: 22.8233, lng: 104.9836, mergedInto2025Key: 'vn25_tuyen_quang', aliases: ['ha giang', 'dong van', 'meo vac', 'vi xuyen'] },
  { key: 'leg_tuyen_quang', label: 'Tuyên Quang', shortLabel: 'Tuyên Quang', macroRegion: 'bac', lat: 21.8236, lng: 105.2142, mergedInto2025Key: 'vn25_tuyen_quang', aliases: ['tuyen quang', 'son duong', 'chiem hoa'] },
  { key: 'leg_lao_cai', label: 'Lào Cai', shortLabel: 'Lào Cai', macroRegion: 'bac', lat: 22.4809, lng: 103.9755, mergedInto2025Key: 'vn25_lao_cai', aliases: ['lao cai', 'sa pa', 'sapa', 'bao thang'] },
  { key: 'leg_yen_bai', label: 'Yên Bái', shortLabel: 'Yên Bái', macroRegion: 'bac', lat: 21.7168, lng: 104.8986, mergedInto2025Key: 'vn25_lao_cai', aliases: ['yen bai', 'nghia lo', 'luc yen', 'van yen'] },
  { key: 'leg_dien_bien', label: 'Điện Biên', shortLabel: 'Điện Biên', macroRegion: 'bac', lat: 21.386, lng: 103.023, mergedInto2025Key: 'vn25_dien_bien', aliases: ['dien bien', 'dien bien phu', 'muong lay'] },
  { key: 'leg_lai_chau', label: 'Lai Châu', shortLabel: 'Lai Châu', macroRegion: 'bac', lat: 22.3964, lng: 103.4582, mergedInto2025Key: 'vn25_lai_chau', aliases: ['lai chau', 'phong tho'] },
  { key: 'leg_son_la', label: 'Sơn La', shortLabel: 'Sơn La', macroRegion: 'bac', lat: 21.3256, lng: 103.9188, mergedInto2025Key: 'vn25_son_la', aliases: ['son la', 'moc chau', 'mai son', 'thuan chau'] },
  { key: 'leg_thai_nguyen', label: 'Thái Nguyên', shortLabel: 'Thái Nguyên', macroRegion: 'bac', lat: 21.5942, lng: 105.8482, mergedInto2025Key: 'vn25_thai_nguyen', aliases: ['thai nguyen', 'song cong', 'pho yen', 'dai tu'] },
  { key: 'leg_bac_kan', label: 'Bắc Kạn', shortLabel: 'Bắc Kạn', macroRegion: 'bac', lat: 22.147, lng: 105.8348, mergedInto2025Key: 'vn25_thai_nguyen', aliases: ['bac kan', 'bac can', 'ba be'] },
  { key: 'leg_phu_tho', label: 'Phú Thọ', shortLabel: 'Phú Thọ', macroRegion: 'bac', lat: 21.3227, lng: 105.402, mergedInto2025Key: 'vn25_phu_tho', aliases: ['phu tho', 'viet tri', 'lam thao', 'thanh son'] },
  { key: 'leg_vinh_phuc', label: 'Vĩnh Phúc', shortLabel: 'Vĩnh Phúc', macroRegion: 'bac', lat: 21.3089, lng: 105.6049, mergedInto2025Key: 'vn25_phu_tho', aliases: ['vinh phuc', 'vinh yen', 'phuc yen', 'tam dao'] },
  { key: 'leg_hoa_binh', label: 'Hòa Bình', shortLabel: 'Hòa Bình', macroRegion: 'bac', lat: 20.8133, lng: 105.3383, mergedInto2025Key: 'vn25_phu_tho', aliases: ['hoa binh', 'luong son', 'mai chau', 'kim boi'] },
  { key: 'leg_bac_ninh', label: 'Bắc Ninh', shortLabel: 'Bắc Ninh', macroRegion: 'bac', lat: 21.1861, lng: 106.0763, mergedInto2025Key: 'vn25_bac_ninh', aliases: ['bac ninh', 'tu son', 'que vo', 'yen phong', 'thuan thanh'] },
  { key: 'leg_bac_giang', label: 'Bắc Giang', shortLabel: 'Bắc Giang', macroRegion: 'bac', lat: 21.2731, lng: 106.1946, mergedInto2025Key: 'vn25_bac_ninh', aliases: ['bac giang', 'viet yen', 'luc ngan', 'hiep hoa', 'lang giang'] },
  { key: 'leg_hung_yen', label: 'Hưng Yên', shortLabel: 'Hưng Yên', macroRegion: 'bac', lat: 20.6464, lng: 106.0511, mergedInto2025Key: 'vn25_hung_yen', aliases: ['hung yen', 'my hao', 'van giang', 'van lam', 'khoai chau'] },
  { key: 'leg_thai_binh', label: 'Thái Bình', shortLabel: 'Thái Bình', macroRegion: 'bac', lat: 20.4463, lng: 106.3366, mergedInto2025Key: 'vn25_hung_yen', aliases: ['thai binh', 'kien xuong', 'thai thuy', 'dong hung', 'quynh phu', 'tien hai', 'vu thu'] },
  { key: 'leg_ha_nam', label: 'Hà Nam', shortLabel: 'Hà Nam', macroRegion: 'bac', lat: 20.5411, lng: 105.9139, mergedInto2025Key: 'vn25_ninh_binh', aliases: ['ha nam', 'phu ly', 'duy tien', 'kim bang'] },
  { key: 'leg_nam_dinh', label: 'Nam Định', shortLabel: 'Nam Định', macroRegion: 'bac', lat: 20.4388, lng: 106.1621, mergedInto2025Key: 'vn25_ninh_binh', aliases: ['nam dinh', 'hai hau', 'giao thuy', 'xuan truong', 'truc ninh', 'nghia hung', 'y yen', 'vu ban', 'nam truc'] },
  { key: 'leg_ninh_binh', label: 'Ninh Bình', shortLabel: 'Ninh Bình', macroRegion: 'bac', lat: 20.2506, lng: 105.9745, mergedInto2025Key: 'vn25_ninh_binh', aliases: ['ninh binh', 'tam diep', 'hoa lu', 'gia vien', 'kim son', 'yen mo'] },
  { key: 'leg_thanh_hoa', label: 'Thanh Hóa', shortLabel: 'Thanh Hóa', macroRegion: 'trung', lat: 19.8067, lng: 105.7852, mergedInto2025Key: 'vn25_thanh_hoa', aliases: ['thanh hoa', 'sam son', 'bim son', 'nghi son', 'tho xuan', 'hoang hoa', 'quang xuong', 'tinh gia', 'yen dinh', 'trieu son', 'nong cong'] },
  { key: 'leg_nghe_an', label: 'Nghệ An', shortLabel: 'Nghệ An', macroRegion: 'trung', lat: 18.6796, lng: 105.6813, mergedInto2025Key: 'vn25_nghe_an', aliases: ['nghe an', 'tp vinh', 'thanh pho vinh', 'vinh', 'nam dan', 'van an', 'xuan hoa', 'do luong', 'dien chau', 'quynh luu', 'cua lo', 'thai hoa', 'hoang mai', 'hung nguyen', 'nghi loc', 'yen thanh', 'thanh chuong', 'anh son', 'tan ky', 'nghia dan', 'con cuong', 'quy hop', 'quy chau', 'que phong', 'tuong duong', 'ky son'] },
  { key: 'leg_ha_tinh', label: 'Hà Tĩnh', shortLabel: 'Hà Tĩnh', macroRegion: 'trung', lat: 18.3428, lng: 105.9057, mergedInto2025Key: 'vn25_ha_tinh', aliases: ['ha tinh', 'hong linh', 'ky anh', 'huong son', 'duc tho', 'can loc', 'nghi xuan', 'thach ha', 'cam xuyen', 'huong khe', 'loc ha', 'vu quang'] },
  { key: 'leg_quang_binh', label: 'Quảng Bình', shortLabel: 'Quảng Bình', macroRegion: 'trung', lat: 17.4689, lng: 106.6223, mergedInto2025Key: 'vn25_quang_tri', aliases: ['quang binh', 'dong hoi', 'ba don', 'bo trach', 'quang trach', 'le thuy', 'tuyen hoa', 'minh hoa'] },
  { key: 'leg_quang_tri', label: 'Quảng Trị', shortLabel: 'Quảng Trị', macroRegion: 'trung', lat: 16.8163, lng: 107.1003, mergedInto2025Key: 'vn25_quang_tri', aliases: ['quang tri', 'dong ha', 'vinh linh', 'gio linh', 'trieu phong', 'hai lang', 'cam lo', 'huong hoa'] },
  { key: 'leg_hue', label: 'Thừa Thiên Huế', shortLabel: 'Huế', macroRegion: 'trung', lat: 16.4637, lng: 107.5909, mergedInto2025Key: 'vn25_hue', aliases: ['thua thien hue', 'tp hue', 'thanh pho hue', 'tinh hue', 'co do hue', 'hue', 'phu bai', 'huong thuy', 'huong tra', 'phu loc', 'phong dien', 'quang dien', 'a luoi'] },
  { key: 'leg_da_nang', label: 'Đà Nẵng', shortLabel: 'Đà Nẵng', macroRegion: 'trung', lat: 16.0544, lng: 108.2022, mergedInto2025Key: 'vn25_da_nang', aliases: ['da nang', 'danang', 'hai chau', 'son tra', 'ngu hanh son', 'lien chieu', 'hoa vang', 'hoang sa'] },
  { key: 'leg_quang_nam', label: 'Quảng Nam', shortLabel: 'Quảng Nam', macroRegion: 'trung', lat: 15.5736, lng: 108.474, mergedInto2025Key: 'vn25_da_nang', aliases: ['quang nam', 'hoi an', 'tam ky', 'dien ban', 'duy xuyen', 'thang binh', 'nui thanh', 'dai loc'] },
  { key: 'leg_quang_ngai', label: 'Quảng Ngãi', shortLabel: 'Quảng Ngãi', macroRegion: 'trung', lat: 15.1214, lng: 108.8044, mergedInto2025Key: 'vn25_quang_ngai', aliases: ['quang ngai', 'duc pho', 'binh son', 'son tinh', 'mo duc', 'tu nghia', 'ly son'] },
  { key: 'leg_kon_tum', label: 'Kon Tum', shortLabel: 'Kon Tum', macroRegion: 'trung', lat: 14.3545, lng: 108.0076, mergedInto2025Key: 'vn25_quang_ngai', aliases: ['kon tum', 'kontum', 'ngoc hoi', 'dak ha', 'mang den'] },
  { key: 'leg_binh_dinh', label: 'Bình Định', shortLabel: 'Bình Định', macroRegion: 'trung', lat: 13.782, lng: 109.2197, mergedInto2025Key: 'vn25_gia_lai', aliases: ['binh dinh', 'quy nhon', 'an nhon', 'hoai nhon', 'phu cat', 'tay son', 'tuy phuoc'] },
  { key: 'leg_gia_lai', label: 'Gia Lai', shortLabel: 'Gia Lai', macroRegion: 'trung', lat: 13.9833, lng: 108.0005, mergedInto2025Key: 'vn25_gia_lai', aliases: ['gia lai', 'pleiku', 'an khe', 'ayun pa', 'chu se', 'chu prong'] },
  { key: 'leg_phu_yen', label: 'Phú Yên', shortLabel: 'Phú Yên', macroRegion: 'trung', lat: 13.0955, lng: 109.3209, mergedInto2025Key: 'vn25_dak_lak', aliases: ['phu yen', 'tuy hoa', 'song cau', 'dong hoa', 'tuy an', 'son hoa'] },
  { key: 'leg_dak_lak', label: 'Đắk Lắk', shortLabel: 'Đắk Lắk', macroRegion: 'trung', lat: 12.6667, lng: 108.05, mergedInto2025Key: 'vn25_dak_lak', aliases: ['dak lak', 'daklak', 'dac lac', 'buon ma thuot', 'bmt', 'buon ho', 'krong pac', 'krong ana', 'krong buk', 'krong bong', 'krong nang', 'cu mgar', 'ea kar', 'ea hleo', 'ea sup', 'cu kuin', 'hoa dong'] },
  { key: 'leg_khanh_hoa', label: 'Khánh Hòa', shortLabel: 'Khánh Hòa', macroRegion: 'trung', lat: 12.2388, lng: 109.1967, mergedInto2025Key: 'vn25_khanh_hoa', aliases: ['khanh hoa', 'nha trang', 'cam ranh', 'ninh hoa', 'dien khanh', 'van ninh', 'cam lam', 'truong sa'] },
  { key: 'leg_ninh_thuan', label: 'Ninh Thuận', shortLabel: 'Ninh Thuận', macroRegion: 'trung', lat: 11.5643, lng: 108.9886, mergedInto2025Key: 'vn25_khanh_hoa', aliases: ['ninh thuan', 'phan rang', 'thap cham', 'ninh hai', 'ninh phuoc'] },
  { key: 'leg_lam_dong', label: 'Lâm Đồng', shortLabel: 'Lâm Đồng', macroRegion: 'trung', lat: 11.9404, lng: 108.4583, mergedInto2025Key: 'vn25_lam_dong', aliases: ['lam dong', 'da lat', 'dalat', 'bao loc', 'duc trong', 'di linh', 'lam ha', 'don duong', 'da huoai'] },
  { key: 'leg_dak_nong', label: 'Đắk Nông', shortLabel: 'Đắk Nông', macroRegion: 'trung', lat: 12.0033, lng: 107.6876, mergedInto2025Key: 'vn25_lam_dong', aliases: ['dak nong', 'gia nghia', 'dak mil', 'cu jut', 'krong no', 'dak rlap'] },
  { key: 'leg_binh_thuan', label: 'Bình Thuận', shortLabel: 'Bình Thuận', macroRegion: 'nam', lat: 10.9289, lng: 108.1021, mergedInto2025Key: 'vn25_lam_dong', aliases: ['binh thuan', 'phan thiet', 'la gi', 'ham thuan', 'tuy phong', 'bac binh', 'tanh linh', 'duc linh', 'phu quy'] },
  { key: 'leg_binh_phuoc', label: 'Bình Phước', shortLabel: 'Bình Phước', macroRegion: 'nam', lat: 11.7512, lng: 106.7235, mergedInto2025Key: 'vn25_dong_nai', aliases: ['binh phuoc', 'dong xoai', 'phuoc long', 'binh long', 'chon thanh', 'loc ninh', 'bu dang', 'bu dop', 'dong phu'] },
  { key: 'leg_dong_nai', label: 'Đồng Nai', shortLabel: 'Đồng Nai', macroRegion: 'nam', lat: 10.9574, lng: 106.8427, mergedInto2025Key: 'vn25_dong_nai', aliases: ['dong nai', 'bien hoa', 'long khanh', 'long thanh', 'nhon trach', 'trang bom', 'xuan loc', 'dinh quan', 'vinh cuu', 'cam my'] },
  { key: 'leg_tay_ninh', label: 'Tây Ninh', shortLabel: 'Tây Ninh', macroRegion: 'nam', lat: 11.310, lng: 106.0983, mergedInto2025Key: 'vn25_tay_ninh', aliases: ['tay ninh', 'hoa thanh', 'trang bang', 'go dau', 'ben cau', 'duong minh chau', 'tan bien'] },
  { key: 'leg_long_an', label: 'Long An', shortLabel: 'Long An', macroRegion: 'nam', lat: 10.5359, lng: 106.4137, mergedInto2025Key: 'vn25_tay_ninh', aliases: ['long an', 'tan an', 'kien tuong', 'ben luc', 'duc hoa', 'can giuoc', 'can duoc'] },
  { key: 'leg_binh_duong', label: 'Bình Dương', shortLabel: 'Bình Dương', macroRegion: 'nam', lat: 11.1631, lng: 106.6669, mergedInto2025Key: 'vn25_tp_hcm', aliases: ['binh duong', 'thu dau mot', 'di an', 'thuan an', 'ben cat', 'tan uyen', 'bau bang', 'dau tieng', 'phu giao'] },
  { key: 'leg_ba_ria_vung_tau', label: 'Bà Rịa – Vũng Tàu', shortLabel: 'BR-VT', macroRegion: 'nam', lat: 10.4114, lng: 107.1362, mergedInto2025Key: 'vn25_tp_hcm', aliases: ['ba ria', 'vung tau', 'ba ria vung tau', 'brvt', 'br-vt', 'long dien', 'dat do', 'chau duc', 'xuyen moc', 'phu my', 'con dao'] },
  { key: 'leg_tp_hcm', label: 'TP. Hồ Chí Minh', shortLabel: 'TP.HCM', macroRegion: 'nam', lat: 10.7769, lng: 106.7009, mergedInto2025Key: 'vn25_tp_hcm', aliases: ['ho chi minh', 'tp hcm', 'tphcm', 'tp.hcm', 'sai gon', 'saigon', 'hcm', 'thu duc', 'binh thanh', 'go vap', 'tan binh', 'tan phu', 'phu nhuan', 'binh tan', 'cu chi', 'hoc mon', 'binh chanh', 'nha be', 'can gio'] },
  { key: 'leg_tien_giang', label: 'Tiền Giang', shortLabel: 'Tiền Giang', macroRegion: 'nam', lat: 10.36, lng: 106.36, mergedInto2025Key: 'vn25_dong_thap', aliases: ['tien giang', 'my tho', 'go cong', 'cai lay', 'cai be'] },
  { key: 'leg_dong_thap', label: 'Đồng Tháp', shortLabel: 'Đồng Tháp', macroRegion: 'nam', lat: 10.457, lng: 105.636, mergedInto2025Key: 'vn25_dong_thap', aliases: ['dong thap', 'cao lanh', 'sa dec', 'hong ngu', 'lap vo', 'lai vung'] },
  { key: 'leg_ben_tre', label: 'Bến Tre', shortLabel: 'Bến Tre', macroRegion: 'nam', lat: 10.2434, lng: 106.3756, mergedInto2025Key: 'vn25_vinh_long', aliases: ['ben tre', 'ba tri', 'mo cay', 'giong trom', 'cho lach'] },
  { key: 'leg_tra_vinh', label: 'Trà Vinh', shortLabel: 'Trà Vinh', macroRegion: 'nam', lat: 9.9347, lng: 106.3453, mergedInto2025Key: 'vn25_vinh_long', aliases: ['tra vinh', 'duyen hai', 'cang long', 'cau ke'] },
  { key: 'leg_vinh_long', label: 'Vĩnh Long', shortLabel: 'Vĩnh Long', macroRegion: 'nam', lat: 10.2537, lng: 105.9722, mergedInto2025Key: 'vn25_vinh_long', aliases: ['vinh long', 'binh minh', 'long ho'] },
  { key: 'leg_an_giang', label: 'An Giang', shortLabel: 'An Giang', macroRegion: 'nam', lat: 10.3864, lng: 105.4352, mergedInto2025Key: 'vn25_an_giang', aliases: ['an giang', 'long xuyen', 'chau doc', 'thoai son', 'tinh bien', 'tri ton'] },
  { key: 'leg_kien_giang', label: 'Kiên Giang', shortLabel: 'Kiên Giang', macroRegion: 'nam', lat: 10.0125, lng: 105.0809, mergedInto2025Key: 'vn25_an_giang', aliases: ['kien giang', 'rach gia', 'ha tien', 'phu quoc', 'giong rieng', 'go quao', 'an bien'] },
  { key: 'leg_can_tho', label: 'Cần Thơ', shortLabel: 'Cần Thơ', macroRegion: 'nam', lat: 10.0452, lng: 105.7469, mergedInto2025Key: 'vn25_can_tho', aliases: ['can tho', 'ninh kieu', 'cai rang', 'binh thuy', 'o mon', 'thot not'] },
  { key: 'leg_hau_giang', label: 'Hậu Giang', shortLabel: 'Hậu Giang', macroRegion: 'nam', lat: 9.7845, lng: 105.4701, mergedInto2025Key: 'vn25_can_tho', aliases: ['hau giang', 'vi thanh', 'nga bay'] },
  { key: 'leg_soc_trang', label: 'Sóc Trăng', shortLabel: 'Sóc Trăng', macroRegion: 'nam', lat: 9.6025, lng: 105.9739, mergedInto2025Key: 'vn25_can_tho', aliases: ['soc trang', 'vinh chau', 'nga nam'] },
  { key: 'leg_bac_lieu', label: 'Bạc Liêu', shortLabel: 'Bạc Liêu', macroRegion: 'nam', lat: 9.2941, lng: 105.7216, mergedInto2025Key: 'vn25_ca_mau', aliases: ['bac lieu', 'gia rai'] },
  { key: 'leg_ca_mau', label: 'Cà Mau', shortLabel: 'Cà Mau', macroRegion: 'nam', lat: 9.1768, lng: 105.1524, mergedInto2025Key: 'vn25_ca_mau', aliases: ['ca mau', 'nam can', 'ngoc hien', 'dam doi', 'cai nuoc', 'u minh'] },
];

/**
 * Overseas Countries (detailed separation instead of a single vague bucket).
 * Avoids ambiguous Vietnamese words like bare "my" (matches Mỹ Đình) or bare "anh" (matches Anh Sơn).
 */
export const OVERSEAS_COUNTRIES: GeoUnit[] = [
  {
    key: 'os_usa',
    label: 'Hoa Kỳ (Mỹ)',
    shortLabel: 'Hoa Kỳ',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'US',
    lat: 37.0902,
    lng: -95.7129,
    aliases: ['hoa ky', 'hop chung quoc', 'nuoc my', 'o my', 'tai my', 'dinh cu my', 'bang california', 'california', 'texas', 'houston', 'dallas', 'orange county', 'san jose', 'seattle', 'new york', 'virginia', 'florida', 'georgia', 'washington', 'united states', 'u.s.a', 'usa'],
  },
  {
    key: 'os_australia',
    label: 'Úc (Australia)',
    shortLabel: 'Úc',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'AU',
    lat: -25.2744,
    lng: 133.7751,
    aliases: ['australia', 'nuoc uc', 'o uc', 'tai uc', 'dinh cu uc', 'sydney', 'melbourne', 'brisbane', 'perth', 'adelaide', 'canberra'],
  },
  {
    key: 'os_germany',
    label: 'CHLB Đức',
    shortLabel: 'Đức',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'DE',
    lat: 51.1657,
    lng: 10.4515,
    aliases: ['germany', 'chlb duc', 'nuoc duc', 'o duc', 'tai duc', 'berlin', 'munich', 'frankfurt', 'hamburg', 'stuttgart'],
  },
  {
    key: 'os_france',
    label: 'Cộng hòa Pháp',
    shortLabel: 'Pháp',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'FR',
    lat: 46.2276,
    lng: 2.2137,
    aliases: ['france', 'nuoc phap', 'o phap', 'tai phap', 'paris', 'lyon', 'marseille', 'toulouse'],
  },
  {
    key: 'os_japan',
    label: 'Nhật Bản',
    shortLabel: 'Nhật Bản',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'JP',
    lat: 36.2048,
    lng: 138.2529,
    aliases: ['nhat ban', 'japan', 'tokyo', 'osaka', 'kyoto', 'nagoya', 'fukuoka', 'yokohama'],
  },
  {
    key: 'os_korea',
    label: 'Hàn Quốc',
    shortLabel: 'Hàn Quốc',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'KR',
    lat: 35.9078,
    lng: 127.7669,
    aliases: ['han quoc', 'korea', 'seoul', 'busan', 'incheon', 'daegu'],
  },
  {
    key: 'os_canada',
    label: 'Canada',
    shortLabel: 'Canada',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'CA',
    lat: 56.1304,
    lng: -106.3468,
    aliases: ['canada', 'toronto', 'vancouver', 'montreal', 'calgary', 'ottawa'],
  },
  {
    key: 'os_uk',
    label: 'Vương quốc Anh',
    shortLabel: 'Anh Quốc',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'GB',
    lat: 55.3781,
    lng: -3.436,
    aliases: ['vuong quoc anh', 'anh quoc', 'nuoc anh', 'o anh', 'tai anh', 'united kingdom', 'england', 'london', 'manchester', 'birmingham'],
  },
  {
    key: 'os_taiwan',
    label: 'Đài Loan',
    shortLabel: 'Đài Loan',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'TW',
    lat: 23.6978,
    lng: 120.9605,
    aliases: ['dai loan', 'taiwan', 'dai bac', 'taipei', 'cao hung', 'kaohsiung', 'dai trung'],
  },
  {
    key: 'os_singapore',
    label: 'Singapore',
    shortLabel: 'Singapore',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'SG',
    lat: 1.3521,
    lng: 103.8198,
    aliases: ['singapore'],
  },
  {
    key: 'os_other',
    label: 'Hải ngoại (Quốc gia khác)',
    shortLabel: 'Hải ngoại khác',
    macroRegion: 'nuoc_ngoai',
    countryCode: 'INTL',
    lat: 16.5,
    lng: 114.2,
    aliases: ['nuoc ngoai', 'hai ngoai', 'chau au', 'ba lan', 'poland', 'sec', 'czech', 'nga', 'russia', 'moscow', 'thai lan', 'thailand', 'lao', 'campuchia', 'malaysia', 'new zealand', 'thuy si', 'ha lan', 'netherlands'],
  },
];

const VN25_BY_KEY = new Map(VIETNAM_34_PROVINCES_2025.map((u) => [u.key, u]));

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const aliasRegexCache = new Map<string, RegExp>();

/**
 * Word-boundary matcher so short tokens never false-match inside unrelated words
 * (e.g., "vinh" won't match "vinhcuu" as a substring, "us" never triggers on "phu", etc.).
 */
export function hasNormalizedAlias(normalizedText: string, alias: string): boolean {
  if (!normalizedText || !alias) return false;
  let re = aliasRegexCache.get(alias);
  if (!re) {
    const cleanAlias = alias.replace(/\s+/g, '\\s+');
    re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(cleanAlias).replace(/\\\\s\\\+/g, '\\s+')}(?:$|[^a-z0-9])`);
    aliasRegexCache.set(alias, re);
  }
  return re.test(normalizedText);
}

/**
 * Matches a location string to its exact legacy 63-province unit OR overseas country,
 * scoring longer & more-specific aliases first so "Quận 1, TP.HCM" or "Hòa Đông, Krông Pắc, Đắk Lắk"
 * always resolves cleanly and unambiguously.
 */
export function matchGeoUnit(
  locationText?: string,
  standard: AdminDivisionStandard = 'vn_2025'
): {
  unit: GeoUnit;
  legacyUnit: GeoUnit;
  matchedAlias: string;
} | null {
  const norm = stripVietnameseDiacritics(locationText ?? '');
  if (!norm) return null;

  // Score domestic legacy 63 provinces first (longer alias = higher specificity; later occurrence in address = higher weight since Vietnamese addresses put Province at the end)
  let bestMatch: { legacyUnit: GeoUnit; alias: string; score: number } | null = null;

  const evaluateCandidates = (list: GeoUnit[], priorityBias: number) => {
    for (const unit of list) {
      const labelBare = stripVietnameseDiacritics(unit.label)
        .replace(/^tp\.?\s+/i, '')
        .replace(/^thanh pho\s+/i, '')
        .replace(/^tinh\s+/i, '')
        .trim();
      const shortBare = stripVietnameseDiacritics(unit.shortLabel)
        .replace(/^tp\.?\s*/i, '')
        .trim();

      for (let idx = 0; idx < unit.aliases.length; idx++) {
        const alias = unit.aliases[idx];
        if (!hasNormalizedAlias(norm, alias)) continue;
        const lastIdx = norm.lastIndexOf(alias);
        // Primary province/city name aliases (index 0 or exact match to bare province name) outrank district/commune aliases
        const isPrimaryProvinceName =
          idx === 0 || alias === labelBare || alias === shortBare || alias === stripVietnameseDiacritics(unit.label);
        const provinceBonus = isPrimaryProvinceName ? 50 : 0;
        // Later position in Vietnamese address ("Xã A, Tỉnh B, TP. C") carries strong weight for current location
        const positionBonus = Math.min(45, Math.max(0, lastIdx) * 0.85);
        const score = priorityBias + provinceBonus + positionBonus + Math.min(20, alias.length);
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { legacyUnit: unit, alias, score };
        }
      }
    }
  };

  // Explicit overseas cues check vs domestic provinces:
  // Evaluate domestic with slight priority bias unless explicit country string is longer/stronger
  evaluateCandidates(VIETNAM_63_LEGACY_PROVINCES, 15);
  evaluateCandidates(OVERSEAS_COUNTRIES, 10);

  // Also check explicit standalone "Mỹ" or "Úc" ONLY if no Vietnamese province matched and string is short / ends with it
  if (!bestMatch) {
    if (/(?:^|,\s*)(?:my|usa|us)(?:\s*$)/i.test(norm)) {
      bestMatch = { legacyUnit: OVERSEAS_COUNTRIES[0], alias: 'my', score: 5 };
    } else if (/(?:^|,\s*)(?:uc)(?:\s*$)/i.test(norm)) {
      bestMatch = { legacyUnit: OVERSEAS_COUNTRIES[1], alias: 'uc', score: 5 };
    }
  }

  if (!bestMatch) return null;

  const matched = bestMatch as { legacyUnit: GeoUnit; alias: string; score: number };
  if (matched.legacyUnit.macroRegion === 'nuoc_ngoai') {
    return {
      unit: matched.legacyUnit,
      legacyUnit: matched.legacyUnit,
      matchedAlias: matched.alias,
    };
  }

  if (standard === 'vn_2025' && matched.legacyUnit.mergedInto2025Key) {
    const unit25 = VN25_BY_KEY.get(matched.legacyUnit.mergedInto2025Key);
    if (unit25) {
      return {
        unit: unit25,
        legacyUnit: matched.legacyUnit,
        matchedAlias: matched.alias,
      };
    }
  }

  return {
    unit: matched.legacyUnit,
    legacyUnit: matched.legacyUnit,
    matchedAlias: matched.alias,
  };
}

export interface ParsedBurialGeo {
  raw: string;
  placeName: string;
  lat: number | null;
  lng: number | null;
  hasExactCoords: boolean;
  hasDirectPin: boolean;
  directUrl: string | null;
  mapsUrl: string;
}

const EMBEDDED_URL_COORDS_PATTERNS = [
  /@(-?\d{1,2}\.\d{3,}),(-?\d{1,3}\.\d{3,})/,
  /[?&](?:q|query|ll|destination)=(-?\d{1,2}\.\d{3,}),(-?\d{1,3}\.\d{3,})/,
  /!3d(-?\d{1,2}\.\d{3,})!4d(-?\d{1,3}\.\d{3,})/,
];

const PLAIN_COORDS_PATTERN = /(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/;

function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Extracts clean cemetery name, exact GPS coordinates (from raw text OR Google Maps URLs),
 * and smart clickable Google Maps URL without ever double-wrapping an existing URL.
 */
export function extractBurialGeoMeta(rawInput?: string): ParsedBurialGeo {
  const split = splitBurialLocation(rawInput);
  if (!split.raw) {
    return {
      raw: '',
      placeName: '',
      lat: null,
      lng: null,
      hasExactCoords: false,
      hasDirectPin: false,
      directUrl: null,
      mapsUrl: '',
    };
  }

  let lat: number | null = null;
  let lng: number | null = null;
  const isHttpUrl = /^https?:\/\//i.test(split.pinPart);

  // 1. Try extracting lat/lng from URL if present
  if (isHttpUrl) {
    for (const pattern of EMBEDDED_URL_COORDS_PATTERNS) {
      const m = split.pinPart.match(pattern);
      if (m) {
        const parsedLat = Number(m[1]);
        const parsedLng = Number(m[2]);
        if (isValidLatLng(parsedLat, parsedLng)) {
          lat = parsedLat;
          lng = parsedLng;
          break;
        }
      }
    }
  }

  // 2. Fallback: extract plain lat, lng from pinPart or raw text
  if (lat === null || lng === null) {
    const m = (split.pinPart || split.raw).match(PLAIN_COORDS_PATTERN);
    if (m) {
      const parsedLat = Number(m[1]);
      const parsedLng = Number(m[2]);
      if (isValidLatLng(parsedLat, parsedLng)) {
        lat = parsedLat;
        lng = parsedLng;
      }
    }
  }

  const hasExactCoords = lat !== null && lng !== null;
  const directUrl = isHttpUrl ? split.pinPart : null;
  const mapsUrl = directUrl
    ? directUrl
    : hasExactCoords
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(split.placeName || split.raw)}`;

  return {
    raw: split.raw,
    placeName: split.placeName,
    lat,
    lng,
    hasExactCoords,
    hasDirectPin: split.hasDirectPin || hasExactCoords,
    directUrl,
    mapsUrl,
  };
}

/**
 * Formats an updated `burialPlace` string that embeds GPS coords or a Google Maps link
 * while strictly staying within `LIMITS.burialPlaceMax` (160 chars) for Firestore safety.
 */
export function formatBurialPlaceWithPin(params: {
  existingBurialPlace?: string;
  customPlaceName?: string;
  lat?: number;
  lng?: number;
  mapsLink?: string;
}): string {
  const split = splitBurialLocation(params.existingBurialPlace);
  const basePlace = (params.customPlaceName ?? split.placeName ?? '').trim();

  let pinToken = '';
  if (params.mapsLink?.trim() && /^https?:\/\//i.test(params.mapsLink.trim())) {
    pinToken = params.mapsLink.trim();
  } else if (
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    isValidLatLng(params.lat, params.lng)
  ) {
    pinToken = `${params.lat.toFixed(6)}, ${params.lng.toFixed(6)}`;
  }

  if (!pinToken) {
    return basePlace.slice(0, LIMITS.burialPlaceMax);
  }
  if (!basePlace) {
    return pinToken.slice(0, LIMITS.burialPlaceMax);
  }

  const sep = ' | ';
  const maxPlaceLen = Math.max(12, LIMITS.burialPlaceMax - sep.length - pinToken.length);
  const clippedPlace = basePlace.length > maxPlaceLen ? `${basePlace.slice(0, maxPlaceLen - 1).trim()}…` : basePlace;
  return `${clippedPlace}${sep}${pinToken}`.slice(0, LIMITS.burialPlaceMax);
}

/**
 * Builds a Google Maps Multi-Stop Directions URL for Tảo mộ (visiting multiple graves in one trip).
 * Supports up to 9 destinations in a single route.
 */
export function buildMultiStopMapsRouteUrl(
  stops: Array<{ placeName: string; lat?: number | null; lng?: number | null }>
): string {
  const validQueries = stops
    .map((s) => {
      if (typeof s.lat === 'number' && typeof s.lng === 'number' && isValidLatLng(s.lat, s.lng)) {
        return `${s.lat.toFixed(6)},${s.lng.toFixed(6)}`;
      }
      return (s.placeName || '').trim();
    })
    .filter(Boolean);

  const uniqueStops: string[] = [];
  const seen = new Set<string>();
  for (const q of validQueries) {
    const key = q.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueStops.push(q);
    }
    if (uniqueStops.length >= 9) break;
  }

  if (uniqueStops.length === 0) return 'https://www.google.com/maps';
  if (uniqueStops.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(uniqueStops[0])}&travelmode=driving`;
  }

  const destination = uniqueStops[uniqueStops.length - 1];
  const waypoints = uniqueStops.slice(0, -1).join('|');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&waypoints=${encodeURIComponent(waypoints)}&travelmode=driving`;
}

/**
 * Builds a clean, respectful Zalo message to share a grave or cemetery location with family.
 */
export function buildZaloBurialShareText(params: {
  clanName: string;
  title: string;
  placeName: string;
  regionLabel?: string;
  memberLines?: string[];
  mapsUrl: string;
}): string {
  const lines: string[] = [
    `📍 VỊ TRÍ MỘ PHẦN — ${params.clanName.toUpperCase()}`,
    `• ${params.title}`,
    `• Địa điểm: ${params.placeName}${params.regionLabel ? ` (${params.regionLabel})` : ''}`,
  ];
  if (params.memberLines && params.memberLines.length > 0) {
    lines.push(`• Phần mộ các vị: ${params.memberLines.slice(0, 6).join('; ')}${params.memberLines.length > 6 ? ` (+${params.memberLines.length - 6} vị khác)` : ''}`);
  }
  lines.push(`• Chỉ đường Google Maps: ${params.mapsUrl}`);
  return lines.join('\n');
}

export interface VietnamSubLocation {
  key: string;
  label: string;
  parent2025Key: string;
  lat: number;
  lng: number;
  aliases: string[];
}

/**
 * High-precision Ward / Commune / Urban Center coordinates inside merged 2025 provinces
 * so zooming into large merged provinces (like TP. Hồ Chí Minh spanning Củ Chi -> Thủ Dầu Một -> P. Vũng Tàu)
 * renders members at their ACTUAL geographic area instead of collapsing everyone onto one downtown dot.
 */
export const VIETNAM_SUB_LOCATIONS: VietnamSubLocation[] = [
  // TP. Hồ Chí Minh (2025: Sài Gòn + Bình Dương + Bà Rịa - Vũng Tàu)
  { key: 'sub_vung_tau', label: 'P. Vũng Tàu, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.346, lng: 107.0843, aliases: ['vung tau', 'p vung tau', 'phuong vung tau', 'tp vung tau', 'tam thang', 'rach dua', 'phuoc thang', 'long son'] },
  { key: 'sub_ba_ria', label: 'P. Bà Rịa, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.4964, lng: 107.1692, aliases: ['ba ria', 'p ba ria', 'phuong ba ria', 'tp ba ria', 'long huong', 'tam long'] },
  { key: 'sub_phu_my_hcm', label: 'P. Phú Mỹ, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.5925, lng: 107.0531, aliases: ['phu my', 'tan phuoc', 'tan hai', 'chau pha', 'my xuan'] },
  { key: 'sub_long_dien', label: 'Long Điền – Đất Đỏ, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.453, lng: 107.232, aliases: ['long dien', 'dat do', 'long hai', 'phuoc hai'] },
  { key: 'sub_chau_duc', label: 'Châu Đức, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.648, lng: 107.245, aliases: ['chau duc', 'ngai giao', 'kim long', 'binh gia'] },
  { key: 'sub_xuyen_moc', label: 'Xuyên Mộc, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.587, lng: 107.456, aliases: ['xuyen moc', 'phuoc buu', 'ho tram', 'binh chau'] },
  { key: 'sub_con_dao', label: 'Đặc khu Côn Đảo, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 8.683, lng: 106.606, aliases: ['con dao'] },
  { key: 'sub_thu_dau_mot', label: 'P. Thủ Dầu Một, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.9804, lng: 106.6519, aliases: ['thu dau mot', 'binh duong', 'phu cuong', 'phu loi', 'hiep thanh'] },
  { key: 'sub_di_an', label: 'P. Dĩ An, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.9068, lng: 106.7694, aliases: ['di an', 'dong hoa di an', 'tan dong hiep'] },
  { key: 'sub_thuan_an', label: 'P. Thuận An, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.905, lng: 106.703, aliases: ['thuan an', 'lai thieu', 'an phu thuan an', 'binh hoa'] },
  { key: 'sub_ben_cat', label: 'P. Bến Cát, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 11.161, lng: 106.594, aliases: ['ben cat', 'my phuoc', 'bau bang', 'dau tieng'] },
  { key: 'sub_tan_uyen', label: 'P. Tân Uyên, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 11.067, lng: 106.794, aliases: ['tan uyen', 'phu giao'] },
  { key: 'sub_thu_duc', label: 'Khu Thủ Đức, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.8494, lng: 106.7717, aliases: ['thu duc', 'linh trung', 'thao dien', 'cat lai', 'long thanh my', 'an khanh'] },
  { key: 'sub_cu_chi', label: 'Xã Củ Chi, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 11.006, lng: 106.514, aliases: ['cu chi', 'hoc mon'] },
  { key: 'sub_can_gio', label: 'Xã Cần Giờ, TP. Hồ Chí Minh', parent2025Key: 'vn25_tp_hcm', lat: 10.411, lng: 106.955, aliases: ['can gio', 'nha be'] },

  // Nghệ An (Quê tổ)
  { key: 'sub_van_an_nam_dan', label: 'Xã Vạn An (Nam Đàn), Nghệ An', parent2025Key: 'vn25_nghe_an', lat: 18.7021, lng: 105.5023, aliases: ['van an', 'nam dan', 'xuan hoa', 'kim lien', 'nam linh', 'nam giang'] },
  { key: 'sub_tp_vinh', label: 'Khu Vinh, Nghệ An', parent2025Key: 'vn25_nghe_an', lat: 18.6796, lng: 105.6813, aliases: ['tp vinh', 'thanh pho vinh', 'vinh', 'truong vinh', 'thanh vinh', 'cua lo', 'hung nguyen'] },
  { key: 'sub_anh_son', label: 'Anh Sơn, Nghệ An', parent2025Key: 'vn25_nghe_an', lat: 18.932, lng: 105.083, aliases: ['anh son'] },
  { key: 'sub_do_luong', label: 'Đô Lương, Nghệ An', parent2025Key: 'vn25_nghe_an', lat: 18.902, lng: 105.311, aliases: ['do luong'] },
  { key: 'sub_dien_chau', label: 'Diễn Châu – Quỳnh Lưu, Nghệ An', parent2025Key: 'vn25_nghe_an', lat: 18.976, lng: 105.6, aliases: ['dien chau', 'quynh luu', 'hoang mai nghe an', 'yen thanh'] },
  { key: 'sub_thanh_chuong', label: 'Thanh Chương, Nghệ An', parent2025Key: 'vn25_nghe_an', lat: 18.782, lng: 105.323, aliases: ['thanh chuong'] },

  // Đắk Lắk (2025: Đắk Lắk + Phú Yên)
  { key: 'sub_buon_ma_thuot', label: 'P. Buôn Ma Thuột, Đắk Lắk', parent2025Key: 'vn25_dak_lak', lat: 12.6667, lng: 108.0378, aliases: ['buon ma thuot', 'bmt', 'cu mgar', 'cu kuin', 'krong ana'] },
  { key: 'sub_krong_pac', label: 'Hòa Đông – Krông Pắc, Đắk Lắk', parent2025Key: 'vn25_dak_lak', lat: 12.695, lng: 108.316, aliases: ['krong pac', 'hoa dong', 'phuoc an', 'ea kar', 'krong bong'] },
  { key: 'sub_buon_ho', label: 'Buôn Hồ – Ea Hleo, Đắk Lắk', parent2025Key: 'vn25_dak_lak', lat: 12.927, lng: 108.268, aliases: ['buon ho', 'krong buk', 'krong nang', 'ea hleo'] },
  { key: 'sub_tuy_hoa', label: 'P. Tuy Hòa (Phú Yên cũ), Đắk Lắk', parent2025Key: 'vn25_dak_lak', lat: 13.0955, lng: 109.3209, aliases: ['phu yen', 'tuy hoa', 'song cau', 'dong hoa phu yen', 'tuy an'] },

  // Lâm Đồng (2025: Lâm Đồng + Đắk Nông + Bình Thuận)
  { key: 'sub_da_lat', label: 'P. Đà Lạt, Lâm Đồng', parent2025Key: 'vn25_lam_dong', lat: 11.9404, lng: 108.4583, aliases: ['da lat', 'dalat', 'duc trong', 'lam ha', 'don duong'] },
  { key: 'sub_bao_loc', label: 'P. Bảo Lộc, Lâm Đồng', parent2025Key: 'vn25_lam_dong', lat: 11.548, lng: 107.807, aliases: ['bao loc', 'di linh', 'da huoai'] },
  { key: 'sub_gia_nghia', label: 'P. Gia Nghĩa (Đắk Nông cũ), Lâm Đồng', parent2025Key: 'vn25_lam_dong', lat: 12.0033, lng: 107.6876, aliases: ['dak nong', 'gia nghia', 'dak mil', 'cu jut', 'krong no', 'dak rlap'] },
  { key: 'sub_phan_thiet', label: 'P. Phan Thiết (Bình Thuận cũ), Lâm Đồng', parent2025Key: 'vn25_lam_dong', lat: 10.9289, lng: 108.1021, aliases: ['binh thuan', 'phan thiet', 'la gi', 'ham thuan', 'tuy phong', 'bac binh', 'tanh linh', 'duc linh'] },

  // Đồng Nai (2025: Đồng Nai + Bình Phước)
  { key: 'sub_bien_hoa', label: 'P. Biên Hòa, Đồng Nai', parent2025Key: 'vn25_dong_nai', lat: 10.9574, lng: 106.8427, aliases: ['bien hoa', 'trang bom', 'vinh cuu', 'nhon trach'] },
  { key: 'sub_long_thanh', label: 'Long Thành – Long Khánh, Đồng Nai', parent2025Key: 'vn25_dong_nai', lat: 10.862, lng: 107.09, aliases: ['long thanh', 'long khanh', 'xuan loc', 'cam my', 'dinh quan'] },
  { key: 'sub_dong_xoai', label: 'P. Đồng Xoài (Bình Phước cũ), Đồng Nai', parent2025Key: 'vn25_dong_nai', lat: 11.535, lng: 106.899, aliases: ['binh phuoc', 'dong xoai', 'phuoc long', 'binh long', 'chon thanh', 'loc ninh', 'bu dang'] },

  // Đà Nẵng (2025: Đà Nẵng + Quảng Nam)
  { key: 'sub_hoi_an', label: 'Hội An – Tam Kỳ (Quảng Nam cũ), Đà Nẵng', parent2025Key: 'vn25_da_nang', lat: 15.72, lng: 108.39, aliases: ['quang nam', 'hoi an', 'tam ky', 'dien ban', 'duy xuyen', 'thang binh', 'nui thanh'] },

  // Ninh Bình (2025: Ninh Bình + Nam Định + Hà Nam)
  { key: 'sub_hai_hau', label: 'Hải Hậu – Xuân Trường (Nam Định cũ), Ninh Bình', parent2025Key: 'vn25_ninh_binh', lat: 20.245, lng: 106.318, aliases: ['hai hau', 'xuan truong', 'giao thuy', 'truc ninh'] },
  { key: 'sub_nam_dinh_city', label: 'P. Nam Định, Ninh Bình', parent2025Key: 'vn25_ninh_binh', lat: 20.4388, lng: 106.1621, aliases: ['nam dinh', 'vu ban', 'y yen', 'nam truc'] },
  { key: 'sub_phu_ly', label: 'P. Phủ Lý (Hà Nam cũ), Ninh Bình', parent2025Key: 'vn25_ninh_binh', lat: 20.5411, lng: 105.9139, aliases: ['ha nam', 'phu ly', 'duy tien', 'kim bang'] },

  // Quảng Trị (2025: Quảng Trị + Quảng Bình)
  { key: 'sub_dong_hoi', label: 'P. Đồng Hới (Quảng Bình cũ), Quảng Trị', parent2025Key: 'vn25_quang_tri', lat: 17.4689, lng: 106.6223, aliases: ['quang binh', 'dong hoi', 'ba don', 'bo trach', 'le thuy'] },

  // Khánh Hòa (2025: Khánh Hòa + Ninh Thuận)
  { key: 'sub_phan_rang', label: 'P. Phan Rang (Ninh Thuận cũ), Khánh Hòa', parent2025Key: 'vn25_khanh_hoa', lat: 11.5643, lng: 108.9886, aliases: ['ninh thuan', 'phan rang', 'thap cham'] },

  // Cần Thơ (2025: Cần Thơ + Hậu Giang + Sóc Trăng)
  { key: 'sub_soc_trang', label: 'P. Sóc Trăng, TP. Cần Thơ', parent2025Key: 'vn25_can_tho', lat: 9.6025, lng: 105.9739, aliases: ['soc trang', 'vinh chau', 'nga nam'] },
  { key: 'sub_vi_thanh', label: 'P. Vị Thanh (Hậu Giang cũ), TP. Cần Thơ', parent2025Key: 'vn25_can_tho', lat: 9.7845, lng: 105.4701, aliases: ['hau giang', 'vi thanh', 'nga bay'] },

  // An Giang (2025: An Giang + Kiên Giang)
  { key: 'sub_phu_quoc', label: 'Đặc khu Phú Quốc, An Giang', parent2025Key: 'vn25_an_giang', lat: 10.227, lng: 103.967, aliases: ['phu quoc'] },
  { key: 'sub_rach_gia', label: 'P. Rạch Giá (Kiên Giang cũ), An Giang', parent2025Key: 'vn25_an_giang', lat: 10.0125, lng: 105.0809, aliases: ['kien giang', 'rach gia', 'ha tien'] },

  // Hải Phòng (2025: Hải Phòng + Hải Dương)
  { key: 'sub_hai_duong', label: 'P. Hải Dương, TP. Hải Phòng', parent2025Key: 'vn25_hai_phong', lat: 20.9373, lng: 106.3146, aliases: ['hai duong', 'chi linh', 'kinh mon'] },

  // Tây Ninh (2025: Tây Ninh + Long An)
  { key: 'sub_tan_an', label: 'P. Tân An (Long An cũ), Tây Ninh', parent2025Key: 'vn25_tay_ninh', lat: 10.5359, lng: 106.4137, aliases: ['long an', 'tan an', 'ben luc', 'duc hoa', 'can giuoc'] },

  // Gia Lai (2025: Gia Lai + Bình Định)
  { key: 'sub_quy_nhon', label: 'P. Quy Nhơn (Bình Định cũ), Gia Lai', parent2025Key: 'vn25_gia_lai', lat: 13.782, lng: 109.2197, aliases: ['binh dinh', 'quy nhon', 'an nhon', 'hoai nhon'] },
];

export interface ParsedLivingLocation {
  raw: string;
  displayLabel: string;
  lat: number | null;
  lng: number | null;
  hasCustomCoords: boolean;
}

/**
 * Strips any embedded `| lat, lng` or `| https://...` pin metadata so text UI
 * (ProfileView, Directory, QuickProfileDrawer, Search) always shows clean Vietnamese location text.
 */
export function formatCleanLocationLabel(rawInput?: string): string {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return '';
  const withoutUrl = raw.replace(/\s*[|—–-]\s*https?:\/\/\S+/gi, '').replace(/https?:\/\/\S+/gi, '');
  const withoutCoords = withoutUrl
    .replace(/\s*[|—–-]\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g, '')
    .replace(/\(\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)/g, '');
  const cleaned = withoutCoords
    .replace(/^[\s|—–\-,;]+/, '')
    .replace(/[\s|—–\-,;]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || raw;
}

/**
 * Parses a living member's `province` field (which may store 2-tier `"P. Vũng Tàu, TP. Hồ Chí Minh"`
 * and optional area coords `"P. Vũng Tàu, TP. Hồ Chí Minh | 10.3460,107.0843"`).
 */
export function parseLivingLocationMeta(rawInput?: string): ParsedLivingLocation {
  const raw = String(rawInput ?? '').trim();
  if (!raw) {
    return { raw: '', displayLabel: '', lat: null, lng: null, hasCustomCoords: false };
  }
  const m = raw.match(PLAIN_COORDS_PATTERN);
  let lat: number | null = null;
  let lng: number | null = null;
  if (m) {
    const pLat = Number(m[1]);
    const pLng = Number(m[2]);
    if (isValidLatLng(pLat, pLng)) {
      lat = pLat;
      lng = pLng;
    }
  }
  return {
    raw,
    displayLabel: formatCleanLocationLabel(raw),
    lat,
    lng,
    hasCustomCoords: lat !== null && lng !== null,
  };
}

/**
 * Formats a living member's 2-tier location (`Phường/Xã, Tỉnh/TP`) + optional privacy-safe area coords
 * strictly within `LIMITS.provinceMax` (80 chars) for Firestore rules compatibility.
 */
export function formatLivingLocationWithPin(params: {
  wardOrArea?: string;
  provinceName?: string;
  fullLabel?: string;
  lat?: number | null;
  lng?: number | null;
  includeCoords?: boolean;
}): string {
  const combinedLabel = (
    params.fullLabel?.trim() ||
    [params.wardOrArea?.trim(), params.provinceName?.trim()].filter(Boolean).join(', ')
  ).trim();

  const cleanLabel = formatCleanLocationLabel(combinedLabel);
  const shouldEmbed =
    params.includeCoords !== false &&
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    isValidLatLng(params.lat, params.lng);

  if (!shouldEmbed) {
    return cleanLabel.slice(0, LIMITS.provinceMax);
  }

  // Round to 4 decimals (~11m area center; compact 17 chars to stay well within 80-char provinceMax)
  const coordToken = `${params.lat!.toFixed(4)},${params.lng!.toFixed(4)}`;
  if (!cleanLabel) return coordToken.slice(0, LIMITS.provinceMax);

  const sep = ' | ';
  const maxLabelLen = Math.max(12, LIMITS.provinceMax - sep.length - coordToken.length);
  const clippedLabel =
    cleanLabel.length > maxLabelLen ? `${cleanLabel.slice(0, maxLabelLen - 1).trim()}…` : cleanLabel;
  return `${clippedLabel}${sep}${coordToken}`.slice(0, LIMITS.provinceMax);
}

/**
 * Matches a location string to a detailed sub-location (Ward / Commune / Former City) when available.
 */
export function matchSubLocation(locationText?: string): VietnamSubLocation | null {
  const norm = stripVietnameseDiacritics(formatCleanLocationLabel(locationText));
  if (!norm) return null;
  let best: { item: VietnamSubLocation; score: number } | null = null;
  for (const item of VIETNAM_SUB_LOCATIONS) {
    for (const alias of item.aliases) {
      if (!hasNormalizedAlias(norm, alias)) continue;
      const score = alias.length * 3 + Math.max(0, norm.lastIndexOf(alias)) * 0.2;
      if (!best || score > best.score) {
        best = { item, score };
      }
    }
  }
  return best?.item ?? null;
}

export interface PlaceSearchSuggestion {
  label: string;
  detail: string;
  lat: number;
  lng: number;
  source: 'local' | 'osm';
}

/**
 * Searches Vietnamese Wards/Communes/Provinces: combines instant offline local matches
 * with live OpenStreetMap Nominatim results (free, zero API key, Vietnam-scoped).
 */
export async function searchVietnamPlaces(query: string): Promise<PlaceSearchSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const qNorm = stripVietnameseDiacritics(q);

  const localResults: PlaceSearchSuggestion[] = [];
  for (const sub of VIETNAM_SUB_LOCATIONS) {
    const hay = stripVietnameseDiacritics(`${sub.label} ${sub.aliases.join(' ')}`);
    if (hay.includes(qNorm) || sub.aliases.some((a) => qNorm.includes(a))) {
      localResults.push({
        label: sub.label,
        detail: 'Khu vực Phường/Xã (tọa độ chuẩn nội bộ)',
        lat: sub.lat,
        lng: sub.lng,
        source: 'local',
      });
    }
  }
  for (const prov of VIETNAM_34_PROVINCES_2025) {
    const hay = stripVietnameseDiacritics(`${prov.label} ${prov.shortLabel}`);
    if (hay.includes(qNorm)) {
      localResults.push({
        label: prov.label,
        detail: prov.mergedFromLabels
          ? `Tỉnh/TP 2025 (gồm: ${prov.mergedFromLabels.join(', ')})`
          : 'Tỉnh/TP Việt Nam (2025)',
        lat: prov.lat,
        lng: prov.lng,
        source: 'local',
      });
    }
  }

  // Live OSM Nominatim lookup for any of Vietnam's 3,321 wards/communes/cemeteries
  const osmResults: PlaceSearchSuggestion[] = [];
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timeoutId);
    if (res.ok) {
      const json = (await res.json()) as Array<{
        display_name?: string;
        lat?: string;
        lon?: string;
      }>;
      for (const item of json) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!isValidLatLng(lat, lng) || !item.display_name) continue;
        const parts = item.display_name
          .split(',')
          .map((p) => p.trim())
          .filter((p) => p && !/^việt nam$/i.test(p) && !/^\d{5,6}$/.test(p));
        const shortTitle = parts.slice(0, 3).join(', ') || item.display_name;
        osmResults.push({
          label: shortTitle,
          detail: item.display_name,
          lat,
          lng,
          source: 'osm',
        });
      }
    }
  } catch {
    // Offline or timeout — gracefully return local results only
  }

  // Deduplicate close points
  const combined: PlaceSearchSuggestion[] = [];
  for (const candidate of [...osmResults, ...localResults]) {
    const duplicate = combined.some(
      (existing) =>
        Math.hypot(existing.lat - candidate.lat, existing.lng - candidate.lng) < 0.015 &&
        stripVietnameseDiacritics(existing.label) === stripVietnameseDiacritics(candidate.label)
    );
    if (!duplicate) combined.push(candidate);
    if (combined.length >= 7) break;
  }
  return combined;
}

export interface LivingAreaPin {
  key: string;
  label: string;
  parentRegionKey: string;
  parentRegionLabel: string;
  lat: number;
  lng: number;
  hasCustomOrWardCoords: boolean;
  members: Member[];
}

export interface EnhancedMapRegionSummary {
  unit: GeoUnit;
  livingMembers: Member[];
  burialMembers: Member[];
  hometownMembers: Member[];
  /** Distinct legacy province names represented inside this 2025 unit */
  legacySubLabels: string[];
  /** Count of exact GPS-pinned graves in this region */
  pinnedBurialCount: number;
  totalCount: number;
}

export interface GroupedCemeterySite {
  groupKey: string;
  displayName: string;
  regionKey: string;
  regionLabel: string;
  legacyRegionLabel?: string;
  lat: number | null;
  lng: number | null;
  hasExactCoords: boolean;
  hasDirectPin: boolean;
  mapsUrl: string;
  members: Array<{
    member: Member;
    geo: ParsedBurialGeo;
    lunarLabel: string;
  }>;
  variants: string[];
}

export interface MigrationArc {
  id: string;
  fromUnit: GeoUnit;
  toUnit: GeoUnit;
  memberCount: number;
  minGen: number;
  maxGen: number;
  branches: string[];
}

export interface UnmappedGeoMember {
  member: Member;
  kind: 'living' | 'burial';
  reason: string;
}

export interface EnhancedClanMapAggregation {
  standard: AdminDivisionStandard;
  domesticRegions: EnhancedMapRegionSummary[];
  overseasRegions: EnhancedMapRegionSummary[];
  allRegions: EnhancedMapRegionSummary[];
  /** Sub-region / Ward-Commune pins for zoomed-in map display (e.g. P. Vũng Tàu vs Thủ Dầu Một vs Sài Gòn) */
  livingAreaPins: LivingAreaPin[];
  cemeteryGroups: GroupedCemeterySite[];
  exactGravePins: Array<{
    member: Member;
    geo: ParsedBurialGeo;
    regionLabel: string;
    lunarLabel: string;
  }>;
  originUnit: GeoUnit;
  migrationArcs: MigrationArc[];
  unmappedMembers: UnmappedGeoMember[];
  totalMappedLiving: number;
  totalMappedBurials: number;
  totalExactPinnedGraves: number;
}

function normalizeExtraBurialKey(rawPlace: string): string {
  const base = makeBurialGroupKey(rawPlace);
  return base
    .replace(/\b(an tang|chôn|chon|cat|khu vuc|nhan dan|cong vien|hoa vien|tinh|huyen|thanh pho|tp)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || base;
}

export function aggregateEnhancedClanMap(params: {
  members: Member[];
  standard: AdminDivisionStandard;
  ancestralHallAddress?: string;
  lineageMap?: Record<string, LineageInfo>;
  generationRange?: 'all' | 'early' | 'modern';
  branchFilter?: string;
}): EnhancedClanMapAggregation {
  const {
    members,
    standard,
    ancestralHallAddress,
    lineageMap = {},
    generationRange = 'all',
    branchFilter = 'all',
  } = params;

  const active = members.filter((m) => !m.isDeleted);

  const regionMap = new Map<
    string,
    {
      unit: GeoUnit;
      livingMembers: Member[];
      burialMembers: Member[];
      hometownMembers: Member[];
      legacyLabelSet: Set<string>;
      pinnedBurialCount: number;
    }
  >();

  const ensureRegion = (unit: GeoUnit) => {
    const existing = regionMap.get(unit.key);
    if (existing) return existing;
    const created = {
      unit,
      livingMembers: [] as Member[],
      burialMembers: [] as Member[],
      hometownMembers: [] as Member[],
      legacyLabelSet: new Set<string>(),
      pinnedBurialCount: 0,
    };
    regionMap.set(unit.key, created);
    return created;
  };

  const livingAreaMap = new Map<string, LivingAreaPin>();

  const cemeteryMap = new Map<
    string,
    {
      groupKey: string;
      displayName: string;
      regionKey: string;
      regionLabel: string;
      legacyRegionLabel?: string;
      lat: number | null;
      lng: number | null;
      hasExactCoords: boolean;
      hasDirectPin: boolean;
      mapsUrl: string;
      members: Array<{ member: Member; geo: ParsedBurialGeo; lunarLabel: string }>;
      variantSet: Set<string>;
    }
  >();

  const exactGravePins: EnhancedClanMapAggregation['exactGravePins'] = [];
  const unmappedMembers: UnmappedGeoMember[] = [];

  // Track earliest ancestors' hometown to infer Clan Origin if ancestralHallAddress is absent
  const originVotes = new Map<string, { unit: GeoUnit; score: number }>();

  for (const m of active) {
    const effGen = lineageMap[m.id]?.effectiveDoi ?? m.generation ?? 99;
    const homeMatch = matchGeoUnit(m.hometown, standard);
    if (homeMatch) {
      const bucket = ensureRegion(homeMatch.unit);
      bucket.hometownMembers.push(m);
      if (homeMatch.legacyUnit.label !== homeMatch.unit.label) {
        bucket.legacyLabelSet.add(homeMatch.legacyUnit.label);
      }
      if (homeMatch.unit.macroRegion !== 'nuoc_ngoai') {
        const genWeight = Math.max(1, 20 - Math.min(18, effGen));
        const cur = originVotes.get(homeMatch.unit.key);
        originVotes.set(homeMatch.unit.key, {
          unit: homeMatch.unit,
          score: (cur?.score ?? 0) + genWeight,
        });
      }
    }

    if (m.isLiving) {
      const livingMeta = parseLivingLocationMeta(m.province);
      const cleanProv = livingMeta.displayLabel;
      const locMatch =
        matchGeoUnit(cleanProv, standard) ??
        matchGeoUnit(m.birthPlace, standard) ??
        homeMatch;

      if (locMatch) {
        const bucket = ensureRegion(locMatch.unit);
        bucket.livingMembers.push(m);
        if (locMatch.legacyUnit.label !== locMatch.unit.label) {
          bucket.legacyLabelSet.add(locMatch.legacyUnit.label);
        }

        // Build precise Ward/Commune sub-location pin for domestic living members
        if (locMatch.unit.macroRegion !== 'nuoc_ngoai') {
          const subMatch =
            matchSubLocation(cleanProv) ??
            matchSubLocation(m.birthPlace) ??
            matchSubLocation(m.hometown);

          let pinKey: string;
          let pinLabel: string;
          let pinLat: number;
          let pinLng: number;
          let hasWardCoords = false;

          if (livingMeta.hasCustomCoords && livingMeta.lat !== null && livingMeta.lng !== null) {
            // Group nearby custom-pinned area coords within ~1km grid cell
            const gridKey = `${livingMeta.lat.toFixed(2)}_${livingMeta.lng.toFixed(2)}`;
            pinKey = `custom_${locMatch.unit.key}_${gridKey}`;
            pinLabel = cleanProv || locMatch.unit.label;
            pinLat = livingMeta.lat;
            pinLng = livingMeta.lng;
            hasWardCoords = true;
          } else if (subMatch && (standard === 'legacy_63' || subMatch.parent2025Key === locMatch.unit.key)) {
            pinKey = `sub_${subMatch.key}`;
            pinLabel = subMatch.label;
            pinLat = subMatch.lat;
            pinLng = subMatch.lng;
            hasWardCoords = true;
          } else if (locMatch.legacyUnit.key !== locMatch.unit.key) {
            // Legacy province inside merged 2025 unit keeps its real centroid when zoomed in!
            pinKey = `leg_${locMatch.legacyUnit.key}`;
            pinLabel = `${locMatch.legacyUnit.label} (${locMatch.unit.shortLabel})`;
            pinLat = locMatch.legacyUnit.lat;
            pinLng = locMatch.legacyUnit.lng;
            hasWardCoords = true;
          } else {
            pinKey = `prov_${locMatch.unit.key}`;
            pinLabel = locMatch.unit.label;
            pinLat = locMatch.unit.lat;
            pinLng = locMatch.unit.lng;
          }

          const existingPin = livingAreaMap.get(pinKey);
          if (existingPin) {
            existingPin.members.push(m);
          } else {
            livingAreaMap.set(pinKey, {
              key: pinKey,
              label: pinLabel,
              parentRegionKey: locMatch.unit.key,
              parentRegionLabel: locMatch.unit.label,
              lat: pinLat,
              lng: pinLng,
              hasCustomOrWardCoords: hasWardCoords,
              members: [m],
            });
          }
        }
      } else {
        const hasAnyText = Boolean(cleanProv || m.birthPlace?.trim() || m.hometown?.trim());
        unmappedMembers.push({
          member: m,
          kind: 'living',
          reason: hasAnyText
            ? `Chưa nhận diện được tỉnh từ "${(cleanProv || m.hometown || m.birthPlace || '').trim()}"`
            : 'Chưa ghi Phường/Xã hoặc Tỉnh/Thành',
        });
      }
    } else {
      const burialText = (m.burialPlace ?? '').trim();
      const burialGeo = extractBurialGeoMeta(burialText);
      const locMatch =
        matchGeoUnit(burialGeo.placeName || burialText, standard) ??
        matchGeoUnit(formatCleanLocationLabel(m.province), standard) ??
        homeMatch;

      const lunarLabel = formatLunarDateLabel(m.lunarMemorialDate, Boolean(m.isLunarLeapDeath));

      if (locMatch) {
        const bucket = ensureRegion(locMatch.unit);
        bucket.burialMembers.push(m);
        if (burialGeo.hasExactCoords) {
          bucket.pinnedBurialCount += 1;
        }
        if (locMatch.legacyUnit.label !== locMatch.unit.label) {
          bucket.legacyLabelSet.add(locMatch.legacyUnit.label);
        }
      } else {
        unmappedMembers.push({
          member: m,
          kind: 'burial',
          reason: burialText
            ? `Chưa rõ tỉnh của nơi an táng "${burialGeo.placeName || burialText}"`
            : 'Chưa ghi Nơi an táng & Quê quán',
        });
      }

      if (burialGeo.hasExactCoords) {
        exactGravePins.push({
          member: m,
          geo: burialGeo,
          regionLabel: locMatch?.unit.label ?? (formatCleanLocationLabel(m.province) || 'Chưa rõ tỉnh'),
          lunarLabel,
        });
      }

      if (burialText) {
        const gKey = `${locMatch?.unit.key ?? 'unknown'}__${normalizeExtraBurialKey(burialGeo.placeName || burialText)}`;
        const existingSite = cemeteryMap.get(gKey);
        if (existingSite) {
          existingSite.members.push({ member: m, geo: burialGeo, lunarLabel });
          existingSite.variantSet.add(burialGeo.placeName || burialText);
          if (burialGeo.placeName.length > existingSite.displayName.length && burialGeo.placeName.length <= 85) {
            existingSite.displayName = burialGeo.placeName;
          }
          if (!existingSite.hasExactCoords && burialGeo.hasExactCoords) {
            existingSite.lat = burialGeo.lat;
            existingSite.lng = burialGeo.lng;
            existingSite.hasExactCoords = true;
            existingSite.hasDirectPin = true;
            existingSite.mapsUrl = burialGeo.mapsUrl;
          } else if (!existingSite.hasDirectPin && burialGeo.hasDirectPin) {
            existingSite.hasDirectPin = true;
            existingSite.mapsUrl = burialGeo.mapsUrl;
          }
        } else {
          cemeteryMap.set(gKey, {
            groupKey: gKey,
            displayName: burialGeo.placeName || burialText,
            regionKey: locMatch?.unit.key ?? '',
            regionLabel: locMatch?.unit.label ?? (formatCleanLocationLabel(m.province) || 'Chưa phân tỉnh'),
            legacyRegionLabel:
              locMatch && locMatch.legacyUnit.label !== locMatch.unit.label
                ? locMatch.legacyUnit.label
                : undefined,
            lat: burialGeo.lat ?? locMatch?.unit.lat ?? null,
            lng: burialGeo.lng ?? locMatch?.unit.lng ?? null,
            hasExactCoords: burialGeo.hasExactCoords,
            hasDirectPin: burialGeo.hasDirectPin,
            mapsUrl: burialGeo.mapsUrl,
            members: [{ member: m, geo: burialGeo, lunarLabel }],
            variantSet: new Set([burialGeo.placeName || burialText]),
          });
        }
      }
    }
  }

  // Build sorted regions
  const allRegions: EnhancedMapRegionSummary[] = Array.from(regionMap.values())
    .map((r) => ({
      unit: r.unit,
      livingMembers: r.livingMembers.sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
      burialMembers: r.burialMembers.sort((a, b) => a.generation - b.generation || a.fullName.localeCompare(b.fullName, 'vi')),
      hometownMembers: r.hometownMembers,
      legacySubLabels: Array.from(r.legacyLabelSet).sort((a, b) => a.localeCompare(b, 'vi')),
      pinnedBurialCount: r.pinnedBurialCount,
      totalCount: r.livingMembers.length + r.burialMembers.length,
    }))
    .filter((r) => r.totalCount > 0)
    .sort((a, b) => b.totalCount - a.totalCount || a.unit.label.localeCompare(b.unit.label, 'vi'));

  const domesticRegions = allRegions.filter((r) => r.unit.macroRegion !== 'nuoc_ngoai');
  const overseasRegions = allRegions.filter((r) => r.unit.macroRegion === 'nuoc_ngoai');
  const livingAreaPins = Array.from(livingAreaMap.values()).sort(
    (a, b) => b.members.length - a.members.length || a.label.localeCompare(b.label, 'vi')
  );

  const cemeteryGroups: GroupedCemeterySite[] = Array.from(cemeteryMap.values())
    .map((s) => ({
      groupKey: s.groupKey,
      displayName: s.displayName,
      regionKey: s.regionKey,
      regionLabel: s.regionLabel,
      legacyRegionLabel: s.legacyRegionLabel,
      lat: s.lat,
      lng: s.lng,
      hasExactCoords: s.hasExactCoords,
      hasDirectPin: s.hasDirectPin,
      mapsUrl: s.mapsUrl,
      members: s.members.sort((a, b) => a.member.generation - b.member.generation || a.member.fullName.localeCompare(b.member.fullName, 'vi')),
      variants: Array.from(s.variantSet),
    }))
    .sort(
      (a, b) =>
        Number(b.hasExactCoords) - Number(a.hasExactCoords) ||
        b.members.length - a.members.length ||
        a.displayName.localeCompare(b.displayName, 'vi')
    );

  // Determine Ancestral Origin Unit (Quê tổ)
  const hallMatch = matchGeoUnit(ancestralHallAddress, standard);
  const topOriginVote = Array.from(originVotes.values()).sort((a, b) => b.score - a.score)[0]?.unit;
  const fallbackNgheAn =
    (standard === 'vn_2025'
      ? VIETNAM_34_PROVINCES_2025.find((u) => u.key === 'vn25_nghe_an')
      : VIETNAM_63_LEGACY_PROVINCES.find((u) => u.key === 'leg_nghe_an')) ?? VIETNAM_34_PROVINCES_2025[0];
  const originUnit =
    hallMatch && hallMatch.unit.macroRegion !== 'nuoc_ngoai'
      ? hallMatch.unit
      : topOriginVote ?? fallbackNgheAn;

  // Compute Migration Arcs (filtered by generationRange & branchFilter)
  const allGens = active.map((m) => lineageMap[m.id]?.effectiveDoi ?? m.generation).filter((g) => Number.isFinite(g) && g > 0);
  const maxGenObserved = allGens.length > 0 ? Math.max(...allGens) : 15;
  const genCutoff = Math.max(1, maxGenObserved - 3);

  const arcBuckets = new Map<
    string,
    { toUnit: GeoUnit; count: number; minGen: number; maxGen: number; branchSet: Set<string> }
  >();

  for (const m of active) {
    const effGen = lineageMap[m.id]?.effectiveDoi ?? m.generation ?? 1;
    if (generationRange === 'early' && effGen >= genCutoff) continue;
    if (generationRange === 'modern' && effGen < genCutoff) continue;

    const branchLabel = (m.branch || '').trim();
    if (branchFilter !== 'all' && branchLabel !== branchFilter) continue;

    const destMatch = m.isLiving
      ? matchGeoUnit(formatCleanLocationLabel(m.province), standard) ??
        matchGeoUnit(m.birthPlace, standard) ??
        matchGeoUnit(m.hometown, standard)
      : matchGeoUnit(m.burialPlace, standard) ??
        matchGeoUnit(formatCleanLocationLabel(m.province), standard) ??
        matchGeoUnit(m.hometown, standard);

    if (!destMatch || destMatch.unit.key === originUnit.key) continue;

    const existing = arcBuckets.get(destMatch.unit.key);
    if (existing) {
      existing.count += 1;
      existing.minGen = Math.min(existing.minGen, effGen);
      existing.maxGen = Math.max(existing.maxGen, effGen);
      if (branchLabel) existing.branchSet.add(branchLabel);
    } else {
      arcBuckets.set(destMatch.unit.key, {
        toUnit: destMatch.unit,
        count: 1,
        minGen: effGen,
        maxGen: effGen,
        branchSet: new Set(branchLabel ? [branchLabel] : []),
      });
    }
  }

  const migrationArcs: MigrationArc[] = Array.from(arcBuckets.values())
    .sort((a, b) => b.count - a.count)
    .map((b) => ({
      id: `${originUnit.key}__${b.toUnit.key}`,
      fromUnit: originUnit,
      toUnit: b.toUnit,
      memberCount: b.count,
      minGen: b.minGen,
      maxGen: b.maxGen,
      branches: Array.from(b.branchSet).slice(0, 4),
    }));

  return {
    standard,
    domesticRegions,
    overseasRegions,
    allRegions,
    livingAreaPins,
    cemeteryGroups,
    exactGravePins,
    originUnit,
    migrationArcs,
    unmappedMembers: unmappedMembers.sort(
      (a, b) => a.member.generation - b.member.generation || a.member.fullName.localeCompare(b.member.fullName, 'vi')
    ),
    totalMappedLiving: allRegions.reduce((s, r) => s + r.livingMembers.length, 0),
    totalMappedBurials: allRegions.reduce((s, r) => s + r.burialMembers.length, 0),
    totalExactPinnedGraves: exactGravePins.length,
  };
}
