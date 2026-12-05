export interface CodeMatch {
    fileIndex: number
    line: number
    start: number
    end: number
    globalIdx: number
}

export interface CodeSearchResult {
    matches: CodeMatch[]
    truncated: boolean
}

export interface OutlineEntry {
    key: number
    text: string
    kind: 'contract' | 'interface' | 'library' | 'function'
    isMain: boolean
    line: number
}

export interface FileAnchorTarget {
    fileIndex: number
    line: number | null
}

export const MAX_CODE_MATCHES = 5_000

const SPDX_RE = /SPDX-License-Identifier:\s*([^\r\n]+)/
const VYPER_LICENSE_RE = /^\s*#\s*@license\s+([^\r\n]+)/m

export function extractSpdxLicense(source: string): string | null {
    const spdx = source.match(SPDX_RE)?.[1]
    if (spdx) {
        const cleaned = spdx.replace(/\*\/\s*$/, '').trim()
        if (cleaned) return cleaned
    }
    const vyper = source.match(VYPER_LICENSE_RE)?.[1]?.trim()
    return vyper || null
}

export function trimClosingNewline(code: string): string {
    return code.endsWith('\n') ? code.slice(0, -1) : code
}

export function findCodeMatches(files: readonly {code: string}[], query: string, limit = MAX_CODE_MATCHES): CodeSearchResult {
    if (!query) return {matches: [], truncated: false}
    const needle = query.toLowerCase()
    const matches: CodeMatch[] = []
    let truncated = false

    for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const lines = trimClosingNewline(files[fileIndex].code).split('\n')
        for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
            const lower = lines[lineIdx].toLowerCase()
            let pos = 0
            while ((pos = lower.indexOf(needle, pos)) !== -1) {
                if (matches.length >= limit) {
                    truncated = true
                    return {matches, truncated}
                }
                matches.push({
                    fileIndex,
                    line: lineIdx + 1,
                    start: pos,
                    end: pos + needle.length,
                    globalIdx: matches.length,
                })
                pos += needle.length
            }
        }
    }
    return {matches, truncated}
}

const NAMED_ENTITIES: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&apos;': "'",
}

function decodeHtmlEntity(entity: string): string {
    if (entity.startsWith('&#x') || entity.startsWith('&#X')) {
        const cp = Number.parseInt(entity.slice(3, -1), 16)
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : entity
    }
    if (entity.startsWith('&#')) {
        const cp = Number.parseInt(entity.slice(2, -1), 10)
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : entity
    }
    return NAMED_ENTITIES[entity] ?? entity
}

function escapeHtmlChar(ch: string): string {
    if (ch === '&') return '&amp;'
    if (ch === '<') return '&lt;'
    if (ch === '>') return '&gt;'
    return ch
}

const MARK_CLASS = 'rounded-[2px] bg-warn/25 text-inherit'
const ACTIVE_MARK_CLASS = 'rounded-[2px] bg-warn/65 text-foreground ring-1 ring-warn'

