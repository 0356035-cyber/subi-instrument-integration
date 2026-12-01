import { Space, Tag } from 'antd';
import type {
  SafetyCategoryItem,
  SafetyContinuousRow,
  SafetyToleranceRow,
} from '../api/types';

const GRADE_COLORS: Record<string, { color: string; label: string }> = {
  '0': { color: '#0D9488', label: '0 级（无）' },
  '1': { color: '#F59E0B', label: '1 级（轻度）' },
  '2': { color: '#EA580C', label: '2 级（中度）' },
  '3': { color: '#DC2626', label: '3 级（重度）' },
  '4': { color: '#991B1B', label: '4 级（极重度）' },
};

export function DemographicsBarCard({
  title,
  items,
}: {
  title: string;
  items: SafetyCategoryItem[];
}) {
  const nonZero = items.filter((i) => i.count > 0);
  const display = nonZero.length > 0 ? items : items.slice(0, 4);

  return (
    <div className="cr-subtle-panel" style={{ padding: 14 }}>
      <div
        style={{
          fontWeight: 700,
          fontSize: 13.5,
          color: '#0F172A',
          marginBottom: 10,
        }}
      >
        {title}
      </div>
      {display.length === 0 ? (
        <div style={{ fontSize: 12.5, color: '#94A3B8' }}>暂无数据</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {display.map((item) => (
            <div key={item.category}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12.5,
                  marginBottom: 3,
                }}
              >
                <span style={{ color: '#334155', fontWeight: 550 }}>
                  {item.category}
                </span>
                <span className="tabular-nums" style={{ color: '#0D5C75', fontWeight: 650 }}>
                  {item.text}
                </span>
              </div>
              <div
                style={{
                  height: 7,
                  borderRadius: 999,
                  background: '#E2E8F0',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, Math.max(0, item.pct))}%`,
                    height: '100%',
                    borderRadius: 999,
                    background: 'linear-gradient(90deg, #0D5C75 0%, #0F8B8D 100%)',
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ToleranceStackedGradeChart({
  title,
  rows,
}: {
  title: string;
  rows: SafetyToleranceRow[];
}) {
  if (rows.length === 0) return null;

  return (
    <div className="cr-subtle-panel" style={{ padding: 14 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 12,
        }}
      >
        <strong style={{ fontSize: 13.5, color: '#0F172A' }}>{title}</strong>
        <Space size={10} wrap style={{ fontSize: 11.5, color: '#475569' }}>
          {Object.entries(GRADE_COLORS).map(([g, meta]) => (
            <span key={g} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: meta.color,
                  display: 'inline-block',
                }}
              />
              {meta.label}
            </span>
          ))}
        </Space>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {rows.map((r) => (
          <div
            key={`${r.metric_key}-${r.visit}`}
            style={{
              display: 'grid',
              gridTemplateColumns: '190px minmax(0, 1fr) 125px',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <div
              style={{
                fontSize: 12.5,
                color: '#334155',
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`${r.label} (${r.visit})`}
            >
              {r.label}{' '}
              <Tag style={{ marginInlineStart: 4, fontSize: 11 }}>{r.visit}</Tag>
            </div>

            <div
              style={{
                height: 16,
                borderRadius: 5,
                background: '#E2E8F0',
                overflow: 'hidden',
                display: 'flex',
              }}
            >
              {(['0', '1', '2', '3', '4'] as const).map((g) => {
                const pct = r.grades?.[g]?.pct || 0;
                if (pct <= 0) return null;
                return (
                  <div
                    key={g}
                    title={`${GRADE_COLORS[g].label}：${r.grades[g].text}`}
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: GRADE_COLORS[g].color,
                    }}
                  />
                );
              })}
            </div>

            <div
              className="tabular-nums"
              style={{ fontSize: 12, textAlign: 'right', color: '#475569' }}
            >
              {r.all_zero ? (
                <Tag color="default" style={{ margin: 0 }}>
                  All zero
                </Tag>
              ) : (
                <span style={{ color: r.positive_count > 0 ? '#B45309' : '#0F766E', fontWeight: 650 }}>
                  阳性 {r.positive_count}/{r.n} ({r.positive_pct}%)
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContinuousEndpointChangeChart({
  title,
  rows,
}: {
  title: string;
  rows: SafetyContinuousRow[];
}) {
  if (rows.length === 0) return null;

  const maxMean = Math.max(
    ...rows.flatMap((r) => [Math.abs(r.baseline_mean ?? 0), Math.abs(r.post_mean ?? 0)]),
    1
  );

  return (
    <div className="cr-subtle-panel" style={{ padding: 14 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 12,
        }}
      >
        <strong style={{ fontSize: 13.5, color: '#0F172A' }}>{title}</strong>
        <Space size={12} style={{ fontSize: 11.5, color: '#475569' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: '#94A3B8', display: 'inline-block' }} />
            基线均值
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: '#0D5C75', display: 'inline-block' }} />
            访视后均值
          </span>
        </Space>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.map((r) => {
          const baseW = Math.min(100, ((r.baseline_mean ?? 0) / maxMean) * 100);
          const postW = Math.min(100, ((r.post_mean ?? 0) / maxMean) * 100);
          const pct = r.percent_mean_change;
          const isImproved = pct !== null && pct < 0;

          return (
            <div
              key={`${r.metric_key}-${r.visit}`}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 10,
                padding: '10px 12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <span style={{ fontWeight: 650, fontSize: 13, color: '#0F172A' }}>
                  {r.label}（{r.visit} vs {r.baseline_visit} · N={r.n}）
                </span>
                <Space size={6} className="tabular-nums">
                  <Tag color={isImproved ? 'green' : 'default'}>
                    改变率 {r.percent_mean_change_text}
                  </Tag>
                  <Tag color={r.significant ? 'cyan' : 'default'}>
                    p = {r.p_text} ({r.significance_label})
                  </Tag>
                </Space>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr) 95px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                  <span style={{ color: '#64748B' }}>{r.baseline_visit}</span>
                  <div style={{ height: 10, background: '#F1F5F9', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${baseW}%`, height: '100%', background: '#94A3B8', borderRadius: 4 }} />
                  </div>
                  <span className="tabular-nums" style={{ textAlign: 'right', color: '#475569' }}>
                    {r.baseline_mean_sd}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr) 95px', gap: 8, alignItems: 'center', fontSize: 12 }}>
                  <span style={{ color: '#0D5C75', fontWeight: 600 }}>{r.visit}</span>
                  <div style={{ height: 10, background: '#F1F5F9', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${postW}%`, height: '100%', background: '#0D5C75', borderRadius: 4 }} />
                  </div>
                  <span className="tabular-nums" style={{ textAlign: 'right', color: '#0D5C75', fontWeight: 650 }}>
                    {r.post_mean_sd}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
