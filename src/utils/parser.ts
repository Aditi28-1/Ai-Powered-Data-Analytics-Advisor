import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ParseOutcome, ParsedDatasetResult, SheetSummary } from '../types/analytics.ts';

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB hard cap
export const LARGE_FILE_WARN_BYTES = 10 * 1024 * 1024; // 10 MB warning threshold
export const MAX_PROFILED_ROWS = 50000;

export class FileParseError extends Error {
  public readonly code:
    | 'UNSUPPORTED_TYPE'
    | 'FILE_TOO_LARGE'
    | 'EMPTY_FILE'
    | 'HEADER_ONLY'
    | 'CORRUPTED_FILE'
    | 'NO_VALID_SHEETS';

  constructor(
    code:
      | 'UNSUPPORTED_TYPE'
      | 'FILE_TOO_LARGE'
      | 'EMPTY_FILE'
      | 'HEADER_ONLY'
      | 'CORRUPTED_FILE'
      | 'NO_VALID_SHEETS',
    message: string
  ) {
    super(message);
    this.name = 'FileParseError';
    this.code = code;
  }
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function decodeTextWithEncodingDetection(buffer: ArrayBuffer): {
  text: string;
  encoding: string;
  notice?: string;
} {
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) {
    return { text: '', encoding: 'UTF-8' };
  }

  // Check BOM markers
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'UTF-8 (BOM)',
    };
  }

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes.subarray(2)),
      encoding: 'UTF-16 LE',
      notice: 'Decoded UTF-16 LE encoded text automatically.',
    };
  }

  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = new Uint8Array(bytes.length - 2);
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      swapped[i - 2] = bytes[i + 1];
      swapped[i - 1] = bytes[i];
    }
    return {
      text: new TextDecoder('utf-16le').decode(swapped),
      encoding: 'UTF-16 BE',
      notice: 'Decoded UTF-16 BE encoded text automatically.',
    };
  }

  // Check for binary corruption (null bytes or high control byte ratio in first 8KB)
  const probeLen = Math.min(bytes.length, 8192);
  let nullBytes = 0;
  let controlBytes = 0;
  for (let i = 0; i < probeLen; i++) {
    const b = bytes[i];
    if (b === 0) nullBytes++;
    else if (b < 32 && b !== 9 && b !== 10 && b !== 13) controlBytes++;
  }
  if (nullBytes > 2 || controlBytes / probeLen > 0.15) {
    throw new FileParseError(
      'CORRUPTED_FILE',
      'This file appears to contain binary or corrupted data rather than valid CSV text.'
    );
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, encoding: 'UTF-8' };
  } catch {
    const text = new TextDecoder('windows-1252').decode(bytes);
    return {
      text,
      encoding: 'Windows-1252 / ISO-8859-1',
      notice:
        'Non-UTF-8 characters were detected (common in legacy Excel CSV exports); decoded using Windows-1252 fallback.',
    };
  }
}

function detectCsvDelimiter(text: string): {
  delimiter: string;
  mixedDelimiterWarning?: string;
} {
  const candidates = [',', ';', '\t', '|'];
  const sampleLines = text
    .split(/\r\n|\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 30);

  if (sampleLines.length === 0) {
    return { delimiter: ',' };
  }

  const countDelimiterOutsideQuotes = (line: string, delim: string): number => {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && ch === delim) {
        count++;
      }
    }
    return count;
  };

  let bestDelim = ',';
  let bestScore = -1;
  let bestHasMixed = false;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => countDelimiterOutsideQuotes(line, delim));
    const nonZero = counts.filter((c) => c > 0);
    if (nonZero.length === 0) continue;

    const first = counts[0];
    const consistentCount = counts.filter((c) => c === first && c > 0).length;
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const score = consistentCount * 10 + mean;

    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
      const uniqueCounts = new Set(counts);
      bestHasMixed = uniqueCounts.size > 1 && first > 0;
    }
  }

  return {
    delimiter: bestDelim,
    mixedDelimiterWarning: bestHasMixed
      ? 'Inconsistent field counts were detected across rows (mixed delimiters or unquoted separators); rows were aligned to the header width.'
      : undefined,
  };
}

