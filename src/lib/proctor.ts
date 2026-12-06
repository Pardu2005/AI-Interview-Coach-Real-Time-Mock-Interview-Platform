import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export interface AlignmentCheckResult {
  faceDetected: boolean;
  isAligned: boolean;
  reason?: string;
}

export class FaceProctor {
  private landmarker: FaceLandmarker | null = null;
  private isInitializing = false;
  private animFrameId: number | null = null;
  private isRunning = false;
  private lastVideoTime = -1;

  async initialize(): Promise<void> {
    if (this.landmarker || this.isInitializing) return;
    this.isInitializing = true;
    try {
      const filesetResolver = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm'
      );
      this.landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
      });
      console.log('FaceLandmarker initialized successfully');
    } catch (err) {
      console.warn('GPU delegate failed for FaceLandmarker, falling back to CPU:', err);
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm'
        );
        this.landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
        });
      } catch (fallbackErr) {
        console.error('FaceLandmarker initialization error:', fallbackErr);
      }
    } finally {
      this.isInitializing = false;
    }
  }

  startProctoring(
    videoElement: HTMLVideoElement,
    onAlignmentResult: (result: AlignmentCheckResult) => void
  ): void {
    if (this.isRunning) return;
    this.isRunning = true;

    const processFrame = () => {
      if (!this.isRunning) return;

      if (
        videoElement &&
        videoElement.readyState >= 2 &&
        videoElement.currentTime !== this.lastVideoTime
      ) {
        this.lastVideoTime = videoElement.currentTime;

        if (this.landmarker) {
          try {
            const results = this.landmarker.detectForVideo(
              videoElement,
              performance.now()
            );

            if (!results.faceLandmarks || results.faceLandmarks.length === 0) {
              onAlignmentResult({
                faceDetected: false,
                isAligned: false,
                reason: 'No face detected in camera view.',
              });
            } else {
              const landmarks = results.faceLandmarks[0];
              // Bounding box / boundary check across normalized landmark coordinates (0 to 1)
              let minX = 1, maxX = 0, minY = 1, maxY = 0;

              for (const pt of landmarks) {
                if (pt.x < minX) minX = pt.x;
                if (pt.x > maxX) maxX = pt.x;
                if (pt.y < minY) minY = pt.y;
                if (pt.y > maxY) maxY = pt.y;
              }

              // Define boundary margins: partial cutoff if landmarks get too close to bounds or cut off
              const margin = 0.04;
              const isCutOffLeft = minX <= margin;
              const isCutOffRight = maxX >= (1 - margin);
              const isCutOffTop = minY <= margin;
              const isCutOffBottom = maxY >= (1 - margin);

              if (isCutOffLeft || isCutOffRight || isCutOffTop || isCutOffBottom) {
                onAlignmentResult({
                  faceDetected: true,
                  isAligned: false,
                  reason: 'Face cut off at frame boundary. Please center your face.',
                });
              } else {
                onAlignmentResult({
                  faceDetected: true,
                  isAligned: true,
                });
              }
            }
          } catch (err) {
            console.error('Error during face proctor frame processing:', err);
          }
        }
      }

      this.animFrameId = requestAnimationFrame(processFrame);
    };

    this.animFrameId = requestAnimationFrame(processFrame);
  }

  stopProctoring(): void {
    this.isRunning = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  destroy(): void {
    this.stopProctoring();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
