import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Search, Shield, GraduationCap, Play } from 'lucide-react';
import { DetectionSettings, PHICategory, FERPACategory } from '@/types/document';

interface DetectionSettingsProps {
  settings: DetectionSettings;
  onSettingsChange: (settings: DetectionSettings) => void;
  onStartProcessing: () => void;
  canProcess: boolean;
  isProcessing: boolean;
}

const HIPAA_CATEGORIES: { id: PHICategory; label: string }[] = [
  { id: 'names', label: 'Names (First, Last, Nicknames)' },
  { id: 'addresses', label: 'Geographic Locations & Addresses' },
  { id: 'dates', label: 'Dates (Birth, Service, etc.)' },
  { id: 'phone', label: 'Phone Numbers' },
  { id: 'email', label: 'Email Addresses' },
  { id: 'ssn', label: 'Social Security Numbers' },
  { id: 'medical', label: 'Medical Record Numbers' },
];

const FERPA_CATEGORIES: { id: FERPACategory; label: string }[] = [
  { id: 'student-id', label: 'Student IDs & Numbers' },
  { id: 'institutions', label: 'Educational Institutions' },
  { id: 'grades', label: 'Assessment Scores & Grades' },
  { id: 'parent-info', label: 'Parent/Guardian Information' },
];

export function DetectionSettingsComponent({ 
  settings, 
  onSettingsChange, 
  onStartProcessing, 
  canProcess,
  isProcessing 
}: DetectionSettingsProps) {
  const handleHIPAAChange = (category: PHICategory, checked: boolean) => {
    const newHipaaCategories = new Set(settings.hipaaCategories);
    if (checked) {
      newHipaaCategories.add(category);
    } else {
      newHipaaCategories.delete(category);
    }
    
    onSettingsChange({
      ...settings,
      hipaaCategories: newHipaaCategories,
    });
  };

  const handleFERPAChange = (category: FERPACategory, checked: boolean) => {
    const newFerpaCategories = new Set(settings.ferpaCategories);
    if (checked) {
      newFerpaCategories.add(category);
    } else {
      newFerpaCategories.delete(category);
    }
    
    onSettingsChange({
      ...settings,
      ferpaCategories: newFerpaCategories,
    });
  };

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center">
          <Search className="mr-2 h-5 w-5 text-primary" />
          Detection Settings
        </h2>

        <div className="grid md:grid-cols-2 gap-6">
          {/* HIPAA PHI Categories */}
          <div>
            <h3 className="text-md font-medium mb-3 flex items-center">
              <Shield className="mr-2 h-4 w-4 text-blue-600" />
              HIPAA PHI Identifiers
            </h3>
            <div className="space-y-2">
              {HIPAA_CATEGORIES.map((category) => (
                <div 
                  key={category.id}
                  className="flex items-center space-x-3 p-2 hover:bg-muted rounded cursor-pointer"
                >
                  <Checkbox
                    id={`hipaa-${category.id}`}
                    checked={settings.hipaaCategories.has(category.id)}
                    onCheckedChange={(checked) => 
                      handleHIPAAChange(category.id, checked === true)
                    }
                    data-testid={`checkbox-hipaa-${category.id}`}
                  />
                  <label 
                    htmlFor={`hipaa-${category.id}`}
                    className="text-sm cursor-pointer flex-1"
                  >
                    {category.label}
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* FERPA PII Categories */}
          <div>
            <h3 className="text-md font-medium mb-3 flex items-center">
              <GraduationCap className="mr-2 h-4 w-4 text-green-600" />
              FERPA PII Categories
            </h3>
            <div className="space-y-2">
              {FERPA_CATEGORIES.map((category) => (
                <div 
                  key={category.id}
                  className="flex items-center space-x-3 p-2 hover:bg-muted rounded cursor-pointer"
                >
                  <Checkbox
                    id={`ferpa-${category.id}`}
                    checked={settings.ferpaCategories.has(category.id)}
                    onCheckedChange={(checked) => 
                      handleFERPAChange(category.id, checked === true)
                    }
                    data-testid={`checkbox-ferpa-${category.id}`}
                  />
                  <label 
                    htmlFor={`ferpa-${category.id}`}
                    className="text-sm cursor-pointer flex-1"
                  >
                    {category.label}
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-border">
          <Button
            onClick={onStartProcessing}
            disabled={!canProcess || isProcessing}
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-medium"
            data-testid="button-start-processing"
          >
            <Play className="mr-2 h-4 w-4" />
            {isProcessing ? 'Processing...' : 'Start Redaction Process'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
