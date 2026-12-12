import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdvisorRecommendation,
  AnalyticalObjective,
  GeminiProfilePayload,
  PreprocessingStep,
  StatisticalTechnique,
} from '../src/types/analytics.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

const EMAIL_MASK_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

function sanitizeSampleRows(
  rows: Array<Record<string, string>>
): Array<Record<string, string>> {
  return rows.slice(0, 5).map((row) => {
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(row)) {
      const str = String(val ?? '').slice(0, 100);
      out[key] = str.replace(EMAIL_MASK_RE, '[MASKED_EMAIL]');
    }
    return out;
  });
}

const recommendationSchema = {
  type: Type.OBJECT,
  properties: {
    datasetSummary: {
      type: Type.STRING,
      description:
        'Concise, technical summary of the dataset dimensions, feature composition, temporal coverage if any, and overall analytical readiness.',
    },
    likelyDomain: {
      type: Type.STRING,
      description: 'Likely business or scientific domain inferred from column names and statistics.',
    },
    dataSufficiency: {
      type: Type.OBJECT,
      properties: {
        isSufficient: {
          type: Type.BOOLEAN,
          description:
            'True if the dataset has enough rows and signal quality to support at least one predictive or analytical objective; false if too small or too corrupted.',
        },
        verdict: {
          type: Type.STRING,
          description:
            'Direct assessment of whether the sample size, completeness, and feature quality support modeling.',
        },
        caveats: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Concrete data limitations or risks discovered in the profile.',
        },
      },
      required: ['isSufficient', 'verdict', 'caveats'],
    },
    preprocessingSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          column: {
            type: Type.STRING,
            description: 'Exact column name from the dataset.',
          },
          issueObserved: {
            type: Type.STRING,
            description: 'Measured issue observed in the profile (missing %, skew, outliers, leakage, etc.).',
          },
          action: {
            type: Type.STRING,
            description: 'Specific preprocessing transformation to apply.',
          },
          rationale: {
            type: Type.STRING,
            description: 'Why this transformation is needed for downstream algorithms.',
          },
          priority: {
            type: Type.STRING,
            description: 'One of: high, medium, low.',
          },
        },
        required: ['column', 'issueObserved', 'action', 'rationale', 'priority'],
      },
    },
    objectives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Clear name for this analytical or ML objective.',
          },
          problemType: {
            type: Type.STRING,
            description:
              'Specific ML/analytics task type (e.g., Time-Series Forecasting, Binary Classification, Multi-Class Classification, Regression, Clustering / Segmentation, Anomaly Detection).',
          },
          isSupervised: {
            type: Type.BOOLEAN,
          },
          targetVariable: {
            type: Type.STRING,
            description:
              'Exact column name for the target variable if supervised, or empty string "" if unsupervised.',
          },
          inputVariables: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact column names from the dataset to use as inputs/features.',
          },
          excludedVariables: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                column: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['column', 'reason'],
            },
            description:
              'Exact column names excluded from inputs (identifiers, leakage, constant, >70% missing, etc.) and why.',
          },
          feasibilityNote: {
            type: Type.STRING,
            description:
              'Assessment of sample-to-feature ratio, label balance or temporal density, and caveats for this objective.',
          },
          rankedAlgorithms: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rank: { type: Type.INTEGER },
                algorithm: { type: Type.STRING },
                suitabilityScore: {
                  type: Type.INTEGER,
                  description: 'Integer 0 to 100 reflecting suitability for this exact dataset.',
                },
                reasoning: {
                  type: Type.STRING,
                  description:
                    'Specific justification referencing this dataset size, feature types, missingness, skew, or correlations.',
                },
                pros: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                cons: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                evaluationMetrics: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'rank',
                'algorithm',
                'suitabilityScore',
                'reasoning',
                'pros',
                'cons',
                'evaluationMetrics',
              ],
            },
          },
          bestAlgorithm: {
            type: Type.OBJECT,
            properties: {
              algorithm: { type: Type.STRING },
              justificationAgainstRunnerUp: {
                type: Type.STRING,
                description:
                  'Detailed comparison explaining why the #1 algorithm outperforms the #2 runner-up specifically on this dataset.',
              },
            },
            required: ['algorithm', 'justificationAgainstRunnerUp'],
          },
        },
        required: [
          'title',
          'problemType',
          'isSupervised',
          'targetVariable',
          'inputVariables',
          'excludedVariables',
          'feasibilityNote',
          'rankedAlgorithms',
          'bestAlgorithm',
        ],
      },
    },
    statisticalTechniques: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          technique: { type: Type.STRING },
          purpose: { type: Type.STRING },
          applicableColumns: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact column names from the dataset that this technique applies to.',
          },
          insightExpected: { type: Type.STRING },
        },
        required: ['technique', 'purpose', 'applicableColumns', 'insightExpected'],
      },
    },
    businessApplications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          application: { type: Type.STRING },
          expectedOutcome: { type: Type.STRING },
          limitations: { type: Type.STRING },
        },
        required: ['application', 'expectedOutcome', 'limitations'],
      },
    },
  },
  required: [
    'datasetSummary',
    'likelyDomain',
    'dataSufficiency',
    'preprocessingSteps',
    'objectives',
    'statisticalTechniques',
    'businessApplications',
  ],
};

