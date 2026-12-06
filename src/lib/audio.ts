let globalAudioContext: AudioContext | null = null;

export const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!globalAudioContext) {
    try {
      globalAudioContext = new AudioContextClass();
    } catch (e) {
      console.warn('Failed to create AudioContext:', e);
    }
  }
  return globalAudioContext;
};

export const resumeAudioContext = async (): Promise<void> => {
  if (typeof window === 'undefined') return;

  // 1. Resume SpeechSynthesis if paused
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.resume();
    } catch (e) {
      // ignore
    }
  }

  // 2. Resume Web Audio API AudioContext
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
      console.log('AudioContext successfully resumed');
    } catch (e) {
      console.warn('Failed to resume AudioContext:', e);
    }
  }
};
