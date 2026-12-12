import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  RefreshCw,
} from 'lucide-react';
import type { AdvisorRecommendation, DatasetProfile } from '../types/analytics.ts';
import { downloadMarkdownReport } from '../utils/reportExport.ts';

interface RecommendationsStepProps {
  profile: DatasetProfile;
  recommendation: AdvisorRecommendation;
  businessGoal: string;
  onBusinessGoalChange: (goal: string) => void;
  isAnalyzing: boolean;
  analyzeError: { message: string; retryable: boolean } | null;
  onReanalyze: () => void;
  onBackToProfile: () => void;
}

export function RecommendationsStep({
  profile,
  recommendation,
  businessGoal,
  onBusinessGoalChange,
  isAnalyzing,
  analyzeError,
  onReanalyze,
  onBackToProfile,
}: RecommendationsStepProps) {
  const {
    datasetSummary,
    likelyDomain,
    dataSufficiency,
    preprocessingSteps,
    objectives,
    statisticalTechniques,
    businessApplications,
    validationWarnings,
  } = recommendation;

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-6 py-8">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <span>ML & Analytics Strategy</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-700">{likelyDomain}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{profile.fileName}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Recommended Analytical & Modeling Strategy
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{datasetSummary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBackToProfile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Profile</span>
          </button>

          <button
            type="button"
            onClick={() => downloadMarkdownReport(profile, recommendation, businessGoal)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Report</span>
          </button>
        </div>
      </div>

      {/* Re-run with adjusted Business Goal */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label
            htmlFor="refine-goal"
            className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
          >
            Business Goal:
          </label>
          <input
            id="refine-goal"
            type="text"
            value={businessGoal}
            onChange={(e) => onBusinessGoalChange(e.target.value)}
            placeholder="Optional — refine your objective and re-run recommendations..."
            maxLength={600}
            className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-blue-700"
          />
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onReanalyze}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isAnalyzing ? 'Refreshing...' : 'Re-run Analysis'}</span>
          </button>
        </div>

        {analyzeError && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{analyzeError.message}</span>
            </div>
            {analyzeError.retryable && (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={onReanalyze}
                className="rounded border border-red-300 bg-white px-2.5 py-1 font-semibold text-red-800 hover:bg-red-100 cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </section>

      {/* Validation Warnings if any */}
      {validationWarnings && validationWarnings.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-semibold">Schema Validation Notice</p>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {validationWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Data Sufficiency Assessment */}
      <section
        className={`rounded-lg border p-5 ${
          dataSufficiency.isSufficient
            ? 'border-emerald-200 bg-emerald-50/50'
            : 'border-amber-300 bg-amber-50/60'
        }`}
      >
        <div className="flex items-start gap-3">
          {dataSufficiency.isSufficient ? (
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
          ) : (
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
              aria-hidden="true"
            />
          )}
          <div className="space-y-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Data Sufficiency Assessment:{' '}
                <span
                  className={
                    dataSufficiency.isSufficient ? 'text-emerald-800' : 'text-amber-800'
                  }
                >
                  {dataSufficiency.isSufficient
                    ? 'Ready for Modeling'
                    : 'Limited / Remediation Required First'}
                </span>
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {dataSufficiency.verdict}
              </p>
            </div>
            {dataSufficiency.caveats.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-slate-700">
                {dataSufficiency.caveats.map((caveat, i) => (
                  <li key={i}>{caveat}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Analytical Objectives (One Card Per Objective) */}
      <section className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Analytical Objectives & Algorithm Rankings
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Each objective lists only verified columns from your dataset and compares candidate
            algorithms ranked by suitability score.
          </p>
        </div>

        {objectives.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No predictive or analytical objectives could be reliably supported by this dataset in
            its current state. Review the preprocessing steps below to remediate data quality first.
          </div>
        ) : (
          <div className="space-y-8">
            {objectives.map((obj, idx) => (
              <article
                key={`${obj.title}-${idx}`}
                className="rounded-xl border border-slate-200 bg-white"
              >
                {/* Objective Header */}
                <div className="border-b border-slate-200 px-6 py-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                    <span>Objective {idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-blue-700">{obj.problemType}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Target:{' '}
                      <strong className="font-mono text-slate-800">
                        {obj.isSupervised && obj.targetVariable
                          ? obj.targetVariable
                          : 'None (Unsupervised)'}
                      </strong>
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-xl font-bold text-slate-900">{obj.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {obj.feasibilityNote}
                  </p>

                  {/* Feature & Exclusion Breakdown */}
                  <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-700">
                        Input Variables ({obj.inputVariables.length})
                      </p>
                      <p className="mt-1 font-mono text-xs leading-relaxed text-slate-700">
                        {obj.inputVariables.length > 0
                          ? obj.inputVariables.join(' · ')
                          : 'None selected'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-700">
                        Excluded Variables ({obj.excludedVariables.length})
                      </p>
                      {obj.excludedVariables.length === 0 ? (
                        <p className="mt-1 text-xs text-slate-500">None excluded</p>
                      ) : (
                        <ul className="mt-1 space-y-1 text-xs text-slate-600">
                          {obj.excludedVariables.map((ex, eIdx) => (
                            <li key={`${ex.column}-${eIdx}`}>
                              <span className="font-mono font-medium text-slate-800">
                                {ex.column}
                              </span>
                              <span className="text-slate-400"> — </span>
                              <span>{ex.reason}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>

                {/* Best Algorithm Spotlight */}
                <div className="border-b border-slate-200 bg-slate-50/80 px-6 py-4">
                  <div className="flex items-start gap-3">
                    <Award
                      className="mt-0.5 h-5 w-5 shrink-0 text-blue-700"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-blue-800">
                        Top Recommended Algorithm
                      </p>
                      <p className="mt-0.5 text-base font-bold text-slate-900">
                        {obj.bestAlgorithm.algorithm}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700">
                        {obj.bestAlgorithm.justificationAgainstRunnerUp}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Ranked Comparison Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-white text-slate-600">
                        <th className="px-5 py-3 font-semibold">Rank</th>
                        <th className="px-4 py-3 font-semibold">Algorithm</th>
                        <th className="px-4 py-3 font-semibold">Suitability</th>
                        <th className="px-4 py-3 font-semibold">Dataset-Specific Reasoning</th>
                        <th className="px-4 py-3 font-semibold">Pros & Cons</th>
                        <th className="px-5 py-3 font-semibold">Evaluation Metrics</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {obj.rankedAlgorithms.map((alg) => {
                        const isTop = alg.rank === 1;
                        return (
                          <tr
                            key={`${alg.algorithm}-${alg.rank}`}
                            className={isTop ? 'bg-blue-50/30' : 'hover:bg-slate-50/70'}
                          >
                            <td className="px-5 py-3.5 align-top font-mono font-semibold text-slate-700 tabular-nums">
                              #{alg.rank}
                            </td>
                            <td className="px-4 py-3.5 align-top font-semibold text-slate-900">
                              {alg.algorithm}
                            </td>
                            <td className="w-36 px-4 py-3.5 align-top">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {alg.suitabilityScore}
                                </span>
                                <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-200">
                                  <div
                                    className={`h-full ${isTop ? 'bg-blue-700' : 'bg-slate-500'}`}
                                    style={{ width: `${alg.suitabilityScore}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="min-w-60 px-4 py-3.5 align-top leading-relaxed text-slate-700">
                              {alg.reasoning}
                            </td>
                            <td className="min-w-56 px-4 py-3.5 align-top">
                              <div className="space-y-1.5">
                                {alg.pros.length > 0 && (
                                  <p className="text-slate-700">
                                    <span className="font-semibold text-emerald-800">Pros: </span>
                                    {alg.pros.join('; ')}
                                  </p>
                                )}
                                {alg.cons.length > 0 && (
                                  <p className="text-slate-700">
                                    <span className="font-semibold text-amber-800">Cons: </span>
                                    {alg.cons.join('; ')}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="min-w-40 px-5 py-3.5 align-top font-mono text-slate-700">
                              {alg.evaluationMetrics.join(', ')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Preprocessing Plan */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Column-Level Preprocessing Plan
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Every step is anchored to an observed issue in a specific dataset column.
          </p>
        </div>

        {preprocessingSteps.length === 0 ? (
          <p className="px-6 py-6 text-sm text-slate-600">
            No column-specific preprocessing transformations were flagged.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-5 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Column</th>
                  <th className="px-4 py-3 font-semibold">Observed Issue</th>
                  <th className="px-4 py-3 font-semibold">Recommended Action</th>
                  <th className="px-5 py-3 font-semibold">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preprocessingSteps.map((step, idx) => {
                  const prioColor =
                    step.priority === 'high'
                      ? 'text-red-700'
                      : step.priority === 'medium'
                        ? 'text-amber-700'
                        : 'text-slate-600';
                  return (
                    <tr key={`${step.column}-${idx}`} className="hover:bg-slate-50/70">
                      <td className={`px-5 py-3 align-top font-semibold uppercase ${prioColor}`}>
                        {step.priority}
                      </td>
                      <td className="px-4 py-3 align-top font-mono font-medium text-slate-900">
                        {step.column}
                      </td>
                      <td className="px-4 py-3 align-top text-slate-700">{step.issueObserved}</td>
                      <td className="px-4 py-3 align-top font-medium text-slate-900">
                        {step.action}
                      </td>
                      <td className="px-5 py-3 align-top leading-relaxed text-slate-600">
                        {step.rationale}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Statistical & Analytical Techniques */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Statistical & Analytical Techniques
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Hypothesis tests, decomposition methods, and diagnostic analyses mapped to your schema.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {statisticalTechniques.map((tech, idx) => (
            <div
              key={`${tech.technique}-${idx}`}
              className="grid grid-cols-1 gap-3 px-6 py-4 md:grid-cols-12"
            >
              <div className="md:col-span-4">
                <p className="text-sm font-semibold text-slate-900">{tech.technique}</p>
                <p className="mt-1 font-mono text-xs text-slate-600">
                  Columns:{' '}
                  {tech.applicableColumns.length > 0
                    ? tech.applicableColumns.join(', ')
                    : '—'}
                </p>
              </div>
              <div className="md:col-span-4">
                <p className="text-xs font-semibold text-slate-500">Purpose</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">{tech.purpose}</p>
              </div>
              <div className="md:col-span-4">
                <p className="text-xs font-semibold text-slate-500">Expected Insight</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                  {tech.insightExpected}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Business Applications, Expected Outcomes & Limitations */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Business Applications, Expected Outcomes & Limitations
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-5 py-3 font-semibold">Application</th>
                <th className="px-4 py-3 font-semibold">Expected Outcome</th>
                <th className="px-5 py-3 font-semibold">Limitations & Constraints</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {businessApplications.map((app, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="w-1/4 px-5 py-3.5 align-top font-semibold text-slate-900">
                    {app.application}
                  </td>
                  <td className="w-3/8 px-4 py-3.5 align-top leading-relaxed text-slate-700">
                    {app.expectedOutcome}
                  </td>
                  <td className="w-3/8 px-5 py-3.5 align-top leading-relaxed text-slate-600">
                    {app.limitations}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
