import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, Info, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  DatasetProfile,
  InferredColumnType,
  QualityIssueSeverity,
} from '../types/analytics.ts';
import { ProfileCharts } from './ProfileCharts.tsx';

interface ProfileStepProps {
  profile: DatasetProfile;
  businessGoal: string;
  onBusinessGoalChange: (goal: string) => void;
  isAnalyzing: boolean;
  analyzeError: { message: string; retryable: boolean } | null;
  onRunAnalysis: () => void;
  onBackToUpload: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatStat(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Number.isInteger(n)) return n.toLocaleString();
  return Math.abs(n) < 0.01 ? n.toExponential(1) : n.toFixed(2);
}

const FLAG_LABELS: Record<string, string> = {
  high_missingness: 'High missingness',
  constant_column: 'Constant',
  high_cardinality: 'High cardinality',
  likely_id: 'Identifier',
  mixed_types: 'Mixed types',
  outliers: 'IQR outliers',
  class_imbalance: 'Imbalanced',
  strong_correlations: 'Collinear',
  possible_target_leakage: 'Possible leakage',
};

export function ProfileStep({
  profile,
  businessGoal,
  onBusinessGoalChange,
  isAnalyzing,
  analyzeError,
  onRunAnalysis,
  onBackToUpload,
}: ProfileStepProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | InferredColumnType>('all');
  const [issueSeverityFilter, setIssueSeverityFilter] = useState<
    'all' | QualityIssueSeverity
  >('all');
  const [activeTab, setActiveTab] = useState<'summary' | 'preview'>('summary');

  const filteredColumns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profile.columns.filter((col) => {
      if (typeFilter !== 'all' && col.inferredType !== typeFilter) return false;
      if (q && !col.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [profile.columns, searchQuery, typeFilter]);

  const filteredIssues = useMemo(() => {
    if (issueSeverityFilter === 'all') return profile.qualityIssues;
    return profile.qualityIssues.filter((i) => i.severity === issueSeverityFilter);
  }, [profile.qualityIssues, issueSeverityFilter]);

  const issueCounts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let info = 0;
    for (const issue of profile.qualityIssues) {
      if (issue.severity === 'critical') critical++;
      else if (issue.severity === 'warning') warning++;
      else info++;
    }
    return { critical, warning, info };
  }, [profile.qualityIssues]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-6 py-8">
      {/* Header & File Context */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500">
            <span>Dataset Profile</span>
            {profile.sheetName && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>Sheet: {profile.sheetName}</span>
              </>
            )}
            {profile.detectedDelimiter && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{profile.detectedDelimiter}</span>
              </>
            )}
            {profile.detectedEncoding && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{profile.detectedEncoding}</span>
              </>
            )}
          </p>
          <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight text-slate-900">
            {profile.fileName}
          </h1>
        </div>

        <button
          type="button"
          onClick={onBackToUpload}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          Upload Another Dataset
        </button>
      </div>

      {/* Parsing Notices (mixed delimiter, encoding fallback, renamed headers, downsampling) */}
      {profile.parsingNotices.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <Info className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>File Parsing & Schema Normalization Notices</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-6 text-xs text-amber-900">
            {profile.parsingNotices.map((notice, idx) => (
              <li key={idx}>{notice}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 5-Column KPI Overview Strip */}
      <section
        aria-label="Dataset summary metrics"
        className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0"
      >
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Rows Profiled</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {profile.rowCount.toLocaleString()}
          </p>
          {profile.wasSampled && (
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              of {profile.totalRowsInFile.toLocaleString()} total
            </p>
          )}
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Columns</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {profile.columnCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Missing Cells</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              profile.overallMissingPct >= 20
                ? 'text-red-700'
                : profile.overallMissingPct >= 5
                  ? 'text-amber-700'
                  : 'text-slate-900'
            }`}
          >
            {profile.overallMissingPct.toFixed(1)}%
          </p>
          <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
            {profile.totalMissingCells.toLocaleString()} cells
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Duplicate Rows</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              profile.duplicateRowCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {profile.duplicateRowCount.toLocaleString()}
          </p>
          <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
            {profile.duplicateRowPct.toFixed(1)}% of rows
          </p>
        </div>
        <div className="col-span-2 p-4 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Estimated Memory</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatBytes(profile.memorySizeBytes)}
          </p>
          <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
            File: {formatBytes(profile.fileSizeBytes)}
          </p>
        </div>
      </section>

      {/* AI Business Goal & Run Analysis CTA Bar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex-1">
            <label
              htmlFor="business-goal-input"
              className="block text-sm font-semibold text-slate-900"
            >
              Business Goal or Analytical Question (Optional)
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              If specified, recommendations will prioritize objectives, features, and metrics aligned
              with your goal.
            </p>
            <input
              id="business-goal-input"
              type="text"
              value={businessGoal}
              onChange={(e) => onBusinessGoalChange(e.target.value)}
              placeholder="e.g., Forecast daily product demand for next quarter, or segment customers by spend behavior..."
              maxLength={600}
              className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-700"
            />
          </div>

          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onRunAnalysis}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:bg-blue-400 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{isAnalyzing ? 'Analyzing Profile with AI...' : 'Get ML Recommendations'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {analyzeError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{analyzeError.message}</span>
            </div>
            {analyzeError.retryable && (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={onRunAnalysis}
                className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                Retry Analysis
              </button>
            )}
          </div>
        )}

        {isAnalyzing && (
          <div
            aria-live="polite"
            className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
          >
            <p className="text-xs font-semibold text-slate-700">
              Evaluating {profile.columnCount} columns, quality flags, and correlations to rank ML
              objectives and algorithms...
            </p>
            <div className="space-y-2 animate-pulse">
              <div className="h-3 w-3/4 rounded bg-slate-200" />
              <div className="h-3 w-1/2 rounded bg-slate-200" />
            </div>
          </div>
        )}
      </section>

      {/* Profile Charts */}
      <ProfileCharts profile={profile} />

      {/* Quality Audit Panel */}
      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Automated Data Quality Audit
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {profile.qualityIssues.length === 0
                ? 'No critical or structural quality issues detected'
                : `${issueCounts.critical} critical · ${issueCounts.warning} warning · ${issueCounts.info} informational`}
            </p>
          </div>

          {profile.qualityIssues.length > 0 && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setIssueSeverityFilter(sev)}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    issueSeverityFilter === sev
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          )}
        </div>

        {profile.qualityIssues.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Dataset passed automated checks for missingness, constant columns, mixed types,
              severe outliers, and collinearity.
            </span>
          </div>
        ) : filteredIssues.length === 0 ? (
          <p className="py-4 text-sm text-slate-500">
            No issues match the selected severity filter.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredIssues.map((issue) => {
              const Icon =
                issue.severity === 'critical'
                  ? AlertCircle
                  : issue.severity === 'warning'
                    ? AlertTriangle
                    : Info;
              const sevColor =
                issue.severity === 'critical'
                  ? 'text-red-700'
                  : issue.severity === 'warning'
                    ? 'text-amber-700'
                    : 'text-slate-600';

              return (
                <div
                  key={issue.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-start"
                >
                  <div className="flex items-start gap-2.5">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${sevColor}`} aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        <span className={`mr-2 text-xs font-semibold uppercase ${sevColor}`}>
                          {issue.severity}
                        </span>
                        {issue.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {issue.description}
                      </p>
                    </div>
                  </div>
                  {issue.metricValue && (
                    <span className="shrink-0 font-mono text-xs font-medium text-slate-700 tabular-nums sm:pl-4">
                      {issue.metricValue}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Column Summary & Data Preview Tabbed Section */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'summary'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Column Summary ({profile.columnCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'preview'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Data Preview (First {profile.previewRows.length} rows)
            </button>
          </div>

          {activeTab === 'summary' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter columns..."
                  aria-label="Filter columns by name"
                  className="w-44 rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-700"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | InferredColumnType)}
                aria-label="Filter by inferred type"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                <option value="all">All types</option>
                <option value="numeric">Numeric</option>
                <option value="categorical">Categorical</option>
                <option value="datetime">Datetime</option>
                <option value="boolean">Boolean</option>
                <option value="text">Text</option>
                <option value="identifier">Identifier</option>
              </select>
            </div>
          )}
        </div>

        {activeTab === 'summary' ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Column</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Missing</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Unique</th>
                  <th className="px-4 py-2.5 font-semibold">Distribution / Summary</th>
                  <th className="px-4 py-2.5 font-semibold">Quality Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredColumns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No columns match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredColumns.map((col) => {
                    let summaryText = '—';
                    if (col.numericStats) {
                      summaryText = `min ${formatStat(col.numericStats.min)} · med ${formatStat(col.numericStats.median)} · max ${formatStat(col.numericStats.max)} · std ${formatStat(col.numericStats.stdDev)} · skew ${col.numericStats.skewness.toFixed(2)} · outliers ${col.numericStats.outlierCount}`;
                    } else if (col.datetimeStats) {
                      summaryText = `${col.datetimeStats.minDate} to ${col.datetimeStats.maxDate} (${col.datetimeStats.granularity})`;
                    } else if (
                      col.categoricalStats &&
                      col.categoricalStats.topValues.length > 0
                    ) {
                      const top = col.categoricalStats.topValues[0];
                      summaryText = `top "${top.value}" (${top.pct.toFixed(1)}%)`;
                      if (col.categoricalStats.classImbalanceRatio !== null) {
                        summaryText += ` · ratio ${col.categoricalStats.classImbalanceRatio.toFixed(1)}:1`;
                      }
                    }

                    return (
                      <tr key={col.name} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-medium text-slate-900">
                          {col.name}
                        </td>
                        <td className="px-4 py-2.5 capitalize text-slate-700">
                          {col.inferredType}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          <span
                            className={
                              col.missingPct >= 50
                                ? 'font-semibold text-red-700'
                                : col.missingPct >= 20
                                  ? 'font-semibold text-amber-700'
                                  : ''
                            }
                          >
                            {col.missingCount.toLocaleString()} ({col.missingPct.toFixed(1)}%)
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {col.uniqueCount.toLocaleString()}
                        </td>
                        <td className="max-w-md px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                          {summaryText}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {col.qualityFlags.length === 0 ? (
                            <span className="text-slate-400">Nominal</span>
                          ) : (
                            <span>
                              {col.qualityFlags
                                .map((f) => FLAG_LABELS[f] ?? f)
                                .join(' · ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                  <th className="px-3 py-2.5 font-mono font-semibold text-slate-400">#</th>
                  {profile.columns.map((col) => (
                    <th
                      key={col.name}
                      className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap"
                    >
                      {col.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profile.previewRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-mono text-slate-400 tabular-nums">
                      {rIdx + 1}
                    </td>
                    {profile.columns.map((col) => {
                      const val = row[col.name] ?? '';
                      return (
                        <td
                          key={col.name}
                          className="max-w-52 truncate px-3 py-2 font-mono tabular-nums"
                          title={val || 'Missing'}
                        >
                          {val === '' ? (
                            <span className="italic text-slate-400">missing</span>
                          ) : (
                            <span className="text-slate-800">{val}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
