/**
 * 生年月日と学校区分から、入学・卒業年月の「候補」を計算する。
 * 候補は表示用で、本人が確認して「確認して追加」を押すまで登録しない。
 *
 * 日本の学年は 4月2日〜翌年4月1日生まれで区切るため、
 * 1月1日〜4月1日生まれは前の学年（早生まれ）として扱う。
 */

export type SchoolType = 'junior_high' | 'high' | 'technical_college' | 'vocational' | 'junior_college' | 'university' | 'graduate';

export const SCHOOL_TYPES: { value: SchoolType; label: string; years: number; startOffset: number }[] = [
  // startOffset は小学校入学年からの年数
  { value: 'junior_high', label: '中学校', years: 3, startOffset: 6 },
  { value: 'high', label: '高等学校', years: 3, startOffset: 9 },
  { value: 'technical_college', label: '高等専門学校', years: 5, startOffset: 9 },
  { value: 'vocational', label: '専門学校', years: 2, startOffset: 12 },
  { value: 'junior_college', label: '短期大学', years: 2, startOffset: 12 },
  { value: 'university', label: '大学', years: 4, startOffset: 12 },
  { value: 'graduate', label: '大学院', years: 2, startOffset: 16 },
];

export type Dob = { year?: number | null; month?: number | null; day?: number | null };

export type EducationSuggestion = {
  start_year: number;
  start_month: number;
  end_year: number;
  end_month: number;
};

const isValidDob = (dob: Dob): dob is { year: number; month: number; day: number } =>
  Number.isInteger(dob.year) && Number.isInteger(dob.month) && Number.isInteger(dob.day)
  && (dob.year as number) >= 1900 && (dob.month as number) >= 1 && (dob.month as number) <= 12
  && (dob.day as number) >= 1 && (dob.day as number) <= 31;

/** 小学校に入学する年（4月）。早生まれ（1/1〜4/1）は誕生年+6、それ以外は+7 */
export function elementaryEntryYear(dob: Dob): number | null {
  if (!isValidDob(dob)) return null;
  const earlyBorn = dob.month < 4 || (dob.month === 4 && dob.day === 1);
  return dob.year + (earlyBorn ? 6 : 7);
}

/**
 * 候補を返す。直前の学校の卒業年月が分かる場合はその年の4月入学を優先する
 * （浪人・留年・編入などで生年月日からの計算とずれるため）。
 */
export function suggestEducation(
  type: SchoolType,
  dob: Dob,
  previousEnd?: { end_year?: number | null; end_month?: number | null } | null,
): EducationSuggestion | null {
  const school = SCHOOL_TYPES.find((item) => item.value === type);
  if (!school) return null;

  let startYear: number | null = null;
  if (previousEnd?.end_year && Number.isInteger(previousEnd.end_year)) {
    startYear = (previousEnd.end_month ?? 3) <= 4 ? previousEnd.end_year : previousEnd.end_year + 1;
  } else {
    const entry = elementaryEntryYear(dob);
    if (entry !== null) startYear = entry + school.startOffset;
  }
  if (startYear === null) return null;

  return { start_year: startYear, start_month: 4, end_year: startYear + school.years, end_month: 3 };
}

/**
 * 学歴の状態。列を増やさないよう degree に印を記録する。
 * （is_current を使うと保存時に卒業予定年月が消えるため、在学中も印で表す）
 */
export type EducationStatus = 'graduated' | 'enrolled' | 'withdrawn';
export const WITHDRAWN_MARK = '中途退学';
export const ENROLLED_MARK = '卒業見込み';

export function educationStatusOf(row: { is_current?: boolean | null; degree?: string | null }): EducationStatus {
  if (row.degree === WITHDRAWN_MARK) return 'withdrawn';
  if (row.degree === ENROLLED_MARK || row.is_current) return 'enrolled';
  return 'graduated';
}

export const EDUCATION_END_LABEL: Record<EducationStatus, string> = {
  graduated: '卒業',
  enrolled: '卒業見込み',
  withdrawn: '中途退学',
};

/** 状態を保存用の degree に変換する */
export const degreeForStatus = (status: EducationStatus) =>
  status === 'withdrawn' ? WITHDRAWN_MARK : status === 'enrolled' ? ENROLLED_MARK : undefined;

/** degree が状態の印かどうか（PDFで「〇〇 卒業見込み 卒業」と重ねないため） */
export const isStatusMark = (degree?: string | null) => degree === WITHDRAWN_MARK || degree === ENROLLED_MARK;
