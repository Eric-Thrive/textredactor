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

      onProgress?.(90, 'Improving text formatting...');
      
      // Apply paragraph flow improvements to both original and redacted text
      const formattedOriginalText = this.improveTextFormatting(extractedText);
      const formattedRedactedText = this.improveTextFormatting(redactedText);

      onProgress?.(100, 'Processing complete');

      return {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        originalText: formattedOriginalText,
        redactedText: formattedRedactedText,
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
      
      // Process text items with basic positioning for proper text assembly
      const textItems = textContent.items.map((item: any) => ({
        text: item.str || '',
        x: item.transform ? item.transform[4] : 0,     // X position
        y: item.transform ? item.transform[5] : 0,     // Y position  
        width: item.width || 0,
        height: item.height || 0,
        hasEOL: item.hasEOL || false
      }))
      // Sort by reading order (top to bottom, left to right)
      .sort((a, b) => {
        const yDiff = Math.abs(b.y - a.y);
        if (yDiff < 5) { // Same line (within 5 units)
          return a.x - b.x; // Left to right
        }
        return b.y - a.y; // Top to bottom
      })
      .filter(item => item.text.trim().length > 0); // Remove empty items
      
      // Assemble text with basic spacing - formatting will be applied post-redaction
      let pageText = '';
      for (let i = 0; i < textItems.length; i++) {
        const current = textItems[i];
        const next = textItems[i + 1];
        
        pageText += current.text;
        
        // Add appropriate spacing based on positioning
        if (next) {
          const xGap = next.x - (current.x + current.width);
          const yGap = Math.abs(next.y - current.y);
          
          if (yGap > 5) { // Different lines
            pageText += '\n';
          } else if (xGap > 8) { // Same line, space needed
            pageText += ' ';
          }
        }
        
        // Add line break if end-of-line marker present
        if (current.hasEOL) {
          pageText += '\n';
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

  // Helper method to determine if a paragraph break should occur
  private shouldBreakParagraph(currentText: string, nextText: string, yGap: number): boolean {
    // Always break for large Y gaps (different sections)
    if (yGap > 35) {
      return true;
    }
    
    // Check for section headers (all caps, short lines)
    if (nextText.length < 60 && nextText === nextText.toUpperCase() && 
        !nextText.match(/^[A-Z]{1,5}[-\d]*$/) && // Not abbreviations like WISC-V
        nextText.match(/^[A-Z\s]+$/)) {
      return true;
    }
    
    // Break if current line ends with sentence punctuation and has reasonable length
    const endsWithSentence = /[.!?]\s*$/.test(currentText);
    const currentIsReasonableLength = currentText.length > 40;
    
    // Break if next line starts with capital and looks like new sentence
    const startsWithCapital = /^[A-Z]/.test(nextText);
    const looksLikeNewSentence = startsWithCapital && nextText.length > 30;
    
    // If current ends with sentence AND next looks like new sentence AND reasonable gap
    if (endsWithSentence && looksLikeNewSentence && yGap > 12) {
      return true;
    }
    
    // Check for numbered lists or bullet points
    if (nextText.match(/^\d+\./) || nextText.match(/^[•·\-]\s/)) {
      return true;
    }
    
    // Break if next line starts with common paragraph starters
    const paragraphStarters = /^(During|At|In|Additionally|However|Furthermore|Meanwhile|Subsequently|Upon|Given|Based on)/;
    if (paragraphStarters.test(nextText) && yGap > 8) {
      return true;
    }
    
    // Break if current line is very short (likely end of paragraph)
    if (currentText.length < 60 && endsWithSentence && yGap > 8) {
      return true;
    }
    
    // Don't break - continue same paragraph
    return false;
  }

  // Apply formatting improvements to text after redaction
  private improveTextFormatting(text: string): string {
    // Split into lines and process paragraph flow
    const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
    const result: string[] = [];
    
    let i = 0;
    while (i < lines.length) {
      let currentLine = lines[i];
      
      // Look ahead and join lines that should be in the same paragraph
      while (i + 1 < lines.length) {
        const nextLine = lines[i + 1];
        
        // Check if we should break paragraph or continue joining
        if (this.shouldBreakParagraphSimple(currentLine, nextLine)) {
          break; // Start new paragraph
        }
        
        // Join the lines with a space
        currentLine += ' ' + nextLine;
        i++; // Skip the next line since we've consumed it
      }
      
      result.push(currentLine);
      
      // Add paragraph break if next line (if exists) starts a new paragraph
      if (i + 1 < lines.length && this.isNewParagraphStart(lines[i + 1])) {
        result.push(''); // Empty line for paragraph break
      }
      
      i++;
    }
    
    return result.join('\n');
  }

  // Simplified paragraph break detection for post-redaction text
  private shouldBreakParagraphSimple(currentText: string, nextText: string): boolean {
    // Check for section headers (all caps)
    if (nextText === nextText.toUpperCase() && nextText.length > 3 && nextText.length < 60) {
      return true;
    }
    
    // Check for clear paragraph starters
    const paragraphStarters = /^(During|At|In|Additionally|However|Furthermore|Meanwhile|Subsequently|Upon|Given|Based on|The)/;
    if (paragraphStarters.test(nextText) && currentText.endsWith('.')) {
      return true;
    }
    
    // Don't break - continue same paragraph
    return false;
  }

  // Check if next line looks like start of new paragraph
  private isNewParagraphStart(text: string): boolean {
    // Section headers
    if (text === text.toUpperCase() && text.length > 3 && text.length < 60) {
      return true;
    }
    
    // Common paragraph starters
    const starters = /^(During|At|In|Additionally|However|Furthermore|Meanwhile|Subsequently|Upon|Given|Based on)/;
    return starters.test(text);
  }
}
