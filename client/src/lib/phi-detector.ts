import { DetectedItem, PHICategory, FERPACategory, DetectionSettings, TableStructure } from '@/types/document';

export class PHIDetector {
  private patterns: Map<PHICategory | FERPACategory, RegExp[]> = new Map();
  
  // Whitelist for assessment terminology and common false positives
  private assessmentTerms = new Set([
    // Abbreviations (existing)
    'WISC', 'WIAT', 'BRIEF', 'BASC', 'CONNERS', 'CBCL', 'TRF', 'YSR', 'ASRS',
    'GORT', 'TOWRE', 'WJ', 'KTEA', 'DIBELS', 'RAN', 'RAS', 'CTOPP', 'NEPSY',
    
    // Full test names - Wechsler Intelligence Series
    'WECHSLER INTELLIGENCE SCALE FOR CHILDREN',
    'WECHSLER INTELLIGENCE SCALE FOR CHILDREN - FIFTH EDITION',
    'WECHSLER INTELLIGENCE SCALE FOR CHILDREN FIFTH EDITION',
    'WECHSLER INDIVIDUAL ACHIEVEMENT TEST',
    'WECHSLER INDIVIDUAL ACHIEVEMENT TEST - FOURTH EDITION',
    'WECHSLER INDIVIDUAL ACHIEVEMENT TEST FOURTH EDITION',
    'WECHSLER ADULT INTELLIGENCE SCALE',
    'WECHSLER MEMORY SCALE',
    'WECHSLER PRESCHOOL AND PRIMARY SCALE OF INTELLIGENCE',
    
    // Behavior Rating and Executive Function
    'BEHAVIOR RATING INVENTORY OF EXECUTIVE FUNCTION',
    'BEHAVIOR ASSESSMENT SYSTEM FOR CHILDREN',
    'BEHAVIOR ASSESSMENT SYSTEM FOR CHILDREN - THIRD EDITION',
    'CHILD BEHAVIOR CHECKLIST',
    'TEACHER REPORT FORM',
    'YOUTH SELF REPORT',
    'CONNERS RATING SCALES',
    'CONNERS COMPREHENSIVE BEHAVIOR RATING SCALES',
    'CONNERS ADULT ADHD RATING SCALES',
    
    // Academic Achievement Tests
    'KAUFMAN TEST OF EDUCATIONAL ACHIEVEMENT',
    'WOODCOCK-JOHNSON TESTS OF ACHIEVEMENT',
    'WOODCOCK-JOHNSON TESTS OF COGNITIVE ABILITIES',
    'WIDE RANGE ACHIEVEMENT TEST',
    'PEABODY INDIVIDUAL ACHIEVEMENT TEST',
    'DYNAMIC INDICATORS OF BASIC EARLY LITERACY SKILLS',
    'TEST OF WORD READING EFFICIENCY',
    'GRAY ORAL READING TESTS',
    'COMPREHENSIVE TEST OF PHONOLOGICAL PROCESSING',
    
    // Neuropsychological and Developmental
    'NEPSY DEVELOPMENTAL NEUROPSYCHOLOGICAL ASSESSMENT',
    'DIFFERENTIAL ABILITY SCALES',
    'STANFORD-BINET INTELLIGENCE SCALES',
    'KAUFMAN ASSESSMENT BATTERY FOR CHILDREN',
    'REYNOLDS INTELLECTUAL ASSESSMENT SCALES',
    'COGNITIVE ASSESSMENT SYSTEM',
    'UNIVERSAL NONVERBAL INTELLIGENCE TEST',
    
    // Autism and Social Skills
    'AUTISM DIAGNOSTIC OBSERVATION SCHEDULE',
    'CHILDHOOD AUTISM RATING SCALE',
    'GILLIAM AUTISM RATING SCALE',
    'SOCIAL SKILLS IMPROVEMENT SYSTEM',
    'VINELAND ADAPTIVE BEHAVIOR SCALES',
    'ADAPTIVE BEHAVIOR ASSESSMENT SYSTEM',
    
    // Speech and Language
    'CLINICAL EVALUATION OF LANGUAGE FUNDAMENTALS',
    'PEABODY PICTURE VOCABULARY TEST',
    'EXPRESSIVE VOCABULARY TEST',
    'TEST OF LANGUAGE DEVELOPMENT',
    'COMPREHENSIVE ASSESSMENT OF SPOKEN LANGUAGE',
    'ORAL AND WRITTEN LANGUAGE SCALES',
    
    // Motor and Sensory
    'BEERY-BUKTENICA DEVELOPMENTAL TEST OF VISUAL-MOTOR INTEGRATION',
    'BRUININKS-OSERETSKY TEST OF MOTOR PROFICIENCY',
    'SENSORY PROCESSING MEASURE',
    'SENSORY PROFILE',
    
    // Emotional and Personality
    'BECK DEPRESSION INVENTORY',
    'BECK ANXIETY INVENTORY',
    'PERSONALITY ASSESSMENT INVENTORY',
    'MINNESOTA MULTIPHASIC PERSONALITY INVENTORY',
    'CHILDREN\'S DEPRESSION INVENTORY',
    'REVISED CHILDREN\'S ANXIETY AND DEPRESSION SCALE',
    
    // Generic assessment terms
    'Test', 'Scale', 'Assessment', 'Inventory', 'Battery', 'Evaluation', 'Index',
    'Composite', 'Standard', 'Percentile', 'Score', 'Subtest', 'Form', 'Edition',
    'Protocol', 'Administration', 'Screening', 'Instrument', 'Measure', 'Profile'
  ]);

