import * as pdfjsLib from 'pdfjs-dist';
import { DetectionSettings, ProcessedDocument, ProcessedDocumentWithTables, TextItem, TableStructure, TableCell } from '@/types/document';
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
  private detectedTables: TableStructure[] = [];
  private extractedTextItems: TextItem[] = [];

  constructor() {
    this.phiDetector = new PHIDetector();
  }

  public async processFile(
    file: File, 
    settings: DetectionSettings,
    onProgress?: (progress: number, step: string) => void
  ): Promise<ProcessedDocumentWithTables> {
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

      onProgress?.(60, 'Detecting PHI/PII with table awareness...');

      // Use table-aware detection if tables were found
      const detectedItems = this.detectedTables.length > 0 
        ? this.phiDetector.detectPHIWithTables(extractedText, settings, this.detectedTables)
        : this.phiDetector.detectPHI(extractedText, settings);
      
      onProgress?.(80, 'Redacting sensitive information while preserving table structure...');

      // Use structure-aware redaction
      const redactedText = this.phiDetector.redactTextWithTables(extractedText, detectedItems, this.detectedTables);

      onProgress?.(90, 'Improving text formatting...');
      
      // Apply paragraph flow improvements to both original and redacted text
      const formattedOriginalText = this.improveTextFormatting(extractedText);
      const formattedRedactedText = this.improveTextFormatting(redactedText);

      onProgress?.(100, 'Processing complete');

      // Generate table-aware text versions
      const originalTextWithTables = this.detectedTables.length > 0 
        ? this.reconstructTextWithTables(this.extractedTextItems, this.detectedTables)
        : formattedOriginalText;
      
      const redactedTextWithTables = this.detectedTables.length > 0 
        ? this.applyStructureAwareRedaction(this.extractedTextItems, this.detectedTables, detectedItems)
        : formattedRedactedText;

      return {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        originalText: formattedOriginalText,
        redactedText: formattedRedactedText,
        detectedItems,
        tables: this.detectedTables,
        originalTextWithTables,
        redactedTextWithTables,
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
      // Reset table detection and text items for new file
      this.detectedTables = [];
      this.extractedTextItems = [];
      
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
      
      // Process text items with positioning data for table detection
      let textItems: TextItem[] = textContent.items.map((item: any) => ({
        text: item.str || '',
        x: item.transform ? item.transform[4] : 0,     // X position
        y: item.transform ? item.transform[5] : 0,     // Y position  
        width: item.width || 0,
        height: item.height || 0,
        hasEOL: item.hasEOL || false
      }))
      .filter(item => item.text.trim().length > 0); // Remove empty items
      
      // Split text items that contain section headers
      textItems = this.splitSectionHeaders(textItems);
      
      // Detect tables in this page and store them
      const pageTables = this.detectTables(textItems);
      this.detectedTables.push(...pageTables);
      
      // Reconstruct text with preserved table structure
      const pageText = this.reconstructTextWithTables(textItems, pageTables);
      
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

  // Split text items that contain section headers
  private splitSectionHeaders(textItems: TextItem[]): TextItem[] {
    const result: TextItem[] = [];
    const sectionHeaders = [
      'REFERRAL INFORMATION',
      'ASSESSMENT PROCEDURES',
      'ASSESSMENT FINDINGS', 
      'BACKGROUND INFORMATION',
      'SUMMARY AND RECOMMENDATIONS',
      'BEHAVIORAL OBSERVATIONS',
      'TEST RESULTS',
      'COGNITIVE ASSESSMENT',
      'ACADEMIC ASSESSMENT',
      'SOCIAL-EMOTIONAL ASSESSMENT',
      'EXECUTIVE FUNCTIONING',
      'LANGUAGE DEVELOPMENT',
      'DIAGNOSTIC IMPRESSIONS',
      'RECOMMENDATIONS'
    ];
    
    for (const item of textItems) {
      let processedText = item.text;
      let hasHeader = false;
      let splits: { text: string; yOffset: number }[] = [];
      
      // Check if text contains any section headers (anywhere in the text)
      for (const header of sectionHeaders) {
        const index = processedText.indexOf(header);
        if (index >= 0) {
          hasHeader = true;
          
          if (index === 0) {
            // Header at start
            splits.push({ text: header, yOffset: 0 });
            const remainder = processedText.substring(header.length).trim();
            if (remainder) {
              splits.push({ text: remainder, yOffset: -0.1 });
            }
          } else {
            // Header in middle - split into before, header, and after
            const before = processedText.substring(0, index).trim();
            const after = processedText.substring(index + header.length).trim();
            
            if (before) {
              splits.push({ text: before, yOffset: 0.1 });
            }
            splits.push({ text: header, yOffset: 0 });
            if (after) {
              splits.push({ text: after, yOffset: -0.1 });
            }
          }
          break; // Only process first header found
        }
      }
      
      if (hasHeader && splits.length > 0) {
        // Add all split parts
        for (const split of splits) {
          result.push({
            ...item,
            text: split.text,
            y: item.y + split.yOffset
          });
        }
      } else {
        // No header found, add original item
        result.push(item);
      }
    }
    
    return result;
  }
  
  // Extract section header from text if present
  private extractSectionHeader(text: string): { header: string; remainder: string } | null {
    // Common section headers
    const sectionHeaders = [
      'REFERRAL INFORMATION',
      'ASSESSMENT PROCEDURES', 
      'ASSESSMENT FINDINGS',
      'BACKGROUND INFORMATION',
      'SUMMARY AND RECOMMENDATIONS',
      'BEHAVIORAL OBSERVATIONS',
      'TEST RESULTS',
      'COGNITIVE ASSESSMENT',
      'ACADEMIC ASSESSMENT',
      'SOCIAL-EMOTIONAL ASSESSMENT',
      'EXECUTIVE FUNCTIONING',
      'LANGUAGE DEVELOPMENT',
      'DIAGNOSTIC IMPRESSIONS',
      'RECOMMENDATIONS'
    ];
    
    // First check if text starts with a known section header
    for (const header of sectionHeaders) {
      if (text.startsWith(header)) {
        return {
          header: header,
          remainder: text.substring(header.length).trim()
        };
      }
    }
    
    // Then check if text contains a section header anywhere (common in PDF extraction)
    for (const header of sectionHeaders) {
      const index = text.indexOf(header);
      if (index > 0) {
        // Header found in middle of text
        // Return null here - we'll handle this in splitSectionHeaders differently
        return null;
      }
    }
    
    // Check for all-caps headers at the beginning of text
    const allCapsMatch = text.match(/^([A-Z][A-Z\s\-]{4,50})\s+([A-Z][a-z].*)/);
    if (allCapsMatch) {
      const potentialHeader = allCapsMatch[1].trim();
      const remainder = allCapsMatch[2];
      
      // Verify it looks like a real header (not abbreviations)
      if (potentialHeader.split(' ').length <= 5 && !potentialHeader.includes('WISC')) {
        return {
          header: potentialHeader,
          remainder: remainder
        };
      }
    }
    
    return null;
  }
  
  // Helper method to determine if text is a section header
  private isSectionHeader(text: string): boolean {
    // Common section headers in reports
    const sectionHeaders = [
      'REFERRAL INFORMATION',
      'ASSESSMENT PROCEDURES',
      'ASSESSMENT FINDINGS',
      'BACKGROUND INFORMATION',
      'SUMMARY AND RECOMMENDATIONS',
      'BEHAVIORAL OBSERVATIONS',
      'TEST RESULTS',
      'COGNITIVE ASSESSMENT',
      'ACADEMIC ASSESSMENT',
      'SOCIAL-EMOTIONAL ASSESSMENT',
      'EXECUTIVE FUNCTIONING',
      'LANGUAGE DEVELOPMENT',
      'DIAGNOSTIC IMPRESSIONS',
      'RECOMMENDATIONS'
    ];
    
    const upperText = text.toUpperCase().trim();
    
    // Check exact matches or if text starts with a section header
    for (const header of sectionHeaders) {
      if (upperText === header || upperText.startsWith(header)) {
        return true;
      }
    }
    
    // Check if text is all caps and reasonable length for a header
    if (upperText === text.trim() && 
        text.length > 5 && 
        text.length < 60 &&
        !text.includes('[REDACTED]') &&
        !text.includes('DOB:') &&
        text.split(' ').length <= 5) {
      return true;
    }
    
    return false;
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

  // Enhanced table detection using coordinate clustering
  private detectTables(textItems: TextItem[]): TableStructure[] {
    if (textItems.length === 0) return [];

    const tables: TableStructure[] = [];
    const usedItems = new Set<number>();
    
    // Group items by approximate Y position (rows)
    const rowGroups = this.groupItemsByRows(textItems);
    
    // Also detect score tables (numeric data arranged in columns)
    const scoreTables = this.detectScoreTables(rowGroups);
    tables.push(...scoreTables);
    
    // Mark score table items as used
    for (const table of scoreTables) {
      for (const cell of table.cells) {
        usedItems.add(cell.originalIndex);
      }
    }
    
    // Find potential table regions by looking for multiple rows with similar column patterns
    for (let i = 0; i < rowGroups.length - 1; i++) {
      if (usedItems.has(i)) continue;
      
      const currentRow = rowGroups[i];
      const tableCandidate = this.analyzeTableCandidate(rowGroups, i, usedItems);
      
      if (tableCandidate && tableCandidate.confidence > 0.85) {
        // Additional validation: check for consistent column spacing and table-like structure
        const hasConsistentSpacing = this.validateTableSpacing(tableCandidate);
        const hasTableStructure = this.validateTableStructure(rowGroups, i, tableCandidate);
        
        // Accept table if it has BOTH consistent spacing AND clear table structure (stricter validation)
        if (hasConsistentSpacing && hasTableStructure) {
          tables.push(tableCandidate);
          // Mark used rows
          for (const cell of tableCandidate.cells) {
            usedItems.add(cell.originalIndex);
          }
        }
      }
    }
    
    return tables;
  }

  // Detect score tables (numeric data with consistent patterns)
  private detectScoreTables(rowGroups: TextItem[][]): TableStructure[] {
    const tables: TableStructure[] = [];
    
    for (let i = 0; i < rowGroups.length; i++) {
      const row = rowGroups[i];
      
      // More strict score pattern - require multiple score-like elements, not just any numbers
      const scoreElements = row.filter(item => {
        const text = item.text.trim();
        // Look for specific score patterns
        return /^\d+-\d+$/.test(text) || // Range like 95-110
               (/^\d+$/.test(text) && parseInt(text) >= 0 && parseInt(text) <= 200) || // Score numbers (0-200 range)
               /^\d+\s*(st|nd|rd|th)$/.test(text) || // Percentiles
               /^(Average|Superior|Below Average|Low|High|Very High|Very Low)$/i.test(text); // Score labels
      });
      
      // Require at least 2 score elements per row and majority of items to be score-related
      const hasStrongScorePattern = scoreElements.length >= 2 && scoreElements.length >= row.length * 0.5;
      
      if (hasStrongScorePattern && row.length >= 3) {
        // Try to build a table from this and subsequent rows
        const scoreTable = this.buildScoreTable(rowGroups, i);
        if (scoreTable && scoreTable.rows >= 3) {
          tables.push(scoreTable);
        }
      }
    }
    
    return tables;
  }
  
  // Build a score table from detected numeric rows
  private buildScoreTable(rowGroups: TextItem[][], startIdx: number): TableStructure | null {
    const tableCells: TableCell[] = [];
    let rowCount = 0;
    let maxColumns = 0;
    
    // Collect rows that look like part of the same score table
    for (let rowIdx = startIdx; rowIdx < Math.min(startIdx + 10, rowGroups.length); rowIdx++) {
      const row = rowGroups[rowIdx];
      
      // Check if this row continues the table pattern - require strong score indicators
      const scoreElements = row.filter(item => {
        const text = item.text.trim();
        return /^\d+-\d+$/.test(text) || // Range
               (/^\d+$/.test(text) && parseInt(text) >= 0 && parseInt(text) <= 200) || // Score numbers
               /^\d+\s*(st|nd|rd|th)$/.test(text) || // Percentiles
               /^(Average|Superior|Below Average|Low|High|Very High|Very Low)$/i.test(text); // Score labels
      });
      const isScoreRow = scoreElements.length >= 2 && scoreElements.length >= row.length * 0.4;
      
      if (!isScoreRow && rowCount > 0) {
        // Stop if we hit a non-score row after starting
        break;
      }
      
      if (isScoreRow) {
        // Add cells from this row
        for (let colIdx = 0; colIdx < row.length; colIdx++) {
          const item = row[colIdx];
          tableCells.push({
            text: item.text,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            row: rowCount,
            column: colIdx,
            originalIndex: rowIdx
          });
        }
        maxColumns = Math.max(maxColumns, row.length);
        rowCount++;
      }
    }
    
    // Require at least 3 rows for score tables - balanced to catch real assessment tables
    if (rowCount < 3 || maxColumns < 3) return null;
    
    // Calculate bounds
    const allX = tableCells.map(cell => cell.x);
    const allY = tableCells.map(cell => cell.y);
    const allRightEdges = tableCells.map(cell => cell.x + cell.width);
    const allBottomEdges = tableCells.map(cell => cell.y + cell.height);
    
    return {
      cells: tableCells,
      rows: rowCount,
      columns: maxColumns,
      bounds: {
        x: Math.min(...allX),
        y: Math.max(...allY),
        width: Math.max(...allRightEdges) - Math.min(...allX),
        height: Math.max(...allY) - Math.min(...allBottomEdges)
      },
      confidence: 0.8
    };
  }
  
  // Group text items by rows using Y-coordinate clustering
  private groupItemsByRows(textItems: TextItem[]): TextItem[][] {
    const tolerance = 8; // Y position tolerance for same row
    const groups: TextItem[][] = [];
    
    // Sort by Y position (top to bottom)
    const sortedItems = [...textItems].sort((a, b) => b.y - a.y);
    
    for (const item of sortedItems) {
      let addedToGroup = false;
      
      // Try to add to existing group
      for (const group of groups) {
        if (Math.abs(group[0].y - item.y) <= tolerance) {
          group.push(item);
          addedToGroup = true;
          break;
        }
      }
      
      // Create new group if needed
      if (!addedToGroup) {
        groups.push([item]);
      }
    }
    
    // Sort items within each group by X position (left to right)
    return groups.map(group => group.sort((a, b) => a.x - b.x));
  }

  // Analyze a potential table starting from a given row
  private analyzeTableCandidate(rowGroups: TextItem[][], startIdx: number, usedItems: Set<number>): TableStructure | null {
    if (startIdx >= rowGroups.length - 1) return null;
    
    const firstRow = rowGroups[startIdx];
    if (firstRow.length < 3) return null; // Need at least 3 columns for a table
    
    // Extract column positions from first row
    const columnPositions = firstRow.map(item => item.x).sort((a, b) => a - b);
    const columnTolerance = 15; // Tolerance for column alignment
    
    const tableCells: TableCell[] = [];
    let rowCount = 0;
    let confidence = 0;
    
    // Analyze subsequent rows to see if they match the column pattern
    for (let rowIdx = startIdx; rowIdx < Math.min(startIdx + 10, rowGroups.length); rowIdx++) {
      if (usedItems.has(rowIdx)) break;
      
      const currentRow = rowGroups[rowIdx];
      const alignedColumns = this.alignItemsToColumns(currentRow, columnPositions, columnTolerance);
      
      if (alignedColumns.length === 0) break; // No alignment found
      
      // Add cells from this row
      for (let colIdx = 0; colIdx < alignedColumns.length; colIdx++) {
        const item = alignedColumns[colIdx];
        if (item) {
          tableCells.push({
            text: item.text,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            row: rowCount,
            column: colIdx,
            originalIndex: rowIdx
          });
        }
      }
      
      rowCount++;
      
      // Calculate confidence based on how well this row aligns
      const alignmentScore = alignedColumns.filter(item => item !== null).length / columnPositions.length;
      confidence += alignmentScore;
    }
    
    // Require at least 3 rows and very high confidence to avoid false positives
    // Balanced approach: catch real tables (including shorter assessment tables) while avoiding false positives
    if (rowCount < 3 || confidence / rowCount < 0.85) return null;
    
    // Calculate table bounds
    const allX = tableCells.map(cell => cell.x);
    const allY = tableCells.map(cell => cell.y);
    const allRightEdges = tableCells.map(cell => cell.x + cell.width);
    const allBottomEdges = tableCells.map(cell => cell.y + cell.height);
    
    const bounds = {
      x: Math.min(...allX),
      y: Math.max(...allY), // PDF coordinates are bottom-up
      width: Math.max(...allRightEdges) - Math.min(...allX),
      height: Math.max(...allY) - Math.min(...allBottomEdges)
    };
    
    return {
      cells: tableCells,
      rows: rowCount,
      columns: columnPositions.length,
      bounds,
      confidence: confidence / rowCount
    };
  }

  // Validate table has table-like structure (headers, data rows, etc.)
  private validateTableStructure(rowGroups: TextItem[][], startIdx: number, table: TableStructure): boolean {
    // Check for table-like characteristics
    if (startIdx >= rowGroups.length) return false;
    
    const firstRow = rowGroups[startIdx];
    
    // Check if first row looks like headers (shorter text, consistent length)
    const avgFirstRowLength = firstRow.reduce((sum, item) => sum + item.text.length, 0) / firstRow.length;
    const hasHeaderLikeFirstRow = avgFirstRowLength < 20;
    
    // Check for numeric data in cells (common in tables)
    const hasNumericData = table.cells.some(cell => /\d+/.test(cell.text));
    
    // Check for consistent cell text lengths within columns
    const columnTextLengths: number[][] = [];
    for (let col = 0; col < table.columns; col++) {
      columnTextLengths[col] = [];
    }
    
    for (const cell of table.cells) {
      if (cell.column < columnTextLengths.length) {
        columnTextLengths[cell.column].push(cell.text.length);
      }
    }
    
    // Calculate consistency of text lengths in columns
    let consistentColumns = 0;
    for (const lengths of columnTextLengths) {
      if (lengths.length > 1) {
        const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
        const variance = lengths.reduce((sum, len) => sum + Math.pow(len - avg, 2), 0) / lengths.length;
        if (variance < 100) consistentColumns++;
      }
    }
    
    // Table should have some table-like characteristics
    const hasTableCharacteristics = 
      (hasHeaderLikeFirstRow && table.rows > 2) ||
      (hasNumericData && consistentColumns > table.columns / 2) ||
      (table.rows >= 4 && table.columns >= 3 && consistentColumns > 1);
    
    return hasTableCharacteristics;
  }
  
  // Validate table has consistent column spacing (not just random text)
  private validateTableSpacing(table: TableStructure): boolean {
    // Check if columns have consistent spacing patterns
    const columnGaps: number[] = [];
    
    // Calculate average gaps between columns
    for (let row = 0; row < Math.min(3, table.rows); row++) {
      const rowCells = table.cells.filter(c => c.row === row).sort((a, b) => a.column - b.column);
      
      for (let i = 1; i < rowCells.length; i++) {
        const gap = rowCells[i].x - (rowCells[i-1].x + rowCells[i-1].width);
        columnGaps.push(gap);
      }
    }
    
    if (columnGaps.length === 0) return false;
    
    // Calculate standard deviation of gaps
    const avgGap = columnGaps.reduce((a, b) => a + b, 0) / columnGaps.length;
    const variance = columnGaps.reduce((sum, gap) => sum + Math.pow(gap - avgGap, 2), 0) / columnGaps.length;
    const stdDev = Math.sqrt(variance);
    
    // Tables should have consistent gaps (low standard deviation)
    // Regular text will have highly variable gaps
    return stdDev < 20 && avgGap > 10; // Gaps should be consistent and meaningful
  }
  
  // Align text items to detected column positions
  private alignItemsToColumns(items: TextItem[], columnPositions: number[], tolerance: number): (TextItem | null)[] {
    const aligned: (TextItem | null)[] = new Array(columnPositions.length).fill(null);
    
    for (const item of items) {
      // Find the closest column position
      let closestColIdx = -1;
      let closestDistance = Infinity;
      
      for (let i = 0; i < columnPositions.length; i++) {
        const distance = Math.abs(item.x - columnPositions[i]);
        if (distance < tolerance && distance < closestDistance) {
          closestDistance = distance;
          closestColIdx = i;
        }
      }
      
      if (closestColIdx !== -1) {
        aligned[closestColIdx] = item;
      }
    }
    
    return aligned;
  }

  // Reconstruct text with preserved table structure
  private reconstructTextWithTables(textItems: TextItem[], tables: TableStructure[]): string {
    // If no tables detected, return normal text flow
    if (!tables || tables.length === 0) {
      return this.reconstructNormalText(textItems);
    }
    
    // Create a map of which text items belong to which table
    const itemToTableMap = new Map<number, number>();
    const processedTables = new Set<number>();
    
    // Map each text item to its table (if any)
    textItems.forEach((item, index) => {
      for (let tableIdx = 0; tableIdx < tables.length; tableIdx++) {
        const table = tables[tableIdx];
        // Check if item falls within table bounds
        if (item.x >= table.bounds.x && 
            item.x <= table.bounds.x + table.bounds.width &&
            item.y <= table.bounds.y &&
            item.y >= table.bounds.y - table.bounds.height) {
          itemToTableMap.set(index, tableIdx);
          break;
        }
      }
    });
    
    let result = '';
    const sortedItems = textItems.map((item, index) => ({ item, index }))
      .sort((a, b) => b.item.y - a.item.y); // Top to bottom
    
    let lastY = Infinity;
    let currentParagraph: string[] = [];
    let lastWasSection = false;
    
    for (const { item, index } of sortedItems) {
      const tableIdx = itemToTableMap.get(index);
      
      if (tableIdx !== undefined && !processedTables.has(tableIdx)) {
        // First item of a table - add the whole table
        if (currentParagraph.length > 0) {
          const paragraphText = currentParagraph.join(' ');
          result += paragraphText;
          result += '\n\n';
          currentParagraph = [];
        }
        
        const table = tables[tableIdx];
        result += '\n' + this.formatTableAsText(table) + '\n\n';
        processedTables.add(tableIdx);
        lastY = item.y;
        lastWasSection = false;
      } else if (tableIdx === undefined) {
        // Regular text - preserve paragraph flow
        const yGap = Math.abs(lastY - item.y);
        const isSection = this.isSectionHeader(item.text);
        
        // Handle section headers specially
        if (isSection) {
          // Add current paragraph before section
          if (currentParagraph.length > 0) {
            const paragraphText = currentParagraph.join(' ');
            result += paragraphText + '\n\n';
            currentParagraph = [];
          }
          
          // Add section header with extra spacing
          result += item.text + '\n\n';
          lastWasSection = true;
        } else if (lastWasSection) {
          // Start new paragraph after section header
          currentParagraph = [item.text];
          lastWasSection = false;
        } else if (yGap > 35) {
          // Large gap - new paragraph
          if (currentParagraph.length > 0) {
            const paragraphText = currentParagraph.join(' ');
            result += paragraphText + '\n\n';
            currentParagraph = [];
          }
          currentParagraph.push(item.text);
        } else if (yGap > 20 && this.shouldBreakParagraph(currentParagraph.join(' '), item.text, yGap)) {
          // Medium gap and looks like paragraph break
          if (currentParagraph.length > 0) {
            const paragraphText = currentParagraph.join(' ');
            result += paragraphText + '\n\n';
            currentParagraph = [];
          }
          currentParagraph.push(item.text);
        } else if (yGap > 5) {
          // Same paragraph, add to current
          currentParagraph.push(item.text);
        } else {
          // Same line
          if (currentParagraph.length > 0) {
            const lastText = currentParagraph[currentParagraph.length - 1];
            if (!lastText.endsWith(' ')) {
              currentParagraph[currentParagraph.length - 1] = lastText + ' ' + item.text;
            } else {
              currentParagraph.push(item.text);
            }
          } else {
            currentParagraph.push(item.text);
          }
        }
        
        lastY = item.y;
      }
    }
    
    // Add any remaining paragraph
    if (currentParagraph.length > 0) {
      result += currentParagraph.join(' ');
    }
    
    return result.trim();
  }

  // Format table structure as text with preserved alignment
  private formatTableAsText(table: TableStructure): string {
    const rows: string[][] = [];
    
    // Initialize empty rows
    for (let r = 0; r < table.rows; r++) {
      rows[r] = new Array(table.columns).fill('');
    }
    
    // Fill in cell data
    for (const cell of table.cells) {
      if (cell.row < rows.length && cell.column < rows[cell.row].length) {
        rows[cell.row][cell.column] = cell.text.trim();
      }
    }
    
    // Handle empty cells in first column by carrying over previous row's label if appropriate
    for (let row = 1; row < rows.length; row++) {
      if (!rows[row][0] && rows[row - 1][0]) {
        // Check if this looks like a continuation (other columns have data)
        const hasOtherData = rows[row].slice(1).some(cell => cell);
        if (hasOtherData) {
          // Leave empty for continuation rows
          rows[row][0] = '';
        }
      }
    }
    
    // Calculate column widths for alignment
    const columnWidths: number[] = new Array(table.columns).fill(5); // Minimum width
    for (let col = 0; col < table.columns; col++) {
      for (let row = 0; row < table.rows; row++) {
        if (rows[row] && rows[row][col]) {
          columnWidths[col] = Math.max(columnWidths[col], rows[row][col].length);
        }
      }
    }
    
    // Format table with clear structure
    const tableLines: string[] = [];
    const separator = '+' + columnWidths.map(w => '-'.repeat(w + 2)).join('+') + '+';
    
    // Add top border
    tableLines.push(separator);
    
    // Add rows with proper formatting
    for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
      const row = rows[rowIdx];
      const cellContents: string[] = [];
      
      for (let col = 0; col < row.length; col++) {
        const cell = row[col] || '';
        const paddedCell = ' ' + cell.padEnd(columnWidths[col], ' ') + ' ';
        cellContents.push(paddedCell);
      }
      
      tableLines.push('|' + cellContents.join('|') + '|');
      
      // Add separator after header row (first row) for better readability
      if (rowIdx === 0 && rows.length > 1) {
        tableLines.push(separator);
      }
    }
    
    // Add bottom border
    tableLines.push(separator);
    
    // Join with newlines and ensure proper line breaks
    return tableLines.join('\n');
  }

  // Apply structure-aware redaction that preserves table formatting
  private applyStructureAwareRedaction(textItems: TextItem[], tables: TableStructure[], detectedItems: any[]): string {
    // Create a map of text positions to redaction status
    const redactionMap = new Map<string, boolean>();
    
    // Mark positions that should be redacted
    for (const item of detectedItems) {
      for (let i = item.startIndex; i < item.endIndex; i++) {
        redactionMap.set(i.toString(), true);
      }
    }
    
    // Process each table while preserving structure
    const processedTables: TableStructure[] = tables.map(table => ({
      ...table,
      cells: table.cells.map(cell => {
        // Check if this cell should be redacted
        const shouldRedact = this.shouldRedactTableCell(cell.text, detectedItems);
        return {
          ...cell,
          text: shouldRedact ? '[REDACTED]' : cell.text
        };
      })
    }));
    
    // Reconstruct text with redacted table content
    return this.reconstructTextWithTables(textItems, processedTables);
  }

  // Helper method to determine if a table cell should be redacted
  private shouldRedactTableCell(cellText: string, detectedItems: any[]): boolean {
    const normalizedCellText = cellText.toLowerCase().trim();
    
    // Check if any detected item overlaps with this cell
    for (const item of detectedItems) {
      const normalizedItemText = item.text.toLowerCase().trim();
      if (normalizedCellText.includes(normalizedItemText) || 
          normalizedItemText.includes(normalizedCellText)) {
        return true;
      }
    }
    
    return false;
  }
  
  // Reconstruct normal text flow for non-table content
  private reconstructNormalText(textItems: TextItem[]): string {
    const sortedItems = [...textItems].sort((a, b) => {
      const yDiff = b.y - a.y; // Top to bottom
      if (Math.abs(yDiff) < 5) {
        return a.x - b.x; // Left to right for same line
      }
      return yDiff;
    });
    
    let result = '';
    let lastY = Infinity;
    let currentLine: string[] = [];
    let lastWasSection = false;
    
    for (const item of sortedItems) {
      const yGap = Math.abs(lastY - item.y);
      const isSection = this.isSectionHeader(item.text);
      
      if (yGap > 5) {
        // New line
        if (currentLine.length > 0) {
          const lineText = currentLine.join(' ');
          const lineIsSection = this.isSectionHeader(lineText);
          
          if (lineIsSection) {
            // Section header - add with extra spacing
            result += (result.length > 0 ? '\n\n' : '') + lineText + '\n\n';
            lastWasSection = true;
          } else if (lastWasSection) {
            // First line after section
            result += lineText;
            lastWasSection = false;
          } else if (yGap > 35 || this.shouldBreakParagraph(result, lineText, yGap)) {
            // Paragraph break
            result += (result.length > 0 ? '\n\n' : '') + lineText;
          } else {
            // Continue same paragraph
            result += (result.length > 0 ? ' ' : '') + lineText;
          }
        }
        currentLine = [item.text];
      } else {
        // Same line
        currentLine.push(item.text);
      }
      
      lastY = item.y;
    }
    
    // Add remaining line
    if (currentLine.length > 0) {
      const lineText = currentLine.join(' ');
      if (this.isSectionHeader(lineText)) {
        result += (result.length > 0 ? '\n\n' : '') + lineText;
      } else {
        result += (result.length > 0 ? ' ' : '') + lineText;
      }
    }
    
    return result.trim();
  }
}
