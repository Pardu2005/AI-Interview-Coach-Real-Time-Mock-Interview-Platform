import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Square,
  AlertCircle,
  Clock,
  Sparkles,
  Volume2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
} from 'lucide-react';
import { InterviewQuestion, QuestionAnswerRecord, SessionState, AnswerRating } from '../types';
import { AnimatedWaveform } from './AnimatedWaveform';
import { WebcamProctor } from './WebcamProctor';
import { resumeAudioContext } from '../lib/audio';

// Module-level singleton variables for SpeechSynthesis voice lock-in
let globalInterviewVoice: SpeechSynthesisVoice | null = null;
let voiceInitPromise: Promise<SpeechSynthesisVoice | null> | null = null;

const pickBestVoice = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  if (!voices || voices.length === 0) return null;
  return (
    voices.find((v) => v.name.includes('Heera')) ||
    voices.find((v) => v.lang.includes('en-IN') || v.lang.includes('en_IN')) ||
    voices.find((v) => v.name.toLowerCase().includes('india')) ||
    voices.find((v) => v.lang.startsWith('en')) ||
    voices[0] ||
    null
  );
};

const getInterviewVoice = (): Promise<SpeechSynthesisVoice | null> => {
  if (globalInterviewVoice) {
    return Promise.resolve(globalInterviewVoice);
  }

  if (voiceInitPromise) {
    return voiceInitPromise;
  }

  voiceInitPromise = new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve(null);
      return;
    }

    const checkAndLock = (): boolean => {
      const vList = window.speechSynthesis.getVoices();
      if (vList && vList.length > 0) {
        const best = pickBestVoice(vList);
        if (best) {
          globalInterviewVoice = best;
          console.log('Locked in interview voice:', best.name, best.lang);
          resolve(best);
          return true;
        }
      }
      return false;
    };

    if (checkAndLock()) {
      return;
    }

    let resolved = false;

    const handleVoicesChanged = () => {
      if (resolved) return;
      if (checkAndLock()) {
        resolved = true;
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      }
    };

    window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);

    let attempts = 0;
    const interval = setInterval(() => {
      if (resolved) {
        clearInterval(interval);
        return;
      }
      attempts++;
      if (checkAndLock()) {
        resolved = true;
        clearInterval(interval);
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      } else if (attempts >= 20) {
        resolved = true;
        clearInterval(interval);
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
        const fallback = pickBestVoice(window.speechSynthesis.getVoices());
        if (fallback) {
          globalInterviewVoice = fallback;
          console.log('Locked in interview voice (fallback):', fallback.name, fallback.lang);
        }
        resolve(globalInterviewVoice);
      }
    }, 100);
  });

  return voiceInitPromise;
};

interface InterviewScreenProps {
  sessionState: SessionState;
  mediaStream: MediaStream;
  onFinishInterview: (records: QuestionAnswerRecord[], misalignmentCount: number, isTerminatedEarly: boolean) => void;
}

