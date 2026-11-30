import { Segmented, Select, Space, Tag } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { AnalysisTaskItem } from '../api/types';
import {
  extractPairedChartData,
  extractProportionChartData,
  formatPValue,
  significanceMarker,
  type PairedChartGroup,
  type ProportionChartDatum,
} from '../utils/projectAnalysisHelpers';

function PairedComparisonChart({ groups }: { groups: PairedChartGroup[] }) {
  const [selectedVar, setSelectedVar] = useState<string>(groups[0]?.variable || '');
  const [mode, setMode] = useState<'mean_sd' | 'change_rate'>('mean_sd');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!groups.some((g) => g.variable === selectedVar)) {
      setSelectedVar(groups[0]?.variable || '');
    }
    setHoveredIdx(null);
  }, [groups, selectedVar]);

  const group = groups.find((g) => g.variable === selectedVar) || groups[0];
  if (!group || group.points.length === 0) return null;

  const hasChangeRate =
    group.dataKind === 'continuous' &&
    group.points.some((p) => p.changeRateMean !== null);
  const activeMode = mode === 'change_rate' && hasChangeRate ? 'change_rate' : 'mean_sd';

  // 构建柱状/折线序列：基线 + 各对比访视
  const firstBaseline = group.points.find((p) => p.baselineValue !== null);
  const meanBars = [
    ...(firstBaseline
      ? [
          {
            label: group.baselineVisit,
            value: firstBaseline.baselineValue ?? 0,
            sd: firstBaseline.baselineSd ?? 0,
            isBaseline: true,
            point: null as PairedChartGroup['points'][number] | null,
          },
        ]
      : []),
    ...group.points.map((pt) => ({
      label: pt.visit,
      value: pt.comparisonValue ?? 0,
      sd: pt.comparisonSd ?? 0,
      isBaseline: false,
      point: pt,
    })),
  ];

  const width = Math.max(540, (activeMode === 'mean_sd' ? meanBars.length : group.points.length) * 108 + 110);
  const height = 270;
  const pad = { top: 36, right: 28, bottom: 44, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const activePoint =
    activeMode === 'mean_sd'
      ? hoveredIdx !== null
        ? meanBars[hoveredIdx]?.point ?? null
        : group.points[group.points.length - 1]
      : hoveredIdx !== null
        ? group.points[hoveredIdx] ?? null
        : group.points[group.points.length - 1];

  // 计算坐标范围
  let yMin = 0;
  let yMax = 10;
  if (activeMode === 'mean_sd') {
    const highs = meanBars.map((b) => b.value + (b.sd || 0));
    const lows = meanBars.map((b) => b.value - (b.sd || 0));
    const rawMin = Math.min(0, ...lows);
    const rawMax = Math.max(...highs, 1);
    const span = Math.max(rawMax - rawMin, 1);
    yMin = rawMin < 0 ? rawMin - span * 0.12 : 0;
    yMax = rawMax + span * 0.2;
  } else {
    const vals = group.points.map((p) => p.changeRateMean ?? 0);
    const sds = group.points.map((p) => p.changeRateSd ?? 0);
    const rawMin = Math.min(0, ...vals.map((v, i) => v - sds[i]));
    const rawMax = Math.max(0, ...vals.map((v, i) => v + sds[i]));
    const span = Math.max(rawMax - rawMin, 10);
    yMin = rawMin - span * 0.16;
    yMax = rawMax + span * 0.22;
  }

  const yToPx = (val: number) =>
    pad.top + ((yMax - val) / Math.max(yMax - yMin, 1e-6)) * plotH;
  const zeroY = yToPx(0);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + (yMax - yMin) * t);

  return (
    <div className="analysis-chart-card">
      <div className="analysis-chart-head">
        <Space wrap size={10}>
          <span className="analysis-chart-title">
            {activeMode === 'mean_sd'
              ? `${group.variable} · ${group.dataKind === 'continuous' ? '各访视 Mean ± SD 趋势对比' : '各访视 Median 对比'}`
              : `${group.variable} · 相对基线（${group.baselineVisit}）改变率 Mean ± SD (%)`}
          </span>
          <Tag color={group.dataKind === 'continuous' ? 'cyan' : 'purple'}>
            {group.dataKind === 'continuous' ? '连续型资料' : '等级资料'}
          </Tag>
        </Space>

        <Space wrap size={8}>
          {groups.length > 1 && (
            <Select
              size="small"
              style={{ minWidth: 160 }}
              value={group.variable}
              onChange={setSelectedVar}
              options={groups.map((g) => ({ label: g.variable, value: g.variable }))}
            />
          )}
          {hasChangeRate && (
            <Segmented
              size="small"
              value={activeMode}
              onChange={(val) => {
                setMode(val as 'mean_sd' | 'change_rate');
                setHoveredIdx(null);
              }}
              options={[
                { label: '均值±SD 趋势', value: 'mean_sd' },
                { label: '改变率 (%)', value: 'change_rate' },
              ]}
            />
          )}
        </Space>
      </div>

      {/* 交互高亮数值条 */}
      {activePoint && (
        <div className="analysis-chart-inspector tabular-nums">
          <span>
            <strong>{group.baselineVisit} → {activePoint.visit}</strong>
          </span>
          <span>N = {activePoint.n}</span>
          {group.dataKind === 'continuous' ? (
            <>
              <span>
                基线：{activePoint.baselineValue?.toFixed(2) ?? '-'}±
                {activePoint.baselineSd?.toFixed(2) ?? '-'}
              </span>
              <span>
                对比：{activePoint.comparisonValue?.toFixed(2) ?? '-'}±
                {activePoint.comparisonSd?.toFixed(2) ?? '-'}
              </span>
              {activePoint.changeRateMean !== null && (
                <span>
                  改变率：{activePoint.changeRateMean >= 0 ? '+' : ''}
                  {activePoint.changeRateMean.toFixed(2)}%
                </span>
              )}
            </>
          ) : (
            <>
              <span>基线 Median：{activePoint.baselineValue?.toFixed(2) ?? '-'}</span>
              <span>对比 Median：{activePoint.comparisonValue?.toFixed(2) ?? '-'}</span>
            </>
          )}
          <span>方法：{activePoint.methodLabel || '-'}</span>
          <span
            style={{
              fontWeight: 700,
              color: activePoint.significant ? '#0F766E' : '#64748B',
            }}
          >
            P = {formatPValue(activePoint.pValue)} (
            {significanceMarker(activePoint.pValue, activePoint.significant)})
          </span>
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: Math.min(width, 520), display: 'block' }}
        >
          {/* Y 轴网格线 */}
          {ticks.map((tv, idx) => {
            const y = yToPx(tv);
            return (
              <g key={idx}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  stroke={Math.abs(tv) < 1e-6 ? '#94A3B8' : '#E2E8F0'}
                  strokeDasharray={Math.abs(tv) < 1e-6 ? undefined : '3 3'}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize={11}
                  fill="#64748B"
                  className="tabular-nums"
                >
                  {activeMode === 'change_rate' ? `${tv.toFixed(0)}%` : tv.toFixed(1)}
                </text>
              </g>
            );
          })}

          {activeMode === 'mean_sd' ? (
            <>
              {/* 趋势折线 */}
              {meanBars.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#0D5C75"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  points={meanBars
                    .map((b, idx) => {
                      const cx = pad.left + ((idx + 0.5) * plotW) / meanBars.length;
                      return `${cx},${yToPx(b.value)}`;
                    })
                    .join(' ')}
                />
              )}

              {/* 柱体 + 误差棒 + 显著性标记 */}
              {meanBars.map((b, idx) => {
                const slotW = plotW / meanBars.length;
                const cx = pad.left + (idx + 0.5) * slotW;
                const barW = Math.min(44, slotW * 0.48);
                const valY = yToPx(b.value);
                const topY = Math.min(valY, zeroY);
                const barH = Math.max(Math.abs(zeroY - valY), 2);
                const isHover = hoveredIdx === idx;
                const sig = b.point
                  ? significanceMarker(b.point.pValue, b.point.significant)
                  : null;
                const errTop = yToPx(b.value + (b.sd || 0));
                const errBot = yToPx(b.value - (b.sd || 0));

                return (
                  <g
                    key={`${b.label}-${idx}`}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <rect
                      x={cx - barW / 2}
                      y={topY}
                      width={barW}
                      height={barH}
                      rx={6}
                      fill={
                        b.isBaseline
                          ? isHover
                            ? '#64748B'
                            : '#94A3B8'
                          : b.point?.significant
                            ? isHover
                              ? '#0B4A5E'
                              : '#0F8B8D'
                            : isHover
                              ? '#0D5C75'
                              : '#4EA3B8'
                      }
                      opacity={isHover ? 1 : 0.85}
                    />
                    {/* 误差棒 (连续型资料) */}
                    {group.dataKind === 'continuous' && b.sd > 0 && (
                      <g stroke="#0F172A" strokeWidth={1.4}>
                        <line x1={cx} x2={cx} y1={errTop} y2={errBot} />
                        <line x1={cx - 6} x2={cx + 6} y1={errTop} y2={errTop} />
                        <line x1={cx - 6} x2={cx + 6} y1={errBot} y2={errBot} />
                      </g>
                    )}
                    {/* 节点圆点 */}
                    <circle
                      cx={cx}
                      cy={valY}
                      r={isHover ? 5.5 : 4}
                      fill="#ffffff"
                      stroke="#0D5C75"
                      strokeWidth={2}
                    />
                    {/* 数值与显著性 */}
                    <text
                      x={cx}
                      y={Math.min(errTop, valY) - 8}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={700}
                      fill={b.point?.significant ? '#0F766E' : '#334155'}
                      className="tabular-nums"
                    >
                      {b.value.toFixed(2)}
                      {sig && sig !== 'ns' ? ` ${sig}` : ''}
                    </text>
                    {/* X 轴标签 */}
                    <text
                      x={cx}
                      y={height - 14}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={isHover ? 700 : 600}
                      fill={isHover ? '#0D5C75' : '#334155'}
                    >
                      {b.label}
                    </text>
                  </g>
                );
              })}
            </>
          ) : (
            /* 改变率 (%) 双向柱图 */
            group.points.map((pt, idx) => {
              const slotW = plotW / group.points.length;
              const cx = pad.left + (idx + 0.5) * slotW;
              const barW = Math.min(48, slotW * 0.48);
              const val = pt.changeRateMean ?? 0;
              const sd = pt.changeRateSd ?? 0;
              const valY = yToPx(val);
              const topY = Math.min(valY, zeroY);
              const barH = Math.max(Math.abs(zeroY - valY), 2);
              const isHover = hoveredIdx === idx;
              const sig = significanceMarker(pt.pValue, pt.significant);
              const errTop = yToPx(val + sd);
              const errBot = yToPx(val - sd);

              return (
                <g
                  key={`${pt.visit}-${idx}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <rect
                    x={cx - barW / 2}
                    y={topY}
                    width={barW}
                    height={barH}
                    rx={6}
                    fill={
                      val >= 0
                        ? isHover
                          ? '#0B4A5E'
                          : '#0F8B8D'
                        : isHover
                          ? '#B45309'
                          : '#D97706'
                    }
                    opacity={isHover ? 1 : 0.88}
                  />
                  {sd > 0 && (
                    <g stroke="#0F172A" strokeWidth={1.3}>
                      <line x1={cx} x2={cx} y1={errTop} y2={errBot} />
                      <line x1={cx - 6} x2={cx + 6} y1={errTop} y2={errTop} />
                      <line x1={cx - 6} x2={cx + 6} y1={errBot} y2={errBot} />
                    </g>
                  )}
                  <text
                    x={cx}
                    y={val >= 0 ? Math.min(errTop, valY) - 8 : Math.max(errBot, valY) + 14}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={700}
                    fill={pt.significant ? '#0F766E' : '#334155'}
                    className="tabular-nums"
                  >
                    {val >= 0 ? '+' : ''}
                    {val.toFixed(1)}%{sig !== 'ns' ? ` ${sig}` : ''}
                  </text>
                  <text
                    x={cx}
                    y={height - 14}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={isHover ? 700 : 600}
                    fill={isHover ? '#0D5C75' : '#334155'}
                  >
                    {pt.visit}
                  </text>
                </g>
              );
            })
          )}
        </svg>
      </div>
    </div>
  );
}

function ProportionRateChart({ items }: { items: ProportionChartDatum[] }) {
  const visits = useMemo(
    () => Array.from(new Set(items.map((i) => i.visit))),
    [items]
  );
  const [visitFilter, setVisitFilter] = useState<string>('ALL');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const visibleItems = useMemo(
    () =>
      visitFilter === 'ALL'
        ? items
        : items.filter((i) => i.visit === visitFilter),
    [items, visitFilter]
  );

  if (items.length === 0) return null;
  const refNullPct = visibleItems[0]?.nullPct ?? 67;
  const activeItem =
    visibleItems.find((i) => i.key === hoveredKey) || visibleItems[0];

  return (
    <div className="analysis-chart-card">
      <div className="analysis-chart-head">
        <span className="analysis-chart-title">
          有效率 / 同意率分布图（含 95% CI 误差线与理论比例 {refNullPct.toFixed(0)}% 基准线）
        </span>
        {visits.length > 1 && (
          <Select
            size="small"
            style={{ minWidth: 130 }}
            value={visitFilter}
            onChange={setVisitFilter}
            options={[
              { label: `全部访视 (${items.length})`, value: 'ALL' },
              ...visits.map((v) => ({ label: v, value: v })),
            ]}
          />
        )}
      </div>

      {activeItem && (
        <div className="analysis-chart-inspector tabular-nums">
          <span>
            <strong>
              [{activeItem.visit}] {activeItem.variable}
            </strong>
          </span>
          <span>
            有效：{activeItem.success}/{activeItem.n}（{activeItem.ratePct.toFixed(2)}%）
          </span>
          {activeItem.ciLowPct !== null && activeItem.ciHighPct !== null && (
            <span>
              95% CI：{activeItem.ciLowPct.toFixed(2)}% ～ {activeItem.ciHighPct.toFixed(2)}%
            </span>
          )}
          <span>判定：{activeItem.ruleLabel}</span>
          <span
            style={{
              fontWeight: 700,
              color:
                activeItem.pValue !== null &&
                activeItem.pValue < 0.05 &&
                activeItem.ratePct >= activeItem.nullPct
                  ? '#0F766E'
                  : '#64748B',
            }}
          >
            精确二项 P = {formatPValue(activeItem.pValue)}
          </span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {visibleItems.slice(0, 30).map((item) => {
          const isSigAbove =
            item.pValue !== null &&
            item.pValue < 0.05 &&
            item.ratePct >= item.nullPct;
          const barColor = isSigAbove
            ? '#0F8B8D'
            : item.ratePct >= item.nullPct
              ? '#3B82F6'
              : '#D97706';
          const isHover = hoveredKey === item.key;

          return (
            <div
              key={item.key}
              className={`prop-chart-row${isHover ? ' active' : ''}`}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <div className="prop-chart-label" title={`${item.visit} · ${item.variable}`}>
                <Tag style={{ marginInlineEnd: 6 }}>{item.visit}</Tag>
                <span>{item.variable}</span>
              </div>

              <div className="prop-chart-track">
                {/* 理论比例参考虚线 */}
                <div
                  className="prop-chart-refline"
                  style={{ left: `${Math.min(Math.max(item.nullPct, 0), 100)}%` }}
                  title={`理论比例基准：${item.nullPct.toFixed(0)}%`}
                />
                {/* 有效率柱 */}
                <div
                  className="prop-chart-bar"
                  style={{
                    width: `${Math.min(Math.max(item.ratePct, 0), 100)}%`,
                    background: barColor,
                  }}
                />
                {/* 95% CI 误差线 */}
                {item.ciLowPct !== null && item.ciHighPct !== null && (
                  <div
                    className="prop-chart-ci"
                    style={{
                      left: `${Math.min(Math.max(item.ciLowPct, 0), 100)}%`,
                      width: `${Math.max(
                        Math.min(item.ciHighPct, 100) - Math.max(item.ciLowPct, 0),
                        0.5
                      )}%`,
                    }}
                  />
                )}
              </div>

              <div className="prop-chart-val tabular-nums">
                <strong>{item.ratePct.toFixed(1)}%</strong>
                <span style={{ color: '#64748B', marginLeft: 6, fontSize: 11.5 }}>
                  P={formatPValue(item.pValue)}
                </span>
              </div>
            </div>
          );
        })}
        {visibleItems.length > 30 && (
          <div style={{ fontSize: 12, color: '#64748B' }}>
            图表展示前 30 项，完整结果请查看下方统计结果表（共 {visibleItems.length} 项）。
          </div>
        )}
      </div>
    </div>
  );
}

export function AnalysisResultCharts({ task }: { task: AnalysisTaskItem }) {
  const pairedGroups = useMemo(() => extractPairedChartData(task), [task]);
  const proportionItems = useMemo(() => extractProportionChartData(task), [task]);

  if (task.analysis_type === 'paired_comparison' && pairedGroups.length > 0) {
    return <PairedComparisonChart groups={pairedGroups} />;
  }

  if (task.analysis_type === 'proportion' && proportionItems.length > 0) {
    return <ProportionRateChart items={proportionItems} />;
  }

  if (task.analysis_type === 'change_rate') {
    const desc = (task.result_json?.descriptive || {}) as Record<string, unknown>;
    if (!desc || desc.n === undefined) return null;
    return (
      <div className="analysis-chart-card">
        <div className="analysis-chart-head">
          <span className="analysis-chart-title">
            {task.variable_column} 变化率分布概览（{task.baseline_visit} → {task.comparison_visit}）
          </span>
        </div>
        <div className="analysis-chart-inspector tabular-nums">
          <span>N = {String(desc.n ?? '-')}</span>
          <span>
            Mean ± SD：
            <strong>
              {String(desc.mean_change_rate_pct ?? '-')}% ±{' '}
              {String(desc.sd_change_rate_pct ?? '-')}%
            </strong>
          </span>
          <span>Median：{String(desc.median_change_rate_pct ?? '-')}%</span>
          <span>
            范围：{String(desc.min_change_rate_pct ?? '-')}% ～{' '}
            {String(desc.max_change_rate_pct ?? '-')}%
          </span>
        </div>
      </div>
    );
  }

  return null;
}
