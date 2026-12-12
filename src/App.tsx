import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { useEffect, useState } from 'react';
import { LoginPage } from './components/LoginPage.tsx';
import { ProfileStep } from './components/ProfileStep.tsx';
import { RecommendationsStep } from './components/RecommendationsStep.tsx';
import { TopBar, type WizardStep } from './components/TopBar.tsx';
import { UploadStep } from './components/UploadStep.tsx';
import { auth, getFirebaseAuthErrorMessage, googleProvider } from './firebase.ts';
import type {
  AdvisorRecommendation,
  DatasetProfile,
  SheetSummary,
} from './types/analytics.ts';
import { FileParseError, parseUploadedFile } from './utils/parser.ts';
import { buildGeminiPayload, profileDataset } from './utils/profiler.ts';

interface PendingWorkbook {
  file: File;
  fileName: string;
  fileSizeBytes: number;
  sheets: SheetSummary[];
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [step, setStep] = useState<WizardStep>('upload');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [pendingWorkbook, setPendingWorkbook] = useState<PendingWorkbook | null>(null);

  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [businessGoal, setBusinessGoal] = useState('');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<{
    message: string;
    retryable: boolean;
  } | null>(null);
  const [recommendation, setRecommendation] = useState<AdvisorRecommendation | null>(null);

  const clearWorkspaceState = () => {
    setStep('upload');
    setIsParsing(false);
    setParseError(null);
    setPendingWorkbook(null);
    setProfile(null);
    setBusinessGoal('');
    setIsAnalyzing(false);
    setAnalyzeError(null);
    setRecommendation(null);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        clearWorkspaceState();
      }
    });
    return unsubscribe;
  }, []);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(getFirebaseAuthErrorMessage(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    clearWorkspaceState();
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(getFirebaseAuthErrorMessage(err));
    }
  };

  const processFile = async (file: File, sheetName?: string) => {
    setIsParsing(true);
    setParseError(null);
    try {
      const outcome = await parseUploadedFile(file, sheetName);
      if (outcome.kind === 'sheet_selection') {
        setPendingWorkbook({
          file,
          fileName: outcome.fileName,
          fileSizeBytes: outcome.fileSizeBytes,
          sheets: outcome.sheets,
        });
        return;
      }

      const computedProfile = profileDataset(outcome.data);
      setPendingWorkbook(null);
      setProfile(computedProfile);
      setRecommendation(null);
      setAnalyzeError(null);
      setStep('profile');
    } catch (err) {
      if (err instanceof FileParseError) {
        setParseError(err.message);
      } else {
        setParseError(
          err instanceof Error
            ? `Failed to read file: ${err.message}`
            : 'An unexpected error occurred while reading the file.'
        );
      }
      setPendingWorkbook(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileSelected = (file: File) => {
    void processFile(file);
  };

  const handleSheetSelected = (sheetName: string) => {
    if (!pendingWorkbook) return;
    void processFile(pendingWorkbook.file, sheetName);
  };

  const handleCancelSheetSelection = () => {
    setPendingWorkbook(null);
    setParseError(null);
  };

  const handleRunAnalysis = async () => {
    if (!profile || !user) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const payload = buildGeminiPayload(profile, businessGoal);
      let idToken = await user.getIdToken();

      let response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });

      // Retry once with force-refreshed token if cached token expired
      if (response.status === 401) {
        idToken = await user.getIdToken(true);
        response = await fetch('/api/analyze', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(payload),
        });
      }

      const json = (await response.json()) as {
        recommendation?: AdvisorRecommendation;
        error?: string;
        retryable?: boolean;
      };

      if (!response.ok || !json.recommendation) {
        setAnalyzeError({
          message:
            json.error ??
            `Analysis request failed with status ${response.status}. Please try again.`,
          retryable: json.retryable ?? response.status >= 500,
        });
        return;
      }

      setRecommendation(json.recommendation);
      setStep('recommendations');
    } catch (err) {
      setAnalyzeError({
        message:
          err instanceof Error
            ? `Network error while contacting advisor service: ${err.message}`
            : 'Network error while contacting advisor service.',
        retryable: true,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Auth loading gate: prevents flashing LoginPage while Firebase restores session on refresh
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div
            aria-hidden="true"
            className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700"
          />
          <p className="text-sm font-medium text-slate-600">Restoring session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        isSigningIn={isSigningIn}
        errorMessage={authError}
        onGoogleSignIn={() => void handleGoogleSignIn()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        user={{
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
        }}
        currentStep={step}
        hasProfile={Boolean(profile)}
        hasRecommendations={Boolean(recommendation)}
        onNavigate={(target) => {
          if (target === 'upload') setStep('upload');
          else if (target === 'profile' && profile) setStep('profile');
          else if (target === 'recommendations' && recommendation) setStep('recommendations');
        }}
        onReset={clearWorkspaceState}
        onSignOut={() => void handleSignOut()}
      />

      <main>
        {step === 'upload' && (
          <UploadStep
            isParsing={isParsing}
            errorMessage={parseError}
            pendingWorkbook={pendingWorkbook}
            onFileSelected={handleFileSelected}
            onSheetSelected={handleSheetSelected}
            onCancelSheetSelection={handleCancelSheetSelection}
          />
        )}

        {step === 'profile' && profile && (
          <ProfileStep
            key={`${profile.fileName}::${profile.sheetName ?? ''}`}
            profile={profile}
            businessGoal={businessGoal}
            onBusinessGoalChange={setBusinessGoal}
            isAnalyzing={isAnalyzing}
            analyzeError={analyzeError}
            onRunAnalysis={() => void handleRunAnalysis()}
            onBackToUpload={() => setStep('upload')}
          />
        )}

        {step === 'recommendations' && profile && recommendation && (
          <RecommendationsStep
            key={`${profile.fileName}::${profile.sheetName ?? ''}`}
            profile={profile}
            recommendation={recommendation}
            businessGoal={businessGoal}
            onBusinessGoalChange={setBusinessGoal}
            isAnalyzing={isAnalyzing}
            analyzeError={analyzeError}
            onReanalyze={() => void handleRunAnalysis()}
            onBackToProfile={() => setStep('profile')}
          />
        )}
      </main>
    </div>
  );
}
