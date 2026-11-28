import { useState } from 'react';

export interface DonutDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  data,
  centerLabel,
  size = 168,
  strokeWidth = 22,
}: {
  data: DonutDatum[];
  centerLabel: string;
  size?: number;
  strokeWidth?: number;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const activeItem = data.find((d) => d.key === hovered);
  let cumulative = 0;

  return (
    <div className="donut-wrap">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ flexShrink: 0 }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EDF2F7"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          data.map((item) => {
            if (item.value <= 0) return null;
            const fraction = item.value / total;
            const dash = Math.max(fraction * circumference - 2, 0);
            const offset = -cumulative * circumference;
            cumulative += fraction;
            const isActive = hovered === item.key;
            return (
              <circle
                key={item.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                style={{
                  cursor: 'pointer',
                  transition: 'stroke-width 0.16s ease, opacity 0.16s ease',
                  opacity: hovered && !isActive ? 0.55 : 1,
                }}
                onMouseEnter={() => setHovered(item.key)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
        <text
          x="50%"
          y="46%"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="24"
          fontWeight="780"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {activeItem ? activeItem.value : total}
        </text>
        <text
          x="50%"
          y="62%"
          textAnchor="middle"
          fill="#64748B"
          fontSize="11.5"
          fontWeight="500"
        >
          {activeItem ? activeItem.label : centerLabel}
        </text>
      </svg>

      <div className="donut-legend">
        {data.map((item) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <div
              key={item.key}
              className={`donut-legend-row${hovered === item.key ? ' active' : ''}`}
              onMouseEnter={() => setHovered(item.key)}
              onMouseLeave={() => setHovered(null)}
            >
              <span className="donut-legend-left">
                <span className="donut-swatch" style={{ background: item.color }} />
                <span>{item.label}</span>
              </span>
              <span className="donut-legend-val">
                {item.value}
                <span style={{ color: '#94A3B8', fontWeight: 500, marginLeft: 6 }}>
                  {pct}%
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface HBarDatum {
  key: string;
  label: string;
  value: number;
  maxValue?: number;
  hint?: string;
  color?: string;
}

export function HorizontalBarChart({ data }: { data: HBarDatum[] }) {
  const autoMax = Math.max(...data.map((d) => d.maxValue ?? d.value), 1);

  return (
    <div className="hbar-list">
      {data.map((item) => {
        const denom = Math.max(item.maxValue ?? autoMax, 1);
        const pct = Math.min(100, Math.round((item.value / denom) * 100));
        return (
          <div key={item.key}>
            <div className="hbar-row-top">
              <span className="hbar-name" title={item.label}>
                {item.label}
              </span>
              <span className="hbar-val">
                {item.hint ?? `${item.value} (${pct}%)`}
              </span>
            </div>
            <div className="hbar-track">
              <div
                className="hbar-fill"
                style={{
                  width: `${Math.max(pct, item.value > 0 ? 4 : 0)}%`,
                  background:
                    item.color ??
                    'linear-gradient(90deg, #0D5C75 0%, #0F8B8D 100%)',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
