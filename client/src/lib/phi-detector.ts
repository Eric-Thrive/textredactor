import { DetectedItem, PHICategory, FERPACategory, DetectionSettings } from '@/types/document';

export class PHIDetector {
  private patterns: Map<PHICategory | FERPACategory, RegExp[]> = new Map();
  
  // Whitelist for assessment terminology and common false positives
  private assessmentTerms = new Set([
    'WISC', 'WIAT', 'BRIEF', 'BASC', 'CONNERS', 'CBCL', 'TRF', 'YSR', 'ASRS',
    'GORT', 'TOWRE', 'WJ', 'KTEA', 'DIBELS', 'RAN', 'RAS', 'CTOPP', 'NEPSY',
    'Test', 'Scale', 'Assessment', 'Inventory', 'Battery', 'Evaluation', 'Index',
    'Composite', 'Standard', 'Percentile', 'Score', 'Subtest', 'Form', 'Edition'
  ]);

  constructor() {
    this.initializePatterns();
  }

  private initializePatterns() {
    // HIPAA PHI Patterns - Comprehensive name detection (fixed for all contexts)
    this.patterns.set('names', [
      /\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g, // First Last name pattern
      /\b(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+[A-Z][a-z]+/g, // Title + name
      
      // FIXED: Possessive forms (catch ALL possessive cases)
      /\b[A-Z][a-z]{2,}(?='s\b)/g, // "Charlotte's eligibility", "Charlotte's educational", etc.
      
      // EXPANDED: Common verbs and actions (comprehensive coverage)
      /\b[A-Z][a-z]{2,}(?=\s+(?:was|were|is|are|has|have|had|will|would|could|should|may|might|can|does|did|goes|went|came|said|told|asked|reported|showed|demonstrated|displayed|presented|reflected|struggled|shared|expressed|noted|enjoys|lives|works|studies|attends|completed|received|participated|required|demonstrated|possesses)\b)/g,
      
      // Punctuation and descriptive contexts
      /\b[A-Z][a-z]{2,}(?=,\s+age\s+\d+)/g, // "Charlotte, age 7"
      /\b[A-Z][a-z]{2,}(?=,\s+(?:who|whom|a|an|the|which)\b)/g, // "James, who lives"
      /\b[A-Z][a-z]{2,}(?=\.\s*[A-Z])/g, // "Charlotte. She went"
      /\b[A-Z][a-z]{2,}(?=,\s*[a-z])/g, // "Charlotte, referred"
      /\b[A-Z][a-z]{2,}(?=\s+and\s+[A-Z][a-z]+)/g, // "Charlotte and James"
      
      // NEW: Broader contextual patterns
      /\b[A-Z][a-z]{2,}(?=\s+(?:also|often|sometimes|usually|typically|likely|currently|recently|previously)\b)/g, // Adverb contexts
      /\b[A-Z][a-z]{2,}(?=\s+(?:during|throughout|within|beyond|despite|through|with|without)\b)/g, // Preposition contexts
      /\b[A-Z][a-z]{2,}(?=\s+(?:took|takes|taking|given|gives|giving)\b)/g, // Assessment contexts
    ]);

    this.patterns.set('ssn', [
      /\b\d{3}-\d{2}-\d{4}\b/g, // XXX-XX-XXXX
      /\b\d{3}\s\d{2}\s\d{4}\b/g, // XXX XX XXXX
      /\b\d{9}\b/g, // XXXXXXXXX
    ]);

    this.patterns.set('phone', [
      /\(\d{3}\)\s?\d{3}-\d{4}/g, // (XXX) XXX-XXXX
      /\d{3}-\d{3}-\d{4}/g, // XXX-XXX-XXXX
      /\d{3}\.\d{3}\.\d{4}/g, // XXX.XXX.XXXX
      /\d{10}/g, // XXXXXXXXXX
    ]);

    this.patterns.set('email', [
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    ]);

    this.patterns.set('dates', [
      /\b\d{1,2}\/\d{1,2}\/\d{4}\b/g, // MM/DD/YYYY
      /\b\d{1,2}-\d{1,2}-\d{4}\b/g, // MM-DD-YYYY
      /\b\d{4}-\d{1,2}-\d{1,2}\b/g, // YYYY-MM-DD
      /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b/gi,
    ]);

    this.patterns.set('addresses', [
      /\b\d+\s+[A-Za-z\s]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Place|Pl)\b/gi,
      /\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/g, // State ZIP
    ]);

    this.patterns.set('medical', [
      /\b(?:MR|Medical Record|Patient ID|Chart)[\s#:-]*\d+/gi,
      /\b[A-Z]{2,3}-\d{4,8}\b/g, // Medical record patterns
    ]);

    // FERPA PII Patterns
    this.patterns.set('student-id', [
      /\b(?:Student ID|SID|Student Number)[\s#:-]*\d+/gi,
      /\bSTU-\d{4,8}\b/g,
      /\b\d{7,9}\b/g, // Common student ID length
    ]);

    this.patterns.set('institutions', [
      /\b(?:University|College|School|Institute)\s+of\s+[A-Za-z\s]+/gi,
      /\b[A-Za-z\s]+\s+(?:University|College|School|Institute)\b/gi,
      /\b[A-Z]+\s+(?:University|College|School)\b/gi,
    ]);

    this.patterns.set('grades', [
      /\b(?:Grade|Score|GPA)[\s:]*\d+(?:\.\d+)?(?:%|\/\d+)?\b/gi,
      /\b[A-F][+-]?\b/g, // Letter grades
      /\b\d+(?:\.\d+)?\/\d+\b/g, // Fraction scores
    ]);

    this.patterns.set('parent-info', [
      /\b(?:Parent|Guardian|Mother|Father|Emergency Contact)[\s:]+[A-Za-z\s]+/gi,
    ]);
  }

  // Check if a potential name is actually an assessment term
  private isAssessmentTerm(text: string): boolean {
    const upperText = text.toUpperCase();
    return this.assessmentTerms.has(upperText) || 
           Array.from(this.assessmentTerms).some(term => upperText.includes(term));
  }

  public detectPHI(text: string, settings: DetectionSettings): DetectedItem[] {
    const detectedItems: DetectedItem[] = [];
    const allCategories = new Set([...Array.from(settings.hipaaCategories), ...Array.from(settings.ferpaCategories)]);

    for (const category of Array.from(allCategories)) {
      const patterns = this.patterns.get(category);
      if (!patterns) continue;

      for (const pattern of patterns) {
        let match;
        const regex = new RegExp(pattern);
        while ((match = regex.exec(text)) !== null) {
          // Avoid infinite loops with global patterns
          if (match.index === regex.lastIndex) {
            regex.lastIndex++;
          }

          const matchedText = match[0];
          
          // Skip assessment terms for name category
          if (category === 'names' && this.isAssessmentTerm(matchedText)) {
            continue;
          }

          detectedItems.push({
            type: category,
            text: matchedText,
            startIndex: match.index,
            endIndex: match.index + matchedText.length,
            confidence: this.calculateConfidence(category, matchedText),
          });
        }
      }
    }

    // Sort by start index and remove overlaps
    return this.removeOverlaps(detectedItems.sort((a, b) => a.startIndex - b.startIndex));
  }

  private calculateConfidence(category: PHICategory | FERPACategory, text: string): number {
    // Simple confidence scoring based on pattern specificity
    switch (category) {
      case 'ssn':
        return text.includes('-') ? 0.95 : 0.8;
      case 'email':
        return 0.9;
      case 'phone':
        return text.includes('(') || text.includes('-') ? 0.9 : 0.7;
      case 'dates':
        return 0.8;
      case 'medical':
        return text.toLowerCase().includes('medical') ? 0.9 : 0.7;
      case 'student-id':
        return text.toLowerCase().includes('student') ? 0.9 : 0.7;
      default:
        return 0.7;
    }
  }

  private removeOverlaps(items: DetectedItem[]): DetectedItem[] {
    const result: DetectedItem[] = [];
    
    for (const item of items) {
      const hasOverlap = result.some(existing => 
        (item.startIndex >= existing.startIndex && item.startIndex < existing.endIndex) ||
        (item.endIndex > existing.startIndex && item.endIndex <= existing.endIndex)
      );
      
      if (!hasOverlap) {
        result.push(item);
      }
    }
    
    return result;
  }

  public redactText(text: string, detectedItems: DetectedItem[]): string {
    let redactedText = text;
    
    // Sort by end index in descending order to maintain correct indices
    const sortedItems = [...detectedItems].sort((a, b) => b.startIndex - a.startIndex);
    
    for (const item of sortedItems) {
      redactedText = 
        redactedText.substring(0, item.startIndex) +
        '[REDACTED]' +
        redactedText.substring(item.endIndex);
    }
    
    return redactedText;
  }
}
