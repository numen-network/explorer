import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within, waitFor} from 'storybook/test'
import {Tabs, TabsContent} from '@/components/ui/tabs'
import {all, expectFits, expectNamedNavs, linksByKeyboard, linkStrip} from '../../.storybook/fit'
import ScrollStrip from './ScrollStrip'
import SegmentedControl, {type SegmentLink} from './SegmentedControl'

const meta = {title: 'Components/SegmentedControl'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const links = (labels: string[], active: number): SegmentLink[] => labels.map((label, i) => ({label, href: `?r=${label.toLowerCase()}`, active: i === active}))

const RANGES = ['30D', '90D', '365D', 'ALL']

const VIEWS: [string, string][] = [
    ['table', 'Table'],
    ['json', 'JSON'],
]

// the picked option stands apart from the strip and from the unpicked ones
const expectTinted = (root: Element, picked: string, rest: string) => {
    const on = root.querySelector<HTMLElement>(picked)!
    expect(getComputedStyle(on).backgroundColor).not.toBe(getComputedStyle(on.parentElement!).backgroundColor)
    expect(getComputedStyle(on).color).not.toBe(getComputedStyle(root.querySelector(rest)!).color)
    expect(getComputedStyle(on).fontWeight).toBe('500')
}

export const Links: Story = {
    render: () => (
        <div className="space-y-3">
            <SegmentedControl aria-label="Range" options={links(RANGES, 2)} />
            <SegmentedControl aria-label="Custom range" options={links(RANGES, -1)} />
            <SegmentedControl aria-label="Compact range" options={links(RANGES, 1)} size="sm" />
        </div>
    ),
    play: all(
        linkStrip('Range', '365D'),
        linkStrip('Custom range'),
        linkStrip('Compact range', '90D'),
        linksByKeyboard,
        async ({canvas, canvasElement}) => {
            expectNamedNavs(canvasElement)
            const range = canvas.getByRole('navigation', {name: 'Range'})
            const custom = canvas.getByRole('navigation', {name: 'Custom range'})
            const compact = canvas.getByRole('navigation', {name: 'Compact range'})
            expectFits(range, custom, compact)
            expect(range.getBoundingClientRect().height).toBe(32)
            expect(custom.getBoundingClientRect().height).toBe(32)
            expect(compact.getBoundingClientRect().height).toBe(24)
            expectTinted(range, '[aria-current=page]', 'a:not([aria-current])')
            expectTinted(compact, '[aria-current=page]', 'a:not([aria-current])')
        }
    ),
}

const Views = ({size, prefix = ''}: {size?: 'sm'; prefix?: string}) => (
    <Tabs defaultValue="table">
        <SegmentedControl options={VIEWS} size={size} />
        <TabsContent value="table">{prefix ? `${prefix} table view` : 'table view'}</TabsContent>
        <TabsContent value="json">{prefix ? `${prefix} json view` : 'json view'}</TabsContent>
    </Tabs>
)

// switches panels already on the page, the picked tab showing its panel
export const Panels: Story = {
    render: () => (
        <div className="space-y-4">
            <Views prefix="default" />
            <Views size="sm" prefix="small" />
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const [regular, small] = canvas.getAllByRole('tablist')
        expectFits(regular, small)
        expect(regular.getBoundingClientRect().height).toBe(32)
        expect(small.getBoundingClientRect().height).toBe(24)

        const regularTable = within(regular).getByRole('tab', {name: 'Table'})
        const regularJson = within(regular).getByRole('tab', {name: 'JSON'})
        await expect(regularTable).toHaveAttribute('aria-selected', 'true')
        await expect(canvas.getByText('default table view')).toBeVisible()
        await userEvent.click(regularJson)
        await expect(canvas.getByText('default json view')).toBeVisible()
        await waitFor(() => expect(canvas.queryByText('default table view')).toBeNull())

        // activateOnFocus switches panels on arrow key focus without Enter or Space
        await userEvent.keyboard('{ArrowLeft}')
        await expect(regularTable).toHaveAttribute('aria-selected', 'true')
        await expect(canvas.getByText('default table view')).toBeVisible()
        await waitFor(() => expect(canvas.queryByText('default json view')).toBeNull())
        await userEvent.keyboard('{ArrowRight}')
        await expect(regularJson).toHaveAttribute('aria-selected', 'true')
        await expect(canvas.getByText('default json view')).toBeVisible()
        await waitFor(() => expect(canvas.queryByText('default table view')).toBeNull())
        await userEvent.keyboard('{ArrowLeft}')
        await expect(regularTable).toHaveAttribute('aria-selected', 'true')

        const smallTable = within(small).getByRole('tab', {name: 'Table'})
        const smallJson = within(small).getByRole('tab', {name: 'JSON'})
        await expect(smallTable).toHaveAttribute('aria-selected', 'true')
        await expect(canvas.getByText('small table view')).toBeVisible()
        await userEvent.click(smallJson)
        await expect(canvas.getByText('small json view')).toBeVisible()
        await waitFor(() => expect(canvas.queryByText('small table view')).toBeNull())
    },
}

// tailwind spells no shadow as a stack of transparent layers, the browser default as none
const visibleShadow = (el: Element) =>
    getComputedStyle(el)
        .boxShadow.split(/,(?![^(]*\))/)
        .map(layer => layer.trim())
        .filter(layer => layer !== 'none' && !layer.startsWith('rgba(0, 0, 0, 0)'))

const labelTop = (el: Element) => {
    const text = document.createRange()
    text.selectNodeContents(el)
    return text.getBoundingClientRect().top - el.getBoundingClientRect().top
}

// links and tabs read as one control, the picked option painted the same in both
export const OneLook: Story = {
    render: () => (
        <div className="space-y-4">
            <div data-size="default" className="space-y-3">
                <SegmentedControl aria-label="Range" options={links(RANGES, 2)} />
                <Views prefix="default" />
            </div>
            <div data-size="sm" className="space-y-3">
                <SegmentedControl aria-label="Compact range" options={links(RANGES, 2)} size="sm" />
                <Views size="sm" prefix="small" />
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [size, navName, expectedHeight] of [
            ['default', 'Range', 32],
            ['sm', 'Compact range', 24],
        ] as const) {
            const pair = canvasElement.querySelector<HTMLElement>(`[data-size=${size}]`)!
            expectTinted(pair, '[role=tab][aria-selected=true]', '[role=tab][aria-selected=false]')
            const nav = within(pair).getByRole('navigation', {name: navName})
            const tablist = within(pair).getByRole('tablist')
            expect(nav.getBoundingClientRect().height).toBe(expectedHeight)
            expect(tablist.getBoundingClientRect().height).toBe(expectedHeight)
            const link = within(nav).getByRole('link', {current: 'page'})
            const tab = within(tablist).getByRole('tab', {selected: true})
            for (const prop of ['backgroundColor', 'color', 'fontWeight', 'borderTopLeftRadius'] as const) {
                expect(getComputedStyle(tab)[prop]).toBe(getComputedStyle(link)[prop])
            }
            expect(visibleShadow(tab)).toEqual(visibleShadow(link))
            expect(tab.getBoundingClientRect().height).toBe(link.getBoundingClientRect().height)
            expect(labelTop(tab)).toBeCloseTo(labelTop(link), 1)
        }
    },
}

