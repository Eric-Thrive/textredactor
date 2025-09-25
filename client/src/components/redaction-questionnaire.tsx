import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Shield, GraduationCap, Users, School, AlertTriangle, CheckCircle } from 'lucide-react';
import { DetectionSettings, PHICategory, FERPACategory } from '@/types/document';

// Comprehensive special education assessment test whitelist
const ASSESSMENT_TESTS = [
  // Intelligence & Achievement Tests
  'WISC-V', 'WISC-IV', 'WIAT-4', 'WIAT-III', 'KTEA-3', 'DAS-II', 'Stanford-Binet', 'SB-5',
  'Woodcock-Johnson', 'WJ-IV', 'KABC-2', 'KABC-II', 'CAS-2', 'UNIT-2',
  
  // Reading Assessment Tests  
  'TOWRE-2', 'GORT-5', 'GORT-4', 'DIBELS', 'DIBELS-8', 'WJ-IV Reading', 'Gray-Silent',
  'WRMT-3', 'WDRB', 'Phonological Awareness', 'Rapid Naming',
  
  // Executive Function & Neuropsychological
  'BRIEF-2', 'BRIEF-P', 'NEPSY-II', 'CTOPP-2', 'D-KEFS', 'TEA-Ch', 'CVLT-C', 'CVLT-3',
  'Rey-O', 'ROCF', 'Wisconsin Card', 'WCST', 'Stroop', 'CPT-3', 'TOVA',
  
  // Behavioral & Emotional Assessment
  'BASC-3', 'BASC-2', 'Conners-4', 'Conners-3', 'CBCL', 'TRF', 'YSR', 'ASRS',
  'Achenbach', 'Vanderbilt', 'SNAP-IV', 'Brown EF/A', 'BRIEF-SR',
  
  // Language Assessment
  'CELF-5', 'CELF-4', 'PPVT-5', 'PPVT-4', 'EVT-3', 'TOLD-2', 'TOLD-I', 'PLS-5',
  'CASL-2', 'OWLS-II', 'TACL-4', 'ROWPVT', 'EOWPVT', 'TNL',
  
  // Adaptive Behavior
  'Vineland-3', 'Vineland-II', 'ABAS-3', 'ABAS-II', 'SIB-R', 'Scales of Independent',
  
  // Motor & Sensory
  'VMI-6', 'Beery VMI', 'MVPT-4', 'BOT-2', 'Bruininks-Oseretsky', 'PDMS-2', 'TVPS-4',
  
  // Autism & Social
  'ADOS-2', 'CARS-2', 'SCQ', 'SRS-2', 'GARS-3', 'M-CHAT', 'ASRS', 'Social Skills',
  
  // Memory & Processing
  'WRAML-2', 'WMS-IV', 'CMS', 'TOMAL-2', 'Processing Speed', 'Working Memory',
  
  // Common Abbreviations & Variations
  'Test', 'Scale', 'Assessment', 'Inventory', 'Battery', 'Evaluation', 'Index',
  'Composite', 'Standard', 'Percentile', 'Score', 'Subtest', 'Form', 'Edition'
];

interface RedactionQuestionnaireProps {
  onComplete: (settings: DetectionSettings) => void;
}

