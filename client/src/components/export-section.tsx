import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, FileText, FileDown, Code, Info, Globe, Table } from 'lucide-react';
import { ProcessedDocument, ProcessedDocumentWithTables } from '@/types/document';
import { ExportUtils } from '@/lib/export-utils';
import { useToast } from '@/hooks/use-toast';

interface ExportSectionProps {
  document: ProcessedDocument | ProcessedDocumentWithTables;
}

export function ExportSection({ document }: ExportSectionProps) {
  const { toast } = useToast();

  const handleExportTXT = async () => {
    try {
      // Use enhanced TXT export if tables are present
      if ('tables' in document && document.tables && document.tables.length > 0) {
        ExportUtils.exportAsEnhancedTXT(document, document.tables);
        toast({
          title: "Export Successful",
          description: "Enhanced table-aware TXT file exported",
        });
      } else {
        ExportUtils.exportAsTXT(document);
        toast({
          title: "Export Successful",
          description: "Redacted document exported as TXT file",
        });
      }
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

  const handleExportHTML = async () => {
    try {
      const tables = 'tables' in document ? document.tables : undefined;
      ExportUtils.exportAsHTML(document, tables);
      toast({
        title: "Export Successful",
        description: "Document exported as HTML with preserved table structure",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to export HTML file",
        variant: "destructive",
      });
    }
  };

  const handleExportCSV = async () => {
    try {
      if (!('tables' in document) || !document.tables || document.tables.length === 0) {
        toast({
          title: "No Tables Found",
          description: "No tables detected in document for CSV export",
          variant: "destructive",
        });
        return;
      }
      ExportUtils.exportTablesAsCSV(document, document.tables);
      toast({
        title: "Export Successful",
        description: "Tables exported as CSV file",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to export CSV file",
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

        <div className="flex flex-wrap gap-3 mb-6">
          <Button
            onClick={handleExportTXT}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            data-testid="button-export-txt"
          >
            <FileText className="mr-2 h-4 w-4" />
            {'tables' in document && document.tables && document.tables.length > 0 ? 'Enhanced TXT' : 'Export as TXT'}
          </Button>
          
          <Button
            onClick={handleExportHTML}
            variant="secondary"
            data-testid="button-export-html"
          >
            <Globe className="mr-2 h-4 w-4" />
            Export as HTML
          </Button>
          
          <Button
            onClick={handleExportPDF}
            variant="secondary"
            data-testid="button-export-pdf"
          >
            <FileDown className="mr-2 h-4 w-4" />
            Export as PDF
          </Button>
          
          {'tables' in document && document.tables && document.tables.length > 0 && (
            <Button
              onClick={handleExportCSV}
              variant="outline"
              data-testid="button-export-csv"
            >
              <Table className="mr-2 h-4 w-4" />
              Export Tables (CSV)
            </Button>
          )}
          
          <Button
            onClick={handleExportReport}
            variant="outline"
            data-testid="button-export-report"
          >
            <Code className="mr-2 h-4 w-4" />
            Detection Report (JSON)
          </Button>
        </div>

        <div className="p-4 bg-accent rounded-lg border border-border">
          <h3 className="text-sm font-medium mb-2 flex items-center">
            <Info className="mr-2 h-4 w-4 text-blue-500" />
            Export Information
          </h3>
          <ul className="text-xs text-muted-foreground space-y-1">
            <li>• All exports are processed locally - no data leaves your device</li>
            <li>• Enhanced TXT preserves table structure and formatting</li>
            <li>• HTML export maintains table layout and visual structure</li>
            <li>• CSV export extracts table data for spreadsheet analysis</li>
            <li>• PDF export creates a new compliant document</li>
            <li>• Detection report includes categorized findings for audit purposes</li>
            {'tables' in document && document.tables && document.tables.length > 0 && (
              <li className="text-blue-600 font-medium">• {document.tables.length} table(s) detected and preserved</li>
            )}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
