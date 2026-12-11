import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor, within} from 'storybook/test'
import {ss58Encode} from '@/lib/ss58'
import {acct, chainInfo, identity} from '../../../mock/fixtures.js'
import {AVATAR_HOST, avatars} from '../../.storybook/avatar'
import {expectFits} from '../../.storybook/fit'
import {shortAddr} from './AddressText'
import BioDialog from './BioDialog'

const meta = {
    title: 'Components/BioDialog',
    parameters: {msw: [avatars]},
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const addrOf = (acc: {id: string}) => ss58Encode(acc.id, chainInfo.ss58)

const SHORT_AND_FULL = acct(
    91,
    identity('Aurora Labs', {
        judgements: ['KnownGood'],
        avatar: `${AVATAR_HOST}/aurora.png`,
        bio: 'Treasury-minded validator\n## Votes\n- **Root** and Treasurer tracks\n- Reasoning on [the forum](https://forum.example.com/u/aurora)',
        web: 'aurora.example',
        github: 'aurora-labs',
        discord: 'auroralabs',
    })
)

const FULL_ONLY = acct(
    92,
    identity('Charter Guild', {
        judgements: ['Reasonable'],
        bio: '\n## Charter\n- Publishes every **vote** before decision ends',
        web: 'charter.example',
    })
)

const SHORT_ONLY = acct(
    93,
    identity('Brief Node', {
        judgements: ['Reasonable'],
        bio: 'Independent validator operator since genesis.',
        x: '@brief_node',
    })
)

const NO_BIO_UNNAMED = acct(
    94,
    identity(null, {
        judgements: ['Reasonable'],
        web: 'anon.example',
        discord: 'anon_ops',
    })
)

const WIDE_CODE = 'x'.repeat(200)

const WIDE_MARKDOWN = acct(
    95,
    identity('AuroraIntergalacticValidatorCollective', {
        judgements: ['KnownGood'],
        bio: [
            'https://validator.example.com/charter/2026/governance-policy/unbroken-segment-for-wrapping-check',
            '',
            '```txt',
            WIDE_CODE,
            '```',
            '',
            '| Track | Threshold | Deposit | Confirm | Decision |',
            '| --- | --- | --- | --- | --- |',
            '| MediumSpender | 500,000 NUMN | 5 NUMN | 24h | 14d |',
        ].join('\n'),
        web: 'aurora.example',
    })
)

const NO_SOCIALS = acct(
    96,
    identity('Solo Validator', {
        judgements: ['Reasonable'],
        bio: 'Runs a quiet validator with no public social handles.',
    })
)

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[160px_minmax(0,1fr)]" data-case={label}>
            <span className="text-xs text-muted-foreground">{label}</span>
            <div>{children}</div>
        </div>
    )
}

// closed triggers at both sizes, plus opening and closing via the dialog Close button
export const Triggers: Story = {
    render: () => (
        <div className="divide-y">
            <Case label="icon (default)">
                <BioDialog acc={SHORT_AND_FULL} addr={addrOf(SHORT_AND_FULL)} />
            </Case>
            <Case label="icon-xs">
                <BioDialog acc={SHORT_AND_FULL} addr={addrOf(SHORT_AND_FULL)} size="icon-xs" />
            </Case>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const [regular, compact] = canvas.getAllByRole('button', {name: 'Bio'})
        expect(regular.getBoundingClientRect().height).toBeGreaterThan(compact.getBoundingClientRect().height)

        await userEvent.click(regular)
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByRole('heading', {name: 'Detail'})).toBeInTheDocument()
        expectFits(dialog)

        await userEvent.click(within(dialog).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    },
}

