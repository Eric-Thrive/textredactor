import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye, AlertTriangle, Copy, Check } from 'lucide-react';
import { ProcessedDocument, ProcessedDocumentWithTables, DetectionSummary, DetectedItem } from '@/types/document';
import { ExportUtils } from '@/lib/export-utils';
import { useToast } from '@/hooks/use-toast';

interface DocumentComparisonProps {
  processedDoc: ProcessedDocument | ProcessedDocumentWithTables;
}

interface ManualRedaction {
  startIndex: number;
  endIndex: number;
  text: string;
  term: string; // The original term that was selected
}

interface PendingSelection {
  text: string;
  count: number; // Number of instances found
}

export function DocumentComparison({ processedDoc: processedDoc }: DocumentComparisonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = React.useState(false);
  const [activeRedactions, setActiveRedactions] = React.useState<Set<number>>(
    new Set(processedDoc.detectedItems.map((_, index) => index))
  );
  const [manualRedactions, setManualRedactions] = React.useState<ManualRedaction[]>([]);
  const [pendingSelection, setPendingSelection] = React.useState<PendingSelection | null>(null);
  
  const originalRef = React.useRef<HTMLDivElement>(null);
  const redactedRef = React.useRef<HTMLDivElement>(null);
  const isSyncing = React.useRef(false);
  
  const detectionSummary = ExportUtils.generateDetectionSummary(processedDoc);
  const totalDetections = processedDoc.detectedItems.length;
  
  // Use table-aware text if available
  const hasEnhancedFormat = 'originalTextWithTables' in processedDoc && processedDoc.originalTextWithTables;
  const originalDisplayText = hasEnhancedFormat
    ? processedDoc.originalTextWithTables 
    : processedDoc.originalText;

  // Synchronized scrolling
  React.useEffect(() => {
    const originalEl = originalRef.current;
    const redactedEl = redactedRef.current;
    
    if (!originalEl || !redactedEl) return;
    
    const syncScroll = (source: HTMLDivElement, target: HTMLDivElement) => {
      if (isSyncing.current) return;
      isSyncing.current = true;
      
      const scrollPercentage = source.scrollTop / (source.scrollHeight - source.clientHeight);
      target.scrollTop = scrollPercentage * (target.scrollHeight - target.clientHeight);
      
      requestAnimationFrame(() => {
        isSyncing.current = false;
      });
    };
    
    const handleOriginalScroll = () => syncScroll(originalEl, redactedEl);
    const handleRedactedScroll = () => syncScroll(redactedEl, originalEl);
    
    originalEl.addEventListener('scroll', handleOriginalScroll);
    redactedEl.addEventListener('scroll', handleRedactedScroll);
    
    return () => {
      originalEl.removeEventListener('scroll', handleOriginalScroll);
      redactedEl.removeEventListener('scroll', handleRedactedScroll);
    };
  }, []);
  
  // Generate redacted text dynamically based on active redactions
  const generateRedactedText = React.useMemo(() => {
    // Combine auto-detected and manual redactions
    const allRedactions: Array<{ start: number; end: number; id: string; isManual: boolean }> = [];
    
    // Add active auto-detected redactions
    processedDoc.detectedItems.forEach((item, index) => {
      if (activeRedactions.has(index)) {
        allRedactions.push({
          start: item.startIndex,
          end: item.endIndex,
          id: `auto-${index}`,
          isManual: false
        });
      }
    });
    
    // Add manual redactions
    manualRedactions.forEach((item, index) => {
      allRedactions.push({
        start: item.startIndex,
        end: item.endIndex,
        id: `manual-${index}`,
        isManual: true
      });
    });
    
    // Sort by start index
    allRedactions.sort((a, b) => a.start - b.start);
    
    // Build redacted text
    let result = '';
    let lastIndex = 0;
    
    for (const redaction of allRedactions) {
      result += originalDisplayText.slice(lastIndex, redaction.start);
      result += '[REDACTED]';
      lastIndex = redaction.end;
    }
    result += originalDisplayText.slice(lastIndex);
    
    return result;
  }, [originalDisplayText, activeRedactions, manualRedactions, processedDoc.detectedItems]);

  const handleCopyRedacted = () => {
    navigator.clipboard.writeText(generateRedactedText);
    setCopied(true);
    toast({
      title: 'Copied to clipboard',
      description: 'The redacted text has been copied to your clipboard.',
    });
    setTimeout(() => setCopied(false), 2000);
  };

  // Handle clicking on [REDACTED] to undo
  const handleRedactionClick = (redactionIndex: number) => {
    setActiveRedactions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(redactionIndex)) {
        newSet.delete(redactionIndex);
        toast({
          title: 'Redaction restored',
          description: 'The original text has been restored. Click again to re-redact.',
        });
      } else {
        newSet.add(redactionIndex);
        toast({
          title: 'Text redacted',
          description: 'The text has been redacted again.',
        });
      }
      return newSet;
    });
  };

  // Handle clicking on manual redaction to remove all instances of that term
  const handleManualRedactionClick = (manualIndex: number) => {
    setManualRedactions(prev => {
      const removed = prev[manualIndex];
      const term = removed.term;
      // Remove all redactions with the same term
      const filtered = prev.filter(r => r.term !== term);
      const removedCount = prev.length - filtered.length;
      toast({
        title: 'Manual redaction removed',
        description: `Removed ${removedCount} instance${removedCount > 1 ? 's' : ''} of "${term.slice(0, 30)}${term.length > 30 ? '...' : ''}".`,
      });
      return filtered;
    });
  };

  // Find all non-overlapping instances of a term in the document
  const findAllInstances = (term: string): Array<{start: number; end: number}> => {
    if (!term || term.length === 0) return [];
    
    const instances: Array<{start: number; end: number}> = [];
    let searchStart = 0;
    
    while (searchStart < originalDisplayText.length) {
      const index = originalDisplayText.indexOf(term, searchStart);
      if (index === -1) break;
      
      instances.push({
        start: index,
        end: index + term.length
      });
      searchStart = index + term.length; // Move past this occurrence (non-overlapping)
    }
    
    return instances;
  };

  // Handle text selection for manual redaction (now just stores pending selection)
  const handleTextSelection = () => {
    const selection = window.getSelection();
    if (!selection || selection.toString().trim().length === 0) {
      setPendingSelection(null);
      return;
    }
    
    const selectedText = selection.toString().trim();
    
    // Find all instances of this text
    const instances = findAllInstances(selectedText);
    
    if (instances.length === 0) {
      toast({
        title: 'Selection error',
        description: 'Could not find the selected text in the document.',
        variant: 'destructive'
      });
      return;
    }
    
    // Check if any instance overlaps with ACTIVE redactions
    const hasOverlap = instances.some(instance => {
      // Check against manual redactions
      const overlapManual = manualRedactions.some(
        r => (instance.start < r.endIndex && instance.end > r.startIndex)
      );
      // Check against ACTIVE auto-detected redactions only
      const overlapAuto = processedDoc.detectedItems.some((item, index) => 
        activeRedactions.has(index) && (instance.start < item.endIndex && instance.end > item.startIndex)
      );
      return overlapManual || overlapAuto;
    });
    
    if (hasOverlap) {
      toast({
        title: 'Selection overlaps',
        description: 'One or more instances of this text are already redacted.',
        variant: 'destructive'
      });
      return;
    }
    
    setPendingSelection({
      text: selectedText,
      count: instances.length
    });
  };

  // Confirm and redact all instances of the pending selection
  const confirmRedaction = () => {
    if (!pendingSelection) return;
    
    const instances = findAllInstances(pendingSelection.text);
    const newRedactions: ManualRedaction[] = instances.map(instance => ({
      startIndex: instance.start,
      endIndex: instance.end,
      text: originalDisplayText.slice(instance.start, instance.end),
      term: pendingSelection.text
    }));
    
    setManualRedactions(prev => [...prev, ...newRedactions]);
    toast({
      title: 'Manual redaction added',
      description: `Redacted ${instances.length} instance${instances.length > 1 ? 's' : ''} of "${pendingSelection.text.slice(0, 30)}${pendingSelection.text.length > 30 ? '...' : ''}".`,
    });
    
    setPendingSelection(null);
    
    // Clear selection
    const selection = window.getSelection();
    if (selection) selection.removeAllRanges();
  };

  // Cancel pending selection
  const cancelSelection = () => {
    setPendingSelection(null);
    const selection = window.getSelection();
    if (selection) selection.removeAllRanges();
  };

  const renderRedactedText = (text: string) => {
    const parts: JSX.Element[] = [];
    
    // Combine auto-detected and manual redactions with their active state
    const allRedactionsWithState: Array<{ 
      start: number; 
      end: number; 
      id: string; 
      isActive: boolean;
      autoIndex: number | null;
      manualIndex: number | null;
    }> = [];
    
    // Add auto-detected redactions with their active state
    processedDoc.detectedItems.forEach((item, index) => {
      allRedactionsWithState.push({
        start: item.startIndex,
        end: item.endIndex,
        id: `auto-${index}`,
        isActive: activeRedactions.has(index),
        autoIndex: index,
        manualIndex: null
      });
    });
    
    // Add manual redactions (always active)
    manualRedactions.forEach((item, index) => {
      allRedactionsWithState.push({
        start: item.startIndex,
        end: item.endIndex,
        id: `manual-${index}`,
        isActive: true,
        autoIndex: null,
        manualIndex: index
      });
    });
    
    // Sort by start index
    allRedactionsWithState.sort((a, b) => a.start - b.start);
    
    // Build the rendered text with clickable elements
    let currentIndex = 0;
    
    for (let i = 0; i < allRedactionsWithState.length; i++) {
      const redaction = allRedactionsWithState[i];
      
      // Add text before this redaction
      if (redaction.start > currentIndex) {
        parts.push(
          <span key={`text-${i}`}>
            {originalDisplayText.slice(currentIndex, redaction.start)}
          </span>
        );
      }
      
      // Add the redaction (either as [REDACTED] or as clickable original text)
      if (redaction.isActive) {
        // Show [REDACTED] - clickable to restore or remove
        parts.push(
          <span
            key={`redaction-${i}`}
            className="bg-destructive/20 px-1 py-0.5 rounded text-destructive font-semibold text-xs cursor-pointer hover:bg-destructive/30 transition-colors"
            onClick={() => {
              if (redaction.autoIndex !== null) {
                handleRedactionClick(redaction.autoIndex);
              } else if (redaction.manualIndex !== null) {
                handleManualRedactionClick(redaction.manualIndex);
              }
            }}
            data-testid={`redaction-${i}`}
          >
            [REDACTED]
          </span>
        );
      } else {
        // Show original text - clickable to re-redact (only for auto-detected)
        const originalText = originalDisplayText.slice(redaction.start, redaction.end);
        parts.push(
          <span
            key={`restored-${i}`}
            className="bg-green-100 dark:bg-green-900 px-1 py-0.5 rounded text-green-800 dark:text-green-200 font-semibold text-xs cursor-pointer hover:bg-green-200 dark:hover:bg-green-800 transition-colors"
            onClick={() => redaction.autoIndex !== null && handleRedactionClick(redaction.autoIndex)}
            data-testid={`restored-${i}`}
            title="Click to re-redact"
          >
            {originalText}
          </span>
        );
      }
      
      currentIndex = redaction.end;
    }
    
    // Add remaining text
    if (currentIndex < originalDisplayText.length) {
      parts.push(
        <span key="text-final">
          {originalDisplayText.slice(currentIndex)}
        </span>
      );
    }
    
    return parts;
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
              <div key={index} className="flex flex-col items-center justify-center h-16 bg-background rounded">
                <div className="text-lg font-semibold text-yellow-600 leading-tight" data-testid={`count-${item.category.toLowerCase()}`}>
                  {item.count}
                </div>
                <div className="text-xs text-muted-foreground leading-tight mt-1">{item.category}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Before/After Comparison - Side by side */}
        <div className="grid grid-cols-2 gap-6">
          {/* Original Text */}
          <div className="flex flex-col relative">
            <div className="flex items-center justify-between mb-3 h-8">
              <h3 className="text-md font-medium">Original Document</h3>
            </div>
            <div className="text-xs text-muted-foreground mb-2 h-4">
              Select text to manually redact
            </div>
            
            {/* Pending Selection Confirmation */}
            {pendingSelection && (
              <div className="absolute top-14 left-0 right-0 z-10 flex justify-center">
                <div className="bg-primary text-primary-foreground px-4 py-3 rounded-lg shadow-lg border border-border flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                  <div className="text-sm">
                    <span className="font-semibold">"{pendingSelection.text.slice(0, 30)}{pendingSelection.text.length > 30 ? '...' : ''}"</span>
                    <span className="ml-2">({pendingSelection.count} instance{pendingSelection.count > 1 ? 's' : ''})</span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={confirmRedaction}
                      data-testid="button-confirm-redaction"
                    >
                      Redact All
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={cancelSelection}
                      data-testid="button-cancel-redaction"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
            
            <div 
              ref={originalRef}
              className="bg-muted border border-border rounded-lg p-4 h-96 overflow-y-auto"
              data-testid="original-document-box"
            >
              <div 
                className="font-mono text-sm text-muted-foreground whitespace-pre-wrap select-text"
                data-testid="original-text"
                onMouseUp={handleTextSelection}
              >
                {originalDisplayText}
              </div>
            </div>
          </div>

          {/* Redacted Text */}
          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-3 h-8">
              <div className="flex items-center flex-wrap gap-2">
                <h3 className="text-md font-medium">Redacted Document</h3>
                <Badge variant="default" className="bg-green-100 text-green-800">
                  HIPAA/FERPA Compliant
                </Badge>
                {hasEnhancedFormat && (
                  <Badge variant="outline" className="border-blue-500 text-blue-600">
                    Enhanced Format
                  </Badge>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyRedacted}
                data-testid="button-copy-redacted"
                className="ml-auto flex-shrink-0"
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span className="ml-2">{copied ? 'Copied' : 'Copy'}</span>
              </Button>
            </div>
            <div className="text-xs text-muted-foreground mb-2 h-4">
              Click auto [REDACTED] to restore • Click manual [REDACTED] to remove all instances
            </div>
            <div 
              ref={redactedRef}
              className="bg-muted border border-border rounded-lg p-4 h-96 overflow-y-auto"
              data-testid="redacted-document-box"
            >
              <div 
                className="font-mono text-sm text-muted-foreground whitespace-pre-wrap"
                data-testid="redacted-text"
              >
                {renderRedactedText(generateRedactedText)}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
