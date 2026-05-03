export function formatNumber(value) {
  return new Intl.NumberFormat().format(value || 0)
}

export function buildFileTree(files) {
  const root = []

  for (const file of files) {
    const segments = file.split('/')
    let level = root

    segments.forEach((segment, index) => {
      const isFile = index === segments.length - 1
      let existing = level.find((item) => item.name === segment && item.type === (isFile ? 'file' : 'folder'))

      if (!existing) {
        existing = {
          type: isFile ? 'file' : 'folder',
          name: segment,
          path: isFile ? file : segments.slice(0, index + 1).join('/'),
          children: isFile ? null : [],
        }
        level.push(existing)
      }

      if (!isFile) {
        level = existing.children
      }
    })
  }

  sortTree(root)
  return root
}

export function describeFile(file, content) {
  const lineCount = content.split('\n').length
  const charCount = content.length
  const extension = file.includes('.') ? file.split('.').pop().toUpperCase() : 'FILE'
  return `${extension} · ${formatNumber(lineCount)} lines · ${formatNumber(charCount)} chars`
}

export function renderHighlightedCode(file, content) {
  const language = getLanguageFromFile(file)
  const lines = content.split('\n')

  return lines
    .map(
      (line, index) =>
        `<span class="code-line"><span class="code-line-number">${index + 1}</span><span class="code-line-content">${highlightLine(language, line) || '&nbsp;'}</span></span>`,
    )
    .join('')
}

export function buildScaffoldPrompt(project, bundleFiles) {
  if (!project || !bundleFiles) {
    return ''
  }

  const { analysis, bundle } = project
  const fileSections = Object.entries(bundleFiles)
    .map(([fileName, content]) => `File: ${fileName}\n\`\`\`\n${content}\n\`\`\``)
    .join('\n\n')

  return [
    'Scaffold the exact same Solana indexer starter project described below.',
    '',
    'Constraints:',
    '- Preserve the same project structure and filenames.',
    '- Preserve the same generated analysis decisions and selector choices.',
    '- Keep the project dependency choices and SQL schema identical unless impossible.',
    '- Output the full file contents for each file.',
    '',
    `Project name: ${bundle.projectName}`,
    `Program ID: ${analysis.programId}`,
    `Suggested mode: ${analysis.suggestedMode}`,
    `Selector field: ${analysis.selectorField}`,
    `Recommended selectors: ${analysis.recommendedSelectors.map((item) => item.value).join(', ') || 'none'}`,
    `Anchor likelihood: ${analysis.signal.anchorLikelihood}`,
    '',
    'Analysis summary:',
    JSON.stringify(
      {
        sample: analysis.sample,
        signal: analysis.signal,
        risks: analysis.risks,
      },
      null,
      2,
    ),
    '',
    'Generate these exact files:',
    fileSections,
  ].join('\n')
}

function sortTree(nodes) {
  nodes.sort((left, right) => {
    if (left.type !== right.type) {
      return left.type === 'folder' ? -1 : 1
    }

    return left.name.localeCompare(right.name)
  })

  nodes.forEach((node) => {
    if (node.children) {
      sortTree(node.children)
    }
  })
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function getLanguageFromFile(file) {
  if (!file) {
    return 'text'
  }

  if (file.endsWith('.ts') || file.endsWith('.js')) {
    return 'typescript'
  }

  if (file.endsWith('.json')) {
    return 'json'
  }

  if (file.endsWith('.sql')) {
    return 'sql'
  }

  if (file.endsWith('.md')) {
    return 'markdown'
  }

  if (file.startsWith('.env')) {
    return 'env'
  }

  return 'text'
}

function highlightLine(language, line) {
  switch (language) {
    case 'json':
      return highlightJsonLine(line)
    case 'env':
      return highlightEnvLine(line)
    case 'markdown':
      return highlightMarkdownLine(line)
    case 'sql':
      return highlightScriptLikeLine(line, 'sql')
    case 'typescript':
      return highlightScriptLikeLine(line, 'typescript')
    default:
      return escapeHtml(line)
  }
}

function highlightJsonLine(line) {
  const propertyMatch = line.match(/^(\s*)"([^"]+)"(\s*:\s*)(.*?)(,?)$/)

  if (!propertyMatch) {
    return escapeHtml(line)
  }

  const [, indent, property, separator, rawValue, trailingComma] = propertyMatch

  return (
    escapeHtml(indent) +
    wrapToken(`"${property}"`, 'token-property') +
    escapeHtml(separator) +
    highlightJsonValue(rawValue.trim()) +
    escapeHtml(trailingComma)
  )
}

