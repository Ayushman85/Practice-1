import { AlertTriangle, CheckCircle2, HelpCircle, RotateCcw } from 'lucide-react';
import type { PlantIdentificationResult } from '../types/plant';
import { formatBytes, type PreparedImage } from '../utils/image';

interface ResultCardProps {
  image: PreparedImage;
  result: PlantIdentificationResult;
  onReset: () => void;
}

export function ResultCard({ image, result, onReset }: ResultCardProps) {
  const isNotPlant = result.status === 'not_a_plant';
  const isUncertain = result.status === 'uncertain';
  const hasUncertaintyNote = result.uncertaintyNote.length > 0 || isUncertain;

  const confidenceColor =
    result.confidenceLevel === 'High'
      ? 'bg-[#2D6A4F]'
      : result.confidenceLevel === 'Moderate'
        ? 'bg-[#B7791F]'
        : result.confidenceLevel === 'Low'
          ? 'bg-[#C05621]'
          : 'bg-[#94A399]';

  const confidenceTextTone =
    result.confidenceLevel === 'High'
      ? 'text-[#23533D]'
      : result.confidenceLevel === 'Moderate'
        ? 'text-[#8A5A10]'
        : result.confidenceLevel === 'Low'
          ? 'text-[#9C4221]'
          : 'text-[#526458]';

  return (
    <section
      aria-label="Plant Identification Results"
      className="rounded-2xl border border-[#E2EAE3] bg-white p-6 shadow-[0_2px_12px_rgba(23,35,27,0.04)] sm:p-8"
    >
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[260px_1fr] md:items-start">
        {/* Specimen Photo Column */}
        <div>
          <div className="overflow-hidden rounded-xl border border-[#E6ECE7] bg-[#F4F7F4]">
            <img
              src={image.dataUrl}
              alt={result.commonName ? `Uploaded photo of ${result.commonName}` : 'Uploaded plant photograph'}
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full object-contain md:aspect-square"
            />
          </div>
          <p className="mt-2.5 truncate text-xs text-[#5E7064]">
            {image.fileName} <span aria-hidden="true">·</span>{' '}
            <span className="font-mono-tabular">{formatBytes(image.originalSizeBytes)}</span>
          </p>
        </div>

        {/* Identification Details Column */}
        <div className="min-w-0">
          {isNotPlant ? (
            <div>
              <div className="flex items-start gap-3">
                <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#526458]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                    Identification Notice
                  </p>
                  <h2 className="mt-1 text-2xl font-medium text-[#17231B] sm:text-3xl">
                    No Recognizable Plant Detected
                  </h2>
                </div>
              </div>

              <div className="mt-6 border-t border-[#EBF0EC] pt-5">
                <h3 className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                  Observation
                </h3>
                <p className="mt-2 max-w-[65ch] text-[15px] leading-relaxed text-[#2A392F]">
                  {result.description}
                </p>
              </div>

              <div className="mt-5 border-t border-[#EBF0EC] pt-5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#526458]">Confidence</span>
                  <span className="font-mono-tabular font-medium text-[#526458]">
                    None · 0%
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EBF0EC]">
                  <div className="h-full w-0 rounded-full bg-[#94A399]" />
                </div>
              </div>
            </div>
          ) : (
            <div>
              {hasUncertaintyNote && (
                <div
                  role="status"
                  className="mb-6 flex items-start gap-3 rounded-xl border border-[#F2DFB3] bg-[#FEF9EC] p-4 text-sm text-[#784F0A]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" aria-hidden="true" />
                  <p className="leading-relaxed">
                    {result.uncertaintyNote ||
                      'This photograph is somewhat unclear or shows multiple plants. For the most reliable match, try a closer shot focused on a single leaf or flower.'}
                  </p>
                </div>
              )}

              {/* 1. Common Name & 2. Scientific Name */}
              <div>
                <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-[#2D6A4F] uppercase">
                  {!isUncertain && (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isUncertain ? 'Uncertain Match' : 'Identified Plant'}
                  </span>
                </div>

                <dl className="mt-3 space-y-5">
                  <div>
                    <dt className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                      Common Name
                    </dt>
                    <dd className="font-display mt-1 text-2xl font-medium text-[#17231B] sm:text-3xl">
                      {result.commonName || 'Unconfirmed Plant Species'}
                    </dd>
                  </div>

                  <div className="border-t border-[#EBF0EC] pt-4">
                    <dt className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                      Scientific Name
                    </dt>
                    <dd className="mt-1 text-base italic text-[#2A392F] sm:text-lg">
                      {result.scientificName || 'Not conclusively determined'}
                    </dd>
                  </div>

                  {/* 3. Other Names */}
                  <div className="border-t border-[#EBF0EC] pt-4">
                    <dt className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                      Other Names
                    </dt>
                    <dd className="mt-1.5 text-[15px] leading-relaxed text-[#2A392F]">
                      {result.otherNames.length > 0
                        ? result.otherNames.join(', ')
                        : 'No widely used alternative names recorded'}
                    </dd>
                  </div>

                  {/* 4. Plant Description */}
                  <div className="border-t border-[#EBF0EC] pt-4">
                    <dt className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                      Plant Description
                    </dt>
                    <dd className="mt-1.5 max-w-[65ch] text-[15px] leading-relaxed text-[#2A392F]">
                      {result.description}
                    </dd>
                  </div>

                  {/* 5. Confidence */}
                  <div className="border-t border-[#EBF0EC] pt-4">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-xs font-medium tracking-wide text-[#526458] uppercase">
                        Confidence
                      </dt>
                      <dd className={`text-sm font-medium ${confidenceTextTone}`}>
                        {result.confidenceLevel} confidence{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono-tabular">{result.confidenceScore}%</span>
                      </dd>
                    </div>
                    <div
                      className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EBF0EC]"
                      role="progressbar"
                      aria-valuenow={result.confidenceScore}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Identification confidence ${result.confidenceScore} percent`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${confidenceColor}`}
                        style={{ width: `${result.confidenceScore}%` }}
                      />
                    </div>
                  </div>
                </dl>
              </div>
            </div>
          )}

          <div className="mt-8 border-t border-[#EBF0EC] pt-6">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#23533D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D6A4F] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Identify Another Plant</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
