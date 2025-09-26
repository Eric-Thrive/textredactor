import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, AlertTriangle, Copy, Check } from 'lucide-react';
import { ProcessedDocument, ProcessedDocumentWithTables, DetectionSummary } from '@/types/document';
import { ExportUtils } from '@/lib/export-utils';
import { useToast } from '@/hooks/use-toast';

interface DocumentComparisonProps {
  document: ProcessedDocument | ProcessedDocumentWithTables;
}

export function DocumentComparison({ document }: DocumentComparisonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = React.useState(false);
  const detectionSummary = ExportUtils.generateDetectionSummary(document);
  const totalDetections = document.detectedItems.length;
  
  // Use table-aware text if available
  const originalDisplayText = 'originalTextWithTables' in document && document.originalTextWithTables 
    ? document.originalTextWithTables 
    : document.originalText;
  const redactedDisplayText = 'redactedTextWithTables' in document && document.redactedTextWithTables 
    ? document.redactedTextWithTables 
    : document.redactedText;
  
  const handleCopyRedacted = () => {
    navigator.clipboard.writeText(redactedDisplayText);
    setCopied(true);
    toast({
      title: 'Copied to clipboard',
      description: 'The redacted text has been copied to your clipboard.',
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const renderRedactedText = (text: string) => {
    return text.split('[REDACTED]').map((part, index, array) => (
      <span key={index}>
        {part}
        {index < array.length - 1 && (
          <span className="bg-destructive/20 px-1 py-0.5 rounded text-destructive font-semibold text-xs">
            [REDACTED]
          </span>
        )}
      </span>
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
                {originalDisplayText}
              </div>
            </div>
          </div>

          {/* Redacted Text */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center">
                <h3 className="text-md font-medium">Redacted Document</h3>
                <Badge variant="default" className="ml-2 bg-green-100 text-green-800">
                  HIPAA/FERPA Compliant
                </Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyRedacted}
                data-testid="button-copy-redacted"
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span className="ml-2">{copied ? 'Copied' : 'Copy'}</span>
              </Button>
            </div>
            <div className="bg-muted border border-border rounded-lg p-4 h-96 overflow-y-auto">
              <div 
                className="font-mono text-sm text-muted-foreground whitespace-pre-wrap"
                data-testid="redacted-text"
              >
                {renderRedactedText(redactedDisplayText)}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
