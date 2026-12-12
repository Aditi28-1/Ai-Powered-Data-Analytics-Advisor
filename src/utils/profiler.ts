import type {
  CategoricalStats,
  ColumnProfile,
  CorrelationPair,
  DatasetProfile,
  DatetimeStats,
  GeminiProfilePayload,
  InferredColumnType,
  NumericStats,
  ParsedDatasetResult,
  QualityIssue,
  QualityIssueType,
} from '../types/analytics.ts';

const MISSING_TOKENS = new Set(['', 'na', 'n/a', 'null', '-', '?']);

export function isMissingValue(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined) return true;
  const trimmed = String(raw).trim();
  if (trimmed === '') return true;
  return MISSING_TOKENS.has(trimmed.toLowerCase());
}

function tryParseNumeric(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Reject values with date/time separators that look like dates
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) return null;
  if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(trimmed)) return null;

  let cleaned = trimmed.replace(/^[$€£¥₹]\s*/, '').replace(/%$/, '').trim();
  // Handle negative currency like -$120.50 or ($120.50)
  let negative = false;
  if (/^\(.*\)$/.test(cleaned)) {
    negative = true;
    cleaned = cleaned.slice(1, -1).replace(/^[$€£¥₹]\s*/, '').trim();
  }
  // Remove comma thousands separators like 1,234,567.89
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  }

  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return negative ? -num : num;
}

function tryParseDatetime(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length < 6 || trimmed.length > 40) return null;
  // Require explicit date or time structural markers so plain numbers don't parse as dates
  const hasDateStructure =
    /^\d{4}[-/]\d{1,2}([-/]\d{1,2})?([T\s]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(
      trimmed
    ) ||
    /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(\s+\d{1,2}:\d{2}(:\d{2})?(\s?[APap][Mm])?)?$/.test(
      trimmed
    ) ||
    /^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}(\s+\d{1,2}:\d{2})?$/.test(trimmed) ||
    /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}$/.test(trimmed) ||
    /^[A-Za-z]{3,9}[-/\s]\d{4}$/.test(trimmed);

  if (!hasDateStructure) return null;

  const ts = Date.parse(trimmed);
  if (!Number.isFinite(ts)) return null;
  const year = new Date(ts).getUTCFullYear();
  if (year < 1900 || year > 2150) return null;
  return ts;
}

const BOOLEAN_TOKENS = new Set([
  'true',
  'false',
  'yes',
  'no',
  'y',
  'n',
  't',
  'f',
  '0',
  '1',
]);

const ID_NAME_REGEX =
  /^(id|.*_id|.*id|uuid|guid|email|e_mail|phone|mobile|ssn|sku|code|order_no|invoice_no|account_no|customer_key|user_key|record_id|transaction_id)$/i;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHONE_REGEX = /^(\+?\d[\d\s().-]{6,}\d)$/;