function normalizeHeaders(rawHeaders: string[]): {
  headers: string[];
  originalHeaders: string[];
  notices: string[];
} {
  const notices: string[] = [];
  const originalHeaders = rawHeaders.map((h) => String(h ?? '').trim());
  const seenCounts = new Map<string, number>();
  const usedNames = new Set<string>();

  const blankIndices: number[] = [];
  const duplicateRenames: string[] = [];

  const preliminary = originalHeaders.map((raw, idx) => {
    if (raw === '') {
      blankIndices.push(idx + 1);
      return `unnamed_col_${idx + 1}`;
    }
    return raw;
  });

  const headers = preliminary.map((name) => {
    const count = seenCounts.get(name) ?? 0;
    seenCounts.set(name, count + 1);
    if (count === 0 && !usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
    let suffix = count + 1;
    let candidate = `${name}_${suffix}`;
    while (usedNames.has(candidate)) {
      suffix++;
      candidate = `${name}_${suffix}`;
    }
    usedNames.add(candidate);
    duplicateRenames.push(`"${name}" → "${candidate}"`);
    return candidate;
  });

  if (blankIndices.length > 0) {
    notices.push(
      `Blank column header(s) at position ${blankIndices.join(', ')} were automatically named (e.g., unnamed_col_${blankIndices[0]}).`
    );
  }
  if (duplicateRenames.length > 0) {
    notices.push(
      `Duplicate column name(s) were disambiguated: ${duplicateRenames.slice(0, 6).join(', ')}${duplicateRenames.length > 6 ? ` (+${duplicateRenames.length - 6} more)` : ''}.`
    );
  }

  return { headers, originalHeaders, notices };
}

function normalizeRowsToWidth(rawRows: string[][], targetWidth: number): {
  rows: string[][];
  raggedRowsAdjusted: number;
} {
  let raggedRowsAdjusted = 0;
  const rows: string[][] = [];

  for (const row of rawRows) {
    const cleaned = row.map((cell) => (cell === null || cell === undefined ? '' : String(cell).trim()));
    // Skip completely empty rows
    if (cleaned.every((cell) => cell === '')) {
      continue;
    }
    if (cleaned.length < targetWidth) {
      raggedRowsAdjusted++;
      while (cleaned.length < targetWidth) {
        cleaned.push('');
      }
      rows.push(cleaned);
    } else if (cleaned.length > targetWidth) {
      raggedRowsAdjusted++;
      rows.push(cleaned.slice(0, targetWidth));
    } else {
      rows.push(cleaned);
    }
  }

  return { rows, raggedRowsAdjusted };
}

function downsampleIfHuge(rows: string[][]): {
  sampledRows: string[][];
  totalRowsInFile: number;
  wasSampled: boolean;
} {
  const totalRowsInFile = rows.length;
  if (totalRowsInFile <= MAX_PROFILED_ROWS) {
    return { sampledRows: rows, totalRowsInFile, wasSampled: false };
  }
  const stride = totalRowsInFile / MAX_PROFILED_ROWS;
  const sampledRows: string[][] = [];
  for (let i = 0; i < MAX_PROFILED_ROWS; i++) {
    const idx = Math.min(Math.floor(i * stride), totalRowsInFile - 1);
    sampledRows.push(rows[idx]);
  }
  return { sampledRows, totalRowsInFile, wasSampled: true };
}

function delimiterDisplayName(delim: string): string {
  switch (delim) {
    case ',':
      return 'Comma (,)';
    case ';':
      return 'Semicolon (;)';
    case '\t':
      return 'Tab (\\t)';
    case '|':
      return 'Pipe (|)';
    default:
      return delim;
  }
}

export async function parseUploadedFile(
  file: File,
  selectedSheet?: string
): Promise<ParseOutcome> {
  const ext = getFileExtension(file.name);
  if (!['.csv', '.xlsx', '.xls'].includes(ext)) {
    throw new FileParseError(
      'UNSUPPORTED_TYPE',
      `Unsupported file format "${ext || 'unknown'}". Please upload a .csv, .xlsx, or .xls file.`
    );
  }

  if (file.size === 0) {
    throw new FileParseError(
      'EMPTY_FILE',
      `"${file.name}" is 0 bytes and contains no data.`
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new FileParseError(
      'FILE_TOO_LARGE',
      `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB, which exceeds the 50 MB in-browser profiling limit. Please upload a smaller extract or sample.`
    );
  }

  const buffer = await file.arrayBuffer();
  const notices: string[] = [];

  if (file.size > LARGE_FILE_WARN_BYTES) {
    notices.push(
      `Large file detected (${(file.size / (1024 * 1024)).toFixed(1)} MB). Profiling ran entirely in-memory.`
    );
  }

  if (ext === '.csv') {
    const { text, encoding, notice: encodingNotice } = decodeTextWithEncodingDetection(buffer);
    if (encodingNotice) notices.push(encodingNotice);

    if (text.trim().length === 0) {
      throw new FileParseError(
        'EMPTY_FILE',
        `"${file.name}" contains only whitespace and no tabular data.`
      );
    }

    const { delimiter, mixedDelimiterWarning } = detectCsvDelimiter(text);
    if (mixedDelimiterWarning) notices.push(mixedDelimiterWarning);

    const parsed = Papa.parse<string[]>(text, {
      delimiter,
      header: false,
      skipEmptyLines: 'greedy',
    });

    if (parsed.errors && parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
      throw new FileParseError(
        'CORRUPTED_FILE',
        `Unable to parse CSV file "${file.name}": ${parsed.errors[0].message}`
      );
    }

    const rawMatrix = (parsed.data ?? []).filter(
      (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
    );

    if (rawMatrix.length === 0) {
      throw new FileParseError(
        'EMPTY_FILE',
        `"${file.name}" contains no readable rows.`
      );
    }

    const rawHeaders = rawMatrix[0].map((h) => String(h ?? ''));
    const rawDataRows = rawMatrix.slice(1);

    if (rawDataRows.length === 0) {
      throw new FileParseError(
        'HEADER_ONLY',
        `"${file.name}" contains column headers (${rawHeaders.length} columns) but zero data rows.`
      );
    }

    const { headers, originalHeaders, notices: headerNotices } = normalizeHeaders(rawHeaders);
    notices.push(...headerNotices);

    const { rows: cleanRows, raggedRowsAdjusted } = normalizeRowsToWidth(rawDataRows, headers.length);
    if (cleanRows.length === 0) {
      throw new FileParseError(
        'HEADER_ONLY',
        `"${file.name}" contains column headers but all subsequent rows are empty.`
      );
    }

    if (raggedRowsAdjusted > 0 && !mixedDelimiterWarning) {
      notices.push(
        `${raggedRowsAdjusted.toLocaleString()} row(s) had fewer or more columns than the header and were padded or trimmed.`
      );
    }

    const { sampledRows, totalRowsInFile, wasSampled } = downsampleIfHuge(cleanRows);
    if (wasSampled) {
      notices.push(
        `Dataset has ${totalRowsInFile.toLocaleString()} rows; profiled a deterministic stratified sample of ${MAX_PROFILED_ROWS.toLocaleString()} rows for responsive analysis.`
      );
    }

    const data: ParsedDatasetResult = {
      fileName: file.name,
      fileSizeBytes: file.size,
      headers,
      originalHeaders,
      rows: sampledRows,
      totalRowsInFile,
      wasSampled,
      detectedDelimiter: delimiterDisplayName(delimiter),
      detectedEncoding: encoding,
      parsingNotices: notices,
    };
    return { kind: 'parsed', data };
  }

  // Excel (.xlsx / .xls)
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      raw: false,
    });
  } catch {
    throw new FileParseError(
      'CORRUPTED_FILE',
      `Could not open "${file.name}". The Excel workbook appears corrupted, encrypted, or invalid.`
    );
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new FileParseError(
      'NO_VALID_SHEETS',
      `"${file.name}" does not contain any worksheets.`
    );
  }

  const sheetSummaries: SheetSummary[] = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    if (!sheet || !sheet['!ref']) {
      return { name, rowCount: 0, colCount: 0, isEmpty: true };
    }
    const range = XLSX.utils.decode_range(sheet['!ref']);
    const rowCount = Math.max(0, range.e.r - range.s.r + 1);
    const colCount = Math.max(0, range.e.c - range.s.c + 1);
    return {
      name,
      rowCount,
      colCount,
      isEmpty: rowCount === 0 || colCount === 0,
    };
  });

  const nonEmptySheets = sheetSummaries.filter((s) => !s.isEmpty);
  if (nonEmptySheets.length === 0) {
    throw new FileParseError(
      'EMPTY_FILE',
      `All worksheets in "${file.name}" are empty.`
    );
  }

  if (workbook.SheetNames.length > 1 && !selectedSheet) {
    return {
      kind: 'sheet_selection',
      fileName: file.name,
      fileSizeBytes: file.size,
      sheets: sheetSummaries,
    };
  }

  const targetSheetName = selectedSheet ?? nonEmptySheets[0].name;
  const worksheet = workbook.Sheets[targetSheetName];
  if (!worksheet) {
    throw new FileParseError(
      'NO_VALID_SHEETS',
      `Worksheet "${targetSheetName}" could not be found in "${file.name}".`
    );
  }

  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: false,
    dateNF: 'yyyy-mm-dd',
    defval: '',
  });

  const nonEmptyMatrix = rawMatrix
    .filter((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''))
    .map((row) => row.map((cell) => String(cell ?? '').trim()));

  if (nonEmptyMatrix.length === 0) {
    throw new FileParseError(
      'EMPTY_FILE',
      `Worksheet "${targetSheetName}" in "${file.name}" is empty.`
    );
  }

  const rawHeaders = nonEmptyMatrix[0];
  const rawDataRows = nonEmptyMatrix.slice(1);

  if (rawDataRows.length === 0) {
    throw new FileParseError(
      'HEADER_ONLY',
      `Worksheet "${targetSheetName}" contains column headers (${rawHeaders.length} columns) but zero data rows.`
    );
  }

  const { headers, originalHeaders, notices: headerNotices } = normalizeHeaders(rawHeaders);
  notices.push(...headerNotices);

  const { rows: cleanRows, raggedRowsAdjusted } = normalizeRowsToWidth(rawDataRows, headers.length);
  if (cleanRows.length === 0) {
    throw new FileParseError(
      'HEADER_ONLY',
      `Worksheet "${targetSheetName}" contains headers but no populated data rows.`
    );
  }

  if (raggedRowsAdjusted > 0) {
    notices.push(
      `${raggedRowsAdjusted.toLocaleString()} row(s) had irregular width and were normalized to ${headers.length} columns.`
    );
  }

  const { sampledRows, totalRowsInFile, wasSampled } = downsampleIfHuge(cleanRows);
  if (wasSampled) {
    notices.push(
      `Worksheet has ${totalRowsInFile.toLocaleString()} rows; profiled a deterministic sample of ${MAX_PROFILED_ROWS.toLocaleString()} rows.`
    );
  }

  const data: ParsedDatasetResult = {
    fileName: file.name,
    sheetName: targetSheetName,
    fileSizeBytes: file.size,
    headers,
    originalHeaders,
    rows: sampledRows,
    totalRowsInFile,
    wasSampled,
    parsingNotices: notices,
  };
  return { kind: 'parsed', data };
}
