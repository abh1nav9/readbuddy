# ReadBuddy

ReadBuddy is a minimal, high-performance reading + annotation web app inspired by Notion’s clean UX.

It supports two unified reader types:

- PDF documents
- Web URLs (cleaned to distraction-free readable content)

Both readers support text selection, color highlights, inline note markers, and freehand drawing.

## Stack

- Frontend: Next.js App Router + TypeScript + TailwindCSS
- Editor/Notes: Tiptap
- Rendering: `react-pdf` + PDF.js, Readability + sanitized HTML
- Backend: Next.js API routes
- Database: MongoDB via Mongoose
- Auth: Email/password + signed cookie session (`jose`, `bcryptjs`)

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create env file:

```bash
cp .env.example .env
```

3. Fill required vars in `.env`:

- `MONGODB_URI`
- `AUTH_SECRET` (at least 32 chars)

4. Start dev server:

```bash
npm run dev
```

5. Open `http://localhost:3000`

## Scripts

- `npm run dev`
- `npm run lint`
- `npm run build`
- `npm run start`

## Environment Variables

- `MONGODB_URI` Mongo connection string
- `MONGODB_DB` Mongo database name
- `AUTH_SECRET` session signing key (min 32 chars)
- `SESSION_MAX_AGE_DAYS` auth cookie lifetime
- `MAX_UPLOAD_MB` max PDF upload size
- `MAX_URL_FETCH_BYTES` max webpage bytes when importing URL
- `URL_FETCH_TIMEOUT_MS` URL fetch timeout
- `URL_READER_USER_AGENT` optional fetch user-agent
- `NEXT_PUBLIC_NOTES_DEBOUNCE_MS` note autosave debounce interval

## Product Behavior (Implemented)

- Unified reader UX for PDF and URL documents
- Left collapsible history sidebar with mixed recent reads
- `New Read` modal for PDF upload or URL import
- Annotation types: highlight, note, drawing
- Color-based highlights
- Inline note markers (for range and point anchors)
- Notes Explorer popup (notes are not shown in sidebar)
- Inline note editor popover with Tiptap
- Drawing layer toggle (`D`) without blocking read mode
- Light/Dark theme toggle with persisted preference
- Autosave note edits (debounced)
- Keyboard shortcuts:
  - `D` toggle draw/select
  - `N` create loose note
  - `Cmd/Ctrl + K` open New Read modal

## Auth + Isolation

- Registration and login are required
- Passwords are hashed with bcrypt
- Session stored in HTTP-only signed cookie
- All documents and annotations are scoped to authenticated `userId`
- API routes reject unauthorized requests

## Architecture

### 1) Rendering Layer

- PDF viewer: [components/viewers/PdfViewer.tsx](/Users/noah/Desktop/hobby/projects/readbuddy/components/viewers/PdfViewer.tsx)
- Web viewer: [components/viewers/WebViewer.tsx](/Users/noah/Desktop/hobby/projects/readbuddy/components/viewers/WebViewer.tsx)
- Workspace shell: [components/app/ReadBuddyWorkspace.tsx](/Users/noah/Desktop/hobby/projects/readbuddy/components/app/ReadBuddyWorkspace.tsx)

### 2) Shared Annotation Engine

- Core types: [lib/annotation/types.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/annotation/types.ts)
- DOM range anchoring: [lib/annotation/domAnchors.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/annotation/domAnchors.ts)
- Drawing canvas: [components/annotations/DrawingCanvas.tsx](/Users/noah/Desktop/hobby/projects/readbuddy/components/annotations/DrawingCanvas.tsx)
- Debounced autosave helper: [hooks/useDebouncedCallback.ts](/Users/noah/Desktop/hobby/projects/readbuddy/hooks/useDebouncedCallback.ts)

### 3) Persistence Layer

- DB client: [lib/db.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/db.ts)
- Models:
  - [lib/models/User.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/models/User.ts)
  - [lib/models/Document.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/models/Document.ts)
  - [lib/models/Annotation.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/models/Annotation.ts)
- Repositories:
  - [lib/repositories/users.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/repositories/users.ts)
  - [lib/repositories/documents.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/repositories/documents.ts)
  - [lib/repositories/annotations.ts](/Users/noah/Desktop/hobby/projects/readbuddy/lib/repositories/annotations.ts)

## Data Model

### User

- `id`
- `email`
- `passwordHash`

### Document

- `id`
- `userId`
- `type`: `"pdf" | "url"`
- `source` (file name or URL)
- `title`
- `lastOpenedAt`
- Optional: `sourceUrl`, `fileName`, `mimeType`, `fileSize`, `html`, `pdfData`

### Annotation

- `id`
- `documentId`
- `userId`
- `type`: `"highlight" | "note" | "drawing"`
- `color`
- `anchor`
  - PDF: page + normalized rects and/or point
  - Web: DOM path + offsets (`range`) or normalized point
- `content` (note/highlight data)
- `metadata` (drawing strokes and extra anchor metadata)

## API Routes

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/session`

### Documents

- `GET /api/documents`
- `POST /api/documents/pdf`
- `POST /api/documents/url`
- `GET /api/documents/:id`
- `DELETE /api/documents/:id`
- `GET /api/documents/:id/file`

### Annotations

- `GET /api/documents/:id/annotations`
- `POST /api/documents/:id/annotations`
- `PATCH /api/annotations/:id`
- `DELETE /api/annotations/:id`

## Security

- URL normalization blocks local/private targets (`localhost`, private IP ranges, etc.)
- Imported webpage content is sanitized to prevent XSS
- Note rich text is sanitized server-side before save
- PDF uploads are validated for type + size
- Auth enforced for data access routes

## Performance Decisions

- Lazy page activation for PDF rendering via intersection observer
- Drawing rendered on dedicated canvas layer
- Normalized coordinate anchors survive zoom changes
- Debounced note autosave avoids write amplification
- Viewer and annotation state updates are scoped to active document

## Known Limitations / Tradeoffs

- Web DOM anchors can drift if source structure changes significantly after import
- PDF text anchoring depends on text-layer mapping from PDF.js
- Highlights are rendered with performant overlay rects; exact semantic inline span wrapping is not fully implemented across all complex ranges
- Desktop-first; no mobile optimization in v1
- No realtime collaboration, AI features, offline mode, or export in v1
