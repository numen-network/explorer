import {
    decodeAbiParameters,
    encodeAbiParameters,
    parseAbi,
    parseAbiItem,
    toEventSelector,
    toFunctionSelector,
    type AbiEvent,
    type AbiFunction,
    type AbiParameter,
    type Hex,
} from 'viem'
import type {
    AbiSource,
    DecodedCall,
    DecodedConstructorArgs,
    DecodedDataParam,
    DecodedEventLog,
    DecodedEventParam,
    DecodedTopic,
    DecodedValue,
} from './evmCallData'

export interface RawEvmLog {
    id: string
    logIndex: number
    address: string
    topics: string[]
    data: string
}

const BUILTIN_ABI = parseAbi([
    // ERC20 + common extensions
    'function name() view returns (string)',
    'function symbol() view returns (string)',
    'function decimals() view returns (uint8)',
    'function totalSupply() view returns (uint256)',
    'function balanceOf(address owner) view returns (uint256)',
    'function allowance(address owner, address spender) view returns (uint256)',
    'function transfer(address to, uint256 value) returns (bool)',
    'function approve(address spender, uint256 value) returns (bool)',
    'function transferFrom(address from, address to, uint256 value) returns (bool)',
    'function increaseAllowance(address spender, uint256 addedValue) returns (bool)',
    'function decreaseAllowance(address spender, uint256 subtractedValue) returns (bool)',
    'function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
    'function mint(address to, uint256 amount)',
    'function burn(uint256 amount)',
    'function burnFrom(address account, uint256 amount)',
    'event Transfer(address indexed from, address indexed to, uint256 value)',
    'event Approval(address indexed owner, address indexed spender, uint256 value)',

    // ERC721
    'function ownerOf(uint256 tokenId) view returns (address)',
    'function getApproved(uint256 tokenId) view returns (address)',
    'function isApprovedForAll(address owner, address operator) view returns (bool)',
    'function setApprovalForAll(address operator, bool approved)',
    'function safeTransferFrom(address from, address to, uint256 tokenId)',
    'function safeTransferFrom(address from, address to, uint256 tokenId, bytes data)',
    'function tokenURI(uint256 tokenId) view returns (string)',
    'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
    'event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId)',
    'event ApprovalForAll(address indexed owner, address indexed operator, bool approved)',

    // ERC1155
    'function balanceOf(address account, uint256 id) view returns (uint256)',
    'function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])',
    'function safeTransferFrom(address from, address to, uint256 id, uint256 value, bytes data)',
    'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] values, bytes data)',
    'function uri(uint256 id) view returns (string)',
    'event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value)',
    'event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values)',
    'event URI(string value, uint256 indexed id)',

    // WETH9 / wrapped native
    'function deposit() payable',
    'function withdraw(uint256 wad)',
    'event Deposit(address indexed dst, uint256 wad)',
    'event Withdrawal(address indexed src, uint256 wad)',

    // Uniswap V2 Factory
    'function feeTo() view returns (address)',
    'function feeToSetter() view returns (address)',
    'function getPair(address tokenA, address tokenB) view returns (address)',
    'function allPairs(uint256 index) view returns (address)',
    'function allPairsLength() view returns (uint256)',
    'function createPair(address tokenA, address tokenB) returns (address pair)',
    'function setFeeTo(address feeTo)',
    'function setFeeToSetter(address feeToSetter)',
    'event PairCreated(address indexed token0, address indexed token1, address pair, uint256 allPairsLength)',

    // Uniswap V2 Pair
    'function MINIMUM_LIQUIDITY() view returns (uint256)',
    'function factory() view returns (address)',
    'function token0() view returns (address)',
    'function token1() view returns (address)',
    'function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
    'function price0CumulativeLast() view returns (uint256)',
    'function price1CumulativeLast() view returns (uint256)',
    'function kLast() view returns (uint256)',
    'function mint(address to) returns (uint256 liquidity)',
    'function burn(address to) returns (uint256 amount0, uint256 amount1)',
    'function swap(uint256 amount0Out, uint256 amount1Out, address to, bytes data)',
    'function skim(address to)',
    'function sync()',
    'function initialize(address token0, address token1)',
    'event Mint(address indexed sender, uint256 amount0, uint256 amount1)',
    'event Burn(address indexed sender, uint256 amount0, uint256 amount1, address indexed to)',
    'event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out, address indexed to)',
    'event Sync(uint112 reserve0, uint112 reserve1)',

    // Uniswap V2 Router02
    'function WETH() view returns (address)',
    'function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline) returns (uint256 amountA, uint256 amountB, uint256 liquidity)',
    'function addLiquidityETH(address token, uint256 amountTokenDesired, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline) payable returns (uint256 amountToken, uint256 amountETH, uint256 liquidity)',
    'function removeLiquidity(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline) returns (uint256 amountA, uint256 amountB)',
    'function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline) returns (uint256 amountToken, uint256 amountETH)',
    'function removeLiquidityWithPermit(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s) returns (uint256 amountA, uint256 amountB)',
    'function removeLiquidityETHWithPermit(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s) returns (uint256 amountToken, uint256 amountETH)',
    'function removeLiquidityETHSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline) returns (uint256 amountETH)',
    'function removeLiquidityETHWithPermitSupportingFeeOnTransferTokens(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline, bool approveMax, uint8 v, bytes32 r, bytes32 s) returns (uint256 amountETH)',
    'function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)',
    'function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline) returns (uint256[] amounts)',
    'function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)',
    'function swapTokensForExactETH(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline) returns (uint256[] amounts)',
    'function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)',
    'function swapETHForExactTokens(uint256 amountOut, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)',
    'function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
    'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable',
    'function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)',
])

