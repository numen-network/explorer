import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect} from 'storybook/test'
import {identity} from '../../../mock/fixtures.js'
import {expectFits} from '../../.storybook/fit'
import {JudgementBadge, verdictOf, type Verdict} from './JudgementBadge'

const meta = {title: 'Components/JudgementBadge'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const VERDICTS: Verdict[] = ['verified', 'stale', 'pending', 'unjudged', 'bad']

const EXPECTED_MARK: Record<Verdict, [icon: string, fill: string]> = {
    verified: ['lucide-circle-check', 'var(--color-good)'],
    stale: ['lucide-circle-alert', 'var(--color-warn)'],
    pending: ['lucide-circle-question-mark', 'var(--color-dim)'],
    unjudged: ['lucide-circle-question-mark', 'var(--color-dim)'],
    bad: ['lucide-circle-x', 'var(--color-destructive)'],
}

const JUDGEMENTS: [kinds: string[], expected: Verdict][] = [
    [['Unknown'], 'unjudged'],
    [['FeePaid'], 'pending'],
    [['Reasonable'], 'verified'],
    [['KnownGood'], 'verified'],
    [['OutOfDate'], 'stale'],
    [['LowQuality'], 'bad'],
    [['Erroneous'], 'bad'],
    [[], 'unjudged'],
    [['Unknown', 'FeePaid'], 'pending'],
    [['FeePaid', 'OutOfDate'], 'stale'],
    [['OutOfDate', 'Reasonable'], 'verified'],
    [['KnownGood', 'Erroneous'], 'bad'],
    [['KnownGood', 'LowQuality'], 'bad'],
]

const SIZES = ['text-xs', 'text-sm', 'text-base', 'text-xl', 'text-4xl']

const lucideOf = (el: Element | null) => [...(el?.classList ?? [])].find(c => c.startsWith('lucide-')) ?? null

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div data-case={label} className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[220px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-1 text-sm">{children}</span>
        </div>
    )
}

export const EveryVerdict: Story = {
    render: () => (
        <div>
            {VERDICTS.map(v => (
                <Case key={v} label={v}>
                    <JudgementBadge verdict={v} />
                    <span className="font-medium">Polaris Guild</span>
                </Case>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const v of VERDICTS) {
            const row = canvasElement.querySelector<HTMLElement>(`[data-case="${v}"]`)!
            const svg = row.querySelector<SVGElement>('svg')!
            expect([lucideOf(svg), svg.style.getPropertyValue('--fill')]).toEqual(EXPECTED_MARK[v])
        }
        expectFits(canvasElement.firstElementChild!, canvasElement.firstElementChild!.firstElementChild!)
    },
}

export const EveryJudgement: Story = {
    render: () => (
        <div>
            {JUDGEMENTS.map(([kinds]) => {
                const verdict = verdictOf(identity('Polaris Guild', {judgements: kinds}).identityJson)
                return (
                    <Case key={kinds.join()} label={kinds.join(' and ') || 'no judgements'}>
                        {verdict && <JudgementBadge verdict={verdict} />}
                        <span className="text-muted-foreground">{verdict}</span>
                    </Case>
                )
            })}
            <Case label="no registration">
                <span className="text-muted-foreground">{verdictOf(null) ?? 'no badge'}</span>
            </Case>
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const [kinds, expected] of JUDGEMENTS) {
            const label = kinds.join(' and ') || 'no judgements'
            const row = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            const svg = row.querySelector<SVGElement>('svg')!
            expect(row.lastElementChild!.textContent).toBe(expected)
            expect([lucideOf(svg), svg.style.getPropertyValue('--fill')]).toEqual(EXPECTED_MARK[expected])
        }
        const noneRow = canvasElement.querySelector<HTMLElement>('[data-case="no registration"]')!
        expect(noneRow.lastElementChild!.textContent).toBe('no badge')
        expect(noneRow.querySelector('svg')).toBeNull()
        expectFits(canvasElement.firstElementChild!, canvasElement.firstElementChild!.firstElementChild!)
    },
}

export const Sizes: Story = {
    render: () => (
        <div>
            {SIZES.map(size => (
                <Case key={size} label={size}>
                    <span className={`flex flex-wrap items-center gap-1 ${size}`}>
                        {VERDICTS.map(v => (
                            <JudgementBadge key={v} verdict={v} />
                        ))}
                        <span className="font-medium">Polaris Guild</span>
                    </span>
                </Case>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        const heights = SIZES.map(size => {
            const row = canvasElement.querySelector<HTMLElement>(`[data-case="${size}"]`)!
            const svgs = [...row.querySelectorAll('svg')]
            expect(svgs).toHaveLength(VERDICTS.length)
            return svgs[0].getBoundingClientRect().height
        })
        for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1])
        expectFits(canvasElement.firstElementChild!, canvasElement.firstElementChild!.firstElementChild!)
    },
}