function buildSystemInstruction(validColumns: string[]): string {
  return [
    'You are a Principal Data Scientist & ML Systems Architect advising on real-world tabular datasets.',
    'Analyze the computed statistical profile, data quality audit, correlations, and masked sample rows.',
    '',
    'CRITICAL RULES:',
    '1. Ground every recommendation strictly in the measured statistics (row count, missing %, unique count, skew, outliers, class imbalance, datetime granularity, correlations, leakage warnings).',
    '2. Do NOT restrict yourself to any fixed list of algorithms. Select from the entire spectrum of ML, statistical, forecasting, clustering, dimensionality reduction, and anomaly-detection methods tailored to this dataset.',
    '3. ONLY recommend analytical objectives that the dataset can genuinely support. If there is no natural supervised target, recommend unsupervised/exploratory objectives (clustering, PCA/UMAP, anomaly detection, association analysis) instead of inventing a fake target. If the dataset is too small or too sparse/messy for complex models (e.g., deep learning or high-variance trees), say so explicitly in dataSufficiency and feasibilityNote, and favor regularized/robust methods or data-remediation-first workflows.',
    '4. If a businessGoal is provided by the user, prioritize objectives and preprocessing directly serving that goal—while remaining honest if the columns cannot fully support it.',
    '5. STRICT COLUMN NAME RULE: Every single column name you place in preprocessingSteps[].column, objectives[].targetVariable (when supervised), objectives[].inputVariables[], objectives[].excludedVariables[].column, and statisticalTechniques[].applicableColumns[] MUST BE AN EXACT MATCH from this valid column list:',
    JSON.stringify(validColumns),
    'Never invent column names, never write "All columns", "Multiple", or summaries in column fields—always list exact column names from the array above.',
    'For unsupervised objectives, set isSupervised to false and targetVariable to "".',
    '6. For each objective, rank 3 to 5 suitable algorithms in descending order of suitabilityScore (0-100), with rank 1 matching bestAlgorithm.algorithm, and explain clearly why #1 beats #2 on this specific dataset.',
    '7. Keep responses thorough, concise, and free of generic boilerplate.',
  ].join('\n');
}

interface ValidationResult {
  recommendation: AdvisorRecommendation;
  unknownColumns: string[];
  structuralErrors: string[];
}

