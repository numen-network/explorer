import {http, HttpResponse} from 'msw'

const LOOKUP = 'https://api.4byte.sourcify.dev/signature-database/v1/lookup'

export interface FourByteMockEntry {
    name: string
    filtered?: boolean
    hasVerifiedContract?: boolean
}

export const fourbyte = ({
    functions = {},
    events = {},
}: {
    functions?: Record<string, FourByteMockEntry[]>
    events?: Record<string, FourByteMockEntry[]>
} = {}) => {
    const fnMap = new Map(Object.entries(functions).map(([k, v]) => [k.toLowerCase(), v]))
    const evMap = new Map(Object.entries(events).map(([k, v]) => [k.toLowerCase(), v]))
    return http.get(LOOKUP, ({request}) => {
        const sp = new URL(request.url).searchParams
        const fnKeys = (sp.get('function') ?? '').split(',').filter(Boolean)
        const evKeys = (sp.get('event') ?? '').split(',').filter(Boolean)
        const fnResult: Record<string, FourByteMockEntry[]> = {}
        const evResult: Record<string, FourByteMockEntry[]> = {}
        for (const k of fnKeys) fnResult[k.toLowerCase()] = fnMap.get(k.toLowerCase()) ?? []
        for (const k of evKeys) evResult[k.toLowerCase()] = evMap.get(k.toLowerCase()) ?? []
        return HttpResponse.json({ok: true, result: {function: fnResult, event: evResult}})
    })
}

export const fourbyteDown = http.get(LOOKUP, () => HttpResponse.error())
