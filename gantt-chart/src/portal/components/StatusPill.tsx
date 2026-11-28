export type PillTone = 'blue' | 'green' | 'teal' | 'amber' | 'red' | 'purple' | 'gray';

export function projectStatusTone(status?: string | null): PillTone {
  switch ((status ?? '').trim()) {
    case '进行中':
      return 'green';
    case '筹备中':
      return 'amber';
    case '暂停':
      return 'red';
    case '已完成':
      return 'gray';
    default:
      return 'gray';
  }
}

export function reportProgressTone(progress?: string | null): PillTone {
  switch ((progress ?? '').trim()) {
    case '已完成正式报告':
      return 'green';
    case '已发申办方审核':
      return 'blue';
    case '已完成草稿':
      return 'teal';
    default:
      return 'gray';
  }
}

export function StatusPill({
  label,
  tone = 'gray',
  dot = false,
}: {
  label: string;
  tone?: PillTone;
  dot?: boolean;
}) {
  return (
    <span className={`cr-pill ${tone}`}>
      {dot && <span className="cr-pill-dot" />}
      {label}
    </span>
  );
}
