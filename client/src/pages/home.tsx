import React, { useState } from 'react';
import { Shield, Lock, GraduationCap } from 'lucide-react';
import { FileUpload } from '@/components/file-upload';
import { DetectionSettingsComponent } from '@/components/detection-settings';
import { DocumentComparison } from '@/components/document-comparison';
import { ExportSection } from '@/components/export-section';
import { DocumentProcessor } from '@/lib/document-processor';
import { DetectionSettings, ProcessedDocument, ProcessingStatus, PHICategory, FERPACategory } from '@/types/document';
import { useToast } from '@/hooks/use-toast';

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processedDocument, setProcessedDocument] = useState<ProcessedDocument | null>(null);
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus>({
    isProcessing: false,
    step: '',
    progress: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [detectionSettings, setDetectionSettings] = useState<DetectionSettings>({
    hipaaCategories: new Set<PHICategory>(['names', 'addresses', 'dates', 'phone', 'email', 'ssn', 'medical']),
    ferpaCategories: new Set<FERPACategory>(['student-id', 'institutions', 'grades', 'parent-info']),
  });

  const { toast } = useToast();
  const documentProcessor = new DocumentProcessor();

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
    setProcessedDocument(null);
    setError(null);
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
  };

  const handleStartProcessing = async () => {
    if (!selectedFile) return;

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
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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

        {/* Detection Settings Section */}
        <section className="mb-8">
          <DetectionSettingsComponent
            settings={detectionSettings}
            onSettingsChange={setDetectionSettings}
            onStartProcessing={handleStartProcessing}
            canProcess={!!canProcess}
            isProcessing={processingStatus.isProcessing}
          />
        </section>

        {/* Document Comparison Section */}
        {processedDocument && (
          <section className="mb-8">
            <DocumentComparison document={processedDocument} />
          </section>
        )}

        {/* Export Section */}
        {processedDocument && (
          <section className="mb-8">
            <ExportSection document={processedDocument} />
          </section>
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
