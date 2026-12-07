import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, fireEvent, screen, userEvent, waitFor, within} from 'storybook/test'
import {all, expectFits, expectNamedNavs} from '../../.storybook/fit'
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

const desktopNav = (canvasElement: HTMLElement) => canvasElement.querySelector('nav[aria-label="Main"]') as HTMLElement

// checks which direct link and/or group trigger is lit in the desktop row (even when hidden below lg)
const litDesktop =
    (expected: {link?: string; group?: string} = {}): Story['play'] =>
    async ({canvasElement}) => {
        const nav = within(desktopNav(canvasElement))
        const litLinks = hrefs(nav.queryAllByRole('link', {hidden: true}).filter(el => el.classList.contains('text-primary')))
        const litGroups = nav
            .queryAllByRole('button', {hidden: true})
            .filter(el => el.dataset.active === 'true')
            .map(el => el.querySelector('span')?.textContent ?? '')
        expect(litLinks).toEqual(expected.link ? [expected.link] : [])
        expect(litGroups).toEqual(expected.group ? [expected.group] : [])
    }

const currentDesktop =
    (href?: string): Story['play'] =>
    async ({canvasElement}) => {
        const nav = within(desktopNav(canvasElement))
        expect(hrefs(nav.queryAllByRole('link', {hidden: true, current: 'page'}))).toEqual(href ? [href] : [])
    }

export const HomeActive: Story = {parameters: at('/'), play: all(litDesktop({link: '/'})!, currentDesktop('/')!)}

export const TokensActive: Story = {parameters: at('/tokens'), play: all(litDesktop({link: '/tokens'})!, currentDesktop('/tokens')!)}

export const NestedChartActive: Story = {parameters: at('/charts/transfer-volume'), play: all(litDesktop({link: '/charts'})!, currentDesktop()!)}

export const ToolsActive: Story = {parameters: at('/tools'), play: all(litDesktop({link: '/tools'})!, currentDesktop('/tools')!)}

export const ChainGroupActive: Story = {parameters: at('/blocks'), play: all(litDesktop({group: 'Chain'})!, currentDesktop()!)}

export const RuntimeUnderChainActive: Story = {parameters: at('/runtime'), play: all(litDesktop({group: 'Chain'})!, currentDesktop()!)}

export const PrimeUnderChainActive: Story = {parameters: at('/prime'), play: all(litDesktop({group: 'Chain'})!, currentDesktop()!)}

export const AccountsGroupActive: Story = {parameters: at('/identity'), play: all(litDesktop({group: 'Accounts'})!, currentDesktop()!)}

export const UsernamesUnderAccountsActive: Story = {parameters: at('/usernames'), play: all(litDesktop({group: 'Accounts'})!, currentDesktop()!)}

export const VestingUnderAccountsActive: Story = {parameters: at('/vesting'), play: all(litDesktop({group: 'Accounts'})!, currentDesktop()!)}

export const GovernanceGroupActive: Story = {parameters: at('/treasury'), play: all(litDesktop({group: 'Governance'})!, currentDesktop()!)}

export const NetworkGroupActive: Story = {parameters: at('/validators'), play: all(litDesktop({group: 'Network'})!, currentDesktop()!)}

export const DetailRouteNoneActive: Story = {parameters: at('/block/1000000'), play: all(litDesktop()!, currentDesktop()!)}

export const EventDetailNoneActive: Story = {parameters: at('/event/1000000-3'), play: all(litDesktop()!, currentDesktop()!)}

export const TxDetailNoneActive: Story = {parameters: at('/tx/0x1234'), play: all(litDesktop()!, currentDesktop()!)}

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
    play: async ({canvasElement}) => {
        const nav = within(desktopNav(canvasElement))
        expect(nav.getByRole('button', {name: 'Governance', hidden: true})).toHaveTextContent(/^Governance$/)
    },
}

export const NoChainName: Story = {args: {chain: ''}, parameters: at('/')}

export const LongChainName: Story = {
    args: {chain: 'Numen Integration Testnet', ongoing: 12},
    parameters: at('/governance'),
    play: async ({canvasElement}) => expectFits(canvasElement.querySelector('header > div')!),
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
        await expect(hrefs(within(menu).queryAllByRole('link', {current: 'page'}))).toEqual(['/transfers'])
    },
}

export const ApiLink: Story = {
    parameters: at('/'),
    play: async ({args, canvas}) => {
        await fireEvent.click(canvas.getByLabelText('Menu'))
        const menu = await screen.findByRole('dialog')
        const links = [
            ...within(menu).getAllByRole('link', {name: 'API'}),
            ...screen.getAllByRole('link', {name: 'API', hidden: true}).filter(el => !menu.contains(el)),
        ]
        await expect(links.map(link => [link.getAttribute('href'), link.getAttribute('target')])).toEqual([
            [args.api, '_blank'],
            [args.api, '_blank'],
        ])
    },
}

export const NoApiLink: Story = {
    args: {api: ''},
    parameters: at('/'),
    play: async ({canvas}) => {
        await fireEvent.click(canvas.getByLabelText('Menu'))
        await screen.findByRole('dialog')
        await expect(screen.queryAllByRole('link', {name: 'API', hidden: true})).toEqual([])
    },
}