const BUILTIN_FUNCTIONS = new Map<string, AbiFunction>()
const BUILTIN_EVENTS = new Map<string, AbiEvent[]>()

for (const item of BUILTIN_ABI) {
    if (item.type === 'function') BUILTIN_FUNCTIONS.set(toFunctionSelector(item).toLowerCase(), item)
    else if (item.type === 'event') {
        const key = toEventSelector(item).toLowerCase()
        const list = BUILTIN_EVENTS.get(key)
        if (list) list.push(item)
        else BUILTIN_EVENTS.set(key, [item])
    }
}

export function builtinFunction(selector: string): AbiFunction | null {
    return BUILTIN_FUNCTIONS.get(selector.toLowerCase()) ?? null
}

export function builtinEvents(topic0: string): readonly AbiEvent[] {
    return BUILTIN_EVENTS.get(topic0.toLowerCase()) ?? []
}

export function builtinEvent(topic0: string): AbiEvent | null {
    return builtinEvents(topic0)[0] ?? null
}

function isHex(s: string): s is Hex {
    return /^0x([0-9a-fA-F]{2})*$/.test(s)
}

function normalizeNonEmptyHex(raw: string | null | undefined): Hex | null {
    if (!raw) return null
    const trimmed = raw.trim()
    if (!trimmed) return null
    const hex = trimmed.startsWith('0x') || trimmed.startsWith('0X') ? `0x${trimmed.slice(2)}` : `0x${trimmed}`
    if (hex === '0x' || !isHex(hex)) return null
    return hex
}

export function formatParamType(param: AbiParameter): string {
    if (param.type.startsWith('tuple') && 'components' in param && Array.isArray(param.components)) {
        const suffix = param.type.slice('tuple'.length)
        return `(${param.components.map(formatParamType).join(', ')})${suffix}`
    }
    return param.type
}

export function formatFunctionSignature(item: AbiFunction): string {
    const args = item.inputs.map(p => (p.name ? `${formatParamType(p)} ${p.name}` : formatParamType(p)))
    return `${item.name}(${args.join(', ')})`
}

