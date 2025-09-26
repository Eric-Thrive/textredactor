import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Check, 
  X, 
  FileText, 
  Download, 
  Highlighter,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb } from 'pdf-lib';
import { PHIDetector } from '@/lib/phi-detector';
import { DetectionSettings, DetectedItem } from '@/types/document';
import { useToast } from '@/hooks/use-toast';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';

// Type fixes for PDF.js
const pdfjsUtil = (pdfjsLib as any).Util;

interface VisualPDFEditorProps {
  file: File;
  settings: DetectionSettings;
  onExport: (pdfBytes: Uint8Array) => void;
}

interface Redaction {
  id: string;
  text: string;
  page: number;
  bounds: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  type: 'auto' | 'manual';
  category?: string;
  status: 'pending' | 'approved' | 'rejected';
}

export function VisualPDFEditor({ file, settings, onExport }: VisualPDFEditorProps) {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const highlightLayerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.0);
  const [redactions, setRedactions] = useState<Redaction[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showRedactions, setShowRedactions] = useState(true);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selection, setSelection] = useState<any>(null);

  const phiDetector = new PHIDetector();

  // Load PDF document
  useEffect(() => {
    const loadPDF = async () => {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        setPdfDoc(pdf);
        setTotalPages(pdf.numPages);
      } catch (error) {
        toast({
          title: 'Error loading PDF',
          description: 'Failed to load the PDF document.',
          variant: 'destructive'
        });
      }
    };
    
    loadPDF();
  }, [file, toast]);

  // Render current page
  const renderPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current) return;

    setIsProcessing(true);
    try {
      const page = await pdfDoc.getPage(currentPage);
      const viewport = page.getViewport({ scale });
      
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };

      await page.render(renderContext as any).promise;

      // Extract text and create text layer
      await createTextLayer(page, viewport);
      
      // Auto-detect PHI if on first render
      if (redactions.length === 0) {
        await detectPHI(page, viewport);
      } else {
        // Re-render existing redactions
        renderHighlights();
      }
    } catch (error) {
      console.error('Error rendering page:', error);
    } finally {
      setIsProcessing(false);
    }
  }, [pdfDoc, currentPage, scale, redactions.length]);

  // Create text layer for selection
  const createTextLayer = async (page: any, viewport: any) => {
    if (!textLayerRef.current) return;

    const textContent = await page.getTextContent();
    textLayerRef.current.innerHTML = '';
    textLayerRef.current.style.width = `${viewport.width}px`;
    textLayerRef.current.style.height = `${viewport.height}px`;

    textContent.items.forEach((item: any) => {
      const span = document.createElement('span');
      span.textContent = item.str;
      span.style.position = 'absolute';
      
      // Calculate position using transform matrix
      const tx = pdfjsUtil.transform(viewport.transform, item.transform);
      span.style.left = `${tx[4]}px`;
      span.style.top = `${viewport.height - tx[5] - item.height}px`;
      span.style.fontSize = `${item.height}px`;
      span.style.fontFamily = item.fontName || 'sans-serif';
      span.dataset.originalText = item.str;
      
      textLayerRef.current?.appendChild(span);
    });
  };

  // Detect PHI in text
  const detectPHI = async (page: any, viewport: any) => {
    const textContent = await page.getTextContent();
    const detectedRedactions: Redaction[] = [];

    for (const item of textContent.items) {
      const detectedItems = phiDetector.detectPHI(item.str, settings);
      
      for (const detected of detectedItems) {
        const tx = pdfjsUtil.transform(viewport.transform, item.transform);
        
        // Calculate bounds for the detected text portion
        const textWidth = (detected.endIndex - detected.startIndex) / item.str.length * item.width;
        const startOffset = detected.startIndex / item.str.length * item.width;
        
        detectedRedactions.push({
          id: `auto-${Date.now()}-${Math.random()}`,
          text: detected.text,
          page: currentPage,
          bounds: {
            left: tx[4] + startOffset,
            top: viewport.height - tx[5] - item.height,
            width: textWidth,
            height: item.height
          },
          type: 'auto',
          category: detected.type,
          status: 'pending'
        });
      }
    }

    setRedactions(prev => [...prev, ...detectedRedactions]);
  };

  // Render highlight overlays
  const renderHighlights = useCallback(() => {
    if (!highlightLayerRef.current) return;

    highlightLayerRef.current.innerHTML = '';

    redactions
      .filter(r => r.page === currentPage && r.status !== 'rejected')
      .forEach(redaction => {
        const div = document.createElement('div');
        div.className = 'absolute pointer-events-none transition-all';
        div.style.left = `${redaction.bounds.left}px`;
        div.style.top = `${redaction.bounds.top}px`;
        div.style.width = `${redaction.bounds.width}px`;
        div.style.height = `${redaction.bounds.height}px`;
        
        if (redaction.status === 'approved') {
          div.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
        } else if (redaction.type === 'auto') {
          div.style.backgroundColor = 'rgba(255, 235, 59, 0.4)';
        } else {
          div.style.backgroundColor = 'rgba(255, 152, 0, 0.4)';
        }
        
        highlightLayerRef.current?.appendChild(div);
      });
  }, [redactions, currentPage]);

  // Handle text selection
  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    const text = selection.toString().trim();
    
    if (text.length > 0) {
      const rect = range.getBoundingClientRect();
      const containerRect = containerRef.current?.getBoundingClientRect();
      
      if (containerRect) {
        const newRedaction: Redaction = {
          id: `manual-${Date.now()}`,
          text: text,
          page: currentPage,
          bounds: {
            left: rect.left - containerRect.left,
            top: rect.top - containerRect.top,
            width: rect.width,
            height: rect.height
          },
          type: 'manual',
          status: 'pending'
        };
        
        setRedactions(prev => [...prev, newRedaction]);
        selection.removeAllRanges();
      }
    }
  }, [currentPage]);

  // Update redaction status
  const updateRedactionStatus = (id: string, status: 'pending' | 'approved' | 'rejected') => {
    setRedactions(prev => 
      prev.map(r => r.id === id ? { ...r, status } : r)
    );
  };

  // Apply final redactions and export
  const handleExport = async () => {
    setIsProcessing(true);
    try {
      // Get approved redactions
      const approvedRedactions = redactions.filter(r => r.status === 'approved');
      
      if (approvedRedactions.length === 0) {
        toast({
          title: 'No redactions to apply',
          description: 'Please approve some redactions before exporting.',
        });
        return;
      }

      toast({
        title: 'Export started',
        description: `Applying ${approvedRedactions.length} redactions...`,
      });

      // Load the original PDF into pdf-lib
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const pages = pdfDoc.getPages();

      // Apply black rectangles for each approved redaction
      for (const redaction of approvedRedactions) {
        const pageIndex = redaction.page - 1;
        if (pageIndex >= 0 && pageIndex < pages.length) {
          const page = pages[pageIndex];
          const { height } = page.getSize();
          
          // Convert coordinates (PDF coordinate system has origin at bottom-left)
          // We need to invert the Y coordinate
          const pdfY = height - redaction.bounds.top - redaction.bounds.height;
          
          // Draw black rectangle over the text
          page.drawRectangle({
            x: redaction.bounds.left / scale, // Account for zoom
            y: pdfY / scale,
            width: redaction.bounds.width / scale,
            height: redaction.bounds.height / scale,
            color: rgb(0, 0, 0),
          });
        }
      }

      // Save the redacted PDF
      const pdfBytes = await pdfDoc.save();
      onExport(pdfBytes);
      
      toast({
        title: 'Export successful',
        description: 'The redacted PDF has been prepared for download.',
      });
      
    } catch (error) {
      console.error('Export error:', error);
      toast({
        title: 'Export failed',
        description: 'Failed to export the redacted PDF. Please try again.',
        variant: 'destructive'
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Render page when dependencies change
  useEffect(() => {
    renderPage();
  }, [renderPage]);

  // Re-render highlights when redactions change
  useEffect(() => {
    renderHighlights();
  }, [renderHighlights]);

  return (
    <div className="flex gap-4 h-[calc(100vh-200px)]">
      {/* Main PDF Viewer */}
      <Card className="flex-1 overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Visual PDF Editor</CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowRedactions(!showRedactions)}
                data-testid="button-toggle-highlights"
              >
                {showRedactions ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                <span className="ml-2">{showRedactions ? 'Hide' : 'Show'} Highlights</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScale(scale - 0.25)}
                disabled={scale <= 0.5}
                data-testid="button-zoom-out"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-sm px-2">{Math.round(scale * 100)}%</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScale(scale + 0.25)}
                disabled={scale >= 2}
                data-testid="button-zoom-in"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="relative overflow-auto h-full bg-gray-100 rounded-lg">
            <div 
              ref={containerRef}
              className="relative inline-block"
              onMouseUp={handleMouseUp}
            >
              <canvas
                ref={canvasRef}
                className="block"
                data-testid="pdf-canvas"
              />
              <div
                ref={textLayerRef}
                className="absolute top-0 left-0 opacity-0 select-text"
                style={{ cursor: 'text' }}
                data-testid="text-layer"
              />
              {showRedactions && (
                <div
                  ref={highlightLayerRef}
                  className="absolute top-0 left-0 pointer-events-none"
                  data-testid="highlight-layer"
                />
              )}
            </div>
          </div>
          
          {/* Page Navigation */}
          <div className="flex items-center justify-center gap-4 mt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              data-testid="button-prev-page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              data-testid="button-next-page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Redaction Management Panel */}
      <Card className="w-96">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">Redaction Manager</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <Tabs defaultValue="pending" className="h-full">
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="pending" data-testid="tab-pending">
                Pending ({redactions.filter(r => r.status === 'pending').length})
              </TabsTrigger>
              <TabsTrigger value="approved" data-testid="tab-approved">
                Approved ({redactions.filter(r => r.status === 'approved').length})
              </TabsTrigger>
              <TabsTrigger value="rejected" data-testid="tab-rejected">
                Rejected ({redactions.filter(r => r.status === 'rejected').length})
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="pending" className="mt-4">
              <ScrollArea className="h-[calc(100vh-400px)]">
                <div className="space-y-2">
                  {redactions
                    .filter(r => r.status === 'pending')
                    .map(redaction => (
                      <div key={redaction.id} className="p-3 border rounded-lg">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="text-sm font-mono">{redaction.text}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge variant={redaction.type === 'auto' ? 'default' : 'secondary'}>
                                {redaction.type}
                              </Badge>
                              {redaction.category && (
                                <Badge variant="outline">{redaction.category}</Badge>
                              )}
                              <span className="text-xs text-muted-foreground">
                                Page {redaction.page}
                              </span>
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => updateRedactionStatus(redaction.id, 'approved')}
                              data-testid={`button-approve-${redaction.id}`}
                            >
                              <Check className="h-4 w-4 text-green-600" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => updateRedactionStatus(redaction.id, 'rejected')}
                              data-testid={`button-reject-${redaction.id}`}
                            >
                              <X className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </ScrollArea>
            </TabsContent>
            
            <TabsContent value="approved" className="mt-4">
              <ScrollArea className="h-[calc(100vh-400px)]">
                <div className="space-y-2">
                  {redactions
                    .filter(r => r.status === 'approved')
                    .map(redaction => (
                      <div key={redaction.id} className="p-3 border rounded-lg bg-green-50">
                        <p className="text-sm font-mono">{redaction.text}</p>
                        <div className="flex items-center justify-between mt-1">
                          <Badge variant="default" className="bg-green-600">Approved</Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => updateRedactionStatus(redaction.id, 'pending')}
                            data-testid={`button-undo-${redaction.id}`}
                          >
                            Undo
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              </ScrollArea>
            </TabsContent>
            
            <TabsContent value="rejected" className="mt-4">
              <ScrollArea className="h-[calc(100vh-400px)]">
                <div className="space-y-2">
                  {redactions
                    .filter(r => r.status === 'rejected')
                    .map(redaction => (
                      <div key={redaction.id} className="p-3 border rounded-lg bg-red-50">
                        <p className="text-sm font-mono">{redaction.text}</p>
                        <div className="flex items-center justify-between mt-1">
                          <Badge variant="destructive">Rejected</Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => updateRedactionStatus(redaction.id, 'pending')}
                            data-testid={`button-restore-${redaction.id}`}
                          >
                            Restore
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
          
          {/* Export Button */}
          <div className="mt-4 pt-4 border-t">
            <Button
              className="w-full"
              onClick={handleExport}
              disabled={isProcessing || redactions.filter(r => r.status === 'approved').length === 0}
              data-testid="button-export-pdf"
            >
              <Download className="mr-2 h-4 w-4" />
              Export Redacted PDF ({redactions.filter(r => r.status === 'approved').length} redactions)
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}