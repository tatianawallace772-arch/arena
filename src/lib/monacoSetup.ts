import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';

let initialized = false;

export function setupMonaco(): void {
  if (initialized) return;
  initialized = true;

  const globalScope = self as unknown as {
    MonacoEnvironment?: {
      getWorker: (_moduleId: string, label: string) => Worker;
    };
  };

  globalScope.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      if (label === 'json') return new jsonWorker();
      if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
      if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
      if (label === 'typescript' || label === 'javascript') return new tsWorker();
      return new editorWorker();
    },
  };

  loader.config({ monaco });

  // Theme 1: Gingerbread Starr Dark (Warm Roasted Cocoa + Gold + Emerald + Frosted Mint)
  monaco.editor.defineTheme('gingerbread-starr-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'FFF6E5', background: '181210' },
      { token: 'comment', foreground: '8C705B', fontStyle: 'italic' },
      { token: 'keyword', foreground: '6FE3D2', fontStyle: 'bold' },
      { token: 'keyword.control', foreground: 'FF6B84', fontStyle: 'bold' },
      { token: 'string', foreground: '5CE6A0' },
      { token: 'string.escape', foreground: 'F5B942' },
      { token: 'number', foreground: 'FFAE6B' },
      { token: 'constant', foreground: 'FFAE6B' },
      { token: 'type', foreground: 'FFD479' },
      { token: 'type.identifier', foreground: 'FFD479' },
      { token: 'class', foreground: 'FFD479', fontStyle: 'bold' },
      { token: 'function', foreground: 'F5B942' },
      { token: 'variable', foreground: 'FFF2DC' },
      { token: 'tag', foreground: 'FF6B84' },
      { token: 'attribute.name', foreground: 'F5B942' },
      { token: 'attribute.value', foreground: '5CE6A0' },
      { token: 'delimiter', foreground: 'C9A78A' },
      { token: 'operator', foreground: '6FE3D2' },
    ],
    colors: {
      'editor.background': '#181210',
      'editor.foreground': '#FFF6E5',
      'editor.lineHighlightBackground': '#261C17',
      'editor.selectionBackground': '#5A3A28CC',
      'editor.inactiveSelectionBackground': '#3D281D88',
      'editorCursor.foreground': '#F5B942',
      'editorLineNumber.foreground': '#755B48',
      'editorLineNumber.activeForeground': '#F5B942',
      'editorIndentGuide.background1': '#2F231C',
      'editorIndentGuide.activeBackground1': '#5C4334',
      'editorGutter.background': '#181210',
      'editorWidget.background': '#231A16',
      'editorWidget.border': '#4A362A',
      'editorSuggestWidget.background': '#231A16',
      'editorSuggestWidget.selectedBackground': '#3B2A21',
      'diffEditor.insertedTextBackground': '#2CE08D22',
      'diffEditor.removedTextBackground': '#E6395628',
      'scrollbarSlider.background': '#5C433455',
      'scrollbarSlider.hoverBackground': '#8A654D88',
    },
  });

  // Theme 2: Peppermint Midnight (Deep Winter Pine-Slate + Peppermint + Berry)
  monaco.editor.defineTheme('peppermint-midnight', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'ECF9F4', background: '0F171A' },
      { token: 'comment', foreground: '5E7C82', fontStyle: 'italic' },
      { token: 'keyword', foreground: '55E6B8', fontStyle: 'bold' },
      { token: 'string', foreground: 'FFD479' },
      { token: 'number', foreground: 'FF7B93' },
      { token: 'function', foreground: '7AD7F0' },
      { token: 'type', foreground: '8EF0D0' },
      { token: 'tag', foreground: 'FF6B84' },
    ],
    colors: {
      'editor.background': '#0F171A',
      'editor.foreground': '#ECF9F4',
      'editor.lineHighlightBackground': '#172328',
      'editor.selectionBackground': '#1F4B43CC',
      'editorCursor.foreground': '#2CE08D',
      'editorLineNumber.foreground': '#4A6870',
      'editorLineNumber.activeForeground': '#2CE08D',
      'editorGutter.background': '#0F171A',
      'editorWidget.background': '#152025',
      'editorWidget.border': '#294048',
    },
  });

  // Theme 3: Frosted Cream Light (Cozy Vanilla Icing Parchment + Gingerbread + Forest Emerald)
  monaco.editor.defineTheme('frosted-cream-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: '', foreground: '2E1F18', background: 'FFFBF2' },
      { token: 'comment', foreground: '9C816B', fontStyle: 'italic' },
      { token: 'keyword', foreground: '0E7A65', fontStyle: 'bold' },
      { token: 'string', foreground: 'B54716' },
      { token: 'number', foreground: 'C42B49' },
      { token: 'function', foreground: '7A4414', fontStyle: 'bold' },
      { token: 'type', foreground: '136C80' },
      { token: 'tag', foreground: 'C42B49' },
    ],
    colors: {
      'editor.background': '#FFFBF2',
      'editor.foreground': '#2E1F18',
      'editor.lineHighlightBackground': '#F6EBDA',
      'editor.selectionBackground': '#F5B94255',
      'editorCursor.foreground': '#C42B49',
      'editorLineNumber.foreground': '#B0947C',
      'editorLineNumber.activeForeground': '#8C4E19',
      'editorGutter.background': '#FFFBF2',
      'editorWidget.background': '#FAF0DF',
      'editorWidget.border': '#DFCBB2',
    },
  });
}