// first line renders as a plain paragraph above the separator and Markdown body
export const ShortAndFull: Story = {
    render: () => <BioDialog acc={SHORT_AND_FULL} addr={addrOf(SHORT_AND_FULL)} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        const box = within(dialog)

        expect(box.getByRole('heading', {name: 'Detail'})).toBeInTheDocument()
        expect(box.getByRole('button', {name: 'Close'})).toBeInTheDocument()
        expect(box.getByText('Aurora Labs')).toBeInTheDocument()
        expect(dialog.querySelector('p[dir=auto]')?.textContent).toBe('Treasury-minded validator')
        expect(dialog.querySelector('[data-slot=separator]')).not.toBeNull()
        expect(box.getByRole('heading', {level: 2, name: 'Votes'})).toBeInTheDocument()
        expect(box.getByText('Root').tagName).toBe('STRONG')
        expect(box.getByRole('link', {name: 'the forum'})).toHaveAttribute('href', 'https://forum.example.com/u/aurora')
        expect(box.getByRole('link', {name: 'Web'})).toHaveAttribute('href', 'https://aurora.example/')
        expect(box.getByRole('link', {name: 'GitHub'})).toHaveAttribute('href', 'https://github.com/aurora-labs')
        expect(box.getByLabelText('Discord')).toBeInTheDocument()
        expectFits(dialog)
    },
}

// a leading newline skips the short paragraph and goes straight to the separator and Markdown body
export const FullOnly: Story = {
    render: () => <BioDialog acc={FULL_ONLY} addr={addrOf(FULL_ONLY)} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        const box = within(dialog)

        expect(box.getByText('Charter Guild')).toBeInTheDocument()
        expect(dialog.querySelector('p[dir=auto]')).toBeNull()
        expect(dialog.querySelector('[data-slot=separator]')).not.toBeNull()
        expect(box.getByRole('heading', {level: 2, name: 'Charter'})).toBeInTheDocument()
        expect(box.getByText('vote').tagName).toBe('STRONG')
        expectFits(dialog)
    },
}

// a single-line bio renders the short paragraph with no separator or Markdown section
export const ShortOnly: Story = {
    render: () => <BioDialog acc={SHORT_ONLY} addr={addrOf(SHORT_ONLY)} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        const box = within(dialog)

        expect(box.getByText('Brief Node')).toBeInTheDocument()
        expect(dialog.querySelector('p[dir=auto]')?.textContent).toBe('Independent validator operator since genesis.')
        expect(dialog.querySelector('[data-slot=separator]')).toBeNull()
        expect(dialog.querySelector('.prose')).toBeNull()
        expect(box.getByRole('link', {name: 'X'})).toHaveAttribute('href', 'https://x.com/brief_node')
        expectFits(dialog)
    },
}

// without a bio or display name the dialog falls back to the short address beside the face and socials
export const NoBioAddressFallback: Story = {
    render: () => <BioDialog acc={NO_BIO_UNNAMED} addr={addrOf(NO_BIO_UNNAMED)} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        const box = within(dialog)

        expect(dialog.querySelector('[aria-hidden] > svg')).not.toBeNull()
        expect(box.getByText(shortAddr(addrOf(NO_BIO_UNNAMED)))).toBeInTheDocument()
        expect(dialog.querySelector('svg.lucide-circle-check')).not.toBeNull()
        expect(dialog.querySelector('p[dir=auto]')).toBeNull()
        expect(dialog.querySelector('[data-slot=separator]')).toBeNull()
        expect(dialog.querySelector('.prose')).toBeNull()
        expect(box.getByRole('link', {name: 'Web'})).toHaveAttribute('href', 'https://anon.example/')
        expect(box.getByLabelText('Discord')).toBeInTheDocument()
        expectFits(dialog)
    },
}

// wide fenced code blocks and tables scroll inside the dialog's grid track without widening the modal
export const WideMarkdownAndLongText: Story = {
    render: () => <BioDialog acc={WIDE_MARKDOWN} addr={addrOf(WIDE_MARKDOWN)} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        const rect = dialog.getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(0)
        expect(rect.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
        expectFits(dialog)
        const pre = dialog.querySelector<HTMLElement>('pre')!
        expect(pre).not.toBeNull()
        expect(pre.scrollWidth).toBeGreaterThan(pre.clientWidth)
    },
}

// an identity without social channels hides the empty Socials container
export const NoSocials: Story = {
    render: () => <BioDialog acc={NO_SOCIALS} addr={addrOf(NO_SOCIALS)} />,
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'Bio'}))
        const dialog = await screen.findByRole('dialog')
        const emptySocials = dialog.querySelector<HTMLElement>('span:empty')!
        expect(emptySocials).not.toBeNull()
        expect(getComputedStyle(emptySocials).display).toBe('none')
        expectFits(dialog)
    },
}
