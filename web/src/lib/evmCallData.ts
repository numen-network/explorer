export type AbiSource = 'sourcify' | 'builtin' | '4byte'

export type DecodedValue =
    | {kind: 'address'; address: string}
    | {kind: 'scalar'; text: string}
    | {kind: 'list'; items: DecodedValue[]}
    | {kind: 'tuple'; fields: [name: string, value: DecodedValue][]}

export interface DecodedParam {
    index: number
    name: string
    type: string
    value: DecodedValue
}

export interface DecodedCall {
    name: string
    signature: string
    selector: string
    source: AbiSource
    params: DecodedParam[]
}

export interface DecodedConstructorArgs {
    raw: string
    params: DecodedParam[] | null
}

export interface DecodedEventParam {
    name: string
    type: string
    indexed: boolean
    topicPosition: number | null
}

export interface DecodedTopic {
    raw: string
    decoded: DecodedValue | null
    hashed: boolean
}

export interface DecodedDataParam {
    name: string
    type: string
    value: DecodedValue
}

export interface DecodedEventLog {
    id: string
    logIndex: number
    address: string
    topics: DecodedTopic[]
    rawData: string
    event: {
        name: string
        source: AbiSource
        params: DecodedEventParam[]
        dataParams: DecodedDataParam[] | null
    } | null
}

export interface EvmTxMethod {
    kind: 'call' | 'transfer' | 'create' | 'unknown' | 'none'
    label: string
    signature: string | null
    selector: string | null
    source: AbiSource | null
}

export function splitCallData(hex: string): {methodId: string; chunks: string[]} {
    const body = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex
    if (body.length < 8) return {methodId: body.length > 0 ? `0x${body}` : '', chunks: []}
    const methodId = `0x${body.slice(0, 8)}`
    const rest = body.slice(8)
    const chunks: string[] = []
    for (let i = 0; i < rest.length; i += 64) chunks.push(rest.slice(i, i + 64))
    return {methodId, chunks}
}

export function callDataToUtf8(hex: string): string {
    const body = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex
    if (body.length < 2 || body.length % 2 !== 0) return ''
    const bytes = new Uint8Array(body.length / 2)
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(body.slice(i * 2, i * 2 + 2), 16)
    return new TextDecoder('utf-8', {fatal: false}).decode(bytes).replace(/\0/g, '')
}

// splits raw log data into 32-byte words and decodes each word as an unsigned decimal integer
export function rawDataToNumbers(hex: string): string[] {
    const body = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex
    if (!body || !/^[0-9a-fA-F]+$/.test(body)) return []
    const out: string[] = []
    for (let i = 0; i < body.length; i += 64) {
        out.push(BigInt(`0x${body.slice(i, i + 64)}`).toString())
    }
    return out
}