function validateAndNormalizeRecommendation(
  raw: unknown,
  validColumns: string[]
): ValidationResult {
  const structuralErrors: string[] = [];
  const unknownColumns = new Set<string>();

  if (!raw || typeof raw !== 'object') {
    return {
      recommendation: {} as AdvisorRecommendation,
      unknownColumns: [],
      structuralErrors: ['Response was not a JSON object.'],
    };
  }

  const obj = raw as Record<string, unknown>;
  const exactSet = new Set(validColumns);
  const lowerMap = new Map<string, string>();
  for (const col of validColumns) {
    lowerMap.set(col.toLowerCase(), col);
  }

  const resolveColumn = (candidate: unknown): string | null => {
    if (typeof candidate !== 'string') return null;
    const trimmed = candidate.trim();
    if (!trimmed) return null;
    if (exactSet.has(trimmed)) return trimmed;
    const ci = lowerMap.get(trimmed.toLowerCase());
    if (ci) return ci;
    unknownColumns.add(trimmed);
    return null;
  };

  if (typeof obj.datasetSummary !== 'string' || !obj.datasetSummary.trim()) {
    structuralErrors.push('Missing datasetSummary.');
  }
  if (typeof obj.likelyDomain !== 'string' || !obj.likelyDomain.trim()) {
    structuralErrors.push('Missing likelyDomain.');
  }

  const dsRaw = (obj.dataSufficiency ?? {}) as Record<string, unknown>;
  const dataSufficiency = {
    isSufficient: Boolean(dsRaw.isSufficient),
    verdict: typeof dsRaw.verdict === 'string' ? dsRaw.verdict : 'Assessment unavailable.',
    caveats: Array.isArray(dsRaw.caveats)
      ? dsRaw.caveats.filter((c): c is string => typeof c === 'string')
      : [],
  };

  const preprocessingSteps: PreprocessingStep[] = [];
  if (Array.isArray(obj.preprocessingSteps)) {
    for (const step of obj.preprocessingSteps) {
      if (!step || typeof step !== 'object') continue;
      const s = step as Record<string, unknown>;
      const resolvedCol = resolveColumn(s.column);
      if (!resolvedCol) continue;
      const rawPriority = String(s.priority ?? 'medium').toLowerCase();
      const priority: 'high' | 'medium' | 'low' =
        rawPriority === 'high' || rawPriority === 'low' ? rawPriority : 'medium';
      preprocessingSteps.push({
        column: resolvedCol,
        issueObserved: String(s.issueObserved ?? ''),
        action: String(s.action ?? ''),
        rationale: String(s.rationale ?? ''),
        priority,
      });
    }
  } else {
    structuralErrors.push('preprocessingSteps must be an array.');
  }

  const objectives: AnalyticalObjective[] = [];
  if (Array.isArray(obj.objectives)) {
    for (const item of obj.objectives) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const isSupervised = Boolean(o.isSupervised);

      let targetVariable: string | null = null;
      if (isSupervised && typeof o.targetVariable === 'string' && o.targetVariable.trim() !== '') {
        const lowerTarget = o.targetVariable.trim().toLowerCase();
        if (lowerTarget !== 'none' && lowerTarget !== 'null' && lowerTarget !== 'n/a') {
          targetVariable = resolveColumn(o.targetVariable);
        }
      }

      const inputVariables: string[] = [];
      if (Array.isArray(o.inputVariables)) {
        for (const v of o.inputVariables) {
          const resolved = resolveColumn(v);
          if (resolved && !inputVariables.includes(resolved)) {
            inputVariables.push(resolved);
          }
        }
      }

      const excludedVariables: Array<{ column: string; reason: string }> = [];
      if (Array.isArray(o.excludedVariables)) {
        for (const ex of o.excludedVariables) {
          if (!ex || typeof ex !== 'object') continue;
          const e = ex as Record<string, unknown>;
          const resolved = resolveColumn(e.column);
          if (resolved) {
            excludedVariables.push({
              column: resolved,
              reason: String(e.reason ?? ''),
            });
          }
        }
      }

      const rankedAlgorithms = Array.isArray(o.rankedAlgorithms)
        ? o.rankedAlgorithms
            .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
            .map((a, idx) => ({
              rank: typeof a.rank === 'number' ? Math.round(a.rank) : idx + 1,
              algorithm: String(a.algorithm ?? 'Unnamed Algorithm'),
              suitabilityScore: Math.max(
                0,
                Math.min(100, Math.round(Number(a.suitabilityScore ?? 0)))
              ),
              reasoning: String(a.reasoning ?? ''),
              pros: Array.isArray(a.pros) ? a.pros.map(String) : [],
              cons: Array.isArray(a.cons) ? a.cons.map(String) : [],
              evaluationMetrics: Array.isArray(a.evaluationMetrics)
                ? a.evaluationMetrics.map(String)
                : [],
            }))
            .sort((a, b) => b.suitabilityScore - a.suitabilityScore)
            .map((a, idx) => ({ ...a, rank: idx + 1 }))
        : [];

      const bestRaw = (o.bestAlgorithm ?? {}) as Record<string, unknown>;
      const bestAlgorithm = {
        algorithm:
          typeof bestRaw.algorithm === 'string' && bestRaw.algorithm.trim()
            ? bestRaw.algorithm
            : rankedAlgorithms[0]?.algorithm ?? 'None',
        justificationAgainstRunnerUp: String(bestRaw.justificationAgainstRunnerUp ?? ''),
      };

      objectives.push({
        title: String(o.title ?? 'Analytical Objective'),
        problemType: String(o.problemType ?? 'Exploratory Analysis'),
        isSupervised: isSupervised && targetVariable !== null,
        targetVariable,
        inputVariables,
        excludedVariables,
        feasibilityNote: String(o.feasibilityNote ?? ''),
        rankedAlgorithms,
        bestAlgorithm,
      });
    }
  } else {
    structuralErrors.push('objectives must be an array.');
  }

  const statisticalTechniques: StatisticalTechnique[] = [];
  if (Array.isArray(obj.statisticalTechniques)) {
    for (const tech of obj.statisticalTechniques) {
      if (!tech || typeof tech !== 'object') continue;
      const t = tech as Record<string, unknown>;
      const applicableColumns: string[] = [];
      if (Array.isArray(t.applicableColumns)) {
        for (const c of t.applicableColumns) {
          const resolved = resolveColumn(c);
          if (resolved && !applicableColumns.includes(resolved)) {
            applicableColumns.push(resolved);
          }
        }
      }
      statisticalTechniques.push({
        technique: String(t.technique ?? ''),
        purpose: String(t.purpose ?? ''),
        applicableColumns,
        insightExpected: String(t.insightExpected ?? ''),
      });
    }
  } else {
    structuralErrors.push('statisticalTechniques must be an array.');
  }

  const businessApplications = Array.isArray(obj.businessApplications)
    ? obj.businessApplications
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => ({
          application: String(b.application ?? ''),
          expectedOutcome: String(b.expectedOutcome ?? ''),
          limitations: String(b.limitations ?? ''),
        }))
    : [];

  return {
    recommendation: {
      datasetSummary: String(obj.datasetSummary ?? ''),
      likelyDomain: String(obj.likelyDomain ?? ''),
      dataSufficiency,
      preprocessingSteps,
      objectives,
      statisticalTechniques,
      businessApplications,
    },
    unknownColumns: Array.from(unknownColumns),
    structuralErrors,
  };
}