export const InterviewScreen: React.FC<InterviewScreenProps> = ({
  sessionState,
  mediaStream,
  onFinishInterview,
}) => {
  const [questions] = useState<InterviewQuestion[]>(sessionState.questions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [records, setRecords] = useState<QuestionAnswerRecord[]>([]);
  
  // Voice & Speech State
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [userSpeechText, setUserSpeechText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  
  // Explicit User Mute Preference
  const [isUserMuted, setIsUserMuted] = useState(false);
  const isUserMutedRef = useRef(false);
  const isAiSpeakingRef = useRef(false);
  const isEvaluatingRef = useRef(false);
  const autoRestartTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Sync refs with state values for async callbacks
  useEffect(() => {
    isUserMutedRef.current = isUserMuted;
  }, [isUserMuted]);

  useEffect(() => {
    isAiSpeakingRef.current = isAiSpeaking;
  }, [isAiSpeaking]);

  useEffect(() => {
    isEvaluatingRef.current = isEvaluating;
  }, [isEvaluating]);

  // Silence Reminder Detector (30s)
  const [silenceSeconds, setSilenceSeconds] = useState(0);
  const [showSilenceReminder, setShowSilenceReminder] = useState(false);
  
  // Per-answer Instant Feedback State
  const [currentFeedback, setCurrentFeedback] = useState<{
    rating: AnswerRating;
    feedback: string;
    scoreOutOf10: number;
  } | null>(null);

  // Proctoring Warning Counter
  const [misalignmentCount, setMisalignmentCount] = useState(sessionState.misalignmentCount || 0);

  // Timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const currentQuestion = questions[currentIndex];

  // Mobile detection - use state for reactivity
  const [isMobile, setIsMobile] = useState(typeof window !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
  const [isIOS, setIsIOS] = useState(typeof window !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent));
  const [isAndroid, setIsAndroid] = useState(typeof window !== "undefined" && /Android/i.test(navigator.userAgent));

  // Ensure audio and camera tracks are enabled when interview starts (critical for mobile)
  // Never stop camera tracks during the interview - only at explicit interview end
  useEffect(() => {
    if (mediaStream) {
      const audioTracks = mediaStream.getAudioTracks();
      const videoTracks = mediaStream.getVideoTracks();
      console.log("[InterviewScreen] Audio tracks found:", audioTracks.length);
      console.log("[InterviewScreen] Video/camera tracks found:", videoTracks.length);
      // Enable all audio tracks (critical for mic capture on mobile)
      audioTracks.forEach((track, i) => {
        console.log("[InterviewScreen] Audio Track " + i + ": enabled=" + track.enabled + ", readyState=" + track.readyState);
        track.enabled = true;
      });
      // Ensure camera tracks are enabled and preserved (never stopped during interview)
      videoTracks.forEach((track, i) => {
        console.log("[InterviewScreen] Video Track " + i + ": enabled=" + track.enabled + ", readyState=" + track.readyState);
        track.enabled = true;
      });
      if (videoTracks.length === 0) {
        console.log("[InterviewScreen] No camera tracks found - webcam may not be active");
      }
    }
    // Also ensure recognition starts after mediaStream is ready
    if (isMobile && !isUserMutedRef.current && !isAiSpeakingRef.current && !isEvaluatingRef.current) {
      setTimeout(() => forceStartRecognition(), 1000);
    }
  }, [mediaStream, isMobile, isIOS, isAndroid]);

  // Auto-start recognition when component mounts and mediaStream is available
  // This ensures recognition starts promptly without requiring only user gestures
  useEffect(() => {
    if (!isMobile) {
      // On desktop/laptop, start recognition immediately if conditions are met
      if (!isUserMutedRef.current && !isAiSpeakingRef.current && !isEvaluatingRef.current) {
        setTimeout(forceStartRecognition, 500);
      }
      return;
    }
    // On mobile, wait for user gesture or auto-start after delay
    const handleAutoStart = () => {
      if (!isUserMutedRef.current && !isAiSpeakingRef.current && !isEvaluatingRef.current) {
        forceStartRecognition();
      }
    };
    // Auto-start after 1s delay if no user interaction
    const autoStartTimer = setTimeout(handleAutoStart, 1000);
    return () => clearTimeout(autoStartTimer);
  }, [isMobile, isUserMutedRef, isAiSpeakingRef, isEvaluatingRef]);

  // Speech Recognition & Speaking Index Refs

  // Speech Recognition & Speaking Index Refs
  const recognitionRef = useRef<any>(null);
  const currentSpeakingIndexRef = useRef<number | null>(null);
  const advanceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isSessionEndingRef = useRef(false);

  const stopAllMediaAndSpeech = () => {
    isSessionEndingRef.current = true;
    isAiSpeakingRef.current = false;
    isEvaluatingRef.current = false;
    currentSpeakingIndexRef.current = null;

    if (autoRestartTimeoutRef.current) {
      clearTimeout(autoRestartTimeoutRef.current);
      autoRestartTimeoutRef.current = null;
    }
    if (advanceTimeoutRef.current) {
      clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }

    // ONLY stop tracks on explicit interview end - do NOT stop camera tracks during recognition
    // Camera tracks are preserved throughout the interview lifecycle
    setIsListening(false);
    setIsAiSpeaking(false);
    setInterimTranscript('');
  };

  // Overall Timer
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => {
      clearInterval(timer);
      if (autoRestartTimeoutRef.current) {
        clearTimeout(autoRestartTimeoutRef.current);
        autoRestartTimeoutRef.current = null;
      }
      if (advanceTimeoutRef.current) {
        clearTimeout(advanceTimeoutRef.current);
        advanceTimeoutRef.current = null;
      }
    };
  }, []);

  // Speak Current Question aloud using browser native SpeechSynthesis API as sole voice source
  const speakQuestion = async (questionText: string, qIndex: number) => {
    if (isSessionEndingRef.current) return;
    currentSpeakingIndexRef.current = qIndex;

    await resumeAudioContext();

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsAiSpeaking(false);
      isAiSpeakingRef.current = false;
      if (!isUserMutedRef.current && !isEvaluatingRef.current) {
        startSpeechRecognition();
      }
      return;
    }

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    window.speechSynthesis.cancel();
    setIsAiSpeaking(true);
    isAiSpeakingRef.current = true;
    setShowSilenceReminder(false);
    setSilenceSeconds(0);

    // Stop recognition while AI is speaking
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch (e) {}
    }

    const voice = await getInterviewVoice();

    if (currentSpeakingIndexRef.current !== qIndex) {
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(questionText);
    if (voice) {
      utterance.voice = voice;
    }

    utterance.rate = 0.9; // Moderate, unhurried pace
    utterance.pitch = 1.0;

    const finishSpeaking = () => {
      if (currentSpeakingIndexRef.current === qIndex) {
        setIsAiSpeaking(false);
        isAiSpeakingRef.current = false;
        if (!isUserMutedRef.current && !isEvaluatingRef.current) {
          startSpeechRecognition();
        }
      }
    };

    utterance.onstart = () => {
      setIsAiSpeaking(true);
      isAiSpeakingRef.current = true;
    };

    utterance.onend = finishSpeaking;

    utterance.onerror = (e) => {
      const errorCode = (e as any).error;
      console.warn('SpeechSynthesis error code:', errorCode || e);
      finishSpeaking();
    };

    window.speechSynthesis.speak(utterance);
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    // Keep-alive timer to prevent Chrome SpeechSynthesis from pausing mid-sentence
    const resumeInterval = setInterval(() => {
      if (!window.speechSynthesis.speaking) {
        clearInterval(resumeInterval);
      } else {
        window.speechSynthesis.resume();
      }
    }, 800);
  };

  // Trigger speech whenever current question index changes
  useEffect(() => {
    if (currentQuestion && !isSessionEndingRef.current) {
      setUserSpeechText('');
      setInterimTranscript('');
      setCurrentFeedback(null);
      speakQuestion(currentQuestion.questionText, currentIndex);
    }
  }, [currentIndex]);

  // Force restart recognition on user interaction (needed for mobile)
  const forceStartRecognition = () =>
 {
    if (isMobile && !isUserMutedRef.current && !isAiSpeakingRef.current && !isEvaluatingRef.current) {
      startSpeechRecognition();
    }
  };

  // Start recognition on any user tap (mobile Chrome needs user gesture)
  // Uses a ref to track if we've enabled listening, and re-enables after each gesture
  useEffect(() => {
    if (!isMobile) return;
    let enabled = false;
    const handleGesture = () => {
      if (!enabled) {
        enabled = true;
        forceStartRecognition();
      }
    };
    window.addEventListener("touchstart", handleGesture, { passive: true } as EventListenerOptions);
    window.addEventListener("click", handleGesture, { passive: true } as EventListenerOptions);
    // Cleanup on unmount
    return () => {
      window.removeEventListener("touchstart", handleGesture, { passive: true } as EventListenerOptions);
      window.removeEventListener("click", handleGesture, { passive: true } as EventListenerOptions);
    };
  }, [isMobile]);

  // Toggle explicit user mute state and sync mediaStream audio tracks
  const toggleMute = () => {
    if (isUserMuted) {
      // Unmuting mic
      setIsUserMuted(false);
      isUserMutedRef.current = false;

      if (mediaStream) {
        mediaStream.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
      }

      if (!isAiSpeakingRef.current && !isEvaluatingRef.current) {
        startSpeechRecognition();
      }
    } else {
      // Muting mic
      setIsUserMuted(true);
      isUserMutedRef.current = true;

      if (autoRestartTimeoutRef.current) {
        clearTimeout(autoRestartTimeoutRef.current);
        autoRestartTimeoutRef.current = null;
      }

      if (mediaStream) {
        mediaStream.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.stop();
        } catch (e) {}
      }
      setIsListening(false);
    }
  };

  // Web Speech API for User Spoken Answer
  const startSpeechRecognition = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    if (isSessionEndingRef.current || isUserMutedRef.current || isAiSpeakingRef.current || isEvaluatingRef.current) {
      return;
    }

    if (autoRestartTimeoutRef.current) {
      clearTimeout(autoRestartTimeoutRef.current);
      autoRestartTimeoutRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }

    try {
      const recognition = new SpeechRecognition();
      // Android Chrome supports continuous well, iOS needs manual restart
      recognition.continuous = !isIOS;
      recognition.interimResults = true;
      // Use locale-appropriate language
      recognition.lang = isAndroid ? "en-IN" : "en-US";

      recognition.onresult = (event: any) => {
        let newFinal = '';
        let interim = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            newFinal += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }

        if (newFinal) {
          setUserSpeechText((prev) => {
            const trimmedPrev = prev.trim();
            const trimmedNew = newFinal.trim();
            if (!trimmedNew) return prev;
            return trimmedPrev ? `${trimmedPrev} ${trimmedNew}` : trimmedNew;
          });
          setSilenceSeconds(0);
          setShowSilenceReminder(false);
        }

        setInterimTranscript(interim.trim());
        if (interim.trim()) {
          setSilenceSeconds(0);
          setShowSilenceReminder(false);
        }
      };

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onerror = (event: any) => {
        console.warn("SpeechRecognition error:", event.error);
        // Mobile-specific error handling
        if (event.error === "not-allowed" || event.error === "permission-denied") {
          setEvalError("Microphone permission denied. Please allow microphone access in browser settings.");
        } else if (event.error === "no-speech") {
          // No speech detected, just restart - don't show error
          console.log("No speech detected, will retry");
        } else if (event.error === "audio-capture") {
          setEvalError("Audio capture failed. Check microphone connection.");
        } else if (event.error === "network") {
          setEvalError("Network error. Speech recognition requires internet connection.");
        } else if (event.error === "aborted" && isMobile) {
          // On mobile, aborted often means browser paused it - restart
          console.log("Recognition aborted, restarting...");
        }
        // Do NOT treat transient errors as user muting
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript("");
        // Auto-restart if session is active and user did NOT mute and AI is not speaking/evaluating
        // Android: faster restart, iOS: more aggressive
        const restartDelay = isAndroid ? 50 : isIOS ? 100 : 300;
        if (!isSessionEndingRef.current && !isUserMutedRef.current && !isAiSpeakingRef.current && !isEvaluatingRef.current) {
          autoRestartTimeoutRef.current = setTimeout(() => {
            if (!isSessionEndingRef.current) startSpeechRecognition();
          }, restartDelay);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.warn('Speech recognition start error:', err);
      if (!isUserMutedRef.current && !isAiSpeakingRef.current && !isEvaluatingRef.current) {
        autoRestartTimeoutRef.current = setTimeout(() => {
          startSpeechRecognition();
        }, 1000);
      }
    }
  };

  // Silence Detector Effect (30 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      if (!isAiSpeaking && !isEvaluating) {
        setSilenceSeconds((prev) => {
          const next = prev + 1;
          if (next >= 30) {
            setShowSilenceReminder(true);
            return 0; // Repeat reminder every 30 seconds
          }
          return next;
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isAiSpeaking, isEvaluating]);

  // Handle Proctor Misalignment Warning
  const handleMisalignmentWarning = (count: number, reason: string) => {
    setMisalignmentCount(count);
    if (count >= 5) {
      // Reached 5 warnings: immediately terminate interview and generate report
      handleFinishEarly(true);
    }
  };

  // Submit Answer & Request Instant Feedback
  const handleSubmitAnswer = async () => {
    if (isEvaluating) return;
    setIsEvaluating(true);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }

    const combinedAnswer = interimTranscript
      ? `${userSpeechText} ${interimTranscript}`.trim()
      : userSpeechText.trim();
    const answer = combinedAnswer || '[No spoken answer provided]';
    setInterimTranscript('');
    setEvalError(null);

    try {
      const res = await fetch('/api/evaluate-answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: currentQuestion.questionText,
          userAnswer: answer,
          section: currentQuestion.section,
        }),
      });

      const evalResult = await res.json();

      if (!res.ok || evalResult.error) {
        const errorText = evalResult.error || 'Evaluation service temporarily unavailable.';
        setEvalError(errorText);
        setIsEvaluating(false);
        // Do not advance or append failed record to history; preserve answer for retry
        return;
      }

      const newRecord: QuestionAnswerRecord = {
        questionId: currentQuestion.id,
        section: currentQuestion.section,
        questionText: currentQuestion.questionText,
        userAnswer: answer,
        rating: evalResult.rating || 'OK',
        feedback: evalResult.feedback || 'Answer recorded.',
        scoreOutOf10: evalResult.scoreOutOf10 || 6,
        timeSpentSeconds: 30,
      };

      const updatedRecords = [...records, newRecord];
      setRecords(updatedRecords);
      setCurrentFeedback(evalResult);

      // Auto-advance after showing instant feedback for 2.5 seconds
      advanceTimeoutRef.current = setTimeout(() => {
        if (isSessionEndingRef.current) return;
        if (currentIndex + 1 < questions.length) {
          setCurrentIndex((prev) => prev + 1);
          setIsEvaluating(false);
        } else {
          // Finished all 15 questions!
          handleFinishInterview(updatedRecords, false);
        }
      }, 2800);
    } catch (err: any) {
      console.error('Error evaluating answer:', err);
      setEvalError(err?.message || 'Network error evaluating answer. Please try again.');
      setIsEvaluating(false);
    }
  };

  const handleFinishEarly = (isTerminatedEarly = false) => {
    if (isSessionEndingRef.current) return;
    stopAllMediaAndSpeech();
    onFinishInterview(records, misalignmentCount, isTerminatedEarly);
  };

  const handleFinishInterview = (finalRecords: QuestionAnswerRecord[], early = false) => {
    if (isSessionEndingRef.current) return;
    stopAllMediaAndSpeech();
    onFinishInterview(finalRecords, misalignmentCount, early);
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const progress = questions.length > 0 ? ((currentIndex + (currentFeedback ? 1 : 0)) / questions.length) * 100 : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute top-0 left-1/4 h-72 w-72 rounded-full bg-emerald-500/5 blur-3xl" />
        <div className="absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-indigo-500/5 blur-3xl" />
      </div>

      {/* Top Session Navigation Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white sm:text-base">{sessionState.candidateName}</h2>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-flex">
                  Live session
                </span>
              </div>
              <p className="text-xs text-slate-400">AI-powered mock interview</p>
            </div>
          </div>

          {/* Progress & Timer Badges */}
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-xs text-slate-200 sm:px-3">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              <span className="font-mono font-medium">{formatTime(elapsedSeconds)}</span>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-2 text-xs font-semibold text-slate-200 sm:px-3">
              <span className="hidden text-slate-400 sm:inline">Question</span>
              <span className="text-white">
                {Math.min(currentIndex + 1, questions.length)}
                <span className="text-slate-500">/{questions.length}</span>
              </span>
            </div>

            <button
              onClick={() => handleFinishEarly(false)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-800/80 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-200 transition-all hover:bg-rose-900/70 sm:ml-0"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">End interview</span>
              <span className="sm:hidden">End</span>
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1 w-full bg-slate-900">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      {/* Main Split-Screen Layout */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-3 sm:gap-5 sm:p-6 lg:grid-cols-2 lg:gap-6">
        
        {/* Left Screen: AI Interviewer & Question Controls */}
        <div className="flex flex-col gap-4">
          <AnimatedWaveform
            isSpeaking={isAiSpeaking}
            statusText={
              isAiSpeaking
                ? 'AI Speaking Question...'
                : isEvaluating
                ? 'Evaluating Answer...'
                : 'AI Listening to Answer'
            }
          />

          {/* Current Question Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
                {currentQuestion?.section || 'General'}
              </span>
              <button
                onClick={() => speakQuestion(currentQuestion.questionText, currentIndex)}
                className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Repeat Question</span>
              </button>
            </div>

            <h3 className="text-base sm:text-lg font-semibold text-white leading-relaxed">
              "{currentQuestion?.questionText}"
            </h3>
          </div>
        </div>

        {/* Right Screen: User Live Webcam Feed & Answer Controls */}
        <div className="flex flex-col gap-4">
          <div className="flex-1 min-h-[300px]">
            <WebcamProctor
              mediaStream={mediaStream}
              onMisalignmentWarning={handleMisalignmentWarning}
              misalignmentCount={misalignmentCount}
              maxWarnings={5}
            />
          </div>

          {/* Answer Input & Speech Recognition Panel */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative">
            
            {/* Silence Detection On-screen Reminder Popup (Every 30s) */}
            {showSilenceReminder && (
              <div className="mb-3 p-3 rounded-xl bg-indigo-950/90 border border-indigo-500/50 text-indigo-200 text-xs flex items-center gap-2 animate-bounce">
                <HelpCircle className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>Silence detected. Please speak your answer when ready...</span>
              </div>
            )}

            {/* Evaluation Error Banner */}
            {evalError && (
              <div className="mb-3 p-3.5 rounded-xl border border-rose-500/60 bg-rose-950/80 text-rose-200 text-xs flex items-start gap-3">
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-semibold text-rose-300 mb-0.5">Evaluation Error</div>
                  <p className="text-slate-200">{evalError}</p>
                  <button
                    onClick={() => {
                      setEvalError(null);
                      handleSubmitAnswer();
                    }}
                    className="mt-2 px-3 py-1 bg-rose-800 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Retry Submission
                  </button>
                </div>
              </div>
            )}

            {/* Instant Per-Answer Feedback Banner (Good / OK / Bad) */}
            {currentFeedback && (
              <div
                className={`mb-3 p-3.5 rounded-xl border flex items-center gap-3 text-xs font-medium animate-fadeIn ${
                  currentFeedback.rating === 'Good'
                    ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                    : currentFeedback.rating === 'OK'
                    ? 'bg-amber-950/80 border-amber-500/60 text-amber-200'
                    : 'bg-rose-950/80 border-rose-500/60 text-rose-200'
                }`}
              >
                {currentFeedback.rating === 'Good' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : currentFeedback.rating === 'OK' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[11px]">
                    <span>Rating: {currentFeedback.rating}</span>
                    <span>ΓÇó</span>
                    <span>Score: {currentFeedback.scoreOutOf10}/10</span>
                  </div>
                  <p className="mt-0.5 text-slate-200">{currentFeedback.feedback}</p>
                </div>
              </div>
            )}

            {/* Spoken Text Display Area */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm text-slate-400 sm:text-xs">
                <span className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isUserMuted
                        ? 'bg-rose-500'
                        : isListening
                        ? 'bg-emerald-500 animate-ping'
                        : 'bg-slate-600'
                    }`}
                  />
                  {isUserMuted
                    ? 'Microphone muted'
                    : isListening
                    ? 'Listening to microphone...'
                    : 'Microphone idle'}
                </span>
                <span className="text-xs font-mono sm:text-[11px]">Real-time Speech Transcription</span>
              </div>

              <textarea
                value={
                  interimTranscript
                    ? `${userSpeechText} ${interimTranscript}`.trimStart()
                    : userSpeechText
                }
                onChange={(e) => {
                  setUserSpeechText(e.target.value);
                  setInterimTranscript('');
                }}
                placeholder="Your spoken answer will transcribe here in real time... You can also type or edit if needed."
                rows={3}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>

            {/* Action Buttons */}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                onClick={toggleMute}
                className={`w-full sm:w-auto justify-center px-4 py-3 rounded-xl text-sm font-semibold flex items-center gap-2 border transition-all ${
                  isUserMuted
                    ? 'bg-rose-950/80 border-rose-800 text-rose-300 hover:bg-rose-900'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {isUserMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{isUserMuted ? 'Unmute Mic' : 'Pause Mic'}</span>
              </button>

              <button
                onClick={handleSubmitAnswer}
                disabled={isEvaluating || isAiSpeaking}
                className="w-full sm:w-auto justify-center px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 disabled:opacity-50 transition-all flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isEvaluating ? 'Evaluating...' : 'Submit Answer'}</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
