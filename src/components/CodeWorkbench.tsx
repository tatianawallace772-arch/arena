import React, { useEffect, useRef, useState } from 'react';
import Editor, { DiffEditor, type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import {
  Bug,
  Columns2,
  ExternalLink,
  Eye,
  FileCode2,
  GitCompare,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { getFileBadge, getRunCommandForFile } from '../lib/languages';
import type { CenterViewMode, DiffState, IdeSettings, OpenTab, WorkspaceMode } from '../types';

interface CodeWorkbenchProps {
  tabs: OpenTab[];
  activePath: string | null;
  secondaryPath: string | null;
  viewMode: CenterViewMode;
  diffState: DiffState | null;
  previewPath: string;
  previewNonce: number;
  settings: IdeSettings;
  workspaceMode: WorkspaceMode;
  onSelectTab: (path: string) => void;
  onSelectSecondary: (path: string) => void;
  onCloseTab: (path: string) => void;
  onChangeContent: (path: string, value: string) => void;
  onSaveFile: (path: string) => void;
  onRunActiveFile: () => void;
  onChangeViewMode: (mode: CenterViewMode) => void;
  onRefreshPreview: () => void;
  onCloseDiff: () => void;
  onCursorChange: (line: number, col: number) => void;
  onSelectionChange: (selectedText: string) => void;
  onAskNovaWithSelection: (action: 'explain' | 'refactor' | 'fix' | 'tests' | 'speak', code: string) => void;
  editorInstanceRef: React.MutableRefObject<Monaco.editor.IStandaloneCodeEditor | null>;
  jumpRequest: { path: string; line: number; col: number; nonce: number } | null;
}

export const CodeWorkbench: React.FC<CodeWorkbenchProps> = ({
  tabs,
  activePath,
  secondaryPath,
  viewMode,
  diffState,
  previewPath,
  previewNonce,
  settings,
  workspaceMode,
  onSelectTab,
  onSelectSecondary,
  onCloseTab,
  onChangeContent,
  onSaveFile,
  onRunActiveFile,
  onChangeViewMode,
  onRefreshPreview,
  onCloseDiff,
  onCursorChange,
  onSelectionChange,
  onAskNovaWithSelection,
  editorInstanceRef,
  jumpRequest,
}) => {
  const activeTab = tabs.find((t) => t.path === activePath) || null;
  const secondaryTab = tabs.find((t) => t.path === secondaryPath) || tabs.find((t) => t.path !== activePath) || null;
  const [selectedCode, setSelectedCode] = useState('');
  const lastJumpNonce = useRef(0);

  useEffect(() => {
    if (!jumpRequest || jumpRequest.nonce === lastJumpNonce.current) return;
    if (jumpRequest.path !== activePath) return;
    const ed = editorInstanceRef.current;
    if (!ed) return;
    lastJumpNonce.current = jumpRequest.nonce;
    ed.revealLineInCenter(jumpRequest.line);
    ed.setPosition({ lineNumber: jumpRequest.line, column: jumpRequest.col || 1 });
    ed.focus();
  }, [jumpRequest, activePath, editorInstanceRef]);

  const handleMount: OnMount = (editor, monaco) => {
    editorInstanceRef.current = editor;

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (activePath) onSaveFile(activePath);
    });

    editor.onDidChangeCursorPosition((ev) => {
      onCursorChange(ev.position.lineNumber, ev.position.column);
    });

    editor.onDidChangeCursorSelection(() => {
      const sel = editor.getSelection();
      const model = editor.getModel();
      if (!sel || !model || sel.isEmpty()) {
        setSelectedCode('');
        onSelectionChange('');
        return;
      }
      const txt = model.getValueInRange(sel);
      setSelectedCode(txt.trim().length > 2 ? txt : '');
      onSelectionChange(txt);
    });
  };

  const runInfo = activeTab ? getRunCommandForFile(activeTab.path) : null;
  const isDirty = activeTab ? activeTab.content !== activeTab.savedContent : false;
  const previewUrl = `/api/preview/${workspaceMode}/${previewPath.replace(/^\/+/, '')}?v=${previewNonce}`;

  return (
    <div className="workbench">
      {/* Editor Tab Bar & Mode Controls */}
      <div className="workbench-tabbar">
        <div className="tabs-scroll" role="tablist">
          {tabs.map((tab) => {
            const dirty = tab.content !== tab.savedContent;
            const badge = getFileBadge(tab.path);
            const active = tab.path === activePath && viewMode !== 'preview' && viewMode !== 'diff';
            return (
              <div
                key={tab.path}
                role="tab"
                tabIndex={0}
                className={`editor-tab ${active ? 'active' : ''}`}
                onClick={() => {
                  onSelectTab(tab.path);
                  if (viewMode === 'preview' || viewMode === 'diff') onChangeViewMode('editor');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onSelectTab(tab.path);
                    if (viewMode === 'preview' || viewMode === 'diff') onChangeViewMode('editor');
                  }
                }}
                title={tab.path}
              >
                <span className="file-ext-pill" style={{ color: badge.color }}>
                  {badge.label}
                </span>
                <span className="tab-name">{tab.name}</span>
                {dirty && <span className="dirty-dot" title="Unsaved changes" />}
                <button
                  className="tab-close-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.path);
                  }}
                  title="Close tab"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="workbench-actions">
          {activeTab && (
            <button
              className={`wb-btn ${isDirty ? 'highlight' : ''}`}
              onClick={() => onSaveFile(activeTab.path)}
              title="Save file (Ctrl+S)"
            >
              <Save size={13} /> Save
            </button>
          )}
          {runInfo && (
            <button
              className="wb-btn run"
              onClick={onRunActiveFile}
              title={runInfo.isPreview ? 'Open Live Web Preview' : `Run: ${runInfo.cmd}`}
            >
              <Play size={13} /> {runInfo.isPreview ? 'Preview' : 'Run'}
            </button>
          )}
          <div className="wb-mode-group">
            <button
              className={`icon-btn ${viewMode === 'editor' ? 'active' : ''}`}
              onClick={() => onChangeViewMode('editor')}
              title="Single Editor"
            >
              <FileCode2 size={14} />
            </button>
            <button
              className={`icon-btn ${viewMode === 'split' ? 'active' : ''}`}
              onClick={() => onChangeViewMode(viewMode === 'split' ? 'editor' : 'split')}
              title="Split Editor Side-by-Side"
            >
              <Columns2 size={14} />
            </button>
            <button
              className={`icon-btn ${viewMode === 'preview' ? 'active' : ''}`}
              onClick={() => onChangeViewMode(viewMode === 'preview' ? 'editor' : 'preview')}
              title="Live Web Preview"
            >
              <Eye size={14} />
            </button>
            {diffState && (
              <button
                className={`icon-btn ${viewMode === 'diff' ? 'active' : ''}`}
                onClick={() => onChangeViewMode('diff')}
                title="View Diff"
              >
                <GitCompare size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Breadcrumb + Inline Selection AI Actions */}
      {activeTab && viewMode !== 'preview' && viewMode !== 'diff' && (
        <div className="workbench-subbar">
          <div className="breadcrumbs">
            <span className="crumb-root">{workspaceMode === 'repo' ? 'repo' : 'workspace'}</span>
            {activeTab.path.split('/').map((part, idx) => (
              <React.Fragment key={idx}>
                <span className="crumb-sep">/</span>
                <span className="crumb-part">{part}</span>
              </React.Fragment>
            ))}
            <span className="crumb-lang">{activeTab.language}</span>
          </div>

          {selectedCode && (
            <div className="inline-ai-bar">
              <span className="inline-ai-label">
                <Sparkles size={11} /> Selection ({selectedCode.split('\n').length} ln):
              </span>
              <button onClick={() => onAskNovaWithSelection('explain', selectedCode)}>
                <Wand2 size={11} /> Explain
              </button>
              <button onClick={() => onAskNovaWithSelection('refactor', selectedCode)}>
                <Sparkles size={11} /> Refactor
              </button>
              <button onClick={() => onAskNovaWithSelection('fix', selectedCode)}>
                <Bug size={11} /> Fix
              </button>
              <button onClick={() => onAskNovaWithSelection('speak', selectedCode)}>
                <Volume2 size={11} /> Speak
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Editor / Split / Diff / Preview Canvas */}
      <div className="workbench-surface">
        {viewMode === 'preview' ? (
          <div className="preview-pane">
            <div className="preview-toolbar">
              <span className="preview-url-pill">Live Preview • {previewPath}</span>
              <div className="preview-toolbar-actions">
                <button className="wb-btn" onClick={onRefreshPreview} title="Reload preview">
                  <RefreshCw size={12} /> Reload
                </button>
                <a
                  className="wb-btn"
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open in new tab"
                >
                  <ExternalLink size={12} /> Open
                </a>
                <button className="wb-btn" onClick={() => onChangeViewMode('editor')}>
                  Back to Code
                </button>
              </div>
            </div>
            <iframe
              key={previewNonce}
              src={previewUrl}
              title="Gingerbread Live Web Preview"
              className="preview-iframe"
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
            />
          </div>
        ) : viewMode === 'diff' && diffState ? (
          <div className="diff-pane">
            <div className="preview-toolbar">
              <span className="preview-url-pill">
                Diff Viewer • {diffState.path} {diffState.label ? `(${diffState.label})` : ''}
              </span>
              <button className="wb-btn" onClick={onCloseDiff}>
                <X size={12} /> Close Diff
              </button>
            </div>
            <div className="diff-editor-wrap">
              <DiffEditor
                original={diffState.original}
                modified={diffState.modified}
                language={activeTab?.language || 'plaintext'}
                theme={settings.theme}
                options={{
                  readOnly: true,
                  renderSideBySide: true,
                  fontSize: settings.fontSize,
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                  minimap: { enabled: false },
                }}
              />
            </div>
          </div>
        ) : !activeTab ? (
          <div className="empty-workbench">
            <img src="/nova/nova-peace.png" alt="Gingerbread Starr Nova" className="empty-nova-art" />
            <h2>Gingerbread Starr Nova&apos;s AI IDE</h2>
            <p>
              Pick any file from the Explorer, press <kbd>Ctrl+P</kbd> to Quick Open, or ask Nova on the
              right to bake a new project straight into your Linux workspace!
            </p>
            <div className="empty-shortcuts">
              <div><kbd>Ctrl+P</kbd> Quick Open</div>
              <div><kbd>Ctrl+Shift+P</kbd> Command Palette</div>
              <div><kbd>Ctrl+S</kbd> Save File</div>
              <div><kbd>Ctrl+`</kbd> Toggle Terminal</div>
            </div>
          </div>
        ) : activeTab.binary ? (
          <div className="empty-workbench">
            <p>Binary file ({activeTab.path}) cannot be displayed as text.</p>
          </div>
        ) : viewMode === 'split' ? (
          <div className="split-editor-grid">
            <div className="split-pane">
              <div className="split-pane-header">{activeTab.path}</div>
              <div className="monaco-host">
                <Editor
                  path={activeTab.path}
                  value={activeTab.content}
                  language={activeTab.language}
                  theme={settings.theme}
                  onMount={handleMount}
                  onChange={(val) => onChangeContent(activeTab.path, val ?? '')}
                  options={{
                    fontSize: settings.fontSize,
                    tabSize: settings.tabSize,
                    minimap: { enabled: settings.minimap },
                    wordWrap: settings.wordWrap ? 'on' : 'off',
                    fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                    fontLigatures: true,
                    smoothScrolling: true,
                    cursorBlinking: 'smooth',
                    padding: { top: 10 },
                    automaticLayout: true,
                  }}
                />
              </div>
            </div>
            <div className="split-pane">
              <div className="split-pane-header split-select-row">
                <select
                  value={secondaryTab?.path || ''}
                  onChange={(e) => onSelectSecondary(e.target.value)}
                  className="split-file-select"
                >
                  {tabs.map((t) => (
                    <option key={t.path} value={t.path}>
                      {t.path}
                    </option>
                  ))}
                </select>
              </div>
              <div className="monaco-host">
                {secondaryTab ? (
                  <Editor
                    path={`split://${secondaryTab.path}`}
                    value={secondaryTab.content}
                    language={secondaryTab.language}
                    theme={settings.theme}
                    onChange={(val) => onChangeContent(secondaryTab.path, val ?? '')}
                    options={{
                      fontSize: settings.fontSize,
                      tabSize: settings.tabSize,
                      minimap: { enabled: false },
                      wordWrap: settings.wordWrap ? 'on' : 'off',
                      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                      smoothScrolling: true,
                      padding: { top: 10 },
                      automaticLayout: true,
                    }}
                  />
                ) : (
                  <div className="empty-split">Open another tab to compare side-by-side</div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="monaco-host">
            <Editor
              path={activeTab.path}
              value={activeTab.content}
              language={activeTab.language}
              theme={settings.theme}
              onMount={handleMount}
              onChange={(val) => onChangeContent(activeTab.path, val ?? '')}
              options={{
                fontSize: settings.fontSize,
                tabSize: settings.tabSize,
                minimap: { enabled: settings.minimap },
                wordWrap: settings.wordWrap ? 'on' : 'off',
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                fontLigatures: true,
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                bracketPairColorization: { enabled: true },
                padding: { top: 12 },
                automaticLayout: true,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
