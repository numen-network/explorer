import type {ChainProps} from './chain'
import {CHARTS} from './charts'
import {CONFIG} from './config'
import {builtinEvent, builtinFunction, formatEventSignature, formatFunctionSignature} from './evmAbi'
import {lookupFourByte} from './fourbyte'
import {knownRuntime, loadedSpecVersions, runtimePrecompiles} from './runtime'
import {runtimeConstantSummaries, type RuntimeConstantSummary} from './runtimeConstants'
import {sourcifyContractSummaries, sourcifyContractSummary, sourcifyVerifiedContracts} from './sourcify'

const MAX_VERIFIED_NAME_SEARCH = 200

export interface WellKnownAccountMatch {
    hex: string
    label: string
    emoji?: string
    note: string
}

export interface ContractSearchHit {
    address: string
    label: string
    emoji?: string
    verified?: boolean
    note?: string
}

export interface ChartSearchHit {
    slug: string
    title: string
    group: string
}

export interface PageSearchHit {
    href: string
    title: string
    section: string
    keywords: readonly string[]
}

export const EXPLORER_PAGES: readonly PageSearchHit[] = [
    {href: '/blocks', title: 'Blocks', section: 'Chain', keywords: ['blocks']},
    {href: '/transfers', title: 'Transfers', section: 'Chain', keywords: ['transfers']},
    {href: '/extrinsics', title: 'Extrinsics', section: 'Chain', keywords: ['extrinsics', 'calls']},
    {href: '/events', title: 'Events', section: 'Chain', keywords: ['events']},
    {href: '/txs', title: 'EVM Transactions', section: 'Chain', keywords: ['evm transactions', 'evm txs']},
    {href: '/contracts', title: 'Contracts', section: 'Chain', keywords: ['contracts', 'smart contracts', 'verified contracts']},
    {href: '/runtime', title: 'Runtime Constants', section: 'Chain', keywords: ['runtime', 'constants', 'metadata']},
    {href: '/runtime?tab=upgrades', title: 'Runtime Upgrades', section: 'Chain', keywords: ['runtime upgrades', 'spec version', 'upgrades']},
    {href: '/prime', title: 'Prime', section: 'Chain', keywords: ['prime', 'sudo']},
    {href: '/accounts', title: 'Accounts', section: 'Accounts', keywords: ['accounts', 'holders', 'rich list']},
    {href: '/identity', title: 'Identity', section: 'Accounts', keywords: ['identity', 'identities']},
    {href: '/identity?tab=registrars', title: 'Registrars', section: 'Accounts', keywords: ['registrars', 'judgements']},
    {href: '/usernames', title: 'Usernames', section: 'Accounts', keywords: ['usernames', 'handles']},
    {href: '/vesting', title: 'Vesting', section: 'Accounts', keywords: ['vesting', 'schedules']},
    {href: '/tokens', title: 'Tokens', section: 'Assets', keywords: ['tokens', 'erc20', 'erc721', 'erc1155', 'nfts']},
    {href: '/governance', title: 'Referenda', section: 'Governance', keywords: ['governance', 'referenda', 'opengov', 'proposals']},
    {href: '/governance?tab=tracks', title: 'Governance Tracks', section: 'Governance', keywords: ['tracks', 'origins']},
    {href: '/delegation', title: 'Delegation', section: 'Governance', keywords: ['delegation', 'delegates', 'delegators']},
    {href: '/treasury', title: 'Treasury', section: 'Governance', keywords: ['treasury', 'spends']},
    {href: '/treasury?tab=bounties', title: 'Bounties', section: 'Governance', keywords: ['bounties', 'child bounties']},
    {href: '/preimages', title: 'Preimages', section: 'Governance', keywords: ['preimages']},
    {href: '/scheduler', title: 'Scheduler', section: 'Governance', keywords: ['scheduler', 'scheduled tasks']},
    {href: '/validators', title: 'Validators', section: 'Network', keywords: ['validators', 'authorities']},
    {href: '/validators?tab=sessions', title: 'Validator Sessions', section: 'Network', keywords: ['sessions']},
    {href: '/miners', title: 'Miners', section: 'Network', keywords: ['miners', 'mining', 'poscan']},
    {href: '/charts', title: 'Charts', section: 'Analytics', keywords: ['charts', 'analytics', 'statistics']},
    {href: '/tools', title: 'Tools', section: 'Utilities', keywords: ['tools']},
    {href: '/tools?tab=address', title: 'Address Converter', section: 'Tools', keywords: ['address converter', 'ss58 converter', 'h160 converter']},
    {href: '/tools?tab=decode', title: 'Decode Extrinsic / Call', section: 'Tools', keywords: ['decode', 'scale decode', 'calldata']},
    {href: '/tools?tab=verify', title: 'Verify Signature', section: 'Tools', keywords: ['verify signature', 'signature verifier']},
]

