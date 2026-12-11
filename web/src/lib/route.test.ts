import {afterEach, describe, expect, it, vi} from 'vitest'
import {GET as getBytes} from '@/app/api/bytes/route'
import {GET as getExtrinsicPreview} from '@/app/api/extrinsic/[id]/route'
import {PG_INT32_MAX, parseCanonicalId, parseInt32} from './route'

const H256 = '0x' + 'ab'.repeat(32)

describe('route int32 parsing', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('accepts non-negative 32-bit integers and rejects overflow and malformed strings', () => {
        expect(parseInt32('0')).toBe(0)
        expect(parseInt32('42')).toBe(42)
        expect(parseInt32(String(PG_INT32_MAX))).toBe(PG_INT32_MAX)

        expect(parseInt32(String(PG_INT32_MAX + 1))).toBeNull()
        expect(parseInt32('99999999999')).toBeNull()
        expect(parseInt32('-1')).toBeNull()
        expect(parseInt32('1.5')).toBeNull()
        expect(parseInt32('')).toBeNull()
        expect(parseInt32('abc')).toBeNull()
        expect(parseInt32(' 1 ')).toBeNull()
        expect(parseInt32('0x1')).toBeNull()
    })

    it('parses height-index pairs only when both parts fit in int32', () => {
        expect(parseCanonicalId('0-0')).toEqual([0, 0])
        expect(parseCanonicalId(`${PG_INT32_MAX}-${PG_INT32_MAX}`)).toEqual([PG_INT32_MAX, PG_INT32_MAX])

        expect(parseCanonicalId(`${PG_INT32_MAX + 1}-0`)).toBeNull()
        expect(parseCanonicalId(`100-${PG_INT32_MAX + 1}`)).toBeNull()
        expect(parseCanonicalId('99999999999-1')).toBeNull()
        expect(parseCanonicalId('100-')).toBeNull()
        expect(parseCanonicalId('-1-0')).toBeNull()
        expect(parseCanonicalId('abc-1')).toBeNull()
    })

    it('rejects overflow extrinsic preview ids with 400 before hitting GraphQL', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)

        for (const id of [`${PG_INT32_MAX + 1}-0`, `100-${PG_INT32_MAX + 1}`, '99999999999-1']) {
            const res = await getExtrinsicPreview(new Request(`http://localhost/api/extrinsic/${id}`), {params: Promise.resolve({id})})
            expect(res.status).toBe(400)
            await expect(res.json()).resolves.toEqual({error: 'invalid'})
        }
        expect(fetchMock).not.toHaveBeenCalled()
    })

    it('rejects overflow referendum ids in /api/bytes with 404 before hitting GraphQL', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)

        for (const ref of [String(PG_INT32_MAX + 1), '99999999999', '-1', 'abc']) {
            const res = await getBytes(new Request(`http://localhost/api/bytes?referendum=${ref}&hash=${H256}`))
            expect(res.status).toBe(404)
        }
        expect(fetchMock).not.toHaveBeenCalled()
    })
})
