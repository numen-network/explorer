import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {getRouter} from '@storybook/nextjs-vite/navigation.mock'
import * as echarts from 'echarts'
import {expect, waitFor, within} from 'storybook/test'
import {GREEN, RED} from '@/lib/chartColors'
import type {GridCell, GridVote} from '@/lib/voteGrid'
import {recordTip} from '@/app/account/[id]/page.stories.helpers'
import {VoteGrid} from './charts'
import {Card} from './ui/card'

const meta = {title: 'Pages/Account/Governance | Votes'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const VOTES: GridVote[] = ['aye', 'aye', 'nay', null, 'aye', 'abstain', 'aye', 'nay', null, 'split']

const cells = (count: number): GridCell[] =>
    Array.from({length: count}, (_, index) => ({index, title: index % 3 ? `Referendum ${index} title` : null, vote: VOTES[index % VOTES.length], delegated: false, facts: [{label: null, rows: [['Track', 'Root']]}]}))

const grid = (count: number, rows = cells(count)): Story => ({
    render: () => (
        <Card className="gap-3 px-5 py-4">
            <VoteGrid cells={rows} />
        </Card>
    ),
})

const instanceIn = async (root: Element) => {
    let chart: echarts.ECharts | undefined
    await waitFor(() => {
        chart = echarts.getInstanceByDom(root.querySelector('[_echarts_instance_]') as HTMLElement)
        expect(chart).toBeDefined()
    })
    return chart!
}

// the chart echarts drew, read once its first frame is in
const chartIn = async (root: Element) => (await instanceIn(root)).getOption() as {series: {data: number[][]}[]; dataZoom: {show?: boolean; endValue: number}[]}

// zero cells and an exact 5-cell full column before rollover
export const RecordEmptyAndFullColumn: Story = {
    render: () => (
        <div className="grid gap-4">
            <section aria-label="Empty">
                <Card className="gap-2 px-5 py-4">
                    <h3 className="text-xs text-muted-foreground">Empty (0 cells)</h3>
                    <VoteGrid cells={[]} />
                </Card>
            </section>
            <section aria-label="Full column">
                <Card className="gap-2 px-5 py-4">
                    <h3 className="text-xs text-muted-foreground">Full column (5 cells)</h3>
                    <VoteGrid cells={cells(5)} />
                </Card>
            </section>
        </div>
    ),
    play: async ({canvasElement}) => {
        const empty = await chartIn(within(canvasElement).getByRole('region', {name: 'Empty'}))
        expect(empty.series[0].data).toEqual([])
        expect(empty.dataZoom[1].show).toBe(false)

        const full = await chartIn(within(canvasElement).getByRole('region', {name: 'Full column'}))
        expect(full.series[0].data).toEqual([
            [0, 0],
            [0, 1],
            [0, 2],
            [0, 3],
            [0, 4],
        ])
        expect(full.dataZoom[1].show).toBe(false)
    },
}

// five to a column across all 7 direct, delegated and empty square styles,
// with click navigation to the referendum
export const RecordFiveToAColumn: Story = {
    ...grid(
        14,
        cells(14).map((c, i) => (i === 4 ? {...c, vote: 'aye', delegated: true} : i === 7 ? {...c, vote: 'nay', delegated: true} : c))
    ),
    play: async ({canvasElement}) => {
        const chart = await instanceIn(canvasElement)
        const {series, dataZoom} = chart.getOption() as {series: {data: number[][]}[]; dataZoom: {show?: boolean; endValue: number}[]}
        expect(series[0].data.slice(4, 6)).toEqual([
            [0, 4],
            [1, 0],
        ])
        expect(series[0].data.at(-1)).toEqual([2, 3])
        expect(dataZoom[1].show).toBe(false)

        const rects = await waitFor(() => {
            const list = chart
                .getZr()
                .storage.getDisplayList(true)
                .filter(el => el instanceof echarts.graphic.Rect)
            expect(list.length).toBeGreaterThanOrEqual(14)
            return list
        })
        const white = echarts.color.toHex('#fff')
        const green = echarts.color.toHex(GREEN)
        const red = echarts.color.toHex(RED)
        const delegatedAye = rects.find(r => echarts.color.toHex(String(r.style?.fill ?? '')) === white && echarts.color.toHex(String(r.style?.stroke ?? '')) === green)
        const delegatedNay = rects.find(r => echarts.color.toHex(String(r.style?.fill ?? '')) === white && echarts.color.toHex(String(r.style?.stroke ?? '')) === red)
        expect(delegatedAye).toBeDefined()
        expect(delegatedNay).toBeDefined()

        chart.getZr().trigger('click', {target: delegatedAye})
        expect(getRouter().push).toHaveBeenCalledWith('/referendum/4')
    },
}

// more columns than the card holds scroll, opening on the newest
export const RecordMoreThanFit: Story = {
    ...grid(1500),
    play: async ({canvasElement}) => {
        await waitFor(async () => expect((await chartIn(canvasElement)).dataZoom[1].show).toBe(true))
        expect((await chartIn(canvasElement)).dataZoom[0].endValue).toBe(299.5)
    },
}

// the tooltip opens on the referendum and lists each fact by name, a titled
// block under its title. a delegate's name stays plain text
export const RecordTooltipRows: Story = {
    ...grid(
        3,
        cells(3).map((c, i) => (i === 1 ? {...c, delegated: true, facts: [{label: null, rows: [['Vote', 'Aye'], ['Delegate', 'Orbit <b>Labs</b>']]}, {label: 'Received votes', rows: [['Delegators', '2']]}]} : c))
    ),
    play: async ({canvasElement}) => {
        const tip = await recordTip(canvasElement)
        expect(tip(1)).toEqual({head: '#1 · Referendum 1 title', Vote: 'Aye', Delegate: 'Orbit <b>Labs</b>', 'Received votes': {Delegators: '2'}})
        expect(tip(0)).toEqual({head: '#0', Track: 'Root'})
    },
}
