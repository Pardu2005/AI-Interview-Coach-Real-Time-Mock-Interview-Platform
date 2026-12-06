import React, { useEffect, useRef, useState } from 'react';
import { Camera, AlertTriangle, ShieldCheck, ShieldAlert, Eye } from 'lucide-react';
import { FaceProctor, AlignmentCheckResult } from '../lib/proctor';

interface WebcamProctorProps {
  mediaStream: MediaStream | null;
  onMisalignmentWarning: (count: number, reason: string) => void;
  misalignmentCount: number;
  maxWarnings?: number;
}

export const WebcamProctor: React.FC<WebcamProctorProps> = ({
  mediaStream,
  onMisalignmentWarning,
  misalignmentCount,
  maxWarnings = 5,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const proctorRef = useRef<FaceProctor | null>(null);
  const [alignmentStatus, setAlignmentStatus] = useState<AlignmentCheckResult>({
    faceDetected: true,
    isAligned: true,
  });
  const [currentWarningMsg, setCurrentWarningMsg] = useState<string | null>(null);
  
  // Track consecutive misaligned frames to avoid momentary glitch triggers
  const misalignedFramesRef = useRef(0);
  const isCooldownRef = useRef(false);

  useEffect(() => {
    if (videoRef.current && mediaStream) {
      videoRef.current.srcObject = mediaStream;
    }
  }, [mediaStream]);

  useEffect(() => {
    const proctor = new FaceProctor();
    proctorRef.current = proctor;

    let isMounted = true;

    async function initAndStart() {
      await proctor.initialize();
      if (!isMounted || !videoRef.current) return;

      proctor.startProctoring(videoRef.current, (result) => {
        if (!isMounted) return;
        setAlignmentStatus(result);

        if (!result.isAligned) {
          misalignedFramesRef.current += 1;
          // Trigger misalignment event after 15 consecutive misaligned frames (~0.5s)
          if (misalignedFramesRef.current >= 15 && !isCooldownRef.current) {
            isCooldownRef.current = true;
            misalignedFramesRef.current = 0;

            const reason = result.reason || 'Face misaligned or out of camera view.';
            setCurrentWarningMsg(reason);

            const newCount = misalignmentCount + 1;
            onMisalignmentWarning(newCount, reason);

            // Cooldown 3 seconds before next warning increment
            setTimeout(() => {
              isCooldownRef.current = false;
            }, 3000);
          }
        } else {
          misalignedFramesRef.current = 0;
        }
      });
    }

    initAndStart();

    return () => {
      isMounted = false;
      proctor.stopProctoring();
      proctor.destroy();
    };
  }, []);

  return (
    <div className="flex flex-col bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl relative overflow-hidden h-full min-h-[300px]">
      {/* Header bar */}
      <div className="flex items-center justify-between mb-3 text-xs font-medium text-slate-300">
        <div className="flex items-center gap-2">
          <Camera className="w-4 h-4 text-emerald-400" />
          <span>Live Proctoring Feed</span>
        </div>

        {/* Cumulative Misalignment Warning Counter */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${
            misalignmentCount > 0
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
              : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
          }`}
        >
          {misalignmentCount > 0 ? (
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span>
            Warning {misalignmentCount}/{maxWarnings}
          </span>
        </div>
      </div>

      {/* Video Viewport Container */}
      <div className="relative flex-1 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover transform -scale-x-100 transition-all duration-300 ${
            !alignmentStatus.isAligned ? 'brightness-90 contrast-125 ring-2 ring-amber-500/80' : ''
          }`}
        />

        {/* Alignment Guide Box Overlay */}
        <div className="absolute inset-4 pointer-events-none border-2 border-dashed rounded-lg transition-colors duration-300 flex items-center justify-center border-slate-700/50">
          <div
            className={`w-48 h-56 rounded-full border-2 transition-all duration-300 ${
              alignmentStatus.isAligned
                ? 'border-emerald-500/40 bg-emerald-500/5'
                : 'border-amber-500/80 bg-amber-500/10 animate-pulse'
            }`}
          />
        </div>

        {/* On-screen Text Warning Overlay (Text-only warning as requested) */}
        {!alignmentStatus.isAligned && (
          <div className="absolute bottom-3 inset-x-3 bg-amber-950/90 border border-amber-500/60 text-amber-200 px-3 py-2 rounded-lg text-xs flex items-center gap-2 backdrop-blur-md shadow-lg">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-medium">
              {currentWarningMsg || 'Face partial or out of frame. Please align face inside the frame.'}
            </span>
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400 font-mono">
        <span className="flex items-center gap-1">
          <Eye className="w-3 h-3 text-slate-400" />
          AI Landmark Proctor Active
        </span>
        <span className={alignmentStatus.isAligned ? 'text-emerald-400' : 'text-amber-400 font-semibold'}>
          {alignmentStatus.isAligned ? 'Aligned' : 'Misaligned'}
        </span>
      </div>
    </div>
  );
};
