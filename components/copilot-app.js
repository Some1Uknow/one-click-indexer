'use client'

import { startTransition, useDeferredValue, useMemo, useState } from 'react'
import {
  buildFileTree,
  buildScaffoldPrompt,
  describeFile,
  renderHighlightedCode,
} from '../src/lib/editor.js'

const SAMPLE_PROGRAMS = [
  {
    label: 'Jupiter',
    programId: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  },
  {
    label: 'Orca Whirlpool',
    programId: 'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',
  },
  {
    label: 'SPL Token',
    programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  },
]

const EMPTY_PREVIEW = 'Run an analysis to preview the generated project.'

export function CopilotApp() {
  const [programId, setProgramId] = useState('')
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [project, setProject] = useState(null)
  const [bundleFiles, setBundleFiles] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [copyLabel, setCopyLabel] = useState('Copy')
  const [promptLabel, setPromptLabel] = useState('Copy AI prompt')

  const activeContent = bundleFiles?.[selectedFile] ?? ''
  const deferredContent = useDeferredValue(activeContent)
  const fileTree = useMemo(
    () => buildFileTree(project?.bundle.files ?? []),
    [project?.bundle.files],
  )
  const activePreviewHtml = useMemo(() => {
    if (!selectedFile || !deferredContent) {
      return EMPTY_PREVIEW
    }

    return renderHighlightedCode(selectedFile, deferredContent)
  }, [deferredContent, selectedFile])

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedProgramId = programId.trim()

    if (!trimmedProgramId) {
      setStatus('Enter a Solana program ID to continue.', true)
      return
    }

    setIsLoading(true)
    resetResults()
    setStatus('Sampling live SQD Portal data and generating the starter project...', false)

    try {
      const analysisResponse = await fetch('/api/projects/analyze', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
        },
        body: JSON.stringify({ programId: trimmedProgramId }),
      })

      const analysisPayload = await analysisResponse.json()

      if (!analysisResponse.ok) {
        throw new Error(analysisPayload.message || 'Analysis failed')
      }

      const bundleResponse = await fetch(`/api/projects/${analysisPayload.projectId}/bundle`, {
        cache: 'no-store',
      })
      const bundlePayload = await bundleResponse.json()

      if (!bundleResponse.ok) {
        throw new Error(bundlePayload.message || 'Bundle fetch failed')
      }

      startTransition(() => {
        setProject(analysisPayload)
        setBundleFiles(bundlePayload.files)
        setSelectedFile(analysisPayload.bundle.files[0] || null)
      })

      setStatus('Starter project generated.', false)
    } catch (error) {
      setStatus(error.message, true)
    } finally {
      setIsLoading(false)
    }
  }

  function handleSampleClick(nextProgramId) {
    setProgramId(nextProgramId)
    resetResults()
    setStatus('Program selected. Analyze to generate a fresh starter project.', false)
  }

  function handleInputChange(event) {
    const nextValue = event.target.value
    setProgramId(nextValue)

    if (project) {
      resetResults()
      setStatus('Input changed. Analyze again to refresh the starter.', false)
    }
  }

  async function handleCopyFile() {
    if (!selectedFile || !bundleFiles?.[selectedFile]) {
      return
    }

    await navigator.clipboard.writeText(bundleFiles[selectedFile])
    setCopyLabel('Copied')
    window.setTimeout(() => setCopyLabel('Copy'), 1400)
  }

  async function handleCopyPrompt() {
    const prompt = buildScaffoldPrompt(project, bundleFiles)

    if (!prompt) {
      return
    }

    await navigator.clipboard.writeText(prompt)
    setPromptLabel('Copied prompt')
    window.setTimeout(() => setPromptLabel('Copy AI prompt'), 1600)
  }

  function handleExportZip() {
    if (!project) {
      return
    }

    window.location.href = `/api/projects/${project.projectId}/export`
  }

  const bundleMeta = project
    ? `Project ${project.bundle.projectName} · ${project.projectId.slice(0, 8)}`
    : ''
  const fileCountLabel = project ? `${project.bundle.files.length} files` : '0 files'
  const projectLabel = project ? `generated / ${project.bundle.projectName}` : 'No project loaded'
  const fileMeta = selectedFile && activeContent ? describeFile(selectedFile, activeContent) : 'No file selected'

  return (
    <div className="page-shell">
      <main className="app-frame">
        <header className="topbar">
          <div className="topbar-brand">
            <p className="logo">
              solana<span className="logo-accent">.indexer</span>
            </p>
            <p className="header-sub">Paste a program ID -&gt; get a runnable starter</p>
          </div>
        </header>

        <section className="intro-grid">
          <section className="panel panel-form" aria-labelledby="analyze-title">
            <div className="panel-head">
              <div>
                <p className="mono-kicker mono-kicker-small">Analyze</p>
                <h1 id="analyze-title">Paste a Solana program ID</h1>
              </div>
            </div>

            <form className="analyze-form" onSubmit={handleSubmit}>
              <label className="field-label" htmlFor="program-id">
                Program ID
              </label>
              <div className="input-row">
                <input
                  id="program-id"
                  name="programId"
                  className="text-input"
                  autoComplete="off"
                  spellCheck="false"
                  placeholder="JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
                  value={programId}
                  onChange={handleInputChange}
                />
                <button className="primary-button" type="submit" disabled={isLoading}>
                  {isLoading ? 'Analyzing…' : 'Analyze'}
                </button>
              </div>
            </form>

            <div className="sample-row" aria-label="Sample programs">
              {SAMPLE_PROGRAMS.map((sample) => (
                <button
                  key={sample.programId}
                  className="chip-button"
                  type="button"
                  onClick={() => handleSampleClick(sample.programId)}
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className={`form-message${isError ? ' error' : ''}`} role="status" aria-live="polite">
              {message}
            </div>
          </section>
        </section>

        <section className="results" aria-live="polite">
          <div className="workspace-shell">
            <section className="panel workspace-panel bundle-panel">
              <div className="panel-head panel-head-tight">
                <div>
                  <p className="mono-kicker mono-kicker-small">Bundle</p>
                  <h2>Generated starter project</h2>
                </div>
                <p className="panel-caption panel-caption-left">{bundleMeta}</p>
              </div>

              <div className="editor-shell">
                <div className="editor-toolbar">
                  <div className="editor-window-controls" aria-hidden="true">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <div className="editor-toolbar-title">
                    <p className="editor-toolbar-label">Workspace</p>
                    <p className="editor-toolbar-path">{projectLabel}</p>
                  </div>
                  <div className="editor-toolbar-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={!project}
                      onClick={handleExportZip}
                    >
                      Export zip
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={!project}
                      onClick={handleCopyPrompt}
                    >
                      {promptLabel}
                    </button>
                  </div>
                </div>

                <div className="editor-layout">
                  <aside className="editor-sidebar">
                    <div className="editor-sidebar-head">
                      <p className="editor-pane-label">Explorer</p>
                      <p className="editor-pane-meta">{fileCountLabel}</p>
                    </div>
                    <div className="editor-tree-root">
                      <div className="tree-folder is-open">
                        <button type="button" className="tree-folder-button" disabled>
                          <span className="tree-folder-caret" aria-hidden="true"></span>
                          <span>{project?.bundle.projectName ?? 'generated-project'}</span>
                        </button>
                        <div className="file-tree">
                          <TreeNodes
                            nodes={fileTree}
                            activeFile={selectedFile}
                            onSelectFile={(filePath) => {
                              startTransition(() => setSelectedFile(filePath))
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </aside>

                  <div className="editor-main">
                    <div className="editor-tabbar">
                      <div className="editor-tab active">
                        <span className="editor-tab-dot" aria-hidden="true"></span>
                        <span className="code-filename">{selectedFile || 'Select a file'}</span>
                      </div>
                      <div className="editor-tab-actions">
                        <p className="editor-pane-meta">{fileMeta}</p>
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={!activeContent}
                          onClick={handleCopyFile}
                        >
                          {copyLabel}
                        </button>
                      </div>
                    </div>
                    <pre className="code-preview">
                      <code dangerouslySetInnerHTML={{ __html: activePreviewHtml }} />
                    </pre>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  )

  function resetResults() {
    setProject(null)
    setBundleFiles(null)
    setSelectedFile(null)
    setCopyLabel('Copy')
    setPromptLabel('Copy AI prompt')
  }

  function setStatus(nextMessage, nextIsError) {
    setMessage(nextMessage)
    setIsError(nextIsError)
  }
}

function TreeNodes({ activeFile, nodes, onSelectFile, depth = 0 }) {
  return nodes.map((node) => {
    if (node.type === 'folder') {
      return (
        <div key={node.path} className={`tree-entry tree-entry-depth-${Math.min(depth, 3)}`}>
          <button type="button" className="tree-folder-button" disabled>
            <span className="tree-folder-caret" aria-hidden="true"></span>
            <span>{node.name}</span>
          </button>
          <div className="file-tree">
            <TreeNodes
              activeFile={activeFile}
              nodes={node.children || []}
              onSelectFile={onSelectFile}
              depth={depth + 1}
            />
          </div>
        </div>
      )
    }

    return (
      <div key={node.path} className={`tree-entry tree-entry-depth-${Math.min(depth, 3)}`}>
        <button
          type="button"
          className={`tree-file-button${activeFile === node.path ? ' active' : ''}`}
          onClick={() => onSelectFile(node.path)}
        >
          <span className="tree-file-icon" aria-hidden="true"></span>
          <span>{node.name}</span>
        </button>
      </div>
    )
  })
}
