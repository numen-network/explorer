import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {extrinsic, HEAD, hashOf, paged} from '../../../../../mock/fixtures.js'
import {all, cardsFit, expectPagersFit, expectShortHashes} from '../../../../.storybook/fit'
import {lastPage, pageMeta, pageStory} from '../../../../.storybook/page'
import ExtrinsicPage from './page'

export default {title: 'Pages/Extrinsic/Ambiguous hash', ...pageMeta(ExtrinsicPage)}

const shared = hashOf('replayed', 1)
const hit = (height: number, index: number) => {
    const {id, indexInBlock, pallet, method, success, block} = extrinsic(height, index)
    return {id, indexInBlock, hash: shared, pallet, method, success, block}
}

const ambiguous = (hits: object[], page = '1') => pageStory({extrinsics: paged(hits), extrinsicsConnection: {totalCount: hits.length}}, {params: {id: shared}, searchParams: {page}})

const replays = Array.from({length: 45}, (_, i) => hit(300_000 + i * 15_000, 1 + (i % 3)))

export const Few: StoryObj = {
    ...ambiguous([hit(412_007, 3), hit(698_311, 1), hit(HEAD - 42, 2)]),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectShortHashes(canvas.getByRole('heading', {name: /^Extrinsic 0x/}).textContent!)
        await expect(canvas.getByText('3 extrinsics share this hash, pick the block you meant.')).toBeVisible()
        const hrefs = [...canvasElement.querySelectorAll('[data-slot=card] a[href^="/extrinsic/"]')].map(a => a.getAttribute('href'))
        expect(hrefs).toEqual(['/extrinsic/412007-3', '/extrinsic/698311-1', `/extrinsic/${HEAD - 42}-2`])
        expectPagersFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...ambiguous(replays),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('45 extrinsics share this hash, pick the block you meant.')).toBeVisible()
        expect(canvasElement.querySelectorAll('[data-slot=card] a[href^="/extrinsic/"]')).toHaveLength(20)
        expectPagersFit(canvasElement)
    }),
}

export const LastPage: StoryObj = {
    ...ambiguous(replays, lastPage(replays.length)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('45 extrinsics share this hash, pick the block you meant.')).toBeVisible()
        expect(canvasElement.querySelectorAll('[data-slot=card] a[href^="/extrinsic/"]')).toHaveLength(5)
        expectPagersFit(canvasElement)
    }),
}

export const UniqueHashRedirects = pageStory(
    {extrinsics: paged([hit(412_007, 3)]), extrinsicsConnection: {totalCount: 1}},
    {params: {id: shared}, redirect: '/extrinsic/412007-3'}
)

export const UniqueHashPastPageOneRedirects = pageStory(
    {extrinsics: paged([hit(412_007, 3)]), extrinsicsConnection: {totalCount: 1}},
    {params: {id: shared}, searchParams: {page: '2'}, redirect: '/extrinsic/412007-3'}
)

export const EmptyPastLastPage: StoryObj = {
    ...ambiguous(replays, '5'),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('45 extrinsics share this hash, pick the block you meant.')).toBeVisible()
        await expect(canvas.getByText('None')).toBeVisible()
        expect(canvasElement.querySelectorAll('[data-slot=card] a[href^="/extrinsic/"]')).toHaveLength(0)
        await expect(canvas.getByRole('link', {name: 'last page, page 3'})).toBeVisible()
        await expect(canvas.queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
