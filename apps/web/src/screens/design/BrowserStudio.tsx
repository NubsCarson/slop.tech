// spec/review/index.md, "Story: Share a prototype with a client"; spec/review/index.md, "Story: Comment and approve as a client"
import {
  Badge,
  Button,
  Card,
  cn,
  CopyButton,
  DiffView,
  EmptyState,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from "@repo/ui"
import { type RefObject, useRef, useState } from "react"
import {
  buildStudioZip,
  buildUnifiedDiff,
  createInitialStudioFiles,
  normalizeStudioPath,
  searchStudioFiles,
  type StudioFileMap,
} from "./studioFiles.ts"
import {
  buildPreviewSrcDoc,
  createStudioBridgeController,
  type StudioConsoleLevel,
  useStudioBridge,
} from "./studioPreview.ts"

export interface BrowserStudioProps {
  readonly projectName: string
  readonly versionNumber: number
  readonly canBuild: boolean
  readonly busy: boolean
  readonly onSendFeedback?: (feedback: string) => void
}

type ViewportPreset = "desktop" | "tablet" | "mobile"

const VIEWPORT_CLASSES: Readonly<Record<ViewportPreset, string>> = {
  desktop: "w-full",
  tablet: "mx-auto w-full max-w-2xl",
  mobile: "mx-auto w-full max-w-sm",
}

const LOG_BADGE_VARIANT: Readonly<Record<StudioConsoleLevel, "warning" | "danger">> = {
  warn: "warning",
  error: "danger",
  network: "danger",
}

function triggerZipDownload(filename: string, bytes: Uint8Array): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  const blob = new Blob([buffer], { type: "application/zip" })
  const href = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = href
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(href)
}

function slugFileName(name: string, versionNumber: number): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "prototype"
  return `${base}-v${versionNumber}.zip`
}

interface StudioExplorerProps {
  readonly files: StudioFileMap
  readonly initialFiles: StudioFileMap
  readonly activePath: string
  readonly lockedFiles: ReadonlySet<string>
  readonly explorerTab: "files" | "search"
  readonly searchQuery: string
  readonly newFileName: string
  readonly fileError: string | undefined
  readonly onExplorerTabChange: (tab: "files" | "search") => void
  readonly onSelectFile: (filePath: string) => void
  readonly onToggleLock: (filePath: string) => void
  readonly onDeleteFile: (filePath: string) => void
  readonly onSearchChange: (value: string) => void
  readonly onNewFileNameChange: (value: string) => void
  readonly onCreateFile: () => void
}

