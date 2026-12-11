import {expect, within} from 'storybook/test'
import {castFromSnapshots} from '../../../../../mock/fixtures/governance.js'
import {expectDotsBetweenFacts, expectFits, expectNoHangingDots, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {Play, approvedHeld, approvedRefunded, curated, killedSlashed, story, withPlay} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Metadata', ...pageMeta(ReferendumPage)}

type Canvas = Parameters<NonNullable<Play>>[0]['canvas']

// each depositor shares the first line of its row when the value fits side by side
const depositorsInline: Play = async ({canvas}) => {
    if (!matchMedia('(width >= 40rem)').matches) return
    for (const label of ['Submission deposit', 'Decision deposit']) {
        const value = (await canvas.findByText(label)).nextElementSibling as HTMLElement
        expect(within(value).getAllByRole('link')[0].getBoundingClientRect().top).toBeCloseTo(value.getBoundingClientRect().top, 0)
    }
}

const depositValue = async (canvas: Canvas, label: string) => (await canvas.findByText(label)).nextElementSibling as HTMLElement
const rowValue = async (canvas: Canvas, label: string) => ((await canvas.findByText(label)).nextElementSibling as HTMLElement).textContent

// every row holds a value, and no deposit row ends a line on its middle dot
export const EveryField = withPlay(story(approvedHeld, 'metadata', castFromSnapshots(approvedHeld)), async context => {
    await depositorsInline!(context)
    const rows = tabPanel(context.canvasElement, 'Referendum').querySelector('[data-slot=card]')!
    expect([...rows.children].filter(row => row.lastElementChild!.textContent === '—').map(row => row.firstElementChild!.textContent)).toEqual([])
    expectDotsBetweenFacts(rows)
    expectNoHangingDots(rows)
    expectFits(rows)
})

export const EmptyFields = withPlay(
    story({...curated(7), id: '16', index: 16, origin: null, proposalHash: null, submitter: null, deposits: []}, 'metadata'),
    async ({canvas, canvasElement}) => {
        for (const label of ['Origin', 'Proposal hash', 'Deciding since', 'Confirming since', 'Ended at', 'Submission deposit', 'Decision deposit']) {
            await expect(await rowValue(canvas, label)).toBe('—')
        }
        const card = tabPanel(canvasElement, 'Referendum').querySelector<HTMLElement>('[data-slot=card]')!
        await expect(within(card).queryByRole('button')).toBeNull()
    }
)

// ended with both deposits back with their depositors and scheduled After enactment
export const EndedDepositsRefunded = withPlay(story(approvedRefunded, 'metadata', castFromSnapshots(approvedRefunded)), async context => {
    await depositorsInline!(context)
    for (const label of ['Submission deposit', 'Decision deposit']) {
        const value = await depositValue(context.canvas, label)
        await expect(value).toHaveTextContent(/NUMN·.*·Refunded·#588,640$/)
        await expect(within(value).getByRole('link', {name: '#588,640'})).toBeInTheDocument()
    }
    await expect(await rowValue(context.canvas, 'Enact')).toBe('After: 8,640 · #597,280')
    const rows = tabPanel(context.canvasElement, 'Referendum').querySelector('[data-slot=card]')!
    expectDotsBetweenFacts(rows)
    expectNoHangingDots(rows)
    expectFits(rows)
})

// a kill slashes both deposits, each row names the slash and its block
export const EndedDepositsSlashed = withPlay(story(killedSlashed, 'metadata'), async ({canvas}) => {
    for (const label of ['Submission deposit', 'Decision deposit']) {
        const value = await depositValue(canvas, label)
        await expect(value).toHaveTextContent(/NUMN·.*·Slashed·#790,000$/)
        expect(within(value).getByText('Slashed')).toHaveClass('text-destructive')
    }
})

// no decision deposit was ever placed
export const DepositNeverPlaced = withPlay(story({...curated(5), deposits: (curated(5).deposits as object[]).slice(0, 1)}, 'metadata'), async ({canvas}) =>
    expect(await depositValue(canvas, 'Decision deposit')).toHaveTextContent(/^—$/)
)

// a deposit whose depositor account is null renders only its amount with no middle dot or account link
export const DepositWithoutWho = withPlay(
    story({...curated(5), deposits: [{...(curated(5).deposits[0] as object), who: null}, ...(curated(5).deposits as object[]).slice(1)]}, 'metadata'),
    async ({canvas}) => {
        const value = await depositValue(canvas, 'Submission deposit')
        expect(value.querySelector('[data-slot=dot-row]')!.children).toHaveLength(1)
        await expect(within(value).getByText('5 NUMN')).toBeVisible()
        expectDotsBetweenFacts(value)
        await expect(within(value).queryAllByRole('link')).toEqual([])
    }
)

// still deciding, so only the requested moment is known
export const EnactRequested = withPlay(story(curated(5), 'metadata'), async ({canvas}) => expect(await rowValue(canvas, 'Enact')).toBe('After: 8,640'))

// deciding with an unscheduled At enactment and a 1-level system origin
export const EnactAtRequested = withPlay(
    story({...curated(5), origin: {__kind: 'Root'}, enactment: {__kind: 'At', value: 1_050_000}, enactsAt: null}, 'metadata'),
    async ({canvas}) => {
        await expect(await rowValue(canvas, 'Enact')).toBe('At: 1,050,000')
        await expect(await rowValue(canvas, 'Origin')).toBe('Root')
    }
)

// approved, a requested block later than the track's minimum stands as asked
export const EnactAtScheduled = withPlay(
    story({...approvedRefunded, enactment: {__kind: 'At', value: 620_000}, enactsAt: 620_000}, 'metadata', castFromSnapshots(approvedRefunded)),
    async ({canvas}) => expect(await rowValue(canvas, 'Enact')).toBe('At: 620,000 · #620,000')
)
