import React, { useState } from 'react';
import { Shield, Lock, GraduationCap, ArrowLeft, Eye, FileText, Github } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'wouter';
import { RedactionQuestionnaire } from '@/components/redaction-questionnaire';
import { FileUpload } from '@/components/file-upload';
import { DetectionSettingsComponent } from '@/components/detection-settings';
import { DocumentComparison } from '@/components/document-comparison';
import { ExportSection } from '@/components/export-section';
import { VisualPDFEditor } from '@/components/visual-pdf-editor';
import { DocumentProcessor } from '@/lib/document-processor';
import { DetectionSettings, ProcessedDocument, ProcessedDocumentWithTables, ProcessingStatus, PHICategory, FERPACategory } from '@/types/document';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processedDocument, setProcessedDocument] = useState<ProcessedDocument | ProcessedDocumentWithTables | null>(null);
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>({
    isProcessing: false,
    step: '',
    progress: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<'text' | 'visual'>('text');
  const [showVisualEditor, setShowVisualEditor] = useState(false);
  const [detectionSettings, setDetectionSettings] = useState<DetectionSettings>({
    hipaaCategories: new Set<PHICategory>(['names', 'addresses', 'dates', 'phone', 'email', 'ssn', 'medical']),
    ferpaCategories: new Set<FERPACategory>(['student-id', 'institutions', 'grades', 'parent-info']),
    customNames: [],
    firstNames: [],
    lastNames: [],
    customTerms: [],
    schoolNames: [],
    teacherNames: [],
    preserveAssessments: true,
    customWhitelist: [],
    caseSensitive: false,
    questionnaireCompleted: false,
  });

  const { toast } = useToast();
  const documentProcessor = new DocumentProcessor();

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
    setProcessedDocument(null);
    setError(null);
    // Enable visual editor option for PDFs
    if (file.type === 'application/pdf') {
      setShowVisualEditor(false); // Reset visual editor state
    }
  };

  const handleFileError = (error: string) => {
    setError(error);
    setSelectedFile(null);
    setProcessedDocument(null);
  };

  const handleFileRemove = () => {
    setSelectedFile(null);
    setProcessedDocument(null);
    setError(null);
    setShowVisualEditor(false);
  };

  const handleQuestionnaireComplete = (newSettings: DetectionSettings) => {
    setDetectionSettings(newSettings);
    toast({
      title: "Configuration Complete",
      description: "Your redaction settings have been saved. You can now upload documents for processing.",
    });
  };

  const handleBackToQuestionnaire = () => {
    setDetectionSettings(prev => ({ ...prev, questionnaireCompleted: false }));
    setSelectedFile(null);
    setProcessedDocument(null);
    setError(null);
    setShowVisualEditor(false);
  };

  const handleStartProcessing = async () => {
    if (!selectedFile) return;
    
    // For PDFs with visual mode, show the visual editor
    if (selectedFile.type === 'application/pdf' && editorMode === 'visual') {
      setShowVisualEditor(true);
      return;
    }

    setError(null);
    setProcessingStatus({
      isProcessing: true,
      step: 'Initializing...',
      progress: 0,
    });

    try {
      const document = await documentProcessor.processFile(
        selectedFile,
        detectionSettings,
        (progress, step) => {
          setProcessingStatus({
            isProcessing: true,
            step,
            progress,
          });
        }
      );

      setProcessedDocument(document);
      setProcessingStatus({
        isProcessing: false,
        step: 'Complete',
        progress: 100,
      });

      toast({
        title: "Processing Complete",
        description: `Successfully redacted ${document.detectedItems.length} PHI/PII items`,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
      setError(errorMessage);
      setProcessingStatus({
        isProcessing: false,
        step: '',
        progress: 0,
      });

      toast({
        title: "Processing Failed",
        description: errorMessage,
        variant: "destructive",
      });
    }
  };

  const handleVisualEditorExport = (pdfBytes: Uint8Array) => {
    // Download the redacted PDF
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedFile?.name.replace(/\.pdf$/i, '')}_redacted.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    
    toast({
      title: 'Download Started',
      description: 'Your redacted PDF is being downloaded.',
    });
  };

  const canProcess = selectedFile && !processingStatus.isProcessing &&
    (detectionSettings.hipaaCategories.size > 0 || detectionSettings.ferpaCategories.size > 0);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <div className="bg-primary p-2 rounded-lg">
                <Shield className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold text-foreground">PHI/PII Redaction Tool</h1>
                <p className="text-sm text-muted-foreground">HIPAA & FERPA Compliant Document Processing</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="bg-muted px-3 py-1 rounded-full">
                <span className="text-xs font-medium text-muted-foreground flex items-center">
                  <Lock className="mr-1 h-3 w-3" />
                  Session Only - No Data Stored
                </span>
              </div>
              <Link href="/github-setup">
                <Button variant="outline" size="sm" data-testid="button-github-setup">
                  <Github className="mr-2 h-4 w-4" />
                  GitHub Setup
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!detectionSettings.questionnaireCompleted ? (
          /* Questionnaire Phase */
          <RedactionQuestionnaire onComplete={handleQuestionnaireComplete} />
        ) : (
          /* Main Application Phase */
          <>
            {/* Configuration Header */}
            <div className="mb-6 p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-green-600" />
                  <span className="font-medium text-green-800 dark:text-green-200">
                    Configuration Complete
                  </span>
                </div>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleBackToQuestionnaire}
                  data-testid="button-back-to-questionnaire"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Modify Settings
                </Button>
              </div>
              <p className="text-sm text-green-700 dark:text-green-300 mt-1">
                {detectionSettings.customNames.length + detectionSettings.teacherNames.length} names, {detectionSettings.schoolNames.length} schools configured
              </p>
            </div>

            {/* File Upload Section */}
            <section className="mb-8">
              <FileUpload
                onFileSelect={handleFileSelect}
                onFileRemove={handleFileRemove}
                onError={handleFileError}
                selectedFile={selectedFile}
                processingStatus={processingStatus}
                error={error}
              />
            </section>

            {/* Editor Mode Selection for PDFs */}
            {selectedFile && selectedFile.type === 'application/pdf' && !showVisualEditor && (
              <section className="mb-8">
                <Card>
                  <CardHeader>
                    <CardTitle>Processing Mode</CardTitle>
                    <CardDescription>
                      Choose how to process your PDF document
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <RadioGroup value={editorMode} onValueChange={(value: 'text' | 'visual') => setEditorMode(value)}>
                      <div className="flex flex-col space-y-4">
                        <div className="flex items-start space-x-3">
                          <RadioGroupItem value="text" id="text-mode" />
                          <div className="flex-1">
                            <Label htmlFor="text-mode" className="flex items-center gap-2 cursor-pointer">
                              <FileText className="h-4 w-4" />
                              <span className="font-medium">Text-based Processing</span>
                            </Label>
                            <p className="text-sm text-muted-foreground mt-1">
                              Extracts text from the PDF and redacts sensitive information. Fast and efficient, but loses formatting.
                            </p>
                          </div>
                        </div>
                        <div className="flex items-start space-x-3">
                          <RadioGroupItem value="visual" id="visual-mode" />
                          <div className="flex-1">
                            <Label htmlFor="visual-mode" className="flex items-center gap-2 cursor-pointer">
                              <Eye className="h-4 w-4" />
                              <span className="font-medium">Visual Processing</span>
                            </Label>
                            <p className="text-sm text-muted-foreground mt-1">
                              Preserves the original formatting, tables, and layout. Allows interactive review and manual selection.
                            </p>
                          </div>
                        </div>
                      </div>
                    </RadioGroup>
                  </CardContent>
                </Card>
              </section>
            )}

            {/* Show Visual Editor for PDFs when selected */}
            {showVisualEditor && selectedFile && selectedFile.type === 'application/pdf' ? (
              <section className="mb-8">
                <VisualPDFEditor 
                  file={selectedFile}
                  settings={detectionSettings}
                  onExport={handleVisualEditorExport}
                />
              </section>
            ) : (
              <>
                {/* Detection Settings Section */}
                {!showVisualEditor && (
                  <section className="mb-8">
                    <DetectionSettingsComponent
                      settings={detectionSettings}
                      onSettingsChange={setDetectionSettings}
                      onStartProcessing={handleStartProcessing}
                      canProcess={!!canProcess}
                      isProcessing={processingStatus.isProcessing}
                    />
                  </section>
                )}

                {/* Document Comparison Section */}
                {processedDocument && !showVisualEditor && (
                  <section className="mb-8">
                    <DocumentComparison processedDoc={processedDocument} />
                  </section>
                )}

                {/* Export Section */}
                {processedDocument && !showVisualEditor && (
                  <section className="mb-8">
                    <ExportSection document={processedDocument} />
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-card border-t border-border mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
            <div className="flex items-center space-x-6 text-sm text-muted-foreground">
              <div className="flex items-center space-x-2">
                <Shield className="h-4 w-4 text-green-600" />
                <span>HIPAA Compliant</span>
              </div>
              <div className="flex items-center space-x-2">
                <GraduationCap className="h-4 w-4 text-blue-600" />
                <span>FERPA Compliant</span>
              </div>
              <div className="flex items-center space-x-2">
                <Lock className="h-4 w-4 text-gray-600" />
                <span>Client-Side Processing</span>
              </div>
            </div>
            <div className="text-sm text-muted-foreground">
              © 2024 PHI/PII Redaction Tool - No data retention policy
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