export function formatEventSignature(item: AbiEvent): string {
    const args = item.inputs.map(p => {
        const type = formatParamType(p)
        const indexed = p.indexed ? 'indexed ' : ''
        return p.name ? `${type} ${indexed}${p.name}` : `${type}${p.indexed ? ' indexed' : ''}`
    })
    return `${item.name}(${args.join(', ')})`
}

export interface AbiEventDescriptor {
    topic0: string
    name: string
    signature: string
}

export function extractAbiEvents(abi: readonly unknown[]): AbiEventDescriptor[] {
    const out: AbiEventDescriptor[] = []
    const seen = new Set<string>()
    for (const raw of abi) {
        if (!raw || typeof raw !== 'object' || (raw as {type?: unknown}).type !== 'event') continue
        const item = raw as AbiEvent
        if (item.anonymous) continue
        let topic0: string
        try {
            topic0 = toEventSelector(item).toLowerCase()
        } catch {
            continue
        }
        if (seen.has(topic0)) continue
        seen.add(topic0)
        out.push({topic0, name: item.name, signature: formatEventSignature(item)})
    }
    return out
}

export function eventNameFromSignature(signature: string): string | null {
    const match = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/.exec(signature.trim())
    return match ? match[1] : null
}

function isDynamicIndexedType(param: AbiParameter): boolean {
    return param.type === 'string' || param.type === 'bytes' || param.type === 'tuple' || param.type.endsWith(']')
}

export function toDecodedValue(param: AbiParameter, raw: unknown): DecodedValue {
    if (param.type.endsWith(']') && Array.isArray(raw)) {
        const baseType = param.type.replace(/\[[^\]]*\]$/, '')
        const elemParam: AbiParameter = {...param, type: baseType} as AbiParameter
        return {kind: 'list', items: raw.map(v => toDecodedValue(elemParam, v))}
    }
    if (param.type === 'tuple' && 'components' in param && Array.isArray(param.components)) {
        const comps = param.components
        const isArr = Array.isArray(raw)
        const obj = !isArr && raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
        const fields: [string, DecodedValue][] = comps.map((c, i) => {
            const val = isArr ? raw[i] : obj && c.name && c.name in obj ? obj[c.name] : obj?.[i]
            return [c.name || String(i), toDecodedValue(c, val)]
        })
        return {kind: 'tuple', fields}
    }
    if (param.type === 'address' && typeof raw === 'string') {
        return {kind: 'address', address: raw.toLowerCase()}
    }
    return {kind: 'scalar', text: String(raw)}
}

function decodeParamsStrict(params: readonly AbiParameter[], data: Hex, strict: boolean): readonly unknown[] | null {
    if (params.length === 0) return strict && data !== '0x' ? null : []
    if (data === '0x') return null
    try {
        const decoded = decodeAbiParameters(params, data)
        if (strict) {
            const reencoded = encodeAbiParameters(params, decoded)
            if (reencoded.toLowerCase() !== data.toLowerCase()) return null
        }
        return decoded
    } catch {
        return null
    }
}

export function decodeCallWithFunction(item: AbiFunction, input: string, source: AbiSource): DecodedCall | null {
    if (!isHex(input) || input.length < 10) return null
    const selector = input.slice(0, 10).toLowerCase()
    if (toFunctionSelector(item).toLowerCase() !== selector) return null
    const body = (`0x${input.slice(10)}`) as Hex
    const args = decodeParamsStrict(item.inputs, body, source === '4byte')
    if (!args) return null
    return {
        name: item.name,
        signature: formatFunctionSignature(item),
        selector,
        source,
        params: item.inputs.map((p, i) => ({
            index: i,
            name: p.name ?? '',
            type: formatParamType(p),
            value: toDecodedValue(p, args[i]),
        })),
    }
}

