import DOMPurify from 'dompurify';
import { marked } from 'marked';
import type { CodeAction } from '../shared/parse';
import type { ErrorLog } from '../shared/domain';

const FORBID_TAGS = ['img', 'video', 'audio', 'source', 'track', 'picture', 'svg', 'math', 'form', 'input', 'textarea', 'select', 'option', 'button', 'fieldset', 'label', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'base', 'link', 'meta'];
const FORBID_ATTR = ['style', 'srcset', 'formaction'];
let hookRegistered = false;

function ensurePurifyHook() {
  if (hookRegistered || typeof DOMPurify.addHook !== 'function') return;
  hookRegistered = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (!/^https?:\/\//i.test(href)) {
        node.removeAttribute('href');
        node.removeAttribute('target');
        node.removeAttribute('rel');
      } else {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
}

export const markdown = (value: string) => {
  ensurePurifyHook();
  return DOMPurify.sanitize(marked.parse(value, { async: false }) as string, {
    FORBID_TAGS,
    FORBID_ATTR,
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
  });
};
export const actionLabel = (action: CodeAction) => action.kind === 'full' ? '完整代码' : '局部更新';
export const errorKindLabel = (kind: ErrorLog['kind']) => ({ configuration: '配置错误', timeout: '首 token 超时', http: 'HTTP 错误', network: '网络错误', stream: '流响应错误', unknown: '未知错误' }[kind ?? 'unknown']);

const CODE_TOKEN_PATTERN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|#(?!include\b|define\b|pragma\b)[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|interface|type|extends|implements|new|try|catch|finally|throw|async|await|import|export|from|public|private|protected|static|final|void|int|long|double|float|boolean|bool|char|string|number|def|elif|pass|in|not|and|or|is|None|True|False|true|false|null|undefined|this|self|struct|template|typename|namespace|using|auto|vector|unordered_map|Map|Set|Array)\b|\b\d+(?:\.\d+)?\b/g;

function tokenClass(token: string) {
  if (token.startsWith('//') || token.startsWith('/*') || token.startsWith('#')) return 'tok-comment';
  if (token.startsWith('"') || token.startsWith('\'') || token.startsWith('`')) return 'tok-string';
  if (/^\d/.test(token)) return 'tok-number';
  return 'tok-keyword';
}

export function highlightCodeInto(codeEl: HTMLElement, codeText: string, language: string) {
  const fragment = document.createDocumentFragment();
  if (language.toLowerCase() === 'diff') {
    const lines = codeText.split('\n');
    lines.forEach((line, idx) => {
      const cls = line.startsWith('@@')
        ? 'tok-hunk'
        : line.startsWith('+') && !line.startsWith('+++')
          ? 'tok-add'
          : line.startsWith('-') && !line.startsWith('---')
            ? 'tok-del'
            : '';
      if (cls) {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = line;
        fragment.append(span);
      } else {
        fragment.append(document.createTextNode(line));
      }
      if (idx < lines.length - 1) fragment.append(document.createTextNode('\n'));
    });
    codeEl.replaceChildren(fragment);
    return;
  }

  let lastIndex = 0;
  CODE_TOKEN_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CODE_TOKEN_PATTERN.exec(codeText)) !== null) {
    if (match.index > lastIndex) {
      fragment.append(document.createTextNode(codeText.slice(lastIndex, match.index)));
    }
    const span = document.createElement('span');
    span.className = tokenClass(match[0]);
    span.textContent = match[0];
    fragment.append(span);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < codeText.length) {
    fragment.append(document.createTextNode(codeText.slice(lastIndex)));
  }
  codeEl.replaceChildren(fragment);
}
