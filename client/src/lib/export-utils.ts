import { ProcessedDocument, DetectionSummary } from '@/types/document';

export class ExportUtils {
  public static exportAsTXT(document: ProcessedDocument): void {
    const blob = new Blob([document.redactedText], { type: 'text/plain' });
    this.downloadFile(blob, `${this.getFileNameWithoutExtension(document.fileName)}_redacted.txt`);
  }

  public static async exportAsPDF(document: ProcessedDocument): Promise<void> {
    // Dynamic import for jsPDF
    const jsPDF = (await import('jspdf')).default;
    
    const doc = new jsPDF();
    const pageHeight = doc.internal.pageSize.height;
    const pageWidth = doc.internal.pageSize.width;
    const margin = 20;
    const lineHeight = 6;
    const maxLineWidth = pageWidth - (margin * 2);
    
    // Add title
    doc.setFontSize(16);
    doc.text('REDACTED DOCUMENT - HIPAA/FERPA COMPLIANT', margin, margin);
    
    // Add original filename
    doc.setFontSize(10);
    doc.text(`Original File: ${document.fileName}`, margin, margin + 10);
    doc.text(`Processed: ${new Date().toLocaleString()}`, margin, margin + 15);
    
    // Add content
    doc.setFontSize(12);
    const lines = doc.splitTextToSize(document.redactedText, maxLineWidth);
    let yPosition = margin + 30;
    
    for (const line of lines) {
      if (yPosition > pageHeight - margin) {
        doc.addPage();
        yPosition = margin;
      }
      doc.text(line, margin, yPosition);
      yPosition += lineHeight;
    }
    
    doc.save(`${this.getFileNameWithoutExtension(document.fileName)}_redacted.pdf`);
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
