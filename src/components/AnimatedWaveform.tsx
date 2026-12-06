import React, { useEffect, useState } from 'react';
import { Volume2, Sparkles, Mic } from 'lucide-react';

interface AnimatedWaveformProps {
  isSpeaking: boolean;
  statusText?: string;
}

export const AnimatedWaveform: React.FC<AnimatedWaveformProps> = ({
  isSpeaking,
  statusText = 'AI Interviewer Ready',
}) => {
  const [bars, setBars] = useState<number[]>([30, 50, 80, 40, 90, 60, 30, 70, 50, 80, 40, 60]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isSpeaking) {
      interval = setInterval(() => {
        setBars(
          Array.from({ length: 16 }, () => Math.floor(Math.random() * 75) + 20)
        );
      }, 100);
    } else {
      setBars([20, 25, 30, 25, 35, 30, 25, 30, 25, 35, 30, 25, 20, 25, 30, 20]);
    }
    return () => clearInterval(interval);
  }, [isSpeaking]);

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl backdrop-blur-md h-full min-h-[300px] relative overflow-hidden">
      {/* Background radial glow */}
      <div
        className={`absolute inset-0 bg-gradient-to-tr transition-all duration-700 pointer-events-none opacity-20 ${
          isSpeaking
            ? 'from-emerald-500/30 via-indigo-500/20 to-purple-500/30 blur-2xl scale-110'
            : 'from-slate-800 via-slate-900 to-slate-950 blur-xl'
        }`}
      />

      {/* Floating Status Badge */}
      <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700/60 text-xs font-medium text-slate-300 backdrop-blur-sm">
        <span
          className={`w-2 h-2 rounded-full ${
            isSpeaking ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'
          }`}
        />
        <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
        <span>{statusText}</span>
      </div>

      {/* Main Avatar Wave Visualizer */}
      <div className="relative my-auto flex flex-col items-center justify-center">
        {/* Animated Outer Rings */}
        <div className="relative flex items-center justify-center w-36 h-36">
          <div
            className={`absolute inset-0 rounded-full border-2 transition-all duration-500 ${
              isSpeaking
                ? 'border-emerald-500/50 scale-125 animate-pulse'
                : 'border-slate-700/40 scale-100'
            }`}
          />
          <div
            className={`absolute inset-2 rounded-full border transition-all duration-700 ${
              isSpeaking
                ? 'border-indigo-500/40 scale-110'
                : 'border-slate-800 scale-95'
            }`}
          />

          {/* Center Orb */}
          <div
            className={`w-24 h-24 rounded-full flex items-center justify-center transition-all duration-500 shadow-2xl ${
              isSpeaking
                ? 'bg-gradient-to-br from-emerald-500 to-indigo-600 shadow-emerald-500/30 scale-105'
                : 'bg-slate-800 border border-slate-700/80 text-slate-400'
            }`}
          >
            {isSpeaking ? (
              <Volume2 className="w-10 h-10 text-white animate-bounce" />
            ) : (
              <Mic className="w-10 h-10 text-slate-400" />
            )}
          </div>
        </div>

        {/* Audio Wave Bars */}
        <div className="flex items-center justify-center gap-1.5 mt-8 h-16 px-4">
          {bars.map((height, i) => (
            <div
              key={i}
              style={{ height: `${height}%` }}
              className={`w-1.5 rounded-full transition-all duration-150 ${
                isSpeaking
                  ? 'bg-gradient-to-t from-emerald-500 to-teal-300 shadow-xs shadow-emerald-400/50'
                  : 'bg-slate-700/60'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Footer hint */}
      <div className="mt-auto pt-4 text-xs text-slate-400 font-mono text-center">
        {isSpeaking ? 'AI Interviewer Speaking (en-IN)...' : 'AI Listening to Candidate Response'}
      </div>
    </div>
  );
};
