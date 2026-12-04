import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  Camera,
  ImagePlus,
  Loader2,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { CameraModal } from './components/CameraModal';
import { ResultCard } from './components/ResultCard';
import type { IdentifyApiError, IdentifyApiResponse, PlantIdentificationResult } from './types/plant';
import { formatBytes, prepareImageFile, type PreparedImage } from './utils/image';

function LeafLogo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-6 w-6 shrink-0 text-[#2D6A4F]"
    >
      <path
        d="M19.5 4.5C12.5 4.5 6.5 8.2 5.2 15.2C4.9 16.9 5.3 18.4 6.2 19.3C7.1 20.2 8.6 20.6 10.3 20.3C17.3 19 21 13 21 6C21 5.17 20.33 4.5 19.5 4.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="#EBF4EE"
      />
      <path
        d="M4.5 19.5C7.5 16.5 11.2 12.8 15.5 9.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const deviceCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [selectedImage, setSelectedImage] = useState<PreparedImage | null>(null);
  const [result, setResult] = useState<PlantIdentificationResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const handleIncomingFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    setResult(null);
    setIsPreparing(true);

    try {
      const prepared = await prepareImageFile(file);
      setSelectedImage(prepared);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to load the selected file. Please try a JPG, PNG, or WEBP image.',
      );
    } finally {
      setIsPreparing(false);
    }
  }, []);

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleIncomingFile(file);
    }
    event.target.value = '';
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isIdentifying) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);

    if (isIdentifying) return;

    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleIncomingFile(file);
    }
  };

  const handleIdentify = async () => {
    if (!selectedImage || isIdentifying) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMessage(null);
    setResult(null);
    setIsIdentifying(true);

    try {
      const response = await fetch('/api/identify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: selectedImage.base64,
          mimeType: selectedImage.mimeType,
        }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as
        | IdentifyApiResponse
        | IdentifyApiError
        | null;

      if (!response.ok) {
        const message =
          data && 'error' in data && typeof data.error === 'string'
            ? data.error
            : 'Unable to identify the plant right now. Please try again.';
        throw new Error(message);
      }

      if (!data || !('result' in data)) {
        throw new Error('Unexpected response received from the identification server.');
      }

      setResult(data.result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (err instanceof TypeError) {
        setErrorMessage(
          'Network error while contacting the identification service. Please check your connection and try again.',
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred while identifying this plant.',
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsIdentifying(false);
    }
  };

  const handleCancelIdentification = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsIdentifying(false);
  };

  const handleReset = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setSelectedImage(null);
    setResult(null);
    setErrorMessage(null);
    setIsIdentifying(false);
    setIsPreparing(false);
  };

  const handleCameraCapture = (captured: PreparedImage) => {
    setIsCameraOpen(false);
    setErrorMessage(null);
    setResult(null);
    setSelectedImage(captured);
  };

  const handleUseCameraClick = () => {
    setErrorMessage(null);
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setIsCameraOpen(true);
    } else {
      deviceCaptureInputRef.current?.click();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFBF8] text-[#17231B]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E6ECE7] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(event) => {
              event.preventDefault();
              handleReset();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-lg font-medium tracking-tight text-[#17231B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2D6A4F]"
          >
            <LeafLogo />
            <span className="font-display">Plant Identifier AI</span>
          </a>

          <nav aria-label="Primary Navigation" className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#526458]">
            <a
              href="#upload-workspace"
              className="transition-colors hover:text-[#17231B] whitespace-nowrap shrink-0"
            >
              Identify
            </a>
            <a
              href="#photo-tips"
              className="transition-colors hover:text-[#17231B] whitespace-nowrap shrink-0"
            >
              Photo Tips
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {selectedImage || result ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4DFD6] bg-white px-4 py-2 text-sm font-medium text-[#17231B] transition-colors hover:bg-[#F4F7F4] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Over</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#2D6A4F] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#23533D] whitespace-nowrap shrink-0"
              >
                Upload Photo
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Hero Heading */}
        <section className="mx-auto max-w-2xl text-center">
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#17231B] text-balance sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
            Discover the Plants Around You.
          </h1>
          <p className="mt-3.5 text-base leading-relaxed text-[#526458] sm:text-lg">
            Upload or take a photograph of any leaf, flower, or plant to identify its species and explore key botanical details.
          </p>
        </section>

        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Choose a plant photograph to upload"
        />
        <input
          ref={deviceCaptureInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          capture="environment"
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Capture a plant photograph with your device camera"
        />

        {/* Central Interactive Workspace */}
        <div id="upload-workspace" className="mt-9 sm:mt-11">
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-3 rounded-xl border border-[#F5C6CB] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <div className="flex-1">
                <p className="leading-relaxed">{errorMessage}</p>
              </div>
            </div>
          )}

          {result && selectedImage ? (
            <ResultCard image={selectedImage} result={result} onReset={handleReset} />
          ) : selectedImage ? (
            /* Preview & Identify Card */
            <section
              aria-label="Image Preview"
              className="rounded-2xl border border-[#E2EAE3] bg-white p-6 shadow-[0_2px_12px_rgba(23,35,27,0.04)] sm:p-8"
            >
              <div className="overflow-hidden rounded-xl border border-[#E6ECE7] bg-[#F4F7F4]">
                <img
                  src={selectedImage.dataUrl}
                  alt="Preview of uploaded plant photograph"
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-[420px] w-full object-contain"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E7064]">
                <span className="truncate max-w-[260px] sm:max-w-md">{selectedImage.fileName}</span>
                <span className="font-mono-tabular">
                  {selectedImage.width} × {selectedImage.height} ·{' '}
                  {formatBytes(selectedImage.originalSizeBytes)}
                </span>
              </div>

              {isIdentifying ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-6 flex flex-col items-center justify-between gap-4 rounded-xl border border-[#DCE7DE] bg-[#F5F9F6] px-5 py-4 sm:flex-row"
                >
                  <div className="flex items-center gap-3">
                    <Loader2 className="h-5 w-5 animate-spin text-[#2D6A4F]" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-[#17231B]">
                        Analyzing plant photograph...
                      </p>
                      <p className="text-xs text-[#526458]">
                        Examining foliage, structure, and botanical features.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelIdentification}
                    className="inline-flex min-h-[40px] items-center rounded-lg border border-[#D4DFD6] bg-white px-4 py-2 text-xs font-medium text-[#526458] transition-colors hover:bg-[#F4F7F4] hover:text-[#17231B] whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3 border-t border-[#EBF0EC] pt-6 sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D4DFD6] bg-white px-4 py-2.5 text-sm font-medium text-[#17231B] transition-colors hover:bg-[#F4F7F4] whitespace-nowrap shrink-0"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>Choose Different Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleUseCameraClick}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D4DFD6] bg-white px-4 py-2.5 text-sm font-medium text-[#17231B] transition-colors hover:bg-[#F4F7F4] whitespace-nowrap shrink-0"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>Retake Photo</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleIdentify}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-7 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#23533D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F] sm:w-auto whitespace-nowrap shrink-0"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Identify Plant</span>
                  </button>
                </div>
              )}
            </section>
          ) : (
            /* Empty Upload Dropzone Card */
            <section
              aria-label="Upload Plant Image"
              className="rounded-2xl border border-[#E2EAE3] bg-white p-5 shadow-[0_2px_12px_rgba(23,35,27,0.04)] sm:p-8"
            >
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex min-h-[300px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  isDragging
                    ? 'border-[#2D6A4F] bg-[#EDF5EF]'
                    : 'border-[#CDD9CF] bg-[#F7FAF7] hover:border-[#8DB39B]'
                }`}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7F2EB] text-[#2D6A4F]">
                  {isPreparing ? (
                    <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="h-6 w-6" aria-hidden="true" />
                  )}
                </div>

                <h2 className="mt-5 text-xl font-medium text-[#17231B]">
                  {isPreparing ? 'Preparing your image...' : 'Upload a Plant Photograph'}
                </h2>

                <p className="mt-2 max-w-md text-sm leading-relaxed text-[#526458]">
                  Drag and drop an image here, browse from your device, or capture a new photo directly.
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#23533D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Select Image</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPreparing}
                    onClick={handleUseCameraClick}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#CFDCD1] bg-white px-5 py-2.5 text-sm font-medium text-[#17231B] transition-colors hover:bg-[#F3F7F4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                    <span>Use Camera</span>
                  </button>
                </div>

                <p className="mt-5 text-xs text-[#64776A]">
                  Supports JPG, JPEG, PNG, and WEBP <span aria-hidden="true">·</span> Max 20 MB
                </p>
              </div>
            </section>
          )}
        </div>

        {/* Helpful Photo Guidelines */}
        <section
          id="photo-tips"
          aria-labelledby="tips-heading"
          className="mt-14 border-t border-[#E6ECE7] pt-10"
        >
          <h2 id="tips-heading" className="text-lg font-medium text-[#17231B]">
            Tips for Clearer Results
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <p className="text-sm font-medium text-[#17231B]">01. Focus on One Plant</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#526458]">
                Frame a single species at the center of the image so surrounding foliage does not cause ambiguity.
              </p>
            </div>
            <div>
              <p className="text-sm font-medium text-[#17231B]">02. Use Natural Light</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#526458]">
                Even daylight brings out leaf veining, edge serrations, and true petal color without harsh shadows.
              </p>
            </div>
            <div>
              <p className="text-sm font-medium text-[#17231B]">03. Show Key Features</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#526458]">
                Include whole leaves, stems, or blossoms in sharp focus rather than distant canopy views.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[#E6ECE7] bg-white py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 text-xs text-[#5E7064] sm:flex-row sm:px-6 lg:px-8">
          <span>Plant Identifier AI</span>
          <span>Botanical identification powered by AI vision</span>
        </div>
      </footer>

      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handleCameraCapture}
        onFallbackToDeviceCapture={() => deviceCaptureInputRef.current?.click()}
      />
    </div>
  );
}