const PREFIXED_ID_REGEX = /^[A-Za-z]{1,6}[-_#]?\d{3,}$/;

function looksLikePhone(val: string): boolean {
  if (tryParseDatetime(val) !== null) return false;
  if (!PHONE_REGEX.test(val)) return false;
  const digits = val.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

const PII_NAME_REGEX =
  /(^email$|_email$|email_address|^e_mail$|_e_mail$|^phone$|_phone$|phone_number|mobile|ssn|tax_id|passport|license|credit_card|card_no|ip_address|first_name|last_name|full_name|customer_name|contact_name)/i;

function maskCellValue(
  colName: string,
  colType: InferredColumnType,
  rawVal: string
): string {
  if (isMissingValue(rawVal)) return '';
  const trimmed = rawVal.trim();

  if (EMAIL_REGEX.test(trimmed)) {
    const atIdx = trimmed.indexOf('@');
    const domain = trimmed.slice(atIdx + 1);
    return `${trimmed[0] ?? '*'}***@${domain}`;
  }

  if (UUID_REGEX.test(trimmed)) {
    return `${trimmed.slice(0, 4)}****-****-****`;
  }

  if (colType === 'identifier') {
    if (trimmed.length <= 4) return '***';
    return `[ID_***${trimmed.slice(-3)}]`;
  }

  if (colType !== 'numeric' && colType !== 'boolean' && colType !== 'datetime') {
    if (PII_NAME_REGEX.test(colName)) {
      if (looksLikePhone(trimmed)) {
        const digits = trimmed.replace(/\D/g, '');
        return `***-***-${digits.slice(-4) || '****'}`;
      }
      return '[MASKED_PII]';
    }

    if (looksLikePhone(trimmed) && /[\s\-().+]/.test(trimmed)) {
      const digits = trimmed.replace(/\D/g, '');
      return `***-***-${digits.slice(-4)}`;
    }
  }

  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

function formatNumCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return n.toString();
  return Math.abs(n) < 1 ? n.toPrecision(2) : n.toFixed(1);
}

function buildNumericStats(values: number[]): NumericStats {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;

  let varianceSum = 0;
  for (let i = 0; i < n; i++) {
    const d = sorted[i] - mean;
    varianceSum += d * d;
  }
  const stdDev = n > 1 ? Math.sqrt(varianceSum / (n - 1)) : 0;

  let skewness = 0;
  if (n >= 3 && stdDev > 0) {
    let m3 = 0;
    for (let i = 0; i < n; i++) {
      const z = (sorted[i] - mean) / stdDev;
      m3 += z * z * z;
    }
    skewness = (n / ((n - 1) * (n - 2))) * m3;
  }

  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  let outlierCount = 0;
  for (let i = 0; i < n; i++) {
    if (sorted[i] < lowerFence || sorted[i] > upperFence) {
      outlierCount++;
    }
  }
  const outlierPct = (outlierCount / n) * 100;

  // Build histogram (up to 10 bins)
  const histogram: NumericStats['histogram'] = [];
  if (min === max) {
    histogram.push({
      binLabel: formatNumCompact(min),
      binStart: min,
      binEnd: max,
      count: n,
    });
  } else {
    const binCount = Math.min(10, Math.max(4, Math.ceil(Math.sqrt(n))));
    const binWidth = (max - min) / binCount;
    const counts = new Array<number>(binCount).fill(0);
    for (let i = 0; i < n; i++) {
      let b = Math.floor((sorted[i] - min) / binWidth);
      if (b >= binCount) b = binCount - 1;
      if (b < 0) b = 0;
      counts[b]++;
    }
    for (let b = 0; b < binCount; b++) {
      const binStart = min + b * binWidth;
      const binEnd = b === binCount - 1 ? max : min + (b + 1) * binWidth;
      histogram.push({
        binLabel: `${formatNumCompact(binStart)}–${formatNumCompact(binEnd)}`,
        binStart,
        binEnd,
        count: counts[b],
      });
    }
  }

  return {
    min,
    max,
    mean,
    median,
    stdDev,
    q1,
    q3,
    iqr,
    skewness,
    outlierCount,
    outlierPct,
    lowerFence,
    upperFence,
    histogram,
  };
}

function buildDatetimeStats(timestamps: number[]): DatetimeStats {
  const sorted = [...timestamps].sort((a, b) => a - b);
  const minTs = sorted[0];
  const maxTs = sorted[sorted.length - 1];
  const spanDays = (maxTs - minTs) / (1000 * 60 * 60 * 24);

  const uniqueSorted = Array.from(new Set(sorted));
  const diffs: number[] = [];
  for (let i = 1; i < uniqueSorted.length; i++) {
    const d = uniqueSorted[i] - uniqueSorted[i - 1];
    if (d > 0) diffs.push(d);
  }

  let granularity: DatetimeStats['granularity'] = 'irregular';
  if (diffs.length > 0) {
    diffs.sort((a, b) => a - b);
    const medianDiffMs = diffs[Math.floor(diffs.length / 2)];
    const minuteMs = 60 * 1000;
    const hourMs = 60 * minuteMs;
    const dayMs = 24 * hourMs;
    if (medianDiffMs < minuteMs) granularity = 'sub-minute';
    else if (medianDiffMs < 12 * hourMs) granularity = 'hourly';
    else if (medianDiffMs <= 2 * dayMs) granularity = 'daily';
    else if (medianDiffMs <= 10 * dayMs) granularity = 'weekly';
    else if (medianDiffMs <= 45 * dayMs) granularity = 'monthly';
    else if (medianDiffMs <= 400 * dayMs) granularity = 'yearly';
  }

  const formatIso = (ts: number) => {
    const d = new Date(ts);
    const hasTime =
      d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0 || d.getUTCSeconds() !== 0;
    return hasTime ? d.toISOString().slice(0, 16).replace('T', ' ') : d.toISOString().slice(0, 10);
  };

  // Build timeline buckets (up to 12 buckets)
  const timeline: DatetimeStats['timeline'] = [];
  if (minTs === maxTs) {
    timeline.push({ bucket: formatIso(minTs).slice(0, 10), count: sorted.length });
  } else {
    const bucketCount = Math.min(12, Math.max(4, uniqueSorted.length));
    const width = (maxTs - minTs) / bucketCount;
    const counts = new Array<number>(bucketCount).fill(0);
    for (const ts of sorted) {
      let b = Math.floor((ts - minTs) / width);
      if (b >= bucketCount) b = bucketCount - 1;
      counts[b]++;
    }
    for (let b = 0; b < bucketCount; b++) {
      const start = minTs + b * width;
      timeline.push({
        bucket: new Date(start).toISOString().slice(0, 10),
        count: counts[b],
      });
    }
  }

  return {
    minDate: formatIso(minTs),
    maxDate: formatIso(maxTs),
    spanDays,
    granularity,
    timeline,
  };
}

function buildCategoricalStats(
  freqMap: Map<string, number>,
  nonMissingCount: number
): CategoricalStats {
  const entries = Array.from(freqMap.entries()).sort((a, b) => b[1] - a[1]);
  const topValues = entries.slice(0, 8).map(([value, count]) => ({
    value,
    count,
    pct: nonMissingCount > 0 ? (count / nonMissingCount) * 100 : 0,
  }));

  let classImbalanceRatio: number | null = null;
  let majorityClassPct: number | null = null;

  if (entries.length >= 2 && entries.length <= 25 && nonMissingCount > 0) {
    const maxCount = entries[0][1];
    const minCount = entries[entries.length - 1][1];
    majorityClassPct = (maxCount / nonMissingCount) * 100;
    classImbalanceRatio = minCount > 0 ? maxCount / minCount : maxCount;
  } else if (entries.length === 1 && nonMissingCount > 0) {
    majorityClassPct = 100;
  }

  return {
    topValues,
    classImbalanceRatio,
    majorityClassPct,
  };
}

function computePearsonR(
  a: Array<number | null>,
  b: Array<number | null>
): { r: number; n: number } | null {
  let n = 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    if (va !== null && vb !== null) {
      n++;
      sumA += va;
      sumB += vb;
    }
  }
  if (n < 5) return null;
  const meanA = sumA / n;
  const meanB = sumB / n;

  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i];
    const vb = b[i];
    if (va !== null && vb !== null) {
      const da = va - meanA;
      const db = vb - meanB;
      cov += da * db;
      varA += da * da;
      varB += db * db;
    }
  }
  const denom = Math.sqrt(varA * varB);
  if (denom === 0) return null;
  return { r: cov / denom, n };
}

