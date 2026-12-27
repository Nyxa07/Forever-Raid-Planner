import { ATTENDANCE_LABELS, type Attendance } from '@frp/shared';
import { Badge } from '../ui.tsx';

const TONES = { present: 'ok', maybe: 'accent', absent: 'neutral' } as const;

export function AttendanceBadge({ attendance }: { attendance: Attendance }) {
  return <Badge tone={TONES[attendance]}>{ATTENDANCE_LABELS[attendance]}</Badge>;
}
