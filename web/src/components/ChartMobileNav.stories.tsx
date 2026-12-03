import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import ChartPage from '@/app/charts/[slug]/page'
import {FIRST, dailyMock} from '@/app/charts/[slug]/page.stories.helpers'
import {CHARTS, GROUPS} from '@/lib/charts'
import {expectArrowsOnLabelLine, expectNamedNavs} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import ChartMobileNav from './ChartMobileNav'

const meta = {
    title: 'Pages/Charts/Mobile menu',
    component: ChartMobileNav,
    args: {active: 'blocks'},
} satisfies Meta<typeof ChartMobileNav>
export default meta
type Story = StoryObj<typeof meta>

const scroller = (root: HTMLElement) => root.querySelector<HTMLElement>('.overflow-x-auto')!

function expectActiveGroupInView(nav: HTMLElement) {
    const active = nav.querySelector<HTMLElement>('[data-active="true"]')!
    const box = active.getBoundingClientRect()
    const strip = scroller(nav).getBoundingClientRect()
    const arrows = [...nav.querySelectorAll<HTMLElement>('button[aria-label^="Scroll "]')].map(b => b.getBoundingClientRect())
    expect(box.left).toBeGreaterThanOrEqual(strip.left - 1)
    expect(box.right).toBeLessThanOrEqual(strip.right + 1)
    for (const a of arrows) {
        expect(box.right <= a.left + 1 || box.left >= a.right - 1).toBe(true)
    }
}

function expectMenuInViewport(menu: HTMLElement) {
    const box = menu.getBoundingClientRect()
    expect(box.left).toBeGreaterThanOrEqual(0)
    expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
}

export const FirstGroupActive: Story = {
    play: async ({canvas, userEvent}) => {
        const nav = canvas.getByRole('navigation', {name: 'Chart groups'})
        const all = within(nav).getByRole('link', {name: 'All'})
        expect(all.getAttribute('href')).toBe('/charts')

        for (const group of GROUPS) {
            const trigger = within(nav).getByRole('button', {name: group})
            expect(trigger).toHaveAttribute('data-active', group === 'Network' ? 'true' : 'false')
        }

        const network = within(nav).getByRole('button', {name: 'Network'})
        await userEvent.click(network)
        const menu = await screen.findByRole('menu')
        expectMenuInViewport(menu)

        const expected = CHARTS.filter(c => c.group === 'Network')
        const items = within(menu).getAllByRole('menuitem')
        expect(items.map(el => el.getAttribute('href'))).toEqual(expected.map(c => `/charts/${c.slug}`))
        expect(items.filter(el => el.getAttribute('aria-current') === 'page').map(el => el.textContent)).toEqual(['Blocks Produced'])

        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    },
}

// modal={false} lets tapping a second group close the open menu and open the next in one click
export const SwitchGroupInOneClick: Story = {
    play: async ({canvas, userEvent}) => {
        const nav = canvas.getByRole('navigation', {name: 'Chart groups'})
        await userEvent.click(within(nav).getByRole('button', {name: 'Network'}))
        await screen.findByRole('menuitem', {name: 'Blocks Produced'})

        await userEvent.click(within(nav).getByRole('button', {name: 'Transactions'}))
        await waitFor(() => expect(screen.queryByRole('menuitem', {name: 'Blocks Produced'})).toBeNull())
        const menu = await screen.findByRole('menu')

        const expected = CHARTS.filter(c => c.group === 'Transactions')
        const items = within(menu).getAllByRole('menuitem')
        expect(items.map(el => el.getAttribute('href'))).toEqual(expected.map(c => `/charts/${c.slug}`))
        expect(items.filter(el => el.getAttribute('aria-current') === 'page')).toEqual([])
    },
}

export const SingleChartGroup: Story = {
    args: {active: 'referenda'},
    play: async ({canvas, userEvent}) => {
        const nav = canvas.getByRole('navigation', {name: 'Chart groups'})
        const trigger = within(nav).getByRole('button', {name: 'Governance'})
        expect(trigger).toHaveAttribute('data-active', 'true')
        await userEvent.click(trigger)
        const menu = await screen.findByRole('menu')
        const items = within(menu).getAllByRole('menuitem')
        expect(items.map(el => [el.textContent, el.getAttribute('href'), el.getAttribute('aria-current')])).toEqual([['Total Referenda', '/charts/referenda', 'page']])
    },
}

export const LastGroupRevealedInNarrowStrip: Story = {
    args: {active: 'treasury'},
    render: args => (
        <div className="max-w-80">
            <ChartMobileNav {...args} />
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const nav = canvas.getByRole('navigation', {name: 'Chart groups'})
        await within(nav).findByRole('button', {name: 'Scroll left'})
        expectActiveGroupInView(nav)
        expectArrowsOnLabelLine(canvasElement)

        await userEvent.click(within(nav).getByRole('button', {name: 'Supply'}))
        const menu = await screen.findByRole('menu')
        expectMenuInViewport(menu)
        const items = within(menu).getAllByRole('menuitem')
        expect(items.filter(el => el.getAttribute('aria-current') === 'page').map(el => el.textContent)).toEqual(['Treasury Pot'])
    },
}

export const ResponsiveVisibilityOnPage: StoryObj = {
    ...pageMeta(ChartPage),
    ...pageStory(dailyMock(FIRST), {params: {slug: 'blocks'}}),
    play: async ({canvasElement}) => {
        const desktop = matchMedia('(min-width: 1024px)').matches
        const sidebar = canvasElement.querySelector<HTMLElement>('nav[aria-label="Charts"]')!
        const mobile = canvasElement.querySelector<HTMLElement>('nav[aria-label="Chart groups"]')!
        expect(sidebar.checkVisibility()).toBe(desktop)
        expect(mobile.checkVisibility()).toBe(!desktop)
        expectNamedNavs(canvasElement)
    },
}
