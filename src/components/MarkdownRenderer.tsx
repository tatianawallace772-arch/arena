import React, { useState } from 'react';
import { Check, Copy, FileInput, Play, Terminal } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
  onInsertCode?: (code: string) => void;
  onApplyCode?: (code: string) => void;
  onRunCommand?: (cmd: string) => void;
}

interface ParsedBlock {
  type: 'text' | 'code';
  lang?: string;
  content: string;
}

function parseBlocks(src: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(src)) !== null) {
    if (match.index > lastIdx) {
      blocks.push({ type: 'text', content: src.slice(lastIdx, match.index) });
    }
    blocks.push({
      type: 'code',
      lang: (match[1] || 'text').toLowerCase(),
      content: match[2].replace(/\n$/, ''),
    });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < src.length) {
    blocks.push({ type: 'text', content: src.slice(lastIdx) });
  }
  return blocks;
}

function renderInline(line: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;

  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) {
      nodes.push(line.slice(last, m.index));
    }
    const tok = m[0];
    if (tok.startsWith('**') && tok.endsWith('**')) {
      nodes.push(<strong key={key++}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      nodes.push(
        <code key={key++} className="md-inline-code">
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      nodes.push(<em key={key++}>{tok.slice(1, -1)}</em>);
    }
    last = tokenRe.lastIndex;
  }
  if (last < line.length) {
    nodes.push(line.slice(last));
  }
  return nodes;
}

const CodeFenceBlock: React.FC<{
  lang: string;
  code: string;
  onInsertCode?: (code: string) => void;
  onApplyCode?: (code: string) => void;
  onRunCommand?: (cmd: string) => void;
}> = ({ lang, code, onInsertCode, onApplyCode, onRunCommand }) => {
  const [copied, setCopied] = useState(false);
  const isShell = ['bash', 'sh', 'shell', 'zsh'].includes(lang);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="md-code-card">
      <div className="md-code-header">
        <span className="md-code-lang">{lang || 'code'}</span>
        <div className="md-code-actions">
          {isShell && onRunCommand && (
            <button className="md-code-btn accent" onClick={() => onRunCommand(code)} title="Run in Linux Terminal">
              <Terminal size={12} /> Run
            </button>
          )}
          {!isShell && onInsertCode && (
            <button className="md-code-btn" onClick={() => onInsertCode(code)} title="Insert at cursor">
              <FileInput size={12} /> Insert
            </button>
          )}
          {!isShell && onApplyCode && (
            <button className="md-code-btn accent" onClick={() => onApplyCode(code)} title="Replace active editor file">
              <Play size={12} /> Apply
            </button>
          )}
          <button className="md-code-btn" onClick={handleCopy} title="Copy code">
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="md-code-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  onInsertCode,
  onApplyCode,
  onRunCommand,
}) => {
  const blocks = parseBlocks(content);

  return (
    <div className="md-body">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <CodeFenceBlock
              key={idx}
              lang={block.lang || 'text'}
              code={block.content}
              onInsertCode={onInsertCode}
              onApplyCode={onApplyCode}
              onRunCommand={onRunCommand}
            />
          );
        }

        const lines = block.content.split('\n');
        return (
          <div key={idx} className="md-text-segment">
            {lines.map((line, li) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={li} className="md-spacer" />;
              if (trimmed.startsWith('### ')) {
                return <h4 key={li} className="md-h4">{renderInline(trimmed.slice(4))}</h4>;
              }
              if (trimmed.startsWith('## ')) {
                return <h3 key={li} className="md-h3">{renderInline(trimmed.slice(3))}</h3>;
              }
              if (trimmed.startsWith('# ')) {
                return <h2 key={li} className="md-h2">{renderInline(trimmed.slice(2))}</h2>;
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={li} className="md-list-item">
                    <span className="md-bullet">✦</span>
                    <span>{renderInline(trimmed.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const m = trimmed.match(/^(\d+\.)\s+(.*)$/);
                if (m) {
                  return (
                    <div key={li} className="md-list-item">
                      <span className="md-num">{m[1]}</span>
                      <span>{renderInline(m[2])}</span>
                    </div>
                  );
                }
              }
              return <p key={li} className="md-p">{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};
