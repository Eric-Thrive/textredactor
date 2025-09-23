import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { CloudUpload, File, Trash2, AlertCircle } from 'lucide-react';
import { ProcessingStatus } from '@/types/document';

interface FileUploadProps {
  onFileSelect: (file: File) => void;
  onFileRemove: () => void;
  onError: (error: string) => void;
  selectedFile: File | null;
  processingStatus: ProcessingStatus;
  error: string | null;
}

export function FileUpload({ 
  onFileSelect, 
  onFileRemove, 
  onError,
  selectedFile, 
  processingStatus,
  error 
}: FileUploadProps) {
  const [dragActive, setDragActive] = useState(false);

  const onDrop = useCallback((acceptedFiles: File[], fileRejections: any[]) => {
    // Handle rejected files
    if (fileRejections.length > 0) {
      const rejection = fileRejections[0];
      const errors = rejection.errors.map((e: any) => e.message).join(', ');
      onError(`File rejected: ${errors}`);
      setDragActive(false);
      return;
    }

    if (acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      
      // Validate file size
      if (file.size > 50 * 1024 * 1024) {
        onError('File size exceeds 50MB limit');
        setDragActive(false);
        return;
      }
      
      onFileSelect(file);
    }
    setDragActive(false);
  }, [onFileSelect, onError]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDragEnter: () => setDragActive(true),
    onDragLeave: () => setDragActive(false),
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/msword': ['.doc'],
      'text/plain': ['.txt']
    },
    maxFiles: 1,
    maxSize: 50 * 1024 * 1024 // 50MB
  });

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center">
          <CloudUpload className="mr-2 h-5 w-5 text-primary" />
          Document Upload
        </h2>

        {!selectedFile && (
          <div
            {...getRootProps()}
            className={`
              border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer
              ${isDragActive || dragActive 
                ? 'border-primary bg-primary/5' 
                : 'border-border hover:border-primary'
              }
            `}
            data-testid="file-dropzone"
          >
            <input {...getInputProps()} data-testid="file-input" />
            <div className="space-y-4">
              <div className="mx-auto w-12 h-12 bg-muted rounded-full flex items-center justify-center">
                <CloudUpload className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="text-base font-medium text-foreground">
                  Drop your documents here, or <span className="text-primary">browse</span>
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  Supports PDF, Word (DOCX/DOC), and TXT files up to 50MB
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <span className="bg-muted px-2 py-1 rounded text-xs text-muted-foreground">.PDF</span>
                <span className="bg-muted px-2 py-1 rounded text-xs text-muted-foreground">.DOCX</span>
                <span className="bg-muted px-2 py-1 rounded text-xs text-muted-foreground">.DOC</span>
                <span className="bg-muted px-2 py-1 rounded text-xs text-muted-foreground">.TXT</span>
              </div>
            </div>
          </div>
        )}

        {processingStatus.isProcessing && (
          <div className="mt-4">
            <Card className="bg-muted">
              <CardContent className="p-4">
                <div className="flex items-center space-x-3">
                  <div className="animate-spin">
                    <AlertCircle className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium" data-testid="processing-step">
                      {processingStatus.step}
                    </p>
                    <Progress 
                      value={processingStatus.progress} 
                      className="mt-2" 
                      data-testid="processing-progress"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {selectedFile && !processingStatus.isProcessing && (
          <div className="mt-4">
            <Card className="bg-accent">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <File className="h-5 w-5 text-accent-foreground" />
                    <div>
                      <p className="text-sm font-medium" data-testid="selected-filename">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground" data-testid="selected-filesize">
                        {formatFileSize(selectedFile.size)} • Ready for processing
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onFileRemove}
                    className="text-destructive hover:text-destructive/80"
                    data-testid="button-remove-file"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {error && (
          <div className="mt-4 p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
            <div className="flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-destructive mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-medium text-destructive mb-1">Upload Error</h3>
                <p className="text-sm text-destructive/80" data-testid="error-message">{error}</p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
