import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor} from 'storybook/test'
import {AVATAR_HOST, avatars} from '../../.storybook/avatar'
import {expectFits} from '../../.storybook/fit'
import {ss58Encode} from '../lib/ss58'
import Markdown from './Markdown'
import {Card} from './ui/card'

const meta = {
    title: 'Components/Markdown',
    component: Markdown,
    parameters: {msw: [avatars]},
    decorators: [
        Story => (
            <Card size="flush" className="max-w-2xl px-7 py-5">
                <Story />
            </Card>
        ),
    ],
} satisfies Meta<typeof Markdown>
export default meta
type Story = StoryObj<typeof meta>

const EVERY_BLOCK = `# Fund the medium spender pilot

Pays a pilot cohort of **three** community teams, see the [forum thread](https://forum.example.com/t/42).

## Budget

| Team | Amount |
| --- | ---: |
| Docs | 12,000 NUMN |
| Tooling | 30,000 NUMN |

### Milestones

1. Kickoff
2. Monthly reports
   - posted in the thread
   - ~~weekly calls~~

#### Status

- [x] proposal drafted
- [ ] funds paid

##### Terms

A late report moves its payout, never its amount.[^1]

###### Note

> Unspent funds go back to the treasury.

Run \`numen --dev\` or:

\`\`\`sh
numen --chain mainnet --rpc-port 9944
\`\`\`

---

![team photo](${AVATAR_HOST}/team.png)

[^1]: As agreed in the forum thread.`

// one of each block the renderer draws, a task list by its checkboxes and the notes by their section
const BLOCKS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'table', 'ol', 'ul', 'input[type=checkbox]', 'blockquote', 'pre', 'hr', 'img', 'section[data-footnotes]']

export const EveryBlock: Story = {
    args: {text: EVERY_BLOCK},
    play: async ({canvasElement}) => expect(BLOCKS.filter(block => !canvasElement.querySelector(`.prose ${block}`))).toEqual([]),
}

// an https picture renders inline, while non-https, sanitized, or failed sources fall back to links
export const ImagesAndFallbacks: Story = {
    args: {
        text: [
            `![wide](${AVATAR_HOST}/wide.png)`,
            '![plain](http://avatar.example/plain.png)',
            '![](data:image/svg+xml,%3Csvg%3E%3C/svg%3E)',
            '![shot](https://127.0.0.1:1/shot.png)',
            '![](https://127.0.0.1:1/blank.png)',
        ].join('\n\n'),
    },
    play: async ({canvas, canvasElement}) => {
        const img = canvas.getByRole('img', {name: 'wide'})
        expect(img).toHaveAttribute('referrerpolicy', 'no-referrer')
        await waitFor(() => expect((img as HTMLImageElement).naturalWidth).toBeGreaterThan(0))
        expect(img.getBoundingClientRect().width).toBeLessThanOrEqual(canvasElement.querySelector('.prose')!.clientWidth)

        await waitFor(() => expect(canvasElement.querySelectorAll('img')).toHaveLength(1))
        expect(canvas.getByRole('link', {name: 'plain'})).toHaveAttribute('href', 'http://avatar.example/plain.png')
        expect(canvas.getByRole('link', {name: 'shot'})).toHaveAttribute('href', 'https://127.0.0.1:1/shot.png')
        expect(canvas.getByRole('link', {name: 'https://127.0.0.1:1/blank.png'})).toHaveAttribute('href', 'https://127.0.0.1:1/blank.png')

        expect([...canvasElement.querySelectorAll('a')].map(a => [a.getAttribute('href') ?? '', a.textContent, a.target, a.rel])).toEqual([
            ['http://avatar.example/plain.png', 'plain', '_blank', 'noopener noreferrer'],
            ['', '', '_blank', 'noopener noreferrer'],
            ['https://127.0.0.1:1/shot.png', 'shot', '_blank', 'noopener noreferrer'],
            ['https://127.0.0.1:1/blank.png', 'https://127.0.0.1:1/blank.png', '_blank', 'noopener noreferrer'],
        ])
    },
}

// a lone newline stays a line break
export const LineBreaks: Story = {
    args: {text: 'Votes within a day\nNo split votes\nAsk on Discord'},
    play: async ({canvasElement}) => expect(canvasElement.querySelector<HTMLElement>('.prose')!.innerText).toBe('Votes within a day\nNo split votes\nAsk on Discord'),
}

export const RawHtml: Story = {
    args: {text: '<script>alert(1)</script>\n\n<b>bold</b>'},
    play: async ({canvasElement}) => expect(canvasElement.querySelector('script, b')).toBeNull(),
}

// external links open in a new tab, unsafe schemes drop href, and in-page footnotes keep no target
export const LinkTargetsAndSafety: Story = {
    args: {
        text: 'See the [forum thread](https://forum.example.com/t/42), or [click](javascript:alert(1)).\n\nA late report moves its payout, never its amount.[^1]\n\n[^1]: As agreed in the forum thread.',
    },
    play: async ({canvas, canvasElement}) => {
        await expect([...canvasElement.querySelectorAll('a')].map(a => [a.getAttribute('href') ?? '', a.target, a.rel])).toEqual([
            ['https://forum.example.com/t/42', '_blank', 'noopener noreferrer'],
            ['', '_blank', 'noopener noreferrer'],
            ['#user-content-fn-1', '', ''],
            ['#user-content-fnref-1', '', ''],
        ])
        await expect(canvas.getByText('click').getAttribute('href') ?? '').not.toMatch(/^javascript:/i)
    },
}

