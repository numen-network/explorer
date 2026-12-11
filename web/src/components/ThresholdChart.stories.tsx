import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect} from 'storybook/test'
import type {Curve} from '@/lib/curves'
import {linear, reciprocal, stepped} from '../../../mock/fixtures/governance.js'
import {all, axesLegible, axisTexts, cardsFit, lastTooltipLines, tooltipsInView} from '../../.storybook/fit'
import {ThresholdChart} from './charts'
import {Card, CardContent, CardHeader, CardTitle} from './ui/card'

const meta = {title: 'Pages/Governance/Tracks'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const LINEAR = linear(5e8, 5e8, 1e9)
const RECIPROCAL = reciprocal('222222224', '333333335', '333333332')
const SUPPORT = reciprocal('5846821', '11734029', '1720990')
const STEPPED = stepped(1e9, 5e8, 1e8, 2e8)

interface Spec {
    name: string
    approval: object
    support: object
    hours: number
}

function Track({name, approval, support, hours}: Spec) {
    return (
        <Card className="gap-0 py-4 [--card-spacing:--spacing(5)]">
            <CardHeader>
                <CardTitle className="text-[13px] leading-normal">{name}</CardTitle>
            </CardHeader>
            <CardContent>
                <ThresholdChart approval={approval as Curve} support={support as Curve} seconds={hours * 3600} />
            </CardContent>
        </Card>
    )
}

const grid = (tracks: Spec[]): Story => ({
    render: () => (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
            {tracks.map(t => (
                <Track key={t.name} {...t} />
            ))}
        </div>
    ),
    play: axesLegible,
})

const seriesYs = (el: HTMLElement) =>
    (echarts.getInstanceByDom(el)!.getOption().series as {data: [number, number][]}[]).map(s => s.data.map(([, y]) => y))
const pick = (ys: number[], indices: number[]) => indices.map(i => ys[i])

export const ChartCurveShapes: Story = {
    ...grid([
        {name: 'Linear decreasing', approval: LINEAR, support: linear(1e9, 0, 5e8), hours: 672},
        {name: 'Reciprocal', approval: RECIPROCAL, support: SUPPORT, hours: 672},
        {name: 'Stepped decreasing', approval: STEPPED, support: stepped(2e8, 1e7, 5e7, 2.5e8), hours: 672},
        {name: 'Never relaxes', approval: linear(1e9, 1e9, 1e9), support: linear(1e9, 0, 0), hours: 672},
        {name: 'Drops to its floor at once', approval: linear(0, 5e8, 1e9), support: reciprocal('1', '1', '0'), hours: 672},
    ]),
    play: all(axesLegible, cardsFit, tooltipsInView, async ({canvasElement}) => {
        const charts = [...canvasElement.querySelectorAll<HTMLElement>('[_echarts_instance_]')]
        expect(charts).toHaveLength(5)
        expect(canvasElement.querySelectorAll('[data-chart-tip]')).toHaveLength(5)

        const [linA, linS] = seriesYs(charts[0])
        expect(pick(linA, [0, 30, 60, 120])).toEqual([100, 75, 50, 50])
        expect(pick(linS, [0, 60, 120])).toEqual([50, 25, 0])

        const [recA, recS] = seriesYs(charts[1])
        expect(recA[0]).toBe(100)
        expect(recA[60]).toBe(60)
        expect(recA[120]).toBeCloseTo(50, 5)
        expect(recS[0]).toBeCloseTo(50, 4)
        expect(recS[60]).toBeCloseTo(1.31465, 4)
        expect(recS[120]).toBeCloseTo(0.75, 5)

        const [stepA, stepS] = seriesYs(charts[2])
        expect(pick(stepA, [0, 23, 24, 48, 60, 120])).toEqual([100, 100, 90, 80, 80, 50])
        expect(pick(stepS, [0, 30, 60, 90, 120])).toEqual([20, 15, 10, 5, 1])

        const [flatA, flatS] = seriesYs(charts[3])
        expect(flatA.every(y => y === 100)).toBe(true)
        expect(flatS.every(y => y === 0)).toBe(true)

        const [dropA, dropS] = seriesYs(charts[4])
        expect(dropA.every(y => y === 50)).toBe(true)
        expect(dropS[0]).toBe(100)
        expect(dropS[1]).toBeLessThan(0.001)
        expect(dropS[120]).toBe(0)
    }),
}

export const ChartPeriodLengths: Story = {
    ...grid([
        {name: 'One hour', approval: LINEAR, support: SUPPORT, hours: 1},
        {name: 'Forty seven hours', approval: LINEAR, support: SUPPORT, hours: 47},
        {name: 'Two days', approval: LINEAR, support: SUPPORT, hours: 48},
        {name: 'Seven days', approval: RECIPROCAL, support: SUPPORT, hours: 168},
        {name: 'One year', approval: RECIPROCAL, support: SUPPORT, hours: 8760},
    ]),
    play: all(
        axesLegible,
        async ({canvasElement}) => {
            const xTicks = axisTexts(canvasElement).map(axes => axes.find(labels => !labels[0].endsWith('%'))!)
            const [oneHour, fortySevenHours, twoDays, sevenDays, oneYear] = xTicks
            for (const ticks of [oneHour, fortySevenHours]) expect(ticks.every(t => /^\d+h$/.test(t))).toBe(true)
            for (const ticks of [twoDays, sevenDays, oneYear]) expect(ticks.every(t => /^\d+d$/.test(t))).toBe(true)
            expect(oneHour).toContain('1h')
            expect(fortySevenHours).toContain('47h')
            expect(twoDays).toContain('2d')
            expect(sevenDays).toContain('7d')
            expect(oneYear).toContain('365d')
        },
        tooltipsInView,
        async ({canvasElement}) => {
            expect(lastTooltipLines(canvasElement).map(([title]) => title)).toEqual(['1h', '1d 23h', '2d', '7d', '1y'])
        }
    ),
}

// periods ending part way through a day or hour place their end label in the
// axis unit while the tooltip names months once a span runs past thirty days
export const ChartFractionalPeriods: Story = {
    ...grid([
        {name: 'A hundred hours', approval: LINEAR, support: SUPPORT, hours: 100},
        {name: 'A thousand hours', approval: RECIPROCAL, support: SUPPORT, hours: 1000},
        {name: 'Ten minutes', approval: LINEAR, support: SUPPORT, hours: 10 / 60},
        {name: 'Ninety minutes', approval: LINEAR, support: SUPPORT, hours: 1.5},
    ]),
    play: all(axesLegible, tooltipsInView, async ({canvasElement}) => {
        const [hundred, thousand, ten, ninety] = axisTexts(canvasElement).map(axes => axes.flat())
        expect(hundred).toContain('4d 4h')
        expect(thousand).toContain('41d 16h')
        expect(ten).toContain('10m')
        expect(ninety).toContain('1h 30m')
        expect(lastTooltipLines(canvasElement).map(([title]) => title)).toEqual(['4d 4h', '1mo 11d', '10m', '1h 30m'])
    }),
}
