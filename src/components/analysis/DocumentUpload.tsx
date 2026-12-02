'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, File, AlertCircle } from 'lucide-react';
import type { ProcessedDocument } from '@/lib/document-processor';
import { prepareUpload } from '@/lib/prepare-upload';
import { useAuth } from '@clerk/nextjs';

interface DocumentUploadProps {
  onFileSelect: (file: File, processedDoc: ProcessedDocument) => void;
  isProcessing: boolean;
}

export default function DocumentUpload({ onFileSelect, isProcessing }: DocumentUploadProps) {
  const { userId } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);

  const processFile = useCallback(async (file: File) => {
    setError(null);
    setUploadProgress(null);
    
    try {
      if (!userId) throw new Error('Sign in before uploading a document.');
      setUploadProgress('Preparing your document…');
      const processedDoc = await prepareUpload(file, userId);
      setUploadProgress(null);
      onFileSelect(file, processedDoc);

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to process file. Please try again.';
      setError(errorMessage);
      setUploadProgress(null); // Clear progress on error
      console.error('File processing error:', err);
    }
  }, [onFileSelect, userId]);


  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    
    const file = acceptedFiles[0];
    
    // Validate file size (75MB limit for Vercel Pro)
    if (file.size > 75 * 1024 * 1024) {
      setError('File size must be less than 75MB. Please compress your file if it exceeds this limit.');
      return;
    }
    
    await processFile(file);
  }, [processFile]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/plain': ['.txt'],
      'image/png': ['.png'],
      'image/jpeg': ['.jpg', '.jpeg']
    },
    multiple: false,
    disabled: isProcessing
  });

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div
        {...getRootProps()}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
          ${isDragActive 
            ? 'border-blue-400 bg-blue-50' 
            : 'border-gray-300 hover:border-gray-400'
          }
          ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}
        `}
      >
        <input {...getInputProps()} />
        
        {isProcessing ? (
          <div className="flex flex-col items-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
            <p className="text-gray-600">Processing document...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <Upload className="h-12 w-12 text-gray-400 mb-4" />
            <p className="text-lg font-medium text-gray-900 mb-2">
              Upload Project Document
            </p>
            <p className="text-gray-600 mb-4">
              Construction bids, design proposals, trade estimates & more
            </p>
            <div className="flex flex-wrap justify-center gap-2 text-sm text-gray-500">
              <span className="bg-green-100 text-green-700 px-2 py-1 rounded">Excel (.xlsx)</span>
              <span className="bg-green-100 text-green-700 px-2 py-1 rounded">PDF (.pdf)</span>
              <span className="bg-green-100 text-green-700 px-2 py-1 rounded">Images (.jpg/.png)</span>
              <span className="bg-green-100 text-green-700 px-2 py-1 rounded">Text (.txt)</span>
            </div>
          </div>
        )}
      </div>
      
      {/* Upload Progress Indicator */}
      {uploadProgress && (
        <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-center">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600 mr-3"></div>
            <div>
              <p className="text-blue-800 font-medium">Upload in Progress</p>
              <p className="text-blue-600 text-sm">{uploadProgress}</p>
            </div>
          </div>
        </div>
      )}
      
      {error && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center">
          <AlertCircle className="h-5 w-5 text-red-500 mr-2" />
          <p className="text-red-700">{error}</p>
        </div>
      )}
      
      <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
        <div className="flex items-center">
          <div className="flex-shrink-0">
            <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
          </div>
          <div className="ml-3">
            <p className="text-sm text-green-700">
              <strong>Private processing:</strong> Document content is sent to our AI provider for analysis. Large files use private temporary storage and are removed after processing; interrupted uploads expire automatically within two days. Saved results stay encrypted on this device until you delete them.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}