export function findFunctionInAbi(abi: readonly unknown[], selector: string): AbiFunction | null {
    const target = selector.toLowerCase()
    for (const raw of abi) {
        if (!raw || typeof raw !== 'object' || (raw as {type?: unknown}).type !== 'function') continue
        const item = raw as AbiFunction
        try {
            if (toFunctionSelector(item).toLowerCase() === target) return item
        } catch {
            continue
        }
    }
    return null
}

export function decodeCallWithAbi(abi: readonly unknown[], input: string, source: AbiSource): DecodedCall | null {
    if (!isHex(input) || input.length < 10) return null
    const fn = findFunctionInAbi(abi, input.slice(0, 10))
    return fn ? decodeCallWithFunction(fn, input, source) : null
}

interface AbiConstructorItem {
    type: 'constructor'
    inputs?: readonly AbiParameter[]
}

export function decodeConstructorArgs(abi: readonly unknown[] | null | undefined, raw: string | null | undefined): DecodedConstructorArgs | null {
    const hex = normalizeNonEmptyHex(raw)
    if (!hex) return null
    if (!Array.isArray(abi)) return {raw: hex, params: null}
    const ctor = abi.find(
        (item): item is AbiConstructorItem => Boolean(item) && typeof item === 'object' && (item as {type?: unknown}).type === 'constructor'
    )
    if (!ctor || !Array.isArray(ctor.inputs) || ctor.inputs.length === 0) return {raw: hex, params: null}
    const decoded = decodeParamsStrict(ctor.inputs, hex, false)
    if (!decoded) return {raw: hex, params: null}
    return {
        raw: hex,
        params: ctor.inputs.map((p, i) => ({
            index: i,
            name: p.name ?? '',
            type: formatParamType(p),
            value: toDecodedValue(p, decoded[i]),
        })),
    }
}

export function decodeCallWithFourByte(signatures: readonly string[], input: string): DecodedCall | null {
    for (const sig of signatures) {
        let item: unknown
        try {
            item = parseAbiItem(`function ${sig}`)
        } catch {
            continue
        }
        if (!item || typeof item !== 'object' || (item as {type?: unknown}).type !== 'function') continue
        const decoded = decodeCallWithFunction(item as AbiFunction, input, '4byte')
        if (decoded) return decoded
    }
    return null
}

export function rawLog(log: RawEvmLog): DecodedEventLog {
    return {
        id: log.id,
        logIndex: log.logIndex,
        address: log.address,
        topics: log.topics.map(raw => ({raw, decoded: null, hashed: false})),
        rawData: log.data,
        event: null,
    }
}

function decodeEventWithMask(item: AbiEvent, indexedMask: readonly boolean[], log: RawEvmLog, source: AbiSource, strict: boolean): DecodedEventLog | null {
    if (!isHex(log.data) || log.topics.length === 0) return null
    const indexedParams: AbiParameter[] = []
    const nonIndexedParams: AbiParameter[] = []
    const params: DecodedEventParam[] = []
    let topicPos = 0

    for (let i = 0; i < item.inputs.length; i++) {
        const p = item.inputs[i]
        const indexed = indexedMask[i]
        if (indexed) {
            topicPos++
            indexedParams.push(p)
        } else {
            nonIndexedParams.push(p)
        }
        params.push({name: p.name ?? '', type: formatParamType(p), indexed, topicPosition: indexed ? topicPos : null})
    }

    if (indexedParams.length !== log.topics.length - 1) return null

    const topics: DecodedTopic[] = [{raw: log.topics[0], decoded: null, hashed: false}]
    for (let i = 0; i < indexedParams.length; i++) {
        const raw = log.topics[i + 1]
        const p = indexedParams[i]
        if (!isHex(raw) || raw.length !== 66) return null
        if (isDynamicIndexedType(p)) {
            topics.push({raw, decoded: null, hashed: true})
            continue
        }
        const vals = decodeParamsStrict([p], raw, strict)
        if (!vals) return null
        topics.push({raw, decoded: toDecodedValue(p, vals[0]), hashed: false})
    }

    const decodedData = decodeParamsStrict(nonIndexedParams, log.data, strict)
    if (!decodedData) return null

    const dataParams: DecodedDataParam[] = nonIndexedParams.map((p, i) => ({
        name: p.name ?? '',
        type: formatParamType(p),
        value: toDecodedValue(p, decodedData[i]),
    }))

    return {
        id: log.id,
        logIndex: log.logIndex,
        address: log.address,
        topics,
        rawData: log.data,
        event: {
            name: item.name,
            source,
            params,
            dataParams: dataParams.length > 0 ? dataParams : null,
        },
    }
}

