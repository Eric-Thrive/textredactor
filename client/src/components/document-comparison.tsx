import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Eye, AlertTriangle } from 'lucide-react';
import { ProcessedDocument, DetectionSummary } from '@/types/document';
import { ExportUtils } from '@/lib/export-utils';

interface DocumentComparisonProps {
  document: ProcessedDocument;
}

export function DocumentComparison({ document }: DocumentComparisonProps) {
  const detectionSummary = ExportUtils.generateDetectionSummary(document);
  const totalDetections = document.detectedItems.length;

  const renderRedactedText = (text: string) => {
    return text.split('[REDACTED]').map((part, index, array) => (
      <React.Fragment key={index}>
        {part}
        {index < array.length - 1 && (
          <span className="bg-destructive/20 px-1 py-0.5 rounded text-destructive font-semibold text-xs">
            [REDACTED]
          </span>
        )}
      </React.Fragment>
    ));
  };

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold flex items-center">
            <Eye className="mr-2 h-5 w-5 text-primary" />
            Document Comparison
          </h2>
          <Badge variant="secondary" className="bg-muted">
            <AlertTriangle className="mr-1 h-3 w-3 text-yellow-500" />
            {totalDetections} PHI/PII items detected and redacted
          </Badge>
        </div>

        {/* Detection Summary */}
        <div className="mb-6 p-4 bg-accent rounded-lg border border-border">
          <h3 className="text-sm font-medium mb-3">Detection Summary</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {detectionSummary.map((item, index) => (
              <div key={index} className="text-center">
                <div className="text-lg font-semibold text-yellow-600" data-testid={`count-${item.category.toLowerCase()}`}>
                  {item.count}
                </div>
                <div className="text-xs text-muted-foreground">{item.category}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Before/After Comparison */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Original Text */}
          <div>
            <div className="flex items-center mb-3">
              <h3 className="text-md font-medium">Original Document</h3>
              <Badge variant="destructive" className="ml-2">
                Contains PHI/PII
              </Badge>
            </div>
            <div className="bg-muted border border-border rounded-lg p-4 h-96 overflow-y-auto">
              <div 
                className="font-mono text-sm text-muted-foreground whitespace-pre-wrap"
                data-testid="original-text"
              >
                {document.originalText}
              </div>
            </div>
          </div>

          {/* Redacted Text */}
          <div>
            <div className="flex items-center mb-3">
              <h3 className="text-md font-medium">Redacted Document</h3>
              <Badge variant="default" className="ml-2 bg-green-100 text-green-800">
                HIPAA/FERPA Compliant
              </Badge>
            </div>
            <div className="bg-muted border border-border rounded-lg p-4 h-96 overflow-y-auto">
              <div 
                className="font-mono text-sm text-muted-foreground whitespace-pre-wrap"
                data-testid="redacted-text"
              >
                {renderRedactedText(document.redactedText)}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
