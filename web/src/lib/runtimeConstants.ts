import {TypeKind} from '@subsquid/scale-codec'
import type {Runtime} from '@subsquid/substrate-runtime'
import {fmtBalance, fmtCount, fmtInt, fmtSpan, trackLabel, truncFixed} from '@/lib/format'
import type {RuntimeDiff} from '@/lib/runtimeDiff'

export interface RuntimeVersionInfo {
    specVersion: number
    specName: string
    implName: string
    implVersion: number
    transactionVersion: number
    firstBlock: number
    timestamp: string | null
    codeHash: string | null
    referendum: {index: number; title: string | null} | null
    extrinsicId: string | null
    event: {height: number; indexInBlock: number} | null
}

export interface TrackSummary {
    id: number
    name: string
    maxDeciding: number
    decisionDeposit: string
    preparePeriod: string
    decisionPeriod: string
    confirmPeriod: string
    minEnactmentPeriod: string
}

export interface SpendCapSummary {
    trackId: number
    origin: string
    cap: string
}

export type ConstantValue =
    | {kind: 'none'}
    | {kind: 'text'; text: string; note?: string}
    | {kind: 'bool'; value: boolean}
    | {kind: 'account'; hex: string}
    | {kind: 'evm'; address: string}
    | {kind: 'ascii'; text: string; hex: string}
    | {kind: 'hex'; hex: string}
    | {
          kind: 'complex'
          summary: string
          note?: string
          href?: string
          fields?: [label: string, value: string][]
          tracks?: TrackSummary[]
          spendCaps?: SpendCapSummary[]
          raw: unknown
      }

export interface ConstantHistoryEntry {
    specVersion: number
    firstBlock: number
    timestamp: string | null
    referendum: {index: number; title: string | null} | null
    extrinsicId: string | null
    value: ConstantValue
    initial: boolean
}

export interface RuntimeConstantEntry {
    id: string
    pallet: string
    name: string
    doc: string
    value: ConstantValue
    sinceSpec: number
    sinceBlock: number
    validAt: string | null
    referendum: {index: number; title: string | null} | null
    extrinsicId: string | null
    history: ConstantHistoryEntry[]
    changes: number
}

export interface PalletConstantsGroup {
    pallet: string
    items: RuntimeConstantEntry[]
}

export interface RuntimeUpgradeEntry {
    specVersion: number
    specName: string
    implVersion: number
    prevImplVersion: number | null
    transactionVersion: number
    prevTransactionVersion: number | null
    firstBlock: number
    validAt: string | null
    codeHash: string | null
    referendum: {index: number; title: string | null} | null
    extrinsicId: string | null
    event: {height: number; indexInBlock: number} | null
    current: boolean
    genesis: boolean
    palletCount: number
    constantCount: number
    diff: RuntimeDiff | null
}

const PER_DENOMINATORS: Record<string, bigint> = {
    'sp_arithmetic::per_things::Percent': 100n,
    'sp_arithmetic::per_things::Permill': 1_000_000n,
    'sp_arithmetic::per_things::Perbill': 1_000_000_000n,
    'sp_arithmetic::per_things::Perquintill': 10n ** 18n,
    'sp_arithmetic::fixed_point::FixedU128': 10n ** 18n,
}

const BLOCK_CONSTANTS = new Set([
    'System.BlockHashCount',
    'Identity.PendingUsernameExpiration',
    'Identity.UsernameGracePeriod',
    'BlockReward.HalvingInterval',
    'Validator.SessionPeriod',
    'Validator.SessionOffset',
    'Validator.LockDuration',
    'Validator.UnbondingDuration',
    'Validator.RenewInterval',
    'Validator.RejoinCooldownPeriod',
    'ConvictionVoting.VoteLockingPeriod',
    'Referenda.UndecidingTimeout',
    'Referenda.AlarmInterval',
    'Treasury.SpendPeriod',
    'Treasury.PayoutPeriod',
    'Bounties.BountyDepositPayoutDelay',
    'Bounties.BountyUpdatePeriod',
])

const SECOND_CONSTANTS = new Set(['Difficulty.TargetBlockTime', 'Difficulty.Halflife', 'Difficulty.BreakThresholdSecs'])
const MS_CONSTANTS = new Set(['Timestamp.MinimumPeriod'])
const BYTE_CONSTANTS = new Set(['Identity.MaxSuffixLength', 'Identity.MaxUsernameLength', 'Bounties.MaximumReasonLength'])
const SESSION_CONSTANTS = new Set(['Validator.OfflineThreshold'])
const ID_CONSTANTS = new Set(['System.SS58Prefix', 'Revive.ChainId'])
const VERSION_CONSTANT = 'System.Version'