  constructor() {
    this.initializePatterns();
  }

  private initializePatterns() {
    // HIPAA PHI Patterns - Comprehensive name detection (fixed for all contexts)
    this.patterns.set('names', [
      /\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g, // First Last name pattern
      /\b(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+[A-Z][a-z]+/g, // Title + name
      
      // FIXED: Possessive forms (catch ALL possessive cases) - exclude common words
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?='s\b)/g, // "Charlotte's eligibility", "Charlotte's educational", etc. - but exclude common sentence starters
      
      // EXPANDED: Common verbs and actions (comprehensive coverage)
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?=\s+(?:was|were|is|are|has|have|had|will|would|could|should|may|might|can|does|did|goes|went|came|said|told|asked|reported|showed|demonstrated|displayed|presented|reflected|struggled|shared|expressed|noted|enjoys|lives|works|studies|attends|completed|received|participated|required|demonstrated|possesses)\b)/g,
      
      // Punctuation and descriptive contexts - with exclusions
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?=,\s+age\s+\d+)/g, // "Charlotte, age 7"
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?=,\s+(?:who|whom|a|an|the|which)\b)/g, // "James, who lives"
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?=\.\s*[A-Z])/g, // "Charlotte. She went"
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?=,\s*[a-z])/g, // "Charlotte, referred"
      /\b(?!(?:Additionally|However|Furthermore|Moreover|Therefore|Meanwhile|Subsequently|Nevertheless|Consequently|Accordingly|Specifically|Generally|Initially|Finally|Particularly|Unfortunately|Fortunately|Especially|Importantly|Significantly|Currently|Previously|Recently|Typically|Usually|Normally|Actually|Basically|Essentially|Ultimately|Certainly|Obviously|Clearly|Simply|Merely|Exactly|Precisely|Definitely|Absolutely|Completely|Totally|Entirely|Perfectly|Directly|Immediately|Instantly|Constantly|Continuously|Gradually|Eventually|Suddenly|Quickly|Slowly|Carefully|Properly|Successfully|Effectively|Efficiently|Naturally|Originally|Historically|Traditionally|Technically|Specifically|Practically|Theoretically|Generally|Personally|Professionally|Academically|Medically|Educationally|Socially|Emotionally|Physically|Mentally|Culturally|Politically|Economically|Environmentally|Internationally|Nationally|Locally|Regionally|Globally|Universally|Individually|Collectively|Privately|Publicly|Formally|Informally|Officially|Unofficially|Legally|Illegally|Morally|Ethically|Logically|Reasonably|Fairly|Unfairly|Equally|Unequally|Similarly|Differently|Comparatively|Relatively|Absolutely|Approximately|Exactly|Roughly|Nearly|Almost|Quite|Rather|Very|Extremely|Incredibly|Remarkably|Surprisingly|Interestingly|Fortunately|Unfortunately|Apparently|Obviously|Certainly|Possibly|Probably|Definitely|Undoubtedly|Arguably|Presumably|Allegedly|Reportedly|Supposedly|Seemingly|Admittedly|Frankly|Honestly|Truly|Really|Actually|Indeed|Nonetheless|Nevertheless|Nonetheless)\b)[A-Z][a-z]{2,}(?=\s+and\s+[A-Z][a-z]+)/g, // "Charlotte and James"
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

  // Check if a potential detection should be preserved (whitelisted)
  private isWhitelistedTerm(text: string, settings: DetectionSettings): boolean {
    const upperText = text.toUpperCase();
    
    // Check built-in assessment terms if preservation is enabled
    if (settings.preserveAssessments) {
      // Check exact match first
      if (this.assessmentTerms.has(upperText)) {
        return true;
      }
      
      // Check if the detected text is part of a larger assessment term
      // This fixes partial matches like "Wechsler Intelligence" being part of "Wechsler Intelligence Scale for Children"
      if (Array.from(this.assessmentTerms).some(term => term.includes(upperText))) {
        return true;
      }
    }
    
    // Check custom whitelist
    if (settings.customWhitelist.length > 0) {
      const compareText = settings.caseSensitive ? text : upperText;
      return settings.customWhitelist.some(term => {
        const compareTerm = settings.caseSensitive ? term : term.toUpperCase();
        return compareText.includes(compareTerm);
      });
    }
    
    return false;
  }

  // Exact term matching for questionnaire-specified terms
  private detectExactTerms(text: string, terms: string[], category: PHICategory | FERPACategory, settings: DetectionSettings): DetectedItem[] {
    const detectedItems: DetectedItem[] = [];
    
    for (const term of terms) {
      if (!term.trim()) continue;
      
      // Generate possessive variants for the term
      const variants = this.generatePossessiveVariants(term);
      
      for (const variant of variants) {
        const searchText = settings.caseSensitive ? text : text.toLowerCase();
        const searchTerm = settings.caseSensitive ? variant : variant.toLowerCase();
        
        let startIndex = 0;
        while (true) {
          const index = searchText.indexOf(searchTerm, startIndex);
          if (index === -1) break;
          
          // Get the actual matched text from original text
          const actualMatch = text.substring(index, index + searchTerm.length);
          
          // Skip if whitelisted
          if (this.isWhitelistedTerm(actualMatch, settings)) {
            startIndex = index + 1;
            continue;
          }
          
          // Check for word boundaries to avoid partial matches
          const beforeChar = index > 0 ? text[index - 1] : ' ';
          const afterChar = index + searchTerm.length < text.length ? text[index + searchTerm.length] : ' ';
          
          // For possessive forms, be more lenient with word boundaries
          const isPossessive = searchTerm.includes("'");
          const isWordBoundary = /\W/.test(beforeChar) && (/\W/.test(afterChar) || isPossessive);
          
          if (isWordBoundary || searchTerm.length > 3) { // Allow non-word-boundary for longer terms
            // Check for duplicates before adding
            const isDuplicate = detectedItems.some(item => 
              item.startIndex <= index && item.endIndex >= index + actualMatch.length
            );
            
            if (!isDuplicate) {
              detectedItems.push({
                type: category,
                text: actualMatch,
                startIndex: index,
                endIndex: index + actualMatch.length,
                confidence: 0.95, // High confidence for exact matches
              });
            }
          }
          
          startIndex = index + 1;
        }
      }
    }
    
    return detectedItems;
  }

  // Generate possessive variants for exact term matching with regex patterns
  private generatePossessiveVariants(term: string): string[] {
    const variants = [term]; // Include original term
    
    // Use a comprehensive approach - check for possessive patterns using regex
    // This will be handled in detectExactTerms with pattern matching
    return variants;
  }
  
  // Enhanced exact term detection with possessive pattern matching
  private detectExactTermsWithPossessives(text: string, terms: string[], category: PHICategory | FERPACategory, settings: DetectionSettings): DetectedItem[] {
    const detectedItems: DetectedItem[] = [];
    
    for (const term of terms) {
      if (!term.trim()) continue;
      
      // Create a regex pattern that matches the term with optional possessive suffixes
      // This handles all types of apostrophes: straight, curly left, curly right
      const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const possessivePattern = new RegExp(
        `\\b${escapedTerm}(?:['']s?)?\\b`,
        settings.caseSensitive ? 'g' : 'gi'
      );
      
      
      let match: RegExpExecArray | null;
      while ((match = possessivePattern.exec(text)) !== null) {
        // Avoid infinite loops with global patterns
        if (match.index === possessivePattern.lastIndex) {
          possessivePattern.lastIndex++;
        }
        
        const matchedText = match[0];
        
        // Skip if whitelisted
        if (this.isWhitelistedTerm(matchedText, settings)) {
          continue;
        }
        
        // Check for duplicates before adding
        const isDuplicate = detectedItems.some(item => 
          item.startIndex <= match!.index && item.endIndex >= match!.index + matchedText.length
        );
        
        if (!isDuplicate) {
          detectedItems.push({
            type: category,
            text: matchedText,
            startIndex: match.index,
            endIndex: match.index + matchedText.length,
            confidence: 0.95, // High confidence for exact matches
          });
        }
      }
    }
    
    return detectedItems;
  }

  // Enhanced detectPHI with questionnaire-based detection
  public detectPHI(text: string, settings: DetectionSettings): DetectedItem[] {
    const detectedItems: DetectedItem[] = [];
    
    // 1. EXACT TERM MATCHING (Highest Priority)
    if (settings.questionnaireCompleted) {
      // Custom names with possessive handling
      detectedItems.push(...this.detectExactTermsWithPossessives(text, settings.customNames, 'names', settings));
      
      // Teacher names with possessive handling
      detectedItems.push(...this.detectExactTermsWithPossessives(text, settings.teacherNames, 'names', settings));
      
      // School names with possessive handling
      detectedItems.push(...this.detectExactTermsWithPossessives(text, settings.schoolNames, 'institutions', settings));
      
      // Custom terms with possessive handling
      detectedItems.push(...this.detectExactTermsWithPossessives(text, settings.customTerms, 'other', settings));
    }
    
    // 2. PATTERN-BASED DETECTION (Traditional approach)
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
          
          // Skip if whitelisted
          if (this.isWhitelistedTerm(matchedText, settings)) {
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

    // 3. SORT, DEDUPLICATE AND REMOVE OVERLAPS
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
      // Check for overlaps with existing items
      const overlapping = result.filter(existing => 
        (item.startIndex >= existing.startIndex && item.startIndex < existing.endIndex) ||
        (item.endIndex > existing.startIndex && item.endIndex <= existing.endIndex) ||
        (existing.startIndex >= item.startIndex && existing.startIndex < item.endIndex) ||
        (existing.endIndex > item.startIndex && existing.endIndex <= item.endIndex)
      );
      
      if (overlapping.length === 0) {
        // No overlap - add the item
        result.push(item);
      } else {
        // There's an overlap - keep the longer match (prefer possessives)
        const currentLength = item.endIndex - item.startIndex;
        const shouldReplace = overlapping.every(existing => {
          const existingLength = existing.endIndex - existing.startIndex;
          return currentLength > existingLength; // Current item is longer
        });
        
        if (shouldReplace) {
          // Remove all overlapping shorter items and add the current longer item
          overlapping.forEach(existing => {
            const index = result.indexOf(existing);
            if (index > -1) result.splice(index, 1);
          });
          result.push(item);
        }
        // If current item is shorter or equal, it gets discarded (do nothing)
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

  // Structure-aware redaction that preserves table formatting
  public redactTextWithTables(text: string, detectedItems: DetectedItem[], tables: TableStructure[]): string {
    if (tables.length === 0) {
      // No tables detected, use standard redaction
      return this.redactText(text, detectedItems);
    }

    let redactedText = text;
    
    // Sort by end index in descending order to maintain correct indices
    const sortedItems = [...detectedItems].sort((a, b) => b.startIndex - a.startIndex);
    
    for (const item of sortedItems) {
      // Check if this item is within a table
      const containingTable = this.findContainingTable(item, tables, text);
      
      if (containingTable) {
        // Use structure-aware redaction for table content
        const redactedContent = this.redactTableCell(
          text.substring(item.startIndex, item.endIndex),
          item.endIndex - item.startIndex
        );
        
        redactedText = 
          redactedText.substring(0, item.startIndex) +
          redactedContent +
          redactedText.substring(item.endIndex);
      } else {
        // Use standard redaction for non-table content
        redactedText = 
          redactedText.substring(0, item.startIndex) +
          '[REDACTED]' +
          redactedText.substring(item.endIndex);
      }
    }
    
    return redactedText;
  }

  // Find which table (if any) contains the detected item
  private findContainingTable(item: DetectedItem, tables: TableStructure[], text: string): TableStructure | null {
    // Convert text position to approximate coordinate position for comparison
    // This is a simplified approach - in practice, we'd need more sophisticated mapping
    for (const table of tables) {
      // Check if any table cell contains text that includes the detected item
      for (const cell of table.cells) {
        const cellTextStart = this.approximateTextPosition(cell, text);
        const cellTextEnd = cellTextStart + cell.text.length;
        
        if (item.startIndex >= cellTextStart && item.endIndex <= cellTextEnd) {
          return table;
        }
      }
    }
    
    return null;
  }

  // Approximate text position for a table cell (simplified mapping)
  private approximateTextPosition(cell: any, text: string): number {
    // This is a simplified approach to map cell position to text position
    // In practice, you'd need a more sophisticated mapping based on the original text extraction
    return text.indexOf(cell.text);
  }

  // Generate appropriately sized redaction for table cells
  private redactTableCell(originalText: string, originalLength: number): string {
    // Preserve the approximate length to maintain table alignment
    // Use a pattern that indicates redaction but maintains spacing
    
    if (originalLength <= 3) {
      return '***';
    } else if (originalLength <= 6) {
      return '[***]';
    } else if (originalLength <= 12) {
      return '[REDACTED]';
    } else {
      // For longer content, create a redaction that approximates the original length
      const baseRedaction = '[REDACTED]';
      const paddingNeeded = Math.max(0, originalLength - baseRedaction.length);
      const padding = ' '.repeat(Math.min(paddingNeeded, 20)); // Cap padding to avoid excessive spacing
      return baseRedaction + padding;
    }
  }

  // Enhanced table-aware detection that considers table structure context
  public detectPHIWithTables(text: string, settings: DetectionSettings, tables: TableStructure[]): DetectedItem[] {
    // First, get all detected items using the standard method
    const detectedItems = this.detectPHI(text, settings);
    
    // Enhance detection by considering table context
    const enhancedItems: DetectedItem[] = [];
    
    for (const item of detectedItems) {
      const containingTable = this.findContainingTable(item, tables, text);
      
      if (containingTable) {
        // Adjust confidence based on table context
        // Table headers and certain positions might indicate specific types of data
        const adjustedItem = { ...item };
        
        // If this appears to be in a header row, increase confidence for certain types
        const cellPosition = this.findCellPosition(item, containingTable, text);
        if (cellPosition && cellPosition.row === 0) {
          // Less likely to redact headers unless they contain actual PHI
          if (item.type === 'names' && item.text.length < 15) {
            adjustedItem.confidence *= 0.8; // Reduce confidence for short names in headers
          }
        }
        
        enhancedItems.push(adjustedItem);
      } else {
        enhancedItems.push(item);
      }
    }
    
    return enhancedItems;
  }

  // Find the specific cell position for a detected item
  private findCellPosition(item: DetectedItem, table: TableStructure, text: string): { row: number; column: number } | null {
    for (const cell of table.cells) {
      const cellTextStart = this.approximateTextPosition(cell, text);
      const cellTextEnd = cellTextStart + cell.text.length;
      
      if (item.startIndex >= cellTextStart && item.endIndex <= cellTextEnd) {
        return { row: cell.row, column: cell.column };
      }
    }
    
    return null;
  }
}
