/**
 * @copyright 2013 Sonia Keys
 * @copyright 2016 commenthol
 * @license MIT
 * @module julian
 */
/**
 * Julian: Chapter 7, Julian day.
 */

import base from './base.js'
import sexa from './sexagesimal.js'
import deltat from './deltat.js'

const int = Math.trunc

/** 1582-10-05 Julian Date is 1st Gregorian Date (1582-10-15) */
export const GREGORIAN0JD = 2299160.5

const DAYS_OF_YEAR = [0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
const SECS_OF_DAY = 86400 // 24 * 60 * 60

/** @typedef {{year: number, month: number, day: number}} CalendarDateParts */
/** @typedef {{month: number, day: number}} CalendarMonthDay */

/**
 * Base class for CalendarJulian and CalendarGregorian
 * Respects the start of the Gregorian Calendar at `GREGORIAN0JD`
 */
export class Calendar {
  /**
   * @param {number|Date} [year] - If `Date` is given then year, month, day is taken from that. Shortcut to `new Calendar().fromDate(date)`
   * @param {number} [month]
   * @param {number} [day]
   */
  constructor(year, month = 1, day = 1) {
    if (year instanceof Date) {
      this.fromDate(year)
    } else {
      this.year = year
      this.month = month
      this.day = day
    }
  }

  /** @returns {{year: number, month: number, day: number}} Calendar date components. */
  getDate() {
    return {
      year: this.year,
      month: this.month,
      day: Math.floor(this.day)
    }
  }

  /** @returns {{hour: number, minute: number, second: number, millisecond: number}} UTC time components. */
  getTime() {
    const t = new sexa.Time(this.day * SECS_OF_DAY)
    const [neg, h, m, _s] = t.toHMS() // eslint-disable-line no-unused-vars
    let [s, ms] = base.modf(_s)
    ms = Math.trunc(ms * 1000)
    return {
      hour: h % 24,
      minute: m,
      second: s,
      millisecond: ms
    }
  }

  /** @returns {string} Calendar date and time in ISO 8601 format. */
  toISOString() {
    const { year, month, day } = this.getDate()
    const { hour, minute, second, millisecond } = this.getTime()
    return (
      `${pad(year, 4)}-${pad(month)}-${pad(day)}T` +
      `${pad(hour)}:${pad(minute)}:${pad(second)}.${pad(millisecond, 3)}Z`
    )
  }

  /** @returns {boolean} Whether this date is in the Gregorian calendar. */
  isGregorian() {
    return isCalendarGregorian(this.year, this.month, this.day)
  }

  /**
   * Note: Take care for dates < GREGORIAN0JD as `date` is always within the
   * proleptic Gregorian Calender
   * @param {Date} date - Proleptic Gregorian date.
   * @returns {this} This calendar, updated from the date.
   */
  fromDate(date) {
    this.year = date.getUTCFullYear()
    this.month = date.getUTCMonth() + 1
    const day = date.getUTCDate()
    const hour = date.getUTCHours()
    const minute = date.getUTCMinutes()
    const second = date.getUTCSeconds()
    const ms = date.getMilliseconds()
    this.day = day + (hour + (minute + (second + ms / 1000) / 60) / 60) / 24
    return this
  }

  /**
   * Note: Take care for dates < GREGORIAN0JD as `date` is always within the
   * proleptic Gregorian Calender
   * @returns {Date} proleptic Gregorian date
   */
  toDate() {
    // setUTCFullYear keeps the years 0-99 (Date.UTC maps them to 1900-1999);
    // the day fraction is added in ms, so a day below 1 (e.g. after
    // `fromJDE`) rolls back into the previous month or year
    const date = new Date(0)
    date.setUTCFullYear(this.year, this.month - 1, 1)
    return new Date(date.getTime() + Math.round((this.day - 1) * 86400000))
  }

  /**
   * converts a calendar date to decimal year
   * @returns {number} decimal year
   */
  toYear() {
    const [d, f] = base.modf(this.day) // eslint-disable-line no-unused-vars
    const n = this.dayOfYear() - 1 + f
    const days = this.isLeapYear() ? 366 : 365
    const decYear = this.year + n / days
    return decYear
  }

  /**
   * converts a decimal year to a calendar date
   * @param {number} year - Decimal year.
   * @returns {this} This calendar, updated from the decimal year.
   */
  fromYear(year) {
    const [y, f] = base.modf(year)
    this.year = y
    const leap = this.isLeapYear()
    const dayOfYear = 1 + base.round(f * (leap ? 366 : 365), 5)
    const { month, day } = DayOfYearToCalendar(dayOfYear, leap)
    this.month = month
    this.day = day
    return this
  }

  /** @returns {boolean} Whether the current calendar year is a leap year. */
  isLeapYear() {
    if (this.isGregorian()) {
      return LeapYearGregorian(this.year)
    } else {
      return LeapYearJulian(this.year)
    }
  }

  /** @returns {number} Julian day for this calendar date. */
  toJD() {
    return CalendarToJD(this.year, this.month, this.day, !this.isGregorian())
  }

  /**
   * Set this calendar date from a Julian day.
   * @param {number} jd - Julian day.
   * @returns {this}
   */
  fromJD(jd) {
    const isJulian = !isJDCalendarGregorian(jd)
    const { year, month, day } = JDToCalendar(jd, isJulian)
    this.year = year
    this.month = month
    this.day = day
    return this
  }

  /**
   * Set this calendar date from a Julian ephemeris day.
   * @param {number} jde - Julian ephemeris day.
   * @returns {this}
   */
  fromJDE(jde) {
    this.fromJD(jde)
    const dT = deltat.deltaT(this.toYear()) // in seconds
    this.day -= dT / 86400
    return this
  }

  /** @returns {number} Julian ephemeris day for this calendar date. */
  toJDE() {
    const dT = deltat.deltaT(this.toYear()) // in seconds
    this.day += dT / 86400
    return this.toJD()
  }

  /**
   * Set date to midnight UTC.
   * @returns {this} This calendar, with time set to midnight.
   */
  midnight() {
    this.day = Math.floor(this.day)
    return this
  }

  /**
   * Set date to noon UTC.
   * @returns {this} This calendar, with time set to noon.
   */
  noon() {
    this.day = Math.floor(this.day) + 0.5
    return this
  }

  /**
   * @param {boolean} td - If true, convert from TD to UT; otherwise convert from UT to TD.
   * @returns {this} This calendar, updated for ΔT.
   */
  deltaT(td) {
    const dT = deltat.deltaT(this.toYear()) // in seconds
    if (td) {
      this.day -= dT / 86400
    } else {
      this.day += dT / 86400
    }
    return this
  }

  /** @returns {number} Day of the week as an integer in the range 0-6. */
  dayOfWeek() {
    return DayOfWeek(this.toJD())
  }

  /** @returns {number} Day number within the current year. */
  dayOfYear() {
    if (this.isGregorian()) {
      return DayOfYearGregorian(this.year, this.month, this.day)
    } else {
      return DayOfYearJulian(this.year, this.month, this.day)
    }
  }
}

export class CalendarJulian extends Calendar {
  /** @returns {number} Julian day for this Julian calendar date. */
  toJD() {
    return CalendarJulianToJD(this.year, this.month, this.day)
  }

  /**
   * Set this Julian calendar date from a Julian day.
   * @param {number} jd - Julian day.
   * @returns {this}
   */
  fromJD(jd) {
    const { year, month, day } = JDToCalendarJulian(jd)
    this.year = year
    this.month = month
    this.day = day
    return this
  }

  /** @returns {boolean} Whether the Julian year is a leap year. */
  isLeapYear() {
    return LeapYearJulian(this.year)
  }

  /** @returns {number} Day number within the Julian year. */
  dayOfYear() {
    return DayOfYearJulian(this.year, this.month, this.day)
  }

  /**
   * toGregorian converts a Julian calendar date to a year, month, and day
   * in the Gregorian calendar.
   * @returns {CalendarGregorian}
   */
  toGregorian() {
    const jd = this.toJD()
    return new CalendarGregorian().fromJD(jd)
  }
}

export class CalendarGregorian extends Calendar {
  /** @returns {number} Julian day for this Gregorian calendar date. */
  toJD() {
    return CalendarGregorianToJD(this.year, this.month, this.day)
  }

  /**
   * Set this Gregorian calendar date from a Julian day.
   * @param {number} jd - Julian day.
   * @returns {this}
   */
  fromJD(jd) {
    const { year, month, day } = JDToCalendarGregorian(jd)
    this.year = year
    this.month = month
    this.day = day
    return this
  }

  /** @returns {boolean} Whether the Gregorian year is a leap year. */
  isLeapYear() {
    return LeapYearGregorian(this.year)
  }

  /** @returns {number} Day number within the Gregorian year. */
  dayOfYear() {
    return DayOfYearGregorian(this.year, this.month, this.day)
  }

  /*
   * toJulian converts a Gregorian calendar date to a year, month, and day
   * in the Julian calendar.
   * @returns {CalendarJulian}
   */
  toJulian() {
    const jd = this.toJD()
    return new CalendarJulian().fromJD(jd)
  }
}

// -----------------------------------------------------------------------------

/**
 * base conversion from calendar date to julian day
 * @param {number} y - Calendar year.
 * @param {number} m - Month number (1-12).
 * @param {number} d - Day of month, possibly fractional.
 * @param {boolean} isJulian - Whether to use the Julian calendar.
 * @returns {number} Julian day.
 */
export function CalendarToJD(y, m, d, isJulian) {
  let b = 0
  if (m < 3) {
    y--
    m += 12
  }
  if (!isJulian) {
    const a = base.floorDiv(y, 100)
    b = 2 - a + base.floorDiv(a, 4)
  }
  // (7.1) p. 61
  const jd =
    base.floorDiv(36525 * int(y + 4716), 100) +
    (base.floorDiv(306 * (m + 1), 10) + b) +
    d -
    1524.5
  return jd
}

/**
 * CalendarGregorianToJD converts a Gregorian year, month, and day of month
 * to Julian day.
 *
 * Negative years are valid, back to JD 0.  The result is not valid for
 * dates before JD 0.
 * @param {number} y - year (int)
 * @param {number} m - month (int)
 * @param {number} d - day (float)
 * @returns {number} jd - Julian day (float)
 */
export function CalendarGregorianToJD(y, m, d) {
  return CalendarToJD(y, m, d, false)
}

/**
 * CalendarJulianToJD converts a Julian year, month, and day of month to Julian day.
 *
 * Negative years are valid, back to JD 0.  The result is not valid for
 * dates before JD 0.
 * @param {number} y - year (int)
 * @param {number} m - month (int)
 * @param {number} d - day (float)
 * @returns {number} jd - Julian day (float)
 */
export function CalendarJulianToJD(y, m, d) {
  return CalendarToJD(y, m, d, true)
}

/**
 * LeapYearJulian returns true if year y in the Julian calendar is a leap year.
 * @param {number} y - year (int)
 * @returns {boolean} true if leap year in Julian Calendar
 */
export function LeapYearJulian(y) {
  return y % 4 === 0
}

/**
 * LeapYearGregorian returns true if year y in the Gregorian calendar is a leap year.
 * @param {number} y - year (int)
 * @returns {boolean} true if leap year in Gregorian Calendar
 */
export function LeapYearGregorian(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

/**
 * JDToCalendar returns the calendar date for the given jd.
 *
 * Note that this function returns a date in either the Julian or Gregorian
 * Calendar, as appropriate.
 * @param {number} jd - Julian day (float)
 * @param {boolean} isJulian - set true for Julian Calendar, otherwise Gregorian is used
 * @returns {CalendarDateParts} Calendar year, month, and day.
 */
export function JDToCalendar(jd, isJulian) {
  const [z, f] = base.modf(jd + 0.5)
  let a = z
  if (!isJulian) {
    const α = base.floorDiv(z * 100 - 186721625, 3652425)
    a = z + 1 + α - base.floorDiv(α, 4)
  }
  const b = a + 1524
  const c = base.floorDiv(b * 100 - 12210, 36525)
  const d = base.floorDiv(36525 * c, 100)
  const e = int(base.floorDiv((b - d) * 1e4, 306001))
  // compute return values
  let year
  let month
  const day = int(b - d) - base.floorDiv(306001 * e, 1e4) + f
  if (e === 14 || e === 15) {
    month = e - 13
  } else {
    month = e - 1
  }
  if (month < 3) {
    year = int(c) - 4715
  } else {
    year = int(c) - 4716
  }
  return { year, month, day }
}

/**
 * JDToCalendarGregorian returns the calendar date for the given jd in the Gregorian Calendar.
 *
 * @param {number} jd - Julian day (float)
 * @returns {CalendarDateParts} Calendar year, month, and day.
 */
export function JDToCalendarGregorian(jd) {
  return JDToCalendar(jd, false)
}

/**
 * JDToCalendarJulian returns the calendar date for the given jd in the Julian Calendar.
 *
 * @param {number} jd - Julian day (float)
 * @returns {CalendarDateParts} Calendar year, month, and day.
 */
export function JDToCalendarJulian(jd) {
  return JDToCalendar(jd, true)
}

/**
 * isJDCalendarGregorian tests if Julian day `jd` falls into the Gregorian calendar
 * @param {number} jd - Julian day (float)
 * @returns {boolean} true for Gregorian, false for Julian calendar
 */
export function isJDCalendarGregorian(jd) {
  return jd >= GREGORIAN0JD
}

/**
 * isCalendarGregorian tests if date falls into the Gregorian calendar
 * @param {number} year - julian/gregorian year
 * @param {number} [month] - month of julian/gregorian year
 * @param {number} [day] - day of julian/gregorian year
 * @returns {boolean} true for Gregorian, false for Julian calendar
 */
export function isCalendarGregorian(year, month = 1, day = 1) {
  return (
    year > 1582 ||
    (year === 1582 && month > 10) ||
    (year === 1582 && month === 10 && day >= 15)
  )
}

/**
 * JDToDate converts a Julian day `jd` to a Date Object (Gregorian Calendar)
 *
 * Note: Javascript uses the the ISO-8601 calendar, which is a proleptic Gregorian
 * calendar, i.e. it acts as if this calendar was always in effect, even before
 * its year of introduction in 1582. Therefore dates between 1582-10-05 and
 * 1582-10-14 exists.
 *
 * @param {number} jd - Julian day (float)
 * @returns {Date}
 */
export function JDToDate(jd) {
  return new CalendarGregorian().fromJD(jd).toDate()
}

/**
 * DateToJD converts a proleptic Gregorian Date into a Julian day `jd`
 * @param {Date} date
 * @returns {number} jd - Julian day (float)
 */
export function DateToJD(date) {
  return new CalendarGregorian().fromDate(date).toJD()
}

/**
 * JDEToDate converts a Julian ephemeris day `jde` to a Date Object (Gregorian Calendar)
 * To obtain "Universal Time" (UT) from "Dynamical Time" (TD) the correction ΔT (in seconds) gets applied
 * ```
 * UT = TD - ΔT
 * ```
 * If your use case does not require such accuracy converting `jde` using `JDToDate` is fine.
 *
 * Note: Javascript uses the the ISO-8601 calendar, which is a proleptic Gregorian
 * calendar, i.e. it acts as if this calendar was always in effect, even before
 * its year of introduction in 1582. Therefore dates between 1582-10-05 and
 * 1582-10-14 exists.
 *
 * @param {number} jde - Julian ephemeris day
 * @returns {Date} Javascript Date Object
 */
export function JDEToDate(jde) {
  return new CalendarGregorian().fromJDE(jde).toDate()
}

/**
 * DateToJDE converts a Date Object (Gregorian Calendar) to a Julian ephemeris day `jde`
 * To obtain "Dynamical Time" (TD) from "Universal Time" (UT) the correction ΔT (in seconds) gets applied
 * ```
 * TD = UT + ΔT
 * ```
 * If your use case does not require such accuracy converting `Date` using `DateToJD` is fine.
 *
 * @param {Date} date - Javascript Date Object
 * @returns {number} jde - Julian ephemeris day (float)
 */
export function DateToJDE(date) {
  return new CalendarGregorian().fromDate(date).toJDE()
}

/**
 * converts Modified Julian Day `mjd` to Julian Day `jd`
 * @param {Number} mjd - Modified Julian Day
 * @returns {Number} jd - Julian Day
 */
export function MJDToJD(mjd) {
  return mjd + base.JMod
}

/**
 * converts Julian Day `jd` to Modified Julian Day `mjd`
 * The MJD sometimes appear when mentioning orbital elements of artificial satellites.
 * Contrary to JD the MJD begins at Greenwich mean midnight.
 * @param {Number} jd - Julian Day
 * @returns {Number} mjd - Modified Julian Day MJD
 */
export function JDToMJD(jd) {
  return jd - base.JMod
}

/**
 * DayOfWeek determines the day of the week for a given JD.
 *
 * The value returned is an integer in the range 0 to 6, where 0 represents
 * Sunday.  This is the same convention followed in the time package of the
 * Javascript standard library.
 * @param {number} jd - Julian day (float)
 * @returns {number} (int) 0 == sunday; ...; 6 == saturday
 */
export function DayOfWeek(jd) {
  return int(jd + 1.5) % 7
}

/**
 * DayOfYearGregorian computes the day number within the year of the Gregorian
 * calendar.
 * @param {number} y - year (int)
 * @param {number} m - month (int)
 * @param {number} d - day (float)
 * @returns {number} day of year
 */
export function DayOfYearGregorian(y, m, d) {
  return DayOfYear(y, m, int(d), LeapYearGregorian(y))
}

/**
 * DayOfYearJulian computes the day number within the year of the Julian
 * calendar.
 * @param {number} y - year (int)
 * @param {number} m - month (int)
 * @param {number} d - day (float)
 * @returns {number} day of year
 */
export function DayOfYearJulian(y, m, d) {
  return DayOfYear(y, m, int(d), LeapYearJulian(y))
}

/**
 * number of days in the year before the first day of the month
 * @private
 * @param {number} m - Month number.
 * @param {boolean} leap - Whether the calendar year is a leap year.
 * @returns {number} Number of days.
 */
function daysBeforeMonth(m, leap) {
  return DAYS_OF_YEAR[m] + (leap && m > 2 ? 1 : 0)
}

/**
 * DayOfYear computes the day number within the year.
 *
 * This form of the function is not specific to the Julian or Gregorian
 * calendar, but you must tell it whether the year is a leap year.
 * @param {number} _y - Calendar year (unused; leap status is provided separately).
 * @param {number} m - Month number.
 * @param {number} d - Day of month.
 * @param {boolean} leap - Whether the calendar year is a leap year.
 * @returns {number} Day number within the year.
 */
export function DayOfYear(_y, m, d, leap) {
  return daysBeforeMonth(m, leap) + int(d)
}

/**
 * DayOfYearToCalendar returns the calendar month and day for a given
 * day of year and leap year status.
 * @param {number} n - day of year (int)
 * @param {boolean} leap - set `true` if `y` is leap year
 * @returns {CalendarMonthDay} Calendar month and day.
 */
export function DayOfYearToCalendar(n, leap) {
  let month = 12
  while (month > 1 && daysBeforeMonth(month, leap) + 1 > n) {
    month--
  }
  const day = n - daysBeforeMonth(month, leap)
  return { month, day }
}

/**
 * DayOfYearToCalendarGregorian returns the calendar month and day for a given
 * day of year.
 * @param {number} year
 * @param {number} n - day of year (int)
 * @returns {CalendarGregorian} { (int) year, (int) month, (float) day }
 */
export function DayOfYearToCalendarGregorian(year, n) {
  const { month, day } = DayOfYearToCalendar(n, LeapYearGregorian(year))
  return new CalendarGregorian(year, month, day)
}

/**
 * DayOfYearToCalendarJulian returns the calendar month and day for a given
 * day of year.
 * @param {number} year
 * @param {number} n - day of year (int)
 * @returns {CalendarJulian} { (int) year, (int) month, (float) day }
 */
export function DayOfYearToCalendarJulian(year, n) {
  const { month, day } = DayOfYearToCalendar(n, LeapYearJulian(year))
  return new CalendarJulian(year, month, day)
}

function pad(num, len) {
  len = len || 2
  const neg = num < 0 ? '-' : ''
  num = Math.abs(num)
  const padded = '0000' + num
  return neg + padded.substr(padded.length - len, len)
}

export default {
  GREGORIAN0JD,
  Calendar,
  CalendarJulian,
  CalendarGregorian,
  CalendarToJD,
  CalendarGregorianToJD,
  CalendarJulianToJD,
  LeapYearJulian,
  LeapYearGregorian,
  JDToCalendar,
  JDToCalendarGregorian,
  JDToCalendarJulian,
  isJDCalendarGregorian,
  isCalendarGregorian,
  JDToDate,
  DateToJD,
  JDEToDate,
  DateToJDE,
  MJDToJD,
  JDToMJD,
  DayOfWeek,
  DayOfYearGregorian,
  DayOfYearJulian,
  DayOfYear,
  DayOfYearToCalendar,
  DayOfYearToCalendarGregorian,
  DayOfYearToCalendarJulian
}
