import {http, HttpResponse} from 'msw'
import {encodeErrorResult, encodeFunctionResult, type Abi, type AbiFunction, type Hex} from 'viem'

// where a story's Read Contract panel sends browser eth_call requests
export const PUBLIC_RPC_URL = 'https://rpc.test'

export interface EthCallRequest {
    to: string
    data: Hex
    selector: Hex
}

export type EthCallAnswer =
    | {result: Hex}
    | {error: {code?: number; message: string; data?: Hex}}
    | {status: number; body?: object}

export type EthCallHandler = EthCallAnswer | ((req: EthCallRequest) => EthCallAnswer | Promise<EthCallAnswer>)

// answers eth_call requests by 4-byte selector or a callback inspecting {to, data, selector}
export const ethCall = (handlers: Record<string, EthCallHandler> | ((req: EthCallRequest) => EthCallAnswer | Promise<EthCallAnswer>)) =>
    http.post(PUBLIC_RPC_URL, async ({request}) => {
        const body = (await request.json()) as {id?: unknown; method?: string; params?: [{to?: string; data?: string}]}
        const id = body.id ?? 1
        if (body.method !== 'eth_call' || !body.params?.[0]) {
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: -32601, message: `Unsupported method: ${body.method}`}})
        }
        const to = (body.params[0].to ?? '').toLowerCase()
        const data = ((body.params[0].data ?? '0x') as string).toLowerCase() as Hex
        const selector = data.slice(0, 10) as Hex
        const req: EthCallRequest = {to, data, selector}
        const entry = typeof handlers === 'function' ? handlers : (handlers[selector] ?? handlers[data])
        if (!entry) {
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: -32000, message: `No mock handler for ${selector}`}})
        }
        const answer = typeof entry === 'function' ? await entry(req) : entry
        if ('status' in answer) {
            return HttpResponse.json(answer.body ?? {error: 'rpc error'}, {status: answer.status})
        }
        if ('error' in answer) {
            return HttpResponse.json({jsonrpc: '2.0', id, error: {code: -32000, ...answer.error}})
        }
        return HttpResponse.json({jsonrpc: '2.0', id, result: answer.result})
    })

export const ethCallDown = http.post(PUBLIC_RPC_URL, () => HttpResponse.error())

export const encodeReturn = (fn: AbiFunction, value: unknown): {result: Hex} => ({
    result: encodeFunctionResult({abi: [fn] as Abi, functionName: fn.name, result: value as never}),
})

export const encodeRevert = (reason: string): {error: {code: number; message: string; data: Hex}} => ({
    error: {
        code: 3,
        message: 'execution reverted',
        data: encodeErrorResult({
            abi: [{type: 'error', name: 'Error', inputs: [{name: 'message', type: 'string'}]}],
            errorName: 'Error',
            args: [reason],
        }),
    },
})