// (PII masking helpers defined above)

export function profileDataset(parsed: ParsedDatasetResult): DatasetProfile {
  const { headers, originalHeaders, rows } = parsed;
  const rowCount = rows.length;
  const columnCount = headers.length;

  // Duplicate row detection & memory estimate
  const seenRows = new Set<string>();
  let duplicateRowCount = 0;
  let charTotal = 0;
  for (let r = 0; r < rowCount; r++) {
    const row = rows[r];
    let key = '';
    for (let c = 0; c < columnCount; c++) {
      const cell = row[c] ?? '';
      charTotal += cell.length;
      key += (c > 0 ? '\u0001' : '') + (isMissingValue(cell) ? '\u0000' : cell);
    }
    if (seenRows.has(key)) {
      duplicateRowCount++;
    } else {
      seenRows.add(key);
    }
  }
  const memorySizeBytes = Math.max(
    parsed.fileSizeBytes,
    charTotal * 2 + rowCount * columnCount * 16
  );

  const columns: ColumnProfile[] = [];
  const numericColumnVectors = new Map<string, Array<number | null>>();
  let totalMissingCells = 0;

  for (let colIdx = 0; colIdx < columnCount; colIdx++) {
    const name = headers[colIdx];
    const originalName = originalHeaders[colIdx] ?? name;

    let missingCount = 0;
    const nonMissingValues: string[] = [];
    const freqMap = new Map<string, number>();

    let numericMatches = 0;
    let dateMatches = 0;
    let boolMatches = 0;
    let idPatternMatches = 0;
    let totalWordCount = 0;
    let totalCharLen = 0;

    const parsedNums: Array<number | null> = new Array(rowCount).fill(null);
    const parsedDates: number[] = [];

    for (let r = 0; r < rowCount; r++) {
      const raw = rows[r][colIdx] ?? '';
      if (isMissingValue(raw)) {
        missingCount++;
        continue;
      }
      const val = raw.trim();
      nonMissingValues.push(val);
      freqMap.set(val, (freqMap.get(val) ?? 0) + 1);
      totalCharLen += val.length;
      totalWordCount += val.split(/\s+/).filter(Boolean).length;

      const lower = val.toLowerCase();
      if (BOOLEAN_TOKENS.has(lower)) {
        boolMatches++;
      }

      const num = tryParseNumeric(val);
      if (num !== null) {
        numericMatches++;
        parsedNums[r] = num;
      }

      const dt = tryParseDatetime(val);
      if (dt !== null) {
        dateMatches++;
        parsedDates.push(dt);
      }

      if (
        EMAIL_REGEX.test(val) ||
        UUID_REGEX.test(val) ||
        PREFIXED_ID_REGEX.test(val) ||
        looksLikePhone(val)
      ) {
        idPatternMatches++;
      }
    }

    totalMissingCells += missingCount;
    const nonMissingCount = nonMissingValues.length;
    const missingPct = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;
    const uniqueCount = freqMap.size;
    const uniquePct = nonMissingCount > 0 ? (uniqueCount / nonMissingCount) * 100 : 0;
    const uniqueRatio = nonMissingCount > 0 ? uniqueCount / nonMissingCount : 0;

    const numRatio = nonMissingCount > 0 ? numericMatches / nonMissingCount : 0;
    const dateRatio = nonMissingCount > 0 ? dateMatches / nonMissingCount : 0;
    const boolRatio = nonMissingCount > 0 ? boolMatches / nonMissingCount : 0;
    const idPatternRatio = nonMissingCount > 0 ? idPatternMatches / nonMissingCount : 0;
    const avgLen = nonMissingCount > 0 ? totalCharLen / nonMissingCount : 0;
    const avgWords = nonMissingCount > 0 ? totalWordCount / nonMissingCount : 0;

    // Infer column type
    let inferredType: InferredColumnType = 'categorical';
    const isIdNamed = ID_NAME_REGEX.test(name);

    // Check if strictly sequential integer 1..N or 0..N-1
    let isSequentialInt = false;
    if (numRatio === 1 && uniqueRatio === 1 && nonMissingCount >= 10) {
      const nums = parsedNums.filter((v): v is number => v !== null);
      if (nums.every((v) => Number.isInteger(v))) {
        let sequential = true;
        for (let i = 1; i < Math.min(nums.length, 50); i++) {
          if (nums[i] - nums[i - 1] !== 1) {
            sequential = false;
            break;
          }
        }
        isSequentialInt = sequential;
      }
    }

    if (nonMissingCount === 0) {
      inferredType = 'categorical';
    } else if (dateRatio >= 0.85) {
      inferredType = 'datetime';
    } else if (
      (isIdNamed && uniqueRatio >= 0.7 && nonMissingCount >= 5) ||
      (idPatternRatio >= 0.85 && uniqueRatio >= 0.6) ||
      (isSequentialInt && (isIdNamed || /^(row|index|idx|seq|no)$/i.test(name))) ||
      (uniqueRatio >= 0.98 && nonMissingCount >= 20 && numRatio < 0.9 && dateRatio < 0.9 && avgWords < 3)
    ) {
      inferredType = 'identifier';
    } else if (
      boolRatio === 1 &&
      uniqueCount <= 2 &&
      nonMissingValues.every((v) => BOOLEAN_TOKENS.has(v.toLowerCase()))
    ) {
      inferredType = 'boolean';
    } else if (numRatio >= 0.85) {
      inferredType = 'numeric';
    } else if (avgWords >= 4 || (avgLen > 45 && uniqueRatio > 0.5)) {
      inferredType = 'text';
    } else {
      inferredType = 'categorical';
    }

    // Detect mixed types (ignoring boolean overlap with 0/1 numeric)
    let mixedTypeDetails: ColumnProfile['mixedTypeDetails'];
    if (nonMissingCount >= 5 && inferredType !== 'identifier' && inferredType !== 'text') {
      if (inferredType === 'numeric' && numRatio < 0.97) {
        const minorityCount = nonMissingCount - numericMatches;
        const minorityPct = (minorityCount / nonMissingCount) * 100;
        if (minorityPct >= 3 || minorityCount >= 2) {
          mixedTypeDetails = {
            dominantKind: 'numeric',
            minorityKind: 'non-numeric strings',
            minorityPct,
          };
        }
      } else if (inferredType === 'datetime' && dateRatio < 0.97) {
        const minorityCount = nonMissingCount - dateMatches;
        const minorityPct = (minorityCount / nonMissingCount) * 100;
        if (minorityPct >= 3 || minorityCount >= 2) {
          mixedTypeDetails = {
            dominantKind: 'datetime',
            minorityKind: 'unparseable date strings',
            minorityPct,
          };
        }
      } else if (inferredType === 'categorical' && numRatio >= 0.15 && numRatio < 0.85) {
        mixedTypeDetails = {
          dominantKind: 'text / categorical',
          minorityKind: 'numeric values',
          minorityPct: numRatio * 100,
        };
      }
    }

    const qualityFlags: QualityIssueType[] = [];

    let numericStats: NumericStats | undefined;
    let categoricalStats: CategoricalStats | undefined;
    let datetimeStats: DatetimeStats | undefined;

    if (inferredType === 'numeric') {
      const validNums = parsedNums.filter((v): v is number => v !== null);
      if (validNums.length > 0) {
        numericStats = buildNumericStats(validNums);
        numericColumnVectors.set(name, parsedNums);
        if (
          numericStats.outlierCount > 0 &&
          (numericStats.outlierPct >= 5 || (numericStats.outlierCount >= 4 && numericStats.outlierPct >= 1.5))
        ) {
          qualityFlags.push('outliers');
        }
      }
    } else if (inferredType === 'datetime') {
      if (parsedDates.length > 0) {
        datetimeStats = buildDatetimeStats(parsedDates);
      }
    } else {
      categoricalStats = buildCategoricalStats(freqMap, nonMissingCount);
      if (
        (inferredType === 'categorical' || inferredType === 'boolean') &&
        uniqueCount >= 2 &&
        uniqueCount <= 20 &&
        categoricalStats.majorityClassPct !== null &&
        (categoricalStats.majorityClassPct >= 80 ||
          (categoricalStats.classImbalanceRatio !== null &&
            categoricalStats.classImbalanceRatio >= 5))
      ) {
        qualityFlags.push('class_imbalance');
      }
    }

    if (missingPct >= 20) {
      qualityFlags.push('high_missingness');
    }
    if (uniqueCount <= 1) {
      qualityFlags.push('constant_column');
    }
    if (inferredType === 'identifier') {
      qualityFlags.push('likely_id');
    }
    if (
      inferredType === 'categorical' &&
      uniqueCount > 30 &&
      uniqueRatio > 0.5 &&
      nonMissingCount >= 20
    ) {
      qualityFlags.push('high_cardinality');
    }
    if (mixedTypeDetails) {
      qualityFlags.push('mixed_types');
    }

    columns.push({
      name,
      originalName,
      index: colIdx,
      inferredType,
      nonMissingCount,
      missingCount,
      missingPct,
      uniqueCount,
      uniquePct,
      numericStats,
      categoricalStats,
      datetimeStats,
      mixedTypeDetails,
      qualityFlags,
    });
  }

  // Pairwise numeric Pearson correlations (limit to first 25 numeric cols for speed)
  const numericCols = Array.from(numericColumnVectors.keys()).slice(0, 25);
  const strongCorrelations: CorrelationPair[] = [];
  for (let i = 0; i < numericCols.length; i++) {
    for (let j = i + 1; j < numericCols.length; j++) {
      const colA = numericCols[i];
      const colB = numericCols[j];
      const vecA = numericColumnVectors.get(colA)!;
      const vecB = numericColumnVectors.get(colB)!;
      const res = computePearsonR(vecA, vecB);
      if (res && Math.abs(res.r) >= 0.85) {
        strongCorrelations.push({
          colA,
          colB,
          pearsonR: res.r,
          sampleCount: res.n,
        });
      }
    }
  }
  strongCorrelations.sort((a, b) => Math.abs(b.pearsonR) - Math.abs(a.pearsonR));

  // Build qualityIssues list
  const qualityIssues: QualityIssue[] = [];
  let issueIdx = 1;

  for (const col of columns) {
    if (col.qualityFlags.includes('high_missingness')) {
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'high_missingness',
        severity: col.missingPct >= 50 ? 'critical' : 'warning',
        columns: [col.name],
        title: `High missingness in "${col.name}"`,
        description: `${col.missingCount.toLocaleString()} of ${rowCount.toLocaleString()} values (${col.missingPct.toFixed(1)}%) are missing.`,
        metricValue: `${col.missingPct.toFixed(1)}% missing`,
      });
    }
    if (col.qualityFlags.includes('constant_column')) {
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'constant_column',
        severity: 'warning',
        columns: [col.name],
        title: `Constant or empty column "${col.name}"`,
        description:
          col.uniqueCount === 0
            ? 'Column contains only missing values and carries zero information.'
            : 'Column has only 1 distinct non-missing value (zero variance).',
        metricValue: `${col.uniqueCount} unique`,
      });
    }
    if (col.qualityFlags.includes('mixed_types') && col.mixedTypeDetails) {
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'mixed_types',
        severity: 'warning',
        columns: [col.name],
        title: `Mixed data types in "${col.name}"`,
        description: `Primarily ${col.mixedTypeDetails.dominantKind}, but ${col.mixedTypeDetails.minorityPct.toFixed(1)}% of entries are ${col.mixedTypeDetails.minorityKind}.`,
        metricValue: `${col.mixedTypeDetails.minorityPct.toFixed(1)}% mixed`,
      });
    }
    if (col.qualityFlags.includes('likely_id')) {
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'likely_id',
        severity: 'info',
        columns: [col.name],
        title: `Identifier column "${col.name}"`,
        description: `${col.uniquePct.toFixed(1)}% unique values with identifier formatting; should be excluded from ML feature matrices.`,
        metricValue: `${col.uniquePct.toFixed(0)}% unique`,
      });
    }
    if (col.qualityFlags.includes('high_cardinality')) {
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'high_cardinality',
        severity: 'warning',
        columns: [col.name],
        title: `High cardinality in "${col.name}"`,
        description: `${col.uniqueCount.toLocaleString()} distinct categories (${col.uniquePct.toFixed(1)}% unique), which can inflate one-hot dimensions or cause overfitting.`,
        metricValue: `${col.uniqueCount.toLocaleString()} levels`,
      });
    }
    if (col.qualityFlags.includes('outliers') && col.numericStats) {
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'outliers',
        severity: col.numericStats.outlierPct >= 10 ? 'warning' : 'info',
        columns: [col.name],
        title: `Outliers detected in "${col.name}"`,
        description: `${col.numericStats.outlierCount.toLocaleString()} values (${col.numericStats.outlierPct.toFixed(1)}%) fall outside 1.5×IQR fences [${formatNumCompact(col.numericStats.lowerFence)}, ${formatNumCompact(col.numericStats.upperFence)}].`,
        metricValue: `${col.numericStats.outlierCount.toLocaleString()} outliers`,
      });
    }
    if (col.qualityFlags.includes('class_imbalance') && col.categoricalStats) {
      const ratio = col.categoricalStats.classImbalanceRatio;
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'class_imbalance',
        severity: (col.categoricalStats.majorityClassPct ?? 0) >= 90 ? 'warning' : 'info',
        columns: [col.name],
        title: `Class imbalance in "${col.name}"`,
        description: `Top category "${col.categoricalStats.topValues[0]?.value}" represents ${col.categoricalStats.majorityClassPct?.toFixed(1)}% of non-missing rows${ratio ? ` (${ratio.toFixed(1)}:1 imbalance ratio)` : ''}.`,
        metricValue: `${col.categoricalStats.majorityClassPct?.toFixed(0)}% majority`,
      });
    }
  }

  for (const corr of strongCorrelations) {
    const absR = Math.abs(corr.pearsonR);
    if (absR >= 0.96 && corr.sampleCount >= 10) {
      const colAObj = columns.find((c) => c.name === corr.colA);
      const colBObj = columns.find((c) => c.name === corr.colB);
      colAObj?.qualityFlags.push('possible_target_leakage');
      colBObj?.qualityFlags.push('possible_target_leakage');
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'possible_target_leakage',
        severity: 'critical',
        columns: [corr.colA, corr.colB],
        title: `Near-deterministic correlation / possible leakage (${corr.colA} ↔ ${corr.colB})`,
        description: `Pearson r = ${corr.pearsonR.toFixed(3)} across ${corr.sampleCount.toLocaleString()} rows. One column may be directly derived from or leak the other.`,
        metricValue: `r = ${corr.pearsonR.toFixed(3)}`,
      });
    } else {
      colFlagCorrelation(columns, corr.colA, corr.colB);
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'strong_correlations',
        severity: 'warning',
        columns: [corr.colA, corr.colB],
        title: `Strong collinearity (${corr.colA} ↔ ${corr.colB})`,
        description: `Pearson r = ${corr.pearsonR.toFixed(3)}. Linear models may suffer unstable coefficients without regularization or feature selection.`,
        metricValue: `r = ${corr.pearsonR.toFixed(3)}`,
      });
    }
  }

  // Heuristic post-outcome leakage check by column name pairing
  const LEAKAGE_NAME_PATTERNS =
    /(churn_date|cancel_date|cancellation_reason|refund_amount|return_date|is_returned|settlement_amount|payout_amount|closed_date|resolution_date|default_date)/i;
  for (const col of columns) {
    if (LEAKAGE_NAME_PATTERNS.test(col.name) && !col.qualityFlags.includes('possible_target_leakage')) {
      col.qualityFlags.push('possible_target_leakage');
      qualityIssues.push({
        id: `issue-${issueIdx++}`,
        type: 'possible_target_leakage',
        severity: 'warning',
        columns: [col.name],
        title: `Potential post-outcome leakage column "${col.name}"`,
        description: `Column name suggests a post-event outcome or resolution attribute; verify whether it is known at prediction time.`,
        metricValue: 'Leakage check',
      });
    }
  }

  // Deduplicate qualityFlags per column
  for (const col of columns) {
    col.qualityFlags = Array.from(new Set(col.qualityFlags));
  }

  const typeCounts: Record<InferredColumnType, number> = {
    numeric: 0,
    categorical: 0,
    boolean: 0,
    datetime: 0,
    text: 0,
    identifier: 0,
  };
  for (const col of columns) {
    typeCounts[col.inferredType]++;
  }

  const totalCells = rowCount * columnCount;
  const overallMissingPct = totalCells > 0 ? (totalMissingCells / totalCells) * 100 : 0;
  const duplicateRowPct = rowCount > 0 ? (duplicateRowCount / rowCount) * 100 : 0;

  // Preview rows (first 50)
  const previewRows: Array<Record<string, string>> = rows.slice(0, 50).map((row) => {
    const obj: Record<string, string> = {};
    for (let c = 0; c < columnCount; c++) {
      obj[headers[c]] = isMissingValue(row[c]) ? '' : row[c];
    }
    return obj;
  });

  // Masked sample rows (evenly spaced 5 rows) for Gemini
  const sampleIndices: number[] = [];
  if (rowCount <= 5) {
    for (let i = 0; i < rowCount; i++) sampleIndices.push(i);
  } else {
    for (let i = 0; i < 5; i++) {
      sampleIndices.push(Math.floor((i * (rowCount - 1)) / 4));
    }
  }

  const maskedSampleRows: Array<Record<string, string>> = sampleIndices.map((rIdx) => {
    const obj: Record<string, string> = {};
    // For ultra-wide datasets (> 40 columns), keep sample row keys compact to first 40 columns
    const maxColsInSample = Math.min(columnCount, 40);
    for (let c = 0; c < maxColsInSample; c++) {
      const col = columns[c];
      obj[col.name] = maskCellValue(col.name, col.inferredType, rows[rIdx][c] ?? '');
    }
    return obj;
  });

  return {
    fileName: parsed.fileName,
    sheetName: parsed.sheetName,
    fileSizeBytes: parsed.fileSizeBytes,
    memorySizeBytes: memorySizeBytes,
    totalRowsInFile: parsed.totalRowsInFile,
    rowCount,
    wasSampled: parsed.wasSampled,
    columnCount,
    duplicateRowCount,
    duplicateRowPct,
    totalMissingCells,
    overallMissingPct,
    detectedDelimiter: parsed.detectedDelimiter,
    detectedEncoding: parsed.detectedEncoding,
    parsingNotices: parsed.parsingNotices,
    typeCounts,
    columns,
    qualityIssues,
    strongCorrelations,
    previewRows,
    maskedSampleRows,
  };
}

