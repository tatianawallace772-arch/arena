const EXT_TO_LANG: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  json: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  md: 'markdown',
  markdown: 'markdown',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  yml: 'yaml',
  yaml: 'yaml',
  xml: 'xml',
  svg: 'xml',
  sql: 'sql',
  rs: 'rust',
  go: 'go',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  hpp: 'cpp',
  java: 'java',
  rb: 'ruby',
  php: 'php',
  toml: 'ini',
  ini: 'ini',
  env: 'ini',
  dockerfile: 'dockerfile',
};

export function detectLanguage(filePath: string): string {
  const base = filePath.split('/').pop()?.toLowerCase() || '';
  if (base === 'dockerfile') return 'dockerfile';
  if (base === 'makefile') return 'shell';
  const ext = base.includes('.') ? base.split('.').pop() || '' : '';
  return EXT_TO_LANG[ext] || 'plaintext';
}

export function getFileBadge(filePath: string): { label: string; color: string } {
  const ext = (filePath.split('.').pop() || '').toLowerCase();
  switch (ext) {
    case 'py':
      return { label: 'PY', color: '#4EC9B0' };
    case 'ts':
    case 'tsx':
      return { label: 'TS', color: '#6FE3D2' };
    case 'js':
    case 'jsx':
    case 'mjs':
      return { label: 'JS', color: '#F5B942' };
    case 'html':
    case 'htm':
      return { label: 'HTM', color: '#FF7B54' };
    case 'css':
    case 'scss':
      return { label: 'CSS', color: '#69B4FF' };
    case 'json':
      return { label: '{}', color: '#F5C96B' };
    case 'md':
      return { label: 'MD', color: '#E8C5A5' };
    case 'sh':
    case 'bash':
      return { label: 'SH', color: '#2CE08D' };
    default:
      return { label: 'TXT', color: '#B89B82' };
  }
}

export function getRunCommandForFile(filePath: string): { cmd: string; isPreview?: boolean } | null {
  const ext = (filePath.split('.').pop() || '').toLowerCase();
  const quoted = JSON.stringify(filePath);
  switch (ext) {
    case 'py':
      return { cmd: `python3 ${quoted}` };
    case 'js':
    case 'mjs':
    case 'cjs':
      return { cmd: `node ${quoted}` };
    case 'ts':
      return { cmd: `npx tsx ${quoted}` };
    case 'sh':
    case 'bash':
      return { cmd: `bash ${quoted}` };
    case 'html':
    case 'htm':
      return { cmd: '', isPreview: true };
    default:
      return null;
  }
}