function highlightLineInner(inner: string, lineMatches: readonly CodeMatch[], activeGlobalIdx: number): string {
    let col = 0
    let mi = 0
    let out = ''
    const tokenRe = /(<[^>]+>)|([^<]+)/g
    const unitRe = /&(?:#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);|./gs

    let tok: RegExpExecArray | null
    while ((tok = tokenRe.exec(inner)) !== null) {
        if (tok[1]) {
            out += tok[1]
            continue
        }
        const rawText = tok[2]
        unitRe.lastIndex = 0
        let openMatch: CodeMatch | null = null
        let u: RegExpExecArray | null
        while ((u = unitRe.exec(rawText)) !== null) {
            const rawUnit = u[0]
            const decoded = rawUnit.startsWith('&') ? decodeHtmlEntity(rawUnit) : rawUnit
            for (const ch of decoded) {
                while (mi < lineMatches.length && col >= lineMatches[mi].end) mi++
                const cur = mi < lineMatches.length && col >= lineMatches[mi].start && col < lineMatches[mi].end ? lineMatches[mi] : null
                if (cur !== openMatch) {
                    if (openMatch) out += '</mark>'
                    if (cur) {
                        const isActive = cur.globalIdx === activeGlobalIdx
                        out += `<mark data-match-idx="${cur.globalIdx}"${isActive ? ' data-match-active="true"' : ''} class="${isActive ? ACTIVE_MARK_CLASS : MARK_CLASS}">`
                    }
                    openMatch = cur
                }
                out += escapeHtmlChar(ch)
                col += ch.length
            }
        }
        if (openMatch) out += '</mark>'
    }
    return out
}

const LINE_OPEN = '<span class="line">'
const LINE_CLOSE = '</span>'

export function highlightCodeHtml(shikiHtml: string, fileMatches: readonly CodeMatch[], activeGlobalIdx: number): string {
    if (fileMatches.length === 0) return shikiHtml
    const codeOpen = shikiHtml.indexOf('<code>')
    const codeClose = shikiHtml.lastIndexOf('</code>')
    if (codeOpen < 0 || codeClose < 0) return shikiHtml

    const byLine = new Map<number, CodeMatch[]>()
    for (const m of fileMatches) {
        const list = byLine.get(m.line)
        if (list) list.push(m)
        else byLine.set(m.line, [m])
    }

    const prefix = shikiHtml.slice(0, codeOpen + 6)
    const body = shikiHtml.slice(codeOpen + 6, codeClose)
    const suffix = shikiHtml.slice(codeClose)
    const lines = body.split('\n')

    for (let i = 0; i < lines.length; i++) {
        const ms = byLine.get(i + 1)
        if (!ms) continue
        const line = lines[i]
        if (!line.startsWith(LINE_OPEN) || !line.endsWith(LINE_CLOSE)) continue
        const inner = line.slice(LINE_OPEN.length, -LINE_CLOSE.length)
        lines[i] = `${LINE_OPEN}${highlightLineInner(inner, ms, activeGlobalIdx)}${LINE_CLOSE}`
    }

    return `${prefix}${lines.join('\n')}${suffix}`
}

const OUTLINE_RE = /\b(?:(interface|library|(?:abstract\s+)?contract)\s+([^{;\n]+))|\b(?:(function)[\s(]([^{;\n]*))/g

export function parseSolidityOutline(source: string): OutlineEntry[] {
    const stripped = source
        .replace(/\/\/[^\n]*/g, m => ' '.repeat(m.length))
        .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
        .replace(/"(?:\\.|[^"\\\n])*"/g, m => ' '.repeat(m.length))
        .replace(/'(?:\\.|[^'\\\n])*'/g, m => ' '.repeat(m.length))

    const entries: OutlineEntry[] = []
    OUTLINE_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = OUTLINE_RE.exec(stripped)) !== null) {
        const rawText = match[0].trim()
        const line = stripped.slice(0, match.index).split('\n').length
        let kind: OutlineEntry['kind']
        if (match[1]) {
            const kw = match[1]
            kind = kw === 'interface' ? 'interface' : kw === 'library' ? 'library' : 'contract'
        } else {
            kind = 'function'
        }
        entries.push({
            key: entries.length,
            text: rawText,
            kind,
            isMain: kind !== 'function',
            line,
        })
    }
    return entries
}

const FILE_ANCHOR_RE = /^#?F(\d+)(?:L(\d+))?$/i

export function parseFileAnchor(hash: string, search: string): FileAnchorTarget | null {
    const candidates = [hash.trim(), new URLSearchParams(search).get('file')?.trim() ?? '']
    for (const raw of candidates) {
        if (!raw) continue
        const m = FILE_ANCHOR_RE.exec(raw)
        if (!m) continue
        const fileNum = Number(m[1])
        if (!Number.isSafeInteger(fileNum) || fileNum < 1) continue
        const lineNum = m[2] ? Number(m[2]) : null
        return {
            fileIndex: fileNum - 1,
            line: lineNum != null && Number.isSafeInteger(lineNum) && lineNum >= 1 ? lineNum : null,
        }
    }
    return null
}
