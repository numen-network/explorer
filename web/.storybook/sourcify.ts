import {http, HttpResponse} from 'msw'

const LOOKUP = 'https://sourcify.dev/server/v2/contract/:chainId/:address'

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
