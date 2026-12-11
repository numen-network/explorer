import {expect, userEvent, waitFor, within} from 'storybook/test'
import {PEOPLE} from '../../../../../mock/fixtures.js'
import {metadataAction} from '../../../../../mock/fixtures/governance.js'
import {expectFits, expectNoHangingDots, expectTimesFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {ss58Encode} from '@/lib/ss58'
import ReferendumPage from './page'
import {curated, curatedCase, markdownPitch, refundPitch, refundTitle, story, withPlay} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Overview', ...pageMeta(ReferendumPage)}

const overviewOf = (root: HTMLElement, title: string) => within(within(root).getByText(title).closest<HTMLElement>('[data-slot=card]')!)

export const TimedOutWithoutTitle = withPlay(curatedCase(3), async ({canvasElement}) => {
    const overview = overviewOf(canvasElement, '[Wish For Change] Referendum #3')
    await expect(overview.getByText('[Wish For Change] Referendum #3')).toBeVisible()
    await expect(overview.getByText('No description provided.')).toBeVisible()
    await expect(overview.queryByRole('button', {name: 'Edited'})).toBeNull()
})

const mentioned = PEOPLE[1]
const refWithMarkdown = {...curated(6), description: `${markdownPitch}\n\nPaid to ${ss58Encode(mentioned.id, 14240)} after Referendum #2.`}

export const DescriptionMarkdown = withPlay(
    story(refWithMarkdown, 'call', {
        referendums: ({where}: {where?: {index_eq?: number; index_in?: number[]}}) =>
            where?.index_in ? [curated(2)].filter(r => where.index_in!.includes(r.index)) : [refWithMarkdown],
    }),
    async ({canvasElement, userEvent: user}) => {
        const overview = overviewOf(canvasElement, curated(6).title as string)
        expect(await overview.findAllByRole('heading', {name: 'Budget'})).toHaveLength(1)
        expect(overview.getAllByRole('table')).toHaveLength(1)
        expect(overview.getAllByRole('link', {name: 'forum thread'})).toHaveLength(1)
        expect((await overview.findByRole('link', {name: /Orbit Labs/})).getAttribute('href')).toBe(`/account/${ss58Encode(mentioned.id, 14240)}`)
        const refLink = overview.getByRole('link', {name: 'Referendum #2'})
        expect(refLink).toHaveAttribute('href', '/referendum/2')
        await user.hover(refLink)
        const tip = await within(document.body).findByRole('tooltip')
        await expect(tip).toHaveTextContent(`#2 ${curated(2).title as string}`)
        await user.unhover(refLink)
        await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull())
    }
)

export const LongContent = withPlay(
    story({...curated(10), submitter: PEOPLE[7], title: refundTitle, description: refundPitch}, 'call'),
    async ({canvasElement}) => {
        const cardEl = within(canvasElement).getByText(refundTitle).closest<HTMLElement>('[data-slot=card]')!
        const overview = within(cardEl)
        expectFits(overview.getByText(refundTitle), overview.getByText(refundPitch))
        expectTimesFit(cardEl)
        expectNoHangingDots(cardEl)
    }
)

const milestones = (n: number) => Array.from({length: n}, (_, i) => `Milestone ${i + 1} pays the team once the forum report is posted.`).join('\n\n')
const foldOf = (root: HTMLElement) => overviewOf(root, curated(6).title as string).getByText('Milestone 1 pays', {exact: false}).closest<HTMLElement>('.prose')!.parentElement!.parentElement!

export const DescriptionFolded = withPlay(story({...curated(6), description: milestones(60)}, 'call'), async ({canvasElement}) => {
    const fold = foldOf(canvasElement)
    const more = await within(fold).findByRole('button', {name: 'Show More'})
    expect(fold.getBoundingClientRect().height).toBe(640)
    await userEvent.click(more)
    expect(await within(fold).findByRole('button', {name: 'Show Less'})).toHaveAttribute('aria-expanded', 'true')
    expect(fold.getBoundingClientRect().height).toBeGreaterThan(2000)
    await userEvent.click(within(fold).getByRole('button', {name: 'Show Less'}))
    expect(await within(fold).findByRole('button', {name: 'Show More'})).toBeVisible()
})

export const DescriptionUnderFold = withPlay(story({...curated(6), description: milestones(20)}, 'call'), async ({canvasElement}) => {
    const fold = foldOf(canvasElement)
    await waitFor(() => expect(fold.getBoundingClientRect().height).toBeGreaterThan(640))
    expect(fold.getBoundingClientRect().height).toBeLessThan(2000)
    expect(within(fold).queryByRole('button')).toBeNull()
})

const budget = (amount: string) => `This referendum proposes allocating ${amount} NUMN from the treasury to marketing campaigns and community airdrops.

Every payout is reported in the forum thread.`