function colFlagCorrelation(columns: ColumnProfile[], colA: string, colB: string) {
  const a = columns.find((c) => c.name === colA);
  const b = columns.find((c) => c.name === colB);
  a?.qualityFlags.push('strong_correlations');
  b?.qualityFlags.push('strong_correlations');
}

export function buildGeminiPayload(
  profile: DatasetProfile,
  businessGoal?: string
): GeminiProfilePayload {
  const isWide = profile.columns.length > 35;

  return {
    fileName: profile.fileName,
    sheetName: profile.sheetName,
    businessGoal: businessGoal?.trim() ? businessGoal.trim().slice(0, 1000) : undefined,
    rowCount: profile.rowCount,
    totalRowsInFile: profile.totalRowsInFile,
    columnCount: profile.columnCount,
    duplicateRowCount: profile.duplicateRowCount,
    overallMissingPct: Number(profile.overallMissingPct.toFixed(2)),
    memorySizeBytes: profile.memorySizeBytes,
    columns: profile.columns.map((col, idx) => {
      const includeDetails = !isWide || idx < 35 || col.qualityFlags.length > 0;
      return {
        name: col.name,
        inferredType: col.inferredType,
        missingCount: col.missingCount,
        missingPct: Number(col.missingPct.toFixed(2)),
        uniqueCount: col.uniqueCount,
        uniquePct: Number(col.uniquePct.toFixed(2)),
        qualityFlags: col.qualityFlags,
        numericSummary:
          includeDetails && col.numericStats
            ? {
                min: Number(col.numericStats.min.toFixed(4)),
                max: Number(col.numericStats.max.toFixed(4)),
                mean: Number(col.numericStats.mean.toFixed(4)),
                median: Number(col.numericStats.median.toFixed(4)),
                stdDev: Number(col.numericStats.stdDev.toFixed(4)),
                skewness: Number(col.numericStats.skewness.toFixed(3)),
                outlierCount: col.numericStats.outlierCount,
              }
            : undefined,
        categoricalSummary:
          includeDetails && col.categoricalStats
            ? {
                topValues: col.categoricalStats.topValues
                  .slice(0, isWide ? 4 : 6)
                  .map((tv) => ({
                    value: tv.value.length > 40 ? `${tv.value.slice(0, 37)}...` : tv.value,
                    count: tv.count,
                    pct: Number(tv.pct.toFixed(2)),
                  })),
                classImbalanceRatio:
                  col.categoricalStats.classImbalanceRatio !== null
                    ? Number(col.categoricalStats.classImbalanceRatio.toFixed(2))
                    : null,
                majorityClassPct:
                  col.categoricalStats.majorityClassPct !== null
                    ? Number(col.categoricalStats.majorityClassPct.toFixed(2))
                    : null,
              }
            : undefined,
        datetimeSummary:
          includeDetails && col.datetimeStats
            ? {
                minDate: col.datetimeStats.minDate,
                maxDate: col.datetimeStats.maxDate,
                spanDays: Number(col.datetimeStats.spanDays.toFixed(1)),
                granularity: col.datetimeStats.granularity,
              }
            : undefined,
      };
    }),
    qualityIssues: profile.qualityIssues.slice(0, 40).map((issue) => ({
      type: issue.type,
      severity: issue.severity,
      columns: issue.columns,
      description: issue.description,
    })),
    strongCorrelations: profile.strongCorrelations.slice(0, 20).map((c) => ({
      colA: c.colA,
      colB: c.colB,
      pearsonR: Number(c.pearsonR.toFixed(3)),
      sampleCount: c.sampleCount,
    })),
    maskedSampleRows: profile.maskedSampleRows,
  };
}