export function RedactionQuestionnaire({ onComplete }: RedactionQuestionnaireProps) {
  const [firstNames, setFirstNames] = useState('');
  const [lastNames, setLastNames] = useState('');
  const [schoolNames, setSchoolNames] = useState('');
  const [teacherNames, setTeacherNames] = useState('');
  const [customTerms, setCustomTerms] = useState('');
  const [customWhitelist, setCustomWhitelist] = useState('');
  const [preserveAssessments, setPreserveAssessments] = useState(true);
  const [caseSensitive, setCaseSensitive] = useState(false);
  
  // HIPAA Categories
  const [selectedHIPAA, setSelectedHIPAA] = useState<Set<PHICategory>>(
    new Set<PHICategory>(['names', 'addresses', 'dates', 'phone', 'email', 'ssn', 'medical'])
  );
  
  // FERPA Categories  
  const [selectedFERPA, setSelectedFERPA] = useState<Set<FERPACategory>>(
    new Set<FERPACategory>(['student-id', 'institutions', 'grades', 'parent-info'])
  );

  const handleHIPAAToggle = (category: PHICategory, checked: boolean) => {
    const newSet = new Set<PHICategory>(selectedHIPAA);
    if (checked) {
      newSet.add(category);
    } else {
      newSet.delete(category);
    }
    setSelectedHIPAA(newSet);
  };

  const handleFERPAToggle = (category: FERPACategory, checked: boolean) => {
    const newSet = new Set<FERPACategory>(selectedFERPA);
    if (checked) {
      newSet.add(category);
    } else {
      newSet.delete(category);
    }
    setSelectedFERPA(newSet);
  };

  const parseListInput = (input: string): string[] => {
    return input
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);
  };

  // Generate all name combinations from first and last names
  const generateNameCombinations = (firstNames: string[], lastNames: string[]): string[] => {
    const combinations: string[] = [];
    
    // Add individual first names
    combinations.push(...firstNames);
    
    // Add individual last names  
    combinations.push(...lastNames);
    
    // Add "First Last" combinations
    for (const first of firstNames) {
      for (const last of lastNames) {
        combinations.push(`${first} ${last}`);
        combinations.push(`${last}, ${first}`); // "Last, First" format
      }
    }
    
    return combinations;
  };

  const handleComplete = () => {
    const firstNamesList = parseListInput(firstNames);
    const lastNamesList = parseListInput(lastNames);
    
    const settings: DetectionSettings = {
      hipaaCategories: selectedHIPAA,
      ferpaCategories: selectedFERPA,
      firstNames: firstNamesList,
      lastNames: lastNamesList,
      customNames: generateNameCombinations(firstNamesList, lastNamesList),
      customTerms: parseListInput(customTerms),
      schoolNames: parseListInput(schoolNames),
      teacherNames: parseListInput(teacherNames),
      preserveAssessments,
      customWhitelist: preserveAssessments 
        ? [...ASSESSMENT_TESTS, ...parseListInput(customWhitelist)]
        : parseListInput(customWhitelist),
      caseSensitive,
      questionnaireCompleted: true,
    };
    
    onComplete(settings);
  };

  const hipaaCategories: { key: PHICategory; label: string; description: string }[] = [
    { key: 'names', label: 'Names', description: 'Personal names and identities' },
    { key: 'addresses', label: 'Addresses', description: 'Street addresses and locations' },
    { key: 'dates', label: 'Dates', description: 'Dates of birth, appointments, etc.' },
    { key: 'phone', label: 'Phone Numbers', description: 'Telephone and mobile numbers' },
    { key: 'email', label: 'Email Addresses', description: 'Electronic mail addresses' },
    { key: 'ssn', label: 'Social Security Numbers', description: 'SSN and tax identifiers' },
    { key: 'medical', label: 'Medical Records', description: 'Medical record numbers and IDs' },
    { key: 'account', label: 'Account Numbers', description: 'Bank and financial accounts' },
    { key: 'license', label: 'License Numbers', description: 'Driver\'s licenses and certifications' },
    { key: 'device', label: 'Device Identifiers', description: 'Device serial numbers and IDs' },
    { key: 'web', label: 'Web URLs', description: 'Website addresses and links' },
    { key: 'ip', label: 'IP Addresses', description: 'Internet protocol addresses' },
    { key: 'biometric', label: 'Biometric Data', description: 'Fingerprints and biometric IDs' },
    { key: 'photo', label: 'Photos', description: 'Photographs and images' },
    { key: 'other', label: 'Other Identifiers', description: 'Additional unique identifiers' },
  ];

  const ferpaCategories: { key: FERPACategory; label: string; description: string }[] = [
    { key: 'student-id', label: 'Student IDs', description: 'Student identification numbers' },
    { key: 'institutions', label: 'School Names', description: 'Educational institution names' },
    { key: 'grades', label: 'Grades & Scores', description: 'Academic grades and test scores' },
    { key: 'parent-info', label: 'Parent Information', description: 'Parent and guardian details' },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold">PHI/PII Redaction Configuration</h1>
        <p className="text-muted-foreground">
          Configure what information should be redacted to ensure HIPAA and FERPA compliance
        </p>
      </div>

      {/* Names & Personal Identifiers */}
      <Card data-testid="card-personal-identifiers">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Personal Identifiers
          </CardTitle>
          <CardDescription>
            Specify names and personal information that should be redacted
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="first-names">First Names (one per line)</Label>
              <Textarea
                id="first-names"
                data-testid="textarea-first-names"
                placeholder="Charlotte&#10;James&#10;Michael"
                value={firstNames}
                onChange={(e) => setFirstNames(e.target.value)}
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="last-names">Last Names (one per line)</Label>
              <Textarea
                id="last-names"
                data-testid="textarea-last-names"
                placeholder="McWhorter&#10;Johnson&#10;Smith"
                value={lastNames}
                onChange={(e) => setLastNames(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          
          <div className="text-sm text-gray-600 dark:text-gray-400">
            <p>💡 <strong>Auto-generated combinations:</strong> The system will automatically detect all combinations like "Charlotte", "McWhorter", "Charlotte McWhorter", "McWhorter, Charlotte", and their possessive forms.</p>
          </div>
          
          <div>
            <Label htmlFor="teacher-names">Teacher/Staff Names (one per line)</Label>
            <Textarea
              id="teacher-names"
              data-testid="textarea-teacher-names"
              placeholder="Ms. Johnson&#10;Mr. Davis&#10;Principal Smith"
              value={teacherNames}
              onChange={(e) => setTeacherNames(e.target.value)}
              className="mt-1"
            />
          </div>
          
          <div>
            <Label htmlFor="school-names">School/Institution Names (one per line)</Label>
            <Textarea
              id="school-names"
              data-testid="textarea-school-names"
              placeholder="Arlington Elementary&#10;Washington Middle School&#10;Regional High School"
              value={schoolNames}
              onChange={(e) => setSchoolNames(e.target.value)}
              className="mt-1"
            />
          </div>
        </CardContent>
      </Card>

      {/* HIPAA Categories */}
      <Card data-testid="card-hipaa-categories">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            HIPAA Protected Health Information (PHI)
          </CardTitle>
          <CardDescription>
            Select which HIPAA categories to detect and redact
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {hipaaCategories.map((category) => (
              <div key={category.key} className="flex items-start space-x-2">
                <Checkbox
                  id={`hipaa-${category.key}`}
                  data-testid={`checkbox-hipaa-${category.key}`}
                  checked={selectedHIPAA.has(category.key)}
                  onCheckedChange={(checked) => handleHIPAAToggle(category.key, checked as boolean)}
                />
                <div className="space-y-1">
                  <Label htmlFor={`hipaa-${category.key}`} className="text-sm font-medium">
                    {category.label}
                  </Label>
                  <p className="text-xs text-muted-foreground">{category.description}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* FERPA Categories */}
      <Card data-testid="card-ferpa-categories">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            FERPA Educational Records (PII)
          </CardTitle>
          <CardDescription>
            Select which FERPA categories to detect and redact
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ferpaCategories.map((category) => (
              <div key={category.key} className="flex items-start space-x-2">
                <Checkbox
                  id={`ferpa-${category.key}`}
                  data-testid={`checkbox-ferpa-${category.key}`}
                  checked={selectedFERPA.has(category.key)}
                  onCheckedChange={(checked) => handleFERPAToggle(category.key, checked as boolean)}
                />
                <div className="space-y-1">
                  <Label htmlFor={`ferpa-${category.key}`} className="text-sm font-medium">
                    {category.label}
                  </Label>
                  <p className="text-xs text-muted-foreground">{category.description}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Assessment Test Protection */}
      <Card data-testid="card-assessment-protection">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <School className="h-5 w-5" />
            Assessment Test Protection
          </CardTitle>
          <CardDescription>
            Prevent psychological and educational test names from being incorrectly redacted
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="preserve-assessments"
              data-testid="checkbox-preserve-assessments"
              checked={preserveAssessments}
              onCheckedChange={(checked) => setPreserveAssessments(checked === true)}
            />
            <Label htmlFor="preserve-assessments" className="text-sm font-medium">
              Preserve assessment test terminology
            </Label>
          </div>
          
          {preserveAssessments && (
            <div className="p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span className="text-sm font-medium text-green-800 dark:text-green-200">
                  Protected Assessment Tests ({ASSESSMENT_TESTS.length} terms)
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {ASSESSMENT_TESTS.slice(0, 20).map((test) => (
                  <Badge key={test} variant="outline" className="text-xs">
                    {test}
                  </Badge>
                ))}
                {ASSESSMENT_TESTS.length > 20 && (
                  <Badge variant="outline" className="text-xs">
                    +{ASSESSMENT_TESTS.length - 20} more...
                  </Badge>
                )}
              </div>
            </div>
          )}
          
          <div>
            <Label htmlFor="custom-whitelist">Additional Terms to Preserve (one per line)</Label>
            <Textarea
              id="custom-whitelist"
              data-testid="textarea-custom-whitelist"
              placeholder="Custom Assessment Name&#10;Organization-specific Term&#10;Special Program Name"
              value={customWhitelist}
              onChange={(e) => setCustomWhitelist(e.target.value)}
              className="mt-1"
            />
          </div>
        </CardContent>
      </Card>

      {/* Custom Terms */}
      <Card data-testid="card-custom-terms">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Custom Terms to Redact
          </CardTitle>
          <CardDescription>
            Add any organization-specific terms or phrases that should be redacted
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="custom-terms">Custom Terms/Phrases (one per line)</Label>
            <Textarea
              id="custom-terms"
              data-testid="textarea-custom-terms"
              placeholder="Organization Name&#10;Proprietary Term&#10;Confidential Project Name"
              value={customTerms}
              onChange={(e) => setCustomTerms(e.target.value)}
              className="mt-1"
            />
          </div>
          
          <div className="flex items-center space-x-2">
            <Checkbox
              id="case-sensitive"
              data-testid="checkbox-case-sensitive"
              checked={caseSensitive}
              onCheckedChange={(checked) => setCaseSensitive(checked === true)}
            />
            <Label htmlFor="case-sensitive" className="text-sm">
              Case-sensitive matching
            </Label>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-center pt-6">
        <Button 
          onClick={handleComplete}
          size="lg"
          data-testid="button-complete-questionnaire"
          className="px-8"
        >
          Complete Configuration & Continue
        </Button>
      </div>
    </div>
  );
}