export function cleanDocs(docs: string[] = []): string {
    return docs
        .map(line => line.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\[(`[^`]+`)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\[(`[^`]+`)\]/g, '$1')
}

export function firstDocSentence(docs: string[] = []): string {
    const cleaned = cleanDocs(docs)
    return cleaned.match(/^.*?[.!](?=\s|$)|^.*$/)![0]
}

function lookupPath(rt: Runtime, ti: number): string {
    if (rt.metadata.__kind !== 'V14') return ''
    const entry = rt.metadata.value.lookup.types[ti]?.type
    if (!entry) return ''
    const path = entry.path.join('::')
    if (path === 'Option' && entry.def.__kind === 'Variant') {
        const some = entry.def.value.variants.find(v => v.name === 'Some')
        const inner = some?.fields[0]?.type
        if (inner != null) return lookupPath(rt, inner)
    }
    return path
}

function isU128(rt: Runtime, ti: number): boolean {
    const type = rt.description.types[ti]
    return type.kind === TypeKind.Primitive && type.primitive === 'U128'
}

function isBalanceType(rt: Runtime, ti: number, path: string): boolean {
    if (path in PER_DENOMINATORS) return false
    const type = rt.description.types[ti]
    return isU128(rt, ti) || (type.kind === TypeKind.Option && isU128(rt, type.type))
}

function fmtRatioPct(part: number | bigint, whole: bigint): string {
    const p = BigInt(part)
    const scaled = (p * 100_0000n) / whole
    const fixed = truncFixed(scaled, 4, 4).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')
    return `${fixed}%`
}

function fmtBytes(bytes: number): string {
    const trim = (n: number) => n.toFixed(2).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')
    if (bytes >= 1_048_576 && (bytes * 100) % 1_048_576 === 0) return `${trim(bytes / 1_048_576)} MiB`
    if (bytes >= 1024 && (bytes * 100) % 1024 === 0) return `${trim(bytes / 1024)} KiB`
    return `${fmtInt(bytes)} B`
}

function decodeAsciiHex(hex: string): string | null {
    if (!/^0x([0-9a-fA-F]{2})+$/.test(hex)) return null
    let out = ''
    for (let i = 2; i < hex.length; i += 2) {
        const b = parseInt(hex.slice(i, i + 2), 16)
        if (b < 0x20 || b > 0x7e) return null
        out += String.fromCharCode(b)
    }
    return out
}

function withoutBigInts(v: unknown): unknown {
    if (typeof v === 'bigint') return String(v)
    if (typeof v === 'string') return v.replace(/\0+$/, '')
    if (Array.isArray(v)) return v.map(withoutBigInts)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, withoutBigInts(val)]))
    return v
}

function safeBlockTime(rt: Runtime): number | null {
    try {
        const secs = Number(rt.getConstant('Difficulty.TargetBlockTime'))
        return Number.isFinite(secs) && secs > 0 ? secs : null
    } catch {
        return null
    }
}

function fmtBlocksWithSpan(blocks: number, blockTime: number | null): string {
    const base = fmtCount(blocks, 'block')
    return blocks > 0 && blockTime ? `${base} (≈ ${fmtSpan(blocks * blockTime)})` : base
}

function decodeBlockLength(value: {max: {normal: number; operational: number; mandatory: number}}): ConstantValue {
    const {normal, operational, mandatory} = value.max
    const max = Math.max(normal, operational, mandatory)
    return {
        kind: 'complex',
        summary: `Max ${fmtBytes(max)}`,
        note: normal !== max ? `Normal ${fmtBytes(normal)}` : undefined,
        fields: [
            ['Normal', `${fmtInt(normal)} bytes (${fmtBytes(normal)})`],
            ['Operational', `${fmtInt(operational)} bytes (${fmtBytes(operational)})`],
            ['Mandatory', `${fmtInt(mandatory)} bytes (${fmtBytes(mandatory)})`],
        ],
        raw: withoutBigInts(value),
    }
}

