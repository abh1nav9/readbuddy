"use client";

import {
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderPlus,
  Globe,
  Link as LinkIcon,
  LogOut,
  Moon,
  PenLine,
  Plus,
  StickyNote,
  Sun,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { RichTextEditor } from "@/components/notes/RichTextEditor";
import { WebViewer } from "@/components/viewers/WebViewer";
import { useDebouncedCallback } from "@/hooks/useDebouncedCallback";
import { useThemePreference } from "@/hooks/theme/useThemePreference";
import type {
  AnnotationInput,
  AnnotationRecord,
  DocumentDetail,
  DocumentSummary,
  ProjectRecord,
  ToolMode,
} from "@/lib/annotation/types";
import type { SessionPayload } from "@/lib/auth/session";

const notesDebounceMs = Number(process.env.NEXT_PUBLIC_NOTES_DEBOUNCE_MS ?? 600);

const PdfViewer = dynamic(
  () => import("@/components/viewers/PdfViewer").then((module) => module.PdfViewer),
  {
    ssr: false,
    loading: () => <p className="p-6 text-sm text-neutral-500 dark:text-neutral-400">Loading PDF viewer…</p>,
  },
);

const isTypingContext = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(target.closest("input, textarea, [contenteditable='true']"));
};

const formatShortDate = (iso: string): string => {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const stripHtml = (value: string | undefined): string => {
  if (!value) {
    return "";
  }
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
};

const sortByRecentOpen = (documents: DocumentSummary[]): DocumentSummary[] => {
  return [...documents].sort(
    (a, b) => new Date(b.lastOpenedAt).getTime() - new Date(a.lastOpenedAt).getTime(),
  );
};

interface WorkspaceProps {
  sessionUser: SessionPayload;
}

const apiJson = async <T,>(response: Response): Promise<T> => {
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    if (response.status === 401) {
      window.location.href = "/auth";
      throw new Error("Unauthorized");
    }

    throw new Error(body.error ?? "Request failed");
  }
  return body;
};

