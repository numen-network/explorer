import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {PathnameContext} from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import {expect, fireEvent, screen, userEvent, waitFor, within} from 'storybook/test'
import {expectFits, expectNamedNavs} from '../../.storybook/fit'
import Nav from './Nav'

const meta = {
    title: 'Components/Nav',
    component: Nav,
    args: {chain: 'Numen Mainnet', api: 'https://graphql.numen-network.org/graphql', ongoing: 2},
    parameters: {layout: 'fullscreen'},
} satisfies Meta<typeof Nav>
export default meta
type Story = StoryObj<typeof meta>

const at = (pathname: string) => ({nextjs: {navigation: {pathname}}})

const hrefs = (links: HTMLElement[]) => links.map(link => link.getAttribute('href'))

const desktopNav = (root: HTMLElement) => root.querySelector('nav[aria-label="Main"]') as HTMLElement

const ROUTES: [path: string, expected: {link?: string; group?: string; current?: string}][] = [
    ['/', {link: '/', current: '/'}],
    ['/tokens', {link: '/tokens', current: '/tokens'}],
    ['/charts', {link: '/charts', current: '/charts'}],
    ['/charts/transfer-volume', {link: '/charts'}],
    ['/tools', {link: '/tools', current: '/tools'}],
    ['/blocks', {group: 'Chain'}],
    ['/runtime', {group: 'Chain'}],
    ['/prime', {group: 'Chain'}],
    ['/accounts', {group: 'Accounts'}],
    ['/identity', {group: 'Accounts'}],
    ['/usernames', {group: 'Accounts'}],
    ['/vesting', {group: 'Accounts'}],
    ['/governance', {group: 'Governance'}],
    ['/treasury', {group: 'Governance'}],
    ['/validators', {group: 'Network'}],
    ['/miners', {group: 'Network'}],
    ['/block/1000000', {}],
    ['/event/1000000-3', {}],
    ['/tx/0x1234', {}],
    ['/tokens-extra', {}],
    ['/charts2', {}],
    ['/blocks2', {}],
]

