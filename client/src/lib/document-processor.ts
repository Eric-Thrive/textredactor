import * as pdfjsLib from 'pdfjs-dist';
import { DetectionSettings, ProcessedDocument } from '@/types/document';
import { PHIDetector } from './phi-detector';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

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
    if (file.size > 50 * 1024 * 1024) {
      throw new Error('File size exceeds 50MB limit');
    }

    onProgress?.(10, 'Reading file...');

    let extractedText: string;
    
    try {
      switch (file.type) {
        case 'application/pdf':
          extractedText = await this.extractTextFromPDF(file, onProgress);
          break;
        case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        case 'application/msword':
          extractedText = await this.extractTextFromWord(file, onProgress);
          break;
        case 'text/plain':
          extractedText = await this.extractTextFromTxt(file, onProgress);
          break;
        default:
          throw new Error(`Unsupported file type: ${file.type}`);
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

  private async extractTextFromPDF(
    file: File, 
    onProgress?: (progress: number, step: string) => void
  ): Promise<string> {
    onProgress?.(20, 'Loading PDF...');

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    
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
  }

  private async extractTextFromWord(
    file: File,
    onProgress?: (progress: number, step: string) => void
  ): Promise<string> {
    onProgress?.(20, 'Loading Word document...');

    // Dynamic import for mammoth
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();

    onProgress?.(40, 'Extracting text from Word document...');

    const result = await mammoth.extractRawText({ arrayBuffer });
    
    if (!result.value.trim()) {
      throw new Error('No extractable text found in Word document.');
    }

    return result.value.trim();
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
