import React, { useState, useEffect } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  Camera,
  Mic,
  Sparkles,
  Loader2,
  Shield,
  Brain,
  FileText,
  Mic2,
  BarChart3,
} from 'lucide-react';
import { extractTextFromPDF, fileToBase64 } from '../lib/pdfParser';
import { resumeAudioContext } from '../lib/audio';

interface ResumeUploadProps {
  onStartInterview: (data: {
    candidateName: string;
    resumeText: string;
    questions: any[];
    mediaStream: MediaStream;
  }) => void;
}

export const ResumeUpload: React.FC<ResumeUploadProps> = ({ onStartInterview }) => {
  const [file, setFile] = useState<File | null>(null);
  const [candidateName, setCandidateName] = useState<string>('');
  const [isParsing, setIsParsing] = useState(false);
  const [extractedText, setExtractedText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Permission State
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [permissionState, setPermissionState] = useState<'pending' | 'granted' | 'denied'>('pending');

  // On load, immediately request webcam and microphone permission
  useEffect(() => {
    async function requestPermissions() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true,
        });
        setMediaStream(stream);
        setPermissionState('granted');
      } catch (err: any) {
        console.error('Camera/Microphone permission error:', err);
        setPermissionState('denied');
      }
    }

    requestPermissions();
  }, []);

  const handleFileChange = async (selectedFile: File) => {
    if (selectedFile.type !== 'application/pdf') {
      setErrorMsg('Please upload a valid PDF document.');
      return;
    }

    setErrorMsg(null);
    setFile(selectedFile);
    setIsParsing(true);

    try {
      // Extract text from PDF using client-side parser
      const text = await extractTextFromPDF(selectedFile);
      setExtractedText(text);

      // Store base64 in localStorage
      const base64Pdf = await fileToBase64(selectedFile);
      localStorage.setItem('uploaded-resume-pdf', base64Pdf);
      localStorage.setItem('uploaded-resume-name', selectedFile.name);

      // Try to guess candidate name if empty
      if (!candidateName) {
        const firstLine = text
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)[0];
        if (firstLine && firstLine.length < 40) {
          setCandidateName(firstLine);
        }
      }
    } catch (err: any) {
      console.error('Error reading PDF:', err);
      setErrorMsg('Failed to parse PDF resume text. Please try another file.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleStart = async () => {
    await resumeAudioContext();
    if (!extractedText) {
      setErrorMsg('Please upload your resume before starting.');
      return;
    }

    if (!mediaStream || permissionState !== 'granted') {
      setErrorMsg('Camera and microphone permissions are required to start the proctored interview.');
      return;
    }

    setIsParsing(true);
    setErrorMsg(null);

    try {
      // Call backend API to generate ~15 questions based on resume
      const res = await fetch('/api/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText: extractedText,
          candidateName: candidateName.trim() || 'Candidate',
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to generate interview questions.');
      }

      onStartInterview({
        candidateName: candidateName.trim() || data.candidateName || 'Candidate',
        resumeText: extractedText,
        questions: data.questions || [],
        mediaStream,
      });
    } catch (err: any) {
      console.error('Error starting interview:', err);
      setErrorMsg(err?.message || 'Error generating questions. Please try again.');
    } finally {
      setIsParsing(false);
    }
  };

  const features = [
    {
      icon: Brain,
      title: 'Resume-aware questions',
      desc: '15 tailored questions grounded in your actual skills and projects.',
    },
    {
      icon: Mic2,
      title: 'Real voice interview',
      desc: 'The AI speaks questions aloud and transcribes your answers live.',
    },
    {
      icon: Shield,
      title: 'Live proctoring',
      desc: 'Face alignment monitoring keeps the session honest and focused.',
    },
    {
      icon: BarChart3,
      title: 'Actionable report',
      desc: 'Get section scores, strengths, and improvements as a PDF.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 relative overflow-hidden">
      {/* Background accents */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.08),transparent_50%)]" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4 py-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">AI Interview Coach</p>
              <p className="text-[11px] text-slate-400">Practice smarter. Perform better.</p>
            </div>
          </div>

          <div
            className={`hidden sm:flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              permissionState === 'granted'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : permissionState === 'denied'
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                permissionState === 'granted'
                  ? 'bg-emerald-400'
                  : permissionState === 'denied'
                  ? 'bg-rose-400'
                  : 'bg-amber-400 animate-pulse'
              }`}
            />
            <Camera className="h-3.5 w-3.5" />
            <Mic className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {permissionState === 'granted'
                ? 'Camera & mic ready'
                : permissionState === 'denied'
                ? 'Permissions blocked'
                : 'Requesting access...'}
            </span>
          </div>
        </header>

        {/* Main content */}
        <main className="grid flex-1 items-center gap-10 py-8 lg:grid-cols-2 lg:gap-14 lg:py-10">
          {/* Left: hero */}
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Real-time mock interviews, powered by AI
            </div>

            <div className="space-y-4">
              <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl">
                Ace your next
                <span className="block bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
                  technical interview.
                </span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Upload your resume and get a realistic, proctored mock interview with instant feedback and a
                professional evaluation report you can actually learn from.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {features.map((f) => (
                <div
                  key={f.title}
                  className="group rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4 backdrop-blur-sm transition-colors hover:border-slate-700 hover:bg-slate-900/70"
                >
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20">
                    <f.icon className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-100">{f.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{f.desc}</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-slate-500">
              Tip: For the best experience, use Chrome and a quiet room with good lighting.
            </p>
          </div>

          {/* Right: setup card */}
          <div className="w-full">
            <div className="mx-auto w-full max-w-xl rounded-3xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8">
              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">Get started</p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">Set up your interview</h2>
                <p className="mt-1 text-sm text-slate-400">
                  We’ll analyze your resume and generate questions that match your background.
                </p>
              </div>

              {/* Permission Denied Alert */}
              {permissionState === 'denied' && (
                <div className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/60 p-4 text-sm text-rose-100">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                  <div>
                    <p className="font-semibold">Camera & microphone access is required</p>
                    <p className="mt-1 text-xs text-rose-200/90">
                      Please allow access in your browser’s site settings, then refresh this page to continue.
                    </p>
                  </div>
                </div>
              )}

              {/* Name input */}
              <div className="mb-5 space-y-2">
                <label htmlFor="candidate-name" className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Your full name
                </label>
                <input
                  id="candidate-name"
                  type="text"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition-all focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {/* Upload */}
              <div className="mb-5 space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Resume (PDF)
                </label>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  className={`group relative rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
                    file
                      ? 'border-emerald-500/50 bg-emerald-950/20'
                      : 'border-slate-700 bg-slate-950/40 hover:border-emerald-500/40 hover:bg-slate-950/70'
                  }`}
                >
                  <input
                    type="file"
                    accept=".pdf"
                    id="resume-input"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleFileChange(e.target.files[0]);
                      }
                    }}
                  />
                  <label htmlFor="resume-input" className="flex cursor-pointer flex-col items-center justify-center">
                    {file ? (
                      <>
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                          <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <p className="max-w-full truncate px-4 text-sm font-semibold text-slate-100">{file.name}</p>
                        <p className="mt-1 text-xs text-emerald-400">Resume parsed and ready</p>
                        <p className="mt-3 text-[11px] text-slate-500">Click to replace the file</p>
                      </>
                    ) : (
                      <>
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-slate-300 ring-1 ring-slate-700 transition-colors group-hover:bg-emerald-500/10 group-hover:text-emerald-400 group-hover:ring-emerald-500/30">
                          <Upload className="h-6 w-6" />
                        </div>
                        <p className="text-sm font-medium text-slate-200">
                          <span className="text-emerald-400 underline decoration-emerald-400/40 underline-offset-2">
                            Click to upload
                          </span>{' '}
                          or drag and drop
                        </p>
                        <p className="mt-1 text-xs text-slate-500">PDF only • Your file stays in this session</p>
                      </>
                    )}
                  </label>
                </div>
                {extractedText && (
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <FileText className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Extracted {extractedText.length.toLocaleString()} characters from your resume</span>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-800/80 bg-rose-950/60 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                onClick={handleStart}
                disabled={!file || permissionState !== 'granted' || isParsing}
                className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-4 text-sm font-bold text-slate-950 shadow-xl shadow-emerald-500/20 transition-all hover:from-emerald-400 hover:to-teal-400 hover:shadow-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:from-emerald-500 disabled:hover:to-teal-500"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Preparing your interview...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5 transition-transform group-hover:scale-110" />
                    <span>Start mock interview</span>
                  </>
                )}
              </button>

              <div className="mt-4 flex items-center justify-center gap-4 text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-slate-500" />
                  ~15 questions
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-slate-500" />
                  Live voice + proctoring
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-slate-500" />
                  PDF report
                </span>
              </div>
            </div>
          </div>
        </main>

        <footer className="py-4 text-center text-[11px] text-slate-600">
          Built for practice. Your interview data stays in your browser session unless you download the report.
        </footer>
      </div>
    </div>
  );
};