function decodeWeight(label: string, w: {refTime?: bigint; proofSize?: bigint} | undefined): [string, string][] {
    if (!w) return []
    const out: [string, string][] = []
    if (w.refTime != null) out.push([`${label} ref_time`, fmtInt(w.refTime)])
    if (w.proofSize != null) out.push([`${label} proof_size`, fmtInt(w.proofSize)])
    return out
}

function decodeBlockWeights(value: {
    baseBlock?: {refTime?: bigint; proofSize?: bigint}
    maxBlock?: {refTime?: bigint; proofSize?: bigint}
    perClass?: Record<string, {baseExtrinsic?: {refTime?: bigint; proofSize?: bigint}; maxExtrinsic?: {refTime?: bigint; proofSize?: bigint}; maxTotal?: {refTime?: bigint; proofSize?: bigint}; reserved?: {refTime?: bigint; proofSize?: bigint}}>
}): ConstantValue {
    const fields: [string, string][] = [...decodeWeight('Base block', value.baseBlock), ...decodeWeight('Max block', value.maxBlock)]
    for (const cls of ['normal', 'operational', 'mandatory'] as const) {
        const c = value.perClass?.[cls]
        if (!c) continue
        const prefix = cls[0].toUpperCase() + cls.slice(1)
        fields.push(
            ...decodeWeight(`${prefix} base extrinsic`, c.baseExtrinsic),
            ...decodeWeight(`${prefix} max extrinsic`, c.maxExtrinsic),
            ...decodeWeight(`${prefix} max total`, c.maxTotal),
            ...decodeWeight(`${prefix} reserved`, c.reserved)
        )
    }
    const maxRef = value.maxBlock?.refTime
    return {
        kind: 'complex',
        summary: maxRef != null ? `Max ${fmtInt(maxRef)} ref_time` : 'Block weights',
        fields,
        raw: withoutBigInts(value),
    }
}

function decodeRuntimeVersion(value: {
    specName: string
    implName: string
    authoringVersion: number
    specVersion: number
    implVersion: number
    transactionVersion: number
    systemVersion?: number
    stateVersion?: number
    apis: [string, number][]
}): ConstantValue {
    const stateVer = value.stateVersion ?? value.systemVersion
    const fields: [string, string][] = [
        ['Spec name', value.specName],
        ['Impl name', value.implName],
        ['Spec version', String(value.specVersion)],
        ['Impl version', String(value.implVersion)],
        ['Authoring version', String(value.authoringVersion)],
        ['Transaction version', String(value.transactionVersion)],
        ...(stateVer != null ? [['State version', String(stateVer)] as [string, string]] : []),
        ['Runtime APIs', fmtCount(value.apis.length, 'API')],
    ]
    return {
        kind: 'complex',
        summary: `${value.specName} · spec ${value.specVersion}`,
        note: `impl ${value.implVersion} · tx ${value.transactionVersion}`,
        fields,
        raw: withoutBigInts(value),
    }
}

function decodeTracks(value: [number, {name: string; maxDeciding: number; decisionDeposit: bigint; preparePeriod: number; decisionPeriod: number; confirmPeriod: number; minEnactmentPeriod: number}][], decimals: number, symbol: string, blockTime: number | null): ConstantValue {
    const tracks: TrackSummary[] = value.map(([id, t]) => ({
        id,
        name: trackLabel(t.name.replace(/\0+$/, '')),
        maxDeciding: t.maxDeciding,
        decisionDeposit: fmtBalance(t.decisionDeposit, decimals, symbol),
        preparePeriod: fmtBlocksWithSpan(t.preparePeriod, blockTime),
        decisionPeriod: fmtBlocksWithSpan(t.decisionPeriod, blockTime),
        confirmPeriod: fmtBlocksWithSpan(t.confirmPeriod, blockTime),
        minEnactmentPeriod: fmtBlocksWithSpan(t.minEnactmentPeriod, blockTime),
    }))
    return {
        kind: 'complex',
        summary: fmtCount(tracks.length, 'track'),
        href: '/governance?tab=tracks',
        tracks,
        raw: withoutBigInts(value),
    }
}

function decodeSpendCaps(value: [number, {__kind: string}, bigint][], decimals: number, symbol: string): ConstantValue {
    const spendCaps: SpendCapSummary[] = value.map(([trackId, origin, cap]) => ({
        trackId,
        origin: origin.__kind,
        cap: fmtBalance(cap, decimals, symbol),
    }))
    return {
        kind: 'complex',
        summary: fmtCount(spendCaps.length, 'track'),
        spendCaps,
        raw: withoutBigInts(value),
    }
}

