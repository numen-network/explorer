import {expect, within} from 'storybook/test'
import {castFromSnapshots, metadataAction} from '../../../../../mock/fixtures/governance.js'
import {all, cardsFit, expectFits, expectPagersFit, expectTimesFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {curated, story, curatedCase, withPlay, markdownPitch, refundTitle, refundPitch} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Text history', ...pageMeta(ReferendumPage)}

export const Empty = withPlay(curatedCase(6, 'text'), async ({canvasElement}) => {
    const panel = tabPanel(canvasElement, 'Referendum')
    await expect(within(panel).getByText('None')).toBeVisible()
    await expect(panel.querySelectorAll('ol > li')).toHaveLength(0)
})

const pitch = `Pays a pilot cohort of three community teams from the medium spender track.

Each team reports monthly in the forum thread, and anything unspent after six months goes back to the treasury.`

const texts = [
    metadataAction(990_500, 4, 'MetadataSet', {title: curated(6).title, description: pitch}),
    metadataAction(975_100, 3, 'MetadataCleared', {hash: '0x' + 'be'.repeat(32)}),
    metadataAction(962_000, 5, 'MetadataSet', {hash: '0x' + 'be'.repeat(32)}),
    metadataAction(961_000, 1, 'MetadataSet', {title: 'Title-only draft before the pitch was written'}),
    metadataAction(960_020, 2, 'MetadataSet', {title: 'Fund the medium spender pilot', description: 'First draft of the pitch, before the budget was split.'}),
]

export const SeveralVersions = withPlay(
    story({...curated(6), description: pitch}, 'text', castFromSnapshots(curated(6)), texts),
    async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Referendum')
        const items = [...panel.querySelectorAll<HTMLElement>('ol > li')]
        await expect(items.map(li => li.querySelector('.font-medium')!.textContent)).toEqual(['Text set', 'Text cleared', 'Text set', 'Text set', 'Text set'])
        await expect(items[0].children).toHaveLength(3)
        await expect(items[0].lastElementChild!.querySelectorAll('p')).toHaveLength(3)
        await expect(items[1].children).toHaveLength(2)
        await expect(items[1].querySelector('.lucide-x')).not.toBeNull()
        await expect(within(items[2]).getByText('Nothing read back from the preimage')).toBeVisible()
        await expect(items[2].lastElementChild!.querySelectorAll('p')).toHaveLength(2)
        await expect(within(items[3]).getByText('Title-only draft before the pitch was written')).toBeVisible()
        await expect(items[3].lastElementChild!.querySelectorAll('p')).toHaveLength(2)
        await expect(items[4].lastElementChild!.querySelectorAll('p')).toHaveLength(3)
    }
)

const drafts = Array.from({length: 45}, (_, i) =>
    i % 4 === 3
        ? metadataAction(990_000 - i * 700, 2, 'MetadataCleared', {hash: '0x' + 'be'.repeat(32)})
        : metadataAction(990_000 - i * 700, 2 + (i % 3), 'MetadataSet', {title: `Fund the medium spender pilot, draft ${45 - i}`, description: pitch})
)

const pagedDrafts = (page: string, isLast = false) =>
    withPlay(
        story(curated(6), 'text', {}, drafts, {page}),
        all(cardsFit, async ({canvasElement}) => {
            const panel = tabPanel(canvasElement, 'Referendum')
            const expected = Math.min(20, drafts.length - (Number(page) - 1) * 20)
            await expect(panel.querySelectorAll('ol > li')).toHaveLength(expected)
            expectPagersFit(panel)
            const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
            await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
            if (isLast) await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        })
    )

export const Many = pagedDrafts('1')

export const Page2 = pagedDrafts('2')

export const LastPage = pagedDrafts(lastPage(drafts.length), true)

export const EmptyPastLastPage = withPlay(
    story(curated(6), 'text', {}, drafts, {page: '99'}),
    all(cardsFit, async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Referendum')
        await expect(within(panel).getByText('None')).toBeVisible()
        await expect(panel.querySelectorAll('ol > li')).toHaveLength(0)
        expectPagersFit(panel)
    })
)

// the history keeps the markdown source the text was noted with
export const MarkdownKeptRaw = withPlay(
    story({...curated(6), description: markdownPitch}, 'text', {}, [metadataAction(990_500, 4, 'MetadataSet', {title: curated(6).title, description: markdownPitch})]),
    async ({canvas}) => {
        const entry = within((await canvas.findByText('Text set')).closest<HTMLElement>('li')!)
        expect(entry.getByText(content => content.includes('## Budget'))).toHaveTextContent(markdownPitch, {normalizeWhitespace: false})
        expect(entry.queryByRole('heading')).toBeNull()
        expect(entry.queryByRole('table')).toBeNull()
    }
)

// a title and a description that each carry a 66 character hash break inside
// the entry, and so does its time
export const LongTokens = withPlay(
    story({...curated(6), title: refundTitle, description: refundPitch}, 'text', {}, [metadataAction(990_500, 4, 'MetadataSet', {title: refundTitle, description: refundPitch})]),
    async ({canvasElement}) => {
        const history = tabPanel(canvasElement, 'Referendum')
        expectFits(within(history).getByText(refundTitle), within(history).getByText(refundPitch))
        expectTimesFit(history)
    }
)
