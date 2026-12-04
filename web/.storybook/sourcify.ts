import {http, HttpResponse} from 'msw'

const LOOKUP = 'https://sourcify.dev/server/v2/contract/:chainId/:address'
const LIST = 'https://sourcify.dev/server/v2/contracts/:chainId'

export interface SourcifyListItem {
    address: string
    match: string
    verifiedAt?: string
    matchId?: string
}

// answers the Contract tab's lookup the way the public Sourcify server does
export const sourcify = ({status = 200, body}: {status?: number; body: object}) => http.get(LOOKUP, () => HttpResponse.json(body, {status}))

export const sourcifyByAddress = (entries: Record<string, {status?: number; body: object}>) => {
    const byAddr = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), v]))
    return http.get(LOOKUP, ({params}) => {
        const hit = byAddr.get(String(params.address).toLowerCase())
        return hit ? HttpResponse.json(hit.body, {status: hit.status ?? 200}) : HttpResponse.json({match: null}, {status: 404})
    })
}

export const sourcifyUnverified = http.get(LOOKUP, () => HttpResponse.json({match: null}, {status: 404}))

export const sourcifyDown = http.get(LOOKUP, () => HttpResponse.error())

export const sourcifyContracts = (results: SourcifyListItem[]) =>
    http.get(LIST, ({request}) => {
        const url = new URL(request.url)
        const limit = Number(url.searchParams.get('limit') ?? 200)
        const after = url.searchParams.get('afterMatchId')
        const idx = after ? results.findIndex(r => r.matchId === after) : -1
        if (after && idx < 0) return HttpResponse.json({results: []})
        const start = idx + 1
        return HttpResponse.json({results: results.slice(start, start + limit)})
    })

export const sourcifyContractsEmpty = sourcifyContracts([])

export const sourcifyContractsError = (body: object, status = 500) => http.get(LIST, () => HttpResponse.json(body, {status}))

export const sourcifyContractsDown = http.get(LIST, () => HttpResponse.error())
