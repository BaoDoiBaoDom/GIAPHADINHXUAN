/**
 * Vietnamese Astronomical Lunar Calendar (Âm lịch Việt Nam — GMT+7)
 * Exact port of Hồ Ngọc Đức's astronomical algorithm (parity with legacy GAS `Lunar.js`).
 */

const PI = Math.PI;

export interface LunarDateParts {
  day: number;
  month: number;
  year: number;
  leap: boolean;
}

export interface SolarDateParts {
  day: number;
  month: number;
  year: number;
}

export interface NextLunarOccurrence {
  solarDay: number;
  solarMonth: number;
  solarYear: number;
  lunarDay: number;
  lunarMonth: number;
  lunarYear: number;
  isLeapActual: boolean;
  usedLeapFallback: boolean;
  clampedTo29: boolean;
  daysUntil: number;
  solarFormatted: string;
}

function INT(d: number): number {
  return Math.floor(d);
}

/**
 * Compute Julian Day Number from Gregorian/Julian calendar date.
 */
export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

/**
 * Convert Julian Day Number back to calendar date [day, month, year].
 */
export function jdToDate(jd: number): [number, number, number] {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);
  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);
  return [day, month, year];
}

function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  return Jd1 + C1 - deltat;
}

function getNewMoonDay(k: number, timeZone: number): number {
  return INT(newMoon(k) + 0.5 + timeZone / 24);
}

function sunLongitude(jdn: number): number {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = L0 + DL;
  L = L * dr;
  L = L - PI * 2 * INT(L / (PI * 2));
  return L;
}

function getSunLongitude(dayNumber: number, timeZone: number): number {
  return INT((sunLongitude(dayNumber - 0.5 - timeZone / 24) / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

/**
 * Convert solar (Gregorian) date to Vietnamese lunar date (default GMT+7).
 */
export function convertSolar2Lunar(
  dd: number,
  mm: number,
  yy: number,
  timeZone = 7
): LunarDateParts {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth = lunarMonth - 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    leap: lunarLeap,
  };
}

/**
 * Convert Vietnamese lunar date to solar (Gregorian) date (default GMT+7).
 * Returns null if the requested leap month does not exist in that lunar year.
 */
export function convertLunar2Solar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = false,
  timeZone = 7
): SolarDateParts | null {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  let off = lunarMonth - 11;
  if (off < 0) {
    off += 12;
  }
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) {
      leapMonth += 12;
    }
    if (lunarLeap && lunarMonth !== leapMonth) {
      return null;
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  } else if (lunarLeap) {
    return null;
  }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  const monthStart = getNewMoonDay(k + off, timeZone);
  const [day, month, year] = jdToDate(monthStart + lunarDay - 1);
  return { day, month, year };
}

export function formatSolarDateVn(day: number, month: number, year?: number): string {
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return year ? `${dd}/${mm}/${year}` : `${dd}/${mm}`;
}

/**
 * Computes the next solar occurrence of an annual Vietnamese lunar date (day/month)
 * on or after `referenceDate` (GMT+7).
 * - Automatically handles 29-day months when day === 30 (clamps to 29 per Vietnamese giỗ custom).
 * - Gracefully falls back to non-leap month when `isLeap` is requested in a non-leap year.
 */
export function nextLunarOccurrence(
  lunarDay: number,
  lunarMonth: number,
  isLeap = false,
  referenceDate: Date = new Date(),
  timeZone = 7
): NextLunarOccurrence | null {
  const safeMonth = Math.min(12, Math.max(1, Math.round(lunarMonth || 1)));
  const safeDay = Math.min(30, Math.max(1, Math.round(lunarDay || 1)));

  const refJd = jdFromDate(
    referenceDate.getDate(),
    referenceDate.getMonth() + 1,
    referenceDate.getFullYear()
  );
  const refLunar = convertSolar2Lunar(
    referenceDate.getDate(),
    referenceDate.getMonth() + 1,
    referenceDate.getFullYear(),
    timeZone
  );

  for (const candLunarYear of [
    refLunar.year - 1,
    refLunar.year,
    refLunar.year + 1,
    refLunar.year + 2,
  ]) {
    let usedLeapFallback = false;
    let isLeapActual = isLeap;
    let clampedTo29 = false;

    let solar = convertLunar2Solar(safeDay, safeMonth, candLunarYear, isLeap, timeZone);
    if (!solar && isLeap) {
      solar = convertLunar2Solar(safeDay, safeMonth, candLunarYear, false, timeZone);
      usedLeapFallback = true;
      isLeapActual = false;
    }
    if (!solar) continue;

    // Verify 30th day didn't overflow into the 1st of the next lunar month (29-day month)
    if (safeDay === 30) {
      const verify = convertSolar2Lunar(solar.day, solar.month, solar.year, timeZone);
      if (verify.month !== safeMonth || verify.day !== 30) {
        const clamped = convertLunar2Solar(29, safeMonth, candLunarYear, isLeapActual, timeZone);
        if (clamped) {
          solar = clamped;
          clampedTo29 = true;
        }
      }
    }

    const candJd = jdFromDate(solar.day, solar.month, solar.year);
    const daysUntil = candJd - refJd;
    if (daysUntil >= 0) {
      return {
        solarDay: solar.day,
        solarMonth: solar.month,
        solarYear: solar.year,
        lunarDay: clampedTo29 ? 29 : safeDay,
        lunarMonth: safeMonth,
        lunarYear: candLunarYear,
        isLeapActual,
        usedLeapFallback,
        clampedTo29,
        daysUntil,
        solarFormatted: formatSolarDateVn(solar.day, solar.month, solar.year),
      };
    }
  }

  return null;
}
