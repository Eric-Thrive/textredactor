import * as pdfjsLib from 'pdfjs-dist';
import { DetectionSettings, ProcessedDocument } from '@/types/document';
import { PHIDetector } from './phi-detector';

// Configure PDF.js with comprehensive initialization for optimal text extraction
function configurePDFWorker() {
  // Use local worker file bundled in public directory
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
  
  console.log('PDF.js worker configured with local worker:', pdfjsLib.GlobalWorkerOptions.workerSrc);
}

// Initialize worker configuration
configurePDFWorker();

export class DocumentProcessor {
  private phiDetector: PHIDetector;

  constructor() {
    this.phiDetector = new PHIDetector();
  }

  public async processFile(
    file: File, 
    settings: DetectionSettings,
    onProgress?: (progress: number, step: string) => void
  ): Promise<ProcessedDocument> {
    // Enhanced file validation
    if (!file) {
      throw new Error('No file provided for processing');
    }

    if (file.size === 0) {
      throw new Error('File is empty');
    }

    if (file.size > 50 * 1024 * 1024) {
      throw new Error('File size exceeds 50MB limit. Please use a smaller file.');
    }

    // Memory usage estimation
    const estimatedMemoryUsage = file.size * 3; // Conservative estimate for text processing
    if (estimatedMemoryUsage > 200 * 1024 * 1024) { // 200MB memory limit
      throw new Error('File is too large for processing. Memory requirements exceed browser limits.');
    }

    // Validate file type more strictly
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain'
    ];
    
    if (!allowedTypes.includes(file.type)) {
      throw new Error(`Unsupported file type: ${file.type}. Please use PDF, Word (DOCX/DOC), or TXT files.`);
    }

    onProgress?.(10, 'Validating file...');

    let extractedText: string;
    const startTime = performance.now();
    
