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
  // Traditional category-based detection
  hipaaCategories: Set<PHICategory>;
  ferpaCategories: Set<FERPACategory>;
  
  // Questionnaire-based exact term matching
  customNames: string[];           // Auto-generated from first/last combinations
  firstNames: string[];            // Individual first names
  lastNames: string[];             // Individual last names  
  customTerms: string[];           // Custom terms/phrases to redact
  schoolNames: string[];           // School/institution names
  teacherNames: string[];          // Teacher/staff names
  
  // Advanced configuration
  preserveAssessments: boolean;    // Preserve all assessment test terminology
  customWhitelist: string[];       // Additional terms to preserve
  caseSensitive: boolean;          // Case-sensitive matching option
  
  // Questionnaire completion status
  questionnaireCompleted: boolean;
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

// Enhanced table structure types for improved preservation
export interface TextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL?: boolean;
}

export interface TableCell {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  row: number;
  column: number;
  originalIndex: number;
}

export interface TableStructure {
  cells: TableCell[];
  rows: number;
  columns: number;
  bounds: { x: number; y: number; width: number; height: number };
  confidence: number;
}

export interface ProcessedDocumentWithTables extends ProcessedDocument {
  tables: TableStructure[];
  originalTextWithTables: string;
  redactedTextWithTables: string;
}
