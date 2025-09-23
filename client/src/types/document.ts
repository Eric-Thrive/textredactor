export interface ProcessedDocument {
  fileName: string;
  fileSize: number;
  fileType: string;
  originalText: string;
  redactedText: string;
  detectedItems: DetectedItem[];
}

export interface DetectedItem {
  type: PHICategory | FERPACategory;
  text: string;
  startIndex: number;
  endIndex: number;
  confidence: number;
}

export type PHICategory = 
  | 'names'
  | 'addresses' 
  | 'dates'
  | 'phone'
  | 'email'
  | 'ssn'
  | 'medical'
  | 'account'
  | 'license'
  | 'device'
  | 'web'
  | 'ip'
  | 'biometric'
  | 'photo'
  | 'other';

export type FERPACategory =
  | 'student-id'
  | 'institutions'
  | 'grades'
  | 'parent-info';

export interface DetectionSettings {
  hipaaCategories: Set<PHICategory>;
  ferpaCategories: Set<FERPACategory>;
}

export interface DetectionSummary {
  category: string;
  count: number;
}

export interface ProcessingStatus {
  isProcessing: boolean;
  step: string;
  progress: number;
}
