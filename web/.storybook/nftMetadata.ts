import {http, HttpResponse, type RequestHandler} from 'msw'
import {decodeFunctionData, type Hex} from 'viem'
import {ERC1155_URI_FN, ERC721_TOKEN_URI_FN} from '@/lib/nftMetadata'
import {encodeReturn, encodeRevert, ethCall, type EthCallAnswer} from './rpc'

const TOKEN_URI_SELECTOR = '0xc87b56dd'
const URI_1155_SELECTOR = '0x0e89341c'

// deterministic inline SVG data URI for Storybook visuals with zero external network fetches
export function svgDataUri(label: string, accent: string, bg = '#eef6f8'): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><rect width="320" height="320" rx="20" fill="${bg}"/><circle cx="160" cy="136" r="76" fill="${accent}" opacity="0.16"/><polygon points="160,64 226,160 160,218 94,160" fill="${accent}"/><polygon points="160,64 226,160 160,152" fill="#ffffff" opacity="0.28"/><text x="160" y="274" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="600" fill="#1a1c22">${label}</text></svg>`
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function utf8Base64JsonUri(payload: unknown): string {
    const bytes = new TextEncoder().encode(JSON.stringify(payload))
    let bin = ''
    for (const b of bytes) bin += String.fromCharCode(b)
    return `data:application/json;base64,${btoa(bin)}`
}

export type TokenUriAnswer = string | EthCallAnswer

export function nftUriRpc(
    standard: 'ERC721' | 'ERC1155',
    byTokenId: Record<string, TokenUriAnswer> | ((tokenId: string) => TokenUriAnswer),
    onCall?: (tokenId: string, selector: Hex) => void
): RequestHandler {
    const fn = standard === 'ERC1155' ? ERC1155_URI_FN : ERC721_TOKEN_URI_FN
    const expectedSelector = standard === 'ERC1155' ? URI_1155_SELECTOR : TOKEN_URI_SELECTOR
    return ethCall(req => {
        if (req.selector !== expectedSelector) {
            return encodeRevert(`unexpected selector ${req.selector}`)
        }
        const {args} = decodeFunctionData({abi: [fn], data: req.data})
        const tokenId = String(args[0])
        onCall?.(tokenId, req.selector)
        const entry = typeof byTokenId === 'function' ? byTokenId(tokenId) : byTokenId[tokenId]
        if (entry === undefined) return {result: '0x'}
        if (typeof entry === 'string') return encodeReturn(fn, entry)
        return entry
    })
}

export const nftEmptyRpc: RequestHandler = ethCall(() => ({result: '0x'}))

export function mockJsonUrl(url: string, body: unknown, status = 200): RequestHandler {
    return http.get(url, () => HttpResponse.json(body as Record<string, unknown>, {status}))
}

export function mockErrorUrl(url: string, status = 502): RequestHandler {
    return http.get(url, () => new HttpResponse('upstream error', {status}))
}