function raceTimeout<T>(promise: Promise<T>, timeoutMs: number | undefined, fallback: T): Promise<T> {
    if (timeoutMs == null) return promise
    return Promise.race([promise, new Promise<T>(resolve => setTimeout(() => resolve(fallback), timeoutMs))])
}

export function matchWellKnownAccounts(query: string, chain: ChainProps, primeHex: string | null): WellKnownAccountMatch[] {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    const hits: WellKnownAccountMatch[] = []
    if (chain.treasuryAccount && CONFIG.wellKnown.treasury.label.toLowerCase().includes(q)) {
        hits.push({hex: chain.treasuryAccount.toLowerCase(), label: CONFIG.wellKnown.treasury.label, emoji: CONFIG.wellKnown.treasury.emoji, note: 'System'})
    }
    if (primeHex && CONFIG.wellKnown.prime.label.toLowerCase().includes(q)) {
        hits.push({hex: primeHex.toLowerCase(), label: CONFIG.wellKnown.prime.label, emoji: CONFIG.wellKnown.prime.emoji, note: 'System'})
    }
    return hits
}

export function matchStaticContracts(query: string, chain: ChainProps): ContractSearchHit[] {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    const hits: ContractSearchHit[] = []
    const seen = new Set<string>()
    const push = (hit: ContractSearchHit) => {
        const key = hit.address.toLowerCase()
        if (seen.has(key)) return
        seen.add(key)
        hits.push({...hit, address: key})
    }

    const wellKnown = CONFIG.networks[chain.evmChainId]?.accounts ?? {}
    for (const [addr, info] of Object.entries(wellKnown)) {
        if (info.label.toLowerCase().includes(q) || info.project?.toLowerCase().includes(q)) {
            const note = info.project && !info.label.toLowerCase().includes(info.project.toLowerCase()) ? info.project : undefined
            push({address: addr, label: info.label, emoji: info.emoji, note})
        }
    }

    if (chain.nativeErc20) {
        const nativeLabel = `${chain.symbol} (native)`
        if (nativeLabel.toLowerCase().includes(q) || 'balanceserc20'.includes(q) || 'precompile'.includes(q)) {
            push({address: chain.nativeErc20, label: nativeLabel, note: 'Precompile'})
        }
    }

    for (const [addr, name] of Object.entries(runtimePrecompiles())) {
        if (name.toLowerCase().includes(q) || 'precompile'.includes(q)) {
            push({address: addr, label: name, note: 'Precompile'})
        }
    }

    return hits
}

