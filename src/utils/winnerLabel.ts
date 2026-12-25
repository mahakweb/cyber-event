export interface WinnerLabelInput {
  rank?: number;
  question_id?: number | null;
  question_number?: number | null;
  prize_title?: string | null;
}

/**
 * Formats the winner position badge using the admin-configured prefix (default: "سوال")
 * instead of hardcoding "رتبه". Uses question_number when available and prefix references a question.
 */
export function formatWinnerBadge(winner: WinnerLabelInput, labelPrefix?: string | null): string {
  const prefix = (labelPrefix ?? '').trim() || 'سوال';
  const refersToQuestion = prefix.includes('سوال') || prefix.includes('سؤال');
  const num =
    refersToQuestion && typeof winner.question_number === 'number' && winner.question_number > 0
      ? winner.question_number
      : Number(winner.rank || winner.question_number || 1);
  return `${prefix} ${num}`;
}

export function maskMiddleThreeMobile(mobile: string): string {
  const safe = String(mobile || '').trim();
  if (!safe) return '***';
  if (safe.includes('*')) return safe;
  if (safe.length < 8) return '***';
  return `${safe.slice(0, 4)}***${safe.slice(-4)}`;
}
