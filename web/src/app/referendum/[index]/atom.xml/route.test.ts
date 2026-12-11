import {describe, expect, it, vi} from 'vitest'

const {feedData, chainPropsMock, headMock} = vi.hoisted(() => ({
    feedData: vi.fn(),
    chainPropsMock: vi.fn(),
    headMock: vi.fn(),
}))

vi.mock('@/lib/gql', () => ({referendumFeedData: feedData}))
vi.mock('@/lib/chain', () => ({chainProps: chainPropsMock, chainDbHead: headMock}))

import {GET} from './route'

describe('referendum atom route int32 guard', () => {
    it('returns 404 without querying graphql for ids past PostgreSQL int32 max or non-numeric', async () => {
        for (const index of ['2147483648', '99999999999999999999', '-1', 'abc']) {
            const res = await GET(new Request(`http://localhost/referendum/${index}/atom.xml`), {params: Promise.resolve({index})})
            expect(res.status).toBe(404)
        }
        expect(feedData).not.toHaveBeenCalled()
        expect(chainPropsMock).not.toHaveBeenCalled()
        expect(headMock).not.toHaveBeenCalled()
    })
})
