import type { AdvisorRecommendation, DatasetProfile } from '../types/analytics.ts';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateMarkdownReport(
  profile: DatasetProfile,
  recommendation: AdvisorRecommendation,
  businessGoal?: string
): string {
  const lines: string[] = [];
  const generatedAt = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC';

  lines.push(`# Data Analytics Advisory Report: ${profile.fileName}`);
  if (profile.sheetName) {
    lines.push(`**Worksheet:** ${profile.sheetName}`);
  }
  lines.push(`**Generated:** ${generatedAt}`);
  lines.push(`**Likely Domain:** ${recommendation.likelyDomain}`);
  if (businessGoal?.trim()) {
    lines.push(`**Stated Business Goal:** ${businessGoal.trim()}`);
  }
  lines.push('');

  lines.push('## 1. Executive Summary & Data Sufficiency');
  lines.push(recommendation.datasetSummary);
  lines.push('');
  lines.push(
    `**Data Sufficiency Verdict:** ${recommendation.dataSufficiency.isSufficient ? 'Sufficient for modeling' : 'Limited / Remediation required first'} — ${recommendation.dataSufficiency.verdict}`
  );
  if (recommendation.dataSufficiency.caveats.length > 0) {
    lines.push('');
    lines.push('**Key Caveats:**');
    for (const c of recommendation.dataSufficiency.caveats) {
      lines.push(`- ${c}`);
    }
  }
  lines.push('');

  lines.push('## 2. Dataset Profile Metrics');
  lines.push(
    `- **Rows Profiled:** ${profile.rowCount.toLocaleString()}${profile.wasSampled ? ` (sampled from ${profile.totalRowsInFile.toLocaleString()} total rows)` : ''}`
  );
  lines.push(`- **Columns:** ${profile.columnCount}`);
  lines.push(
    `- **Overall Missing Cells:** ${profile.overallMissingPct.toFixed(2)}% (${profile.totalMissingCells.toLocaleString()} cells)`
  );
  lines.push(
    `- **Duplicate Rows:** ${profile.duplicateRowCount.toLocaleString()} (${profile.duplicateRowPct.toFixed(2)}%)`
  );
  lines.push(`- **Estimated In-Memory Size:** ${formatBytes(profile.memorySizeBytes)}`);
  lines.push('');

  lines.push('### Column Summary');
  lines.push('| Column | Type | Missing | Unique | Key Statistics | Quality Flags |');
  lines.push('| --- | --- | ---: | ---: | --- | --- |');
  for (const col of profile.columns) {
    let stats = '—';
    if (col.numericStats) {
      stats = `min ${col.numericStats.min.toFixed(2)}, median ${col.numericStats.median.toFixed(2)}, max ${col.numericStats.max.toFixed(2)}, std ${col.numericStats.stdDev.toFixed(2)}, outliers ${col.numericStats.outlierCount}`;
    } else if (col.datetimeStats) {
      stats = `${col.datetimeStats.minDate} to ${col.datetimeStats.maxDate} (${col.datetimeStats.granularity})`;
    } else if (col.categoricalStats && col.categoricalStats.topValues[0]) {
      stats = `top: "${col.categoricalStats.topValues[0].value}" (${col.categoricalStats.topValues[0].pct.toFixed(1)}%)`;
    }
    const flags = col.qualityFlags.length > 0 ? col.qualityFlags.join(', ') : 'none';
    lines.push(
      `| ${col.name} | ${col.inferredType} | ${col.missingCount} (${col.missingPct.toFixed(1)}%) | ${col.uniqueCount} | ${stats} | ${flags} |`
    );
  }
  lines.push('');

  if (profile.qualityIssues.length > 0) {
    lines.push('### Detected Data Quality Issues');
    for (const issue of profile.qualityIssues) {
      lines.push(
        `- **[${issue.severity.toUpperCase()}] ${issue.title}** (${issue.columns.join(', ')}): ${issue.description}`
      );
    }
    lines.push('');
  }

  lines.push('## 3. Recommended Preprocessing Plan');
  if (recommendation.preprocessingSteps.length === 0) {
    lines.push('No major column preprocessing actions identified.');
  } else {
    lines.push('| Priority | Column | Issue Observed | Recommended Action | Rationale |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const step of recommendation.preprocessingSteps) {
      lines.push(
        `| ${step.priority.toUpperCase()} | ${step.column} | ${step.issueObserved} | ${step.action} | ${step.rationale} |`
      );
    }
  }
  lines.push('');

  lines.push('## 4. Recommended Analytical & ML Objectives');
  recommendation.objectives.forEach((obj, idx) => {
    lines.push(`### Objective ${idx + 1}: ${obj.title}`);
    lines.push(`- **Problem Type:** ${obj.problemType}`);
    lines.push(
      `- **Target Variable:** ${obj.isSupervised && obj.targetVariable ? obj.targetVariable : 'None (Unsupervised)'}`
    );
    lines.push(
      `- **Input Variables:** ${obj.inputVariables.length > 0 ? obj.inputVariables.join(', ') : 'None'}`
    );
    if (obj.excludedVariables.length > 0) {
      lines.push(
        `- **Excluded Variables:** ${obj.excludedVariables.map((e) => `${e.column} (${e.reason})`).join('; ')}`
      );
    }
    lines.push(`- **Feasibility Assessment:** ${obj.feasibilityNote}`);
    lines.push('');
    lines.push(
      `**Top Recommended Algorithm:** ${obj.bestAlgorithm.algorithm} — ${obj.bestAlgorithm.justificationAgainstRunnerUp}`
    );
    lines.push('');
    lines.push('| Rank | Algorithm | Suitability (0-100) | Reasoning | Evaluation Metrics |');
    lines.push('| ---: | --- | ---: | --- | --- |');
    for (const alg of obj.rankedAlgorithms) {
      lines.push(
        `| ${alg.rank} | ${alg.algorithm} | ${alg.suitabilityScore} | ${alg.reasoning} | ${alg.evaluationMetrics.join(', ')} |`
      );
    }
    lines.push('');
  });

  lines.push('## 5. Statistical & Analytical Techniques');
  for (const tech of recommendation.statisticalTechniques) {
    lines.push(`- **${tech.technique}** (Columns: ${tech.applicableColumns.join(', ') || '—'})`);
    lines.push(`  - Purpose: ${tech.purpose}`);
    lines.push(`  - Expected Insight: ${tech.insightExpected}`);
  }
  lines.push('');

  lines.push('## 6. Business Applications, Outcomes & Limitations');
  lines.push('| Application | Expected Outcome | Limitations |');
  lines.push('| --- | --- | --- |');
  for (const app of recommendation.businessApplications) {
    lines.push(`| ${app.application} | ${app.expectedOutcome} | ${app.limitations} |`);
  }
  lines.push('');

  return lines.join('\n');
}

export function downloadMarkdownReport(
  profile: DatasetProfile,
  recommendation: AdvisorRecommendation,
  businessGoal?: string
): void {
  const markdown = generateMarkdownReport(profile, recommendation, businessGoal);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const baseName = profile.fileName.replace(/\.[^.]+$/, '');
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${baseName}-analytics-advisor-report.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
