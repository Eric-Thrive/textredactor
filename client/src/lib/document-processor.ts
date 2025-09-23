import * as pdfjsLib from 'pdfjs-dist';
import { DetectionSettings, ProcessedDocument } from '@/types/document';
import { PHIDetector } from './phi-detector';

// Configure PDF.js worker with fallback
function configurePDFWorker() {
  try {
    // Use local worker first, fallback to CDN
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.js',
      import.meta.url
    ).toString();
  } catch (error) {
    console.warn('Failed to load local PDF worker, using CDN fallback:', error);
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
  }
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

      const loadingTask = pdfjsLib.getDocument({ 
        data: arrayBuffer,
        disableRange: true,
        disableStream: true
      });
      
      const pdf = await loadingTask.promise;
    
    let fullText = '';
    const numPages = pdf.numPages;

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      onProgress?.(20 + (pageNum / numPages) * 30, `Extracting text from page ${pageNum}/${numPages}...`);
      
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join(' ');
      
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
}