const CHARTS = ['Balance', 'Activity', 'Fees']

const geometry = (strip: Element) => [strip, ...strip.children].map(el => {
    const r = el.getBoundingClientRect()
    return [r.left - strip.getBoundingClientRect().left, r.width]
})

// picking another option shifts and resizes nothing
export const SteadyWidth: Story = {
    render: () => (
        <div className="space-y-3">
            {CHARTS.map((label, i) => (
                <SegmentedControl key={label} aria-label={label} options={links(CHARTS, i)} />
            ))}
            <Tabs defaultValue="balance">
                <SegmentedControl options={CHARTS.map((label): [string, string] => [label.toLowerCase(), label])} />
            </Tabs>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        await document.fonts.ready
        const [first, ...rest] = canvas.getAllByRole('navigation').map(geometry)
        for (const g of rest) await expect(g).toEqual(first)
        for (const label of CHARTS) {
            await userEvent.click(canvas.getByRole('tab', {name: label}))
            await expect(geometry(canvas.getByRole('tablist'))).toEqual(first)
        }
    },
}

const WIDE_OPTIONS = ['Daily', 'Weekly', 'Monthly', 'Quarterly']

export const NarrowWrap: Story = {
    render: () => (
        <div className="max-w-56 space-y-4">
            <div data-case="links">
                <SegmentedControl aria-label="Granularity" options={links(WIDE_OPTIONS, 0)} />
            </div>
            <div data-case="tabs">
                <Tabs defaultValue="daily">
                    <SegmentedControl options={WIDE_OPTIONS.map((label): [string, string] => [label.toLowerCase(), label])} />
                </Tabs>
            </div>
            <div data-case="scroll">
                <ScrollStrip look="bar" className="max-w-full">
                    <SegmentedControl aria-label="Scrollable" options={links(WIDE_OPTIONS, 0)} />
                </ScrollStrip>
            </div>
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        const linksBox = canvasElement.querySelector<HTMLElement>('[data-case=links]')!
        const tabsBox = canvasElement.querySelector<HTMLElement>('[data-case=tabs]')!
        const nav = canvas.getByRole('navigation', {name: 'Granularity'})
        const tablist = canvas.getByRole('tablist')
        expectFits(linksBox, nav, tabsBox, tablist)
        expect(nav.getBoundingClientRect().height).toBeGreaterThan(32)
        expect(tablist.getBoundingClientRect().height).toBeGreaterThan(32)

        const scrollBox = canvasElement.querySelector<HTMLElement>('[data-case=scroll]')!
        const scrollNav = within(scrollBox).getByRole('navigation', {name: 'Scrollable'})
        expectFits(scrollBox)
        expect(scrollNav.getBoundingClientRect().height).toBe(32)
        await within(scrollBox).findByRole('button', {name: 'Scroll right'})
    },
}