function StudioExplorer({
  files,
  initialFiles,
  activePath,
  lockedFiles,
  explorerTab,
  searchQuery,
  newFileName,
  fileError,
  onExplorerTabChange,
  onSelectFile,
  onToggleLock,
  onDeleteFile,
  onSearchChange,
  onNewFileNameChange,
  onCreateFile,
}: StudioExplorerProps) {
  const filePaths = Object.keys(files).sort()
  const matches = searchStudioFiles(files, searchQuery)

  return (
    <Card className="flex flex-col gap-3 p-3">
      <Tabs
        value={explorerTab}
        variant="segmented"
        onValueChange={(next) => onExplorerTabChange(next as "files" | "search")}
      >
        <TabsList aria-label="Workspace explorer">
          <TabsTrigger value="files">Files ({filePaths.length})</TabsTrigger>
          <TabsTrigger value="search">Search</TabsTrigger>
        </TabsList>

        <TabsContent value="files" className="flex flex-col gap-2 pt-2">
          <form
            className="flex gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              onCreateFile()
            }}
          >
            <Input
              aria-label="New file path"
              placeholder="components/card.js"
              value={newFileName}
              onChange={(event) => onNewFileNameChange(event.target.value)}
              className="h-8 font-mono text-xs"
            />
            <Button type="submit" size="sm" variant="outline" className="h-8 shrink-0">
              Add
            </Button>
          </form>
          {fileError ? (
            <p role="alert" className="text-xs text-destructive">
              {fileError}
            </p>
          ) : null}

          <div className="flex max-h-60 flex-col gap-1 overflow-y-auto" role="list" aria-label="Project files">
            {filePaths.map((filePath) => {
              const isLocked = lockedFiles.has(filePath)
              const isModified = files[filePath] !== initialFiles[filePath]
              const isActive = filePath === activePath
              return (
                <div
                  key={filePath}
                  role="listitem"
                  className={cn(
                    "flex items-center justify-between gap-1 rounded-md px-2 py-1 text-xs",
                    isActive ? "bg-accent font-medium text-accent-foreground" : "hover:bg-muted",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectFile(filePath)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-mono"
                  >
                    <span className="truncate">{filePath}</span>
                    {isModified ? <span aria-label="Modified" className="size-1.5 shrink-0 rounded-full bg-info" /> : null}
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={isLocked ? `Unlock ${filePath}` : `Lock ${filePath}`}
                      aria-pressed={isLocked}
                      onClick={() => onToggleLock(filePath)}
                      className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {isLocked ? "Locked" : "Lock"}
                    </Button>
                    {filePaths.length > 1 ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${filePath}`}
                        disabled={isLocked}
                        onClick={() => onDeleteFile(filePath)}
                        className="h-6 px-1.5 text-xs text-muted-foreground hover:text-destructive"
                      >
                        Del
                      </Button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </TabsContent>

        <TabsContent value="search" className="flex flex-col gap-2 pt-2">
          <Input
            aria-label="Search across project files"
            placeholder="Search code and text…"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            className="h-8 text-xs"
          />
          {searchQuery.trim().length === 0 ? (
            <p className="text-xs text-muted-foreground">Type to search across all workspace files.</p>
          ) : matches.length === 0 ? (
            <p className="text-xs text-muted-foreground">No matches found.</p>
          ) : (
            <div className="flex max-h-60 flex-col gap-1 overflow-y-auto" role="list" aria-label="Search results">
              {matches.map((match) => (
                <button
                  key={`${match.path}:${match.lineNumber}:${match.lineText}`}
                  type="button"
                  onClick={() => onSelectFile(match.path)}
                  className="flex cursor-pointer flex-col gap-0.5 rounded-md border border-border px-2 py-1.5 text-left hover:bg-muted"
                >
                  <span className="font-mono text-xs font-medium text-foreground">
                    {match.path}:{match.lineNumber}
                  </span>
                  <span className="truncate font-mono text-xs text-muted-foreground">{match.lineText}</span>
                </button>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </Card>
  )
}

interface StudioPreviewPaneProps {
  readonly frameRef: RefObject<HTMLIFrameElement | null>
  readonly reloadNonce: number
  readonly srcDoc: string
  readonly viewport: ViewportPreset
  readonly ready: boolean
  readonly selectedElement: ReturnType<typeof useStudioBridge>["selectedElement"]
  readonly logs: ReturnType<typeof useStudioBridge>["logs"]
  readonly feedbackDraft: string
  readonly canBuild: boolean
  readonly busy: boolean
  readonly hasFeedbackHandler: boolean
  readonly onFeedbackDraftChange: (value: string) => void
  readonly onSendElementFeedback: () => void
  readonly onDismissElement: () => void
  readonly onClearLogs: () => void
}

function StudioPreviewPane({
  frameRef,
  reloadNonce,
  srcDoc,
  viewport,
  ready,
  selectedElement,
  logs,
  feedbackDraft,
  canBuild,
  busy,
  hasFeedbackHandler,
  onFeedbackDraftChange,
  onSendElementFeedback,
  onDismissElement,
  onClearLogs,
}: StudioPreviewPaneProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="flex flex-col gap-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Instant live preview</span>
          <Badge variant={ready ? "success" : "neutral"} dot>
            {ready ? "Live" : "Loading"}
          </Badge>
        </div>

        {selectedElement ? (
          <div
            role="region"
            aria-label="Selected element"
            className="flex flex-col gap-2 rounded-lg border border-border bg-muted p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Badge variant="info">Target</Badge>
                <span className="truncate font-mono text-xs font-medium text-foreground">
                  {selectedElement.selector}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <CopyButton value={selectedElement.selector} label="Copy selector" />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onDismissElement}
                  className="h-7 px-2 text-xs"
                >
                  Dismiss
                </Button>
              </div>
            </div>
            {selectedElement.textSnippet ? (
              <p className="truncate text-xs text-muted-foreground">
                “{selectedElement.textSnippet}”
              </p>
            ) : null}
            {hasFeedbackHandler && canBuild ? (
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  onSendElementFeedback()
                }}
              >
                <Input
                  aria-label="Element feedback"
                  placeholder="Describe the change for this element…"
                  value={feedbackDraft}
                  onChange={(event) => onFeedbackDraftChange(event.target.value)}
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm" disabled={busy} className="h-8 shrink-0">
                  Send to agent
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}

        <div className="overflow-hidden rounded-lg border border-border bg-muted p-2">
          <div className={cn("transition-all", VIEWPORT_CLASSES[viewport])}>
            <iframe
              key={reloadNonce}
              ref={frameRef}
              title="Live Studio preview"
              srcDoc={srcDoc}
              sandbox="allow-scripts allow-forms"
              className="block h-112 w-full rounded-md border border-border bg-background"
            />
          </div>
        </div>
      </Card>

      <Card className="flex flex-col gap-2 p-3" aria-label="Browser console">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-foreground">Browser console</span>
            <Badge variant={logs.length > 0 ? "warning" : "neutral"}>
              {logs.length}
            </Badge>
          </div>
          {logs.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClearLogs}
              className="h-7 px-2 text-xs"
            >
              Clear console
            </Button>
          ) : null}
        </div>
        {logs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No warnings or errors captured.</p>
        ) : (
          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto" role="list" aria-label="Console entries">
            {logs.map((entry) => (
              <div
                key={entry.id}
                role="listitem"
                className="flex items-start gap-2 rounded-md border border-border bg-muted px-2.5 py-1.5 font-mono text-xs"
              >
                <Badge variant={LOG_BADGE_VARIANT[entry.level]}>{entry.level}</Badge>
                <span className="min-w-0 flex-1 break-words text-foreground">{entry.message}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

export function BrowserStudio({
  projectName,
  versionNumber,
  canBuild,
  busy,
  onSendFeedback,
}: BrowserStudioProps) {
  const { toast } = useToast()
  const [initialFiles] = useState<StudioFileMap>(() => createInitialStudioFiles(projectName, versionNumber))
  const [files, setFiles] = useState<StudioFileMap>(() => initialFiles)
  const [activePath, setActivePath] = useState<string>("index.html")
  const [lockedFiles, setLockedFiles] = useState<ReadonlySet<string>>(() => new Set())
  const [explorerTab, setExplorerTab] = useState<"files" | "search">("files")
  const [editorTab, setEditorTab] = useState<"code" | "diff">("code")
  const [viewport, setViewport] = useState<ViewportPreset>("desktop")
  const [searchQuery, setSearchQuery] = useState("")
  const [newFileName, setNewFileName] = useState("")
  const [fileError, setFileError] = useState<string | undefined>(undefined)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [feedbackDraft, setFeedbackDraft] = useState("")

  const frameRef = useRef<HTMLIFrameElement>(null)
  const [sessionId] = useState(() => `slop-studio-${versionNumber}-${Math.random().toString(36).slice(2, 10)}`)
  const [bridgeController] = useState(() => createStudioBridgeController(sessionId, () => frameRef.current))
  const bridge = useStudioBridge(bridgeController)

  const activeContent = files[activePath] ?? ""
  const activeInitial = initialFiles[activePath] ?? ""
  const activeLocked = lockedFiles.has(activePath)
  const activeDiff = buildUnifiedDiff(activeInitial, activeContent)
  const modifiedCount = Object.keys(files).filter((filePath) => files[filePath] !== initialFiles[filePath]).length
  const srcDoc = buildPreviewSrcDoc(files, {
    sessionId,
    inspectorEnabled: bridge.inspectorActive,
  })

  const updateActiveContent = (nextValue: string) => {
    if (activeLocked) return
    setFiles((prev) => ({ ...prev, [activePath]: nextValue }))
  }

  const toggleLock = (filePath: string) => {
    setLockedFiles((prev) => {
      const next = new Set(prev)
      if (next.has(filePath)) next.delete(filePath)
      else next.add(filePath)
      return next
    })
  }

  const createFile = () => {
    const normalized = normalizeStudioPath(newFileName)
    if (!normalized) {
      setFileError("Use a clean relative path such as styles.css or src/widget.js.")
      return
    }
    if (normalized in files) {
      setFileError(`${normalized} already exists.`)
      return
    }
    setFiles((prev) => ({ ...prev, [normalized]: "" }))
    setActivePath(normalized)
    setNewFileName("")
    setFileError(undefined)
  }

  const deleteFile = (filePath: string) => {
    if (lockedFiles.has(filePath)) return
    const remaining = Object.keys(files).filter((entry) => entry !== filePath).sort()
    if (remaining.length === 0) return
    setFiles((prev) => {
      const next: Record<string, string> = {}
      for (const key of remaining) next[key] = prev[key] ?? ""
      return next
    })
    if (activePath === filePath) setActivePath(remaining[0] ?? "index.html")
  }

  const downloadArchive = () => {
    const zipBytes = buildStudioZip(files)
    const filename = slugFileName(projectName, versionNumber)
    triggerZipDownload(filename, zipBytes)
    toast({ title: `Downloaded ${filename}`, variant: "success" })
  }

  const sendElementFeedback = () => {
    const selected = bridge.selectedElement
    if (!selected || !onSendFeedback) return
    const note = feedbackDraft.trim()
    const targetSummary = selected.textSnippet
      ? `${selected.selector} ("${selected.textSnippet}")`
      : selected.selector
    const prompt = note
      ? `Update ${targetSummary}: ${note}`
      : `Inspect and improve ${targetSummary} in the prototype.`
    onSendFeedback(prompt)
    setFeedbackDraft("")
    bridgeController.clearSelectedElement()
  }

  return (
    <div className="flex flex-col gap-4" aria-label="Live Browser Studio">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-foreground">{projectName || "Prototype"}</span>
          <Badge variant="neutral">v{versionNumber}</Badge>
          {modifiedCount > 0 ? <Badge variant="info">{modifiedCount} edited</Badge> : null}
          {lockedFiles.size > 0 ? <Badge variant="warning">{lockedFiles.size} locked</Badge> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={viewport}
            variant="segmented"
            onValueChange={(next) => setViewport(next as ViewportPreset)}
          >
            <TabsList aria-label="Preview viewport">
              <TabsTrigger value="desktop">Desktop</TabsTrigger>
              <TabsTrigger value="tablet">Tablet</TabsTrigger>
              <TabsTrigger value="mobile">Mobile</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            type="button"
            size="sm"
            variant={bridge.inspectorActive ? "primary" : "outline"}
            aria-pressed={bridge.inspectorActive}
            onClick={() => bridgeController.setInspectorActive(!bridge.inspectorActive, frameRef.current)}
          >
            {bridge.inspectorActive ? "Inspecting…" : "Inspect element"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              bridgeController.resetReady()
              setReloadNonce((n) => n + 1)
            }}
          >
            Reload
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={downloadArchive}>
            Download ZIP
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <StudioExplorer
            files={files}
            initialFiles={initialFiles}
            activePath={activePath}
            lockedFiles={lockedFiles}
            explorerTab={explorerTab}
            searchQuery={searchQuery}
            newFileName={newFileName}
            fileError={fileError}
            onExplorerTabChange={setExplorerTab}
            onSelectFile={(filePath) => {
              setActivePath(filePath)
              setExplorerTab("files")
            }}
            onToggleLock={toggleLock}
            onDeleteFile={deleteFile}
            onSearchChange={setSearchQuery}
            onNewFileNameChange={setNewFileName}
            onCreateFile={createFile}
          />

          <Card className="flex flex-col gap-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-mono text-xs font-medium text-foreground">{activePath}</span>
                {activeLocked ? <Badge variant="warning">Locked</Badge> : null}
              </div>
              <div className="flex items-center gap-2">
                {activeDiff && !activeLocked ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => updateActiveContent(activeInitial)}
                    className="h-7 px-2 text-xs"
                  >
                    Reset
                  </Button>
                ) : null}
                <Tabs
                  value={editorTab}
                  variant="segmented"
                  onValueChange={(next) => setEditorTab(next as "code" | "diff")}
                >
                  <TabsList aria-label="Editor view">
                    <TabsTrigger value="code">Code</TabsTrigger>
                    <TabsTrigger value="diff">Diff</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </div>

            {editorTab === "code" ? (
              <Textarea
                aria-label={`Edit ${activePath}`}
                readOnly={activeLocked}
                value={activeContent}
                onChange={(event) => updateActiveContent(event.target.value)}
                className="min-h-64 font-mono text-xs leading-relaxed"
              />
            ) : activeDiff ? (
              <DiffView filename={activePath} diff={activeDiff} showLineNumbers />
            ) : (
              <EmptyState title="No changes in this file" />
            )}
          </Card>
        </div>

        <StudioPreviewPane
          frameRef={frameRef}
          reloadNonce={reloadNonce}
          srcDoc={srcDoc}
          viewport={viewport}
          ready={bridge.ready}
          selectedElement={bridge.selectedElement}
          logs={bridge.logs}
          feedbackDraft={feedbackDraft}
          canBuild={canBuild}
          busy={busy}
          hasFeedbackHandler={Boolean(onSendFeedback)}
          onFeedbackDraftChange={setFeedbackDraft}
          onSendElementFeedback={sendElementFeedback}
          onDismissElement={() => bridgeController.clearSelectedElement()}
          onClearLogs={() => bridgeController.clearLogs()}
        />
      </div>
    </div>
  )
}
