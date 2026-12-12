import { AlertTriangle, FileSpreadsheet, Upload, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import type { SheetSummary } from '../types/analytics.ts';
import { SAMPLE_DATASETS } from '../utils/sampleDatasets.ts';

interface UploadStepProps {
  isParsing: boolean;
  errorMessage: string | null;
  pendingWorkbook: {
    file: File;
    fileName: string;
    fileSizeBytes: number;
    sheets: SheetSummary[];
  } | null;
  onFileSelected: (file: File) => void;
  onSheetSelected: (sheetName: string) => void;
  onCancelSheetSelection: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadStep({
  isParsing,
  errorMessage,
  pendingWorkbook,
  onFileSelected,
  onSheetSelected,
  onCancelSheetSelection,
}: UploadStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      onFileSelected(files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onFileSelected(files[0]);
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Profile your dataset and surface the right ML strategy
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Upload a CSV or Excel workbook to compute statistical profiles, detect data quality risks,
          and receive structured algorithm recommendations tailored to your exact columns.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-semibold text-red-900">Unable to load dataset</p>
            <p className="mt-0.5 text-red-800">{errorMessage}</p>
          </div>
        </div>
      )}

      {pendingWorkbook ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Select a worksheet to profile
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                <span className="font-mono text-slate-800">{pendingWorkbook.fileName}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="tabular-nums">{formatBytes(pendingWorkbook.fileSizeBytes)}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="tabular-nums">{pendingWorkbook.sheets.length} worksheets</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelSheetSelection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Choose different file</span>
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {pendingWorkbook.sheets.map((sheet) => (
              <div
                key={sheet.name}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-medium text-slate-900">{sheet.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {sheet.isEmpty
                        ? 'Empty worksheet'
                        : `~${sheet.rowCount.toLocaleString()} rows · ${sheet.colCount} columns`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={sheet.isEmpty || isParsing}
                  onClick={() => onSheetSelected(sheet.name)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    sheet.isEmpty || isParsing
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-blue-700 text-white hover:bg-blue-800 cursor-pointer'
                  }`}
                >
                  {isParsing ? 'Profiling...' : sheet.isEmpty ? 'Empty' : 'Profile Worksheet'}
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section>
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/60'
                : 'border-slate-300 bg-white hover:border-slate-400'
            }`}
          >
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>

              <h2 className="text-lg font-semibold text-slate-900">
                {isParsing
                  ? 'Parsing and profiling dataset...'
                  : 'Drag and drop your dataset here'}
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-slate-600">
                Supports <span className="font-mono text-slate-800">.csv</span>,{' '}
                <span className="font-mono text-slate-800">.xlsx</span>, and{' '}
                <span className="font-mono text-slate-800">.xls</span> files up to 50 MB.
                Encoding, delimiters, and missing tokens are normalized automatically.
              </p>

              <input
                ref={inputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={handleInputChange}
                className="sr-only"
                aria-label="Upload CSV or Excel dataset"
              />

              <button
                type="button"
                disabled={isParsing}
                onClick={() => inputRef.current?.click()}
                className="mt-6 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:bg-slate-300 cursor-pointer whitespace-nowrap"
              >
                {isParsing ? 'Processing File...' : 'Select File from Computer'}
              </button>
            </div>
          </div>

          <div className="mt-8">
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Or test immediately with a sample dataset
              </h3>
              <span className="text-xs text-slate-500">
                Runs full client-side profiling and AI analysis
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {SAMPLE_DATASETS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isParsing}
                  onClick={() => onFileSelected(sample.buildFile())}
                  className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-600 hover:bg-slate-50/50 cursor-pointer disabled:opacity-60"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                      {sample.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {sample.subtitle}
                    </p>
                  </div>
                  <p className="mt-3 font-mono text-xs text-slate-500">{sample.fileName}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-slate-200 pt-8 md:grid-cols-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Deterministic Statistical Profiling
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Row counts, duplicates, IQR outliers, skewness, correlations, and target leakage
                checks are computed directly in code before any AI call.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Privacy-Preserving Summary
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Raw datasets never leave your browser in bulk. Only computed schema statistics and
                5 PII-masked sample rows are sent for analysis.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Schema-Validated Recommendations
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Every preprocessing step, feature list, and statistical technique is validated
                against your exact column names.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