export function decodeConstantValue(rt: Runtime, pallet: string, item: string, ti: number, decimals: number, symbol: string): ConstantValue {
    const fullName = `${pallet}.${item}` as const
    const value: unknown = rt.getConstant(fullName)
    if (value == null) return {kind: 'none'}

    const path = lookupPath(rt, ti)
    const blockTime = safeBlockTime(rt)

    if (path === 'sp_core::crypto::AccountId32' && typeof value === 'string') return {kind: 'account', hex: value}
    if (path === 'primitive_types::H160' && typeof value === 'string') return {kind: 'evm', address: value}
    if (path in PER_DENOMINATORS && (typeof value === 'number' || typeof value === 'bigint')) {
        return {kind: 'text', text: fmtRatioPct(value, PER_DENOMINATORS[path])}
    }
    if (path === 'frame_support::PalletId' && typeof value === 'string') {
        const ascii = decodeAsciiHex(value)
        return ascii ? {kind: 'ascii', text: ascii, hex: value} : {kind: 'hex', hex: value}
    }
    if (path === 'frame_system::limits::BlockLength') return decodeBlockLength(value as Parameters<typeof decodeBlockLength>[0])
    if (path === 'frame_system::limits::BlockWeights') return decodeBlockWeights(value as Parameters<typeof decodeBlockWeights>[0])
    if (path === 'sp_weights::RuntimeDbWeight') {
        const w = value as {read: bigint; write: bigint}
        return {kind: 'text', text: `Read ${fmtInt(w.read)} · Write ${fmtInt(w.write)}`, note: 'ref_time'}
    }
    if (path === 'sp_weights::weight_v2::Weight') {
        const w = value as {refTime: bigint; proofSize: bigint}
        return {
            kind: 'complex',
            summary: `${fmtInt(w.refTime)} ref_time`,
            fields: [
                ['ref_time', fmtInt(w.refTime)],
                ['proof_size', fmtInt(w.proofSize)],
            ],
            raw: withoutBigInts(value),
        }
    }
    if (path === 'sp_version::RuntimeVersion') return decodeRuntimeVersion(value as Parameters<typeof decodeRuntimeVersion>[0])
    if (fullName === 'Referenda.Tracks' && Array.isArray(value)) {
        return decodeTracks(value as Parameters<typeof decodeTracks>[0], decimals, symbol, blockTime)
    }
    if (fullName === 'Origins.SpendCaps' && Array.isArray(value)) {
        return decodeSpendCaps(value as Parameters<typeof decodeSpendCaps>[0], decimals, symbol)
    }

    if (typeof value === 'boolean') return {kind: 'bool', value}
    if (typeof value === 'string' && value.startsWith('0x')) {
        const ascii = decodeAsciiHex(value)
        return ascii ? {kind: 'ascii', text: ascii, hex: value} : {kind: 'hex', hex: value}
    }
    if (typeof value === 'bigint' && isBalanceType(rt, ti, path)) {
        return {kind: 'text', text: fmtBalance(value, decimals, symbol)}
    }
    if (typeof value === 'number' || typeof value === 'bigint') {
        const n = Number(value)
        if (BLOCK_CONSTANTS.has(fullName)) {
            return {kind: 'text', text: fmtCount(n, 'block'), note: n > 0 && blockTime ? `≈ ${fmtSpan(n * blockTime)}` : undefined}
        }
        if (SECOND_CONSTANTS.has(fullName)) {
            return {kind: 'text', text: `${fmtInt(value)}s`, note: n >= 60 ? fmtSpan(n) : undefined}
        }
        if (MS_CONSTANTS.has(fullName)) {
            return {kind: 'text', text: `${fmtInt(value)} ms`, note: n >= 1000 && n % 1000 === 0 ? fmtSpan(n / 1000) : undefined}
        }
        if (BYTE_CONSTANTS.has(fullName)) return {kind: 'text', text: fmtCount(n, 'byte')}
        if (SESSION_CONSTANTS.has(fullName)) return {kind: 'text', text: fmtCount(n, 'session')}
        if (ID_CONSTANTS.has(fullName)) return {kind: 'text', text: String(value)}
        return {kind: 'text', text: fmtInt(value)}
    }

    return {kind: 'complex', summary: JSON.stringify(withoutBigInts(value)), raw: withoutBigInts(value)}
}