export async function matchVerifiedContracts(query: string, evmChainId: number, timeoutMs?: number): Promise<ContractSearchHit[]> {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    const run = async (): Promise<ContractSearchHit[]> => {
        const list = await sourcifyVerifiedContracts(evmChainId)
        if (list.status !== 'ok' || list.entries.length === 0 || list.entries.length > MAX_VERIFIED_NAME_SEARCH) return []
        const summaries = await sourcifyContractSummaries(evmChainId, list.entries)
        const hits: ContractSearchHit[] = []
        for (const [addr, summary] of summaries) {
            const label = summary.name ?? summary.fullyQualifiedName
            if (!label) continue
            if (summary.name?.toLowerCase().includes(q) || summary.fullyQualifiedName?.toLowerCase().includes(q)) {
                hits.push({address: addr.toLowerCase(), label, verified: true})
            }
        }
        return hits.sort((a, b) => a.label.localeCompare(b.label) || a.address.localeCompare(b.address))
    }
    return raceTimeout(run().catch(() => []), timeoutMs, [])
}

export async function resolveEvmContractLabel(
    address: string,
    chain: ChainProps,
    timeoutMs?: number
): Promise<{label: string; emoji?: string; verified?: boolean} | null> {
    const key = address.toLowerCase()
    const known = CONFIG.networks[chain.evmChainId]?.accounts[key]
    if (known) return {label: known.label, emoji: known.emoji}
    if (chain.nativeErc20 && key === chain.nativeErc20.toLowerCase()) return {label: `${chain.symbol} (native)`}
    const precompile = runtimePrecompiles()[key]
    if (precompile) return {label: `${precompile} precompile`}
    const summary = await raceTimeout(sourcifyContractSummary(chain.evmChainId, key).catch(() => null), timeoutMs, null)
    if (summary?.name) return {label: summary.name, verified: true}
    return null
}

export async function resolveSelectorLabel(selector: string, timeoutMs?: number): Promise<string | null> {
    const key = selector.toLowerCase()
    const built = builtinFunction(key)
    if (built) return formatFunctionSignature(built)
    const fb = await raceTimeout(lookupFourByte({functions: [key]}).catch(() => null), timeoutMs, null)
    return fb?.functions[key]?.[0] ?? null
}

export async function resolveTopicLabel(topic0: string, timeoutMs?: number): Promise<string | null> {
    const key = topic0.toLowerCase()
    const built = builtinEvent(key)
    if (built) return formatEventSignature(built)
    const fb = await raceTimeout(lookupFourByte({events: [key]}).catch(() => null), timeoutMs, null)
    return fb?.events[key]?.[0] ?? null
}

let cachedConstants: {spec: number; decimals: number; symbol: string; items: RuntimeConstantSummary[]} | null = null

export function matchRuntimeConstants(query: string, chain: ChainProps): RuntimeConstantSummary[] {
    const q = query.trim().toLowerCase()
    if (q.length < 3) return []
    const specs = loadedSpecVersions()
    if (specs.length === 0) return []
    const latest = specs[0]
    if (!cachedConstants || cachedConstants.spec !== latest || cachedConstants.decimals !== chain.decimals || cachedConstants.symbol !== chain.symbol) {
        cachedConstants = {
            spec: latest,
            decimals: chain.decimals,
            symbol: chain.symbol,
            items: runtimeConstantSummaries(knownRuntime(latest), chain.decimals, chain.symbol),
        }
    }
    const direct: RuntimeConstantSummary[] = []
    const byDoc: RuntimeConstantSummary[] = []
    for (const item of cachedConstants.items) {
        if (item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)) {
            direct.push(item)
        } else if (q.length >= 4 && item.doc.toLowerCase().includes(q)) {
            byDoc.push(item)
        }
    }
    return [...direct, ...byDoc]
}

export function matchCharts(query: string): ChartSearchHit[] {
    const q = query.trim().toLowerCase()
    if (q.length < 3) return []
    return CHARTS.filter(c => c.title.toLowerCase().includes(q) || c.slug.includes(q) || c.group.toLowerCase().includes(q)).map(c => ({
        slug: c.slug,
        title: c.title,
        group: c.group,
    }))
}

export function matchPages(query: string): PageSearchHit[] {
    const q = query.trim().toLowerCase()
    if (q.length < 3) return []
    return EXPLORER_PAGES.filter(p => p.title.toLowerCase().includes(q) || p.keywords.some(k => k.includes(q)))
}