// checks active link/group highlights and aria-current matching across direct, nested, group, detail, and boundary prefix routes
export const ActiveRoutes: Story = {
    render: args => (
        <div className="divide-y">
            {ROUTES.map(([path]) => (
                <div key={path} data-route={path}>
                    <div className="bg-muted/40 px-6 py-1 font-mono text-xs text-muted-foreground">{path}</div>
                    <PathnameContext.Provider value={path}>
                        <Nav {...args} />
                    </PathnameContext.Provider>
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [path, expected] of ROUTES) {
            const row = canvasElement.querySelector<HTMLElement>(`[data-route="${path}"]`)!
            const nav = within(desktopNav(row))
            const litLinks = hrefs(nav.queryAllByRole('link', {hidden: true}).filter(el => el.classList.contains('text-primary')))
            const litGroups = nav
                .queryAllByRole('button', {hidden: true})
                .filter(el => el.dataset.active === 'true')
                .map(el => el.querySelector('span')?.textContent ?? '')
            const currentLinks = hrefs(nav.queryAllByRole('link', {hidden: true, current: 'page'}))
            expect({path, litLinks, litGroups, currentLinks}).toEqual({
                path,
                litLinks: expected.link ? [expected.link] : [],
                litGroups: expected.group ? [expected.group] : [],
                currentLinks: expected.current ? [expected.current] : [],
            })
        }
    },
}

const openPopup = async () => {
    let popup: HTMLElement | null = null
    await waitFor(() => {
        const popups = [...document.querySelectorAll<HTMLElement>('[data-slot="nav-popup"]')]
        expect(popups).toHaveLength(1)
        popup = popups[0]
    })
    return popup!
}

export const ChainDropdownOpen: Story = {
    parameters: at('/prime'),
    play: async ({canvasElement}) => {
        if (!matchMedia('(width >= 64rem)').matches) return
        const nav = within(desktopNav(canvasElement))
        await userEvent.click(nav.getByRole('button', {name: 'Chain'}))
        const popup = await openPopup()
        expectNamedNavs(document.body)
        expect(within(popup).getByRole('separator')).toBeInTheDocument()
        expect(hrefs(within(popup).getAllByRole('link'))).toEqual(['/blocks', '/transfers', '/extrinsics', '/events', '/txs', '/contracts', '/runtime', '/prime'])
        expect(hrefs(within(popup).queryAllByRole('link', {current: 'page'}))).toEqual(['/prime'])
    },
}

export const GovernanceDropdownOpen: Story = {
    parameters: at('/governance'),
    play: async ({canvasElement}) => {
        if (!matchMedia('(width >= 64rem)').matches) return
        const nav = within(desktopNav(canvasElement))
        await userEvent.click(nav.getByRole('button', {name: /^Governance/}))
        const popup = await openPopup()
        expect(hrefs(within(popup).getAllByRole('link'))).toEqual(['/governance', '/delegation', '/treasury', '/preimages', '/scheduler'])
        expect(within(popup).getByRole('link', {name: /Referenda.*2/})).toHaveAttribute('aria-current', 'page')
    },
}

export const NetworkDropdownOpen: Story = {
    parameters: at('/miners'),
    play: async ({canvasElement}) => {
        if (!matchMedia('(width >= 64rem)').matches) return
        const nav = within(desktopNav(canvasElement))
        await userEvent.click(nav.getByRole('button', {name: 'Network'}))
        const popup = await openPopup()
        expectNamedNavs(document.body)
        expect(hrefs(within(popup).getAllByRole('link'))).toEqual(['/validators', '/miners'])
        expect(hrefs(within(popup).queryAllByRole('link', {current: 'page'}))).toEqual(['/miners'])
    },
}

// switching from one group to another replaces the single popup rather than stacking two
export const SwitchGroupShowsSinglePopup: Story = {
    parameters: at('/'),
    play: async ({canvasElement}) => {
        if (!matchMedia('(width >= 64rem)').matches) return
        const nav = within(desktopNav(canvasElement))
        const chain = nav.getByRole('button', {name: 'Chain'})
        const accounts = nav.getByRole('button', {name: 'Accounts'})
        await userEvent.hover(chain)
        await waitFor(() => expect(screen.getByRole('link', {name: 'Blocks'})).toBeVisible())
        // leaving Chain before entering Accounts clears Base UI's safe-polygon pointer guard
        await userEvent.unhover(chain)
        await userEvent.hover(accounts)
        await waitFor(() => {
            const popups = document.querySelectorAll('[data-slot="nav-popup"]')
            expect(popups).toHaveLength(1)
            expect(hrefs(within(popups[0] as HTMLElement).getAllByRole('link'))).toEqual(['/accounts', '/identity', '/usernames', '/vesting'])
        })
        expect(screen.queryByRole('link', {name: 'Blocks'})).toBeNull()
    },
}

// triple-clicking a trigger then moving to another group switches cleanly without leaving the first pinned
export const TripleClickThenSwitch: Story = {
    parameters: at('/'),
    play: async ({canvasElement}) => {
        if (!matchMedia('(width >= 64rem)').matches) return
        const nav = within(desktopNav(canvasElement))
        const chain = nav.getByRole('button', {name: 'Chain'})
        await userEvent.hover(chain)
        await waitFor(() => expect(screen.getByRole('link', {name: 'Blocks'})).toBeVisible())
        await userEvent.click(chain)
        await userEvent.click(chain)
        await userEvent.click(chain)
        await userEvent.hover(nav.getByRole('button', {name: 'Accounts'}))
        await waitFor(() => {
            const popups = document.querySelectorAll('[data-slot="nav-popup"]')
            expect(popups).toHaveLength(1)
            expect(hrefs(within(popups[0] as HTMLElement).getAllByRole('link'))).toEqual(['/accounts', '/identity', '/usernames', '/vesting'])
        })
        expect(screen.queryByRole('link', {name: 'Blocks'})).toBeNull()
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(document.querySelectorAll('[data-slot="nav-popup"]')).toHaveLength(0))
    },
}

export const NoOngoingBadge: Story = {
    args: {ongoing: 0},
    parameters: at('/governance'),
    play: async ({canvas, canvasElement}) => {
        const nav = within(desktopNav(canvasElement))
        expect(nav.getByRole('button', {name: 'Governance', hidden: true})).toHaveTextContent(/^Governance$/)
        if (matchMedia('(width >= 64rem)').matches) {
            await userEvent.click(nav.getByRole('button', {name: 'Governance'}))
            const popup = await openPopup()
            expect(within(popup).getByRole('link', {name: 'Referenda'})).toHaveTextContent(/^Referenda$/)
            await userEvent.keyboard('{Escape}')
            await waitFor(() => expect(document.querySelectorAll('[data-slot="nav-popup"]')).toHaveLength(0))
        }
        await fireEvent.click(canvas.getByLabelText('Menu'))
        const menu = await screen.findByRole('dialog')
        expect(within(menu).getByRole('link', {name: 'Referenda'})).toHaveTextContent(/^Referenda$/)
        await userEvent.click(within(menu).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    },
}

const CHAIN_BADGES = [
    ['empty', '', 2],
    ['normal', 'Numen Mainnet', 2],
    ['long', 'Numen Integration Testnet', 12],
] as const

export const ChainBadgeStates: Story = {
    parameters: at('/governance'),
    render: args => (
        <div className="divide-y">
            {CHAIN_BADGES.map(([key, chain, ongoing]) => (
                <div key={key} data-chain={key}>
                    <Nav {...args} chain={chain} ongoing={ongoing} />
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [key, chain] of CHAIN_BADGES) {
            const row = canvasElement.querySelector<HTMLElement>(`[data-chain="${key}"]`)!
            const badge = row.querySelector('header [data-variant="outline"]')
            if (chain) expect(badge).toHaveTextContent(chain)
            else expect(badge).toBeNull()
            expectFits(row.querySelector('header > div')!)
        }
    },
}

// from lg up the row shows its links, below it the burger stands in
export const RowFromLgBurgerBelow: Story = {
    parameters: at('/accounts'),
    play: async ({canvas}) => {
        const wide = matchMedia('(width >= 64rem)').matches
        await expect({row: canvas.queryByRole('navigation', {name: 'Main'}) !== null, burger: canvas.queryByRole('button', {name: 'Menu'}) !== null}).toEqual({row: wide, burger: !wide})
    },
}

export const MenuOpen: Story = {
    parameters: at('/transfers'),
    play: async ({canvas}) => {
        await fireEvent.click(canvas.getByLabelText('Menu'))
        const menu = await screen.findByRole('dialog')
        expectNamedNavs(document.body)
        expect([...menu.querySelectorAll('nav > div > div:first-child')].map(el => el.textContent)).toEqual(['Chain', 'Accounts', 'Assets', 'Governance', 'Network', 'Analytics', 'Utilities'])
        await waitFor(() => expect(within(menu).getByRole('link', {name: /Referenda.*2/})).toBeVisible())
        await expect(hrefs(within(menu).queryAllByRole('link', {current: 'page'}))).toEqual(['/transfers'])
    },
}

export const ApiLinkStates: Story = {
    parameters: at('/'),
    render: args => (
        <div className="divide-y">
            <div data-api="present">
                <Nav {...args} />
            </div>
            <div data-api="absent">
                <Nav {...args} api="" />
            </div>
        </div>
    ),
    play: async ({args, canvasElement}) => {
        const present = canvasElement.querySelector<HTMLElement>('[data-api="present"]')!
        const absent = canvasElement.querySelector<HTMLElement>('[data-api="absent"]')!

        const desktopLinks = within(desktopNav(present)).getAllByRole('link', {name: 'API', hidden: true})
        expect(desktopLinks.map(link => [link.getAttribute('href'), link.getAttribute('target')])).toEqual([[args.api, '_blank']])
        await fireEvent.click(within(present).getByLabelText('Menu'))
        const presentMenu = await screen.findByRole('dialog')
        const drawerLinks = within(presentMenu).getAllByRole('link', {name: 'API'})
        expect(drawerLinks.map(link => [link.getAttribute('href'), link.getAttribute('target')])).toEqual([[args.api, '_blank']])
        await userEvent.click(within(presentMenu).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        expect(within(desktopNav(absent)).queryAllByRole('link', {name: 'API', hidden: true})).toEqual([])
        await fireEvent.click(within(absent).getByLabelText('Menu'))
        const absentMenu = await screen.findByRole('dialog')
        expect(within(absentMenu).queryAllByRole('link', {name: 'API'})).toEqual([])
        await userEvent.click(within(absentMenu).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    },
}
