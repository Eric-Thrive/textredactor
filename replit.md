# Overview

This is a HIPAA/FERPA-compliant PHI/PII redaction tool designed for document processing with both text-based and visual redaction capabilities. The application allows users to upload PDF, Word, and text files and automatically detects and redacts sensitive information according to privacy compliance standards. For PDFs, users can choose between text extraction mode (faster but loses formatting) or visual mode (preserves original layout, tables, and formatting with interactive review). The tool operates entirely client-side to ensure data privacy and supports modern Chrome browsers.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
The application uses React with TypeScript for the frontend, built with Vite as the build tool. The UI is constructed using shadcn/ui components with Radix UI primitives and styled with Tailwind CSS. The component structure follows a modular design with separate components for file upload, detection settings, document comparison, and export functionality.

React Query (TanStack Query) handles state management and data fetching, while Wouter provides client-side routing. The application uses a toast notification system for user feedback and implements drag-and-drop file upload functionality.

## Backend Architecture
The backend is an Express.js server with TypeScript that serves as a minimal API layer. The server is configured with development-specific middleware including Vite integration for hot reloading. The architecture includes a storage interface pattern with both in-memory and database implementations, though the current focus is on client-side processing.

## Document Processing Architecture
The core document processing happens entirely client-side using specialized libraries:
- PDF.js for extracting text from searchable PDF files
- Custom Word document processors for DOCX/DOC files  
- Plain text file handling for TXT files

For PDFs, two processing modes are available:
- Text Extraction Mode: Extracts text content for redaction (faster but loses formatting)
- Visual Mode: Preserves original layout using canvas rendering with interactive redaction overlays

The PHI detection system uses regex patterns to identify various categories of sensitive information including names, addresses, dates, phone numbers, email addresses, SSNs, and medical record numbers for HIPAA compliance, plus student IDs, institutions, grades, and parent information for FERPA compliance.

## Visual PDF Processing (New)
The visual PDF editor provides:
- Canvas-based rendering using PDF.js that preserves fonts, tables, and layout
- Interactive text selection with yellow highlighting for auto-detected PHI
- Manual selection capability with orange highlighting  
- Three-panel review system: Approved (confirmed PHI), Rejected (false positives), Manual (user-selected)
- Export to PDF with black overlay rectangles using pdf-lib
- Page navigation with zoom controls

## Data Storage Solutions
The application uses Drizzle ORM with PostgreSQL as the database solution, configured through Neon Database serverless. The schema includes user management with username/password authentication. However, the redaction tool itself operates without persistent storage to maintain privacy compliance - all document processing occurs in memory and is session-only.

## Privacy and Compliance Design
The architecture prioritizes privacy by design:
- All document processing occurs client-side
- No external API calls for sensitive data
- Session-only data retention with no persistent storage of documents
- Configurable detection categories for both HIPAA and FERPA compliance
- Export functionality for redacted documents in multiple formats

## File Processing Pipeline
The document processing follows a structured pipeline:
1. File validation and size checking (50MB limit)
2. Text extraction based on file type
3. PHI/PII detection using pattern matching
4. Text redaction with configurable sensitivity levels
5. Export generation in TXT, PDF, and detection report formats

# External Dependencies

## Core Framework Dependencies
- React 18 with TypeScript for frontend development
- Express.js for backend server
- Vite for build tooling and development server

## UI and Styling
- shadcn/ui component library with Radix UI primitives
- Tailwind CSS for styling with custom design tokens
- Lucide React for icons

## Document Processing
- PDF.js for PDF text extraction and visual rendering
- Custom document processors for Word files
- jsPDF for PDF export generation (text mode)
- pdf-lib for PDF manipulation and redaction overlays (visual mode)

## Data Management
- Drizzle ORM for database operations
- Neon Database (@neondatabase/serverless) for PostgreSQL hosting
- TanStack React Query for state management

## Development and Build
- TypeScript for type safety
- ESBuild for server bundling
- PostCSS with Autoprefixer for CSS processing

## Browser Compatibility
- Targets modern Chrome browsers specifically
- Avoids WebAssembly/worker compatibility issues by excluding OCR
- Uses native browser APIs for file handling and processing