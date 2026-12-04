export type IdentificationStatus = 'identified' | 'uncertain' | 'not_a_plant';

export type ConfidenceLevel = 'High' | 'Moderate' | 'Low' | 'None';

export interface PlantIdentificationResult {
  status: IdentificationStatus;
  commonName: string;
  scientificName: string;
  otherNames: string[];
  description: string;
  confidenceLevel: ConfidenceLevel;
  confidenceScore: number;
  uncertaintyNote: string;
}

export interface IdentifyApiResponse {
  result: PlantIdentificationResult;
}

export interface IdentifyApiError {
  error: string;
  code?: string;
}
