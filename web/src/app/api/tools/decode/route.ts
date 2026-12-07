import {loadRuntimes} from '@/lib/runtime'
import {DECODE_MODES, type DecodeMode, type DecodeRequest} from '@/lib/toolsDecode'
import {decodeHexPayload} from '@/lib/toolsDecodeServer'

export async function POST(request: Request) {
    let body: DecodeRequest
    try {
        body = (await request.json()) as DecodeRequest
    } catch {
        return Response.json({ok: false, error: 'Invalid JSON request body.'}, {status: 400, headers: {'cache-control': 'no-store'}})
    }

    const hex = typeof body.hex === 'string' ? body.hex : ''
    const mode: DecodeMode = body.mode && (DECODE_MODES as readonly string[]).includes(body.mode) ? body.mode : 'auto'
    const specVersion = typeof body.specVersion === 'number' && Number.isInteger(body.specVersion) ? body.specVersion : null

    await loadRuntimes()
    const result = await decodeHexPayload(hex, mode, specVersion)
    return Response.json(result, {status: result.ok ? 200 : 400, headers: {'cache-control': 'no-store'}})
}
