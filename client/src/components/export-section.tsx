import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, FileText, FileDown, Code, Info } from 'lucide-react';
import { ProcessedDocument } from '@/types/document';
import { ExportUtils } from '@/lib/export-utils';
import { useToast } from '@/hooks/use-toast';

interface ExportSectionProps {
  document: ProcessedDocument;
}

export function ExportSection({ document }: ExportSectionProps) {
  const { toast } = useToast();

  const handleExportTXT = async () => {
    try {
      ExportUtils.exportAsTXT(document);
      toast({
        title: "Export Successful",
        description: "Redacted document exported as TXT file",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to export TXT file",
        variant: "destructive",
      });
    }
  };

  const handleExportPDF = async () => {
    try {
      await ExportUtils.exportAsPDF(document);
      toast({
        title: "Export Successful",
        description: "Redacted document exported as PDF file",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to export PDF file",
        variant: "destructive",
      });
    }
  };

  const handleExportReport = async () => {
    try {
      ExportUtils.exportDetectionReport(document);
      toast({
        title: "Export Successful",
        description: "Detection report exported as JSON file",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to export detection report",
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center">
          <Download className="mr-2 h-5 w-5 text-primary" />
          Export Redacted Document
        </h2>

        <div className="flex flex-wrap gap-4 mb-6">
          <Button
            onClick={handleExportTXT}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            data-testid="button-export-txt"
          >
            <FileText className="mr-2 h-4 w-4" />
            Export as TXT
          </Button>
          
          <Button
            onClick={handleExportPDF}
            variant="secondary"
            data-testid="button-export-pdf"
          >
            <FileDown className="mr-2 h-4 w-4" />
            Export as PDF
          </Button>
          
          <Button
            onClick={handleExportReport}
            variant="outline"
            data-testid="button-export-report"
          >
            <Code className="mr-2 h-4 w-4" />
            Export Detection Report (JSON)
          </Button>
        </div>

        <div className="p-4 bg-accent rounded-lg border border-border">
          <h3 className="text-sm font-medium mb-2 flex items-center">
            <Info className="mr-2 h-4 w-4 text-blue-500" />
            Export Information
          </h3>
          <ul className="text-xs text-muted-foreground space-y-1">
            <li>• All exports are processed locally - no data leaves your device</li>
            <li>• TXT export preserves text formatting and redactions</li>
            <li>• PDF export creates a new compliant document</li>
            <li>• Detection report includes categorized findings for audit purposes</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