export function ReadBuddyWorkspace({ sessionUser }: WorkspaceProps) {
  const { theme, toggleTheme } = useThemePreference();

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [activeDocument, setActiveDocument] = useState<DocumentDetail | null>(null);
  const [annotations, setAnnotations] = useState<AnnotationRecord[]>([]);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null);

  const [tool, setTool] = useState<ToolMode>("select");
  const [zoom, setZoom] = useState(1.1);

  const [loading, setLoading] = useState(true);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNewReadModal, setShowNewReadModal] = useState(false);
  const [showNotesExplorer, setShowNotesExplorer] = useState(false);

  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(null);
  const [movingDocumentId, setMovingDocumentId] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [newReadProjectId, setNewReadProjectId] = useState("");
  const [urlInput, setUrlInput] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadTokenRef = useRef<string>("");

  const loadDocuments = useCallback(async () => {
    const response = await fetch("/api/documents", { cache: "no-store" });
    const data = await apiJson<{ documents: DocumentSummary[] }>(response);
    const sorted = sortByRecentOpen(data.documents);
    setDocuments(sorted);
    return sorted;
  }, []);

  const loadProjects = useCallback(async () => {
    const response = await fetch("/api/projects", { cache: "no-store" });
    const data = await apiJson<{ projects: ProjectRecord[] }>(response);
    setProjects(data.projects);
    return data.projects;
  }, []);

  const loadDocumentBundle = useCallback(async (id: string) => {
    const token = crypto.randomUUID();
    loadTokenRef.current = token;
    setViewerLoading(true);

    try {
      const [documentResponse, annotationsResponse] = await Promise.all([
        fetch(`/api/documents/${id}`, { cache: "no-store" }),
        fetch(`/api/documents/${id}/annotations`, { cache: "no-store" }),
      ]);

      const documentData = await apiJson<{ document: DocumentDetail }>(documentResponse);
      const annotationsData = await apiJson<{ annotations: AnnotationRecord[] }>(annotationsResponse);

      if (loadTokenRef.current !== token) {
        return;
      }

      setActiveDocument(documentData.document);
      setAnnotations(annotationsData.annotations);

      setDocuments((previous) => {
        const updated = previous.map((doc) =>
          doc._id === documentData.document._id
            ? {
                ...doc,
                lastOpenedAt: documentData.document.lastOpenedAt,
                updatedAt: documentData.document.updatedAt,
              }
            : doc,
        );
        return sortByRecentOpen(updated);
      });
    } catch (error) {
      if (loadTokenRef.current !== token) {
        return;
      }
      setStatus(error instanceof Error ? error.message : "Failed to load document");
    } finally {
      if (loadTokenRef.current === token) {
        setViewerLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [docs] = await Promise.all([loadDocuments(), loadProjects()]);
        if (docs[0]) {
          setActiveDocumentId(docs[0]._id);
          await loadDocumentBundle(docs[0]._id);
        }
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Failed to initialize workspace");
      } finally {
        setLoading(false);
      }
    })();
  }, [loadDocumentBundle, loadDocuments, loadProjects]);

  const selectDocument = async (id: string): Promise<void> => {
    setActiveDocumentId(id);
    await loadDocumentBundle(id);
    await loadDocuments();
  };

  const createAnnotation = useCallback(
    async (input: AnnotationInput): Promise<AnnotationRecord | null> => {
      if (!activeDocumentId) {
        return null;
      }

      const now = new Date().toISOString();
      const optimisticId = `temp-${crypto.randomUUID()}`;
      const optimistic: AnnotationRecord = {
        _id: optimisticId,
        documentId: activeDocumentId,
        userId: sessionUser.userId,
        type: input.type,
        color: input.color,
        anchor: input.anchor,
        content: input.content,
        metadata: input.metadata,
        createdAt: now,
        updatedAt: now,
      };

      setAnnotations((prev) => [...prev, optimistic]);
      if (input.type === "note") {
        setSelectedNoteId(optimisticId);
      }

      try {
        const response = await fetch(`/api/documents/${activeDocumentId}/annotations`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });

        const data = await apiJson<{ annotation: AnnotationRecord }>(response);

        setAnnotations((prev) =>
          prev.map((annotation) =>
            annotation._id === optimisticId ? data.annotation : annotation,
          ),
        );

        if (input.type === "note") {
          setSelectedNoteId(data.annotation._id);
        }

        return data.annotation;
      } catch (error) {
        setAnnotations((prev) => prev.filter((annotation) => annotation._id !== optimisticId));
        setStatus(error instanceof Error ? error.message : "Failed to create annotation");
        return null;
      }
    },
    [activeDocumentId, sessionUser.userId],
  );

  const saveNoteDebounced = useDebouncedCallback(async (annotationId: string, richText: string) => {
    try {
      const response = await fetch(`/api/annotations/${annotationId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: { richText } }),
      });
      const data = await apiJson<{ annotation: AnnotationRecord }>(response);
      setAnnotations((prev) =>
        prev.map((annotation) =>
          annotation._id === annotationId ? data.annotation : annotation,
        ),
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to autosave note");
    }
  }, Number.isFinite(notesDebounceMs) ? notesDebounceMs : 600);

  const updateNote = (id: string, richText: string): void => {
    setAnnotations((prev) =>
      prev.map((annotation) =>
        annotation._id === id
          ? {
              ...annotation,
              content: {
                ...annotation.content,
                richText,
              },
              updatedAt: new Date().toISOString(),
            }
          : annotation,
      ),
    );
    saveNoteDebounced(id, richText);
  };

  const deleteAnnotation = useCallback(async (id: string): Promise<void> => {
    try {
      const response = await fetch(`/api/annotations/${id}`, { method: "DELETE" });
      await apiJson<{ ok: boolean }>(response);
      setAnnotations((prev) => prev.filter((annotation) => annotation._id !== id));
      setSelectedNoteId((previous) => (previous === id ? null : previous));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to delete annotation");
    }
  }, []);

  const createProject = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const name = newProjectName.trim();
    if (!name) {
      return;
    }

    setCreatingProject(true);
    setStatus(null);

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await apiJson<{ project: ProjectRecord }>(response);

      setProjects((previous) =>
        [...previous, data.project].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNewProjectName("");
      if (!newReadProjectId) {
        setNewReadProjectId(data.project._id);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to create project");
    } finally {
      setCreatingProject(false);
    }
  };

  const moveDocumentToProject = async (
    documentId: string,
    projectIdInput: string,
  ): Promise<void> => {
    const projectId = projectIdInput.trim();
    const projectIdOrNull = projectId.length > 0 ? projectId : null;

    setMovingDocumentId(documentId);
    setStatus(null);

    setDocuments((previous) =>
      previous.map((document) =>
        document._id === documentId
          ? {
              ...document,
              projectId: projectIdOrNull ?? undefined,
            }
          : document,
      ),
    );

    if (activeDocumentId === documentId) {
      setActiveDocument((previous) =>
        previous
          ? {
              ...previous,
              projectId: projectIdOrNull ?? undefined,
            }
          : previous,
      );
    }

    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: projectIdOrNull }),
      });
      const data = await apiJson<{ document: DocumentSummary }>(response);

      setDocuments((previous) =>
        sortByRecentOpen(
          previous.map((document) =>
            document._id === documentId
              ? {
                  ...document,
                  projectId: data.document.projectId,
                  updatedAt: data.document.updatedAt,
                }
              : document,
          ),
        ),
      );

      if (activeDocumentId === documentId) {
        setActiveDocument((previous) =>
          previous
            ? {
                ...previous,
                projectId: data.document.projectId,
                updatedAt: data.document.updatedAt,
              }
            : previous,
        );
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to move document");
      await loadDocuments();
      if (activeDocumentId === documentId) {
        await loadDocumentBundle(documentId);
      }
    } finally {
      setMovingDocumentId((current) => (current === documentId ? null : current));
    }
  };

  const deleteDocument = async (documentId: string): Promise<void> => {
    setDeletingDocumentId(documentId);
    setStatus(null);

    try {
      const response = await fetch(`/api/documents/${documentId}`, { method: "DELETE" });
      await apiJson<{ ok: boolean }>(response);

      let nextDocumentId: string | null = null;
      setDocuments((previous) => {
        const remaining = sortByRecentOpen(previous.filter((document) => document._id !== documentId));
        if (activeDocumentId === documentId) {
          nextDocumentId = remaining[0]?._id ?? null;
        }
        return remaining;
      });

      if (activeDocumentId !== documentId) {
        return;
      }

      setSelectedNoteId(null);
      setFocusNoteId(null);

      if (nextDocumentId) {
        setActiveDocumentId(nextDocumentId);
        await loadDocumentBundle(nextDocumentId);
      } else {
        setActiveDocumentId(null);
        setActiveDocument(null);
        setAnnotations([]);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to delete document");
    } finally {
      setDeletingDocumentId((current) => (current === documentId ? null : current));
    }
  };

  const handlePdfUpload = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      setStatus("Choose a PDF file first");
      return;
    }

    setUploadingPdf(true);
    setStatus(null);

    try {
      const body = new FormData();
      body.set("file", file);
      if (newReadProjectId) {
        body.set("projectId", newReadProjectId);
      }

      const response = await fetch("/api/documents/pdf", {
        method: "POST",
        body,
      });

      const data = await apiJson<{ document: DocumentSummary }>(response);
      setDocuments((prev) => sortByRecentOpen([data.document, ...prev]));
      setActiveDocumentId(data.document._id);
      await loadDocumentBundle(data.document._id);
      setShowNewReadModal(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to upload PDF");
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleUrlImport = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    const url = urlInput.trim();
    if (!url) {
      return;
    }

    setImportingUrl(true);
    setStatus(null);

    try {
      const response = await fetch("/api/documents/url", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url,
          projectId: newReadProjectId || null,
        }),
      });

      const data = await apiJson<{ document: DocumentSummary }>(response);
      setDocuments((prev) => sortByRecentOpen([data.document, ...prev]));
      setActiveDocumentId(data.document._id);
      await loadDocumentBundle(data.document._id);
      setUrlInput("");
      setShowNewReadModal(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to import URL");
    } finally {
      setImportingUrl(false);
    }
  };

  const createLooseNote = useCallback(async () => {
    if (!activeDocument) {
      return;
    }

    const anchor =
      activeDocument.type === "pdf"
        ? {
            engine: "pdf" as const,
            page: 1,
            point: { x: 0.5, y: 0.16 },
          }
        : {
            engine: "web" as const,
            mode: "point" as const,
            x: 0.5,
            y: 0.16,
          };

    await createAnnotation({
      type: "note",
      color: "#14b8a6",
      anchor,
      content: { richText: "<p></p>" },
    });
  }, [activeDocument, createAnnotation]);

  const latestDrawing = useMemo(() => {
    if (!activeDocumentId) {
      return null;
    }

    return (
      annotations
        .filter(
          (annotation) =>
            annotation.documentId === activeDocumentId && annotation.type === "drawing",
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ??
      null
    );
  }, [activeDocumentId, annotations]);

  const undoLastDrawing = useCallback(async () => {
    if (!latestDrawing) {
      return;
    }

    await deleteAnnotation(latestDrawing._id);
  }, [deleteAnnotation, latestDrawing]);

  const focusNote = (noteId: string): void => {
    setSelectedNoteId(noteId);
    setFocusNoteId(null);
    window.requestAnimationFrame(() => setFocusNoteId(noteId));
  };

  const logout = async (): Promise<void> => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/auth";
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingContext(event.target)) {
        return;
      }

      if (event.key.toLowerCase() === "d") {
        event.preventDefault();
        setTool((previous) => (previous === "draw" ? "select" : "draw"));
      }

      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        void createLooseNote();
      }

      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setShowNewReadModal(true);
      }

      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === "z" &&
        tool === "draw"
      ) {
        event.preventDefault();
        void undoLastDrawing();
      }

      if (activeDocument?.type === "pdf") {
        if (event.key === "+" || event.key === "=") {
          setZoom((previous) => Math.min(2.2, Number((previous + 0.1).toFixed(2))));
        }
        if (event.key === "-") {
          setZoom((previous) => Math.max(0.6, Number((previous - 0.1).toFixed(2))));
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeDocument?.type, createLooseNote, tool, undoLastDrawing]);

  const notes = useMemo(
    () =>
      annotations
        .filter((annotation) => annotation.type === "note")
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [annotations],
  );

  const selectedNote = useMemo(
    () => notes.find((note) => note._id === selectedNoteId) ?? null,
    [notes, selectedNoteId],
  );

  const groupedDocuments = useMemo(() => {
    const grouped = new Map<string, DocumentSummary[]>();
    const ungrouped: DocumentSummary[] = [];

    for (const document of documents) {
      if (!document.projectId) {
        ungrouped.push(document);
        continue;
      }

      const bucket = grouped.get(document.projectId) ?? [];
      bucket.push(document);
      grouped.set(document.projectId, bucket);
    }

    const result: Array<{ id: string; label: string; documents: DocumentSummary[] }> = [];
    if (ungrouped.length > 0) {
      result.push({
        id: "ungrouped",
        label: "Ungrouped",
        documents: ungrouped,
      });
    }

    for (const project of projects) {
      const projectDocuments = grouped.get(project._id);
      if (!projectDocuments?.length) {
        continue;
      }

      result.push({
        id: project._id,
        label: project.name,
        documents: projectDocuments,
      });
      grouped.delete(project._id);
    }

    for (const [unknownProjectId, projectDocuments] of grouped.entries()) {
      result.push({
        id: unknownProjectId,
        label: "Unknown Project",
        documents: projectDocuments,
      });
    }

    return result;
  }, [documents, projects]);

  const noteAnchorLabel = (note: AnnotationRecord): string => {
    if (note.anchor.engine === "pdf") {
      return `PDF page ${note.anchor.page}`;
    }

    return note.anchor.mode === "range" ? "Web text range" : "Web pinned marker";
  };

  const onEscapeModal = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setShowNewReadModal(false);
    }
  };

  if (loading) {
    return (
      <main className="flex h-screen items-center justify-center bg-[linear-gradient(180deg,#f9f7f1_0%,#f2eee6_100%)] dark:bg-[linear-gradient(180deg,#171b27_0%,#11131b_100%)]">
        <p className="animate-pulse text-sm text-neutral-500 dark:text-neutral-400">Booting ReadBuddy…</p>
      </main>
    );
  }

  return (
    <main className="relative flex h-screen w-full overflow-hidden bg-[radial-gradient(circle_at_0%_0%,#fff5db,transparent_38%),radial-gradient(circle_at_100%_100%,#ece9ff55,transparent_38%),linear-gradient(180deg,#f9f7f1,#f2eee6)] text-neutral-900 dark:bg-[radial-gradient(circle_at_0%_0%,#4e3d2266,transparent_38%),radial-gradient(circle_at_100%_100%,#2f365755,transparent_38%),linear-gradient(180deg,#151923,#0f1118)] dark:text-neutral-100">
      <aside
        className={`flex h-full shrink-0 flex-col border-r border-neutral-300/80 bg-[#fffef9]/90 transition-[width] duration-200 dark:border-neutral-700 dark:bg-neutral-900/92 ${
          sidebarCollapsed ? "w-[76px]" : "w-[308px]"
        }`}
      >
        <div className="flex items-center justify-between border-b border-neutral-300/70 px-3 py-3 dark:border-neutral-700">
          {!sidebarCollapsed ? (
            <div>
              <h1 className="text-sm font-semibold">ReadBuddy</h1>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Recent reads only</p>
            </div>
          ) : (
            <p className="text-sm font-semibold">RB</p>
          )}

          <button
            type="button"
            onClick={() => setSidebarCollapsed((previous) => !previous)}
            className="inline-flex items-center justify-center rounded-md border border-neutral-300 bg-white p-1.5 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <div className="border-b border-neutral-300/70 p-3 dark:border-neutral-700">
          <button
            type="button"
            onClick={() => setShowNewReadModal(true)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
            title="New Read"
          >
            <Plus className="h-3.5 w-3.5" />
            {sidebarCollapsed ? null : "New Read"}
          </button>
          {!sidebarCollapsed ? (
            <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              <kbd className="rounded border border-neutral-300 bg-white px-1 dark:border-neutral-700 dark:bg-neutral-800">
                ⌘/Ctrl + K
              </kbd>{" "}
              open modal
            </p>
          ) : null}
          {!sidebarCollapsed ? (
            <form onSubmit={(event) => void createProject(event)} className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.currentTarget.value)}
                placeholder="New project name"
                className="min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] outline-none focus:border-amber-500 dark:border-neutral-700 dark:bg-neutral-800"
              />
              <button
                type="submit"
                disabled={creatingProject}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] font-semibold hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
                title="Create project"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 scrollbar-thin">
          {documents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-neutral-300 bg-white/60 p-3 text-xs text-neutral-500 dark:border-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-400">
              {sidebarCollapsed ? "0" : "No recent reads yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {groupedDocuments.map((group) => (
                <section key={group.id} className="space-y-1">
                  {!sidebarCollapsed ? (
                    <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
                      {group.label}
                    </p>
                  ) : null}

                  <ul className="space-y-1">
                    {group.documents.map((document) => {
                      const isActive = document._id === activeDocumentId;
                      const hasProjectOption = document.projectId
                        ? projects.some((project) => project._id === document.projectId)
                        : true;
                      const baseClasses = isActive
                        ? "border-amber-300 bg-amber-100/70 dark:border-amber-600 dark:bg-amber-700/20"
                        : "border-transparent hover:border-neutral-300 hover:bg-white/70 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/70";

                      return (
                        <li key={document._id}>
                          <div className="flex items-stretch gap-1">
                            <button
                              type="button"
                              onClick={() => void selectDocument(document._id)}
                              className={`min-w-0 flex-1 rounded-md border px-2 py-2 text-left transition ${baseClasses}`}
                              title={document.title}
                            >
                              {sidebarCollapsed ? (
                                <div className="flex h-8 items-center justify-center text-[11px] font-semibold uppercase">
                                  {document.type === "pdf" ? (
                                    <FileText className="h-4 w-4" />
                                  ) : (
                                    <Globe className="h-4 w-4" />
                                  )}
                                </div>
                              ) : (
                                <>
                                  <p className="line-clamp-2 text-xs font-medium text-neutral-900 dark:text-neutral-100">
                                    {document.title}
                                  </p>
                                  <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                                    {document.type.toUpperCase()} • {formatShortDate(document.lastOpenedAt)}
                                  </p>
                                </>
                              )}
                            </button>

                            {!sidebarCollapsed ? (
                              <select
                                value={document.projectId ?? ""}
                                onChange={(event) =>
                                  void moveDocumentToProject(document._id, event.currentTarget.value)
                                }
                                disabled={movingDocumentId === document._id}
                                className="w-[116px] rounded-md border border-neutral-300 bg-white px-1.5 py-1 text-[11px] text-neutral-700 outline-none focus:border-amber-500 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                                aria-label="Move to project"
                                title="Move to project"
                              >
                                <option value="">Ungrouped</option>
                                {projects.map((project) => (
                                  <option key={project._id} value={project._id}>
                                    {project.name}
                                  </option>
                                ))}
                                {!hasProjectOption && document.projectId ? (
                                  <option value={document.projectId}>Unknown Project</option>
                                ) : null}
                              </select>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => {
                                void deleteDocument(document._id);
                              }}
                              disabled={deletingDocumentId === document._id}
                              className="inline-flex w-8 shrink-0 items-center justify-center rounded-md border border-neutral-300 bg-white text-neutral-600 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-rose-900/20 dark:hover:text-rose-300"
                              aria-label="Delete from history"
                              title="Delete from history"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </aside>

      <section className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-neutral-300/80 bg-[#fffef9]/80 px-4 py-2 dark:border-neutral-700 dark:bg-neutral-900/85">
          <div className="min-w-0">
            <p className="line-clamp-1 text-sm font-semibold">
              {activeDocument?.title ?? "No document selected"}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {activeDocument
                ? `${activeDocument.type.toUpperCase()} reader`
                : "Create a new read to start annotating"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
              title="Toggle theme"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === "dark" ? "Light" : "Dark"}
            </button>

            <button
              type="button"
              onClick={() => setShowNotesExplorer((previous) => !previous)}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
              title="Open notes explorer"
            >
              <StickyNote className="h-3.5 w-3.5" />
              Notes ({notes.length})
            </button>

            <button
              type="button"
              onClick={() => setTool((previous) => (previous === "draw" ? "select" : "draw"))}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
                tool === "draw"
                  ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-700/30 dark:text-amber-100"
                  : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              }`}
              title="Toggle draw mode (D)"
            >
              <PenLine className="h-3.5 w-3.5" />
              {tool === "draw" ? "Drawing" : "Selecting"}
            </button>

            <button
              type="button"
              onClick={() => void undoLastDrawing()}
              disabled={!latestDrawing}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
              title="Undo last drawing stroke (Ctrl/Cmd+Z in draw mode)"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo Stroke
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
              title="Logout"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </header>

        {viewerLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <p className="animate-pulse text-sm text-neutral-500 dark:text-neutral-400">Loading reader…</p>
          </div>
        ) : activeDocument ? (
          activeDocument.type === "pdf" ? (
            <PdfViewer
              documentId={activeDocument._id}
              annotations={annotations}
              selectedNoteId={selectedNoteId}
              focusNoteId={focusNoteId}
              tool={tool}
              zoom={zoom}
              onZoomChange={setZoom}
              onCreateAnnotation={createAnnotation}
              onSelectNote={setSelectedNoteId}
              onDeleteAnnotation={deleteAnnotation}
            />
          ) : (
            <WebViewer
              html={activeDocument.html ?? "<p>No readable content available for this URL.</p>"}
              annotations={annotations}
              selectedNoteId={selectedNoteId}
              focusNoteId={focusNoteId}
              tool={tool}
              onCreateAnnotation={createAnnotation}
              onSelectNote={setSelectedNoteId}
              onDeleteAnnotation={deleteAnnotation}
            />
          )
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Select a recent read, or create one with New Read.
            </p>
          </div>
        )}

        {showNotesExplorer ? (
          <div className="absolute right-4 top-14 z-40 w-[320px] rounded-xl border border-neutral-300 bg-white p-3 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-600 dark:text-neutral-300">
                Notes Explorer
              </h2>
              <button
                type="button"
                onClick={() => setShowNotesExplorer(false)}
                className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2 py-1 text-[11px] text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
              >
                <X className="h-3 w-3" />
                Close
              </button>
            </div>

            <div className="max-h-[340px] overflow-y-auto scrollbar-thin">
              {notes.length === 0 ? (
                <p className="rounded-lg border border-dashed border-neutral-300 p-3 text-xs text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
                  No notes yet. Select text or Alt+Click to create notes.
                </p>
              ) : (
                <ul className="space-y-1">
                  {notes.map((note) => (
                    <li key={note._id}>
                      <button
                        type="button"
                        onClick={() => {
                          focusNote(note._id);
                          setShowNotesExplorer(false);
                        }}
                        className="w-full rounded-md border border-transparent px-2 py-2 text-left transition hover:border-neutral-300 hover:bg-neutral-50 dark:hover:border-neutral-700 dark:hover:bg-neutral-800"
                      >
                        <p className="line-clamp-2 text-xs font-medium text-neutral-900 dark:text-neutral-100">
                          {stripHtml(note.content.richText) || "Untitled note"}
                        </p>
                        <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                          {noteAnchorLabel(note)}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </section>

      {selectedNote ? (
        <aside className="absolute bottom-4 right-4 z-50 w-[360px] rounded-2xl border border-neutral-300 bg-white/95 p-3 shadow-2xl backdrop-blur-sm dark:border-neutral-700 dark:bg-neutral-900/95">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-600 dark:text-neutral-300">
                Inline Note
              </p>
              <p className="line-clamp-1 text-xs text-neutral-500 dark:text-neutral-400">
                {noteAnchorLabel(selectedNote)}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => focusNote(selectedNote._id)}
                className="rounded border border-neutral-300 px-2 py-1 text-[11px] text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
              >
                Focus
              </button>
              <button
                type="button"
                onClick={() => void deleteAnnotation(selectedNote._id)}
                className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedNoteId(null)}
                className="rounded border border-neutral-300 px-2 py-1 text-[11px] text-neutral-600 dark:border-neutral-700 dark:text-neutral-300"
              >
                Close
              </button>
            </div>
          </div>

          <RichTextEditor
            value={selectedNote.content.richText ?? "<p></p>"}
            onChange={(value) => updateNote(selectedNote._id, value)}
          />
          <p className="mt-2 text-[11px] text-neutral-500 dark:text-neutral-400">Autosaved</p>
        </aside>
      ) : null}

      {showNewReadModal ? (
        <div
          className="absolute inset-0 z-[60] flex items-center justify-center bg-black/40 px-4"
          onKeyDown={onEscapeModal}
        >
          <div className="w-full max-w-xl rounded-2xl border border-neutral-300 bg-white p-5 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">New Read</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Add a PDF upload or import a public URL.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewReadModal(false)}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>

            <div className="mb-3">
              <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-neutral-600 dark:text-neutral-300">
                Project
                <select
                  value={newReadProjectId}
                  onChange={(event) => setNewReadProjectId(event.currentTarget.value)}
                  className="mt-1 w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-amber-500 dark:border-neutral-700 dark:bg-neutral-800"
                >
                  <option value="">Ungrouped</option>
                  {projects.map((project) => (
                    <option key={project._id} value={project._id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <form onSubmit={(event) => void handlePdfUpload(event)} className="space-y-2 rounded-xl border border-neutral-300 p-3 dark:border-neutral-700">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-600 dark:text-neutral-300">
                  <FileText className="h-3.5 w-3.5" />
                  PDF Upload
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  name="pdf"
                  accept="application/pdf"
                  className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-800"
                />
                <button
                  type="submit"
                  disabled={uploadingPdf}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingPdf ? "Uploading…" : "Add PDF"}
                </button>
              </form>

              <form onSubmit={(event) => void handleUrlImport(event)} className="space-y-2 rounded-xl border border-neutral-300 p-3 dark:border-neutral-700">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-600 dark:text-neutral-300">
                  <LinkIcon className="h-3.5 w-3.5" />
                  URL Import
                </p>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(event) => setUrlInput(event.currentTarget.value)}
                  placeholder="https://example.com/article"
                  className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-800"
                />
                <button
                  type="submit"
                  disabled={importingUrl}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  <LinkIcon className="h-3.5 w-3.5" />
                  {importingUrl ? "Importing…" : "Add URL"}
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}

      {status ? (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 shadow-lg dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {status}
        </div>
      ) : null}
    </main>
  );
}
