import { LogOut, RotateCcw } from 'lucide-react';
import { useState } from 'react';

export type WizardStep = 'upload' | 'profile' | 'recommendations';

interface TopBarUser {
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface TopBarProps {
  user: TopBarUser;
  currentStep: WizardStep;
  hasProfile: boolean;
  hasRecommendations: boolean;
  onNavigate: (step: WizardStep) => void;
  onReset: () => void;
  onSignOut: () => void;
}

export function TopBar({
  user,
  currentStep,
  hasProfile,
  hasRecommendations,
  onNavigate,
  onReset,
  onSignOut,
}: TopBarProps) {
  const [imgError, setImgError] = useState(false);

  const steps: Array<{ id: WizardStep; label: string; enabled: boolean }> = [
    { id: 'upload', label: '1. Upload', enabled: true },
    { id: 'profile', label: '2. Data Profile', enabled: hasProfile },
    { id: 'recommendations', label: '3. Recommendations', enabled: hasRecommendations },
  ];

  const displayLabel = user.displayName || user.email || 'Signed-in user';
  const initials = displayLabel
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'U';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="text-left text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Data Analytics Advisor
        </button>

        <nav
          aria-label="Analysis workflow steps"
          className="flex items-center gap-6 overflow-x-auto"
        >
          {steps.map((step) => {
            const isActive = currentStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                disabled={!step.enabled}
                onClick={() => step.enabled && onNavigate(step.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  isActive
                    ? 'text-blue-700'
                    : step.enabled
                      ? 'text-slate-600 hover:text-slate-900 cursor-pointer'
                      : 'text-slate-300 cursor-not-allowed'
                }`}
              >
                {step.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {(hasProfile || hasRecommendations) && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}

          <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
            {user.photoURL && !imgError ? (
              <img
                src={user.photoURL}
                alt={displayLabel}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-7 w-7 rounded-full border border-slate-200 object-cover shrink-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700 shrink-0"
              >
                {initials}
              </span>
            )}
            <span
              title={displayLabel}
              className="hidden max-w-36 truncate text-xs font-medium text-slate-800 sm:inline whitespace-nowrap"
            >
              {displayLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
