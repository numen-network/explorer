import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, waitFor, within} from 'storybook/test'
import {identity} from '../../../mock/fixtures.js'
import {expectFits} from '../../.storybook/fit'
import Socials from './Socials'

const meta = {title: 'Components/Socials'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Case({id, label, children}: {id: string; label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[180px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div data-case={id} className="min-w-0">
                {children}
            </div>
        </div>
    )
}

// each mark as the name it reads out and the width it draws at
const marks = (root: Element) => [...root.querySelectorAll('[aria-label]:has(> svg)')].map(mark => [mark.getAttribute('aria-label'), mark.querySelector('svg')!.getBoundingClientRect().width])

const EVERY_CHANNEL = {
    judgements: ['Reasonable'],
    web: 'polaris.example',
    email: 'ops@polaris.example',
    github: 'polaris-guild',
    matrix: '@polaris:matrix.org',
    x: '@polaris_guild',
    telegram: '@polarisguild',
    discord: 'polarisguild',
}

const BARE_HANDLES = {
    judgements: ['Reasonable'],
    web: 'https://polaris.example/docs',
    github: '@polaris-guild',
    matrix: 'polaris:matrix.org',
    x: 'polaris_guild',
    telegram: 'polarisguild',
}

const UNLINKABLE = {judgements: ['Reasonable'], web: 'javascript:alert(1)', email: 'not an email'}

// all social channel states from linked icons and normalized handles to unlinkable and empty inputs
export const Channels: Story = {
    render: () => (
        <>
            <Case id="all" label="all channels">
                <Socials json={identity('Polaris Guild', EVERY_CHANNEL).identityJson} />
            </Case>
            <Case id="bare" label="bare handles">
                <Socials json={identity('Polaris Docs', BARE_HANDLES).identityJson} />
            </Case>
            <Case id="unlinkable" label="unlinkable inputs">
                <Socials json={identity('Unlinkable channels', UNLINKABLE).identityJson} />
            </Case>
            <Case id="display-only" label="no social fields">
                <Socials json={identity('Polaris Guild', {bio: 'Validator collective'}).identityJson} />
            </Case>
            <Case id="null" label="null identity">
                <Socials json={null} />
            </Case>
        </>
    ),
    play: async ({canvasElement, userEvent}) => {
        const cell = (id: string) => canvasElement.querySelector<HTMLElement>(`[data-case=${id}]`)!
        const all = cell('all')
        const bare = cell('bare')
        const unlinkable = cell('unlinkable')
        const displayOnly = cell('display-only')
        const empty = cell('null')
        expectFits(all, bare, unlinkable, displayOnly, empty)

        // the X mark runs corner to corner, so it draws a size down to weigh what the others do
        expect(marks(all)).toEqual([
            ['Web', 18],
            ['Email', 18],
            ['GitHub', 18],
            ['Matrix', 18],
            ['X', 16],
            ['Telegram', 18],
            ['Discord', 18],
        ])
        expect(
            [...all.querySelectorAll('a')].map(a => [a.getAttribute('aria-label'), a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')])
        ).toEqual([
            ['Web', 'https://polaris.example/', '_blank', 'noopener noreferrer'],
            ['Email', 'mailto:ops@polaris.example', '_blank', 'noopener noreferrer'],
            ['GitHub', 'https://github.com/polaris-guild', '_blank', 'noopener noreferrer'],
            ['Matrix', 'https://matrix.to/#/@polaris:matrix.org', '_blank', 'noopener noreferrer'],
            ['X', 'https://x.com/polaris_guild', '_blank', 'noopener noreferrer'],
            ['Telegram', 'https://t.me/polarisguild', '_blank', 'noopener noreferrer'],
        ])
        const discord = within(all).getByLabelText('Discord')
        expect(discord.tagName).toBe('SPAN')

        const web = within(all).getByLabelText('Web')
        await userEvent.hover(web)
        await waitFor(() => {
            const id = web.getAttribute('aria-describedby')
            expect(id).toBeTruthy()
            expect(document.getElementById(id!)!.textContent).toBe('Web polaris.example')
        })
        await userEvent.hover(discord)
        await waitFor(() => {
            const id = discord.getAttribute('aria-describedby')
            expect(id).toBeTruthy()
            expect(document.getElementById(id!)!.textContent).toBe('Discord polarisguild')
        })
        await userEvent.unhover(discord)

        expect([...bare.querySelectorAll('a')].map(a => [a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([
            ['Web', 'https://polaris.example/docs'],
            ['GitHub', 'https://github.com/polaris-guild'],
            ['Matrix', 'https://matrix.to/#/@polaris:matrix.org'],
            ['X', 'https://x.com/polaris_guild'],
            ['Telegram', 'https://t.me/polarisguild'],
        ])

        expect(marks(unlinkable).map(([label]) => label)).toEqual(['Web', 'Email'])
        expect(unlinkable.querySelectorAll('a')).toHaveLength(0)
        expect([...unlinkable.querySelectorAll('[aria-label]:has(> svg)')].map(el => el.tagName)).toEqual(['SPAN', 'SPAN'])

        expect(marks(displayOnly)).toHaveLength(0)
        expect(displayOnly.querySelectorAll('a, svg')).toHaveLength(0)
        expect(marks(empty)).toHaveLength(0)
        expect(empty.querySelectorAll('a, svg')).toHaveLength(0)
    },
}
