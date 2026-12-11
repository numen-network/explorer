import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, within} from 'storybook/test'
import {GENESIS_HASH, HEAD, numn, PEOPLE} from '../../../../../mock/fixtures.js'
import {standard} from '../../../../../mock/fixtures/governance.js'
import {CONFIG} from '@/lib/config'
import {WALLET_URL} from '@/lib/wallet'
import {DISCUSSIONS_URL, discussions} from '../../../../.storybook/discussions'
import {all, cardsFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {card, cast, curated, curatedCase, deciding, story, withPlay} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Tally', ...pageMeta(ReferendumPage)}

const tallyCardEl = (root: HTMLElement) => within(root).getByText('Tally').closest<HTMLElement>('[data-slot=card]')!
const slotValues = (root: HTMLElement) => [...tallyCardEl(root).querySelectorAll<HTMLElement>('div.text-dim')].map(el => [el.textContent, el.previousElementSibling!.textContent])
const targets = (root: HTMLElement) => ['Aye', 'Nay', 'Support'].map(label => card(root, 'Tally').getAllByText(label, {exact: false}).at(-1)!.closest('div')!.querySelector('.order-1')?.textContent ?? null)

export const ExactAyeTally = withPlay(curatedCase(6), all(cardsFit, async ({canvasElement}) => {
    await expect(card(canvasElement, 'Tally').getByText('5.1M NUMN').textContent).toBe('5.1M NUMN')
}))

export const SliverPercentages = withPlay(
    cast(
        deciding(23, 'Sliver nay and support shares'),
        [
            {...standard(PEOPLE[0], true, 'Locked6x', numn(100)), block: 952_000},
            {...standard(PEOPLE[1], false, 'None', '10'), block: 953_000},
        ],
        'call'
    ),
    all(cardsFit, async ({canvasElement}) => {
        expect(slotValues(canvasElement)).toEqual([
            ['Aye', '99.99%'],
            ['Threshold', '89.96%'],
            ['Nay', '<0.01%'],
            ['Support', '<0.01%'],
            ['Threshold', '3.87%'],
        ])
    })
)

export const NoVotes = withPlay(
    story({...deciding(26, 'Deciding with no votes yet'), decidingSince: HEAD, ayes: '0', nays: '0', support: '0', snapshots: []}, 'call'),
    all(cardsFit, async ({canvasElement}) => {
        const [splitGauge] = tallyCardEl(canvasElement).querySelectorAll<HTMLElement>('.rounded-full')
        expect(splitGauge.querySelector('.bg-border')).not.toBeNull()
        expect(splitGauge.querySelector('.bg-good')).toBeNull()
        expect(slotValues(canvasElement)).toEqual([
            ['Aye', '—'],
            ['Threshold', '100.00%'],
            ['Nay', '—'],
            ['Support', '0.00%'],
            ['Threshold', '50.00%'],
        ])
        expect(targets(canvasElement)).toEqual(['Need >0', 'Need >0', 'Need >26.25M'])
    })
)

export const AllAye = withPlay(
    cast(deciding(24, 'Every vote aye'), [{...standard(PEOPLE[0], true, 'Locked1x', numn(1_000_000)), block: 952_000}], 'call'),
    all(cardsFit, async ({canvasElement}) => {
        const [splitGauge] = tallyCardEl(canvasElement).querySelectorAll<HTMLElement>('.rounded-full')
        expect(splitGauge.querySelector<HTMLElement>('.bg-good')!.style.width).toBe('100%')
        expect(splitGauge.querySelector('.bg-card')).toBeNull()
        expect(slotValues(canvasElement)).toEqual([
            ['Aye', '100.00%'],
            ['Threshold', '89.96%'],
            ['Nay', '0.00%'],
            ['Support', '1.90%'],
            ['Threshold', '3.87%'],
        ])
        expect(targets(canvasElement)).toEqual(['Need >0', 'Need >111.56K', 'Need >2.03M'])
    })
)

export const AllNay = withPlay(
    cast(deciding(25, 'Every vote nay'), [{...standard(PEOPLE[1], false, 'Locked1x', numn(1_000_000)), block: 952_000}], 'call'),
    all(cardsFit, async ({canvasElement}) => {
        const [splitGauge] = tallyCardEl(canvasElement).querySelectorAll<HTMLElement>('.rounded-full')
        expect(splitGauge.querySelector<HTMLElement>('.bg-good')!.style.width).toBe('0%')
        expect(splitGauge.querySelector('.bg-card')).toBeNull()
        expect(slotValues(canvasElement)).toEqual([
            ['Aye', '0.00%'],
            ['Threshold', '89.96%'],
            ['Nay', '100.00%'],
            ['Support', '0.00%'],
            ['Threshold', '3.87%'],
        ])
        expect(targets(canvasElement)).toEqual(['Need >8.96M', 'Need >0', 'Need >2.03M'])
    })
)

export const BeforeDeciding = withPlay(story(curated(8), 'call'), all(cardsFit, async ({canvasElement}) => {
    const page = within(canvasElement)
    await expect(page.getByRole('link', {name: 'Vote'})).toHaveAttribute('href', `${WALLET_URL}/?vote=8&genesis=${GENESIS_HASH}`)
    await expect(page.getByRole('link', {name: 'Discuss'})).toHaveAttribute('href', CONFIG.socials.discord)
    expect(slotValues(canvasElement)).toEqual([
        ['Aye', '87.50%'],
        ['Threshold', '—'],
        ['Nay', '12.50%'],
        ['Support', '3.23%'],
        ['Threshold', '—'],
    ])
    expect(tallyCardEl(canvasElement).querySelectorAll('.w-px.bg-foreground')).toHaveLength(0)
    expect(card(canvasElement, 'Tally').queryByText(/^Need /)).toBeNull()
}))

export const VoteAndDiscuss = withPlay(curatedCase(5), all(cardsFit, async ({canvasElement}) => {
    const page = within(canvasElement)
    await expect(page.getByRole('link', {name: 'Vote'})).toHaveAttribute('href', `${WALLET_URL}/?vote=5&genesis=${GENESIS_HASH}`)
    await expect(page.getByRole('link', {name: 'Discuss'})).toHaveAttribute('href', CONFIG.socials.discord)
}))

export const DiscussOnly = withPlay(curatedCase(0), all(cardsFit, async ({canvasElement}) => {
    const page = within(canvasElement)
    await expect(page.queryByRole('link', {name: 'Vote'})).toBeNull()
    await expect(page.getByRole('link', {name: 'Discuss'})).toHaveAttribute('href', CONFIG.socials.discord)
}))

const withThreads = (s: StoryObj, links: Record<string, string>): StoryObj => ({
    ...s,
    parameters: {...s.parameters, msw: [discussions(links), ...(s.parameters?.msw ?? [])]},
})

export const DiscussThread = withPlay(withThreads(curatedCase(5), {5: 'https://discord.com/channels/999/555'}), async ({canvasElement}) => {
    await expect(within(canvasElement).getByRole('link', {name: 'Discuss'})).toHaveAttribute('href', 'https://discord.com/channels/999/555')
})

export const ForeignThreadLink = withPlay(withThreads(curatedCase(5), {5: 'https://evil.test/thread'}), async ({canvasElement}) => {
    await expect(within(canvasElement).getByRole('link', {name: 'Discuss'})).toHaveAttribute('href', CONFIG.socials.discord)
})

const withDiscussionError = (s: StoryObj): StoryObj => ({
    ...s,
    parameters: {
        ...s.parameters,
        msw: [http.get(`${DISCUSSIONS_URL}/discussions/:index`, () => new HttpResponse(null, {status: 500})), ...(s.parameters?.msw ?? [])],
    },
})

export const DiscussionsErrorFallback = withPlay(withDiscussionError(curatedCase(5)), async ({canvasElement}) => {
    await expect(within(canvasElement).getByRole('link', {name: 'Discuss'})).toHaveAttribute('href', CONFIG.socials.discord)
})

export const TargetsDeciding = withPlay(story(curated(5), 'call'), all(cardsFit, async ({canvasElement}) => {
    await expect(targets(canvasElement)).toEqual(['Need >17.03M', 'Need >312.36K', 'Need >2.03M'])
}))

export const TargetsConfirming = withPlay(story(curated(6), 'call'), all(cardsFit, async ({canvasElement}) => {
    await expect(targets(canvasElement)).toEqual(['Need >3.16M', 'Need >967.03K', 'Need >1.88M'])
}))

export const TargetsAyesOutOfReach = withPlay(story({...curated(5), decidingSince: HEAD}, 'call'), all(cardsFit, async ({canvasElement}) => {
    await expect(targets(canvasElement)[0]).toBeNull()
}))

export const TargetsEnded = withPlay(story(curated(0), 'call'), all(cardsFit, async ({canvasElement}) => {
    await expect(card(canvasElement, 'Tally').queryByText(/^Need /)).toBeNull()
}))

export const SupportAtLastTally = withPlay(story({...curated(0), support: numn(250_000), totalIssuance: numn(1_100_000), inactiveIssuance: numn(100_000)}, 'call'), all(cardsFit, async ({canvasElement}) => {
    const tally = card(canvasElement, 'Tally')
    await expect(tally.getByText('25.00%')).toBeInTheDocument()
    await expect(tally.getByText('Active issuance').nextElementSibling).toHaveTextContent(/^1M NUMN$/)
}))

export const AyeNayLinkToVotes = withPlay(curatedCase(5), all(cardsFit, async ({canvasElement}) => {
    const tally = card(canvasElement, 'Tally')
    await expect(tally.getByRole('link', {name: /^Aye \(/})).toHaveAttribute('href', '/referendum/5?tab=votes&group=aye')
    await expect(tally.getByRole('link', {name: /^Nay \(/})).toHaveAttribute('href', '/referendum/5?tab=votes&group=nay')
}))

// u128 max tally and active issuance fit the card on a 320px phone without clipping
const MAX_U128 = '340282366920938463463374607431768211455'
export const ExtremeAmounts = withPlay(
    story(
        {
            ...deciding(27, 'Extreme u128 max tally amounts'),
            ayes: MAX_U128,
            nays: numn(100_000_000),
            support: MAX_U128,
            totalIssuance: MAX_U128,
            inactiveIssuance: '0',
        },
        'call'
    ),
    all(cardsFit, async ({canvasElement}) => {
        const tally = card(canvasElement, 'Tally')
        await expect(tally.getByText('Active issuance').nextElementSibling).toHaveTextContent(/340\.28E NUMN$/)
    })
)

// when totalIssuance equals inactiveIssuance, active issuance is 0 and support percent renders —
export const ZeroActiveIssuance = withPlay(
    story(
        {
            ...deciding(28, 'Zero active issuance guard'),
            ayes: numn(100_000),
            nays: numn(50_000),
            support: numn(100_000),
            totalIssuance: numn(1_000_000),
            inactiveIssuance: numn(1_000_000),
        },
        'call'
    ),
    all(cardsFit, async ({canvasElement}) => {
        const slots = slotValues(canvasElement)
        expect(slots[3]).toEqual(['Support', '—'])
        await expect(card(canvasElement, 'Tally').getByText('Active issuance').nextElementSibling).toHaveTextContent(/^0 NUMN$/)
    })
)