const revisions = [
    metadataAction(990_500, 4, 'MetadataSet', {title: 'Marketing, airdrop, and task budget', description: budget('2,000,000')}),
    metadataAction(990_100, 2, 'MetadataSet', {title: 'Marketing, airdrop, and task budget', description: budget('1,000,000')}),
    metadataAction(980_000, 3, 'MetadataSet', {hash: '0x' + 'be'.repeat(32)}),
    metadataAction(975_100, 3, 'MetadataCleared', {hash: '0x' + 'be'.repeat(32)}),
    metadataAction(960_020, 2, 'MetadataSet', {title: 'Marketing budget', description: 'First draft.'}),
]
const latest = {...curated(6), title: revisions[0].title, description: revisions[0].description}

const shown = async (popup: HTMLElement) => {
    await waitFor(() => expect(popup).toBeVisible())
    return within(popup)
}
const openHistory = async (root: HTMLElement) => {
    await userEvent.click(within(root).getByRole('button', {name: 'Edited'}))
    return shown(await within(document.body).findByRole('dialog'))
}
const openRevision = async (root: HTMLElement, item: RegExp) => {
    await userEvent.click((await openHistory(root)).getByRole('button', {name: item}))
    return shown(await within(document.body).findByRole('dialog', {name: 'Proposal Revision'}))
}
const openSelect = async (revision: ReturnType<typeof within>, select: string) => {
    await userEvent.click(revision.getByRole('combobox', {name: select}))
    return within(await within(document.body).findByRole('listbox'))
}
const pickOption = async (option: HTMLElement) => {
    await userEvent.click(option)
    await waitFor(() => expect(within(document.body).queryByRole('listbox')).toBeNull())
}
const choose = async (revision: ReturnType<typeof within>, select: string, option: RegExp) => {
    const list = await openSelect(revision, select)
    await pickOption(list.getAllByRole('option', {name: option})[0])
}
const marks = (root: HTMLElement, tag: string) => [...root.ownerDocument.querySelectorAll(`[role=dialog] ${tag}`)].map(e => e.textContent).join('')

export const Edited = withPlay(story(latest, 'call', {}, revisions), async ({canvasElement}) => {
    const list = await openHistory(canvasElement)
    expect(list.getByText('Edited 2 times')).toBeVisible()
    const items = list.getAllByRole('button')
    expect(items.map(i => i.textContent?.split(' ')[0])).toEqual(['Edited', 'Edited', 'Original'])
    expect(items[0]).toHaveTextContent(/\(most recent\)$/)
})

export const EditedRevisionDiff = withPlay(story(latest, 'call', {}, revisions), async ({canvasElement}) => {
    const revision = await openRevision(canvasElement, /most recent/)
    expect(revision.getByRole('combobox', {name: 'From'})).toHaveTextContent(/^Edited/)
    expect(revision.getByRole('combobox', {name: 'To'})).toHaveTextContent(/^Edited/)
    expect([...canvasElement.ownerDocument.querySelectorAll('[role=dialog] ins')].map(e => e.textContent)).toEqual(['2'])
    expect([...canvasElement.ownerDocument.querySelectorAll('[role=dialog] del')].map(e => e.textContent)).toEqual(['1'])
    expect(revision.getByText(revisions[0].hash)).toBeVisible()
    expect(revision.getByRole('link', {name: /990,500/})).toBeVisible()
    expect(revision.getByRole('link', {name: '990500-1'})).toBeVisible()
    expect(revision.getByRole('link', {name: '990500-4'})).toBeVisible()

    // To omits None and excludes the current From version; picking Original compares backwards
    let list = await openSelect(revision, 'To')
    expect(list.queryByRole('option', {name: /^None$/})).toBeNull()
    expect(list.getAllByRole('option')).toHaveLength(2)
    await pickOption(list.getByRole('option', {name: /^Original/}))
    expect(revision.getByRole('combobox', {name: 'To'})).toHaveTextContent(/^Original/)
    expect(marks(canvasElement, 'ins')).toContain('First')
    expect(revision.getByText(revisions[4].hash)).toBeVisible()
    expect(revision.getByRole('link', {name: '960020-2'})).toBeVisible()

    // From excludes the current To version; picking None reads Original without marks
    list = await openSelect(revision, 'From')
    expect(list.queryByRole('option', {name: /^Original/})).toBeNull()
    expect(list.getAllByRole('option')).toHaveLength(3)
    await pickOption(list.getByRole('option', {name: /^None$/}))
    expect(revision.getByRole('combobox', {name: 'From'})).toHaveTextContent('None')
    expect(revision.getByText('Marketing budget')).toBeVisible()
    expect(revision.getByRole('link', {name: '960020-2'})).toBeVisible()
    expect(canvasElement.ownerDocument.querySelectorAll('[role=dialog] ins, [role=dialog] del')).toHaveLength(0)

    // switching To back to the latest version keeps None unmarked
    list = await openSelect(revision, 'To')
    expect(list.queryByRole('option', {name: /^None$/})).toBeNull()
    expect(list.getAllByRole('option')).toHaveLength(3)
    await pickOption(list.getAllByRole('option')[0])
    expect(canvasElement.ownerDocument.querySelectorAll('[role=dialog] ins, [role=dialog] del')).toHaveLength(0)
    expect(revision.queryByRole('link', {name: '990100-2'})).toBeNull()
    expect(revision.getByRole('link', {name: '990500-4'})).toBeVisible()
    expect(revision.getByText(revisions[0].hash)).toBeVisible()

    // cross-version comparison from Original to latest
    await choose(revision, 'From', /^Original/)
    expect(marks(canvasElement, 'del')).toContain('First')
    expect(marks(canvasElement, 'ins')).toContain('airdrop')
    expect(revision.getByRole('link', {name: '960020-2'})).toBeVisible()
    expect(revision.getByRole('link', {name: '990500-4'})).toBeVisible()
    expect(revision.queryByRole('link', {name: '990100-2'})).toBeNull()

    // close button dismisses the dialog, then reopen the default diff for inspection
    await userEvent.click(revision.getByRole('button', {name: 'Close'}))
    await waitFor(() => expect(within(document.body).queryByRole('dialog', {name: 'Proposal Revision'})).toBeNull())
    const reopened = await openRevision(canvasElement, /most recent/)
    expect(reopened.getByText(revisions[0].hash)).toBeVisible()
    expect([...canvasElement.ownerDocument.querySelectorAll('[role=dialog] ins')].map(e => e.textContent)).toEqual(['2'])
    expect([...canvasElement.ownerDocument.querySelectorAll('[role=dialog] del')].map(e => e.textContent)).toEqual(['1'])
})