function parseJsonResponse(text: string | undefined): unknown {
  if (!text) {
    throw new Error('Empty response received from Gemini.');
  }
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return JSON.parse(cleaned);
}

export class GeminiApiHttpError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(statusCode: number, code: string, message: string, retryable: boolean) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

function classifyGeminiError(err: unknown): GeminiApiHttpError {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : 0;

  if (
    status === 429 ||
    /RESOURCE_EXHAUSTED|429|rate.?limit|quota/i.test(rawMessage)
  ) {
    return new GeminiApiHttpError(
      429,
      'RATE_LIMITED',
      'Gemini API rate limit or quota exceeded. Please wait a moment and click Retry.',
      true
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    /PERMISSION_DENIED|API_KEY_INVALID|invalid api key/i.test(rawMessage)
  ) {
    return new GeminiApiHttpError(
      403,
      'API_KEY_INVALID',
      'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
      false
    );
  }

  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return new GeminiApiHttpError(
      502,
      'MODEL_NOT_FOUND',
      'The configured Gemini model could not be found. Please retry or check server configuration.',
      true
    );
  }

  if (status === 400 || /INVALID_ARGUMENT/i.test(rawMessage)) {
    return new GeminiApiHttpError(
      400,
      'INVALID_ARGUMENT',
      'The dataset profile payload could not be processed by Gemini.',
      false
    );
  }

  return new GeminiApiHttpError(
    502,
    'UPSTREAM_ERROR',
    `Analysis request failed (${rawMessage.slice(0, 180)}). Please try again.`,
    true
  );
}