const UNBROKEN = 'x'.repeat(600)

export const RightToLeft: Story = {
    args: {text: '## نشغّل مدقق الشبكة الرئيسية\n\nونصوّت على **كل** استفتاء للخزينة.'},
    play: async ({canvasElement}) => expect(canvasElement.querySelector('.prose')!.matches(':dir(rtl)')).toBe(true),
}

const SS58 = 14240
const NAMED = `0x${'11'.repeat(32)}`
const UNNAMED = `0x${'22'.repeat(32)}`
const named = ss58Encode(NAMED, SS58)
const unnamed = ss58Encode(UNNAMED, SS58)
const foreign = ss58Encode(NAMED, 42)
const broken = `${named.slice(0, -1)}${named.endsWith('1') ? '2' : '1'}`
const refs = {
    ss58: SS58,
    accounts: new Map([[NAMED, {id: NAMED, identityDisplay: 'Orbit Labs'}]]),
    titles: new Map<number, string | null>([
        [12, 'Fund the medium spender pilot'],
        [3, null],
    ]),
}

// chain addresses and valid referendum mentions auto-link while code, existing links, foreign prefixes, and bad checksums stay literal
export const ChainRefs: Story = {
    args: {
        text: [
            `Proposer ${named} and multisig ${unnamed} hold the payout.`,
            'Follows Referendum #12, referendum #3, Referendum #0, Referendum #999999999, and Referendum #1000000000, ranked #1 globally, see issue #7.',
            `\`${named}\``,
            '[Referendum #6](https://forum.example.com/t/6) and [Referendum #5][ref]',
            foreign,
            broken,
            '[ref]: https://forum.example.com/t/5',
        ].join('\n\n'),
        refs,
    },
    play: async ({canvas, canvasElement, userEvent}) => {
        expect(canvas.getByRole('link', {name: /Orbit Labs/})).toHaveAttribute('href', `/account/${named}`)
        const short = canvas.getByRole('link', {name: /^nu/})
        expect(short).toHaveAttribute('href', `/account/${unnamed}`)
        expect(short).not.toHaveAttribute('target')

        await expect([...canvasElement.querySelectorAll('a')].map(a => [a.getAttribute('href'), a.target, a.rel])).toEqual([
            [`/account/${named}`, '', ''],
            [`/account/${unnamed}`, '', ''],
            ['/referendum/12', '', ''],
            ['/referendum/3', '', ''],
            ['/referendum/0', '', ''],
            ['/referendum/999999999', '', ''],
            ['https://forum.example.com/t/6', '_blank', 'noopener noreferrer'],
            ['https://forum.example.com/t/5', '_blank', 'noopener noreferrer'],
        ])

        expect(canvas.getByText(/Referendum #1000000000, ranked #1 globally, see issue #7/)).toBeInTheDocument()
        expect(canvasElement.querySelector('code')).toHaveTextContent(named)
        expect(canvas.getByText(foreign)).toBeInTheDocument()
        expect(canvas.getByText(broken)).toBeInTheDocument()

        const ref12 = canvas.getByRole('link', {name: 'Referendum #12'})
        await userEvent.hover(ref12)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('#12 Fund the medium spender pilot')
        await userEvent.unhover(ref12)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const ref3 = canvas.getByRole('link', {name: 'referendum #3'})
        await userEvent.hover(ref3)
        expect((await screen.findByRole('tooltip')).textContent?.trim()).toBe('#3')
        await userEvent.unhover(ref3)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const ref0 = canvas.getByRole('link', {name: 'Referendum #0'})
        await userEvent.hover(ref0)
        expect((await screen.findByRole('tooltip')).textContent?.trim()).toBe('#0')
        await userEvent.unhover(ref0)
    },
}

// no refs passed, like a bio, keeps addresses and mentions plain
export const WithoutRefs: Story = {
    args: {text: `${named} and Referendum #12`},
    play: async ({canvasElement}) => expect(canvasElement.querySelector('a')).toBeNull(),
}

// unbroken words, inline code, fenced code blocks, wide tables, and consecutive addresses all stay inside the card even inside a CSS Grid track
export const OverflowContainment: Story = {
    decorators: [
        Story => (
            <div className="grid">
                <Story />
            </div>
        ),
    ],
    args: {text: `${UNBROKEN}\n\n\`${UNBROKEN}\`\n\n\`\`\`\n${UNBROKEN}\n\`\`\`\n\n| ${UNBROKEN} |\n| --- |\n| cell |\n\n${unnamed} ${named} ${unnamed}`, refs},
    play: async ({canvasElement}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot=card]')!
        const prose = canvasElement.querySelector<HTMLElement>('.prose')!
        expectFits(card, prose, ...canvasElement.querySelectorAll('.prose > p'))
        const pre = canvasElement.querySelector<HTMLElement>('.prose pre')!
        expect(pre.scrollWidth).toBeGreaterThan(pre.clientWidth)
    },
}