const titleOnlyRevisions = [
    metadataAction(990_500, 4, 'MetadataSet', {title: 'Treasury pilot v2', description: 'Added milestone schedule.'}),
    metadataAction(980_100, 2, 'MetadataSet', {title: 'Treasury pilot v1'}),
    metadataAction(960_020, 2, 'MetadataSet', {title: 'Treasury pilot'}),
]

export const TitleOnlyRevision = withPlay(
    story({...curated(6), title: titleOnlyRevisions[0].title, description: titleOnlyRevisions[0].description}, 'call', {}, titleOnlyRevisions),
    async ({canvasElement}) => {
        const history = await openHistory(canvasElement)
        await userEvent.click(history.getAllByRole('button')[1])
        const dialogEl = await within(document.body).findByRole('dialog', {name: 'Proposal Revision'})
        const revision = await shown(dialogEl)
        expect(dialogEl.querySelectorAll(':scope > p')).toHaveLength(2)
        expect([...dialogEl.querySelectorAll('ins')].map(e => e.textContent)).toEqual(['v1'])
        expect(dialogEl.querySelectorAll('del')).toHaveLength(0)

        let list = await openSelect(revision, 'To')
        await pickOption(list.getAllByRole('option')[0])
        expect(dialogEl.querySelectorAll(':scope > p')).toHaveLength(3)
        expect(marks(canvasElement, 'ins')).toContain('Added milestone schedule.')
        expect(marks(canvasElement, 'del')).toBe('')

        list = await openSelect(revision, 'From')
        await pickOption(list.getByRole('option', {name: /^None$/}))
        list = await openSelect(revision, 'To')
        await pickOption(list.getAllByRole('option')[1])
        list = await openSelect(revision, 'From')
        await pickOption(list.getAllByRole('option')[1])
        expect(dialogEl.querySelectorAll(':scope > p')).toHaveLength(3)
        expect(marks(canvasElement, 'del')).toContain('Added milestone schedule.')

        list = await openSelect(revision, 'From')
        await pickOption(list.getByRole('option', {name: /^None$/}))
        list = await openSelect(revision, 'To')
        await pickOption(list.getAllByRole('option')[0])
        list = await openSelect(revision, 'From')
        await pickOption(list.getAllByRole('option')[1])
        expect(marks(canvasElement, 'ins')).toContain('Added milestone schedule.')
    }
)

export const EditedOnce = withPlay(story(latest, 'call', {}, revisions.slice(0, 2)), async ({canvasElement}) => {
    expect((await openHistory(canvasElement)).getByText('Edited 1 time')).toBeVisible()
})

export const NotEdited = withPlay(story(latest, 'call', {}, revisions.slice(0, 1)), async ({canvasElement}) => {
    await within(canvasElement).findByText(latest.title)
    expect(within(canvasElement).queryByRole('button', {name: 'Edited'})).toBeNull()
})

export const ClearedAfterEdits = withPlay(
    story({...curated(6), title: null, description: null}, 'call', {}, [metadataAction(995_000, 3, 'MetadataCleared', {hash: revisions[0].hash}), ...revisions]),
    async ({canvasElement}) => {
        await within(canvasElement).findByText('No description provided.')
        expect(within(canvasElement).queryByRole('button', {name: 'Edited'})).toBeNull()
    }
)

export const UnreadableLatestAfterEdits = withPlay(
    story({...curated(6), title: null, description: null}, 'call', {}, [metadataAction(995_000, 3, 'MetadataSet', {hash: '0x' + 'de'.repeat(32)}), ...revisions]),
    async ({canvasElement}) => {
        const overview = overviewOf(canvasElement, '[Medium Spender] Referendum #6')
        await expect(overview.getByText('No description provided.')).toBeVisible()
        await expect(overview.queryByRole('button', {name: 'Edited'})).toBeNull()
    }
)
