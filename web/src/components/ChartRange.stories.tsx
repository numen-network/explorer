import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {DbHead} from '@/lib/chain'
import {Card} from '@/components/ui/card'
import {cardsFit} from '../../.storybook/fit'
import ChartRange, {chartWindow} from './ChartRange'

const meta = {
    title: 'Components/ChartRange',
    component: ChartRange,
} satisfies Meta<typeof ChartRange>

export default meta
type Story = StoryObj<typeof meta>

const HEAD: DbHead = {height: 1_000_000, timestamp: '2026-10-15T12:00:00.000Z', specVersion: 10200}
const GENESIS: DbHead = {height: 0, timestamp: null, specVersion: 10000}

const hrefFor = (base: string, keep?: string) => (range: string | null) => {
    const q = new URLSearchParams(keep)
    if (range) q.set('r', range)
    const s = q.toString()
    return s ? `${base}?${s}` : base
}

export const PresetAndCustom: Story = {
    args: {
        win: chartWindow({}, HEAD),
        head: HEAD,
        action: '/charts/transfers',
        href: hrefFor('/charts/transfers'),
    },
    render: () => (
        <div className="space-y-4">
            <Card size="flush" className="p-4" data-case="preset">
                <ChartRange
                    win={chartWindow({}, HEAD)}
                    head={HEAD}
                    action="/address/0x1111"
                    keep={{tab: 'analysis', chart: 'calling'}}
                    href={hrefFor('/address/0x1111', 'tab=analysis')}
                    extra={<span data-testid="extra-slot" className="text-xs text-muted-foreground">By Day</span>}
                />
            </Card>
            <Card size="flush" className="p-4" data-case="custom">
                <ChartRange
                    win={chartWindow({after: '2026-09-01', before: '2026-09-30'}, HEAD)}
                    head={HEAD}
                    action="/charts/transfers"
                    href={hrefFor('/charts/transfers')}
                />
            </Card>
        </div>
    ),
    play: async ctx => {
        await cardsFit(ctx)
        const preset = ctx.canvasElement.querySelector<HTMLElement>('[data-case="preset"]')!
        const presetBox = within(preset)
        expect(presetBox.getByRole('button', {name: 'Any date'})).toHaveAttribute('data-active', 'false')
        expect(presetBox.getByRole('button', {name: 'Apply'})).toBeVisible()
        expect([...preset.querySelectorAll<HTMLInputElement>('input[type=hidden]')].map(i => [i.name, i.value])).toEqual([
            ['tab', 'analysis'],
            ['chart', 'calling'],
            ['after', ''],
            ['before', ''],
        ])
        expect(presetBox.getByTestId('extra-slot')).toHaveTextContent('By Day')
        const presetNav = presetBox.getByRole('navigation', {name: 'Range'})
        expect(within(presetNav).getByRole('link', {name: '365D', current: 'page'})).toHaveAttribute('href', '/address/0x1111?tab=analysis')
        expect(within(presetNav).getByRole('link', {name: '30D'})).toHaveAttribute('href', '/address/0x1111?tab=analysis&r=30')

        const custom = ctx.canvasElement.querySelector<HTMLElement>('[data-case="custom"]')!
        const customBox = within(custom)
        expect(customBox.getByRole('button', {name: '2026-09-01 to 2026-09-30'})).toHaveAttribute('data-active', 'true')
        expect(customBox.getByRole('button', {name: 'Apply'})).toBeVisible()
        expect(within(customBox.getByRole('navigation', {name: 'Range'})).queryAllByRole('link', {current: 'page'})).toEqual([])
    },
}

// a genesis-only chain has no timestamp yet, so the date range form and its Apply button are omitted
export const GenesisOnlyOmitsForm: Story = {
    args: {
        win: chartWindow({}, GENESIS),
        head: GENESIS,
        action: '/charts/transfers',
        href: hrefFor('/charts/transfers'),
    },
    render: args => (
        <Card size="flush" className="p-4">
            <ChartRange {...args} />
        </Card>
    ),
    play: async ctx => {
        await cardsFit(ctx)
        expect(ctx.canvasElement.querySelector('form')).toBeNull()
        expect(ctx.canvas.queryByRole('button', {name: 'Any date'})).toBeNull()
        expect(ctx.canvas.queryByRole('button', {name: 'Apply'})).toBeNull()
        const nav = ctx.canvas.getByRole('navigation', {name: 'Range'})
        expect(within(nav).getAllByRole('link').map(l => l.textContent)).toEqual(['30D', '90D', '365D', 'ALL'])
        expect(within(nav).getByRole('link', {name: '365D', current: 'page'})).toBeVisible()
    },
}
