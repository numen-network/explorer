import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {cardsFit} from '../../.storybook/fit'
import Highlighted from './Highlighted'

const meta = {
    title: 'Components/Highlighted',
    component: Highlighted,
} satisfies Meta<typeof Highlighted>

export default meta
type Story = StoryObj<typeof meta>

const LONG_HEX = `0x${'abcd'.repeat(20)}`

const CASES: {label: string; text: string; query: string; marks: string[]}[] = [
    {label: 'empty query', text: 'Polaris Guild', query: '', marks: []},
    {label: 'whitespace query', text: 'Polaris Guild', query: '   ', marks: []},
    {label: 'empty text', text: '', query: 'polaris', marks: []},
    {label: 'no match', text: 'Polaris Guild', query: 'orbit', marks: []},
    {label: 'case-insensitive', text: 'Polaris Guild', query: '  POLARIS  ', marks: ['Polaris']},
    {label: 'multiple matches', text: 'transfer_keep_alive / transfer_all / Transfer', query: 'transfer', marks: ['transfer', 'transfer', 'Transfer']},
    {label: 'long unbroken', text: LONG_HEX, query: 'abcd', marks: Array.from({length: 20}, () => 'abcd')},
]

export const Cases: Story = {
    args: {text: 'Polaris Guild', query: 'polaris'},
    render: () => (
        <Card size="flush" className="divide-y px-5 py-2 text-sm">
            {CASES.map(({label, text, query}) => (
                <div key={label} data-case={label} className="grid grid-cols-1 items-baseline gap-x-4 gap-y-1 py-2 sm:grid-cols-[140px_minmax(0,1fr)]">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <div className="min-w-0 wrap-anywhere" data-result>
                        <Highlighted text={text} query={query} />
                    </div>
                </div>
            ))}
        </Card>
    ),
    play: async ctx => {
        await cardsFit(ctx)
        for (const {label, text, marks} of CASES) {
            const box = ctx.canvasElement.querySelector<HTMLElement>(`[data-case="${label}"] [data-result]`)!
            expect(box.textContent).toBe(text)
            expect([...box.querySelectorAll('mark')].map(m => m.textContent)).toEqual(marks)
        }
    },
}
