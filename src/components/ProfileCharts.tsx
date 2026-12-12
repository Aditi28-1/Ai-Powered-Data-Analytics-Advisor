import { useMemo, useState } from 'react';
import type { ColumnProfile, DatasetProfile, InferredColumnType } from '../types/analytics.ts';

interface ProfileChartsProps {
  profile: DatasetProfile;
}

const TYPE_META: Array<{ key: InferredColumnType; label: string; color: string }> = [
  { key: 'numeric', label: 'Numeric', color: '#1D4ED8' },
  { key: 'categorical', label: 'Categorical', color: '#0F766E' },
  { key: 'datetime', label: 'Datetime', color: '#B45309' },
  { key: 'boolean', label: 'Boolean', color: '#4338CA' },
  { key: 'text', label: 'Text', color: '#64748B' },
  { key: 'identifier', label: 'Identifier', color: '#94A3B8' },
];

function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return n.toLocaleString();
  return Math.abs(n) < 1 ? n.toPrecision(2) : n.toFixed(2);
}

export function ProfileCharts({ profile }: ProfileChartsProps) {
  const defaultExplorerCol = useMemo(() => {
    const preferred =
      profile.columns.find((c) => c.inferredType === 'numeric' && c.nonMissingCount > 0) ??
      profile.columns.find((c) => c.inferredType === 'datetime' && c.nonMissingCount > 0) ??
      profile.columns.find((c) => c.inferredType === 'categorical' && c.nonMissingCount > 0) ??
      profile.columns[0];
    return preferred?.name ?? '';
  }, [profile.columns]);

  const [selectedColName, setSelectedColName] = useState<string>(defaultExplorerCol);
  const [hoveredBin, setHoveredBin] = useState<number | null>(null);

  const selectedCol: ColumnProfile | undefined = useMemo(
    () =>
      profile.columns.find((c) => c.name === selectedColName) ??
      profile.columns[0],
    [profile.columns, selectedColName]
  );

  const missingChartCols = useMemo(() => {
    const sorted = [...profile.columns].sort((a, b) => b.missingPct - a.missingPct);
    const withMissing = sorted.filter((c) => c.missingCount > 0);
    if (withMissing.length > 0) {
      return withMissing.slice(0, 10);
    }
    return sorted.slice(0, 8);
  }, [profile.columns]);

  const totalCols = Math.max(1, profile.columnCount);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left column: Missing Values + Type Split */}
      <div className="flex flex-col gap-6 lg:col-span-5">
        {/* Missing Values Chart */}
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Missing Values by Column
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {profile.overallMissingPct.toFixed(1)}% overall
            </span>
          </div>

          {profile.totalMissingCells === 0 ? (
            <div className="rounded-md border border-slate-100 bg-slate-50 px-4 py-6 text-center">
              <p className="text-sm font-medium text-emerald-700">Zero missing cells detected</p>
              <p className="mt-1 text-xs text-slate-500">
                All {profile.columnCount} columns have 100% completeness across{' '}
                {profile.rowCount.toLocaleString()} rows.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {missingChartCols.map((col) => {
                const barColor =
                  col.missingPct >= 50
                    ? 'bg-red-600'
                    : col.missingPct >= 20
                      ? 'bg-amber-500'
                      : 'bg-blue-600';
                return (
                  <div key={col.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className="truncate font-mono text-slate-700"
                        title={col.name}
                      >
                        {col.name}
                      </span>
                      <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                        {col.missingPct.toFixed(1)}% ({col.missingCount.toLocaleString()})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className={`h-full ${barColor} transition-all`}
                        style={{ width: `${Math.min(100, Math.max(col.missingPct, 1.5))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Column Type Split */}
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Column Type Split</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {profile.columnCount} total columns
            </span>
          </div>

          <div
            className="flex h-3.5 w-full overflow-hidden rounded-sm bg-slate-100"
            role="img"
            aria-label="Distribution of inferred column types"
          >
            {TYPE_META.map((t) => {
              const count = profile.typeCounts[t.key] ?? 0;
              if (count === 0) return null;
              const pct = (count / totalCols) * 100;
              return (
                <div
                  key={t.key}
                  style={{ width: `${pct}%`, backgroundColor: t.color }}
                  title={`${t.label}: ${count} (${pct.toFixed(0)}%)`}
                />
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {TYPE_META.map((t) => {
              const count = profile.typeCounts[t.key] ?? 0;
              return (
                <div
                  key={t.key}
                  className="flex items-center justify-between border-b border-slate-100 py-1 text-xs"
                >
                  <span className="flex items-center gap-2 text-slate-700">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-xs"
                      style={{ backgroundColor: t.color }}
                      aria-hidden="true"
                    />
                    <span>{t.label}</span>
                  </span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right column: Distribution Explorer */}
      <section className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Column Distribution Explorer
              </h3>
              <p className="text-xs text-slate-500">
                Inspect histogram bins, category frequencies, or temporal coverage
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <span className="sr-only">Select column to inspect</span>
              <select
                value={selectedCol?.name ?? ''}
                onChange={(e) => {
                  setSelectedColName(e.target.value);
                  setHoveredBin(null);
                }}
                className="max-w-56 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                {profile.columns.map((col) => (
                  <option key={col.name} value={col.name}>
                    {col.name} ({col.inferredType})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {!selectedCol ? (
            <p className="py-10 text-center text-sm text-slate-500">No columns available.</p>
          ) : selectedCol.numericStats ? (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 tabular-nums">
                <span>
                  Mean: <strong className="font-mono text-slate-900">{formatCompact(selectedCol.numericStats.mean)}</strong>
                </span>
                <span>
                  Median: <strong className="font-mono text-slate-900">{formatCompact(selectedCol.numericStats.median)}</strong>
                </span>
                <span>
                  Std Dev: <strong className="font-mono text-slate-900">{formatCompact(selectedCol.numericStats.stdDev)}</strong>
                </span>
                <span>
                  Skew: <strong className="font-mono text-slate-900">{selectedCol.numericStats.skewness.toFixed(2)}</strong>
                </span>
                <span>
                  IQR Outliers:{' '}
                  <strong
                    className={`font-mono ${selectedCol.numericStats.outlierCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}
                  >
                    {selectedCol.numericStats.outlierCount.toLocaleString()}
                  </strong>
                </span>
              </div>

              {/* SVG Histogram */}
              {(() => {
                const bins = selectedCol.numericStats.histogram;
                const maxCount = Math.max(1, ...bins.map((b) => b.count));
                const chartW = 560;
                const chartH = 200;
                const padL = 36;
                const padR = 12;
                const padT = 16;
                const padB = 34;
                const innerW = chartW - padL - padR;
                const innerH = chartH - padT - padB;
                const barGap = 4;
                const barW = Math.max(8, innerW / bins.length - barGap);

                return (
                  <div className="relative">
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="h-56 w-full select-none"
                      role="img"
                      aria-label={`Histogram for ${selectedCol.name}`}
                    >
                      {[0, 0.5, 1].map((tick) => {
                        const y = padT + innerH * (1 - tick);
                        const val = Math.round(maxCount * tick);
                        return (
                          <g key={tick}>
                            <line
                              x1={padL}
                              x2={chartW - padR}
                              y1={y}
                              y2={y}
                              stroke="#E2E8F0"
                              strokeWidth={1}
                            />
                            <text
                              x={padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              fontSize="10"
                              fill="#64748B"
                              className="font-mono"
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}

                      {bins.map((bin, idx) => {
                        const x = padL + idx * (innerW / bins.length) + barGap / 2;
                        const h = (bin.count / maxCount) * innerH;
                        const y = padT + innerH - h;
                        const isHovered = hoveredBin === idx;
                        return (
                          <g
                            key={idx}
                            onMouseEnter={() => setHoveredBin(idx)}
                            onMouseLeave={() => setHoveredBin(null)}
                          >
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={Math.max(h, bin.count > 0 ? 2 : 0)}
                              fill={isHovered ? '#1E40AF' : '#2563EB'}
                              rx={2}
                            />
                            {(bins.length <= 6 || idx === 0 || idx === bins.length - 1 || idx === Math.floor(bins.length / 2)) && (
                              <text
                                x={x + barW / 2}
                                y={chartH - 10}
                                textAnchor="middle"
                                fontSize="9.5"
                                fill="#64748B"
                                className="font-mono"
                              >
                                {bin.binLabel}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>

                    <div className="mt-1 flex h-5 items-center justify-between text-xs text-slate-500">
                      {hoveredBin !== null && bins[hoveredBin] ? (
                        <span className="font-mono text-slate-800 tabular-nums">
                          Range [{bins[hoveredBin].binLabel}]: {bins[hoveredBin].count.toLocaleString()} rows
                        </span>
                      ) : (
                        <span>Hover bars to inspect exact bin counts</span>
                      )}
                      <span className="font-mono tabular-nums">
                        IQR fences: [{formatCompact(selectedCol.numericStats.lowerFence)},{' '}
                        {formatCompact(selectedCol.numericStats.upperFence)}]
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : selectedCol.datetimeStats ? (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 tabular-nums">
                <span>
                  Range:{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedCol.datetimeStats.minDate} to {selectedCol.datetimeStats.maxDate}
                  </strong>
                </span>
                <span>
                  Span:{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedCol.datetimeStats.spanDays.toFixed(0)} days
                  </strong>
                </span>
                <span>
                  Granularity:{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedCol.datetimeStats.granularity}
                  </strong>
                </span>
              </div>

              <div className="space-y-2">
                {(() => {
                  const buckets = selectedCol.datetimeStats.timeline;
                  const maxC = Math.max(1, ...buckets.map((b) => b.count));
                  return buckets.map((b, i) => (
                    <div key={`${b.bucket}-${i}`} className="flex items-center gap-3 text-xs">
                      <span className="w-24 shrink-0 font-mono text-slate-600 tabular-nums">
                        {b.bucket}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-sm bg-slate-100">
                        <div
                          className="h-full bg-amber-600"
                          style={{ width: `${Math.max(2, (b.count / maxC) * 100)}%` }}
                        />
                      </div>
                      <span className="w-14 shrink-0 text-right font-mono text-slate-800 tabular-nums">
                        {b.count.toLocaleString()}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          ) : selectedCol.categoricalStats && selectedCol.categoricalStats.topValues.length > 0 ? (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 tabular-nums">
                <span>
                  Distinct values:{' '}
                  <strong className="font-mono text-slate-900">
                    {selectedCol.uniqueCount.toLocaleString()}
                  </strong>
                </span>
                {selectedCol.categoricalStats.classImbalanceRatio !== null && (
                  <span>
                    Imbalance ratio:{' '}
                    <strong className="font-mono text-slate-900">
                      {selectedCol.categoricalStats.classImbalanceRatio.toFixed(1)}:1
                    </strong>
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {selectedCol.categoricalStats.topValues.map((tv) => (
                  <div key={tv.value} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-mono text-slate-800" title={tv.value}>
                        {tv.value}
                      </span>
                      <span className="shrink-0 font-mono text-slate-600 tabular-nums">
                        {tv.count.toLocaleString()} ({tv.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className="h-full bg-teal-700"
                        style={{ width: `${Math.max(2, tv.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-slate-100 bg-slate-50 px-4 py-8 text-center text-xs text-slate-600">
              All values in <span className="font-mono text-slate-800">{selectedCol.name}</span> are
              missing ({selectedCol.missingCount.toLocaleString()} rows).
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