export function decodeLogWithEvent(item: AbiEvent, log: RawEvmLog, source: AbiSource): DecodedEventLog | null {
    if (item.anonymous || log.topics.length === 0) return null
    if (toEventSelector(item).toLowerCase() !== log.topics[0].toLowerCase()) return null
    const mask = item.inputs.map(p => Boolean(p.indexed))
    return decodeEventWithMask(item, mask, log, source, false)
}

export function decodeLogWithEvents(items: readonly AbiEvent[], log: RawEvmLog, source: AbiSource): DecodedEventLog | null {
    for (const item of items) {
        const decoded = decodeLogWithEvent(item, log, source)
        if (decoded) return decoded
    }
    return null
}

export function decodeLogWithAbi(abi: readonly unknown[], log: RawEvmLog, source: AbiSource): DecodedEventLog | null {
    if (log.topics.length === 0) return null
    const topic0 = log.topics[0].toLowerCase()
    for (const raw of abi) {
        if (!raw || typeof raw !== 'object' || (raw as {type?: unknown}).type !== 'event') continue
        const item = raw as AbiEvent
        try {
            if (toEventSelector(item).toLowerCase() !== topic0) continue
        } catch {
            continue
        }
        const decoded = decodeLogWithEvent(item, log, source)
        if (decoded) return decoded
    }
    return null
}

function indexMasks(n: number, k: number): boolean[][] {
    const out: boolean[][] = []
    const cur = new Array<boolean>(n).fill(false)
    function walk(start: number, left: number) {
        if (left === 0) {
            out.push([...cur])
            return
        }
        for (let i = start; i <= n - left; i++) {
            cur[i] = true
            walk(i + 1, left - 1)
            cur[i] = false
        }
    }
    walk(0, k)
    return out
}

export function decodeLogWithFourByte(signatures: readonly string[], log: RawEvmLog): DecodedEventLog | null {
    if (log.topics.length === 0) return null
    const k = log.topics.length - 1
    let signatureOnly: DecodedEventLog | null = null

    for (const sig of signatures) {
        let parsed: unknown
        try {
            parsed = parseAbiItem(`event ${sig}`)
        } catch {
            continue
        }
        if (!parsed || typeof parsed !== 'object' || (parsed as {type?: unknown}).type !== 'event') continue
        const item = parsed as AbiEvent
        const n = item.inputs.length
        if (k > 3 || k > n) continue

        if (k === 0 || k === n) {
            const mask = new Array<boolean>(n).fill(k === n)
            const full = decodeEventWithMask(item, mask, log, '4byte', true)
            if (full) return full
            continue
        }

        // 4byte drops indexed flags, so only decode params when a unique indexed layout matches strictly
        if (n <= 8) {
            let match: DecodedEventLog | null = null
            let count = 0
            for (const mask of indexMasks(n, k)) {
                const candidate = decodeEventWithMask(item, mask, log, '4byte', true)
                if (candidate) {
                    match = candidate
                    count++
                    if (count > 1) break
                }
            }
            if (count === 1 && match) return match
        }

        if (!signatureOnly) {
            signatureOnly = {
                ...rawLog(log),
                event: {
                    name: item.name,
                    source: '4byte',
                    params: item.inputs.map(p => ({name: p.name ?? '', type: formatParamType(p), indexed: false, topicPosition: null})),
                    dataParams: null,
                },
            }
        }
    }

    return signatureOnly
}