export function constantDisplayText(value: ConstantValue): string {
    switch (value.kind) {
        case 'none':
            return 'None'
        case 'text':
            return value.note ? `${value.text} (${value.note})` : value.text
        case 'bool':
            return String(value.value)
        case 'account':
            return value.hex
        case 'evm':
            return value.address
        case 'ascii':
            return `${value.text} (${value.hex})`
        case 'hex':
            return value.hex
        case 'complex':
            return value.note ? `${value.summary} (${value.note})` : value.summary
    }
}

function rawSignature(rt: Runtime, fullName: `${string}.${string}`): string | null {
    const [pallet, item] = fullName.split('.')
    if (!rt.description.constants[pallet]?.[item]) return null
    return JSON.stringify(rt.getConstant(fullName), (_, v) => (typeof v === 'bigint' ? `${v}n` : v))
}

export function runtimePalletCount(rt: Runtime): number {
    return rt.metadata.__kind === 'V14' ? rt.metadata.value.pallets.length : Object.keys(rt.description.constants).length
}

export function runtimeConstantCount(rt: Runtime): number {
    return Object.values(rt.description.constants).reduce((sum, items) => sum + Object.keys(items).length, 0)
}

export interface RuntimeConstantSummary {
    id: string
    pallet: string
    name: string
    doc: string
    valueText: string
}

export function runtimeConstantSummaries(rt: Runtime, decimals: number, symbol: string): RuntimeConstantSummary[] {
    const out: RuntimeConstantSummary[] = []
    for (const pallet of Object.keys(rt.description.constants).sort()) {
        const items = rt.description.constants[pallet]
        for (const name of Object.keys(items).sort()) {
            const c = items[name]
            out.push({
                id: `${pallet}.${name}`,
                pallet,
                name,
                doc: cleanDocs(c.docs),
                valueText: constantDisplayText(decodeConstantValue(rt, pallet, name, c.type, decimals, symbol)),
            })
        }
    }
    return out
}

export function buildPalletConstants(
    versionsAsc: RuntimeVersionInfo[],
    runtimeOf: (specVersion: number) => Runtime,
    decimals: number,
    symbol: string
): PalletConstantsGroup[] {
    const latest = versionsAsc.at(-1)
    if (!latest) return []
    const latestRt = runtimeOf(latest.specVersion)
    const runtimes = versionsAsc.map(v => ({info: v, rt: runtimeOf(v.specVersion)}))

    const groups: PalletConstantsGroup[] = []
    for (const pallet of Object.keys(latestRt.description.constants).sort()) {
        const itemsObj = latestRt.description.constants[pallet]
        const items: RuntimeConstantEntry[] = Object.keys(itemsObj)
            .sort()
            .map(name => {
                const c = itemsObj[name]
                const id = `${pallet}.${name}` as const
                const currentValue = decodeConstantValue(latestRt, pallet, name, c.type, decimals, symbol)

                const transitions: ConstantHistoryEntry[] = []
                let prevSig: string | null = null
                for (const {info, rt} of runtimes) {
                    const sig = rawSignature(rt, id)
                    if (sig == null) {
                        prevSig = null
                        continue
                    }
                    if (sig !== prevSig) {
                        const metaConst = rt.description.constants[pallet][name]
                        transitions.push({
                            specVersion: info.specVersion,
                            firstBlock: info.firstBlock,
                            timestamp: info.timestamp,
                            referendum: info.referendum,
                            extrinsicId: info.extrinsicId,
                            value: decodeConstantValue(rt, pallet, name, metaConst.type, decimals, symbol),
                            initial: transitions.length === 0,
                        })
                        prevSig = sig
                    }
                }

                const since = transitions.at(-1)!
                const history = id === VERSION_CONSTANT ? [] : transitions.toReversed()
                return {
                    id,
                    pallet,
                    name,
                    doc: cleanDocs(c.docs),
                    value: currentValue,
                    sinceSpec: since.specVersion,
                    sinceBlock: since.firstBlock,
                    validAt: since.timestamp,
                    referendum: since.referendum,
                    extrinsicId: since.extrinsicId,
                    history,
                    changes: Math.max(0, history.length - 1),
                }
            })
        if (items.length > 0) groups.push({pallet, items})
    }
    return groups
}