export async function generateAnalyticsAdvice(
  payload: GeminiProfilePayload
): Promise<AdvisorRecommendation> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiApiHttpError(
      503,
      'MISSING_API_KEY',
      'GEMINI_API_KEY is not configured on the server. Please configure it in Settings > Secrets.',
      false
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const validColumns = payload.columns.map((c) => c.name);
  const sanitizedPayload: GeminiProfilePayload = {
    ...payload,
    maskedSampleRows: sanitizeSampleRows(payload.maskedSampleRows ?? []),
  };

  const basePrompt = [
    'Analyze the following computed dataset profile and produce structured ML and analytical recommendations.',
    sanitizedPayload.businessGoal
      ? `USER BUSINESS GOAL (prioritize this objective while remaining realistic about data support): "${sanitizedPayload.businessGoal}"`
      : 'No specific business goal was provided; infer the most valuable analytical objectives supported by the schema and statistics.',
    '',
    'DATASET PROFILE JSON:',
    JSON.stringify(sanitizedPayload),
  ].join('\n');

  const systemInstruction = buildSystemInstruction(validColumns);

  let lastValidation: ValidationResult | null = null;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    let prompt = basePrompt;
    if (attempt === 2) {
      const correctionHints: string[] = [];
      if (lastError) {
        correctionHints.push(`Previous output failed JSON parsing: ${String(lastError)}`);
      }
      if (lastValidation && lastValidation.structuralErrors.length > 0) {
        correctionHints.push(
          `Structural issues: ${lastValidation.structuralErrors.join('; ')}`
        );
      }
      if (lastValidation && lastValidation.unknownColumns.length > 0) {
        correctionHints.push(
          `You referenced non-existent column name(s): ${JSON.stringify(lastValidation.unknownColumns)}. Every column reference MUST exactly match one of: ${JSON.stringify(validColumns)}`
        );
      }
      prompt = `${basePrompt}\n\nCORRECTION REQUIRED:\n${correctionHints.join('\n')}\nReturn valid JSON strictly matching the schema.`;
    }

    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: recommendationSchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const parsed = parseJsonResponse(response.text);
      const validation = validateAndNormalizeRecommendation(parsed, validColumns);
      lastValidation = validation;
      lastError = null;

      if (
        validation.structuralErrors.length === 0 &&
        validation.unknownColumns.length === 0
      ) {
        return validation.recommendation;
      }

      if (attempt === 2) {
        const warnings: string[] = [];
        if (validation.unknownColumns.length > 0) {
          warnings.push(
            `Filtered unverified column reference(s) not present in dataset: ${validation.unknownColumns.join(', ')}`
          );
        }
        if (validation.structuralErrors.length > 0) {
          warnings.push(...validation.structuralErrors);
        }
        return {
          ...validation.recommendation,
          validationWarnings: warnings.length > 0 ? warnings : undefined,
        };
      }
    } catch (err) {
      // If it's a JSON SyntaxError or empty text, retry once; otherwise classify API error and throw immediately
      if (
        err instanceof SyntaxError ||
        (err instanceof Error && err.message === 'Empty response received from Gemini.')
      ) {
        lastError = err.message;
        if (attempt === 2) {
          throw new GeminiApiHttpError(
            502,
            'INVALID_JSON_RESPONSE',
            'The AI model returned malformed structured output after retry. Please click Retry.',
            true
          );
        }
        continue;
      }
      throw classifyGeminiError(err);
    }
  }

  throw new GeminiApiHttpError(
    502,
    'INVALID_JSON_RESPONSE',
    'Could not generate a valid structured recommendation. Please click Retry.',
    true
  );
}
