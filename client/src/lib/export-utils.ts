import { ProcessedDocument, DetectionSummary } from '@/types/document';

export class ExportUtils {
  public static exportAsTXT(document: ProcessedDocument): void {
    const blob = new Blob([document.redactedText], { type: 'text/plain' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_redacted.txt`);
  }

  public static async exportAsPDF(document: ProcessedDocument): Promise<void> {
    try {
      // Dynamic import for jsPDF with error handling
      let jsPDF: any;
      try {
        const jsPDFModule = await import('jspdf');
        jsPDF = jsPDFModule.default;
      } catch (importError) {
        throw new Error('Failed to load PDF generator. Please check your internet connection and try again.');
      }

      if (!document.redactedText || document.redactedText.trim().length === 0) {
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
        
        // Add original filename
        doc.setFontSize(10);
        doc.text(`Original File: ${document.fileName}`, margin, margin + 10);
        doc.text(`Processed: ${new Date().toLocaleString()}`, margin, margin + 15);
        
        // Add content with text overflow protection
        doc.setFontSize(12);
        const textToProcess = document.redactedText.length > 50000 
          ? document.redactedText.substring(0, 50000) + '\n\n[Content truncated for PDF size limits]'
          : document.redactedText;
        
        const lines = doc.splitTextToSize(textToProcess, maxLineWidth);
        let yPosition = margin + 30;
        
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

  private static getFileNameWithoutExtension(filename: string): string {
    return filename.replace(/\.[^/.]+$/, '');
  }
}
