import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';
import { captureVideoFrame, type PreparedImage } from '../utils/image';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (image: PreparedImage) => void;
  onFallbackToDeviceCapture: () => void;
}

export function CameraModal({
  isOpen,
  onClose,
  onCapture,
  onFallbackToDeviceCapture,
}: CameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isReady, setIsReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setIsReady(false);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;

    async function startCamera() {
      setIsReady(false);
      setErrorMessage(null);
      stopStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMessage(
          'Live camera preview is not supported in this browser. You can still take or select a photo directly from your device.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsReady(true);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
          setErrorMessage(
            'Camera permission was declined. Please allow camera access in your browser settings or select a photo from your device.',
          );
        } else {
          setErrorMessage(
            'Unable to access the camera on this device. You can select or capture an image using your device picker instead.',
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode, stopStream]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCaptureClick = () => {
    if (!videoRef.current || !isReady) return;
    try {
      const captured = captureVideoFrame(videoRef.current);
      stopStream();
      onCapture(captured);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to capture photo.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17231B]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#DCE5DD] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#EBF0EC] px-6 py-4">
          <h2 id="camera-modal-title" className="text-lg font-medium text-[#17231B]">
            Capture Plant Photo
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#526458] transition-colors hover:bg-[#F3F6F3] hover:text-[#17231B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F]"
            aria-label="Close camera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {errorMessage ? (
            <div className="rounded-xl border border-[#E6ECE7] bg-[#F7F9F7] p-6 text-center">
              <p className="text-sm leading-relaxed text-[#3A4D40]">{errorMessage}</p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFallbackToDeviceCapture();
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#23533D] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  <span>Open Device Camera / Picker</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[#D4DFD6] bg-white px-5 py-2.5 text-sm font-medium text-[#17231B] transition-colors hover:bg-[#F4F7F4] whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#111A14]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {!isReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#F4F7F4] text-sm text-[#526458]">
                    Starting camera...
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D4DFD6] bg-white px-4 py-2.5 text-sm font-medium text-[#17231B] transition-colors hover:bg-[#F4F7F4] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Switch Camera</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-[#D4DFD6] bg-white px-4 py-2.5 text-sm font-medium text-[#526458] transition-colors hover:bg-[#F4F7F4] hover:text-[#17231B] whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!isReady}
                    onClick={handleCaptureClick}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#23533D] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Capture Photo</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
