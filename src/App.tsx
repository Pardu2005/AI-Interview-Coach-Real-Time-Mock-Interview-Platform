import React, { useState, useEffect } from 'react';
import { ResumeUpload } from './components/ResumeUpload';
import { InterviewScreen } from './components/InterviewScreen';
import { FinalReport } from './components/FinalReport';
import { QuestionAnswerRecord, SessionState, EvaluationReport } from './types';
import { Loader2, Sparkles, RefreshCw } from 'lucide-react';
import { resumeAudioContext } from './lib/audio';

// Pull-to-refresh component
function PullToRefresh() {
  const [state, setState] = React.useState<"idle" | "pulling" | "released" | "refreshing">("idle");
  const [startY, setStartY] = React.useState<number | null>(null);
  const [currentY, setCurrentY] = React.useState<number>(0);
  const indicatorRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      if (window.scrollY === 0) {
        setStartY(e.touches[0].clientY);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (startY === null) return;
      if (window.scrollY === 0) {
        const delta = e.touches[0].clientY - startY;
        if (delta > 0) {
          e.preventDefault();
          setCurrentY(Math.min(delta, 100));
          if (delta > 60 && state !== "released") {
            setState("released");
          } else if (delta <= 60 && state !== "pulling") {
            setState("pulling");
          }
        }
      }
    };

    const handleTouchEnd = () => {
      if (startY !== null && currentY > 60) {
        setState("refreshing");
        // Trigger page reload after brief animation
        setTimeout(() => {
          window.location.reload();
        }, 800);
      } else {
        setState("idle");
      }
      setStartY(null);
      setCurrentY(0);
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd);

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [state, startY, currentY]);

  const isVisible = state !== "idle";
  const isPulled = state === "released";
  const isRefreshing = state === "refreshing";

  return (
    <div
      ref={indicatorRef}
      className={`pull-refresh-indicator ${isVisible ? "visible" : ""} ${isPulled ? "pulled" : ""} ${isRefreshing ? "refreshing" : ""}`}
      style={{ top: isVisible ? `${Math.min(20 + currentY * 0.3, 80)}px` : "-60px" }}
    >
      <RefreshCw className="w-6 h-6" />
    </div>
  );
}

export default function App() {
  const [phase, setPhase] = useState<'upload' | 'interview' | 'report'>('upload');
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Resume AudioContext and SpeechSynthesis on first user interaction anywhere in the app
  useEffect(() => {
    const handleGesture = () => {
      resumeAudioContext();
    };

    window.addEventListener('click', handleGesture);
    window.addEventListener('keydown', handleGesture);
    window.addEventListener('pointerdown', handleGesture);

    return () => {
      window.removeEventListener('click', handleGesture);
      window.removeEventListener('keydown', handleGesture);
      window.removeEventListener('pointerdown', handleGesture);
    };
  }, []);

  const handleStartInterview = (data: {
    candidateName: string;
    resumeText: string;
    questions: any[];
    mediaStream: MediaStream;
  }) => {
    const newSession: SessionState = {
      candidateName: data.candidateName,
      resumeText: data.resumeText,
      resumeFileName: 'Uploaded_Resume.pdf',
      questions: data.questions,
      currentQuestionIndex: 0,
      records: [],
      misalignmentCount: 0,
      startTime: Date.now(),
      isCompleted: false,
    };

    setSessionState(newSession);
    setMediaStream(data.mediaStream);
    setPhase('interview');
  };

  const handleFinishInterview = async (
    records: QuestionAnswerRecord[],
    misalignmentCount: number,
    isTerminatedEarly: boolean
  ) => {
    if (!sessionState) return;

    setIsGeneratingReport(true);

    const totalSeconds = Math.round((Date.now() - sessionState.startTime) / 1000);

    try {
      // Call backend to generate final evaluation report JSON
      const res = await fetch('/api/generate-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateName: sessionState.candidateName,
          resumeText: sessionState.resumeText,
          records,
          totalTimeSeconds: totalSeconds,
          misalignmentCount,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to generate report');
      }

      const reportData: EvaluationReport = await res.json();
      setReport(reportData);

      // Save report in localStorage as required
      localStorage.setItem('interview-report', JSON.stringify(reportData));
    } catch (err) {
      console.error('Error generating report:', err);
      // Fallback report calculated from records
      const sectionMap = new Map<string, { totalScore: number; count: number }>();
      let totalScoreSum = 0;
      records.forEach((r) => {
        const sec = r.section || 'Technical Knowledge';
        const cur = sectionMap.get(sec) || { totalScore: 0, count: 0 };
        cur.totalScore += r.scoreOutOf10;
        cur.count += 1;
        sectionMap.set(sec, cur);
        totalScoreSum += r.scoreOutOf10;
      });

      const avgOverall = records.length > 0 ? Number((totalScoreSum / records.length).toFixed(1)) : 7.5;
      const sectionRatings = Array.from(sectionMap.entries()).map(([sectionName, data]) => ({
        sectionName,
        scoreOutOf10: Number((data.totalScore / data.count).toFixed(1)),
        questionsCount: data.count,
      }));

      const fallbackReport: EvaluationReport = {
        candidateName: sessionState.candidateName,
        skillsAssessed: 'Technical Skills and Practical Resume Knowledge',
        overallScore: avgOverall,
        totalTimeMinutes: Math.round(totalSeconds / 60) || 1,
        totalQuestionsAsked: records.length,
        sectionRatings: sectionRatings.length > 0 ? sectionRatings : [
          { sectionName: 'Technical & Project Knowledge', scoreOutOf10: 7.5, questionsCount: records.length },
        ],
        detailedFeedback: [
          {
            sectionName: 'Technical Assessment',
            weightage: '100%',
            scoreOutOf10: avgOverall,
            keyCompetencies: ['Clear articulate answers to technical questions', 'Direct responses to project inquiries'],
            areasOfImprovement: ['Deepen fundamental conceptual explanations', 'Review edge cases and error handling patterns'],
          },
        ],
        generatedAt: new Date().toISOString(),
      };
      setReport(fallbackReport);
      localStorage.setItem('interview-report', JSON.stringify(fallbackReport));
    } finally {
      setIsGeneratingReport(false);
      setPhase('report');
    }
  };

  const handleRetakeInterview = () => {
    setPhase('upload');
    setSessionState(null);
    setReport(null);
  };

  if (isGeneratingReport) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-xl shadow-emerald-500/10 animate-pulse">
          <Sparkles className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-white">Generating Evaluation Report...</h2>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Analyzing candidate responses, rating parameters, section scores, and key competencies.
          </p>
        </div>
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400 mt-2" />
      </div>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-slate-950 text-slate-100 font-sans">
        {phase === 'upload' && <ResumeUpload onStartInterview={handleStartInterview} />}
        {phase === 'interview' && sessionState && mediaStream && (
          <InterviewScreen
            sessionState={sessionState}
            mediaStream={mediaStream}
            onFinishInterview={handleFinishInterview}
          />
        )}
        {phase === 'report' && report && (
          <FinalReport
            report={report}
            onRetakeInterview={handleRetakeInterview}
            misalignmentCount={sessionState?.misalignmentCount || 0}
          />
        )}
      </div>
      <PullToRefresh />
    </>
  );
}