function highlightJsonValue(value) {
  if (!value) {
    return ''
  }

  if (/^".*"$/.test(value)) {
    return wrapToken(value, 'token-string')
  }

  if (/^-?\d+(?:\.\d+)?$/.test(value)) {
    return wrapToken(value, 'token-number')
  }

  if (/^(true|false|null)$/.test(value)) {
    return wrapToken(value, 'token-keyword')
  }

  return escapeHtml(value)
}

function highlightEnvLine(line) {
  const match = line.match(/^(\s*)([A-Z0-9_]+)(=)(.*)$/)

  if (!match) {
    return escapeHtml(line)
  }

  const [, indent, key, equals, rawValue] = match

  return (
    escapeHtml(indent) +
    wrapToken(key, 'token-property') +
    escapeHtml(equals) +
    highlightPlainSegment(rawValue, 'env')
  )
}

function highlightMarkdownLine(line) {
  if (/^\s*#{1,6}\s/.test(line)) {
    return wrapToken(line, 'token-heading')
  }

  if (/^\s*(?:-|\d+\.)\s/.test(line)) {
    const markerMatch = line.match(/^(\s*(?:-|\d+\.))(\s.*)$/)

    if (markerMatch) {
      return `${wrapToken(markerMatch[1], 'token-bullet')}${escapeHtml(markerMatch[2])}`
    }
  }

  return escapeHtml(line).replace(/`([^`]+)`/g, '<span class="token-inline-code">`$1`</span>')
}

function highlightScriptLikeLine(line, language) {
  let result = ''
  let buffer = ''
  let index = 0

  const flushBuffer = () => {
    if (!buffer) {
      return
    }

    result += highlightPlainSegment(buffer, language)
    buffer = ''
  }

  while (index < line.length) {
    if (language === 'sql' && line.startsWith('--', index)) {
      flushBuffer()
      result += wrapToken(line.slice(index), 'token-comment')
      return result
    }

    if (language === 'typescript' && line.startsWith('//', index)) {
      flushBuffer()
      result += wrapToken(line.slice(index), 'token-comment')
      return result
    }

    if (line.startsWith('/*', index)) {
      flushBuffer()
      const commentEnd = line.indexOf('*/', index + 2)
      const end = commentEnd === -1 ? line.length : commentEnd + 2
      result += wrapToken(line.slice(index, end), 'token-comment')
      index = end
      continue
    }

    const char = line[index]
    if (char === '"' || char === "'" || char === '`') {
      flushBuffer()
      const end = findStringEnd(line, index, char)
      result += wrapToken(line.slice(index, end), 'token-string')
      index = end
      continue
    }

    buffer += char
    index += 1
  }

  flushBuffer()
  return result
}

function findStringEnd(line, start, quote) {
  let index = start + 1

  while (index < line.length) {
    if (line[index] === '\\') {
      index += 2
      continue
    }

    if (line[index] === quote) {
      return index + 1
    }

    index += 1
  }

  return line.length
}

function highlightPlainSegment(segment, language) {
  let highlighted = escapeHtml(segment)

  if (language === 'typescript') {
    highlighted = highlighted.replace(
      /\b(import|from|export|async|await|return|const|let|var|function|if|else|for|while|switch|case|break|continue|new|try|catch|throw|typeof|null|true|false)\b/g,
      '<span class="token-keyword">$1</span>',
    )
    highlighted = highlighted.replace(
      /\b(string|number|boolean|unknown|void|any|Promise)\b/g,
      '<span class="token-type">$1</span>',
    )
    highlighted = highlighted.replace(/\b([A-Z][A-Za-z0-9_]*)\b/g, '<span class="token-class">$1</span>')
  }

  if (language === 'sql') {
    highlighted = highlighted.replace(
      /\b(CREATE|TABLE|IF|NOT|EXISTS|ENGINE|ORDER|BY|PARTITION|SELECT|FROM|WHERE|INSERT|INTO|VALUES|ALTER|DROP|DELETE|AND|OR|AS|FORMAT|LIMIT|UInt64|UInt32|UInt16|Int8|String|Bool|DateTime64|CollapsingMergeTree|JSONEachRow)\b/gi,
      '<span class="token-keyword">$1</span>',
    )
  }

  return highlighted.replace(/\b\d+(?:\.\d+)?\b/g, '<span class="token-number">$&</span>')
}

function wrapToken(value, className) {
  return `<span class="${className}">${escapeHtml(value)}</span>`
}
