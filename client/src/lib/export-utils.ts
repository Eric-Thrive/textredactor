import { ProcessedDocument, DetectionSummary, TableStructure } from '@/types/document';

export class ExportUtils {
  public static exportAsTXT(document: ProcessedDocument): void {
    const blob = new Blob([document.redactedText], { type: 'text/plain' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_redacted.txt`);
  }

  public static async exportAsPDF(document: ProcessedDocument): Promise<void> {
    // Use table-aware text if available
    const docWithTables = document as any; // Cast to access table properties
    const textToExport = docWithTables.redactedTextWithTables || document.redactedText;
    try {
      // Dynamic import for jsPDF with error handling
      let jsPDF: any;
      try {
        const jsPDFModule = await import('jspdf');
        jsPDF = jsPDFModule.default;
      } catch (importError) {
        throw new Error('Failed to load PDF generator. Please check your internet connection and try again.');
      }

      if (!textToExport || textToExport.trim().length === 0) {
        throw new Error('No content available to export to PDF.');
      }
      
      const doc = new jsPDF();
      const pageHeight = doc.internal.pageSize.height;
      const pageWidth = doc.internal.pageSize.width;
      const margin = 20;
      const lineHeight = 6;
      const maxLineWidth = pageWidth - (margin * 2);
      
      // Add title with error handling
      try {
        doc.setFontSize(16);
        doc.text('REDACTED DOCUMENT - HIPAA/FERPA COMPLIANT', margin, margin);
        
        // Add original filename and table info
        doc.setFontSize(10);
        doc.text(`Original File: ${document.fileName}`, margin, margin + 10);
        doc.text(`Processed: ${new Date().toLocaleString()}`, margin, margin + 15);
        
        // Add table preservation info if applicable
        if (docWithTables.tables && docWithTables.tables.length > 0) {
          doc.text(`Tables Preserved: ${docWithTables.tables.length}`, margin, margin + 20);
        }
        
        // Add content with text overflow protection - use table-aware text
        doc.setFontSize(12);
        const textToProcess = textToExport.length > 50000 
          ? textToExport.substring(0, 50000) + '\n\n[Content truncated for PDF size limits]'
          : textToExport;
        
        const lines = doc.splitTextToSize(textToProcess, maxLineWidth);
        let yPosition = docWithTables.tables && docWithTables.tables.length > 0 ? margin + 35 : margin + 30;
        
        for (const line of lines) {
          if (yPosition > pageHeight - margin) {
            doc.addPage();
            yPosition = margin;
          }
          doc.text(line, margin, yPosition);
          yPosition += lineHeight;
        }
        
        const filename = `${this.getFileNameWithoutExtension(document.fileName)}_redacted.pdf`;
        doc.save(filename);
      } catch (pdfError) {
        throw new Error('Failed to generate PDF content. The document may be too large or contain unsupported characters.');
      }
    } catch (error) {
      throw new Error(`PDF export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Enhanced HTML export with table structure preservation
  public static exportAsHTML(document: ProcessedDocument, tables?: TableStructure[]): void {
    const htmlContent = this.generateHTMLContent(document, tables);
    const blob = new Blob([htmlContent], { type: 'text/html' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_redacted.html`);
  }

  // Enhanced text export with improved table formatting
  public static exportAsEnhancedTXT(document: ProcessedDocument, tables?: TableStructure[]): void {
    const enhancedText = this.generateEnhancedTextContent(document, tables);
    const blob = new Blob([enhancedText], { type: 'text/plain' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_redacted_enhanced.txt`);
  }

  // CSV export for tabular data
  public static exportTablesAsCSV(document: ProcessedDocument, tables: TableStructure[]): void {
    if (!tables || tables.length === 0) {
      throw new Error('No tables found in document to export as CSV');
    }

    const csvContent = this.generateCSVContent(tables);
    const blob = new Blob([csvContent], { type: 'text/csv' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_tables.csv`);
  }

  public static exportDetectionReport(document: ProcessedDocument): void {
    const summary = this.generateDetectionSummary(document);
    
    const report = {
      fileName: document.fileName,
      processedAt: new Date().toISOString(),
      totalDetections: document.detectedItems.length,
      summary,
      detectedItems: document.detectedItems.map(item => ({
        type: item.type,
        text: '***REDACTED***', // Don't include actual PHI in report
        confidence: item.confidence,
        position: { start: item.startIndex, end: item.endIndex }
      }))
    };
    
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_detection_report.json`);
  }

  public static generateDetectionSummary(document: ProcessedDocument): DetectionSummary[] {
    const counts = new Map<string, number>();
    
    for (const item of document.detectedItems) {
      const current = counts.get(item.type) || 0;
      counts.set(item.type, current + 1);
    }
    
    return Array.from(counts.entries()).map(([category, count]) => ({
      category: this.formatCategoryName(category),
      count
    }));
  }

  private static formatCategoryName(category: string): string {
    const nameMap: Record<string, string> = {
      'names': 'Names',
      'addresses': 'Addresses',
      'dates': 'Dates',
      'phone': 'Phone Numbers',
      'email': 'Email Addresses',
      'ssn': 'Social Security Numbers',
      'medical': 'Medical Records',
      'student-id': 'Student IDs',
      'institutions': 'Educational Institutions',
      'grades': 'Grades/Scores',
      'parent-info': 'Parent Information'
    };
    
    return nameMap[category] || category;
  }

  private static downloadFile(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  // Generate HTML content with table structure preservation
  private static generateHTMLContent(document: ProcessedDocument, tables?: TableStructure[]): string {
    const timestamp = new Date().toLocaleString();
    
    let content = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Redacted Document - ${document.fileName}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; margin: 40px; }
        .header { border-bottom: 2px solid #333; padding-bottom: 20px; margin-bottom: 30px; }
        .meta-info { color: #666; font-size: 14px; margin-bottom: 10px; }
        .content { white-space: pre-wrap; }
        table { border-collapse: collapse; margin: 20px 0; width: 100%; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
        th { background-color: #f5f5f5; font-weight: bold; }
        .redacted { background-color: #333; color: #333; padding: 2px 4px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>REDACTED DOCUMENT - HIPAA/FERPA COMPLIANT</h1>
        <div class="meta-info">Original File: ${document.fileName}</div>
        <div class="meta-info">Processed: ${timestamp}</div>
        <div class="meta-info">Total Redactions: ${document.detectedItems.length}</div>
    </div>
    <div class="content">${this.convertTextToHTML(document.redactedText, tables)}</div>
</body>
</html>`;
    
    return content;
  }

  // Convert text to HTML with table structure
  private static convertTextToHTML(text: string, tables?: TableStructure[]): string {
    // Basic HTML escaping
    let htmlText = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\[REDACTED\]/g, '<span class="redacted">[REDACTED]</span>');
    
    // If tables are provided, try to identify and format them as HTML tables
    if (tables && tables.length > 0) {
      htmlText = this.formatTablesAsHTML(htmlText, tables);
    }
    
    return htmlText;
  }

  // Format detected tables as HTML tables
  private static formatTablesAsHTML(text: string, tables: TableStructure[]): string {
    // This is a simplified approach - in practice, would need more sophisticated mapping
    // For now, just highlight table regions and add basic table formatting
    return text.replace(/^(\s*\S+\s+\S+.*?)$/gm, (match) => {
      // Simple heuristic: if line contains multiple space-separated words, it might be a table row
      const words = match.trim().split(/\s+/);
      if (words.length >= 3) {
        const cells = words.map(word => `<td>${word}</td>`).join('');
        return `<table><tr>${cells}</tr></table>`;
      }
      return match;
    });
  }

  // Generate enhanced text content with better table formatting
  private static generateEnhancedTextContent(document: ProcessedDocument, tables?: TableStructure[]): string {
    const timestamp = new Date().toLocaleString();
    
    let content = `REDACTED DOCUMENT - HIPAA/FERPA COMPLIANT
===============================================

Original File: ${document.fileName}
Processed: ${timestamp}
Total Redactions: ${document.detectedItems.length}

`;

    if (tables && tables.length > 0) {
      content += `Tables Detected: ${tables.length}\n`;
      content += `Table-Aware Redaction: Enabled\n\n`;
    }

    content += `DOCUMENT CONTENT:\n`;
    content += `================\n\n`;
    
    // Enhanced text formatting with better table preservation
    content += this.formatTextWithEnhancedTables(document.redactedText, tables);
    
    return content;
  }

  // Enhanced text formatting that preserves table structure better
  private static formatTextWithEnhancedTables(text: string, tables?: TableStructure[]): string {
    if (!tables || tables.length === 0) {
      return text;
    }

    // Add table headers and borders for better readability
    let formattedText = text;
    
    // Simple approach: add visual separators around table-like content
    formattedText = formattedText.replace(/^(\s*\S+\s+\S+.*?)$/gm, (match) => {
      const words = match.trim().split(/\s+/);
      if (words.length >= 3) {
        // Likely a table row - add better formatting
        const paddedWords = words.map(word => word.padEnd(15, ' ')).join('| ');
        return `| ${paddedWords}|`;
      }
      return match;
    });
    
    return formattedText;
  }

  // Generate CSV content from table structures
  private static generateCSVContent(tables: TableStructure[]): string {
    let csvContent = '';
    
    for (let tableIndex = 0; tableIndex < tables.length; tableIndex++) {
      const table = tables[tableIndex];
      
      if (tableIndex > 0) {
        csvContent += '\n\n'; // Separator between tables
      }
      
      csvContent += `"Table ${tableIndex + 1}"\n`;
      
      // Create a 2D array to hold table data
      const tableData: string[][] = [];
      for (let r = 0; r < table.rows; r++) {
        tableData[r] = new Array(table.columns).fill('');
      }
      
      // Fill in the data from table cells
      for (const cell of table.cells) {
        if (cell.row < table.rows && cell.column < table.columns) {
          tableData[cell.row][cell.column] = cell.text.replace(/"/g, '""'); // Escape quotes
        }
      }
      
      // Convert to CSV format
      for (const row of tableData) {
        const csvRow = row.map(cell => `"${cell}"`).join(',');
        csvContent += csvRow + '\n';
      }
    }
    
    return csvContent;
  }

  private static getFileNameWithoutExtension(filename: string): string {
    return filename.replace(/\.[^/.]+$/, '');
  }
}
