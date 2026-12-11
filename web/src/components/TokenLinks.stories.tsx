import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor, within} from 'storybook/test'
import {hasTokenLinks, safeWebUrl, type TokenLinks as TokenLinksData} from '@/lib/tokenProfile'
import {expectFits} from '../../.storybook/fit'
import TokenLinks from './TokenLinks'

const meta = {title: 'Components/TokenLinks'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Row({label, testId, children}: {label: string; testId: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1.5 py-2 text-sm sm:grid-cols-[180px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div data-testid={testId} className="min-w-0">
                {children}
            </div>
        </div>
    )
}

const ALL_CHANNELS: TokenLinksData = {
    website: 'https://numen-network.org/',
    whitePaper: 'https://numen-network.org/whitepaper.pdf',
    email: 'mailto:hello@numen-network.org',
    github: 'github.com/numen-network',
    x: 'https://x.com/NumenOnchain',
    telegram: 'https://t.me/numen_network',
    discord: 'https://discord.gg/ajPKdvrvJK',
    medium: 'https://medium.com/@numen',
    reddit: 'https://reddit.com/r/numen',
    facebook: 'https://facebook.com/numen',
    youtube: 'https://youtube.com/@numen_network',
}

const PARTIAL_CHANNELS: TokenLinksData = {
    website: 'https://hyperlane.xyz',
    github: 'https://github.com/hyperlane-xyz',
    x: 'https://x.com/hyperlane',
}

const UNSAFE_CHANNELS: TokenLinksData = {
    website: 'javascript:alert(1)',
    whitePaper: 'javascript:1234',
    email: 'not-an-email',
    github: 'ftp://files.example.com',
    x: '/relative/path',
    discord: 'data:text/html,<script>alert(1)</script>',
    telegram: 'https://t.me/numen_network',
}

export const States: Story = {
    render: () => (
        <div className="rounded-lg border bg-card px-4 py-2">
            <Row label="all 11 channels" testId="all">
                <TokenLinks links={ALL_CHANNELS} />
            </Row>
            <Row label="partial subset" testId="partial">
                <TokenLinks links={PARTIAL_CHANNELS} />
            </Row>
            <Row label="unsafe values filtered" testId="unsafe">
                <TokenLinks links={UNSAFE_CHANNELS} />
            </Row>
            <Row label="empty object" testId="empty">
                <TokenLinks links={{}} />
            </Row>
            <Row label="undefined" testId="undef">
                <TokenLinks />
            </Row>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        const all = within(canvas.getByTestId('all')).getAllByRole('link')
        expect(all.map(a => a.getAttribute('aria-label'))).toEqual([
            'Official Website',
            'White Paper',
            'Official Email',
            'GitHub',
            'X',
            'Telegram',
            'Discord',
            'Medium',
            'Reddit',
            'Facebook',
            'YouTube',
        ])

        const website = all[0]
        const email = all[2]
        const github = all[3]
        const x = all[4]
        expect(website).toHaveAttribute('href', 'https://numen-network.org/')
        expect(website).toHaveAttribute('target', '_blank')
        expect(website).toHaveAttribute('rel', 'noopener noreferrer')
        expect(email).toHaveAttribute('href', 'mailto:hello@numen-network.org')
        expect(email).not.toHaveAttribute('target')
        expect(email).not.toHaveAttribute('rel')
        expect(github).toHaveAttribute('href', 'https://github.com/numen-network')

        // X sits one step down (16px) to match visual weight of 18px icons
        expect(x.querySelector('svg')!.getBoundingClientRect().width).toBeLessThan(github.querySelector('svg')!.getBoundingClientRect().width)

        await userEvent.hover(website)
        const webTip = await screen.findByRole('tooltip')
        expect(webTip).toHaveTextContent('Official Website')
        expect(webTip).toHaveTextContent('numen-network.org')
        await userEvent.unhover(website)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        await userEvent.hover(email)
        const emailTip = await screen.findByRole('tooltip')
        expect(emailTip).toHaveTextContent('Official Email')
        expect(emailTip).toHaveTextContent('hello@numen-network.org')
        await userEvent.unhover(email)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const partial = within(canvas.getByTestId('partial')).getAllByRole('link')
        expect(partial.map(a => a.getAttribute('aria-label'))).toEqual(['Official Website', 'GitHub', 'X'])

        const unsafe = within(canvas.getByTestId('unsafe')).getAllByRole('link')
        expect(unsafe.map(a => a.getAttribute('aria-label'))).toEqual(['Telegram'])
        expect(unsafe[0]).toHaveAttribute('href', 'https://t.me/numen_network')

        expect(within(canvas.getByTestId('empty')).queryAllByRole('link')).toHaveLength(0)
        expect(within(canvas.getByTestId('undef')).queryAllByRole('link')).toHaveLength(0)

        expectFits(canvasElement.firstElementChild!)

        // URL sanitizer boundaries
        expect(safeWebUrl('javascript:alert(1)')).toBeNull()
        expect(safeWebUrl('javascript:1234')).toBeNull()
        expect(safeWebUrl('data:text/html,hi')).toBeNull()
        expect(safeWebUrl('//evil.com')).toBeNull()
        expect(safeWebUrl('/local/path')).toBeNull()
        expect(safeWebUrl('localhost')).toBeNull()
        expect(safeWebUrl('hyperlane.xyz')).toBe('https://hyperlane.xyz/')
        expect(hasTokenLinks({website: 'javascript:alert(1)', email: 'bad'})).toBe(false)
        expect(hasTokenLinks(undefined)).toBe(false)
    },
}
