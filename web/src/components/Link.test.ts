import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import NextLink from 'next/link'
import {describe, expect, it} from 'vitest'
import Link from '@/components/Link'

const SRC_ROOT = fileURLToPath(new URL('..', import.meta.url))
const LINK_WRAPPER = path.join(SRC_ROOT, 'components', 'Link.tsx')
const SELF_TEST = fileURLToPath(import.meta.url)

function sourceFiles(dir: string): string[] {
    const out: string[] = []
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) out.push(...sourceFiles(full))
        else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
    }
    return out
}

describe('Link wrapper', () => {
    it('defaults prefetch to false and forwards other props to next/link', () => {
        const el = Link({href: '/blocks', scroll: false, className: 'text-primary', children: 'Blocks'})
        expect(el.type).toBe(NextLink)
        expect(el.props).toEqual({
            prefetch: false,
            href: '/blocks',
            scroll: false,
            className: 'text-primary',
            children: 'Blocks',
        })
    })

    it('preserves explicit prefetch overrides', () => {
        expect(Link({href: '/blocks', prefetch: true}).props.prefetch).toBe(true)
        expect(Link({href: '/blocks', prefetch: null}).props.prefetch).toBeNull()
        expect(Link({href: '/blocks', prefetch: undefined}).props.prefetch).toBe(false)
    })
})

describe('prefetch guard', () => {
    it('routes all next/link imports through @/components/Link', () => {
        const directImports: string[] = []
        const re = /(?:from|import|require)\s*\(?\s*['"]next\/link['"]/
        for (const file of sourceFiles(SRC_ROOT)) {
            if (file === LINK_WRAPPER || file === SELF_TEST) continue
            const content = fs.readFileSync(file, 'utf8')
            if (re.test(content)) directImports.push(path.relative(SRC_ROOT, file))
        }
        expect(directImports).toEqual([])
    })

    it('disables prefetch on every next/form usage', () => {
        const missingPrefetch: string[] = []
        const importRe = /import\s+(\w+)\s+from\s+['"]next\/form['"]/
        for (const file of sourceFiles(SRC_ROOT)) {
            if (file === SELF_TEST) continue
            const content = fs.readFileSync(file, 'utf8')
            const match = content.match(importRe)
            if (!match) continue
            const tagRe = new RegExp(`<${match[1]}\\b[^>]*>`, 'g')
            for (const tag of content.match(tagRe) ?? []) {
                if (!/\bprefetch=\{false\}/.test(tag)) {
                    missingPrefetch.push(`${path.relative(SRC_ROOT, file)}: ${tag}`)
                }
            }
        }
        expect(missingPrefetch).toEqual([])
    })
})