    try {
      // Monitor processing time with proper timeout cancellation
      const timeoutMs = 120000; // 2 minutes timeout
      let timeoutId: NodeJS.Timeout | undefined;
      
      const processingPromise = this.extractTextByType(file, onProgress);
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Processing timeout - file took too long to process')), timeoutMs);
      });
      
      try {
        extractedText = await Promise.race([processingPromise, timeoutPromise]);
        if (timeoutId) clearTimeout(timeoutId); // Clear timeout on successful completion
      } catch (error) {
        if (timeoutId) clearTimeout(timeoutId); // Clear timeout on error
        throw error;
      }
      
      const processingTime = performance.now() - startTime;
      console.log(`File processing completed in ${Math.round(processingTime)}ms`);
      
      if (!extractedText || extractedText.trim().length === 0) {
        throw new Error('No readable content found in the document');
      }
      
      // Check if extracted text is suspiciously large
      if (extractedText.length > 10 * 1024 * 1024) { // 10MB of text
        throw new Error('Document contains too much text for processing. Please use a smaller document.');
      }

      onProgress?.(60, 'Detecting PHI/PII...');

      const detectedItems = this.phiDetector.detectPHI(extractedText, settings);
      
      onProgress?.(80, 'Redacting sensitive information...');

      const redactedText = this.phiDetector.redactText(extractedText, detectedItems);

      onProgress?.(100, 'Processing complete');

      return {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        originalText: extractedText,
        redactedText,
        detectedItems,
      };
    } catch (error) {
      throw new Error(`Failed to process document: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractTextByType(
    file: File,
    onProgress?: (progress: number, step: string) => void
  ): Promise<string> {
    switch (file.type) {
      case 'application/pdf':
        return await this.extractTextFromPDF(file, onProgress);
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      case 'application/msword':
        return await this.extractTextFromWord(file, onProgress);
      case 'text/plain':
        return await this.extractTextFromTxt(file, onProgress);
      default:
        throw new Error(`Unsupported file type: ${file.type}`);
    }
  }

  private async extractTextFromPDF(
    file: File, 
    onProgress?: (progress: number, step: string) => void
  ): Promise<string> {
    try {
      onProgress?.(20, 'Loading PDF...');

      const arrayBuffer = await file.arrayBuffer();
      if (arrayBuffer.byteLength === 0) {
        throw new Error('PDF file is empty or corrupted');
      }

      // Enhanced PDF.js configuration for optimal text extraction
      const loadingTask = pdfjsLib.getDocument({ 
        data: arrayBuffer,
        disableRange: true,
        disableStream: true,
        useSystemFonts: true,
        // Enhanced character and font support
        cMapUrl: '/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: '/standard_fonts/',
        // Better text extraction options
        verbosity: 0, // Reduce console noise
        isEvalSupported: false // Security measure
      });
      
      const pdf = await loadingTask.promise;
    
    let fullText = '';
    const numPages = pdf.numPages;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      onProgress?.(20 + (pageNum / numPages) * 30, `Extracting text from page ${pageNum}/${numPages}...`);
      
      const page = await pdf.getPage(pageNum);
      
      // Enhanced text extraction with positioning data
      const textContent = await page.getTextContent({
        includeMarkedContent: true    // Include accessibility markers
      });
      
      // Process text items with enhanced positioning data for better formatting preservation
      const textItems = textContent.items.map((item: any) => ({
        text: item.str || '',
        x: item.transform ? item.transform[4] : 0,     // X position
        y: item.transform ? item.transform[5] : 0,     // Y position  
        width: item.width || 0,
        height: item.height || 0,
        hasEOL: item.hasEOL || false,  // End of line marker
        fontName: item.fontName || '',
        fontSize: item.transform ? item.transform[0] : 0
      }))
      .filter(item => item.text.trim().length > 0); // Remove empty items

      // Group items by approximate Y position (rows)
      const rows = this.groupTextItemsByRows(textItems);
      
      // Assemble text with enhanced formatting preservation
      let pageText = '';
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const nextRow = rows[i + 1];
        
        // Sort items in row by X position (left to right)
        row.sort((a: any, b: any) => a.x - b.x);
        
        // Format the row with proper spacing
        const rowText = this.formatRowWithTabularSpacing(row);
        pageText += rowText;
        
        // Add appropriate line breaks between rows
        if (nextRow) {
          const yGap = Math.abs(nextRow[0].y - row[0].y);
          
          // Only add double line breaks for very large gaps (major sections)
          if (yGap > 40) {
            pageText += '\n\n';
          } else {
            pageText += '\n';
          }
        }
      }
      
      fullText += pageText + '\n\n';
    }

    if (!fullText.trim()) {
      throw new Error('No extractable text found in PDF. This tool only supports PDFs with native text, not scanned images.');
    }

    return fullText.trim();
    } catch (error) {
      throw new Error(`PDF processing failed: ${error instanceof Error ? error.message : 'Unknown PDF error'}`);
    }
  }

  private async extractTextFromWord(
    file: File,
    onProgress?: (progress: number, step: string) => void
  ): Promise<string> {
    try {
      onProgress?.(20, 'Loading Word document...');

      // Dynamic import for mammoth with error handling
      let mammoth: any;
      try {
        mammoth = await import('mammoth');
      } catch (importError) {
        throw new Error('Failed to load Word document processor. Please check your internet connection and try again.');
      }

      const arrayBuffer = await file.arrayBuffer();
      if (arrayBuffer.byteLength === 0) {
        throw new Error('Word document is empty or corrupted');
      }

      onProgress?.(40, 'Extracting text from Word document...');

      const result = await mammoth.extractRawText({ arrayBuffer });
      
      if (!result.value || !result.value.trim()) {
        throw new Error('No extractable text found in Word document. The document may be password-protected or corrupted.');
      }

      return result.value.trim();
    } catch (error) {
      throw new Error(`Word document processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractTextFromTxt(
    file: File,
    onProgress?: (progress: number, step: string) => void
  ): Promise<string> {
    onProgress?.(30, 'Reading text file...');

    const text = await file.text();
    
    if (!text.trim()) {
      throw new Error('Text file is empty.');
    }

    return text.trim();
  }

  // Helper method to group text items by rows based on Y position
  private groupTextItemsByRows(textItems: any[]): any[][] {
    const tolerance = 5; // Y position tolerance for grouping into same row
    const rows: any[][] = [];
    
    // Sort items by Y position first (top to bottom)
    const sortedItems = [...textItems].sort((a, b) => b.y - a.y);
    
    for (const item of sortedItems) {
      // Find existing row with similar Y position
      let foundRow = false;
      for (const row of rows) {
        if (Math.abs(row[0].y - item.y) <= tolerance) {
          row.push(item);
          foundRow = true;
          break;
        }
      }
      
      // Create new row if no similar Y position found
      if (!foundRow) {
        rows.push([item]);
      }
    }
    
    return rows;
  }

  // Helper method to format a row with proper tabular spacing
  private formatRowWithTabularSpacing(row: any[]): string {
    if (row.length === 0) return '';
    if (row.length === 1) return row[0].text;
    
    let result = '';
    
    for (let i = 0; i < row.length; i++) {
      const current = row[i];
      const next = row[i + 1];
      
      result += current.text;
      
      if (next) {
        const xGap = next.x - (current.x + current.width);
        
        // Determine appropriate spacing based on gap size
        if (xGap > 100) {
          // Very large gap - likely table columns
          result += '   ';  // Use spaces instead of tabs
        } else if (xGap > 30) {
          // Medium gap - some spacing needed
          result += '  ';
        } else if (xGap > 8) {
          // Small gap - minimal spacing
          result += '  ';
        } else if (xGap > 0) {
          // Tiny gap - single space
          result += ' ';
        }
        // No space needed if gap is 0 or negative (overlapping/touching text)
      }
    }
    
    return result;
  }
}
